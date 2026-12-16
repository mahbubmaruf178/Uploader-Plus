package lulustream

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
	"regexp"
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
	defaultLulustreamBaseURL = "https://api.lulustream.com/api"
)

var reLulustreamFileCode = regexp.MustCompile(`"(?:file_code|filecode|code)"\s*:\s*"([a-zA-Z0-9_-]+)"`)

type LulustreamFolder struct {
	Name  string `json:"name"`
	Code  string `json:"code"`
	FldID any    `json:"fld_id"`
}

func (f LulustreamFolder) StringID() string {
	switch v := f.FldID.(type) {
	case string:
		return v
	case float64:
		return strconv.FormatInt(int64(v), 10)
	case int:
		return strconv.Itoa(v)
	default:
		if f.Code != "" {
			return f.Code
		}
		return fmt.Sprintf("%v", v)
	}
}

type LulustreamFile struct {
	FileCode    string `json:"file_code"`
	Title       string `json:"title"`
	Size        any    `json:"size"`
	Link        string `json:"link"`
	DownloadURL string `json:"download_url"`
	Length      any    `json:"length"`
	Views       any    `json:"views"`
	Uploaded    string `json:"uploaded"`
	FldID       any    `json:"fld_id"`
	CanPlay     any    `json:"canplay"`
	Thumbnail   string `json:"thumbnail"`
	Public      any    `json:"public"`
}

func (f LulustreamFile) Int64Size() int64 {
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

type LulustreamListResult struct {
	Folders []LulustreamFolder `json:"folders"`
	Files   []LulustreamFile   `json:"files"`
}

type LulustreamListResponse struct {
	Msg               string               `json:"msg"`
	Status            int                  `json:"status"`
	Result            LulustreamListResult `json:"result"`
	ServerTime        string               `json:"server_time"`
	RequestsAvailable any                  `json:"requests_available"`
}

// GetLulustreamFiles fetches files and folders from the LuluStream API.
func GetLulustreamFiles(apiKey, folderID string, noCache ...bool) (*LulustreamListResponse, error) {
	if apiKey == "" {
		return nil, fmt.Errorf("lulustream API key is required")
	}

	accID, title := cache.AccountCacheIdentityFromRaw("", apiKey)
	return cache.CachedHostListWithIdentity("lulustream", accID, title, folderID, noCache, func() (*LulustreamListResponse, error) {
		reqURL := fmt.Sprintf("%s/folder/list", defaultLulustreamBaseURL)
		params := map[string]string{
			"key":   apiKey,
			"files": "1",
		}
		cleanFld := strings.TrimSpace(folderID)
		if cleanFld != "" && cleanFld != "/" && cleanFld != "0" && cleanFld != "root" {
			params["fld_id"] = cleanFld
			params["folder_id"] = cleanFld
		}

		bypassCache := cache.IsBypassCache(noCache)
		resp, err := requests.Get(reqURL, requests.Params{
			Params:  params,
			NoCache: bypassCache,
			Timeout: 25 * time.Second,
		})
		if err != nil {
			logger.Errorf("[LuluStream] GetLulustreamFiles: requests.Get failed: %v", err)
			return nil, fmt.Errorf("lulustream request failed: %w", err)
		}

		if !resp.OK() {
			logger.AuditAPIError("lulustream", reqURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("HTTP error"))
			return nil, fmt.Errorf("lulustream http error (%d): %s", resp.StatusCode, resp.Text())
		}

		var result LulustreamListResponse
		if err := resp.JSON(&result); err != nil {
			logger.AuditAPIError("lulustream", reqURL, resp.StatusCode, resp.Bytes(), err)
			return nil, fmt.Errorf("lulustream response parse failed: %w\nbody=%s", err, resp.Text())
		}

		if result.Status != 200 {
			logger.AuditAPIError("lulustream", reqURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("API error: %s", result.Msg))
			return nil, fmt.Errorf("lulustream api error (%d): %s", result.Status, result.Msg)
		}

		logger.Infof("[Lulustream] Success. Folders=%d Files=%d", len(result.Result.Folders), len(result.Result.Files))
		return &result, nil
	})
}

// LulustreamManager implements domain.HostFileManager for LuluStream.
type LulustreamManager struct {
	APIKey string
}

// NewLulustreamManager creates a new LuluStream driver instance.
func NewLulustreamManager(apiKey string) *LulustreamManager {
	return &LulustreamManager{
		APIKey: strings.TrimSpace(apiKey),
	}
}

// NewLulustreamManagerFromConfig creates a LuluStream driver from domain.UploadConfig.
func NewLulustreamManagerFromConfig(cfg config.UploadConfig) *LulustreamManager {
	key := strings.TrimSpace(cfg.APIKey)
	if key == "" {
		key = strings.TrimSpace(cfg.Pass)
	}
	return NewLulustreamManager(key)
}

func (l *LulustreamManager) GetFiles(folderID string) (any, error) {
	resp, err := GetLulustreamFiles(l.APIKey, folderID)
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.GetFiles: GetLulustreamFiles failed: %v", err)
		return nil, err
	}
	type item struct {
		Linkid      string `json:"linkid"`
		Name        string `json:"name"`
		Size        int64  `json:"size"`
		Link        string `json:"link"`
		DownloadURL string `json:"download_url"`
		Uploaded    string `json:"uploaded"`
	}
	files := make([]item, 0, len(resp.Result.Files))
	for _, f := range resp.Result.Files {
		link := f.Link
		if link == "" && f.FileCode != "" {
			link = fmt.Sprintf("https://lulustream.com/%s", f.FileCode)
		}
		dl := f.DownloadURL
		if dl == "" {
			dl = link
		}
		files = append(files, item{
			Linkid:      f.FileCode,
			Name:        f.Title,
			Size:        f.Int64Size(),
			Link:        link,
			DownloadURL: dl,
			Uploaded:    f.Uploaded,
		})
	}
	return config.NewPaginatedList(files, len(files), "", false), nil
}

func (l *LulustreamManager) GetFolders(folderID string) (any, error) {
	resp, err := GetLulustreamFiles(l.APIKey, folderID)
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.GetFolders: GetLulustreamFiles failed: %v", err)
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
			Name: f.Name,
		})
	}
	return config.NewPaginatedList(folders, len(folders), "", false), nil
}

func (l *LulustreamManager) CreateFolder(parentID string, name string) error {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return fmt.Errorf("folder name is required")
	}

	apiURL := fmt.Sprintf("%s/folder/create", defaultLulustreamBaseURL)
	params := map[string]string{
		"key":  l.APIKey,
		"name": cleanName,
	}
	cleanParent := strings.TrimSpace(parentID)
	if cleanParent != "" && cleanParent != "/" && cleanParent != "0" && cleanParent != "root" {
		params["parent_id"] = cleanParent
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.CreateFolder: requests.Get failed: %v", err)
		return fmt.Errorf("lulustream create folder request failed: %w", err)
	}

	var res struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&res); err != nil || res.Status != 200 {
		return fmt.Errorf("lulustream create folder failed: %s", resp.Text())
	}
	cache.InvalidateHostAccountCache("lulustream", l.APIKey)
	return nil
}

func (l *LulustreamManager) DeleteFile(fileID string) error {
	cleanID := strings.TrimSpace(fileID)
	if cleanID == "" {
		return fmt.Errorf("file ID is required")
	}

	apiURL := fmt.Sprintf("%s/file/delete", defaultLulustreamBaseURL)
	params := map[string]string{
		"key":       l.APIKey,
		"file_code": cleanID,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.DeleteFile: requests.Get failed: %v", err)
		return fmt.Errorf("lulustream delete file request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("lulustream delete file failed: %s", resp.Text())
	}
	cache.InvalidateHostAccountCache("lulustream", l.APIKey)
	return nil
}

func (l *LulustreamManager) DeleteFolder(folderID string) error {
	cleanID := strings.TrimSpace(folderID)
	if cleanID == "" {
		return fmt.Errorf("folder ID is required")
	}

	apiURL := fmt.Sprintf("%s/folder/delete", defaultLulustreamBaseURL)
	params := map[string]string{
		"key":    l.APIKey,
		"fld_id": cleanID,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.DeleteFolder: requests.Get failed: %v", err)
		return fmt.Errorf("lulustream delete folder request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("lulustream delete folder failed: %s", resp.Text())
	}
	cache.InvalidateHostAccountCache("lulustream", l.APIKey)
	return nil
}

func (l *LulustreamManager) RenameFile(fileID string, newName string) error {
	cleanID := strings.TrimSpace(fileID)
	cleanName := strings.TrimSpace(newName)
	if cleanID == "" || cleanName == "" {
		return fmt.Errorf("file ID and new name are required")
	}

	apiURL := fmt.Sprintf("%s/file/rename", defaultLulustreamBaseURL)
	params := map[string]string{
		"key":       l.APIKey,
		"file_code": cleanID,
		"title":     cleanName,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.RenameFile: requests.Get failed: %v", err)
		return fmt.Errorf("lulustream rename request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("lulustream rename failed: %s", resp.Text())
	}
	cache.InvalidateHostAccountCache("lulustream", l.APIKey)
	return nil
}

func (l *LulustreamManager) RenameFolder(folderID string, newName string) error {
	cleanID := strings.TrimSpace(folderID)
	cleanName := strings.TrimSpace(newName)
	if cleanID == "" || cleanName == "" {
		return fmt.Errorf("folder ID and new name are required")
	}

	apiURL := fmt.Sprintf("%s/folder/rename", defaultLulustreamBaseURL)
	params := map[string]string{
		"key":    l.APIKey,
		"fld_id": cleanID,
		"name":   cleanName,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.RenameFolder: requests.Get failed: %v", err)
		return fmt.Errorf("lulustream rename folder request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("lulustream rename folder failed: %s", resp.Text())
	}
	cache.InvalidateHostAccountCache("lulustream", l.APIKey)
	return nil
}

func (l *LulustreamManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("lulustream_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return l.UploadFileFromFile(tmpFile, "", nil)
}

func (l *LulustreamManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return l.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext streams a local file to LuluStream with rclone pacer retry and live progress.
func (l *LulustreamManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	var result any
	err := pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, fmt.Sprintf("Lulustream upload (%s)", filepath.Base(filePath)), func(attempt int) error {
		res, err := l.uploadStreamOnce(ctx, filePath, folderID, progressFn)
		if err != nil {
			logger.Errorf("[LuluStream] LulustreamManager.UploadFileFromFileWithContext: l.uploadStreamOnce failed: %v", err)
			return err
		}
		result = res
		return nil
	})
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
		return nil, err
	}
	cache.InvalidateHostAccountCache("lulustream", l.APIKey)
	return result, nil
}

type lulustreamUploadItem struct {
	FileCode   string `json:"file_code"`
	Filecode   string `json:"filecode"`
	Code       string `json:"code"`
	FileStatus string `json:"file_status"`
	URL        string `json:"url"`
	Link       string `json:"link"`
}

func (it lulustreamUploadItem) resolveCode() string {
	if it.FileCode != "" {
		return it.FileCode
	}
	if it.Filecode != "" {
		return it.Filecode
	}
	return it.Code
}

func (it lulustreamUploadItem) resolveURL() string {
	if it.URL != "" {
		return it.URL
	}
	return it.Link
}

func (l *LulustreamManager) uploadStreamOnce(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	uploadURL, sessID, err := l.fetchUploadServer(ctx)
	if err != nil {
		return nil, err
	}

	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.uploadStreamOnce: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.uploadStreamOnce: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	filename := filepath.Base(filePath)

	progressReader, totalSize, contentType := buildLulustreamMultipartBody(file, fileSize, filename, l.APIKey, sessID, folderID, progressFn)

	logger.Infof("[Lulustream] Starting streaming upload for %s (%.2f MB)...", filename, float64(fileSize)/1024/1024)
	statusCode, respBody, err := l.executeLulustreamStreamUpload(ctx, uploadURL, contentType, totalSize, progressReader)
	if err != nil {
		return nil, err
	}

	return l.parseLulustreamUploadResponse(ctx, uploadURL, statusCode, respBody, filename, folderID)
}

func (l *LulustreamManager) fetchUploadServer(ctx context.Context) (string, string, error) {
	baseURL := fmt.Sprintf("%s/upload/server", defaultLulustreamBaseURL)
	resp, err := requests.Get(baseURL, requests.Params{
		Params: map[string]string{
			"key": l.APIKey,
		},
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.uploadStreamOnce: requests.Get failed: %v", err)
		return "", "", fmt.Errorf("failed to fetch lulustream upload server URL: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
		Result string `json:"result"`
		SessID string `json:"sess_id"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.uploadStreamOnce: resp.JSON failed: %v", err)
		var structResp struct {
			Status int    `json:"status"`
			Msg    string `json:"msg"`
			SessID string `json:"sess_id"`
			Result struct {
				UploadURL string `json:"upload_url"`
				SessID    string `json:"sess_id"`
			} `json:"result"`
		}
		if err2 := resp.JSON(&structResp); err2 == nil && structResp.Result.UploadURL != "" {
			apiResp.Status = structResp.Status
			apiResp.Msg = structResp.Msg
			apiResp.Result = structResp.Result.UploadURL
			if structResp.SessID != "" {
				apiResp.SessID = structResp.SessID
			} else {
				apiResp.SessID = structResp.Result.SessID
			}
		} else {
			return "", "", fmt.Errorf("failed to parse lulustream upload server response: %w", err)
		}
	}

	if apiResp.Status != 200 {
		return "", "", fmt.Errorf("lulustream API error: %s", apiResp.Msg)
	}

	uploadURL := strings.TrimSpace(apiResp.Result)
	if uploadURL == "" {
		return "", "", fmt.Errorf("empty upload URL returned by lulustream")
	}
	return uploadURL, strings.TrimSpace(apiResp.SessID), nil
}

func buildLulustreamMultipartBody(
	file *os.File,
	fileSize int64,
	filename, apiKey, sessID, folderID string,
	progressFn config.HostUploadProgressFunc,
) (*progress.HostProgressReader, int64, string) {
	cleanFolder := strings.TrimSpace(folderID)
	if cleanFolder == "/" || cleanFolder == "0" || cleanFolder == "root" {
		cleanFolder = ""
	}

	var tempBuffer bytes.Buffer
	tempWriter := multipart.NewWriter(&tempBuffer)
	_ = tempWriter.WriteField("key", apiKey)
	if sessID != "" {
		_ = tempWriter.WriteField("sess_id", sessID)
	}
	if cleanFolder != "" {
		_ = tempWriter.WriteField("fld_id", cleanFolder)
	}
	_, _ = tempWriter.CreateFormFile("file_0", filename)
	headerSize := tempBuffer.Len()
	_ = tempWriter.Close()
	bufBytes := tempBuffer.Bytes()
	headerBytes := bufBytes[:headerSize]
	footerBytes := bufBytes[headerSize:]
	totalSize := int64(len(headerBytes)) + fileSize + int64(len(footerBytes))

	bodyReader := io.MultiReader(
		bytes.NewReader(headerBytes),
		file,
		bytes.NewReader(footerBytes),
	)

	progressReader := &progress.HostProgressReader{
		HostName:   "Lulustream",
		Reader:     bodyReader,
		Total:      totalSize,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressFn,
	}
	return progressReader, totalSize, tempWriter.FormDataContentType()
}

func (l *LulustreamManager) executeLulustreamStreamUpload(
	ctx context.Context,
	uploadURL, contentType string,
	totalSize int64,
	body io.Reader,
) (int, []byte, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", uploadURL, body)
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.uploadStreamOnce: http.NewRequestWithContext failed: %v", err)
		return 0, nil, fmt.Errorf("failed to create lulustream upload request: %w", err)
	}

	req.Header.Set("Content-Type", contentType)
	req.ContentLength = totalSize

	client := &http.Client{Timeout: 0}
	uploadResp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.uploadStreamOnce: client.Do failed: %v", err)
		return 0, nil, fmt.Errorf("lulustream upload request error: %w", err)
	}
	defer uploadResp.Body.Close()

	respBody, err := io.ReadAll(uploadResp.Body)
	if err != nil {
		logger.Errorf("[LuluStream] LulustreamManager.uploadStreamOnce: io.ReadAll failed: %v", err)
		return 0, nil, fmt.Errorf("failed to read lulustream upload response: %w", err)
	}

	logger.Infof("[Lulustream] Upload response body: %s", string(respBody))
	if pacer.IsTransientHTTPStatus(uploadResp.StatusCode) {
		return uploadResp.StatusCode, respBody, fmt.Errorf("lulustream transient HTTP %d: %s", uploadResp.StatusCode, string(respBody))
	}
	return uploadResp.StatusCode, respBody, nil
}

func extractLulustreamFileCode(respBody []byte) (string, string) {
	// 1. Try parsing bare JSON array: [{"file_code": "...", "file_status": "OK"}]
	var bareArray []lulustreamUploadItem
	if err := json.Unmarshal(respBody, &bareArray); err == nil && len(bareArray) > 0 {
		for _, it := range bareArray {
			if c := it.resolveCode(); c != "" {
				return c, it.resolveURL()
			}
		}
	}

	// 2. Try parsing wrapped JSON object: {"status": 200, "msg": "OK", "result": [...]}
	var luluObj struct {
		Status any                    `json:"status"`
		Msg    string                 `json:"msg"`
		Result []lulustreamUploadItem `json:"result"`
		Files  []lulustreamUploadItem `json:"files"`
	}
	if err := json.Unmarshal(respBody, &luluObj); err == nil {
		items := luluObj.Result
		if len(items) == 0 {
			items = luluObj.Files
		}
		for _, it := range items {
			if c := it.resolveCode(); c != "" {
				return c, it.resolveURL()
			}
		}
	}

	// 3. Try parsing wrapped single object: {"result": {"file_code": "..."}}
	var singleObj struct {
		Result lulustreamUploadItem `json:"result"`
	}
	if err := json.Unmarshal(respBody, &singleObj); err == nil {
		if c := singleObj.Result.resolveCode(); c != "" {
			return c, singleObj.Result.URL
		}
	}

	// 4. Try parsing top-level flat object: {"file_code": "..."}
	var topItem lulustreamUploadItem
	if err := json.Unmarshal(respBody, &topItem); err == nil {
		if c := topItem.resolveCode(); c != "" {
			return c, topItem.URL
		}
	}

	// 5. Fallback regex search for file_code or filecode
	if matches := reLulustreamFileCode.FindSubmatch(respBody); len(matches) > 1 {
		return string(matches[1]), ""
	}
	return "", ""
}

func (l *LulustreamManager) parseLulustreamUploadResponse(
	ctx context.Context,
	uploadURL string,
	statusCode int,
	respBody []byte,
	filename, folderID string,
) (any, error) {
	extractedCode, extractedURL := extractLulustreamFileCode(respBody)

	// 6. If no filecode was returned in the upload response, check if the file was already uploaded
	// (LuluStream duplicate upload detection returns {"msg": "OK", "status": 200, "files": []})
	if extractedCode == "" {
		if existingCode, existingLink, err := l.FindExistingFile(ctx, filename, folderID); err == nil && existingCode != "" {
			logger.Infof("[Lulustream] File '%s' already uploaded! Retrieved existing file_code: %s URL: %s", filename, existingCode, existingLink)
			return map[string]any{
				"filecode":         existingCode,
				"file_code":        existingCode,
				"url":              existingLink,
				"already_uploaded": true,
			}, nil
		}
	}

	if extractedCode != "" {
		videoURL := extractedURL
		if videoURL == "" {
			videoURL = "https://luluvid.com/" + extractedCode
		}
		logger.Infof("[Lulustream] Upload complete! Filecode=%s URL=%s", extractedCode, videoURL)
		return map[string]any{
			"filecode":  extractedCode,
			"file_code": extractedCode,
			"url":       videoURL,
		}, nil
	}

	// Check if there was an explicit API error message returned by the server
	var errObj struct {
		Msg   string `json:"msg"`
		Error string `json:"error"`
	}
	_ = json.Unmarshal(respBody, &errObj)
	errMsg := errObj.Msg
	if errMsg == "" {
		errMsg = errObj.Error
	}
	if errMsg != "" && errMsg != "OK" {
		logger.AuditAPIError("lulustream", uploadURL, statusCode, respBody, fmt.Errorf("%s", errMsg))
		return nil, fmt.Errorf("lulustream upload failed: %s", errMsg)
	}

	logger.AuditAPIError("lulustream", uploadURL, statusCode, respBody, fmt.Errorf("no filecode returned"))
	return nil, fmt.Errorf("lulustream upload failed to return filecode: %s", string(respBody))
}

func normalizeVideoTitle(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	s = strings.TrimSuffix(s, filepath.Ext(s))
	for _, c := range []string{".", "_", "-", "+"} {
		s = strings.ReplaceAll(s, c, " ")
	}
	return strings.Join(strings.Fields(s), " ")
}

// FindExistingFile queries the LuluStream API for an existing file matching filename.
func (l *LulustreamManager) FindExistingFile(ctx context.Context, targetName string, folderID string) (string, string, error) {
	normTarget := normalizeVideoTitle(targetName)
	if normTarget == "" {
		return "", "", fmt.Errorf("empty target title")
	}

	// 1. Query /api/file/list
	reqURL := fmt.Sprintf("%s/file/list", defaultLulustreamBaseURL)
	resp, err := requests.Get(reqURL, requests.Params{
		Params: map[string]string{
			"key": l.APIKey,
		},
		Timeout: 20 * time.Second,
	})
	if err == nil && resp.OK() {
		var listResp struct {
			Status int `json:"status"`
			Result struct {
				Files []LulustreamFile `json:"files"`
			} `json:"result"`
		}
		if err := resp.JSON(&listResp); err == nil && len(listResp.Result.Files) > 0 {
			for _, f := range listResp.Result.Files {
				normTitle := normalizeVideoTitle(f.Title)
				if normTitle != "" && normTitle == normTarget {
					link := f.Link
					if link == "" && f.FileCode != "" {
						link = "https://luluvid.com/" + f.FileCode
					}
					return f.FileCode, link, nil
				}
			}
		}
	}

	if ctx.Err() != nil {
		return "", "", ctx.Err()
	}

	// 2. Query /api/folder/list with files=1
	cleanFolder := strings.TrimSpace(folderID)
	folderResp, err := GetLulustreamFiles(l.APIKey, cleanFolder, true)
	if err == nil && folderResp != nil && len(folderResp.Result.Files) > 0 {
		for _, f := range folderResp.Result.Files {
			normTitle := normalizeVideoTitle(f.Title)
			if normTitle != "" && normTitle == normTarget {
				link := f.Link
				if link == "" && f.FileCode != "" {
					link = "https://luluvid.com/" + f.FileCode
				}
				return f.FileCode, link, nil
			}
		}
	}

	if ctx.Err() != nil {
		return "", "", ctx.Err()
	}

	// 3. If cleanFolder was non-root and not found, also query root folder
	if cleanFolder != "" {
		rootResp, err := GetLulustreamFiles(l.APIKey, "", true)
		if err == nil && rootResp != nil && len(rootResp.Result.Files) > 0 {
			for _, f := range rootResp.Result.Files {
				normTitle := normalizeVideoTitle(f.Title)
				if normTitle != "" && normTitle == normTarget {
					link := f.Link
					if link == "" && f.FileCode != "" {
						link = "https://luluvid.com/" + f.FileCode
					}
					return f.FileCode, link, nil
				}
			}
		}
	}

	return "", "", fmt.Errorf("file %q not found in LuluStream account", targetName)
}
