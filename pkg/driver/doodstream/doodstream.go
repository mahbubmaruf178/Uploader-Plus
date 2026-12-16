package doodstream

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

type DoodstreamFolder struct {
	Name  string `json:"name"`
	Code  string `json:"code"`
	FldID any    `json:"fld_id"`
}

func (f DoodstreamFolder) StringID() string {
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

type DoodstreamFile struct {
	DownloadURL string `json:"download_url"`
	SingleImg   string `json:"single_img"`
	FileCode    string `json:"file_code"`
	Canplay     any    `json:"canplay"`
	Length      any    `json:"length"`
	Views       any    `json:"views"`
	Uploaded    string `json:"uploaded"`
	Public      any    `json:"public"`
	FldID       any    `json:"fld_id"`
	Title       string `json:"title"`
	Size        any    `json:"size"`
}

type DoodstreamListResult struct {
	Folders []DoodstreamFolder `json:"folders"`
	Files   []DoodstreamFile   `json:"files"`
}

type DoodstreamListResponse struct {
	Msg        string               `json:"msg"`
	Status     int                  `json:"status"`
	Result     DoodstreamListResult `json:"result"`
	ServerTime string               `json:"server_time"`
}

// GetDoodstreamFiles fetches file and folder lists from the Doodstream API.
func GetDoodstreamFiles(apiKey, folderID string, noCache ...bool) (*DoodstreamListResponse, error) {
	if apiKey == "" {
		return nil, fmt.Errorf("doodstream API key is required")
	}

	accID, title := cache.AccountCacheIdentityFromRaw("", apiKey)
	return cache.CachedHostListWithIdentity("doodstream", accID, title, folderID, noCache, func() (*DoodstreamListResponse, error) {
		baseURL := "https://doodapi.co/api/folder/list"
		params := map[string]string{
			"key": apiKey,
		}
		if folderID != "" {
			params["fld_id"] = folderID
		}

		bypassCache := cache.IsBypassCache(noCache)
		resp, err := requests.Get(baseURL, requests.Params{
			Params:  params,
			NoCache: bypassCache,
		})
		if err != nil {
			logger.Errorf("[Doodstream] GetDoodstreamFiles: requests.Get failed: %v", err)
			return nil, fmt.Errorf("doodstream request failed: %w", err)
		}

		logger.Debugf("[Doodstream] Response (FromCache=%v): status=%d", resp.FromCache, resp.StatusCode)

		if !resp.OK() {
			logger.AuditAPIError("doodstream", baseURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("HTTP error"))
			return nil, fmt.Errorf("doodstream http error (%d): %s", resp.StatusCode, resp.Text())
		}

		var result DoodstreamListResponse
		if err := resp.JSON(&result); err != nil {
			logger.AuditAPIError("doodstream", baseURL, resp.StatusCode, resp.Bytes(), err)
			return nil, fmt.Errorf("doodstream response parse failed: %w\nbody=%s", err, resp.Text())
		}

		if result.Status != 200 {
			logger.AuditAPIError("doodstream", baseURL, resp.StatusCode, resp.Bytes(), fmt.Errorf("API error: %s", result.Msg))
			return nil, fmt.Errorf("doodstream api error (%d): %s", result.Status, result.Msg)
		}

		logger.Infof("[Doodstream] Success. Folders=%d Files=%d", len(result.Result.Folders), len(result.Result.Files))
		return &result, nil
	})
}

// DoodstreamManager implements domain.HostFileManager for Doodstream.
type DoodstreamManager struct {
	APIKey string
}

// NewDoodstreamManager creates a new manager for Doodstream operations.
func NewDoodstreamManager(apiKey string) *DoodstreamManager {
	return &DoodstreamManager{APIKey: apiKey}
}

func (d *DoodstreamManager) GetFiles(folderID string) (any, error) {
	resp, err := GetDoodstreamFiles(d.APIKey, folderID)
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.GetFiles: GetDoodstreamFiles failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), "", false), nil
}

func (d *DoodstreamManager) GetFolders(folderID string) (any, error) {
	resp, err := GetDoodstreamFiles(d.APIKey, folderID)
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.GetFolders: GetDoodstreamFiles failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

func (d *DoodstreamManager) CreateFolder(parentID string, name string) error {
	if name == "" {
		return fmt.Errorf("folder name is required")
	}

	baseURL := "https://doodapi.co/api/folder/create"
	params := map[string]string{
		"key":  d.APIKey,
		"name": name,
	}
	if parentID != "" {
		params["parent_id"] = parentID
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.CreateFolder: requests.Get failed: %v", err)
		return fmt.Errorf("doodstream folder create request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.CreateFolder: resp.JSON failed: %v", err)
		return fmt.Errorf("doodstream folder create parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("doodstream api error: %s", apiResp.Msg)
	}

	return nil
}

func (d *DoodstreamManager) DeleteFile(fileID string) error {
	if fileID == "" {
		return fmt.Errorf("file_code is required")
	}

	baseURL := "https://doodapi.co/api/file/delete"
	params := map[string]string{
		"key":       d.APIKey,
		"file_code": fileID,
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.DeleteFile: requests.Get failed: %v", err)
		return fmt.Errorf("doodstream delete file request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.DeleteFile: resp.JSON failed: %v", err)
		return fmt.Errorf("doodstream delete file parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("doodstream api error: %s", apiResp.Msg)
	}

	return nil
}

func (d *DoodstreamManager) DeleteFolder(folderID string) error {
	return fmt.Errorf("folder deletion is not supported by Doodstream API")
}

func (d *DoodstreamManager) RenameFile(fileID string, newName string) error {
	if fileID == "" || newName == "" {
		return fmt.Errorf("fileID and newName are required")
	}

	baseURL := "https://doodapi.co/api/file/rename"
	params := map[string]string{
		"key":       d.APIKey,
		"file_code": fileID,
		"title":     newName,
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.RenameFile: requests.Get failed: %v", err)
		return fmt.Errorf("doodstream file rename request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.RenameFile: resp.JSON failed: %v", err)
		return fmt.Errorf("doodstream file rename parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("doodstream api error: %s", apiResp.Msg)
	}

	return nil
}

func (d *DoodstreamManager) RenameFolder(folderID string, newName string) error {
	if folderID == "" || newName == "" {
		return fmt.Errorf("folderID and newName are required")
	}

	baseURL := "https://doodapi.co/api/folder/rename"
	params := map[string]string{
		"key":    d.APIKey,
		"fld_id": folderID,
		"name":   newName,
	}

	resp, err := requests.Get(baseURL, requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.RenameFolder: requests.Get failed: %v", err)
		return fmt.Errorf("doodstream folder rename request failed: %w", err)
	}

	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
	}
	if err := resp.JSON(&apiResp); err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.RenameFolder: resp.JSON failed: %v", err)
		return fmt.Errorf("doodstream folder rename parse failed: %w", err)
	}

	if apiResp.Status != 200 {
		return fmt.Errorf("doodstream api error: %s", apiResp.Msg)
	}

	return nil
}

func parseDoodstreamUploadServerResponse(raw []byte) (string, error) {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" {
		return "", fmt.Errorf("doodstream returned empty upload server response")
	}

	var env struct {
		Status int             `json:"status"`
		Msg    string          `json:"msg"`
		Result json.RawMessage `json:"result"`
	}
	if err := json.Unmarshal([]byte(trimmed), &env); err != nil {
		snippet := trimmed
		if len(snippet) > 200 {
			snippet = snippet[:200] + "..."
		}
		return "", fmt.Errorf("failed to parse doodstream upload server response (%w): %s", err, snippet)
	}

	if env.Status != 0 && env.Status != 200 {
		msg := strings.TrimSpace(env.Msg)
		if msg == "" {
			msg = "request rejected"
		}
		return "", fmt.Errorf("doodstream API error (%d): %s", env.Status, msg)
	}

	if len(env.Result) == 0 || string(env.Result) == "null" {
		return "", fmt.Errorf("empty upload URL returned by doodstream (msg=%q)", env.Msg)
	}

	// Case 1: result is a plain URL string ("https://...")
	var strURL string
	if err := json.Unmarshal(env.Result, &strURL); err == nil {
		strURL = strings.TrimSpace(strURL)
		if strURL != "" {
			return strURL, nil
		}
	}

	// Case 2: result is a JSON object ({"upload_url": "..."} or {"url": "..."} or {"server": "..."})
	var obj map[string]any
	if err := json.Unmarshal(env.Result, &obj); err == nil && len(obj) > 0 {
		for _, key := range []string{"upload_url", "url", "server", "upload_server", "endpoint"} {
			if v, ok := obj[key].(string); ok && strings.TrimSpace(v) != "" {
				return strings.TrimSpace(v), nil
			}
		}
		for _, val := range obj {
			if s, ok := val.(string); ok {
				s = strings.TrimSpace(s)
				if strings.HasPrefix(s, "http://") || strings.HasPrefix(s, "https://") {
					return s, nil
				}
			}
		}
	}

	// Case 3: result is an array of URLs or server objects
	var arr []json.RawMessage
	if err := json.Unmarshal(env.Result, &arr); err == nil && len(arr) > 0 {
		var firstStr string
		if json.Unmarshal(arr[0], &firstStr) == nil && strings.TrimSpace(firstStr) != "" {
			return strings.TrimSpace(firstStr), nil
		}
		var firstObj map[string]any
		if json.Unmarshal(arr[0], &firstObj) == nil {
			for _, key := range []string{"upload_url", "url", "server"} {
				if v, ok := firstObj[key].(string); ok && strings.TrimSpace(v) != "" {
					return strings.TrimSpace(v), nil
				}
			}
		}
	}

	snippet := trimmed
	if len(snippet) > 250 {
		snippet = snippet[:250] + "..."
	}
	return "", fmt.Errorf("empty upload URL returned by doodstream (response: %s)", snippet)
}

func (d *DoodstreamManager) UploadFile(filename string, file []byte) (any, error) {
	baseURL := "https://doodapi.co/api/upload/server"
	resp, err := requests.Get(baseURL, requests.Params{
		Params: map[string]string{
			"key": d.APIKey,
		},
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.UploadFile: requests.Get failed: %v", err)
		return nil, fmt.Errorf("failed to fetch upload server URL: %w", err)
	}

	uploadURL, err := parseDoodstreamUploadServerResponse([]byte(resp.Text()))
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.UploadFile: %v", err)
		return nil, err
	}

	postResp, err := requests.Post(uploadURL, requests.Params{
		Params: map[string]string{
			"api_key": d.APIKey,
		},
		Data: map[string]string{
			"api_key": d.APIKey,
		},
		Files: map[string]requests.FileInput{
			"file": {
				Filename: filename,
				Content:  file,
			},
		},
		Timeout: 10 * time.Minute,
	})
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.UploadFile: requests.Post failed: %v", err)
		return nil, fmt.Errorf("doodstream upload request failed: %w", err)
	}

	if !postResp.OK() {
		return nil, fmt.Errorf("doodstream upload failed (%d): %s", postResp.StatusCode, postResp.Text())
	}

	return postResp.Text(), nil
}

// UploadFileFromFile streams a local file to Doodstream with optional folder ID and progress callback.
func (d *DoodstreamManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return d.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext streams a local file to Doodstream with a cancellable context and rclone pacer retry.
func (d *DoodstreamManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	var result any
	err := pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, fmt.Sprintf("Doodstream upload (%s)", filepath.Base(filePath)), func(attempt int) error {
		res, err := d.uploadStreamOnce(ctx, filePath, folderID, progressFn)
		if err != nil {
			logger.Errorf("[Doodstream] DoodstreamManager.UploadFileFromFileWithContext: d.uploadStreamOnce failed: %v", err)
			return err
		}
		result = res
		return nil
	})
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
		return nil, err
	}
	return result, nil
}

func (d *DoodstreamManager) uploadStreamOnce(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	uploadURL, err := d.fetchUploadServerURL()
	if err != nil {
		return nil, err
	}
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.uploadStreamOnce: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.uploadStreamOnce: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	filename := filepath.Base(filePath)
	progressReader, contentType, totalSize := buildDoodstreamMultipartReader(file, stat.Size(), d.APIKey, folderID, filename, progressFn)
	logger.Infof("[Doodstream] Starting streaming upload for %s (%.2f MB)...", filename, float64(stat.Size())/1024/1024)
	respBody, err := executeDoodstreamUploadRequest(ctx, uploadURL, contentType, totalSize, progressReader)
	if err != nil {
		return nil, err
	}
	return parseDoodstreamUploadResult(respBody)
}

func (d *DoodstreamManager) fetchUploadServerURL() (string, error) {
	baseURL := "https://doodapi.co/api/upload/server"
	resp, err := requests.Get(baseURL, requests.Params{
		Params:  map[string]string{"key": d.APIKey},
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.uploadStreamOnce: requests.Get failed: %v", err)
		return "", fmt.Errorf("failed to fetch upload server URL: %w", err)
	}
	uploadURL, err := parseDoodstreamUploadServerResponse([]byte(resp.Text()))
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.uploadStreamOnce: %v", err)
		return "", err
	}
	return uploadURL, nil
}

func buildDoodstreamMultipartReader(file *os.File, fileSize int64, apiKey, folderID, filename string, progressFn config.HostUploadProgressFunc) (io.Reader, string, int64) {
	var tempBuffer bytes.Buffer
	tempWriter := multipart.NewWriter(&tempBuffer)
	_ = tempWriter.WriteField("api_key", apiKey)
	if folderID != "" {
		_ = tempWriter.WriteField("fld_id", folderID)
	}
	_, _ = tempWriter.CreateFormFile("file", filename)
	headerSize := tempBuffer.Len()
	_ = tempWriter.Close()
	bufBytes := tempBuffer.Bytes()
	headerBytes, footerBytes := bufBytes[:headerSize], bufBytes[headerSize:]
	totalSize := int64(len(headerBytes)) + fileSize + int64(len(footerBytes))
	bodyReader := io.MultiReader(bytes.NewReader(headerBytes), file, bytes.NewReader(footerBytes))
	return &progress.HostProgressReader{
		HostName: "Doodstream", Reader: bodyReader, Total: totalSize,
		StartTime: time.Now(), LastReport: time.Now(), ProgressFn: progressFn,
	}, tempWriter.FormDataContentType(), totalSize
}

func executeDoodstreamUploadRequest(ctx context.Context, uploadURL, contentType string, totalSize int64, body io.Reader) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", uploadURL, body)
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.uploadStreamOnce: http.NewRequestWithContext failed: %v", err)
		return nil, fmt.Errorf("failed to create upload request: %w", err)
	}
	req.Header.Set("Content-Type", contentType)
	req.ContentLength = totalSize

	client := &http.Client{Timeout: 0}
	uploadResp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.uploadStreamOnce: client.Do failed: %v", err)
		return nil, fmt.Errorf("doodstream upload request error: %w", err)
	}
	defer uploadResp.Body.Close()

	respBody, err := io.ReadAll(uploadResp.Body)
	if err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.uploadStreamOnce: io.ReadAll failed: %v", err)
		return nil, fmt.Errorf("failed to read doodstream upload response: %w", err)
	}
	return respBody, nil
}

func parseDoodstreamUploadResult(respBody []byte) (map[string]any, error) {
	var doodResult struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
		Result []struct {
			Filecode    string `json:"filecode"`
			DownloadURL string `json:"download_url"`
		} `json:"result"`
	}
	if err := json.Unmarshal(respBody, &doodResult); err != nil {
		logger.Errorf("[Doodstream] DoodstreamManager.uploadStreamOnce: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse doodstream upload response: %s", string(respBody))
	}
	if doodResult.Status != 200 || len(doodResult.Result) == 0 {
		return nil, fmt.Errorf("doodstream upload failed: %s", doodResult.Msg)
	}
	item := doodResult.Result[0]
	videoURL := "https://doodstream.com/d/" + item.Filecode
	logger.Infof("[Doodstream] Upload complete! Filecode=%s URL=%s", item.Filecode, videoURL)
	return map[string]any{"filecode": item.Filecode, "url": videoURL}, nil
}
