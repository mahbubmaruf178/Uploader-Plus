package voe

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

	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	"uploaderplus/internal/pacer"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
	"uploaderplus/pkg/requests"
)

const (
	defaultVOEBaseURL = "https://voe.sx/api"
)

// VOEFolder represents a remote directory in VOE.
type VOEFolder struct {
	FldID     any    `json:"fld_id"`
	Name      string `json:"name"`
	Code      string `json:"code,omitempty"`
	CreatedAt string `json:"created_at,omitempty"`
}

// StringID returns the normalized folder ID as a string.
func (f VOEFolder) StringID() string {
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

// VOEFile represents a video file hosted on VOE.
type VOEFile struct {
	FileCode   string `json:"file_code"`
	Filecode   string `json:"filecode"`
	Title      string `json:"title"`
	Name       string `json:"name"`
	Size       any    `json:"size"`
	FileSize   any    `json:"file_size"`
	Link       string `json:"link"`
	URL        string `json:"url"`
	EmbedURL   string `json:"embedurl"`
	LinkEmbed  string `json:"link_embed"`
	Uploaded   string `json:"uploaded"`
	Length     any    `json:"length"`
	FileStatus string `json:"file_status"`
	Views      any    `json:"views"`
}

// Code returns the unique file code.
func (f VOEFile) Code() string {
	if f.FileCode != "" {
		return f.FileCode
	}
	return f.Filecode
}

// DisplayName returns the file title or name.
func (f VOEFile) DisplayName() string {
	if f.Title != "" {
		return f.Title
	}
	return f.Name
}

// Int64Size parses the file size to int64 bytes.
func (f VOEFile) Int64Size() int64 {
	val := f.Size
	if val == nil || val == float64(0) || val == int64(0) || val == 0 {
		if f.FileSize != nil {
			val = f.FileSize
		}
	}
	switch v := val.(type) {
	case float64:
		return int64(v)
	case int64:
		return v
	case int:
		return int64(v)
	case string:
		s, _ := strconv.ParseInt(v, 10, 64)
		return s
	default:
		return 0
	}
}

// EmbedLink returns the embed link for the file.
func (f VOEFile) EmbedLink() string {
	if f.LinkEmbed != "" {
		return f.LinkEmbed
	}
	if f.EmbedURL != "" {
		return f.EmbedURL
	}
	code := f.Code()
	if code != "" {
		return fmt.Sprintf("https://voe.sx/e/%s", code)
	}
	return ""
}

// Helper to extract a list of VOEFile from diverse API responses (array, paginated object, nested, or map).
func extractFilesFromRaw(raw json.RawMessage) []VOEFile {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}

	// 1. Direct slice of VOEFile: [ {...}, {...} ]
	var directList []VOEFile
	if err := json.Unmarshal(raw, &directList); err == nil {
		return directList
	}

	// 2. Paginated object with "data": [ {...}, {...} ] (e.g. Laravel pagination returned by VOE)
	var paginated struct {
		Data []VOEFile `json:"data"`
	}
	if err := json.Unmarshal(raw, &paginated); err == nil && len(paginated.Data) > 0 {
		return paginated.Data
	}

	// 3. Object with "files": [ {...} ] or {"data": [...]}
	var nested struct {
		Files json.RawMessage `json:"files"`
		Data  []VOEFile       `json:"data"`
	}
	if err := json.Unmarshal(raw, &nested); err == nil {
		if len(nested.Data) > 0 {
			return nested.Data
		}
		if len(nested.Files) > 0 {
			return extractFilesFromRaw(nested.Files)
		}
	}

	// 4. Map keyed by ID or file_code: { "fc1": {...}, "fc2": {...} }
	var fileMap map[string]VOEFile
	if err := json.Unmarshal(raw, &fileMap); err == nil && len(fileMap) > 0 {
		files := make([]VOEFile, 0, len(fileMap))
		for _, f := range fileMap {
			files = append(files, f)
		}
		return files
	}

	return nil
}

// Helper to extract a list of VOEFolder from diverse API responses (array, paginated object, or map).
func extractFoldersFromRaw(raw json.RawMessage) []VOEFolder {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}

	// 1. Direct slice of VOEFolder: [ {...}, {...} ]
	var directList []VOEFolder
	if err := json.Unmarshal(raw, &directList); err == nil {
		return directList
	}

	// 2. Paginated object with "data": [ {...}, {...} ]
	var paginated struct {
		Data []VOEFolder `json:"data"`
	}
	if err := json.Unmarshal(raw, &paginated); err == nil && len(paginated.Data) > 0 {
		return paginated.Data
	}

	// 3. Map keyed by folder ID
	var folderMap map[string]VOEFolder
	if err := json.Unmarshal(raw, &folderMap); err == nil && len(folderMap) > 0 {
		folders := make([]VOEFolder, 0, len(folderMap))
		for _, f := range folderMap {
			folders = append(folders, f)
		}
		return folders
	}

	return nil
}

// VOEListResult aggregates remote folders and files.
type VOEListResult struct {
	Folders []VOEFolder `json:"folders"`
	Files   []VOEFile   `json:"files"`
}

// UnmarshalJSON custom deserializer handling arrays, paginated objects, and maps.
func (r *VOEListResult) UnmarshalJSON(data []byte) error {
	type rawResult struct {
		Folders json.RawMessage `json:"folders"`
		Files   json.RawMessage `json:"files"`
	}

	var raw rawResult
	if err := json.Unmarshal(data, &raw); err != nil {
		logger.Errorf("[VOE] VOEListResult.UnmarshalJSON: json.Unmarshal failed: %v", err)
		return err
	}

	r.Folders = extractFoldersFromRaw(raw.Folders)
	r.Files = extractFilesFromRaw(raw.Files)
	return nil
}

// VOEListResponse wraps standard VOE API response envelopes.
type VOEListResponse struct {
	Status     int           `json:"status"`
	Msg        string        `json:"msg"`
	Message    string        `json:"message"`
	Success    bool          `json:"success"`
	Result     VOEListResult `json:"result"`
	ServerTime string        `json:"server_time"`
}

// UnmarshalJSON custom deserializer handling nested or direct result payloads.
func (resp *VOEListResponse) UnmarshalJSON(data []byte) error {
	type Alias VOEListResponse
	aux := struct {
		RawResult json.RawMessage `json:"result"`
		*Alias
	}{
		Alias: (*Alias)(resp),
	}
	if err := json.Unmarshal(data, &aux); err != nil {
		logger.Errorf("[VOE] VOEListResponse.UnmarshalJSON: json.Unmarshal failed: %v", err)
		return err
	}

	if len(aux.RawResult) > 0 && string(aux.RawResult) != "null" {
		if err := json.Unmarshal(aux.RawResult, &resp.Result); err != nil {
			logger.Errorf("[VOE] VOEListResponse.UnmarshalJSON: json.Unmarshal failed: %v", err)
			// If result is directly a paginated files payload
			resp.Result.Files = extractFilesFromRaw(aux.RawResult)
		}
	}
	return nil
}

// GetVOEFiles fetches folder hierarchy and files from VOE.
func GetVOEFiles(apiKey, folderID string, noCache ...bool) (*VOEListResponse, error) {
	cleanKey := strings.TrimSpace(apiKey)
	if cleanKey == "" {
		return nil, fmt.Errorf("voe API key is required")
	}

	accID, title := cache.AccountCacheIdentityFromRaw("", cleanKey)
	return cache.CachedHostListWithIdentity("voe", accID, title, folderID, noCache, func() (*VOEListResponse, error) {
		reqURL := fmt.Sprintf("%s/folder/list", defaultVOEBaseURL)
		params := map[string]string{
			"key": cleanKey,
		}
		cleanFld := strings.TrimSpace(folderID)
		if cleanFld != "" && cleanFld != "/" && cleanFld != "0" && cleanFld != "root" {
			params["fld_id"] = cleanFld
		} else {
			params["fld_id"] = "0"
		}

		bypassCache := cache.IsBypassCache(noCache)
		resp, err := requests.Get(reqURL, requests.Params{
			Params:  params,
			NoCache: bypassCache,
			Timeout: 25 * time.Second,
		})
		if err != nil {
			logger.Errorf("[VOE] GetVOEFiles: requests.Get failed: %v", err)
			return nil, fmt.Errorf("voe request failed: %w", err)
		}

		if !resp.OK() {
			logger.AuditAPIError("voe", reqURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("HTTP error"))
			return nil, fmt.Errorf("voe http error (%d): %s", resp.StatusCode, resp.Text())
		}

		var result VOEListResponse
		if err := resp.JSON(&result); err != nil {
			logger.AuditAPIError("voe", reqURL, resp.StatusCode, resp.Bytes(), err)
			return nil, fmt.Errorf("voe parse failed: %w\nbody=%s", err, resp.Text())
		}

		// Also check file list endpoint if root folder has files listed under /file/list
		if len(result.Result.Files) == 0 && (cleanFld == "" || cleanFld == "0") {
			fileListURL := fmt.Sprintf("%s/file/list", defaultVOEBaseURL)
			fResp, fErr := requests.Get(fileListURL, requests.Params{
				Params:  params,
				NoCache: bypassCache,
				Timeout: 20 * time.Second,
			})
			if fErr == nil && fResp.OK() {
				var fileListEnvelope struct {
					Status int             `json:"status"`
					Msg    string          `json:"msg"`
					Result json.RawMessage `json:"result"`
				}
				if json.Unmarshal(fResp.Bytes(), &fileListEnvelope) == nil && len(fileListEnvelope.Result) > 0 {
					extracted := extractFilesFromRaw(fileListEnvelope.Result)
					if len(extracted) > 0 {
						result.Result.Files = append(result.Result.Files, extracted...)
					}
				}
			}
		}

		logger.Infof("[VOE] Success. Folders=%d Files=%d", len(result.Result.Folders), len(result.Result.Files))
		return &result, nil
	})
}

// VOEManager implements config.HostFileManager for VOE (voe.sx).
type VOEManager struct {
	APIKey  string
	BaseURL string
}

var _ config.HostFileManager = (*VOEManager)(nil)

func (v *VOEManager) getBaseURL() string {
	if v.BaseURL != "" {
		return strings.TrimRight(v.BaseURL, "/")
	}
	return defaultVOEBaseURL
}

// NewVOEManager initializes a VOE driver with an API key.
func NewVOEManager(apiKey string) *VOEManager {
	return &VOEManager{
		APIKey: strings.TrimSpace(apiKey),
	}
}

// NewVOEManagerFromConfig instantiates a VOEManager from an UploadConfig struct.
func NewVOEManagerFromConfig(cfg config.UploadConfig) *VOEManager {
	key := strings.TrimSpace(cfg.APIKey)
	if key == "" {
		key = strings.TrimSpace(cfg.Pass)
	}
	return NewVOEManager(key)
}

func (v *VOEManager) GetFiles(folderID string) (any, error) {
	resp, err := GetVOEFiles(v.APIKey, folderID)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.GetFiles: GetVOEFiles failed: %v", err)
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
		code := f.Code()
		link := f.Link
		if link == "" && f.URL != "" {
			link = f.URL
		}
		if link == "" && code != "" {
			link = fmt.Sprintf("https://voe.sx/%s", code)
		}
		embed := f.EmbedLink()
		files = append(files, item{
			Linkid:      code,
			Name:        f.DisplayName(),
			Size:        f.Int64Size(),
			Link:        link,
			DownloadURL: link,
			EmbedURL:    embed,
		})
	}
	return config.NewPaginatedList(files, len(files), "", false), nil
}

func (v *VOEManager) GetFolders(folderID string) (any, error) {
	resp, err := GetVOEFiles(v.APIKey, folderID)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.GetFolders: GetVOEFiles failed: %v", err)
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

func (v *VOEManager) CreateFolder(parentID string, name string) error {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return fmt.Errorf("folder name is required")
	}

	apiURL := fmt.Sprintf("%s/folder/create", v.getBaseURL())
	params := map[string]string{
		"key":  v.APIKey,
		"name": cleanName,
	}
	cleanParent := strings.TrimSpace(parentID)
	if cleanParent != "" && cleanParent != "/" && cleanParent != "root" && cleanParent != "0" {
		params["parent_id"] = cleanParent
	} else {
		params["parent_id"] = "0"
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[VOE] VOEManager.CreateFolder: requests.Get failed: %v", err)
		return fmt.Errorf("voe create folder request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("voe create folder failed (%d): %s", resp.StatusCode, resp.Text())
	}
	cache.InvalidateHostAccountCache("voe", v.APIKey)
	return nil
}

func (v *VOEManager) DeleteFolder(folderID string) error {
	cleanID := strings.TrimSpace(folderID)
	if cleanID == "" {
		return fmt.Errorf("folder ID is required")
	}

	apiURL := fmt.Sprintf("%s/folder/delete", v.getBaseURL())
	params := map[string]string{
		"key":    v.APIKey,
		"fld_id": cleanID,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[VOE] VOEManager.DeleteFolder: requests.Get failed: %v", err)
		return fmt.Errorf("voe delete folder request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("voe delete folder failed (%d): %s", resp.StatusCode, resp.Text())
	}
	cache.InvalidateHostAccountCache("voe", v.APIKey)
	return nil
}

func (v *VOEManager) RenameFolder(folderID string, newName string) error {
	cleanID := strings.TrimSpace(folderID)
	cleanName := strings.TrimSpace(newName)
	if cleanID == "" || cleanName == "" {
		return fmt.Errorf("folder ID and new name are required")
	}

	apiURL := fmt.Sprintf("%s/folder/rename", v.getBaseURL())
	params := map[string]string{
		"key":    v.APIKey,
		"fld_id": cleanID,
		"name":   cleanName,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[VOE] VOEManager.RenameFolder: requests.Get failed: %v", err)
		return fmt.Errorf("voe rename folder request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("voe rename folder failed (%d): %s", resp.StatusCode, resp.Text())
	}
	cache.InvalidateHostAccountCache("voe", v.APIKey)
	return nil
}

func (v *VOEManager) RenameFile(fileID string, newName string) error {
	cleanID := strings.TrimSpace(fileID)
	cleanName := strings.TrimSpace(newName)
	if cleanID == "" || cleanName == "" {
		return fmt.Errorf("file code and new title are required")
	}

	apiURL := fmt.Sprintf("%s/file/rename", v.getBaseURL())
	params := map[string]string{
		"key":       v.APIKey,
		"file_code": cleanID,
		"title":     cleanName,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[VOE] VOEManager.RenameFile: requests.Get failed: %v", err)
		return fmt.Errorf("voe rename file request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("voe rename file failed (%d): %s", resp.StatusCode, resp.Text())
	}
	cache.InvalidateHostAccountCache("voe", v.APIKey)
	return nil
}

func (v *VOEManager) DeleteFile(fileID string) error {
	cleanID := strings.TrimSpace(fileID)
	if cleanID == "" {
		return fmt.Errorf("file code is required")
	}

	apiURL := fmt.Sprintf("%s/file/delete", v.getBaseURL())
	params := map[string]string{
		"key":       v.APIKey,
		"file_code": cleanID,
		"del_code":  cleanID,
	}

	resp, err := requests.Get(apiURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[VOE] VOEManager.DeleteFile: requests.Get failed: %v", err)
		return fmt.Errorf("voe delete file request failed: %w", err)
	}
	if !resp.OK() {
		return fmt.Errorf("voe delete file failed (%d): %s", resp.StatusCode, resp.Text())
	}
	cache.InvalidateHostAccountCache("voe", v.APIKey)
	return nil
}

// GetUploadURL resolves the remote upload server node endpoint.
func (v *VOEManager) GetUploadURL() (string, error) {
	serverURL := fmt.Sprintf("%s/upload/server", v.getBaseURL())
	resp, err := requests.Get(serverURL, requests.Params{
		Params: map[string]string{
			"key": v.APIKey,
		},
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[VOE] VOEManager.GetUploadURL: requests.Get failed: %v", err)
		return "", fmt.Errorf("failed to fetch voe upload server URL: %w", err)
	}

	var serverResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
		Result any    `json:"result"`
	}
	if err := resp.JSON(&serverResp); err != nil {
		logger.Errorf("[VOE] VOEManager.GetUploadURL: resp.JSON failed: %v", err)
		return "", fmt.Errorf("failed to parse voe upload server response: %w", err)
	}

	var targetUploadURL string
	switch r := serverResp.Result.(type) {
	case string:
		targetUploadURL = r
	case map[string]any:
		if u, ok := r["upload_url"].(string); ok {
			targetUploadURL = u
		}
	}

	if targetUploadURL == "" {
		return "", fmt.Errorf("empty upload URL returned by voe server: %s", resp.Text())
	}
	return targetUploadURL, nil
}

func (v *VOEManager) UploadFile(filename string, file []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("voe_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, file, 0600); err != nil {
		logger.Errorf("[VOE] VOEManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return v.UploadFileFromFile(tmpFile, "", nil)
}

func (v *VOEManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return v.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext streams a video to VOE with automatic server resolution, pacer retries and live progress tracking.
func (v *VOEManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	var result any
	err := pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, fmt.Sprintf("VOE upload (%s)", filepath.Base(filePath)), func(attempt int) error {
		res, err := v.uploadStreamOnce(ctx, filePath, folderID, progressFn)
		if err != nil {
			logger.Errorf("[VOE] VOEManager.UploadFileFromFileWithContext: v.uploadStreamOnce failed: %v", err)
			return err
		}
		result = res
		return nil
	})
	if err != nil {
		logger.Errorf("[VOE] VOEManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
		return nil, err
	}
	cache.InvalidateHostAccountCache("voe", v.APIKey)
	return result, nil
}

func (v *VOEManager) uploadStreamOnce(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	targetUploadURL, err := v.GetUploadURL()
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: v.GetUploadURL failed: %v", err)
		return nil, err
	}

	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	filename := filepath.Base(filePath)

	cleanFolder := strings.TrimSpace(folderID)
	if cleanFolder == "/" || cleanFolder == "0" || cleanFolder == "root" {
		cleanFolder = ""
	}

	var tempBuffer bytes.Buffer
	tempWriter := multipart.NewWriter(&tempBuffer)
	_ = tempWriter.WriteField("key", v.APIKey)
	if cleanFolder != "" {
		_ = tempWriter.WriteField("fld_id", cleanFolder)
	}
	_, _ = tempWriter.CreateFormFile("file", filename)
	headerSize := tempBuffer.Len()
	_ = tempWriter.Close()
	bufBytes := tempBuffer.Bytes()
	headerBytes := bufBytes[:headerSize]
	footerBytes := bufBytes[headerSize:]
	totalSize := int64(len(headerBytes)) + fileSize + int64(len(footerBytes))
	contentType := tempWriter.FormDataContentType()

	bodyReader := io.MultiReader(
		bytes.NewReader(headerBytes),
		file,
		bytes.NewReader(footerBytes),
	)

	progressReader := &progress.HostProgressReader{
		HostName:   "VOE",
		Reader:     bodyReader,
		Total:      totalSize,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressFn,
	}

	req, err := http.NewRequestWithContext(ctx, "POST", targetUploadURL, progressReader)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: http.NewRequestWithContext failed: %v", err)
		return nil, fmt.Errorf("failed to create upload request: %w", err)
	}

	req.Header.Set("Content-Type", contentType)
	req.ContentLength = totalSize

	client := &http.Client{Timeout: 0}
	logger.Infof("[VOE] Starting streaming upload for %s (%.2f MB)...", filename, float64(fileSize)/1024/1024)

	uploadResp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: client.Do failed: %v", err)
		return nil, fmt.Errorf("voe upload request error: %w", err)
	}
	defer uploadResp.Body.Close()

	respBody, err := io.ReadAll(uploadResp.Body)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: io.ReadAll failed: %v", err)
		return nil, fmt.Errorf("failed to read voe upload response: %w", err)
	}

	if pacer.IsTransientHTTPStatus(uploadResp.StatusCode) {
		return nil, fmt.Errorf("voe transient HTTP %d: %s", uploadResp.StatusCode, string(respBody))
	}

	var rawMap map[string]any
	if err := json.Unmarshal(respBody, &rawMap); err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse voe upload json: %s", string(respBody))
	}

	var fileCode string
	extractCode := func(obj any) string {
		if m, ok := obj.(map[string]any); ok {
			for _, k := range []string{"file_code", "filecode", "file_id", "fileid", "code", "id"} {
				if v, ok := m[k]; ok && v != nil {
					switch s := v.(type) {
					case string:
						if s != "" {
							return s
						}
					case float64:
						if s > 0 {
							return fmt.Sprintf("%.0f", s)
						}
					}
				}
			}
		}
		return ""
	}

	// 1. Check "file" object (e.g. {"file": {"file_code": "h1iuznhcx3tp", "id": 94636038}})
	if fObj, ok := rawMap["file"]; ok && fObj != nil {
		fileCode = extractCode(fObj)
	}

	// 2. Check "result" object or slice (e.g. {"result": [{"filecode": "..."}]})
	if fileCode == "" {
		if rObj, ok := rawMap["result"]; ok && rObj != nil {
			switch r := rObj.(type) {
			case []any:
				if len(r) > 0 {
					fileCode = extractCode(r[0])
				}
			case map[string]any:
				fileCode = extractCode(r)
			case string:
				fileCode = r
			}
		}
	}

	// 3. Check root keys (e.g. {"file_code": "...", "filecode": "..."})
	if fileCode == "" {
		fileCode = extractCode(rawMap)
	}

	// 4. Regex fallback on raw response
	if fileCode == "" {
		re := regexp.MustCompile(`"(?:file_code|filecode)"\s*:\s*"([^"]+)"`)
		matches := re.FindSubmatch(respBody)
		if len(matches) > 1 {
			fileCode = string(matches[1])
		}
	}

	if fileCode == "" {
		return nil, fmt.Errorf("voe upload completed but no file code in response: %s", string(respBody))
	}

	finalURL := fmt.Sprintf("https://voe.sx/%s", fileCode)
	embedURL := fmt.Sprintf("https://voe.sx/e/%s", fileCode)

	logger.Infof("[VOE] Upload complete! FileCode=%s URL=%s", fileCode, finalURL)

	return map[string]any{
		"filecode": fileCode,
		"url":      finalURL,
		"embedurl": embedURL,
	}, nil
}
