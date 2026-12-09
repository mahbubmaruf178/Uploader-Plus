package protondrive

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

// Constants modeled after https://rclone.org/protondrive/ (github.com/rclone/rclone/backend/protondrive).
const (
	protonDriveDefaultAPIBase = "https://drive.proton.me/api"
	protonDriveAppVersion     = "macos-drive@1.0.0-alpha.1+rclone"
	protonDriveUserAgent      = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
	protonDriveBlockSize      = 4 * 1024 * 1024 // 4 MiB block size
)

// ProtonDriveFolder represents a folder link in Proton Drive.
type ProtonDriveFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

// ProtonDriveFile represents a file link in Proton Drive.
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

// ProtonDriveListResponse wraps ProtonDriveListResult.
type ProtonDriveListResponse struct {
	Msg        string                `json:"msg"`
	Status     int                   `json:"status"`
	Pagination config.PaginationMeta `json:"pagination"`
	Result     ProtonDriveListResult `json:"result"`
}

type protonSessionCacheEntry struct {
	uid          string
	accessToken  string
	refreshToken string
	shareID      string
	rootLinkID   string
	expiresAt    time.Time
}

var (
	protonSessionCache   = make(map[string]protonSessionCacheEntry)
	protonSessionCacheMu sync.Mutex
)

// ProtonDriveManager implements domain.HostFileManager for Proton Drive.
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
	APIBaseURL      string
	Client          *http.Client
}

// NewProtonDriveManager constructs a ProtonDriveManager from an UploadConfig.
// Mapping:
// - Username:        cfg.Username
// - Password:        cfg.Pass (plain or rclone-obscured)
// - TwoFA:           cfg.TwoFA (optional 2FA TOTP code)
// - MailboxPassword: cfg.SharePwd (optional two-password mode mailbox password)
// - ClientUID:       cfg.DeviceID (or parsed from rclone.conf [protondrive] client_uid)
// - AccessToken:     cfg.APIKey (or parsed from rclone.conf [protondrive] client_access_token)
// - RefreshToken:    cfg.RefreshToken (or parsed from rclone.conf [protondrive] client_refresh_token)
// - ShareID:         cfg.ShareID (optional Proton Drive share ID)
// - RootFolderID:    cfg.RootFolderID (optional root folder link ID)
func NewProtonDriveManager(cfg *config.UploadConfig) *ProtonDriveManager {
	if cfg == nil {
		return &ProtonDriveManager{
			APIBaseURL: protonDriveDefaultAPIBase,
			Client:     &http.Client{Timeout: 0},
		}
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

	// Support pasting an rclone.conf [protondrive] section into APIKey or RefreshToken
	for _, block := range []string{cfg.APIKey, cfg.RefreshToken} {
		if strings.Contains(block, "client_uid") || strings.Contains(block, "client_access_token") {
			for _, line := range strings.Split(block, "\n") {
				line = strings.TrimSpace(line)
				if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, ";") || strings.HasPrefix(line, "[") {
					continue
				}
				parts := strings.SplitN(line, "=", 2)
				if len(parts) != 2 {
					continue
				}
				k := strings.ToLower(strings.TrimSpace(parts[0]))
				v := strings.TrimSpace(parts[1])
				switch k {
				case "username":
					if username == "" {
						username = v
					}
				case "password":
					if password == "" {
						password = v
					}
				case "client_uid":
					clientUID = v
				case "client_access_token":
					accessToken = v
				case "client_refresh_token":
					refreshToken = v
				}
			}
		}
	}

	if password != "" {
		password = revealRcloneSecret(password)
	}
	if mailboxPass != "" {
		mailboxPass = revealRcloneSecret(mailboxPass)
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
		APIBaseURL:      protonDriveDefaultAPIBase,
		Client:          &http.Client{Timeout: 0},
	}
}

func (p *ProtonDriveManager) cacheKey() string {
	return fmt.Sprintf("proton|%s|%s|%s", p.Username, p.ClientUID, p.RefreshToken)
}

func (p *ProtonDriveManager) getSession(ctx context.Context) (*protonSessionCacheEntry, error) {
	key := p.cacheKey()
	protonSessionCacheMu.Lock()
	var prevEntry protonSessionCacheEntry
	hasPrev := false
	if entry, ok := protonSessionCache[key]; ok {
		prevEntry = entry
		hasPrev = true
		if entry.accessToken != "" && time.Now().Before(entry.expiresAt) {
			protonSessionCacheMu.Unlock()
			return &entry, nil
		}
	}
	protonSessionCacheMu.Unlock()

	uid := p.ClientUID
	accessTok := p.AccessToken
	refreshTok := p.RefreshToken
	if hasPrev {
		if prevEntry.uid != "" {
			uid = prevEntry.uid
		}
		if prevEntry.refreshToken != "" {
			refreshTok = prevEntry.refreshToken
		}
		// Previous cached access token expired; force refresh if we have a refresh token
		if refreshTok != "" {
			accessTok = ""
		}
	}

	// If UID and RefreshToken are present and we need a fresh token, refresh via POST /auth/refresh
	if uid != "" && refreshTok != "" && accessTok == "" {
		refPayload, _ := json.Marshal(map[string]any{
			"ResponseType": "token",
			"GrantType":    "refresh_token",
			"RefreshToken": refreshTok,
			"RedirectURI":  "https://protonmail.com",
		})
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, p.APIBaseURL+"/auth/refresh", bytes.NewReader(refPayload))
		if err == nil {
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("x-pm-appversion", protonDriveAppVersion)
			req.Header.Set("x-pm-uid", uid)
			req.Header.Set("User-Agent", protonDriveUserAgent)
			if resp, err := p.Client.Do(req); err == nil {
				b, _ := io.ReadAll(resp.Body)
				resp.Body.Close()
				var refRes struct {
					Code         int    `json:"Code"`
					AccessToken  string `json:"AccessToken"`
					RefreshToken string `json:"RefreshToken"`
					UID          string `json:"UID"`
				}
				if json.Unmarshal(b, &refRes) == nil && refRes.AccessToken != "" {
					accessTok = refRes.AccessToken
					if refRes.RefreshToken != "" {
						refreshTok = refRes.RefreshToken
					}
					if refRes.UID != "" {
						uid = refRes.UID
					}
				}
			}
		}
	}

	if uid == "" || accessTok == "" {
		return nil, fmt.Errorf("protondrive session credentials required: provide Client UID (client_uid) and Access/Refresh Token from rclone.conf [protondrive] in Host Manager")
	}

	entry := protonSessionCacheEntry{
		uid:          uid,
		accessToken:  accessTok,
		refreshToken: refreshTok,
		shareID:      p.ShareID,
		rootLinkID:   p.RootFolderID,
		expiresAt:    time.Now().Add(45 * time.Minute),
	}

	// Resolve default Proton Drive ShareID and RootLinkID if not already provided
	if entry.shareID == "" || entry.rootLinkID == "" {
		if b, err := p.doProtonJSON(ctx, &entry, http.MethodGet, "/drive/shares", nil); err == nil {
			var sharesRes struct {
				Code   int `json:"Code"`
				Shares []struct {
					ShareID string `json:"ShareID"`
					Type    int    `json:"Type"`
					LinkID  string `json:"LinkID"`
				} `json:"Shares"`
			}
			if json.Unmarshal(b, &sharesRes) == nil && len(sharesRes.Shares) > 0 {
				chosen := sharesRes.Shares[0]
				for _, sh := range sharesRes.Shares {
					if sh.Type == 1 { // Primary main volume share
						chosen = sh
						break
					}
				}
				if entry.shareID == "" {
					entry.shareID = chosen.ShareID
				}
				if entry.rootLinkID == "" {
					entry.rootLinkID = chosen.LinkID
				}
			}
		}
		if entry.shareID != "" && entry.rootLinkID == "" {
			if b, err := p.doProtonJSON(ctx, &entry, http.MethodGet, "/drive/shares/"+entry.shareID, nil); err == nil {
				var shDetail struct {
					LinkID string `json:"LinkID"`
				}
				if json.Unmarshal(b, &shDetail) == nil && shDetail.LinkID != "" {
					entry.rootLinkID = shDetail.LinkID
				}
			}
		}
	}

	protonSessionCacheMu.Lock()
	protonSessionCache[key] = entry
	protonSessionCacheMu.Unlock()
	return &entry, nil
}

func (p *ProtonDriveManager) doProtonJSON(ctx context.Context, sess *protonSessionCacheEntry, method, relPath string, payload any) ([]byte, error) {
	var bodyReader io.Reader
	if payload != nil {
		b, err := json.Marshal(payload)
		if err != nil {
			logger.Errorf("[ProtonDrive] ProtonDriveManager.doProtonJSON: json.Marshal failed: %v", err)
			return nil, err
		}
		bodyReader = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, p.APIBaseURL+relPath, bodyReader)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.doProtonJSON: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	req.Header.Set("x-pm-appversion", protonDriveAppVersion)
	req.Header.Set("x-pm-uid", sess.uid)
	req.Header.Set("Authorization", "Bearer "+sess.accessToken)
	req.Header.Set("User-Agent", protonDriveUserAgent)
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.doProtonJSON: p.Client.Do failed: %v", err)
		return nil, fmt.Errorf("protondrive API request failed: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("protondrive HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	return body, nil
}

// GetProtonDriveFiles lists folders and files in Proton Drive.
func GetProtonDriveFiles(cfg *config.UploadConfig, folderID string, noCache ...bool) (*ProtonDriveListResponse, error) {
	return GetProtonDriveFilesPage(cfg, folderID, "", noCache...)
}

// GetProtonDriveFilesPage lists a single page of folders and files in Proton Drive.
func GetProtonDriveFilesPage(cfg *config.UploadConfig, folderID, pageToken string, noCache ...bool) (*ProtonDriveListResponse, error) {
	mgr := NewProtonDriveManager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListFolderPage(context.Background(), folderID, token)
	}
	return cache.CachedHostList("protondrive", cfg, folderID, noCache, func() (*ProtonDriveListResponse, error) {
		return mgr.ListFolderPage(context.Background(), folderID, "")
	})
}

func (p *ProtonDriveManager) ListFolder(ctx context.Context, folderID string) (*ProtonDriveListResponse, error) {
	return p.ListFolderPage(ctx, folderID, "")
}

func (p *ProtonDriveManager) ListFolderPage(ctx context.Context, folderID, pageToken string) (*ProtonDriveListResponse, error) {
	sess, err := p.getSession(ctx)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.ListFolderPage: p.getSession failed: %v", err)
		return nil, err
	}
	targetLinkID := strings.TrimSpace(folderID)
	if targetLinkID == "" || targetLinkID == "0" || targetLinkID == "/" || strings.EqualFold(targetLinkID, "root") {
		targetLinkID = sess.rootLinkID
	}
	if sess.shareID == "" || targetLinkID == "" {
		return nil, fmt.Errorf("protondrive shareID or root folder LinkID could not be resolved")
	}

	pageNum := 0
	if cleanToken := strings.TrimSpace(pageToken); cleanToken != "" {
		if n, convErr := strconv.Atoi(cleanToken); convErr == nil && n >= 0 {
			pageNum = n
		}
	}
	const pageSize = 150
	rel := fmt.Sprintf("/drive/shares/%s/folders/%s/children?Page=%d&PageSize=%d", sess.shareID, targetLinkID, pageNum, pageSize)
	body, err := p.doProtonJSON(ctx, sess, http.MethodGet, rel, nil)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.ListFolderPage: p.doProtonJSON failed: %v", err)
		return nil, err
	}

	var chRes struct {
		Code  int `json:"Code"`
		Links []struct {
			LinkID     string `json:"LinkID"`
			ParentID   string `json:"ParentLinkID"`
			Type       int    `json:"Type"` // 1 = Folder, 2 = File
			Name       string `json:"Name"`
			Size       int64  `json:"Size"`
			MIMEType   string `json:"MIMEType"`
			CreateTime int64  `json:"CreateTime"`
			ModifyTime int64  `json:"ModifyTime"`
		} `json:"Links"`
	}
	if err := json.Unmarshal(body, &chRes); err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.ListFolder: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed parsing protondrive children response: %w", err)
	}

	out := &ProtonDriveListResponse{
		Msg:    "OK",
		Status: 200,
		Result: ProtonDriveListResult{
			Folders: make([]ProtonDriveFolder, 0),
			Files:   make([]ProtonDriveFile, 0),
		},
	}

	for _, lnk := range chRes.Links {
		if lnk.Type == 1 {
			out.Result.Folders = append(out.Result.Folders, ProtonDriveFolder{
				ID:    lnk.LinkID,
				FldID: lnk.LinkID,
				Name:  lnk.Name,
				Code:  lnk.LinkID,
			})
		} else {
			ts := lnk.ModifyTime
			if ts == 0 {
				ts = lnk.CreateTime
			}
			upStr := ""
			if ts > 0 {
				upStr = time.Unix(ts, 0).UTC().Format(time.RFC3339)
			}
			dlURL := fmt.Sprintf("https://drive.proton.me/u/0/%s/%s", sess.shareID, lnk.LinkID)
			out.Result.Files = append(out.Result.Files, ProtonDriveFile{
				ID:          lnk.LinkID,
				FileCode:    lnk.LinkID,
				Name:        lnk.Name,
				Title:       lnk.Name,
				Size:        lnk.Size,
				Uploaded:    upStr,
				DownloadURL: dlURL,
				MimeType:    lnk.MIMEType,
				FldID:       targetLinkID,
			})
		}
	}

	hasMore := len(chRes.Links) >= pageSize
	nextTok := ""
	if hasMore {
		nextTok = strconv.Itoa(pageNum + 1)
	}
	out.Pagination = config.PaginationMeta{
		NextToken: nextTok,
		HasMore:   hasMore,
		Total:     len(out.Result.Folders) + len(out.Result.Files),
	}

	logger.Infof("[ProtonDrive] Listed folder=%s page=%d: Folders=%d Files=%d HasMore=%v", targetLinkID, pageNum, len(out.Result.Folders), len(out.Result.Files), hasMore)
	return out, nil
}

func (p *ProtonDriveManager) GetFiles(folderID string) (any, error) {
	resp, err := p.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.GetFiles: p.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (p *ProtonDriveManager) GetFolders(folderID string) (any, error) {
	resp, err := p.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.GetFolders: p.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (p *ProtonDriveManager) CreateFolder(parentID string, name string) error {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return fmt.Errorf("folder name is required")
	}
	ctx := context.Background()
	sess, err := p.getSession(ctx)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.CreateFolder: p.getSession failed: %v", err)
		return err
	}
	parentLink := strings.TrimSpace(parentID)
	if parentLink == "" || parentLink == "0" || parentLink == "/" || strings.EqualFold(parentLink, "root") {
		parentLink = sess.rootLinkID
	}
	rel := fmt.Sprintf("/drive/shares/%s/folders", sess.shareID)
	_, err = p.doProtonJSON(ctx, sess, http.MethodPost, rel, map[string]any{
		"Name":         cleanName,
		"ParentLinkID": parentLink,
	})
	return err
}

func (p *ProtonDriveManager) DeleteFile(fileID string) error {
	cleanID := strings.TrimSpace(fileID)
	if cleanID == "" {
		return fmt.Errorf("linkID is required")
	}
	ctx := context.Background()
	sess, err := p.getSession(ctx)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.DeleteFile: p.getSession failed: %v", err)
		return err
	}
	rel := fmt.Sprintf("/drive/shares/%s/links/delete_multiple", sess.shareID)
	_, err = p.doProtonJSON(ctx, sess, http.MethodPost, rel, map[string]any{
		"LinkIDs": []string{cleanID},
	})
	return err
}

func (p *ProtonDriveManager) DeleteFolder(folderID string) error {
	return p.DeleteFile(folderID)
}

func (p *ProtonDriveManager) RenameFile(fileID string, newName string) error {
	cleanID := strings.TrimSpace(fileID)
	cleanName := strings.TrimSpace(newName)
	if cleanID == "" || cleanName == "" {
		return fmt.Errorf("linkID and newName are required")
	}
	ctx := context.Background()
	sess, err := p.getSession(ctx)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.RenameFile: p.getSession failed: %v", err)
		return err
	}
	rel := fmt.Sprintf("/drive/shares/%s/links/%s/rename", sess.shareID, cleanID)
	_, err = p.doProtonJSON(ctx, sess, http.MethodPut, rel, map[string]any{
		"Name": cleanName,
	})
	return err
}

func (p *ProtonDriveManager) RenameFolder(folderID string, newName string) error {
	return p.RenameFile(folderID, newName)
}

func (p *ProtonDriveManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpFile := filepath.Join(os.TempDir(), fmt.Sprintf("proton_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return p.UploadFileFromFile(tmpFile, "", nil)
}

func (p *ProtonDriveManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return p.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

func (p *ProtonDriveManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	sess, err := p.getSession(ctx)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.UploadFileFromFileWithContext: p.getSession failed: %v", err)
		return nil, err
	}

	f, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open local file: %w", err)
	}
	defer f.Close()

	stat, err := f.Stat()
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.UploadFileFromFileWithContext: f.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat local file: %w", err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)

	parentLink := strings.TrimSpace(folderID)
	if parentLink == "" || parentLink == "0" || parentLink == "/" || strings.EqualFold(parentLink, "root") {
		parentLink = sess.rootLinkID
	}

	// Step 1: Create draft file & revision on Proton Drive
	createRel := fmt.Sprintf("/drive/shares/%s/files", sess.shareID)
	createBody, err := p.doProtonJSON(ctx, sess, http.MethodPost, createRel, map[string]any{
		"Name":         fileName,
		"ParentLinkID": parentLink,
		"MIMEType":     "application/octet-stream",
	})
	if err != nil {
		logger.Errorf("[ProtonDrive] ProtonDriveManager.UploadFileFromFileWithContext: p.doProtonJSON failed: %v", err)
		return nil, fmt.Errorf("protondrive create file failed: %w", err)
	}

	var createRes struct {
		File struct {
			ID         string `json:"ID"`
			RevisionID string `json:"RevisionID"`
		} `json:"File"`
	}
	_ = json.Unmarshal(createBody, &createRes)
	linkID := createRes.File.ID
	revID := createRes.File.RevisionID

	startTime := time.Now()
	progressTracker := &progress.HostProgressReader{
		HostName:   "ProtonDrive",
		Total:      fileSize,
		StartTime:  startTime,
		LastReport: startTime,
		ProgressFn: progressFn,
	}

	numBlocks := int((fileSize + protonDriveBlockSize - 1) / protonDriveBlockSize)
	if numBlocks == 0 {
		numBlocks = 1
	}

	var blockSpecs []map[string]any
	for i := 1; i <= numBlocks; i++ {
		sz := int64(protonDriveBlockSize)
		if int64(i)*sz > fileSize {
			sz = fileSize - int64(i-1)*sz
		}
		blockSpecs = append(blockSpecs, map[string]any{
			"Index": i,
			"Size":  sz,
		})
	}

	var uploadLinks []struct {
		Index int    `json:"Index"`
		URL   string `json:"BareURL"`
		Token string `json:"Token"`
	}
	if linkID == "" || revID == "" {
		return nil, fmt.Errorf("protondrive failed to create file revision (missing linkID or revID)")
	}
	blkBody, blkErr := p.doProtonJSON(ctx, sess, http.MethodPost, "/drive/blocks", map[string]any{
		"ShareID":    sess.shareID,
		"LinkID":     linkID,
		"RevisionID": revID,
		"BlockList":  blockSpecs,
	})
	if blkErr != nil {
		return nil, fmt.Errorf("protondrive block request failed: %w", blkErr)
	}
	var blkRes struct {
		UploadLinks []struct {
			Index int    `json:"Index"`
			URL   string `json:"BareURL"`
			Token string `json:"Token"`
		} `json:"UploadLinks"`
	}
	if err := json.Unmarshal(blkBody, &blkRes); err != nil {
		return nil, fmt.Errorf("protondrive invalid block response: %w", err)
	}
	uploadLinks = blkRes.UploadLinks
	if len(blockSpecs) > 0 && len(uploadLinks) == 0 {
		return nil, fmt.Errorf("protondrive returned 0 upload links for %d block(s)", len(blockSpecs))
	}

	for idx, ul := range uploadLinks {
		offset := int64(idx) * protonDriveBlockSize
		sz := fileSize - offset
		if sz > protonDriveBlockSize {
			sz = protonDriveBlockSize
		}
		chunk := make([]byte, sz)
		if sz > 0 {
			if _, rErr := io.ReadFull(f, chunk); rErr != nil && rErr != io.EOF && rErr != io.ErrUnexpectedEOF {
				return nil, fmt.Errorf("protondrive failed reading block %d: %w", idx, rErr)
			}
		}

		var bBuf bytes.Buffer
		mw := multipart.NewWriter(&bBuf)
		fw, _ := mw.CreateFormFile("Block", "blob")
		_, _ = fw.Write(chunk)
		_ = mw.Close()

		progressTracker.Reader = bytes.NewReader(bBuf.Bytes())
		uReq, err := http.NewRequestWithContext(ctx, http.MethodPost, ul.URL, progressTracker)
		if err != nil {
			logger.Errorf("[ProtonDrive] ProtonDriveManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
			return nil, err
		}
		uReq.ContentLength = int64(bBuf.Len())
		uReq.Header.Set("Content-Type", mw.FormDataContentType())
		uReq.Header.Set("x-pm-appversion", protonDriveAppVersion)
		uReq.Header.Set("x-pm-uid", sess.uid)
		uReq.Header.Set("Authorization", "Bearer "+sess.accessToken)
		uReq.Header.Set("pm-storage-token", ul.Token)

		uResp, err := p.Client.Do(uReq)
		if err != nil {
			logger.Errorf("[ProtonDrive] ProtonDriveManager.UploadFileFromFileWithContext: p.Client.Do failed: %v", err)
			return nil, err
		}
		uBody, _ := io.ReadAll(io.LimitReader(uResp.Body, 4096))
		uResp.Body.Close()
		if uResp.StatusCode < 200 || uResp.StatusCode >= 300 {
			return nil, fmt.Errorf("protondrive block %d upload failed with HTTP %d: %s", idx, uResp.StatusCode, string(uBody))
		}
	}

	commitRel := fmt.Sprintf("/drive/shares/%s/files/%s/revisions/%s", sess.shareID, linkID, revID)
	if _, commitErr := p.doProtonJSON(ctx, sess, http.MethodPut, commitRel, map[string]any{
		"State": 1,
	}); commitErr != nil {
		return nil, fmt.Errorf("protondrive commit revision failed: %w", commitErr)
	}

	if progressFn != nil {
		elapsed := time.Since(startTime).Seconds()
		var speed float64
		if elapsed > 0 {
			speed = float64(fileSize) / elapsed
		}
		progressFn(fileSize, fileSize, speed, 100.0)
	}

	shareURL := fmt.Sprintf("https://drive.proton.me/u/0/%s/%s", sess.shareID, linkID)
	logger.Infof("[ProtonDrive] Upload completed: %s (LinkID=%s, URL=%s)", fileName, linkID, shareURL)
	return map[string]any{
		"status":   200,
		"filecode": linkID,
		"filename": fileName,
		"url":      shareURL,
	}, nil
}

func revealRcloneSecret(obscured string) string { return obscure.Reveal(obscured) }
