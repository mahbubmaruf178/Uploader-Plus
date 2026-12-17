package protondrive

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha1"
	"crypto/sha256"
	"encoding/base32"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	protonbridge "github.com/henrybear327/Proton-API-Bridge"
	"github.com/henrybear327/Proton-API-Bridge/common"
	"github.com/henrybear327/go-proton-api"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

const (
	protonSessionsDir    = "data/proton_sessions"
	protonClientIdleTTL  = 10 * time.Minute
	protonAppVersion     = "external-drive-rclone@1.69.0"
	protonConnectTimeout = 45 * time.Second
)

// ProtonDriveFolder represents a decrypted folder link in Proton Drive.
type ProtonDriveFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

// ProtonDriveFile represents a decrypted file link in Proton Drive.
type ProtonDriveFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	Uploaded    string `json:"uploaded,omitempty"`
	DownloadURL string `json:"download_url,omitempty"`
	MimeType    string `json:"mime_type,omitempty"`
	FldID       string `json:"fld_id,omitempty"`
}

// ProtonDriveListResult contains folders and files returned by ListFolder.
type ProtonDriveListResult struct {
	Folders []ProtonDriveFolder `json:"folders"`
	Files   []ProtonDriveFile   `json:"files"`
}

// ProtonDriveListResponse wraps ProtonDriveListResult with pagination metadata.
type ProtonDriveListResponse struct {
	Msg        string                `json:"msg"`
	Status     int                   `json:"status"`
	Pagination config.PaginationMeta `json:"pagination"`
	Result     ProtonDriveListResult `json:"result"`
}

// persistedProtonSession is stored on disk under data/proton_sessions/ with 0600 permissions
// so authenticated sessions reuse tokens cleanly without re-entering 2FA codes.
type persistedProtonSession struct {
	Username      string    `json:"username"`
	UID           string    `json:"uid"`
	AccessToken   string    `json:"access_token"`
	RefreshToken  string    `json:"refresh_token"`
	SaltedKeyPass string    `json:"salted_key_pass"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type pooledProtonClient struct {
	key         string
	sessionPath string
	drive       *protonbridge.ProtonDrive
	cred        *common.ProtonDriveCredential
	mu          sync.Mutex
	lastUsed    time.Time
}

var (
	protonPoolMu sync.Mutex
	protonPool   = make(map[string]*pooledProtonClient)
)

// ProtonDriveManager implements config.HostDriver for Proton Drive using full SRP
// authentication (Username + Password + optional 2FA + optional Mailbox Password)
// and native end-to-end OpenPGP encryption via Proton-API-Bridge.
type ProtonDriveManager struct {
	Username        string
	Password        string
	TwoFA           string
	MailboxPassword string
	ClientUID       string
	AccessToken     string
	RefreshToken    string
	ShareID         string
	RootFolderID    string
	RawConfig       config.UploadConfig
}

var _ config.HostDriver = (*ProtonDriveManager)(nil)

// NewProtonDriveManager constructs a ProtonDriveManager from an UploadConfig.
func NewProtonDriveManager(cfg *config.UploadConfig) *ProtonDriveManager {
	if cfg == nil {
		return &ProtonDriveManager{}
	}

	username := strings.TrimSpace(cfg.Username)
	password := strings.TrimSpace(cfg.Pass)
	twoFA := strings.TrimSpace(cfg.TwoFA)
	mailboxPass := strings.TrimSpace(cfg.SharePwd)
	clientUID := strings.TrimSpace(cfg.DeviceID)
	accessToken := strings.TrimSpace(cfg.APIKey)
	refreshToken := strings.TrimSpace(cfg.RefreshToken)
	shareID := strings.TrimSpace(cfg.ShareID)
	rootFolderID := strings.TrimSpace(cfg.RootFolderID)

	if password != "" {
		password = obscure.Reveal(password)
	}
	if mailboxPass != "" {
		mailboxPass = obscure.Reveal(mailboxPass)
	}

	return &ProtonDriveManager{
		Username:        username,
		Password:        password,
		TwoFA:           twoFA,
		MailboxPassword: mailboxPass,
		ClientUID:       clientUID,
		AccessToken:     accessToken,
		RefreshToken:    refreshToken,
		ShareID:         shareID,
		RootFolderID:    rootFolderID,
		RawConfig:       *cfg,
	}
}

// ResolveTwoFACode resolves cfg.TwoFA into a 6-digit TOTP code.
// Accepts either a 6-digit numeric OTP code directly OR a Base32 TOTP secret key.
func ResolveTwoFACode(raw string, now time.Time) string {
	cleaned := strings.ToUpper(strings.TrimSpace(raw))
	cleaned = strings.ReplaceAll(cleaned, " ", "")
	cleaned = strings.ReplaceAll(cleaned, "-", "")
	if cleaned == "" {
		return ""
	}
	// If it's a 6-digit numeric OTP code, return directly
	if len(cleaned) == 6 {
		allDigits := true
		for _, r := range cleaned {
			if r < '0' || r > '9' {
				allDigits = false
				break
			}
		}
		if allDigits {
			return cleaned
		}
	}
	// Otherwise try decoding as an RFC 6238 Base32 TOTP secret (e.g. from authenticator setup key)
	if code, ok := generateTOTP(cleaned, now); ok {
		return code
	}
	return cleaned
}

func generateTOTP(base32Secret string, now time.Time) (string, bool) {
	padded := base32Secret
	if rem := len(padded) % 8; rem != 0 {
		padded += strings.Repeat("=", 8-rem)
	}
	key, err := base32.StdEncoding.DecodeString(padded)
	if err != nil || len(key) < 8 {
		return "", false
	}
	counter := uint64(now.Unix() / 30)
	var msg [8]byte
	binary.BigEndian.PutUint64(msg[:], counter)

	mac := hmac.New(sha1.New, key)
	_, _ = mac.Write(msg[:])
	sum := mac.Sum(nil)

	offset := sum[len(sum)-1] & 0x0f
	truncated := (uint32(sum[offset]&0x7f) << 24) |
		(uint32(sum[offset+1]) << 16) |
		(uint32(sum[offset+2]) << 8) |
		uint32(sum[offset+3])
	return fmt.Sprintf("%06d", truncated%1000000), true
}

func (p *ProtonDriveManager) sessionKey() string {
	id := strings.ToLower(strings.TrimSpace(p.Username))
	if id == "" {
		id = strings.TrimSpace(p.ClientUID)
	}
	sum := sha256.Sum256([]byte("protondrive:" + id))
	return hex.EncodeToString(sum[:12])
}

func (p *ProtonDriveManager) sessionFilePath() string {
	return filepath.Join(protonSessionsDir, p.sessionKey()+".session.json")
}

func loadPersistedSession(path string) *persistedProtonSession {
	raw, err := os.ReadFile(path)
	if err != nil || len(raw) == 0 {
		return nil
	}
	var s persistedProtonSession
	if err := json.Unmarshal(raw, &s); err != nil {
		return nil
	}
	if s.UID == "" || s.RefreshToken == "" || s.SaltedKeyPass == "" {
		return nil
	}
	return &s
}

func savePersistedSession(path string, username string, cred *common.ProtonDriveCredential) {
	if cred == nil || cred.UID == "" || cred.RefreshToken == "" || cred.SaltedKeyPass == "" {
		return
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return
	}
	payload := persistedProtonSession{
		Username:      username,
		UID:           cred.UID,
		AccessToken:   cred.AccessToken,
		RefreshToken:  cred.RefreshToken,
		SaltedKeyPass: cred.SaltedKeyPass,
		UpdatedAt:     time.Now().UTC(),
	}
	b, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		return
	}
	_ = os.WriteFile(path, b, 0o600)
}

// InvalidateClientCache clears all cached Proton Drive client sessions from memory
// (and optionally removes persisted session files when resetSessions is true).
func InvalidateClientCache(resetSessions ...bool) {
	protonPoolMu.Lock()
	for k := range protonPool {
		delete(protonPool, k)
	}
	protonPoolMu.Unlock()

	if len(resetSessions) > 0 && resetSessions[0] {
		entries, err := os.ReadDir(protonSessionsDir)
		if err == nil {
			for _, e := range entries {
				if strings.HasSuffix(e.Name(), ".session.json") {
					_ = os.Remove(filepath.Join(protonSessionsDir, e.Name()))
				}
			}
		}
	}
}

func (p *ProtonDriveManager) invalidateCache() {
	cache.InvalidateHostConfigCache("protondrive", &p.RawConfig)
}

func lookupPooledProtonDrive(key string) (*protonbridge.ProtonDrive, bool) {
	protonPoolMu.Lock()
	defer protonPoolMu.Unlock()
	pc, ok := protonPool[key]
	if !ok || pc == nil || pc.drive == nil {
		return nil, false
	}
	pc.mu.Lock()
	fresh := time.Since(pc.lastUsed) < protonClientIdleTTL
	if fresh {
		pc.lastUsed = time.Now()
	}
	pc.mu.Unlock()
	if fresh {
		return pc.drive, true
	}
	delete(protonPool, key)
	return nil, false
}

func buildProtonBridgeConfig() *common.Config {
	cfg := common.NewConfigWithDefaultValues()
	appVer := strings.TrimSpace(os.Getenv("PROTONDRIVE_APP_VERSION"))
	if appVer == "" {
		appVer = protonAppVersion
	}
	cfg.AppVersion = appVer
	cfg.ReplaceExistingDraft = true
	cfg.EnableCaching = true
	cfg.ConcurrentBlockUploadCount = 4
	cfg.ConcurrentFileCryptoCount = 4
	return cfg
}

func applyProtonReusableCreds(cfg *common.Config, reusable *common.ReusableCredentialData) *common.ProtonDriveCredential {
	cfg.UseReusableLogin = true
	cfg.ReusableCredential = reusable
	return &common.ProtonDriveCredential{
		UID:           reusable.UID,
		AccessToken:   reusable.AccessToken,
		RefreshToken:  reusable.RefreshToken,
		SaltedKeyPass: reusable.SaltedKeyPass,
	}
}

func (p *ProtonDriveManager) applyProtonFirstLoginCreds(cfg *common.Config) error {
	if p.Username == "" || p.Password == "" {
		return fmt.Errorf("Proton Drive requires both Email/Username and Password")
	}
	cfg.UseReusableLogin = false
	cfg.FirstLoginCredential = &common.FirstLoginCredentialData{
		Username:        p.Username,
		Password:        p.Password,
		MailboxPassword: p.MailboxPassword,
		TwoFA:           ResolveTwoFACode(p.TwoFA, time.Now()),
	}
	return nil
}

func makeProtonAuthHandler(sessPath, username string, activeCred **common.ProtonDriveCredential, credMu *sync.Mutex) func(proton.Auth) {
	return func(auth proton.Auth) {
		credMu.Lock()
		if *activeCred == nil {
			*activeCred = &common.ProtonDriveCredential{}
		}
		if auth.UID != "" {
			(*activeCred).UID = auth.UID
		}
		if auth.AccessToken != "" {
			(*activeCred).AccessToken = auth.AccessToken
		}
		if auth.RefreshToken != "" {
			(*activeCred).RefreshToken = auth.RefreshToken
		}
		snap := **activeCred
		credMu.Unlock()
		savePersistedSession(sessPath, username, &snap)
	}
}

func makeProtonDeAuthHandler(key, sessPath string) func() {
	return func() {
		protonPoolMu.Lock()
		delete(protonPool, key)
		protonPoolMu.Unlock()
		_ = os.Remove(sessPath)
	}
}

func (p *ProtonDriveManager) tryProtonLogin(ctx context.Context, key, sessPath string, reusable *common.ReusableCredentialData) (*protonbridge.ProtonDrive, *common.ProtonDriveCredential, error) {
	cfg := buildProtonBridgeConfig()
	var activeCred *common.ProtonDriveCredential
	var credMu sync.Mutex
	if reusable != nil {
		activeCred = applyProtonReusableCreds(cfg, reusable)
	} else if err := p.applyProtonFirstLoginCreds(cfg); err != nil {
		return nil, nil, err
	}
	authHandler := makeProtonAuthHandler(sessPath, p.Username, &activeCred, &credMu)
	deAuthHandler := makeProtonDeAuthHandler(key, sessPath)
	drive, cred, err := protonbridge.NewProtonDrive(ctx, cfg, authHandler, deAuthHandler)
	if err != nil {
		return nil, nil, err
	}
	if cred != nil {
		credMu.Lock()
		activeCred = cred
		credMu.Unlock()
		savePersistedSession(sessPath, p.Username, cred)
	}
	return drive, cred, nil
}

func (p *ProtonDriveManager) loginWithSavedOrFresh(ctx context.Context, key, sessPath string) (*protonbridge.ProtonDrive, *common.ProtonDriveCredential, error) {
	var drive *protonbridge.ProtonDrive
	var cred *common.ProtonDriveCredential
	var err error
	if saved := loadPersistedSession(sessPath); saved != nil {
		reusable := &common.ReusableCredentialData{
			UID: saved.UID, AccessToken: saved.AccessToken,
			RefreshToken: saved.RefreshToken, SaltedKeyPass: saved.SaltedKeyPass,
		}
		drive, cred, err = p.tryProtonLogin(ctx, key, sessPath, reusable)
		if err != nil {
			logger.Warnf("[ProtonDrive] Persisted session expired/rejected (%v); signing in fresh with credentials", err)
			_ = os.Remove(sessPath)
			drive = nil
		}
	}
	if drive == nil {
		drive, cred, err = p.tryProtonLogin(ctx, key, sessPath, nil)
		if err != nil {
			return nil, nil, formatProtonAuthError(err)
		}
	}
	return drive, cred, nil
}

func storePooledProtonDrive(key, sessPath string, drive *protonbridge.ProtonDrive, cred *common.ProtonDriveCredential) {
	pc := &pooledProtonClient{
		key:         key,
		sessionPath: sessPath,
		drive:       drive,
		cred:        cred,
		lastUsed:    time.Now(),
	}
	protonPoolMu.Lock()
	protonPool[key] = pc
	protonPoolMu.Unlock()
}

func (p *ProtonDriveManager) acquireDrive(ctx context.Context) (*protonbridge.ProtonDrive, error) {
	key := p.sessionKey()
	if drive, ok := lookupPooledProtonDrive(key); ok {
		return drive, nil
	}
	if p.Username == "" && p.ClientUID == "" {
		return nil, fmt.Errorf("Proton Drive username/email and password are required in Host Manager")
	}
	connectCtx, cancel := context.WithTimeout(ctx, protonConnectTimeout)
	defer cancel()
	sessPath := p.sessionFilePath()
	drive, cred, err := p.loginWithSavedOrFresh(connectCtx, key, sessPath)
	if err != nil {
		return nil, err
	}
	storePooledProtonDrive(key, sessPath, drive, cred)
	return drive, nil
}

func formatProtonAuthError(err error) error {
	if err == nil {
		return nil
	}
	msg := err.Error()
	lower := strings.ToLower(msg)
	switch {
	case strings.Contains(lower, "2fa") || strings.Contains(lower, "totp") || strings.Contains(lower, "two-factor"):
		return fmt.Errorf("Proton Drive 2FA required or invalid code: enter your current 6-digit authenticator code (or Base32 TOTP secret) in Host Manager -> Edit Proton Drive Account (%v)", err)
	case strings.Contains(lower, "human verification") || strings.Contains(lower, "captcha") || strings.Contains(lower, "9001"):
		return fmt.Errorf("Proton requested human verification for this login. Sign in once at https://drive.proton.me in your browser from this IP, then retry (%v)", err)
	case strings.Contains(lower, "mailbox") || strings.Contains(lower, "passphrase") || strings.Contains(lower, "unlock"):
		return fmt.Errorf("Proton Drive key unlock failed: if your account uses Two-Password Mode, enter your Mailbox Password in Host Manager -> Edit Proton Drive Account (%v)", err)
	case strings.Contains(lower, "main share"):
		return fmt.Errorf("Proton Drive is not initialized on this account yet: open https://drive.proton.me in your browser once to create your Drive volume, then retry")
	default:
		return fmt.Errorf("Proton Drive login failed: %w", err)
	}
}

func (p *ProtonDriveManager) resolveTargetFolderID(drive *protonbridge.ProtonDrive, folderID string) string {
	id := strings.TrimSpace(folderID)
	if id == "" || id == "/" || id == "0" || strings.EqualFold(id, "root") {
		root := strings.TrimSpace(p.RootFolderID)
		if root != "" && root != "/" && root != "0" && !strings.EqualFold(root, "root") {
			return root
		}
		if drive != nil && drive.RootLink != nil {
			return drive.RootLink.LinkID
		}
		return ""
	}
	return id
}

// GetStorageQuota fetches real-time Proton Drive storage usage via About().
func (p *ProtonDriveManager) GetStorageQuota(ctx context.Context) (usedBytes, totalBytes int64, err error) {
	drive, err := p.acquireDrive(ctx)
	if err != nil {
		return 0, 0, err
	}
	user, err := drive.About(ctx)
	if err != nil {
		return 0, 0, err
	}
	if user == nil {
		return 0, 0, fmt.Errorf("Proton returned empty user info")
	}
	return user.UsedSpace, user.MaxSpace, nil
}

// GetProtonDriveFiles lists decrypted folders and files from Proton Drive.
func GetProtonDriveFiles(cfg *config.UploadConfig, folderID string, noCache ...bool) (*ProtonDriveListResponse, error) {
	return GetProtonDriveFilesPage(cfg, folderID, "", noCache...)
}

// GetProtonDriveFilesPage lists decrypted folders and files from Proton Drive with cache support.
func GetProtonDriveFilesPage(cfg *config.UploadConfig, folderID, _ string, noCache ...bool) (*ProtonDriveListResponse, error) {
	mgr := NewProtonDriveManager(cfg)
	cacheFolder := strings.TrimSpace(folderID)
	if cacheFolder == "" {
		cacheFolder = "root"
	}

	return cache.CachedHostList[*ProtonDriveListResponse]("protondrive", cfg, cacheFolder, noCache, func() (*ProtonDriveListResponse, error) {
		ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
		defer cancel()

		drive, err := mgr.acquireDrive(ctx)
		if err != nil {
			return nil, err
		}

		parentID := mgr.resolveTargetFolderID(drive, folderID)
		entries, err := drive.ListDirectory(ctx, parentID)
		if err != nil {
			logger.Errorf("[ProtonDrive] ListDirectory(%s) failed: %v", parentID, err)
			return nil, fmt.Errorf("failed to list Proton Drive folder: %w", err)
		}

		folders := make([]ProtonDriveFolder, 0)
		files := make([]ProtonDriveFile, 0)

		for _, entry := range entries {
			if entry == nil || entry.Link == nil {
				continue
			}
			link := entry.Link
			if link.State != proton.LinkStateActive {
				continue
			}
			name := strings.TrimSpace(entry.Name)
			if name == "" {
				name = link.LinkID
			}

			if entry.IsFolder || link.Type == proton.LinkTypeFolder {
				folders = append(folders, ProtonDriveFolder{
					ID:    link.LinkID,
					FldID: link.LinkID,
					Name:  name,
					Code:  link.LinkID,
				})
				continue
			}

			size := link.Size
			if size == 0 && link.FileProperties != nil && link.FileProperties.ActiveRevision.Size > 0 {
				size = link.FileProperties.ActiveRevision.Size
			}
			ts := link.ModifyTime
			if ts == 0 {
				ts = link.CreateTime
			}
			uploadedStr := ""
			if ts > 0 {
				uploadedStr = time.Unix(ts, 0).UTC().Format("2006-01-02 15:04:05")
			}

			files = append(files, ProtonDriveFile{
				ID:       link.LinkID,
				FileCode: link.LinkID,
				Name:     name,
				Title:    name,
				Size:     size,
				MimeType: link.MIMEType,
				Uploaded: uploadedStr,
				FldID:    parentID,
			})
		}

		sort.Slice(folders, func(i, j int) bool {
			return strings.ToLower(folders[i].Name) < strings.ToLower(folders[j].Name)
		})
		sort.Slice(files, func(i, j int) bool {
			return strings.ToLower(files[i].Name) < strings.ToLower(files[j].Name)
		})

		return &ProtonDriveListResponse{
			Msg:    "OK",
			Status: 200,
			Pagination: config.PaginationMeta{
				HasMore: false,
				Total:   len(folders) + len(files),
			},
			Result: ProtonDriveListResult{
				Folders: folders,
				Files:   files,
			},
		}, nil
	})
}

// GetFiles implements config.HostFileManager.
func (p *ProtonDriveManager) GetFiles(folderID string) (any, error) {
	return GetProtonDriveFiles(&p.RawConfig, folderID, false)
}

// GetFolders implements config.HostFileManager.
func (p *ProtonDriveManager) GetFolders(folderID string) (any, error) {
	resp, err := GetProtonDriveFiles(&p.RawConfig, folderID, false)
	if err != nil {
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

// CreateFolder implements config.HostFileManager.
func (p *ProtonDriveManager) CreateFolder(parentID string, name string) error {
	name = strings.TrimSpace(name)
	if name == "" {
		return fmt.Errorf("folder name is required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	drive, err := p.acquireDrive(ctx)
	if err != nil {
		return err
	}

	targetParent := p.resolveTargetFolderID(drive, parentID)
	if _, err := drive.CreateNewFolderByID(ctx, targetParent, name); err != nil {
		logger.Errorf("[ProtonDrive] CreateNewFolderByID(%s, %s) failed: %v", targetParent, name, err)
		return fmt.Errorf("failed to create Proton Drive folder %q: %w", name, err)
	}

	p.invalidateCache()
	return nil
}

// DeleteFile implements config.HostFileManager by moving the file to Proton Drive trash.
func (p *ProtonDriveManager) DeleteFile(fileID string) error {
	fileID = strings.TrimSpace(fileID)
	if fileID == "" {
		return fmt.Errorf("file ID is required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	drive, err := p.acquireDrive(ctx)
	if err != nil {
		return err
	}

	if err := drive.MoveFileToTrashByID(ctx, fileID); err != nil {
		logger.Errorf("[ProtonDrive] MoveFileToTrashByID(%s) failed: %v", fileID, err)
		return fmt.Errorf("failed to delete Proton Drive file: %w", err)
	}

	p.invalidateCache()
	return nil
}

// DeleteFolder implements config.HostFileManager by moving the folder to Proton Drive trash.
func (p *ProtonDriveManager) DeleteFolder(folderID string) error {
	folderID = strings.TrimSpace(folderID)
	if folderID == "" {
		return fmt.Errorf("folder ID is required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	drive, err := p.acquireDrive(ctx)
	if err != nil {
		return err
	}

	if err := drive.MoveFolderToTrashByID(ctx, folderID, false); err != nil {
		logger.Errorf("[ProtonDrive] MoveFolderToTrashByID(%s) failed: %v", folderID, err)
		return fmt.Errorf("failed to delete Proton Drive folder: %w", err)
	}

	p.invalidateCache()
	return nil
}

// RenameFile implements config.HostFileManager.
func (p *ProtonDriveManager) RenameFile(fileID string, newName string) error {
	fileID = strings.TrimSpace(fileID)
	newName = strings.TrimSpace(newName)
	if fileID == "" || newName == "" {
		return fmt.Errorf("file ID and new name are required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	drive, err := p.acquireDrive(ctx)
	if err != nil {
		return err
	}

	link, err := drive.GetLink(ctx, fileID)
	if err != nil || link == nil {
		return fmt.Errorf("failed to locate Proton Drive file %q: %w", fileID, err)
	}

	parentID := link.ParentLinkID
	if parentID == "" && drive.RootLink != nil {
		parentID = drive.RootLink.LinkID
	}

	if err := drive.MoveFileByID(ctx, fileID, parentID, newName); err != nil {
		return fmt.Errorf("failed to rename Proton Drive file: %w", err)
	}

	p.invalidateCache()
	return nil
}

// RenameFolder implements config.HostFileManager.
func (p *ProtonDriveManager) RenameFolder(folderID string, newName string) error {
	folderID = strings.TrimSpace(folderID)
	newName = strings.TrimSpace(newName)
	if folderID == "" || newName == "" {
		return fmt.Errorf("folder ID and new name are required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	drive, err := p.acquireDrive(ctx)
	if err != nil {
		return err
	}

	link, err := drive.GetLink(ctx, folderID)
	if err != nil || link == nil {
		return fmt.Errorf("failed to locate Proton Drive folder %q: %w", folderID, err)
	}

	parentID := link.ParentLinkID
	if parentID == "" && drive.RootLink != nil {
		parentID = drive.RootLink.LinkID
	}

	if err := drive.MoveFolderByID(ctx, folderID, parentID, newName); err != nil {
		return fmt.Errorf("failed to rename Proton Drive folder: %w", err)
	}

	p.invalidateCache()
	return nil
}

// UploadFile implements config.HostFileManager for in-memory uploads.
func (p *ProtonDriveManager) UploadFile(filename string, file []byte) (any, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	return p.UploadStreamWithContext(ctx, bytes.NewReader(file), filename, int64(len(file)), "", nil)
}

// UploadFileFromFile implements config.HostFileManager.
func (p *ProtonDriveManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return p.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext implements config.HostUploader using E2EE block encryption.
func (p *ProtonDriveManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	f, err := os.Open(filePath)
	if err != nil {
		return nil, fmt.Errorf("failed to open local file %q: %w", filePath, err)
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil {
		return nil, fmt.Errorf("failed to stat local file %q: %w", filePath, err)
	}

	return p.uploadReaderWithContext(ctx, f, filepath.Base(filePath), info.Size(), info.ModTime(), folderID, progressFn)
}

// UploadStreamWithContext streams and encrypts bytes directly into Proton Drive without local temp files.
func (p *ProtonDriveManager) UploadStreamWithContext(ctx context.Context, r io.Reader, fileName string, fileSize int64, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return p.uploadReaderWithContext(ctx, r, fileName, fileSize, time.Now(), folderID, progressFn)
}

func (p *ProtonDriveManager) uploadReaderWithContext(
	ctx context.Context,
	r io.Reader,
	fileName string,
	fileSize int64,
	modTime time.Time,
	folderID string,
	progressFn config.HostUploadProgressFunc,
) (any, error) {
	drive, err := p.acquireDrive(ctx)
	if err != nil {
		return nil, err
	}

	parentID := p.resolveTargetFolderID(drive, folderID)
	startTime := time.Now()

	var reader io.Reader = r
	if progressFn != nil {
		reader = &progress.HostProgressReader{
			HostName:   "ProtonDrive",
			Reader:     r,
			Total:      fileSize,
			StartTime:  startTime,
			LastReport: startTime,
			ProgressFn: progressFn,
		}
	}

	linkID, _, err := drive.UploadFileByReader(ctx, parentID, fileName, modTime, reader, 0)
	if err != nil {
		logger.Errorf("[ProtonDrive] UploadFileByReader(%s) failed: %v", fileName, err)
		return nil, fmt.Errorf("Proton Drive upload failed: %w", err)
	}

	if progressFn != nil && fileSize > 0 {
		elapsed := time.Since(startTime).Seconds()
		speed := 0.0
		if elapsed > 0 {
			speed = float64(fileSize) / elapsed
		}
		progressFn(fileSize, fileSize, speed, 100.0)
	}

	p.invalidateCache()

	return map[string]any{
		"status":    200,
		"msg":       "OK",
		"id":        linkID,
		"file_code": linkID,
		"name":      fileName,
		"size":      fileSize,
		"folder_id": parentID,
	}, nil
}

// OpenDownloadStream opens a decrypted streaming io.ReadCloser for a Proton Drive file.
func (p *ProtonDriveManager) OpenDownloadStream(ctx context.Context, fileID string) (io.ReadCloser, int64, error) {
	drive, err := p.acquireDrive(ctx)
	if err != nil {
		return nil, -1, err
	}
	rc, size, attrs, err := drive.DownloadFileByID(ctx, strings.TrimSpace(fileID), 0)
	if err != nil {
		return nil, -1, fmt.Errorf("Proton Drive download failed: %w", err)
	}
	if size <= 0 && attrs != nil && attrs.Size > 0 {
		size = attrs.Size
	}
	return rc, size, nil
}

func validateProtonWrittenFile(dstPath string, written, totalSize int64, copyErr, closeErr error) (int64, error) {
	if copyErr != nil {
		_ = os.Remove(dstPath)
		return 0, fmt.Errorf("Proton Drive download stream failed: %w", copyErr)
	}
	if closeErr != nil {
		_ = os.Remove(dstPath)
		return 0, closeErr
	}
	if totalSize > 0 && written == 0 {
		_ = os.Remove(dstPath)
		return 0, fmt.Errorf("Proton Drive download returned 0 bytes (expected %d bytes)", totalSize)
	}
	return written, nil
}

func (p *ProtonDriveManager) copyProtonStreamToFile(
	rc io.ReadCloser, dstPath string, totalSize int64, progressFn config.HostUploadProgressFunc,
) (int64, error) {
	out, err := os.Create(dstPath)
	if err != nil {
		return 0, err
	}
	startTime := time.Now()
	var src io.Reader = rc
	if progressFn != nil {
		src = &progress.HostProgressReader{
			HostName: "ProtonDrive-Download", Reader: rc, Total: totalSize,
			StartTime: startTime, LastReport: startTime, ProgressFn: progressFn,
		}
	}
	written, copyErr := io.CopyBuffer(out, src, make([]byte, 128*1024))
	return validateProtonWrittenFile(dstPath, written, totalSize, copyErr, out.Close())
}

func reportProtonDownloadDone(written, totalSize int64, start time.Time, progressFn config.HostUploadProgressFunc) {
	if progressFn == nil {
		return
	}
	finalTotal := totalSize
	if finalTotal <= 0 {
		finalTotal = written
	}
	elapsed := time.Since(start).Seconds()
	var speed float64
	if elapsed > 0 {
		speed = float64(written) / elapsed
	}
	progressFn(written, finalTotal, speed, 100.0)
}

// DownloadFileToPath downloads and decrypts a Proton Drive file to dstPath.
func (p *ProtonDriveManager) DownloadFileToPath(ctx context.Context, fileID string, dstPath string, progressFn config.HostUploadProgressFunc) error {
	rc, totalSize, err := p.OpenDownloadStream(ctx, fileID)
	if err != nil {
		return err
	}
	defer rc.Close()

	if err := os.MkdirAll(filepath.Dir(dstPath), 0o755); err != nil {
		return err
	}
	startTime := time.Now()
	written, err := p.copyProtonStreamToFile(rc, dstPath, totalSize, progressFn)
	if err != nil {
		return err
	}
	reportProtonDownloadDone(written, totalSize, startTime, progressFn)
	return nil
}
