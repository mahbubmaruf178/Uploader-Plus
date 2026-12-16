package cloudinary

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"fmt"
	"io"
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
			Folders: c.fetchCloudinarySubfolders(ctx, targetFolder),
			Files:   make([]CloudinaryFile, 0),
		},
	}
	if files, ok := c.searchCloudinaryAssets(ctx, targetFolder); ok {
		out.Result.Files = files
	} else {
		out.Result.Files = c.listCloudinaryFallbackAssets(ctx, targetFolder)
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
	f, fileSize, fileName, err := openCloudinaryUploadFile(filePath)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	startTime := time.Now()
	meta := c.newCloudinaryUploadMeta(fileName, c.resolveFolder(folderID), fileSize, startTime, progressFn)
	lastRespBody, err := c.uploadCloudinaryChunks(ctx, f, meta)
	if err != nil {
		return nil, err
	}
	return buildCloudinaryUploadResult(lastRespBody, fileName, fileSize, startTime, progressFn), nil
}

func revealRcloneSecret(obscured string) string { return obscure.Reveal(obscured) }

func (m *CloudinaryManager) ValidateConfig() error         { return m.validateConfig() }
func SplitCloudinaryResourceID(id string) (string, string) { return splitCloudinaryResourceID(id) }
