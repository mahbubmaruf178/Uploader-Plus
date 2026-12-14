package pikpak

import (
	"bytes"
	"context"
	"crypto/md5"
	"crypto/sha1"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/crypto"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/pacer"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

// Constants modeled after github.com/rclone/rclone/backend/pikpak.
const (
	rclonePikPakClientID      = "YNxT9w7GMdWvEOKa"
	rclonePikPakClientSecret  = "dbw2OtmVEeuUvIptb1Coyg"
	rclonePikPakClientVersion = "1.21.0"
	rclonePikPakPackageName   = "com.pikcloud.pikpak"
	rclonePikPakDefaultUA     = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0"
	pikpakDefaultChunkSize    = 10 * 1024 * 1024 // 10 MiB multipart chunk size
)

// pikpakCaptchaSalts are the chained MD5 salts used by rclone/PikPak shield verification.
var pikpakCaptchaSalts = []string{
	"Gez0T9ijiI9WCeTsKSg325",
	"tc22121099",
	"z6257865",
	"Jp92652578",
	"s202579960",
	"D128995027",
	"I67892512",
}

type pikpakSessionCacheEntry struct {
	accessToken  string
	refreshToken string
	userID       string
	captchaToken string
	expiresAt    time.Time
}

var (
	rclonePikPakSessionCache   = make(map[string]pikpakSessionCacheEntry)
	rclonePikPakSessionCacheMu sync.Mutex
)

// InvalidateSessionCache clears all cached PikPak auth sessions so updated credentials or device IDs take effect immediately.
func InvalidateSessionCache() {
	rclonePikPakSessionCacheMu.Lock()
	clear(rclonePikPakSessionCache)
	rclonePikPakSessionCacheMu.Unlock()
}

// PikPakManager implements domain.HostFileManager modeled after rclone/backend/pikpak.
type PikPakManager struct {
	Config config.UploadConfig
	Client *http.Client
}

// NewPikPakManager creates a new rclone-compatible PikPak driver instance.
func NewPikPakManager(cfg config.UploadConfig) *PikPakManager {
	return &PikPakManager{
		Config: cfg,
		Client: &http.Client{Timeout: 0},
	}
}

func (p *PikPakManager) deviceID() string {
	if custom := strings.TrimSpace(p.Config.DeviceID); custom != "" {
		return custom
	}
	seed := "rclone-pikpak|" + strings.TrimSpace(p.Config.Title) + "|" + strings.TrimSpace(p.Config.Username)
	sum := md5.Sum([]byte(seed))
	return hex.EncodeToString(sum[:])
}

func (p *PikPakManager) userAgent() string {
	if appCfg, err := config.GetAppConfig(); err == nil && appCfg != nil {
		if ua := strings.TrimSpace(appCfg.UserAgent); ua != "" {
			return ua
		}
	}
	return rclonePikPakDefaultUA
}

func (p *PikPakManager) resolveRootFolder(folderID string) string {
	f := strings.TrimSpace(folderID)
	if f != "" && f != "/" && f != "0" && f != "root" {
		return f
	}
	root := strings.TrimSpace(p.Config.RootFolderID)
	if root != "" && root != "/" && root != "0" && root != "root" {
		return root
	}
	return ""
}

func computePikPakCaptchaSign(deviceID, timestamp string) string {
	str := rclonePikPakClientID + rclonePikPakClientVersion + rclonePikPakPackageName + deviceID + timestamp
	for _, salt := range pikpakCaptchaSalts {
		sum := md5.Sum([]byte(str + salt))
		str = hex.EncodeToString(sum[:])
	}
	return "1." + str
}

func (p *PikPakManager) fetchCaptchaToken(ctx context.Context, action, userID, email string) string {
	devID := p.deviceID()
	ts := strconv.FormatInt(time.Now().UnixMilli(), 10)
	meta := map[string]string{
		"captcha_sign":   computePikPakCaptchaSign(devID, ts),
		"client_version": rclonePikPakClientVersion,
		"package_name":   rclonePikPakPackageName,
		"timestamp":      ts,
		"user_id":        userID,
	}
	if email != "" {
		meta["email"] = email
		meta["username"] = email
	}
	payload := map[string]any{
		"client_id":     rclonePikPakClientID,
		"action":        action,
		"device_id":     devID,
		"captcha_token": "",
		"meta":          meta,
		"redirect_uri":  "https://api.mypikpak.com/v1/auth/callback",
	}
	b, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://user.mypikpak.com/v1/shield/captcha/init", bytes.NewReader(b))
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.fetchCaptchaToken: http.NewRequestWithContext failed: %v", err)
		return ""
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", p.userAgent())
	req.Header.Set("X-Device-Id", devID)

	httpClient := &http.Client{Timeout: 20 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.fetchCaptchaToken: httpClient.Do failed: %v", err)
		return ""
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	var res struct {
		CaptchaToken string `json:"captcha_token"`
	}
	_ = json.Unmarshal(body, &res)
	return strings.TrimSpace(res.CaptchaToken)
}

// isPikPakJWT reports whether raw looks like a JWT Bearer Access Token (such as a PikPak
// Personal Access Token generated under Account & Security -> Connected Apps -> Personal Access Tokens).
func isPikPakJWT(raw string) bool {
	s := strings.TrimSpace(raw)
	s = strings.TrimSpace(strings.TrimPrefix(s, "Bearer "))
	s = strings.TrimSpace(strings.TrimPrefix(s, "bearer "))
	if !strings.HasPrefix(s, "eyJ") {
		return false
	}
	parts := strings.Split(s, ".")
	return len(parts) == 3 && len(parts[0]) > 8 && len(parts[1]) > 8 && len(parts[2]) > 8
}

func cleanBearerToken(raw string) string {
	s := strings.TrimSpace(raw)
	if len(s) >= 7 && strings.EqualFold(s[:7], "bearer ") {
		s = strings.TrimSpace(s[7:])
	}
	return s
}

func (p *PikPakManager) GetAccessToken(ctx context.Context) (string, string, error) {
	return p.getAccessToken(ctx)
}
func (p *PikPakManager) getAccessToken(ctx context.Context) (string, string, error) {
	refreshToken := strings.TrimSpace(p.Config.RefreshToken)
	username := strings.TrimSpace(p.Config.Username)
	rawPass := strings.TrimSpace(p.Config.Pass)
	apiKey := strings.TrimSpace(p.Config.APIKey)
	devID := p.deviceID()
	directBearer := ""

	// Support pasting token JSON ({"access_token":"...","refresh_token":"..."}) in refresh_token or api_key
	for _, candidate := range []string{refreshToken, apiKey} {
		if strings.HasPrefix(candidate, "{") && (strings.Contains(candidate, "refresh_token") || strings.Contains(candidate, "access_token")) {
			var tokObj struct {
				AccessToken  string `json:"access_token"`
				RefreshToken string `json:"refresh_token"`
			}
			if json.Unmarshal([]byte(candidate), &tokObj) == nil {
				if tokObj.RefreshToken != "" {
					refreshToken = strings.TrimSpace(tokObj.RefreshToken)
				}
				if tokObj.AccessToken != "" {
					directBearer = cleanBearerToken(tokObj.AccessToken)
				}
			}
		}
	}

	// 0. PikPak Personal Access Token (PAT) / Direct JWT Bearer Token (eyJ...)
	// Personal Access Tokens from PikPak Settings -> Connected Apps are ready-to-use RS256 JWTs
	// and must be sent directly as `Authorization: Bearer <token>` without calling /v1/auth/token or /v1/auth/signin.
	for _, candidate := range []string{apiKey, refreshToken} {
		if candidate == "" {
			continue
		}
		if isPikPakJWT(candidate) || (len(candidate) >= 7 && strings.EqualFold(candidate[:7], "bearer ")) {
			return cleanBearerToken(candidate), "", nil
		}
	}
	// If a JSON payload only supplied access_token without a refresh_token, use it directly.
	if directBearer != "" && (refreshToken == "" || strings.HasPrefix(refreshToken, "{")) {
		return directBearer, "", nil
	}

	cacheKey := fmt.Sprintf("rclone_pikpak|%s|%s|%s|%s", devID, username, refreshToken, apiKey)
	rclonePikPakSessionCacheMu.Lock()
	if entry, ok := rclonePikPakSessionCache[cacheKey]; ok {
		if entry.accessToken != "" && time.Now().Before(entry.expiresAt) {
			rclonePikPakSessionCacheMu.Unlock()
			return entry.accessToken, entry.captchaToken, nil
		}
		if entry.refreshToken != "" {
			refreshToken = entry.refreshToken
		}
	}
	rclonePikPakSessionCacheMu.Unlock()

	httpClient := &http.Client{Timeout: 30 * time.Second}

	// 1. OAuth Refresh Token flow (user.mypikpak.com/v1/auth/token)
	var refreshErr error
	if refreshToken != "" && !strings.HasPrefix(refreshToken, "{") {
		payload := map[string]string{
			"client_id":     rclonePikPakClientID,
			"client_secret": rclonePikPakClientSecret,
			"grant_type":    "refresh_token",
			"refresh_token": refreshToken,
		}
		b, _ := json.Marshal(payload)
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://user.mypikpak.com/v1/auth/token", bytes.NewReader(b))
		if err == nil {
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("User-Agent", p.userAgent())
			req.Header.Set("X-Device-Id", devID)
			if resp, rErr := httpClient.Do(req); rErr == nil {
				body, _ := io.ReadAll(resp.Body)
				resp.Body.Close()
				if resp.StatusCode >= 200 && resp.StatusCode < 300 {
					var tok struct {
						AccessToken  string `json:"access_token"`
						RefreshToken string `json:"refresh_token"`
						Sub          string `json:"sub"`
						ExpiresIn    int    `json:"expires_in"`
					}
					if json.Unmarshal(body, &tok) == nil && tok.AccessToken != "" {
						capTok := p.fetchCaptchaToken(ctx, "GET:/drive/v1/files", tok.Sub, "")
						rclonePikPakSessionCacheMu.Lock()
						rclonePikPakSessionCache[cacheKey] = pikpakSessionCacheEntry{
							accessToken:  tok.AccessToken,
							refreshToken: tok.RefreshToken,
							userID:       tok.Sub,
							captchaToken: capTok,
							expiresAt:    time.Now().Add(45 * time.Minute),
						}
						rclonePikPakSessionCacheMu.Unlock()
						return tok.AccessToken, capTok, nil
					}
				} else {
					refreshErr = fmt.Errorf("PikPak token refresh failed (HTTP %d): %s", resp.StatusCode, strings.TrimSpace(string(body)))
				}
			} else {
				refreshErr = fmt.Errorf("PikPak token refresh request failed: %w", rErr)
			}
		}
	}

	// 2. Direct bearer access token in api_key (preferred over password login)
	if apiKey != "" && !strings.HasPrefix(apiKey, "{") {
		return cleanBearerToken(apiKey), "", nil
	}
	if directBearer != "" {
		return directBearer, "", nil
	}

	// 3. Username + Password flow with shield captcha/init
	if username != "" && rawPass != "" {
		passwordsToTry := []string{rawPass}
		if revealed := revealRcloneSecret(rawPass); revealed != "" && revealed != rawPass {
			passwordsToTry = []string{revealed, rawPass}
		}

		var lastErr error
		for _, password := range passwordsToTry {
			captchaToken := p.fetchCaptchaToken(ctx, "POST:/v1/auth/signin", "", username)
			payload := map[string]string{
				"client_id":     rclonePikPakClientID,
				"client_secret": rclonePikPakClientSecret,
				"username":      username,
				"password":      password,
				"captcha_token": captchaToken,
			}
			b, _ := json.Marshal(payload)
			req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://user.mypikpak.com/v1/auth/signin", bytes.NewReader(b))
			if err != nil {
				logger.Errorf("[PikPak] PikPakManager.getAccessToken: http.NewRequestWithContext failed: %v", err)
				lastErr = err
				continue
			}
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("User-Agent", p.userAgent())
			req.Header.Set("X-Device-Id", devID)
			if captchaToken != "" {
				req.Header.Set("X-Captcha-Token", captchaToken)
			}

			resp, err := httpClient.Do(req)
			if err != nil {
				logger.Errorf("[PikPak] PikPakManager.getAccessToken: httpClient.Do failed: %v", err)
				lastErr = fmt.Errorf("pikpak signin request failed: %w", err)
				continue
			}
			body, _ := io.ReadAll(resp.Body)
			resp.Body.Close()

			if resp.StatusCode >= 200 && resp.StatusCode < 300 {
				var tok struct {
					AccessToken  string `json:"access_token"`
					RefreshToken string `json:"refresh_token"`
					Sub          string `json:"sub"`
				}
				if err := json.Unmarshal(body, &tok); err == nil && tok.AccessToken != "" {
					apiCapTok := p.fetchCaptchaToken(ctx, "GET:/drive/v1/files", tok.Sub, username)
					if apiCapTok == "" {
						apiCapTok = captchaToken
					}
					rclonePikPakSessionCacheMu.Lock()
					rclonePikPakSessionCache[cacheKey] = pikpakSessionCacheEntry{
						accessToken:  tok.AccessToken,
						refreshToken: tok.RefreshToken,
						userID:       tok.Sub,
						captchaToken: apiCapTok,
						expiresAt:    time.Now().Add(45 * time.Minute),
					}
					rclonePikPakSessionCacheMu.Unlock()
					return tok.AccessToken, apiCapTok, nil
				}
			}
			bodyStr := string(body)
			if resp.StatusCode == http.StatusBadRequest && (strings.Contains(bodyStr, "captcha_required") || strings.Contains(bodyStr, `"error_code":4001`)) {
				lastErr = fmt.Errorf("PikPak requires interactive safety verification for password sign-in (error 4001). Generate a Personal Access Token in PikPak Settings -> Connected Apps and paste it in Host Manager -> Edit PikPak Account")
				break
			}
			if strings.Contains(strings.ToLower(bodyStr), "too frequent") || resp.StatusCode == http.StatusTooManyRequests {
				lastErr = fmt.Errorf("PikPak rate-limited this request (%d): reduce concurrent uploads or wait a moment before retrying", resp.StatusCode)
				break
			}
			lastErr = fmt.Errorf("pikpak signin failed (%d): %s", resp.StatusCode, bodyStr)
		}
		return "", "", lastErr
	}

	if refreshErr != nil {
		return "", "", refreshErr
	}

	return "", "", fmt.Errorf("pikpak credentials required (Personal Access Token, refresh_token, or username + password)")
}

func (p *PikPakManager) setHeaders(req *http.Request, token, captchaToken string) {
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	req.Header.Set("User-Agent", p.userAgent())
	req.Header.Set("X-Device-Id", p.deviceID())
	if captchaToken != "" {
		req.Header.Set("X-Captcha-Token", captchaToken)
	}
}

// calcPikPakGCID calculates PikPak's Global Content ID (GCID) exactly like rclone/backend/pikpak/gcid.go.
func calcPikPakGCID(filePath string, fileSize int64) (string, error) {
	f, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[PikPak] calcPikPakGCID: os.Open failed: %v", err)
		return "", err
	}
	defer f.Close()

	blockSize := int64(256 * 1024) // 256 KiB min block size
	if fileSize > 0 {
		for fileSize/blockSize > 512 && blockSize < 2*1024*1024 {
			blockSize *= 2
		}
	}

	outerHash := sha1.New()
	buf := make([]byte, blockSize)
	for {
		n, rErr := io.ReadFull(f, buf)
		if n > 0 {
			blockSum := sha1.Sum(buf[:n])
			_, _ = outerHash.Write(blockSum[:])
		}
		if rErr == io.EOF || rErr == io.ErrUnexpectedEOF {
			break
		}
		if rErr != nil {
			logger.Errorf("[PikPak] calcPikPakGCID error: %v", rErr)
			return "", rErr
		}
	}
	return strings.ToUpper(hex.EncodeToString(outerHash.Sum(nil))), nil
}

// GetPikPakFiles lists files and folders from an authenticated PikPak account (rclone style).
func GetPikPakFiles(cfg config.UploadConfig, folderID string, noCache ...bool) (*PikPakListResponse, error) {
	return GetPikPakFilesPage(cfg, folderID, "", noCache...)
}

// GetPikPakFilesPage lists a single page of files and folders from an authenticated PikPak account.
func GetPikPakFilesPage(cfg config.UploadConfig, folderID, pageToken string, noCache ...bool) (*PikPakListResponse, error) {
	mgr := NewPikPakManager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListFolderPage(context.Background(), folderID, token)
	}
	return cache.CachedHostList("pikpak", &mgr.Config, mgr.resolveRootFolder(folderID), noCache, func() (*PikPakListResponse, error) {
		return mgr.ListFolderPage(context.Background(), folderID, "")
	})
}

func (p *PikPakManager) ListFolder(ctx context.Context, folderID string) (*PikPakListResponse, error) {
	return p.ListFolderPage(ctx, folderID, "")
}

func (p *PikPakManager) ListFolderPage(ctx context.Context, folderID, pageToken string) (*PikPakListResponse, error) {
	// If user configured share_id on a pikpak entry, delegate to PikPakShareManager seamlessly
	if strings.TrimSpace(p.Config.ShareID) != "" {
		return NewPikPakShareManager(p.Config).ListFolderPage(ctx, folderID, pageToken)
	}

	token, captchaToken, err := p.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.ListFolderPage: p.getAccessToken failed: %v", err)
		return nil, err
	}

	parentID := p.resolveRootFolder(folderID)
	params := url.Values{}
	params.Set("parent_id", parentID)
	params.Set("limit", "100")
	params.Set("thumbnail_size", "SIZE_MEDIUM")
	params.Set("with_audit", "true")
	params.Set("filters", `{"trashed":{"eq":false},"phase":{"eq":"PHASE_TYPE_COMPLETE"}}`)
	if cleanToken := strings.TrimSpace(pageToken); cleanToken != "" {
		params.Set("page_token", cleanToken)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api-drive.mypikpak.com/drive/v1/files?"+params.Encode(), nil)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.ListFolderPage: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	p.setHeaders(req, token, captchaToken)

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.ListFolderPage: httpClient.Do failed: %v", err)
		return nil, fmt.Errorf("pikpak files list failed: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("pikpak files api error (%d): %s", resp.StatusCode, string(body))
	}

	return parsePikPakFilesJSON(body, parentID, "")
}

func (p *PikPakManager) GetFiles(folderID string) (any, error) {
	resp, err := p.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.GetFiles: p.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (p *PikPakManager) GetFolders(folderID string) (any, error) {
	resp, err := p.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.GetFolders: p.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (p *PikPakManager) CreateFolder(parentID string, name string) error {
	if strings.TrimSpace(name) == "" {
		return fmt.Errorf("folder name is required")
	}
	ctx := context.Background()
	token, captchaToken, err := p.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.CreateFolder: p.getAccessToken failed: %v", err)
		return err
	}

	payload := map[string]any{
		"kind":      "drive#folder",
		"parent_id": p.resolveRootFolder(parentID),
		"name":      strings.TrimSpace(name),
	}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api-drive.mypikpak.com/drive/v1/files", bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.CreateFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	p.setHeaders(req, token, captchaToken)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.CreateFolder: httpClient.Do failed: %v", err)
		return fmt.Errorf("pikpak create folder failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("pikpak create folder error (%d): %s", resp.StatusCode, string(body))
	}
	return nil
}

func (p *PikPakManager) DeleteFile(fileID string) error {
	if strings.TrimSpace(fileID) == "" {
		return fmt.Errorf("fileID is required")
	}
	ctx := context.Background()
	token, captchaToken, err := p.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.DeleteFile: p.getAccessToken failed: %v", err)
		return err
	}

	payload := map[string]any{
		"ids": []string{strings.TrimSpace(fileID)},
	}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api-drive.mypikpak.com/drive/v1/files:batchTrash", bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.DeleteFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	p.setHeaders(req, token, captchaToken)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.DeleteFile: httpClient.Do failed: %v", err)
		return fmt.Errorf("pikpak delete failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("pikpak delete error (%d): %s", resp.StatusCode, string(body))
	}
	return nil
}

func (p *PikPakManager) DeleteFolder(folderID string) error {
	return p.DeleteFile(folderID)
}

func (p *PikPakManager) RenameFile(fileID string, newName string) error {
	if strings.TrimSpace(fileID) == "" || strings.TrimSpace(newName) == "" {
		return fmt.Errorf("fileID and newName are required")
	}
	ctx := context.Background()
	token, captchaToken, err := p.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.RenameFile: p.getAccessToken failed: %v", err)
		return err
	}

	payload := map[string]string{"name": strings.TrimSpace(newName)}
	data, _ := json.Marshal(payload)

	apiURL := fmt.Sprintf("https://api-drive.mypikpak.com/drive/v1/files/%s", url.PathEscape(strings.TrimSpace(fileID)))
	req, err := http.NewRequestWithContext(ctx, http.MethodPatch, apiURL, bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.RenameFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	p.setHeaders(req, token, captchaToken)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.RenameFile: httpClient.Do failed: %v", err)
		return fmt.Errorf("pikpak rename failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("pikpak rename error (%d): %s", resp.StatusCode, string(body))
	}
	return nil
}

func (p *PikPakManager) RenameFolder(folderID string, newName string) error {
	return p.RenameFile(folderID, newName)
}

func (p *PikPakManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("pikpak_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[PikPak] PikPakManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return p.UploadFileFromFile(tmpFile, "", nil)
}

func (p *PikPakManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return p.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// pikpakResumableParams mirrors rclone's backend/pikpak/api.ResumableParams.
type pikpakResumableParams struct {
	AccessKeyID     string `json:"access_key_id"`
	AccessKeySecret string `json:"access_key_secret"`
	Bucket          string `json:"bucket"`
	Endpoint        string `json:"endpoint"`
	Expiration      string `json:"expiration"`
	Key             string `json:"key"`
	SecurityToken   string `json:"security_token"`
}

type pikpakCompletePart struct {
	XMLName    xml.Name `xml:"Part"`
	PartNumber int      `xml:"PartNumber"`
	ETag       string   `xml:"ETag"`
}

type pikpakCompleteMultipartUpload struct {
	XMLName xml.Name             `xml:"CompleteMultipartUpload"`
	Parts   []pikpakCompletePart `xml:"Part"`
}

// signPikPakS3Request signs an S3/OSS request using AWS Signature V4 (matching rclone backend/pikpak).
func signPikPakS3Request(req *http.Request, params pikpakResumableParams, payloadHash string) {
	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	region := "us-east-1"
	service := "s3"

	req.Header.Set("x-amz-date", amzDate)
	req.Header.Set("x-amz-content-sha256", payloadHash)
	if params.SecurityToken != "" {
		req.Header.Set("x-amz-security-token", params.SecurityToken)
	}

	headersToSign := []string{"host", "x-amz-content-sha256", "x-amz-date"}
	if params.SecurityToken != "" {
		headersToSign = append(headersToSign, "x-amz-security-token")
	}
	if req.Header.Get("Content-Type") != "" {
		headersToSign = append(headersToSign, "content-type")
	}
	sort.Strings(headersToSign)

	var canonicalHeaders strings.Builder
	for _, h := range headersToSign {
		var val string
		if h == "host" {
			val = req.URL.Host
		} else {
			val = strings.TrimSpace(req.Header.Get(h))
		}
		_, err := canonicalHeaders.WriteString(h + ":" + val + "\n")
		if err != nil {
			logger.Errorf("[PikPak] PikPakManager.signPikPakS3Request: canonicalHeaders.WriteString failed: %v", err)
		}
	}
	signedHeaders := strings.Join(headersToSign, ";")

	// Canonical query string
	q := req.URL.Query()
	keys := make([]string, 0, len(q))
	for k := range q {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	var canonicalQueryParts []string
	for _, k := range keys {
		vals := q[k]
		sort.Strings(vals)
		for _, v := range vals {
			canonicalQueryParts = append(canonicalQueryParts, url.QueryEscape(k)+"="+url.QueryEscape(v))
		}
	}
	canonicalQuery := strings.Join(canonicalQueryParts, "&")

	canonicalURI := req.URL.EscapedPath()
	if canonicalURI == "" {
		canonicalURI = "/"
	}

	canonicalRequest := strings.Join([]string{
		req.Method,
		canonicalURI,
		canonicalQuery,
		canonicalHeaders.String(),
		signedHeaders,
		payloadHash,
	}, "\n")

	credentialScope := fmt.Sprintf("%s/%s/%s/aws4_request", dateStamp, region, service)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+params.AccessKeySecret), dateStamp)
	kRegion := hmacSHA256(kDate, region)
	kService := hmacSHA256(kRegion, service)
	kSigning := hmacSHA256(kService, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	authHeader := fmt.Sprintf(
		"AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		params.AccessKeyID, credentialScope, signedHeaders, signature,
	)
	req.Header.Set("Authorization", authHeader)
}

// UploadFileFromFileWithContext uploads a file to PikPak using rclone's GCID deduplication + S3 multipart upload.
func (p *PikPakManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	stat, err := os.Stat(filePath)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.UploadFileFromFileWithContext: os.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)

	token, captchaToken, err := p.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.UploadFileFromFileWithContext: p.getAccessToken failed: %v", err)
		return nil, err
	}

	// Calculate PikPak GCID hash (rclone backend/pikpak/gcid.go)
	gcid, err := calcPikPakGCID(filePath, fileSize)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.UploadFileFromFileWithContext: calcPikPakGCID failed: %v", err)
		return nil, fmt.Errorf("failed to calculate pikpak GCID: %w", err)
	}

	parentID := p.resolveRootFolder(folderID)
	mimeType := RcloneMimeType(fileName)

	initPayload := map[string]any{
		"kind":        "drive#file",
		"name":        fileName,
		"size":        strconv.FormatInt(fileSize, 10),
		"hash":        gcid,
		"parent_id":   parentID,
		"upload_type": "UPLOAD_TYPE_RESUMABLE",
		"mime_type":   mimeType,
		"objProvider": map[string]string{
			"provider": "UPLOAD_TYPE_UNKNOWN",
		},
	}
	initBytes, _ := json.Marshal(initPayload)

	initReq, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api-drive.mypikpak.com/drive/v1/files", bytes.NewReader(initBytes))
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	p.setHeaders(initReq, token, captchaToken)
	initReq.Header.Set("Content-Type", "application/json")

	initResp, err := p.Client.Do(initReq)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.UploadFileFromFileWithContext: p.Client.Do failed: %v", err)
		return nil, fmt.Errorf("pikpak upload init failed: %w", err)
	}
	defer initResp.Body.Close()

	initBody, _ := io.ReadAll(initResp.Body)
	if initResp.StatusCode < 200 || initResp.StatusCode >= 300 {
		return nil, fmt.Errorf("pikpak upload init error (%d): %s", initResp.StatusCode, string(initBody))
	}

	var initRes struct {
		UploadType string `json:"upload_type"`
		File       struct {
			ID    string `json:"id"`
			Name  string `json:"name"`
			Phase string `json:"phase"`
		} `json:"file"`
		Resumable *struct {
			Kind   string                `json:"kind"`
			Params pikpakResumableParams `json:"params"`
		} `json:"resumable"`
	}
	if err := json.Unmarshal(initBody, &initRes); err != nil {
		logger.Errorf("[PikPak] PikPakManager.UploadFileFromFileWithContext: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse pikpak upload init response: %w", err)
	}

	fileID := initRes.File.ID

	// Check if GCID hit instant server-side deduplication (PHASE_TYPE_COMPLETE or nil resumable params)
	if initRes.File.Phase == "PHASE_TYPE_COMPLETE" || initRes.Resumable == nil || initRes.Resumable.Params.Endpoint == "" {
		if progressFn != nil {
			progressFn(fileSize, fileSize, 0, 100.0)
		}
		logger.Infof("[PikPak] Instant GCID deduplication upload completed for %s (ID=%s, GCID=%s)", fileName, fileID, gcid)
	} else {
		if err := p.uploadS3Multipart(ctx, filePath, fileSize, mimeType, initRes.Resumable.Params, progressFn); err != nil {
			logger.Errorf("[PikPak] PikPakManager.UploadFileFromFileWithContext: p.uploadS3Multipart failed: %v", err)
			return nil, err
		}
	}

	shareURL := fmt.Sprintf("https://mypikpak.com/drive/all/%s", fileID)
	if fileID != "" {
		shareReqBody, _ := json.Marshal(map[string]any{
			"file_ids":         []string{fileID},
			"share_to":         "publiclink",
			"expiration_days":  -1,
			"pass_code_option": "NOT_REQUIRED",
		})
		sReq, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api-drive.mypikpak.com/drive/v1/share", bytes.NewReader(shareReqBody))
		if err == nil {
			p.setHeaders(sReq, token, captchaToken)
			sReq.Header.Set("Content-Type", "application/json")
			if sResp, sErr := p.Client.Do(sReq); sErr == nil {
				sBody, _ := io.ReadAll(sResp.Body)
				sResp.Body.Close()
				var sParsed struct {
					ShareURL string `json:"share_url"`
				}
				if json.Unmarshal(sBody, &sParsed) == nil && sParsed.ShareURL != "" {
					shareURL = sParsed.ShareURL
				}
			}
		}
	}

	logger.Infof("[PikPak] Upload completed: %s (ID=%s, URL=%s)", fileName, fileID, shareURL)
	return map[string]any{
		"status":   200,
		"filecode": fileID,
		"filename": fileName,
		"url":      shareURL,
	}, nil
}

func (p *PikPakManager) uploadS3Multipart(ctx context.Context, filePath string, fileSize int64, mimeType string, params pikpakResumableParams, progressFn config.HostUploadProgressFunc) error {
	endpoint := strings.TrimSpace(params.Endpoint)
	if !strings.HasPrefix(endpoint, "http") {
		if strings.HasPrefix(endpoint, params.Bucket+".") {
			endpoint = "https://" + endpoint
		} else {
			endpoint = "https://" + params.Bucket + "." + endpoint
		}
	}
	baseURL := strings.TrimRight(endpoint, "/") + "/" + strings.TrimLeft(params.Key, "/")

	// Step 1: CreateMultipartUpload (POST ?uploads)
	createReq, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"?uploads=", nil)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: http.NewRequestWithContext failed: %v", err)
		return err
	}
	createReq.Header.Set("Content-Type", mimeType)
	createReq.Header.Set("User-Agent", p.userAgent())
	signPikPakS3Request(createReq, params, sha256Hex(nil))

	createResp, err := p.Client.Do(createReq)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: p.Client.Do failed: %v", err)
		return fmt.Errorf("pikpak S3 CreateMultipartUpload failed: %w", err)
	}
	createBody, _ := io.ReadAll(createResp.Body)
	createResp.Body.Close()

	if createResp.StatusCode < 200 || createResp.StatusCode >= 300 {
		return fmt.Errorf("pikpak S3 CreateMultipartUpload error (%d): %s", createResp.StatusCode, string(createBody))
	}

	var initMP struct {
		UploadID string `xml:"UploadId"`
	}
	if err := xml.Unmarshal(createBody, &initMP); err != nil || initMP.UploadID == "" {
		return fmt.Errorf("failed to parse S3 UploadId: %s", string(createBody))
	}

	f, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: os.Open failed: %v", err)
		return err
	}
	defer f.Close()

	startTime := time.Now()
	progressTracker := &progress.HostProgressReader{
		HostName:   "PikPak",
		Total:      fileSize,
		StartTime:  startTime,
		LastReport: startTime,
		ProgressFn: progressFn,
	}
	var uploadedTotal int64
	var completedParts []pikpakCompletePart

	smallBuf := make([]byte, 32*1024)
	partNum := 1
	var offset int64

	for {
		chunkLen := int64(pikpakDefaultChunkSize)
		if offset+chunkLen > fileSize {
			chunkLen = fileSize - offset
		}
		if chunkLen < 0 {
			chunkLen = 0
		}

		h := sha256.New()
		if chunkLen > 0 {
			if _, copyErr := io.CopyBuffer(h, io.NewSectionReader(f, offset, chunkLen), smallBuf); copyErr != nil {
				logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: io.CopyBuffer failed: %v", copyErr)
				return copyErr
			}
		}
		payloadHash := hex.EncodeToString(h.Sum(nil))

		partURL := fmt.Sprintf("%s?partNumber=%d&uploadId=%s", baseURL, partNum, url.QueryEscape(initMP.UploadID))
		progressTracker.Reader = io.NewSectionReader(f, offset, chunkLen)

		partReq, err := http.NewRequestWithContext(ctx, http.MethodPut, partURL, progressTracker)
		if err != nil {
			logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: http.NewRequestWithContext failed: %v", err)
			return err
		}
		partReq.ContentLength = chunkLen
		partReq.Header.Set("Content-Type", "application/octet-stream")
		partReq.Header.Set("User-Agent", p.userAgent())
		signPikPakS3Request(partReq, params, payloadHash)

		partResp, err := p.Client.Do(partReq)
		if err != nil {
			logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: p.Client.Do failed: %v", err)
			return fmt.Errorf("pikpak S3 UploadPart %d failed: %w", partNum, err)
		}
		partBody, _ := io.ReadAll(partResp.Body)
		partResp.Body.Close()

		if partResp.StatusCode < 200 || partResp.StatusCode >= 300 {
			return fmt.Errorf("pikpak S3 UploadPart %d error (%d): %s", partNum, partResp.StatusCode, string(partBody))
		}

		etag := strings.TrimSpace(partResp.Header.Get("ETag"))
		completedParts = append(completedParts, pikpakCompletePart{
			PartNumber: partNum,
			ETag:       etag,
		})

		offset += chunkLen
		uploadedTotal += chunkLen
		partNum++

		if uploadedTotal >= fileSize {
			break
		}
	}

	// Step 3: CompleteMultipartUpload
	completeXML, err := xml.Marshal(pikpakCompleteMultipartUpload{Parts: completedParts})
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: xml.Marshal failed: %v", err)
		return err
	}
	completeURL := fmt.Sprintf("%s?uploadId=%s", baseURL, url.QueryEscape(initMP.UploadID))
	compReq, err := http.NewRequestWithContext(ctx, http.MethodPost, completeURL, bytes.NewReader(completeXML))
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: http.NewRequestWithContext failed: %v", err)
		return err
	}
	compReq.Header.Set("Content-Type", "application/xml")
	compReq.Header.Set("User-Agent", p.userAgent())
	signPikPakS3Request(compReq, params, sha256Hex(completeXML))

	compResp, err := p.Client.Do(compReq)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: p.Client.Do failed: %v", err)
		return fmt.Errorf("pikpak S3 CompleteMultipartUpload failed: %w", err)
	}
	compBody, _ := io.ReadAll(compResp.Body)
	compResp.Body.Close()

	if compResp.StatusCode < 200 || compResp.StatusCode >= 300 {
		return fmt.Errorf("pikpak S3 CompleteMultipartUpload error (%d): %s", compResp.StatusCode, string(compBody))
	}

	if progressFn != nil {
		elapsed := time.Since(startTime).Seconds()
		var speed float64
		if elapsed > 0 {
			speed = float64(fileSize) / elapsed
		}
		progressFn(fileSize, fileSize, speed, 100.0)
	}
	return nil
}

func hmacSHA256(key []byte, data string) []byte { return crypto.HmacSHA256(key, data) }
func sha256Hex(data []byte) string              { return crypto.Sha256Hex(data) }

func revealRcloneSecret(obscured string) string { return obscure.Reveal(obscured) }

func RcloneMimeType(filePathOrName string) string { return pacer.RcloneMimeType(filePathOrName) }

func (p *PikPakManager) UserAgent() string { return p.userAgent() }
func (p *PikPakManager) DeviceID() string  { return p.deviceID() }
