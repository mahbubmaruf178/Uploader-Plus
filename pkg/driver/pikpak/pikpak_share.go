package pikpak

import (
	"bytes"
	"context"
	"crypto/md5"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/pkg/logger"
)

const (
	pikpakClientID     = "YNxT9w7GMdWvEOKa"
	pikpakClientSecret = "dbw2OtmVEeuUvIptb1Coyg"
	pikpakUserAgent    = "ANDROID-com.pikcloud.pikpak/1.21.0"
)

type PikPakFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

type PikPakFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Linkid      string `json:"linkid"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	MimeType    string `json:"mime_type"`
	DownloadURL string `json:"download_url"`
	SingleImg   string `json:"single_img"`
	Uploaded    string `json:"uploaded"`
	FldID       string `json:"fld_id"`
}

type PikPakListResult struct {
	Folders []PikPakFolder `json:"folders"`
	Files   []PikPakFile   `json:"files"`
}

type PikPakListResponse struct {
	Msg        string                `json:"msg"`
	Status     int                   `json:"status"`
	Pagination config.PaginationMeta `json:"pagination"`
	Result     PikPakListResult      `json:"result"`
}

type pikpakTokenEntry struct {
	accessToken   string
	passCodeToken string
	expiresAt     time.Time
}

var (
	pikpakCache   = make(map[string]pikpakTokenEntry)
	pikpakCacheMu sync.Mutex
)

// PikPakShareManager implements domain.HostFileManager modeled after AList drivers/pikpak_share & drivers/pikpak.
type PikPakShareManager struct {
	Config config.UploadConfig
	Client *http.Client
}

// NewPikPakShareManager creates a new PikPak Share / PikPak account driver.
func NewPikPakShareManager(cfg config.UploadConfig) *PikPakShareManager {
	return &PikPakShareManager{
		Config: cfg,
		Client: &http.Client{Timeout: 0},
	}
}

func (p *PikPakShareManager) deviceID() string {
	seed := p.Config.Title + "|" + p.Config.Username + "|" + p.Config.ShareID
	sum := md5.Sum([]byte(seed))
	return hex.EncodeToString(sum[:])
}

func (p *PikPakShareManager) resolveRootFolder(folderID string) string {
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

// getAccessToken signs into PikPak via refresh_token, username/password, or direct api_key token.
func (p *PikPakShareManager) getAccessToken(ctx context.Context) (string, error) {
	refreshToken := strings.TrimSpace(p.Config.RefreshToken)
	username := strings.TrimSpace(p.Config.Username)
	password := strings.TrimSpace(p.Config.Pass)
	apiKey := strings.TrimSpace(p.Config.APIKey)

	cacheKey := fmt.Sprintf("auth|%s|%s|%s", username, refreshToken, apiKey)
	pikpakCacheMu.Lock()
	if entry, ok := pikpakCache[cacheKey]; ok && entry.accessToken != "" && time.Now().Before(entry.expiresAt) {
		pikpakCacheMu.Unlock()
		return entry.accessToken, nil
	}
	pikpakCacheMu.Unlock()

	httpClient := &http.Client{Timeout: 30 * time.Second}

	// 1. Try refresh_token if provided
	if refreshToken != "" {
		payload := map[string]string{
			"client_id":     pikpakClientID,
			"client_secret": pikpakClientSecret,
			"grant_type":    "refresh_token",
			"refresh_token": refreshToken,
		}
		b, _ := json.Marshal(payload)
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://user.mypikpak.com/v1/auth/token", bytes.NewReader(b))
		if err == nil {
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("User-Agent", pikpakUserAgent)
			if resp, rErr := httpClient.Do(req); rErr == nil {
				body, _ := io.ReadAll(resp.Body)
				resp.Body.Close()
				if resp.StatusCode >= 200 && resp.StatusCode < 300 {
					var tok struct {
						AccessToken string `json:"access_token"`
						ExpiresIn   int    `json:"expires_in"`
					}
					if json.Unmarshal(body, &tok) == nil && tok.AccessToken != "" {
						pikpakCacheMu.Lock()
						pikpakCache[cacheKey] = pikpakTokenEntry{
							accessToken: tok.AccessToken,
							expiresAt:   time.Now().Add(45 * time.Minute),
						}
						pikpakCacheMu.Unlock()
						return tok.AccessToken, nil
					}
				}
			}
		}
	}

	// 2. Try username + password signin (AList style)
	if username != "" && password != "" {
		payload := map[string]string{
			"client_id":     pikpakClientID,
			"client_secret": pikpakClientSecret,
			"username":      username,
			"password":      password,
		}
		b, _ := json.Marshal(payload)
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://user.mypikpak.com/v1/auth/signin", bytes.NewReader(b))
		if err != nil {
			logger.Errorf("[PikPak] PikPakShareManager.getAccessToken: http.NewRequestWithContext failed: %v", err)
			return "", err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("User-Agent", pikpakUserAgent)
		req.Header.Set("X-Device-Id", p.deviceID())

		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[PikPak] PikPakShareManager.getAccessToken: httpClient.Do failed: %v", err)
			return "", fmt.Errorf("pikpak signin request failed: %w", err)
		}
		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()

		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			var tok struct {
				AccessToken string `json:"access_token"`
			}
			if err := json.Unmarshal(body, &tok); err == nil && tok.AccessToken != "" {
				pikpakCacheMu.Lock()
				pikpakCache[cacheKey] = pikpakTokenEntry{
					accessToken: tok.AccessToken,
					expiresAt:   time.Now().Add(45 * time.Minute),
				}
				pikpakCacheMu.Unlock()
				return tok.AccessToken, nil
			}
		}
		if apiKey == "" {
			return "", fmt.Errorf("pikpak signin failed (%d): %s", resp.StatusCode, string(body))
		}
	}

	// 3. Direct bearer token in api_key
	if apiKey != "" {
		return strings.TrimPrefix(apiKey, "Bearer "), nil
	}

	return "", nil
}

// getSharePassCodeToken exchanges ShareID + SharePwd for a pass_code_token (AList pikpak_share driver).
func (p *PikPakShareManager) getSharePassCodeToken(ctx context.Context, shareID, sharePwd string) (string, error) {
	if shareID == "" || sharePwd == "" {
		return "", nil
	}
	cacheKey := fmt.Sprintf("share|%s|%s", shareID, sharePwd)
	pikpakCacheMu.Lock()
	if entry, ok := pikpakCache[cacheKey]; ok && entry.passCodeToken != "" && time.Now().Before(entry.expiresAt) {
		pikpakCacheMu.Unlock()
		return entry.passCodeToken, nil
	}
	pikpakCacheMu.Unlock()

	params := url.Values{}
	params.Set("share_id", shareID)
	params.Set("pass_code", sharePwd)

	apiURL := "https://api-drive.mypikpak.com/drive/v1/share/pass_code?" + params.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.getSharePassCodeToken: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	req.Header.Set("User-Agent", pikpakUserAgent)
	req.Header.Set("X-Device-Id", p.deviceID())

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.getSharePassCodeToken: httpClient.Do failed: %v", err)
		return "", fmt.Errorf("pikpak_share pass_code request failed: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("pikpak_share pass_code error (%d): %s", resp.StatusCode, string(body))
	}

	var res struct {
		PassCodeToken string `json:"pass_code_token"`
	}
	if err := json.Unmarshal(body, &res); err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.getSharePassCodeToken: json.Unmarshal failed: %v", err)
		return "", err
	}

	pikpakCacheMu.Lock()
	pikpakCache[cacheKey] = pikpakTokenEntry{
		passCodeToken: res.PassCodeToken,
		expiresAt:     time.Now().Add(45 * time.Minute),
	}
	pikpakCacheMu.Unlock()
	return res.PassCodeToken, nil
}

// GetPikPakShareFiles lists files/folders from PikPak Share or authenticated PikPak account (AList style).
func GetPikPakShareFiles(cfg config.UploadConfig, folderID string, noCache ...bool) (*PikPakListResponse, error) {
	return GetPikPakShareFilesPage(cfg, folderID, "", noCache...)
}

// GetPikPakShareFilesPage lists a single page of files/folders from PikPak Share or authenticated PikPak account.
func GetPikPakShareFilesPage(cfg config.UploadConfig, folderID, pageToken string, noCache ...bool) (*PikPakListResponse, error) {
	mgr := NewPikPakShareManager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListFolderPage(context.Background(), folderID, token)
	}
	return cache.CachedHostList("pikpak_share", &mgr.Config, mgr.resolveRootFolder(folderID), noCache, func() (*PikPakListResponse, error) {
		return mgr.ListFolderPage(context.Background(), folderID, "")
	})
}

func (p *PikPakShareManager) ListFolder(ctx context.Context, folderID string) (*PikPakListResponse, error) {
	return p.ListFolderPage(ctx, folderID, "")
}

func (p *PikPakShareManager) ListFolderPage(ctx context.Context, folderID, pageToken string) (*PikPakListResponse, error) {
	shareID := strings.TrimSpace(p.Config.ShareID)
	sharePwd := strings.TrimSpace(p.Config.SharePwd)
	parentID := p.resolveRootFolder(folderID)
	cleanToken := strings.TrimSpace(pageToken)

	token, authErr := p.getAccessToken(ctx)

	// If share_id is configured, use AList's pikpak_share endpoint (/drive/v1/share or /drive/v1/share/detail)
	if shareID != "" {
		passToken, err := p.getSharePassCodeToken(ctx, shareID, sharePwd)
		if err != nil {
			logger.Errorf("[PikPak] PikPakShareManager.ListFolderPage: p.getSharePassCodeToken failed: %v", err)
			return nil, err
		}

		params := url.Values{}
		params.Set("share_id", shareID)
		params.Set("limit", "100")
		params.Set("thumbnail_size", "SIZE_MEDIUM")
		if passToken != "" {
			params.Set("pass_code_token", passToken)
		}
		if cleanToken != "" {
			params.Set("page_token", cleanToken)
		}

		endpoint := "https://api-drive.mypikpak.com/drive/v1/share"
		if parentID != "" {
			endpoint = "https://api-drive.mypikpak.com/drive/v1/share/detail"
			params.Set("parent_id", parentID)
		}

		req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint+"?"+params.Encode(), nil)
		if err != nil {
			logger.Errorf("[PikPak] PikPakShareManager.ListFolderPage: http.NewRequestWithContext failed: %v", err)
			return nil, err
		}
		req.Header.Set("User-Agent", pikpakUserAgent)
		req.Header.Set("X-Device-Id", p.deviceID())
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}

		httpClient := &http.Client{Timeout: 30 * time.Second}
		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[PikPak] PikPakShareManager.ListFolderPage: httpClient.Do failed: %v", err)
			return nil, fmt.Errorf("pikpak_share list failed: %w", err)
		}
		defer resp.Body.Close()

		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return nil, fmt.Errorf("pikpak_share api error (%d): %s", resp.StatusCode, string(body))
		}

		return parsePikPakFilesJSON(body, parentID, shareID)
	}

	// Otherwise use authenticated PikPak Drive API (/drive/v1/files)
	if token == "" {
		if authErr != nil {
			logger.Errorf("[PikPak] PikPakShareManager.ListFolderPage error: %v", authErr)
			return nil, authErr
		}
		return nil, fmt.Errorf("pikpak_share requires share_id or account credentials (username/pass, refresh_token, or api_key)")
	}

	params := url.Values{}
	params.Set("parent_id", parentID)
	params.Set("limit", "100")
	params.Set("thumbnail_size", "SIZE_MEDIUM")
	params.Set("with_audit", "true")
	params.Set("filters", `{"trashed":{"eq":false},"phase":{"eq":"PHASE_TYPE_COMPLETE"}}`)
	if cleanToken != "" {
		params.Set("page_token", cleanToken)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api-drive.mypikpak.com/drive/v1/files?"+params.Encode(), nil)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.ListFolder: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("User-Agent", pikpakUserAgent)
	req.Header.Set("X-Device-Id", p.deviceID())

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.ListFolder: httpClient.Do failed: %v", err)
		return nil, fmt.Errorf("pikpak files list failed: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("pikpak files api error (%d): %s", resp.StatusCode, string(body))
	}

	return parsePikPakFilesJSON(body, parentID, "")
}

func parsePikPakFilesJSON(body []byte, parentID, shareID string) (*PikPakListResponse, error) {
	var raw struct {
		NextPageToken string `json:"next_page_token"`
		Files         []struct {
			ID             string `json:"id"`
			Name           string `json:"name"`
			Kind           string `json:"kind"`
			Size           string `json:"size"`
			MimeType       string `json:"mime_type"`
			WebContentLink string `json:"web_content_link"`
			ThumbnailLink  string `json:"thumbnail_link"`
			CreatedTime    string `json:"created_time"`
			ModifiedTime   string `json:"modified_time"`
		} `json:"files"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		logger.Errorf("[PikPak] parsePikPakFilesJSON: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("pikpak response parse error: %w", err)
	}

	out := &PikPakListResponse{
		Msg:    "OK",
		Status: 200,
		Result: PikPakListResult{
			Folders: make([]PikPakFolder, 0),
			Files:   make([]PikPakFile, 0),
		},
	}

	for _, item := range raw.Files {
		if item.Kind == "drive#folder" || strings.HasSuffix(item.Kind, "folder") {
			out.Result.Folders = append(out.Result.Folders, PikPakFolder{
				ID:    item.ID,
				FldID: item.ID,
				Name:  item.Name,
				Code:  item.ID,
			})
		} else {
			var sz int64
			_, _ = fmt.Sscanf(item.Size, "%d", &sz)
			dlURL := item.WebContentLink
			if dlURL == "" {
				if shareID != "" {
					dlURL = fmt.Sprintf("https://mypikpak.com/s/%s/%s", shareID, item.ID)
				} else {
					dlURL = fmt.Sprintf("https://mypikpak.com/drive/all/%s", item.ID)
				}
			}
			upTime := item.ModifiedTime
			if upTime == "" {
				upTime = item.CreatedTime
			}
			out.Result.Files = append(out.Result.Files, PikPakFile{
				ID:          item.ID,
				FileCode:    item.ID,
				Linkid:      item.ID,
				Name:        item.Name,
				Title:       item.Name,
				Size:        sz,
				MimeType:    item.MimeType,
				DownloadURL: dlURL,
				SingleImg:   item.ThumbnailLink,
				Uploaded:    upTime,
				FldID:       parentID,
			})
		}
	}

	nextTok := strings.TrimSpace(raw.NextPageToken)
	out.Pagination = config.PaginationMeta{
		NextToken: nextTok,
		HasMore:   nextTok != "",
		Total:     len(out.Result.Folders) + len(out.Result.Files),
	}

	logger.Infof("[PikPakShare] Listed folder=%s: Folders=%d Files=%d HasMore=%v", parentID, len(out.Result.Folders), len(out.Result.Files), out.Pagination.HasMore)
	return out, nil
}

func (p *PikPakShareManager) GetFiles(folderID string) (any, error) {
	resp, err := p.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.GetFiles: p.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (p *PikPakShareManager) GetFolders(folderID string) (any, error) {
	resp, err := p.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.GetFolders: p.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (p *PikPakShareManager) CreateFolder(parentID string, name string) error {
	if strings.TrimSpace(name) == "" {
		return fmt.Errorf("folder name is required")
	}
	ctx := context.Background()
	token, err := p.getAccessToken(ctx)
	if err != nil || token == "" {
		return fmt.Errorf("pikpak create folder requires authenticated account credentials")
	}

	payload := map[string]any{
		"kind":      "drive#folder",
		"parent_id": p.resolveRootFolder(parentID),
		"name":      strings.TrimSpace(name),
	}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api-drive.mypikpak.com/drive/v1/files", bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.CreateFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", pikpakUserAgent)
	req.Header.Set("X-Device-Id", p.deviceID())

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.CreateFolder: httpClient.Do failed: %v", err)
		return fmt.Errorf("pikpak create folder failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("pikpak create folder error (%d): %s", resp.StatusCode, string(body))
	}
	return nil
}

func (p *PikPakShareManager) DeleteFile(fileID string) error {
	if strings.TrimSpace(fileID) == "" {
		return fmt.Errorf("fileID is required")
	}
	ctx := context.Background()
	token, err := p.getAccessToken(ctx)
	if err != nil || token == "" {
		return fmt.Errorf("pikpak delete requires authenticated account credentials")
	}

	payload := map[string]any{
		"ids": []string{strings.TrimSpace(fileID)},
	}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api-drive.mypikpak.com/drive/v1/files:batchTrash", bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.DeleteFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", pikpakUserAgent)
	req.Header.Set("X-Device-Id", p.deviceID())

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.DeleteFile: httpClient.Do failed: %v", err)
		return fmt.Errorf("pikpak delete failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("pikpak delete error (%d): %s", resp.StatusCode, string(body))
	}
	return nil
}

func (p *PikPakShareManager) DeleteFolder(folderID string) error {
	return p.DeleteFile(folderID)
}

func (p *PikPakShareManager) RenameFile(fileID string, newName string) error {
	if strings.TrimSpace(fileID) == "" || strings.TrimSpace(newName) == "" {
		return fmt.Errorf("fileID and newName are required")
	}
	ctx := context.Background()
	token, err := p.getAccessToken(ctx)
	if err != nil || token == "" {
		return fmt.Errorf("pikpak rename requires authenticated account credentials")
	}

	payload := map[string]string{"name": strings.TrimSpace(newName)}
	data, _ := json.Marshal(payload)

	apiURL := fmt.Sprintf("https://api-drive.mypikpak.com/drive/v1/files/%s", url.PathEscape(strings.TrimSpace(fileID)))
	req, err := http.NewRequestWithContext(ctx, http.MethodPatch, apiURL, bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.RenameFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", pikpakUserAgent)
	req.Header.Set("X-Device-Id", p.deviceID())

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.RenameFile: httpClient.Do failed: %v", err)
		return fmt.Errorf("pikpak rename failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("pikpak rename error (%d): %s", resp.StatusCode, string(body))
	}
	return nil
}

func (p *PikPakShareManager) RenameFolder(folderID string, newName string) error {
	return p.RenameFile(folderID, newName)
}

func (p *PikPakShareManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("pikpak_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[PikPak] PikPakShareManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return p.UploadFileFromFile(tmpFile, "", nil)
}

func (p *PikPakShareManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return p.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext uploads a file to PikPak Drive using rclone's GCID + S3 multipart upload and creates a PikPak Share link.
func (p *PikPakShareManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return NewPikPakManager(p.Config).UploadFileFromFileWithContext(ctx, filePath, folderID, progressFn)
}
