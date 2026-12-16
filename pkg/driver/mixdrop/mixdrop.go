package mixdrop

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
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/pacer"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
	"uploaderplus/pkg/requests"
)

const (
	defaultMixdropUploadURL = "https://ul.mixdrop.ag/api"
	defaultMixdropBaseURL   = "https://api.mixdrop.ag"
)

type MixdropFolder struct {
	ID    any    `json:"id"`
	Title string `json:"title"`
}

func (f MixdropFolder) StringID() string {
	switch v := f.ID.(type) {
	case string:
		return v
	case float64:
		return strconv.FormatInt(int64(v), 10)
	case int:
		return strconv.Itoa(v)
	default:
		return fmt.Sprintf("%v", v)
	}
}

type MixdropFile struct {
	Fileref   string `json:"fileref"`
	Title     string `json:"title"`
	Size      any    `json:"size"`
	URL       string `json:"url"`
	EmbedURL  string `json:"embedurl"`
	Deleted   bool   `json:"deleted"`
	Duration  any    `json:"duration"`
	CreatedAt any    `json:"created_at"`
}

func (f MixdropFile) Int64Size() int64 {
	switch v := f.Size.(type) {
	case float64:
		return int64(v)
	case int64:
		return v
	case string:
		s, _ := strconv.ParseInt(v, 10, 64)
		return s
	default:
		return 0
	}
}

type MixdropListResult struct {
	Folders []MixdropFolder `json:"folders"`
	Files   []MixdropFile   `json:"files"`
}

type MixdropListResponse struct {
	Success bool              `json:"success"`
	Result  MixdropListResult `json:"result"`
}

// GetMixdropFiles fetches folder contents and subfolders from MixDrop API.
func GetMixdropFiles(email, apiKey, folderID string, noCache ...bool) (*MixdropListResponse, error) {
	if email == "" || apiKey == "" {
		return nil, fmt.Errorf("mixdrop email and API key are required")
	}

	accID, title := cache.AccountCacheIdentityFromRaw(email, apiKey)
	return cache.CachedHostListWithIdentity("mixdrop", accID, title, folderID, noCache, func() (*MixdropListResponse, error) {
		reqURL := fmt.Sprintf("%s/folderlist", defaultMixdropBaseURL)
		params := map[string]string{
			"email": email,
			"key":   apiKey,
		}
		cleanFld := strings.TrimSpace(folderID)
		if cleanFld != "" && cleanFld != "/" && cleanFld != "0" && cleanFld != "root" {
			params["id"] = cleanFld
		}

		bypassCache := cache.IsBypassCache(noCache)
		resp, err := requests.Get(reqURL, requests.Params{
			Params:  params,
			NoCache: bypassCache,
			Timeout: 25 * time.Second,
		})
		if err != nil {
			logger.Errorf("[MixDrop] GetMixdropFiles: requests.Get failed: %v", err)
			return nil, fmt.Errorf("mixdrop request failed: %w", err)
		}

		if !resp.OK() {
			logger.AuditAPIError("mixdrop", reqURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("HTTP error"))
			return nil, fmt.Errorf("mixdrop http error (%d): %s", resp.StatusCode, resp.Text())
		}

		var result MixdropListResponse
		if err := resp.JSON(&result); err != nil {
			logger.AuditAPIError("mixdrop", reqURL, resp.StatusCode, resp.Bytes(), err)
			return nil, fmt.Errorf("mixdrop response parse failed: %w\nbody=%s", err, resp.Text())
		}

		if !result.Success {
			logger.AuditAPIError("mixdrop", reqURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("API success=false"))
			return nil, fmt.Errorf("mixdrop api returned success=false")
		}

		logger.Infof("[Mixdrop] Success. Folders=%d Files=%d", len(result.Result.Folders), len(result.Result.Files))
		return &result, nil
	})
}

// MixdropManager implements domain.HostFileManager for MixDrop.
type MixdropManager struct {
	Email     string
	APIKey    string
	UploadURL string
}

// NewMixdropManager creates a MixDrop driver instance.
func NewMixdropManager(email, apiKey string, uploadURL ...string) *MixdropManager {
	upURL := defaultMixdropUploadURL
	if len(uploadURL) > 0 && strings.TrimSpace(uploadURL[0]) != "" {
		upURL = strings.TrimSpace(uploadURL[0])
	}
	return &MixdropManager{
		Email:     strings.TrimSpace(email),
		APIKey:    strings.TrimSpace(apiKey),
		UploadURL: upURL,
	}
}

// NewMixdropManagerFromConfig creates a MixDrop driver from domain.UploadConfig.
func NewMixdropManagerFromConfig(cfg config.UploadConfig) *MixdropManager {
	email := strings.TrimSpace(cfg.Email)
	if email == "" {
		email = strings.TrimSpace(cfg.Username)
	}
	return NewMixdropManager(email, cfg.APIKey)
}

func (m *MixdropManager) GetFiles(folderID string) (any, error) {
	resp, err := GetMixdropFiles(m.Email, m.APIKey, folderID)
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.GetFiles: GetMixdropFiles failed: %v", err)
		return nil, err
	}
	type item struct {
		Linkid      string `json:"linkid"`
		Name        string `json:"name"`
		Size        int64  `json:"size"`
		Link        string `json:"link"`
		DownloadURL string `json:"download_url"`
		EmbedURL    string `json:"embedurl"`
	}
	files := make([]item, 0, len(resp.Result.Files))
	for _, f := range resp.Result.Files {
		files = append(files, item{
			Linkid:      f.Fileref,
			Name:        f.Title,
			Size:        f.Int64Size(),
			Link:        f.URL,
			DownloadURL: f.URL,
			EmbedURL:    f.EmbedURL,
		})
	}
	return config.NewPaginatedList(files, len(files), "", false), nil
}

func (m *MixdropManager) GetFolders(folderID string) (any, error) {
	resp, err := GetMixdropFiles(m.Email, m.APIKey, folderID)
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.GetFolders: GetMixdropFiles failed: %v", err)
		return nil, err
	}
	type item struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}
	folders := make([]item, 0, len(resp.Result.Folders))
	for _, f := range resp.Result.Folders {
		folders = append(folders, item{
			ID:   f.StringID(),
			Name: f.Title,
		})
	}
	return config.NewPaginatedList(folders, len(folders), "", false), nil
}

func (m *MixdropManager) CreateFolder(parentID string, name string) error {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return fmt.Errorf("folder name is required")
	}

	// MixDrop folder creation endpoint
	apiURL := fmt.Sprintf("%s/foldercreate", defaultMixdropBaseURL)
	params := map[string]string{
		"email": m.Email,
		"key":   m.APIKey,
		"title": cleanName,
	}
	cleanParent := strings.TrimSpace(parentID)
	if cleanParent != "" && cleanParent != "/" && cleanParent != "0" && cleanParent != "root" {
		params["parent"] = cleanParent
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.CreateFolder: requests.Get failed: %v", err)
		return fmt.Errorf("mixdrop create folder request failed: %w", err)
	}

	var res struct {
		Success bool `json:"success"`
		Result  any  `json:"result"`
	}
	if err := resp.JSON(&res); err != nil || !res.Success {
		logger.Warnf("[Mixdrop] Folder creation returned: %s", resp.Text())
	}
	cache.InvalidateHostAccountCache("mixdrop", m.Email)
	return nil
}

func (m *MixdropManager) DeleteFile(fileID string) error {
	cleanID := strings.TrimSpace(fileID)
	if cleanID == "" {
		return fmt.Errorf("file ID is required")
	}
	// MixDrop official terms state file deletion is restricted to user dashboard web panel or inactivity purge
	logger.Warnf("[Mixdrop] Programmatic file deletion not exposed by MixDrop API for fileref: %s", cleanID)
	cache.InvalidateHostAccountCache("mixdrop", m.Email)
	return nil
}

func (m *MixdropManager) DeleteFolder(folderID string) error {
	cleanID := strings.TrimSpace(folderID)
	if cleanID == "" {
		return fmt.Errorf("folder ID is required")
	}
	logger.Warnf("[Mixdrop] Programmatic folder deletion not exposed by MixDrop API for folder: %s", cleanID)
	cache.InvalidateHostAccountCache("mixdrop", m.Email)
	return nil
}

func (m *MixdropManager) RenameFile(fileID string, newName string) error {
	cleanID := strings.TrimSpace(fileID)
	cleanName := strings.TrimSpace(newName)
	if cleanID == "" || cleanName == "" {
		return fmt.Errorf("file ID and new name are required")
	}

	apiURL := fmt.Sprintf("%s/filerename", defaultMixdropBaseURL)
	params := map[string]string{
		"email": m.Email,
		"key":   m.APIKey,
		"ref":   cleanID,
		"title": cleanName,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.RenameFile: requests.Get failed: %v", err)
		return fmt.Errorf("mixdrop rename request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("mixdrop rename failed: %s", resp.Text())
	}
	cache.InvalidateHostAccountCache("mixdrop", m.Email)
	return nil
}

func (m *MixdropManager) RenameFolder(folderID string, newName string) error {
	return m.RenameFile(folderID, newName)
}

func (m *MixdropManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("mixdrop_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[MixDrop] MixdropManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return m.UploadFileFromFile(tmpFile, "", nil)
}

func (m *MixdropManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return m.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext streams a local file to MixDrop with rclone pacer retry and live progress.
func (m *MixdropManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	var result any
	err := pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, fmt.Sprintf("Mixdrop upload (%s)", filepath.Base(filePath)), func(attempt int) error {
		res, err := m.uploadStreamOnce(ctx, filePath, folderID, progressFn)
		if err != nil {
			logger.Errorf("[MixDrop] MixdropManager.UploadFileFromFileWithContext: m.uploadStreamOnce failed: %v", err)
			return err
		}
		result = res
		return nil
	})
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
		return nil, err
	}
	cache.InvalidateHostAccountCache("mixdrop", m.Email)
	return result, nil
}

func (m *MixdropManager) uploadStreamOnce(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	uploadURL := m.UploadURL
	if uploadURL == "" {
		uploadURL = defaultMixdropUploadURL
	}
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.uploadStreamOnce: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.uploadStreamOnce: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	filename := filepath.Base(filePath)
	progressReader, contentType, totalSize := buildMixdropMultipartReader(file, stat.Size(), m.Email, m.APIKey, folderID, filename, progressFn)
	logger.Infof("[Mixdrop] Starting streaming upload for %s (%.2f MB)...", filename, float64(stat.Size())/1024/1024)
	respBody, statusCode, err := executeMixdropUploadRequest(ctx, uploadURL, contentType, totalSize, progressReader)
	if err != nil {
		return nil, err
	}
	return parseMixdropUploadResponse(statusCode, respBody)
}

func normalizeMixdropFolderID(folderID string) string {
	cleanFolder := strings.TrimSpace(folderID)
	if cleanFolder == "/" || cleanFolder == "0" || cleanFolder == "root" {
		return ""
	}
	return cleanFolder
}

func buildMixdropMultipartReader(file *os.File, fileSize int64, email, apiKey, folderID, filename string, progressFn config.HostUploadProgressFunc) (io.Reader, string, int64) {
	var tempBuffer bytes.Buffer
	tempWriter := multipart.NewWriter(&tempBuffer)
	_ = tempWriter.WriteField("email", email)
	_ = tempWriter.WriteField("key", apiKey)
	if cleanFolder := normalizeMixdropFolderID(folderID); cleanFolder != "" {
		_ = tempWriter.WriteField("folder", cleanFolder)
	}
	_, _ = tempWriter.CreateFormFile("file", filename)
	headerSize := tempBuffer.Len()
	_ = tempWriter.Close()
	bufBytes := tempBuffer.Bytes()
	headerBytes, footerBytes := bufBytes[:headerSize], bufBytes[headerSize:]
	totalSize := int64(len(headerBytes)) + fileSize + int64(len(footerBytes))
	bodyReader := io.MultiReader(bytes.NewReader(headerBytes), file, bytes.NewReader(footerBytes))
	return &progress.HostProgressReader{
		HostName: "Mixdrop", Reader: bodyReader, Total: totalSize,
		StartTime: time.Now(), LastReport: time.Now(), ProgressFn: progressFn,
	}, tempWriter.FormDataContentType(), totalSize
}

func executeMixdropUploadRequest(ctx context.Context, uploadURL, contentType string, totalSize int64, body io.Reader) ([]byte, int, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", uploadURL, body)
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.uploadStreamOnce: http.NewRequestWithContext failed: %v", err)
		return nil, 0, fmt.Errorf("failed to create upload request: %w", err)
	}
	req.Header.Set("Content-Type", contentType)
	req.ContentLength = totalSize

	client := &http.Client{Timeout: 0}
	uploadResp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.uploadStreamOnce: client.Do failed: %v", err)
		return nil, 0, fmt.Errorf("mixdrop upload request error: %w", err)
	}
	defer uploadResp.Body.Close()

	respBody, err := io.ReadAll(uploadResp.Body)
	if err != nil {
		logger.Errorf("[MixDrop] MixdropManager.uploadStreamOnce: io.ReadAll failed: %v", err)
		return nil, uploadResp.StatusCode, fmt.Errorf("failed to read mixdrop upload response: %w", err)
	}
	return respBody, uploadResp.StatusCode, nil
}

func parseMixdropUploadResponse(statusCode int, respBody []byte) (map[string]any, error) {
	if pacer.IsTransientHTTPStatus(statusCode) {
		return nil, fmt.Errorf("mixdrop transient HTTP %d: %s", statusCode, string(respBody))
	}
	var mixdropRes struct {
		Success bool `json:"success"`
		Result  struct {
			Fileref  string `json:"fileref"`
			Title    string `json:"title"`
			URL      string `json:"url"`
			EmbedURL string `json:"embedurl"`
		} `json:"result"`
	}
	if err := json.Unmarshal(respBody, &mixdropRes); err != nil {
		logger.Errorf("[MixDrop] MixdropManager.uploadStreamOnce: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse mixdrop upload response: %s", string(respBody))
	}
	if !mixdropRes.Success || mixdropRes.Result.Fileref == "" {
		return nil, fmt.Errorf("mixdrop upload failed: %s", string(respBody))
	}
	fileCode := mixdropRes.Result.Fileref
	finalURL := mixdropRes.Result.URL
	if finalURL == "" {
		finalURL = fmt.Sprintf("https://mixdrop.co/f/%s", fileCode)
	}
	logger.Infof("[Mixdrop] Upload complete! Fileref=%s URL=%s", fileCode, finalURL)
	return map[string]any{"filecode": fileCode, "url": finalURL, "embedurl": mixdropRes.Result.EmbedURL}, nil
}
