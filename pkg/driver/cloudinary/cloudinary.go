package cloudinary

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

// Constants modeled after https://rclone.org/cloudinary/ (github.com/rclone/rclone/backend/cloudinary).
const (
	cloudinaryDefaultAPIBase  = "https://api.cloudinary.com/v1_1"
	cloudinaryChunkUploadSize = 20 * 1024 * 1024 // 20 MiB chunk size for upload_chunked
)

// CloudinaryFolder represents a folder in Cloudinary Media Library.
type CloudinaryFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

// CloudinaryFile represents a media asset in Cloudinary.
type CloudinaryFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	Uploaded    string `json:"uploaded,omitempty"`
	DownloadURL string `json:"download_url,omitempty"`
	SingleImg   string `json:"single_img,omitempty"`
	MimeType    string `json:"mime_type,omitempty"`
	FldID       string `json:"fld_id,omitempty"`
}

// CloudinaryListResult contains folders and files returned by Cloudinary.
type CloudinaryListResult struct {
	Folders []CloudinaryFolder `json:"folders"`
	Files   []CloudinaryFile   `json:"files"`
}

// CloudinaryListResponse wraps CloudinaryListResult.
type CloudinaryListResponse struct {
	Msg    string               `json:"msg"`
	Status int                  `json:"status"`
	Result CloudinaryListResult `json:"result"`
}

// CloudinaryManager implements domain.HostFileManager for Cloudinary Media Library.
type CloudinaryManager struct {
	CloudName     string
	APIKey        string
	APISecret     string
	UploadPreset  string
	UploadPrefix  string
	DefaultFolder string
	Client        *http.Client
}

// NewCloudinaryManager constructs a CloudinaryManager from an UploadConfig.
// Mapping:
// - CloudName:     cfg.APIKey or cfg.DeviceID (also parses cloudinary://api_key:api_secret@cloud_name)
// - APIKey:        cfg.Username (or cfg.ClientID)
// - APISecret:     cfg.Pass (or cfg.ClientSecret; plain or rclone-obscured)
// - UploadPreset:  cfg.ShareID (optional)
// - DefaultFolder: cfg.RootFolderID (optional root folder path)
func NewCloudinaryManager(cfg *config.UploadConfig) *CloudinaryManager {
	if cfg == nil {
		return &CloudinaryManager{
			UploadPrefix: cloudinaryDefaultAPIBase,
			Client:       &http.Client{Timeout: 0},
		}
	}

	cloudName := strings.TrimSpace(cfg.DeviceID)
	if cloudName == "" {
		cloudName = strings.TrimSpace(cfg.APIKey)
	}
	apiKey := strings.TrimSpace(cfg.Username)
	if apiKey == "" {
		apiKey = strings.TrimSpace(cfg.ClientID)
	}
	apiSecret := strings.TrimSpace(cfg.Pass)
	if apiSecret == "" {
		apiSecret = strings.TrimSpace(cfg.ClientSecret)
	}
	uploadPreset := strings.TrimSpace(cfg.ShareID)
	defaultFolder := strings.Trim(strings.TrimSpace(cfg.RootFolderID), "/")
	uploadPrefix := cloudinaryDefaultAPIBase

	// Support CLOUDINARY_URL=cloudinary://api_key:api_secret@cloud_name
	for _, candidate := range []string{cfg.APIKey, cfg.RefreshToken, cfg.DeviceID} {
		raw := strings.TrimSpace(candidate)
		raw = strings.TrimPrefix(raw, "CLOUDINARY_URL=")
		if strings.HasPrefix(raw, "cloudinary://") {
			if u, err := url.Parse(raw); err == nil {
				if u.Host != "" {
					cloudName = u.Host
				}
				if u.User != nil {
					if u.User.Username() != "" {
						apiKey = u.User.Username()
					}
					if pw, ok := u.User.Password(); ok && pw != "" {
						apiSecret = pw
					}
				}
			}
		}
	}

	// Support pasting an rclone.conf [cloudinary] section
	for _, block := range []string{cfg.APIKey, cfg.RefreshToken} {
		if strings.Contains(block, "cloud_name") {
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
				case "cloud_name":
					cloudName = v
				case "api_key":
					if apiKey == "" {
						apiKey = v
					}
				case "api_secret":
					if apiSecret == "" {
						apiSecret = v
					}
				case "upload_preset":
					if uploadPreset == "" {
						uploadPreset = v
					}
				case "upload_prefix":
					if v != "" {
						uploadPrefix = strings.TrimRight(v, "/") + "/v1_1"
					}
				}
			}
		}
	}

	if apiSecret != "" {
		apiSecret = revealRcloneSecret(apiSecret)
	}

	return &CloudinaryManager{
		CloudName:     cloudName,
		APIKey:        apiKey,
		APISecret:     apiSecret,
		UploadPreset:  uploadPreset,
		UploadPrefix:  uploadPrefix,
		DefaultFolder: defaultFolder,
		Client:        &http.Client{Timeout: 0},
	}
}

func (c *CloudinaryManager) validateConfig() error {
	if c.CloudName == "" {
		return fmt.Errorf("cloudinary cloud_name is missing: configure Cloud Name in Host Manager")
	}
	if c.APIKey == "" || c.APISecret == "" {
		return fmt.Errorf("cloudinary credentials missing: configure API Key and API Secret in Host Manager")
	}
	return nil
}

// computeCloudinarySignature generates the SHA-1 hex signature required by Cloudinary signed Upload/Destroy/Rename APIs.
func computeCloudinarySignature(params map[string]string, apiSecret string) string {
	keys := make([]string, 0, len(params))
	for k, v := range params {
		if v == "" || k == "file" || k == "cloud_name" || k == "resource_type" || k == "api_key" || k == "signature" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)
	var pairs []string
	for _, k := range keys {
		pairs = append(pairs, fmt.Sprintf("%s=%s", k, params[k]))
	}
	toSign := strings.Join(pairs, "&") + apiSecret
	sum := sha1.Sum([]byte(toSign))
	return hex.EncodeToString(sum[:])
}

func (c *CloudinaryManager) resolveFolder(folderID string) string {
	clean := strings.Trim(strings.TrimSpace(folderID), "/")
	if clean == "0" || strings.EqualFold(clean, "root") {
		clean = ""
	}
	if clean == "" {
		return c.DefaultFolder
	}
	return clean
}

// GetCloudinaryFiles lists folders and assets from Cloudinary Media Library.
func GetCloudinaryFiles(cfg *config.UploadConfig, folderID string, noCache ...bool) (*CloudinaryListResponse, error) {
	mgr := NewCloudinaryManager(cfg)
	return cache.CachedHostList("cloudinary", cfg, mgr.resolveFolder(folderID), noCache, func() (*CloudinaryListResponse, error) {
		return mgr.ListFolder(context.Background(), folderID)
	})
}

func (c *CloudinaryManager) ListFolder(ctx context.Context, folderID string) (*CloudinaryListResponse, error) {
	if err := c.validateConfig(); err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.ListFolder: c.validateConfig failed: %v", err)
		return nil, err
	}
	targetFolder := c.resolveFolder(folderID)

	out := &CloudinaryListResponse{
		Msg:    "OK",
		Status: 200,
		Result: CloudinaryListResult{
			Folders: make([]CloudinaryFolder, 0),
			Files:   make([]CloudinaryFile, 0),
		},
	}

	// 1. Fetch subfolders via Admin API GET /folders or GET /folders/<path>
	foldersEndpoint := fmt.Sprintf("%s/%s/folders", c.UploadPrefix, url.PathEscape(c.CloudName))
	if targetFolder != "" {
		foldersEndpoint += "/" + targetFolder
	}
	if req, err := http.NewRequestWithContext(ctx, http.MethodGet, foldersEndpoint, nil); err == nil {
		req.SetBasicAuth(c.APIKey, c.APISecret)
		if resp, err := c.Client.Do(req); err == nil {
			body, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			if resp.StatusCode >= 200 && resp.StatusCode < 300 {
				var fRes struct {
					Folders []struct {
						Name string `json:"name"`
						Path string `json:"path"`
					} `json:"folders"`
				}
				if json.Unmarshal(body, &fRes) == nil {
					for _, fld := range fRes.Folders {
						p := strings.Trim(fld.Path, "/")
						if p == "" {
							p = fld.Name
						}
						out.Result.Folders = append(out.Result.Folders, CloudinaryFolder{
							ID:    p,
							FldID: p,
							Name:  fld.Name,
							Code:  p,
						})
					}
				}
			}
		}
	}

	// 2. Fetch resources via Search API (or fallback to /resources/<resource_type>)
	type cldAsset struct {
		AssetID      string `json:"asset_id"`
		PublicID     string `json:"public_id"`
		Filename     string `json:"filename"`
		Format       string `json:"format"`
		ResourceType string `json:"resource_type"`
		Type         string `json:"type"`
		Bytes        int64  `json:"bytes"`
		CreatedAt    string `json:"created_at"`
		SecureURL    string `json:"secure_url"`
		URL          string `json:"url"`
		Folder       string `json:"folder"`
		AssetFolder  string `json:"asset_folder"`
	}

	appendAsset := func(a cldAsset) {
		name := path.Base(a.PublicID)
		if a.Filename != "" {
			name = a.Filename
		}
		if a.Format != "" && !strings.HasSuffix(strings.ToLower(name), "."+strings.ToLower(a.Format)) {
			name = name + "." + a.Format
		}
		dlURL := a.SecureURL
		if dlURL == "" {
			dlURL = a.URL
		}
		resType := a.ResourceType
		if resType == "" {
			resType = "video"
		}
		idToken := fmt.Sprintf("%s:%s", resType, a.PublicID)
		out.Result.Files = append(out.Result.Files, CloudinaryFile{
			ID:          idToken,
			FileCode:    idToken,
			Name:        name,
			Title:       name,
			Size:        a.Bytes,
			Uploaded:    a.CreatedAt,
			DownloadURL: dlURL,
			SingleImg:   dlURL,
			MimeType:    resType,
			FldID:       targetFolder,
		})
	}

	searchEndpoint := fmt.Sprintf("%s/%s/resources/search", c.UploadPrefix, url.PathEscape(c.CloudName))
	expr := `folder=""`
	if targetFolder != "" {
		expr = fmt.Sprintf(`folder=%q OR asset_folder=%q`, targetFolder, targetFolder)
	}
	searchPayload, _ := json.Marshal(map[string]any{
		"expression":  expr,
		"max_results": 200,
	})
	searchedOK := false
	if sReq, err := http.NewRequestWithContext(ctx, http.MethodPost, searchEndpoint, bytes.NewReader(searchPayload)); err == nil {
		sReq.SetBasicAuth(c.APIKey, c.APISecret)
		sReq.Header.Set("Content-Type", "application/json")
		if sResp, err := c.Client.Do(sReq); err == nil {
			sBody, _ := io.ReadAll(sResp.Body)
			sResp.Body.Close()
			if sResp.StatusCode >= 200 && sResp.StatusCode < 300 {
				var sRes struct {
					Resources []cldAsset `json:"resources"`
				}
				if json.Unmarshal(sBody, &sRes) == nil {
					searchedOK = true
					for _, a := range sRes.Resources {
						appendAsset(a)
					}
				}
			}
		}
	}

	if !searchedOK {
		for _, rType := range []string{"video", "image", "raw"} {
			q := url.Values{}
			q.Set("type", "upload")
			q.Set("max_results", "100")
			if targetFolder != "" {
				q.Set("prefix", targetFolder+"/")
			}
			resURL := fmt.Sprintf("%s/%s/resources/%s?%s", c.UploadPrefix, url.PathEscape(c.CloudName), rType, q.Encode())
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, resURL, nil)
			if err != nil {
				logger.Errorf("[Cloudinary] CloudinaryManager.ListFolder: http.NewRequestWithContext failed: %v", err)
				continue
			}
			req.SetBasicAuth(c.APIKey, c.APISecret)
			resp, err := c.Client.Do(req)
			if err != nil {
				logger.Errorf("[Cloudinary] CloudinaryManager.ListFolder: c.Client.Do failed: %v", err)
				continue
			}
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			if resp.StatusCode >= 200 && resp.StatusCode < 300 {
				var rRes struct {
					Resources []cldAsset `json:"resources"`
				}
				if json.Unmarshal(b, &rRes) == nil {
					for _, a := range rRes.Resources {
						appendAsset(a)
					}
				}
			}
		}
	}

	logger.Infof("[Cloudinary] Listed folder=%q: Folders=%d Files=%d", targetFolder, len(out.Result.Folders), len(out.Result.Files))
	return out, nil
}

func (c *CloudinaryManager) GetFiles(folderID string) (any, error) {
	resp, err := c.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.GetFiles: c.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), "", false), nil
}

func (c *CloudinaryManager) GetFolders(folderID string) (any, error) {
	resp, err := c.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.GetFolders: c.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

func (c *CloudinaryManager) CreateFolder(parentID string, name string) error {
	if err := c.validateConfig(); err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.CreateFolder: c.validateConfig failed: %v", err)
		return err
	}
	cleanName := strings.Trim(strings.TrimSpace(name), "/")
	if cleanName == "" {
		return fmt.Errorf("folder name is required")
	}
	parent := c.resolveFolder(parentID)
	fullPath := cleanName
	if parent != "" {
		fullPath = path.Join(parent, cleanName)
	}
	endpoint := fmt.Sprintf("%s/%s/folders/%s", c.UploadPrefix, url.PathEscape(c.CloudName), fullPath)
	req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, endpoint, nil)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.CreateFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.SetBasicAuth(c.APIKey, c.APISecret)
	resp, err := c.Client.Do(req)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.CreateFolder: c.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("cloudinary create folder HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	return nil
}

func splitCloudinaryResourceID(raw string) (string, string) {
	s := strings.TrimSpace(raw)
	for _, rt := range []string{"video:", "image:", "raw:"} {
		if strings.HasPrefix(s, rt) {
			return strings.TrimSuffix(rt, ":"), strings.TrimPrefix(s, rt)
		}
	}
	return "video", s
}

func (c *CloudinaryManager) DeleteFile(fileID string) error {
	if err := c.validateConfig(); err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.DeleteFile: c.validateConfig failed: %v", err)
		return err
	}
	resType, pubID := splitCloudinaryResourceID(fileID)
	if pubID == "" {
		return fmt.Errorf("public_id is required")
	}

	for _, candidateType := range []string{resType, "video", "image", "raw"} {
		ts := strconv.FormatInt(time.Now().Unix(), 10)
		params := map[string]string{
			"public_id": pubID,
			"timestamp": ts,
		}
		sig := computeCloudinarySignature(params, c.APISecret)

		form := url.Values{}
		form.Set("public_id", pubID)
		form.Set("timestamp", ts)
		form.Set("api_key", c.APIKey)
		form.Set("signature", sig)

		endpoint := fmt.Sprintf("%s/%s/%s/destroy", c.UploadPrefix, url.PathEscape(c.CloudName), candidateType)
		req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, endpoint, strings.NewReader(form.Encode()))
		if err != nil {
			logger.Errorf("[Cloudinary] CloudinaryManager.DeleteFile: http.NewRequestWithContext failed: %v", err)
			return err
		}
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		resp, err := c.Client.Do(req)
		if err != nil {
			logger.Errorf("[Cloudinary] CloudinaryManager.DeleteFile: c.Client.Do failed: %v", err)
			return err
		}
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		if resp.StatusCode >= 200 && resp.StatusCode < 300 && strings.Contains(string(b), `"ok"`) {
			return nil
		}
	}
	return nil
}

func (c *CloudinaryManager) DeleteFolder(folderID string) error {
	if err := c.validateConfig(); err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.DeleteFolder: c.validateConfig failed: %v", err)
		return err
	}
	cleanFolder := strings.Trim(strings.TrimSpace(folderID), "/")
	if cleanFolder == "" {
		return fmt.Errorf("folder path is required")
	}
	endpoint := fmt.Sprintf("%s/%s/folders/%s", c.UploadPrefix, url.PathEscape(c.CloudName), cleanFolder)
	req, err := http.NewRequestWithContext(context.Background(), http.MethodDelete, endpoint, nil)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.DeleteFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.SetBasicAuth(c.APIKey, c.APISecret)
	resp, err := c.Client.Do(req)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.DeleteFolder: c.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("cloudinary delete folder HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	return nil
}

func (c *CloudinaryManager) RenameFile(fileID string, newName string) error {
	if err := c.validateConfig(); err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.RenameFile: c.validateConfig failed: %v", err)
		return err
	}
	resType, fromPubID := splitCloudinaryResourceID(fileID)
	cleanNew := strings.TrimSpace(newName)
	if fromPubID == "" || cleanNew == "" {
		return fmt.Errorf("public_id and newName are required")
	}
	ext := filepath.Ext(cleanNew)
	if ext != "" {
		cleanNew = strings.TrimSuffix(cleanNew, ext)
	}
	dir := path.Dir(fromPubID)
	toPubID := cleanNew
	if dir != "." && dir != "/" && dir != "" {
		toPubID = path.Join(dir, cleanNew)
	}

	ts := strconv.FormatInt(time.Now().Unix(), 10)
	params := map[string]string{
		"from_public_id": fromPubID,
		"to_public_id":   toPubID,
		"timestamp":      ts,
	}
	sig := computeCloudinarySignature(params, c.APISecret)

	form := url.Values{}
	form.Set("from_public_id", fromPubID)
	form.Set("to_public_id", toPubID)
	form.Set("timestamp", ts)
	form.Set("api_key", c.APIKey)
	form.Set("signature", sig)

	endpoint := fmt.Sprintf("%s/%s/%s/rename", c.UploadPrefix, url.PathEscape(c.CloudName), resType)
	req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.RenameFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := c.Client.Do(req)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.RenameFile: c.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("cloudinary rename HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	return nil
}

func (c *CloudinaryManager) RenameFolder(folderID string, newName string) error {
	return fmt.Errorf("cloudinary folders cannot be renamed directly via API; create a new folder instead")
}

func (c *CloudinaryManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpFile := filepath.Join(os.TempDir(), fmt.Sprintf("cloudinary_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return c.UploadFileFromFile(tmpFile, "", nil)
}

func (c *CloudinaryManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return c.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

func (c *CloudinaryManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	if err := c.validateConfig(); err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: c.validateConfig failed: %v", err)
		return nil, err
	}
	f, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open local file: %w", err)
	}
	defer f.Close()

	stat, err := f.Stat()
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: f.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat local file: %w", err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)
	targetFolder := c.resolveFolder(folderID)

	startTime := time.Now()
	progressTracker := &progress.HostProgressReader{
		HostName:   "Cloudinary",
		Total:      fileSize,
		StartTime:  startTime,
		LastReport: startTime,
		ProgressFn: progressFn,
	}

	var rnd [8]byte
	_, _ = rand.Read(rnd[:])
	uniqueUploadID := hex.EncodeToString(rnd[:])

	var lastRespBody []byte
	totalChunks := int((fileSize + cloudinaryChunkUploadSize - 1) / cloudinaryChunkUploadSize)
	if totalChunks == 0 {
		totalChunks = 1
	}

	endpoint := fmt.Sprintf("%s/%s/auto/upload", c.UploadPrefix, url.PathEscape(c.CloudName))
	if totalChunks > 1 {
		endpoint = fmt.Sprintf("%s/%s/auto/upload_chunked", c.UploadPrefix, url.PathEscape(c.CloudName))
	}

	for chunkIdx := 0; chunkIdx < totalChunks; chunkIdx++ {
		offset := int64(chunkIdx) * cloudinaryChunkUploadSize
		chunkLen := fileSize - offset
		if chunkLen > cloudinaryChunkUploadSize {
			chunkLen = cloudinaryChunkUploadSize
		}

		chunkBytes := make([]byte, chunkLen)
		if chunkLen > 0 {
			if _, err := io.ReadFull(f, chunkBytes); err != nil && err != io.EOF && err != io.ErrUnexpectedEOF {
				logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: io.ReadFull failed: %v", err)
				return nil, fmt.Errorf("failed reading file chunk: %w", err)
			}
		}

		ts := strconv.FormatInt(time.Now().Unix(), 10)
		signParams := map[string]string{
			"timestamp":       ts,
			"use_filename":    "true",
			"unique_filename": "false",
		}
		if targetFolder != "" {
			signParams["folder"] = targetFolder
		}
		if c.UploadPreset != "" {
			signParams["upload_preset"] = c.UploadPreset
		}
		sig := computeCloudinarySignature(signParams, c.APISecret)

		var bodyBuf bytes.Buffer
		mw := multipart.NewWriter(&bodyBuf)
		for k, v := range signParams {
			_ = mw.WriteField(k, v)
		}
		_ = mw.WriteField("api_key", c.APIKey)
		_ = mw.WriteField("signature", sig)

		fw, err := mw.CreateFormFile("file", fileName)
		if err != nil {
			logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: mw.CreateFormFile failed: %v", err)
			return nil, err
		}
		if _, err := fw.Write(chunkBytes); err != nil {
			logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: fw.Write failed: %v", err)
			return nil, err
		}
		_ = mw.Close()

		progressTracker.Reader = bytes.NewReader(bodyBuf.Bytes())
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, progressTracker)
		if err != nil {
			logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
			return nil, err
		}
		req.ContentLength = int64(bodyBuf.Len())
		req.Header.Set("Content-Type", mw.FormDataContentType())
		if totalChunks > 1 {
			req.Header.Set("X-Unique-Upload-Id", uniqueUploadID)
			req.Header.Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", offset, offset+chunkLen-1, fileSize))
		}

		resp, err := c.Client.Do(req)
		if err != nil {
			logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: c.Client.Do failed: %v", err)
			return nil, fmt.Errorf("cloudinary upload request failed: %w", err)
		}
		lastRespBody, _ = io.ReadAll(resp.Body)
		resp.Body.Close()

		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return nil, fmt.Errorf("cloudinary upload HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(lastRespBody)))
		}
	}

	var upRes struct {
		PublicID     string `json:"public_id"`
		ResourceType string `json:"resource_type"`
		SecureURL    string `json:"secure_url"`
		URL          string `json:"url"`
	}
	_ = json.Unmarshal(lastRespBody, &upRes)
	shareURL := upRes.SecureURL
	if shareURL == "" {
		shareURL = upRes.URL
	}
	resType := upRes.ResourceType
	if resType == "" {
		resType = "video"
	}
	fileCode := fmt.Sprintf("%s:%s", resType, upRes.PublicID)

	if progressFn != nil {
		elapsed := time.Since(startTime).Seconds()
		var speed float64
		if elapsed > 0 {
			speed = float64(fileSize) / elapsed
		}
		progressFn(fileSize, fileSize, speed, 100.0)
	}

	logger.Infof("[Cloudinary] Upload completed: %s (ID=%s, URL=%s)", fileName, fileCode, shareURL)
	return map[string]any{
		"status":   200,
		"filecode": fileCode,
		"filename": fileName,
		"url":      shareURL,
	}, nil
}

func revealRcloneSecret(obscured string) string { return obscure.Reveal(obscured) }

func (m *CloudinaryManager) ValidateConfig() error         { return m.validateConfig() }
func SplitCloudinaryResourceID(id string) (string, string) { return splitCloudinaryResourceID(id) }
