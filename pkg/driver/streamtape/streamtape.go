package streamtape

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/pacer"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
	"uploaderplus/pkg/requests"
)

type StreamtapeUploadURLResponse struct {
	Status int    `json:"status"`
	Msg    string `json:"msg"`
	Result struct {
		URL        string `json:"url"`
		ValidUntil string `json:"valid_until"`
	} `json:"result"`
}

const streamtapeMaxMetaBytes = 2 * 1024 * 1024

type StreamtapeUploadResponse struct {
	Status int    `json:"status"`
	Msg    string `json:"msg"`
	Result struct {
		ID       string `json:"id"`
		Name     string `json:"name"`
		URL      string `json:"url"`
		Filecode string `json:"filecode"`
		Filename string `json:"filename"`
	} `json:"result"`
}

type StreamtapeFolder struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type StreamtapeFile struct {
	Linkid    string `json:"linkid"`
	Name      string `json:"name"`
	Size      int64  `json:"size"`
	Link      string `json:"link"`
	CreatedAt int64  `json:"created_at"`
	Downloads int    `json:"downloads"`
	Convert   string `json:"convert"`
}

type StreamtapeListResult struct {
	Folders []StreamtapeFolder `json:"folders"`
	Files   []StreamtapeFile   `json:"files"`
}

type StreamtapeFolderResponse struct {
	Status int                  `json:"status"`
	Msg    string               `json:"msg"`
	Result StreamtapeListResult `json:"result"`
}

// GetStreamtapeFiles returns folders and files from Streamtape API.
func GetStreamtapeFiles(login, apiKey, folderID string, noCache ...bool) (*StreamtapeFolderResponse, error) {
	if login == "" || apiKey == "" {
		return nil, fmt.Errorf("streamtape login and API key are required")
	}

	accID, title := cache.AccountCacheIdentityFromRaw("", login+"|"+apiKey)
	return cache.CachedHostListWithIdentity("streamtape", accID, title, folderID, noCache, func() (*StreamtapeFolderResponse, error) {
		baseURL := "https://api.streamtape.com/file/listfolder"
		params := map[string]string{
			"login": login,
			"key":   apiKey,
		}

		if folderID != "" {
			params["folder"] = folderID
		}

		bypassCache := cache.IsBypassCache(noCache)
		resp, err := requests.Get(baseURL, requests.Params{
			Params:  params,
			NoCache: bypassCache,
		})
		if err != nil {
			logger.Errorf("[Streamtape] GetStreamtapeFiles: requests.Get failed: %v", err)
			return nil, fmt.Errorf("streamtape request failed: %w", err)
		}

		logger.Debugf("[Streamtape] Response (FromCache=%v): status=%d", resp.FromCache, resp.StatusCode)

		if !resp.OK() {
			logger.AuditAPIError("streamtape", baseURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("HTTP error"))
			return nil, fmt.Errorf("streamtape http error (%d): %s", resp.StatusCode, resp.Text())
		}

		var result StreamtapeFolderResponse
		if err := resp.JSON(&result); err != nil {
			logger.AuditAPIError("streamtape", baseURL, resp.StatusCode, resp.Bytes(), err)
			return nil, fmt.Errorf("streamtape parse failed: %w\nbody=%s", err, resp.Text())
		}

		if result.Status != 200 {
			logger.AuditAPIError("streamtape", baseURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("API error: %s", result.Msg))
			return nil, fmt.Errorf("streamtape api error (%d): %s", result.Status, result.Msg)
		}

		logger.Infof("[Streamtape] Success. Folders=%d Files=%d", len(result.Result.Folders), len(result.Result.Files))
		return &result, nil
	})
}

// StreamtapeManager implements domain.HostFileManager for Streamtape.
type StreamtapeManager struct {
	Login  string
	APIKey string
}

// NewStreamtapeManager initializes a manager with Streamtape credentials.
func NewStreamtapeManager(login, apiKey string) *StreamtapeManager {
	return &StreamtapeManager{Login: login, APIKey: apiKey}
}

func (s *StreamtapeManager) GetFiles(folderID string) (any, error) {
	resp, err := GetStreamtapeFiles(s.Login, s.APIKey, folderID)
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.GetFiles: GetStreamtapeFiles failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), "", false), nil
}

func (s *StreamtapeManager) GetFolders(folderID string) (any, error) {
	resp, err := GetStreamtapeFiles(s.Login, s.APIKey, folderID)
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.GetFolders: GetStreamtapeFiles failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

func (s *StreamtapeManager) CreateFolder(parentID string, name string) error {
	if name == "" {
		return fmt.Errorf("folder name is required")
	}

	baseURL := "https://api.streamtape.com/file/createfolder"
	params := map[string]string{
		"login": s.Login,
		"key":   s.APIKey,
		"name":  name,
	}
	if parentID != "" {
		params["pid"] = parentID
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.CreateFolder: requests.Get failed: %v", err)
		return fmt.Errorf("streamtape create folder request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.CreateFolder: resp.JSON failed: %v", err)
		return fmt.Errorf("streamtape create folder parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("streamtape api error: %s", apiResp.Msg)
	}

	return nil
}

func (s *StreamtapeManager) DeleteFile(fileID string) error {
	if fileID == "" {
		return fmt.Errorf("fileID is required")
	}

	baseURL := "https://api.streamtape.com/file/delete"
	params := map[string]string{
		"login": s.Login,
		"key":   s.APIKey,
		"file":  fileID,
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.DeleteFile: requests.Get failed: %v", err)
		return fmt.Errorf("streamtape delete file request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.DeleteFile: resp.JSON failed: %v", err)
		return fmt.Errorf("streamtape delete file parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("streamtape api error: %s", apiResp.Msg)
	}

	return nil
}

func (s *StreamtapeManager) DeleteFolder(folderID string) error {
	if folderID == "" {
		return fmt.Errorf("folderID is required")
	}

	baseURL := "https://api.streamtape.com/file/deletefolder"
	params := map[string]string{
		"login":  s.Login,
		"key":    s.APIKey,
		"folder": folderID,
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.DeleteFolder: requests.Get failed: %v", err)
		return fmt.Errorf("streamtape delete folder request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.DeleteFolder: resp.JSON failed: %v", err)
		return fmt.Errorf("streamtape delete folder parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("streamtape api error: %s", apiResp.Msg)
	}

	return nil
}

func (s *StreamtapeManager) RenameFile(fileID string, newName string) error {
	if fileID == "" || newName == "" {
		return fmt.Errorf("fileID and newName are required")
	}

	baseURL := "https://api.streamtape.com/file/rename"
	params := map[string]string{
		"login": s.Login,
		"key":   s.APIKey,
		"file":  fileID,
		"name":  newName,
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.RenameFile: requests.Get failed: %v", err)
		return fmt.Errorf("streamtape rename file request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.RenameFile: resp.JSON failed: %v", err)
		return fmt.Errorf("streamtape rename file parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("streamtape api error: %s", apiResp.Msg)
	}

	return nil
}

func (s *StreamtapeManager) RenameFolder(folderID string, newName string) error {
	if folderID == "" || newName == "" {
		return fmt.Errorf("folderID and newName are required")
	}

	baseURL := "https://api.streamtape.com/file/renamefolder"
	params := map[string]string{
		"login":  s.Login,
		"key":    s.APIKey,
		"folder": folderID,
		"name":   newName,
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.RenameFolder: requests.Get failed: %v", err)
		return fmt.Errorf("streamtape rename folder request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.RenameFolder: resp.JSON failed: %v", err)
		return fmt.Errorf("streamtape rename folder parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("streamtape api error: %s", apiResp.Msg)
	}

	return nil
}

func (s *StreamtapeManager) UploadFile(filename string, file []byte) (any, error) {
	baseURL := "https://api.streamtape.com/file/ul"
	resp, err := requests.Get(baseURL, requests.Params{
		Params: map[string]string{
			"login": s.Login,
			"key":   s.APIKey,
		},
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.UploadFile: requests.Get failed: %v", err)
		return nil, fmt.Errorf("failed to fetch upload server URL: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
		Result struct {
			URL string `json:"url"`
		} `json:"result"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.UploadFile: resp.JSON failed: %v", err)
		return nil, fmt.Errorf("failed to parse upload server response: %w", err)
	}

	if apiResp.Status != 200 {
		return nil, fmt.Errorf("streamtape api error: %s", apiResp.Msg)
	}

	uploadURL := apiResp.Result.URL
	if uploadURL == "" {
		return nil, fmt.Errorf("empty upload URL returned by streamtape")
	}

	postResp, err := requests.Post(uploadURL, requests.Params{
		Files: map[string]requests.FileInput{
			"file1": {
				Filename: filename,
				Content:  file,
			},
		},
		Timeout: 10 * time.Minute,
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.UploadFile: requests.Post failed: %v", err)
		return nil, fmt.Errorf("streamtape upload request failed: %w", err)
	}

	if !postResp.OK() {
		return nil, fmt.Errorf("streamtape upload failed (%d): %s", postResp.StatusCode, postResp.Text())
	}

	return postResp.Text(), nil
}

// UploadFileFromFile streams a local file to Streamtape with optional folder ID and progress callback.
func (s *StreamtapeManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return s.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext streams a local file to Streamtape with a cancellable context and rclone pacer retry.
func (s *StreamtapeManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	var result any
	err := pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, fmt.Sprintf("Streamtape upload (%s)", filepath.Base(filePath)), func(attempt int) error {
		res, err := s.uploadStreamOnce(ctx, filePath, folderID, progressFn)
		if err != nil {
			logger.Errorf("[Streamtape] StreamtapeManager.UploadFileFromFileWithContext: s.uploadStreamOnce failed: %v", err)
			return err
		}
		result = res
		return nil
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
		return nil, err
	}
	return result, nil
}

func (s *StreamtapeManager) buildUploadURLRequestURL(folderID string) string {
	q := url.Values{}
	q.Set("login", s.Login)
	q.Set("key", s.APIKey)
	if folderID != "" {
		q.Set("folder", folderID)
	}
	return "https://api.streamtape.com/file/ul?" + q.Encode()
}

func parseStreamtapeURLResponse(statusCode int, body []byte, data *StreamtapeUploadURLResponse) error {
	if pacer.IsTransientHTTPStatus(statusCode) {
		return fmt.Errorf("streamtape transient HTTP %d: %s", statusCode, string(body))
	}
	if err := json.Unmarshal(body, data); err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: json.Unmarshal failed: %v", err)
		return fmt.Errorf("failed to parse upload URL response: %w", err)
	}
	if data.Status != 200 {
		return fmt.Errorf("streamtape API error: %s", data.Msg)
	}
	if data.Result.URL == "" {
		return fmt.Errorf("empty upload URL received from Streamtape")
	}
	return nil
}

func fetchStreamtapeUploadURLAttempt(ctx context.Context, metaClient *http.Client, apiURL string, data *StreamtapeUploadURLResponse) error {
	reqURL, err := http.NewRequestWithContext(ctx, "GET", apiURL, nil)
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: http.NewRequestWithContext failed: %v", err)
		return err
	}
	resp, err := metaClient.Do(reqURL)
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: http.DefaultClient.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, streamtapeMaxMetaBytes))
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: io.ReadAll failed: %v", err)
		return err
	}
	return parseStreamtapeURLResponse(resp.StatusCode, body, data)
}

func (s *StreamtapeManager) fetchStreamtapeUploadURL(ctx context.Context, filePath, folderID string) (string, error) {
	apiURL := s.buildUploadURLRequestURL(folderID)
	logger.Infof("[Streamtape] Requesting upload URL for file: %s (folder: %s)", filePath, folderID)
	metaClient := &http.Client{Timeout: 30 * time.Second}
	var data StreamtapeUploadURLResponse
	err := pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, "Streamtape get upload URL", func(attempt int) error {
		return fetchStreamtapeUploadURLAttempt(ctx, metaClient, apiURL, &data)
	})
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
		return "", err
	}
	return data.Result.URL, nil
}

func buildStreamtapeMultipartBody(file *os.File, filename string, fileSize int64) (io.Reader, int64, string) {
	var tempBuffer bytes.Buffer
	tempWriter := multipart.NewWriter(&tempBuffer)
	_, _ = tempWriter.CreateFormFile("file1", filename)
	headerSize := tempBuffer.Len()
	_ = tempWriter.Close()
	bufBytes := tempBuffer.Bytes()
	headerBytes := bufBytes[:headerSize]
	footerBytes := bufBytes[headerSize:]
	totalSize := int64(len(headerBytes)) + fileSize + int64(len(footerBytes))
	bodyReader := io.MultiReader(bytes.NewReader(headerBytes), file, bytes.NewReader(footerBytes))
	return bodyReader, totalSize, tempWriter.FormDataContentType()
}

func extractStreamtapeCodeFromURL(rawURL string) string {
	s := strings.TrimSpace(rawURL)
	if s == "" {
		return ""
	}
	for _, marker := range []string{"/v/", "/e/"} {
		if idx := strings.Index(s, marker); idx >= 0 {
			rest := s[idx+len(marker):]
			if cut := strings.IndexAny(rest, "/?#"); cut >= 0 {
				rest = rest[:cut]
			}
			return strings.TrimSpace(rest)
		}
	}
	return ""
}

func resolveStreamtapeResultFields(result StreamtapeUploadResponse) (filecode, filename, videoURL string) {
	filecode = strings.TrimSpace(result.Result.ID)
	if filecode == "" {
		filecode = strings.TrimSpace(result.Result.Filecode)
	}
	if filecode == "" {
		filecode = extractStreamtapeCodeFromURL(result.Result.URL)
	}
	filename = strings.TrimSpace(result.Result.Name)
	if filename == "" {
		filename = strings.TrimSpace(result.Result.Filename)
	}
	videoURL = strings.TrimSpace(result.Result.URL)
	if videoURL == "" && filecode != "" {
		videoURL = "https://streamtape.com/v/" + filecode
	}
	return filecode, filename, videoURL
}

func parseStreamtapeUploadResponse(respBody []byte) (map[string]any, error) {
	var result StreamtapeUploadResponse
	if err := json.Unmarshal(respBody, &result); err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse streamtape upload response: %s", string(respBody))
	}
	if result.Status != 200 {
		return nil, fmt.Errorf("streamtape upload failed: %s", result.Msg)
	}
	filecode, filename, videoURL := resolveStreamtapeResultFields(result)
	logger.Infof("[Streamtape] Upload complete! Filecode=%s URL=%s", filecode, videoURL)
	return map[string]any{
		"id": filecode, "filecode": filecode, "filename": filename, "url": videoURL,
	}, nil
}

func executeStreamtapeUploadRequest(ctx context.Context, uploadURL, filename, contentType string, totalSize, fileSize int64, pr io.Reader) (map[string]any, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", uploadURL, pr)
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: http.NewRequestWithContext failed: %v", err)
		return nil, fmt.Errorf("failed to create upload request: %w", err)
	}
	req.Header.Set("Content-Type", contentType)
	req.ContentLength = totalSize
	client := pacer.NewStreamingHTTPClient()
	logger.Infof("[Streamtape] Starting streaming upload for %s (%.2f MB)...", filename, float64(fileSize)/1024/1024)
	uploadResp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: client.Do failed: %v", err)
		return nil, fmt.Errorf("streamtape upload request error: %w", err)
	}
	defer uploadResp.Body.Close()
	respBody, err := io.ReadAll(io.LimitReader(uploadResp.Body, streamtapeMaxMetaBytes))
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: io.ReadAll failed: %v", err)
		return nil, fmt.Errorf("failed to read streamtape upload response: %w", err)
	}
	return parseStreamtapeUploadResponse(respBody)
}

func (s *StreamtapeManager) uploadStreamOnce(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	uploadURL, err := s.fetchStreamtapeUploadURL(ctx, filePath, folderID)
	if err != nil {
		return nil, err
	}
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()
	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[Streamtape] StreamtapeManager.uploadStreamOnce: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	filename := filepath.Base(filePath)
	bodyReader, totalSize, contentType := buildStreamtapeMultipartBody(file, filename, stat.Size())
	pr := &progress.HostProgressReader{
		HostName: "Streamtape", Reader: bodyReader, Total: totalSize,
		StartTime: time.Now(), LastReport: time.Now(), ProgressFn: progressFn,
	}
	return executeStreamtapeUploadRequest(ctx, uploadURL, filename, contentType, totalSize, stat.Size(), pr)
}
