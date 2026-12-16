package cloudinary

import (
	"bytes"
	"context"
	"crypto/rand"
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
	"strconv"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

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

type cloudinaryUploadMeta struct {
	fileName       string
	targetFolder   string
	endpoint       string
	uniqueUploadID string
	fileSize       int64
	totalChunks    int
	tracker        *progress.HostProgressReader
}

func (a cldAsset) toCloudinaryFile(targetFolder string) CloudinaryFile {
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
	return CloudinaryFile{
		ID: idToken, FileCode: idToken, Name: name, Title: name,
		Size: a.Bytes, Uploaded: a.CreatedAt, DownloadURL: dlURL,
		SingleImg: dlURL, MimeType: resType, FldID: targetFolder,
	}
}

func parseCloudinaryFolders(body []byte) []CloudinaryFolder {
	var fRes struct {
		Folders []struct {
			Name string `json:"name"`
			Path string `json:"path"`
		} `json:"folders"`
	}
	if json.Unmarshal(body, &fRes) != nil {
		return nil
	}
	folders := make([]CloudinaryFolder, 0, len(fRes.Folders))
	for _, fld := range fRes.Folders {
		p := strings.Trim(fld.Path, "/")
		if p == "" {
			p = fld.Name
		}
		folders = append(folders, CloudinaryFolder{ID: p, FldID: p, Name: fld.Name, Code: p})
	}
	return folders
}

func (c *CloudinaryManager) fetchCloudinarySubfolders(ctx context.Context, targetFolder string) []CloudinaryFolder {
	folders := make([]CloudinaryFolder, 0)
	endpoint := fmt.Sprintf("%s/%s/folders", c.UploadPrefix, url.PathEscape(c.CloudName))
	if targetFolder != "" {
		endpoint += "/" + targetFolder
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return folders
	}
	req.SetBasicAuth(c.APIKey, c.APISecret)
	resp, err := c.Client.Do(req)
	if err != nil {
		return folders
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		folders = append(folders, parseCloudinaryFolders(body)...)
	}
	return folders
}

func (c *CloudinaryManager) buildCloudinarySearchReq(ctx context.Context, targetFolder string) (*http.Request, error) {
	endpoint := fmt.Sprintf("%s/%s/resources/search", c.UploadPrefix, url.PathEscape(c.CloudName))
	expr := `folder=""`
	if targetFolder != "" {
		expr = fmt.Sprintf(`folder=%q OR asset_folder=%q`, targetFolder, targetFolder)
	}
	payload, _ := json.Marshal(map[string]any{"expression": expr, "max_results": 200})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.SetBasicAuth(c.APIKey, c.APISecret)
	req.Header.Set("Content-Type", "application/json")
	return req, nil
}

func (c *CloudinaryManager) searchCloudinaryAssets(ctx context.Context, targetFolder string) ([]CloudinaryFile, bool) {
	req, err := c.buildCloudinarySearchReq(ctx, targetFolder)
	if err != nil {
		return nil, false
	}
	resp, err := c.Client.Do(req)
	if err != nil {
		return nil, false
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, false
	}
	var sRes struct {
		Resources []cldAsset `json:"resources"`
	}
	if json.Unmarshal(body, &sRes) != nil {
		return nil, false
	}
	files := make([]CloudinaryFile, 0, len(sRes.Resources))
	for _, a := range sRes.Resources {
		files = append(files, a.toCloudinaryFile(targetFolder))
	}
	return files, true
}

func (c *CloudinaryManager) listCloudinaryResourcesByType(ctx context.Context, targetFolder, rType string) []CloudinaryFile {
	q := url.Values{"type": {"upload"}, "max_results": {"100"}}
	if targetFolder != "" {
		q.Set("prefix", targetFolder+"/")
	}
	resURL := fmt.Sprintf("%s/%s/resources/%s?%s", c.UploadPrefix, url.PathEscape(c.CloudName), rType, q.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, resURL, nil)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.ListFolder: http.NewRequestWithContext failed: %v", err)
		return nil
	}
	req.SetBasicAuth(c.APIKey, c.APISecret)
	resp, err := c.Client.Do(req)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.ListFolder: c.Client.Do failed: %v", err)
		return nil
	}
	b, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil
	}
	return decodeCloudinaryResourceFiles(b, targetFolder)
}

func decodeCloudinaryResourceFiles(b []byte, targetFolder string) []CloudinaryFile {
	var rRes struct {
		Resources []cldAsset `json:"resources"`
	}
	if json.Unmarshal(b, &rRes) != nil {
		return nil
	}
	files := make([]CloudinaryFile, 0, len(rRes.Resources))
	for _, a := range rRes.Resources {
		files = append(files, a.toCloudinaryFile(targetFolder))
	}
	return files
}

func (c *CloudinaryManager) listCloudinaryFallbackAssets(ctx context.Context, targetFolder string) []CloudinaryFile {
	files := make([]CloudinaryFile, 0)
	for _, rType := range []string{"video", "image", "raw"} {
		files = append(files, c.listCloudinaryResourcesByType(ctx, targetFolder, rType)...)
	}
	return files
}

func openCloudinaryUploadFile(filePath string) (*os.File, int64, string, error) {
	f, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, 0, "", fmt.Errorf("failed to open local file: %w", err)
	}
	stat, err := f.Stat()
	if err != nil {
		f.Close()
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: f.Stat failed: %v", err)
		return nil, 0, "", fmt.Errorf("failed to stat local file: %w", err)
	}
	return f, stat.Size(), filepath.Base(filePath), nil
}

func (c *CloudinaryManager) newCloudinaryUploadMeta(fileName, targetFolder string, fileSize int64, startTime time.Time, progressFn config.HostUploadProgressFunc) *cloudinaryUploadMeta {
	var rnd [8]byte
	_, _ = rand.Read(rnd[:])
	totalChunks := int((fileSize + cloudinaryChunkUploadSize - 1) / cloudinaryChunkUploadSize)
	if totalChunks == 0 {
		totalChunks = 1
	}
	endpoint := fmt.Sprintf("%s/%s/auto/upload", c.UploadPrefix, url.PathEscape(c.CloudName))
	if totalChunks > 1 {
		endpoint = fmt.Sprintf("%s/%s/auto/upload_chunked", c.UploadPrefix, url.PathEscape(c.CloudName))
	}
	return &cloudinaryUploadMeta{
		fileName: fileName, targetFolder: targetFolder, endpoint: endpoint,
		uniqueUploadID: hex.EncodeToString(rnd[:]), fileSize: fileSize, totalChunks: totalChunks,
		tracker: &progress.HostProgressReader{
			HostName: "Cloudinary", Total: fileSize, StartTime: startTime, LastReport: startTime, ProgressFn: progressFn,
		},
	}
}

func (c *CloudinaryManager) buildCloudinarySignParams(targetFolder string) map[string]string {
	signParams := map[string]string{
		"timestamp":       strconv.FormatInt(time.Now().Unix(), 10),
		"use_filename":    "true",
		"unique_filename": "false",
	}
	if targetFolder != "" {
		signParams["folder"] = targetFolder
	}
	if c.UploadPreset != "" {
		signParams["upload_preset"] = c.UploadPreset
	}
	return signParams
}

func (c *CloudinaryManager) buildCloudinaryChunkMultipart(fileName, targetFolder string) ([]byte, []byte, string, error) {
	signParams := c.buildCloudinarySignParams(targetFolder)
	sig := computeCloudinarySignature(signParams, c.APISecret)
	var headerBuf bytes.Buffer
	mw := multipart.NewWriter(&headerBuf)
	for k, v := range signParams {
		_ = mw.WriteField(k, v)
	}
	_ = mw.WriteField("api_key", c.APIKey)
	_ = mw.WriteField("signature", sig)
	if _, err := mw.CreateFormFile("file", fileName); err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: mw.CreateFormFile failed: %v", err)
		return nil, nil, "", err
	}
	return headerBuf.Bytes(), []byte("\r\n--" + mw.Boundary() + "--\r\n"), mw.FormDataContentType(), nil
}

func (c *CloudinaryManager) buildCloudinaryChunkRequest(ctx context.Context, f *os.File, offset, chunkLen int64, meta *cloudinaryUploadMeta) (*http.Request, error) {
	headerBytes, footerBytes, contentType, err := c.buildCloudinaryChunkMultipart(meta.fileName, meta.targetFolder)
	if err != nil {
		return nil, err
	}
	meta.tracker.Reader = io.MultiReader(bytes.NewReader(headerBytes), io.NewSectionReader(f, offset, chunkLen), bytes.NewReader(footerBytes))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, meta.endpoint, meta.tracker)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	req.ContentLength = int64(len(headerBytes)) + chunkLen + int64(len(footerBytes))
	req.Header.Set("Content-Type", contentType)
	if meta.totalChunks > 1 {
		req.Header.Set("X-Unique-Upload-Id", meta.uniqueUploadID)
		req.Header.Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", offset, offset+chunkLen-1, meta.fileSize))
	}
	return req, nil
}

func (c *CloudinaryManager) sendCloudinaryChunkReq(req *http.Request) ([]byte, error) {
	resp, err := c.Client.Do(req)
	if err != nil {
		logger.Errorf("[Cloudinary] CloudinaryManager.UploadFileFromFileWithContext: c.Client.Do failed: %v", err)
		return nil, fmt.Errorf("cloudinary upload request failed: %w", err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("cloudinary upload HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	return body, nil
}

func (c *CloudinaryManager) uploadCloudinaryChunks(ctx context.Context, f *os.File, meta *cloudinaryUploadMeta) ([]byte, error) {
	var lastRespBody []byte
	for chunkIdx := 0; chunkIdx < meta.totalChunks; chunkIdx++ {
		offset := int64(chunkIdx) * cloudinaryChunkUploadSize
		chunkLen := meta.fileSize - offset
		if chunkLen > cloudinaryChunkUploadSize {
			chunkLen = cloudinaryChunkUploadSize
		}
		if chunkLen < 0 {
			chunkLen = 0
		}
		req, err := c.buildCloudinaryChunkRequest(ctx, f, offset, chunkLen, meta)
		if err != nil {
			return nil, err
		}
		lastRespBody, err = c.sendCloudinaryChunkReq(req)
		if err != nil {
			return nil, err
		}
	}
	return lastRespBody, nil
}

func buildCloudinaryUploadResult(lastRespBody []byte, fileName string, fileSize int64, startTime time.Time, progressFn config.HostUploadProgressFunc) map[string]any {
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
	return map[string]any{"status": 200, "filecode": fileCode, "filename": fileName, "url": shareURL}
}
