package copy

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/progress"
	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
	"uploaderplus/pkg/driver/cloudinary"
	"uploaderplus/pkg/driver/dropbox"
	"uploaderplus/pkg/driver/pcloud"
	"uploaderplus/pkg/logger"
)

// OpenHostDownloadStream opens a direct HTTP download stream to the source cloud host without writing to disk.
// Returns an io.ReadCloser, ContentLength (-1 if unknown), and error.
func OpenHostDownloadStream(ctx context.Context, req CopyFileRequest) (io.ReadCloser, int64, error) {
	normHost := strings.ToLower(strings.TrimSpace(req.SrcHostname))
	if err := checkSourceDownloadSupported(normHost); err != nil {
		return nil, -1, err
	}
	if _, isRegistered := host_regiester.GetDriverInfo(normHost); !isRegistered {
		return openUnregisteredDownloadStream(ctx, req)
	}
	cfg, err := host_regiester.GetAccountConfig(normHost, req.SrcTitle)
	if err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: host_regiester.GetAccountConfig failed: %v", err)
		return nil, -1, err
	}
	return openRegisteredDownloadStream(ctx, normHost, cfg, req)
}

func openUnregisteredDownloadStream(ctx context.Context, req CopyFileRequest) (io.ReadCloser, int64, error) {
	if strings.HasPrefix(req.DownloadURL, "http://") || strings.HasPrefix(req.DownloadURL, "https://") {
		if isWebViewerURL(req.DownloadURL) {
			return nil, -1, fmt.Errorf("%w: %s URL is a web viewer page, not a direct file", ErrHostDownloadNotSupported, req.SrcHostname)
		}
		return openHTTPStream(ctx, http.MethodGet, req.DownloadURL, nil, req.FileName, req.SrcHostname)
	}
	return nil, -1, fmt.Errorf("%w: %s", ErrHostDownloadNotSupported, req.SrcHostname)
}

func openRegisteredDownloadStream(ctx context.Context, normHost string, cfg *host_regiester.UploadConfig, req CopyFileRequest) (io.ReadCloser, int64, error) {
	switch normHost {
	case "google_drive":
		return openGoogleDriveDownloadStream(ctx, cfg, req, normHost)
	case "onedrive":
		return openOneDriveDownloadStream(ctx, cfg, req, normHost)
	case "dropbox":
		return openDropboxDownloadStream(ctx, cfg, req, normHost)
	case "cloudflare_r2", "s3", "storj":
		return openS3FamilyDownloadStream(ctx, cfg, req, normHost)
	case "streamtape":
		return openStreamtapeDownloadStream(ctx, cfg, req, normHost)
	case "pikpak", "pikpak_share":
		return openPikPakDownloadStream(ctx, cfg, req, normHost)
	case "pcloud":
		return openPCloudDownloadStream(ctx, cfg, req, normHost)
	case "cloudinary":
		return openCloudinaryDownloadStream(ctx, cfg, req, normHost)
	case "telegram":
		return host_regiester.NewTelegramManager(*cfg).OpenDownloadStream(ctx, req.FileID)
	case "protondrive":
		return host_regiester.NewProtonDriveManager(cfg).OpenDownloadStream(ctx, req.FileID)
	default:
		return nil, -1, fmt.Errorf("streaming download not supported directly for source host %q", req.SrcHostname)
	}
}

func openGoogleDriveDownloadStream(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, normHost string) (io.ReadCloser, int64, error) {
	tok, err := host_regiester.NewGoogleDriveManager(*cfg).GetAccessToken(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: mgr.GetAccessToken failed: %v", err)
		return nil, -1, err
	}
	dlURL := fmt.Sprintf("https://www.googleapis.com/drive/v3/files/%s?alt=media&supportsAllDrives=true", url.PathEscape(req.FileID))
	return openHTTPStream(ctx, http.MethodGet, dlURL, map[string]string{"Authorization": "Bearer " + tok}, req.FileName, normHost)
}

func openOneDriveDownloadStream(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, normHost string) (io.ReadCloser, int64, error) {
	mgr := host_regiester.NewOneDriveManager(*cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: mgr.GetAccessToken failed: %v", err)
		return nil, -1, err
	}
	dlURL := fmt.Sprintf("%s/items/%s/content", mgr.DriveBaseURL(), url.PathEscape(req.FileID))
	return openHTTPStream(ctx, http.MethodGet, dlURL, map[string]string{"Authorization": "Bearer " + tok}, req.FileName, normHost)
}

func openDropboxDownloadStream(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, normHost string) (io.ReadCloser, int64, error) {
	mgr := host_regiester.NewDropboxManager(cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: mgr.GetAccessToken failed: %v", err)
		return nil, -1, err
	}
	argBytes, _ := json.Marshal(map[string]string{"path": mgr.NormalizeDropboxPath(req.FileID)})
	return openHTTPStream(ctx, http.MethodPost, dropbox.DropboxContentBaseURL+"/files/download", map[string]string{
		"Authorization":   "Bearer " + tok,
		"Dropbox-API-Arg": string(argBytes),
	}, req.FileName, normHost)
}

func openS3FamilyDownloadStream(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, normHost string) (io.ReadCloser, int64, error) {
	r2 := newS3FamilyManager(req.SrcHostname, cfg)
	if err := r2.ValidateConfig(); err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: r2.ValidateConfig failed: %v", err)
		return nil, -1, err
	}
	bucket, key := r2.ResolveLocation(req.FileID)
	if bucket == "" || key == "" {
		if isDirectHTTPURL(req.DownloadURL) {
			return openHTTPStream(ctx, http.MethodGet, req.DownloadURL, nil, req.FileName, normHost)
		}
		return nil, -1, fmt.Errorf("%s file path %q must include bucket and object key", req.SrcHostname, req.FileID)
	}
	return executeS3GetStream(ctx, r2, bucket, key, req.FileName, normHost)
}

func executeS3GetStream(ctx context.Context, r2 *cloudflarer2.CloudflareR2Manager, bucket, key, fileName, normHost string) (io.ReadCloser, int64, error) {
	objURL := fmt.Sprintf("%s/%s/%s", r2.Endpoint, url.PathEscape(bucket), r2.EscapeS3KeyPath(key))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, objURL, nil)
	if err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: http.NewRequestWithContext failed: %v", err)
		return nil, -1, err
	}
	r2.SignR2Request(httpReq, cloudflarer2.R2UnsignedPayloadHash)
	resp, err := r2.Client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: r2.Client.Do failed: %v", err)
		return nil, -1, err
	}
	validatedBody, vErr := validateDownloadResponse(resp, fileName, normHost)
	if vErr != nil {
		return nil, -1, vErr
	}
	return validatedBody, resp.ContentLength, nil
}

func openStreamtapeDownloadStream(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, normHost string) (io.ReadCloser, int64, error) {
	directURL, err := resolveStreamtapeDirectDownloadURL(ctx, cfg, req)
	if err != nil {
		return nil, -1, err
	}
	return openHTTPStream(ctx, http.MethodGet, directURL, nil, req.FileName, normHost)
}

func openPikPakDownloadStream(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, normHost string) (io.ReadCloser, int64, error) {
	dlLink, ua, err := resolvePikPakDirectDownloadURL(ctx, cfg, req)
	if err != nil {
		return nil, -1, err
	}
	return openHTTPStream(ctx, http.MethodGet, dlLink, map[string]string{"User-Agent": ua}, req.FileName, normHost)
}

func openPCloudDownloadStream(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, normHost string) (io.ReadCloser, int64, error) {
	mgr := host_regiester.NewPCloudManager(cfg)
	authQ, err := mgr.ResolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: mgr.ResolveAuthQuery failed: %v", err)
		return nil, -1, err
	}
	numFileID, err := pcloud.ParsePCloudNumericFileID(req.FileID)
	if err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: pcloud.ParsePCloudNumericFileID failed: %v", err)
		return nil, -1, err
	}
	authQ.Set("fileid", strconv.FormatInt(numFileID, 10))
	linkAPI := fmt.Sprintf("https://%s/getfilelink?%s", mgr.Hostname, authQ.Encode())
	body, err := httpGetMetadataWithLimit(ctx, linkAPI, "OpenHostDownloadStream")
	if err != nil {
		return nil, -1, err
	}
	var flRes struct {
		Result int      `json:"result"`
		Hosts  []string `json:"hosts"`
		Path   string   `json:"path"`
	}
	if err := json.Unmarshal(body, &flRes); err != nil || flRes.Result != 0 || len(flRes.Hosts) == 0 {
		return nil, -1, fmt.Errorf("pcloud link failed")
	}
	return openHTTPStream(ctx, http.MethodGet, fmt.Sprintf("https://%s%s", flRes.Hosts[0], flRes.Path), nil, req.FileName, normHost)
}

func openCloudinaryDownloadStream(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, normHost string) (io.ReadCloser, int64, error) {
	if isDirectHTTPURL(req.DownloadURL) {
		return openHTTPStream(ctx, http.MethodGet, req.DownloadURL, nil, req.FileName, normHost)
	}
	mgr := host_regiester.NewCloudinaryManager(cfg)
	if err := mgr.ValidateConfig(); err != nil {
		logger.Errorf("[CrossHostCopy] OpenHostDownloadStream: mgr.ValidateConfig failed: %v", err)
		return nil, -1, err
	}
	resType, pubID := cloudinary.SplitCloudinaryResourceID(req.FileID)
	directURL := fmt.Sprintf("https://res.cloudinary.com/%s/%s/upload/%s", url.PathEscape(mgr.CloudName), resType, pubID)
	return openHTTPStream(ctx, http.MethodGet, directURL, nil, req.FileName, normHost)
}

func isDirectHTTPURL(raw string) bool {
	return (strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "https://")) && !isWebViewerURL(raw)
}

func openHTTPStream(ctx context.Context, method, targetURL string, headers map[string]string, fileName, hostLabel string) (io.ReadCloser, int64, error) {
	httpReq, err := http.NewRequestWithContext(ctx, method, targetURL, nil)
	if err != nil {
		logger.Errorf("[CrossHostCopy] openHTTPStream: http.NewRequestWithContext failed: %v", err)
		return nil, -1, err
	}
	httpReq.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) UploaderPlus/StreamingBridge")
	for k, v := range headers {
		httpReq.Header.Set(k, v)
	}

	client := &http.Client{Timeout: 0}
	resp, err := client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] openHTTPStream: client.Do failed: %v", err)
		return nil, -1, err
	}
	validatedBody, vErr := validateDownloadResponse(resp, fileName, hostLabel)
	if vErr != nil {
		return nil, -1, vErr
	}
	return validatedBody, resp.ContentLength, nil
}

// UploadStreamToDestination uploads a live byte stream directly to the destination cloud host without local disk storage.
func UploadStreamToDestination(ctx context.Context, dstHostname, dstTitle string, stream io.Reader, fileName string, fileSize int64, dstFolderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	cfg, err := host_regiester.GetAccountConfig(dstHostname, dstTitle)
	if err != nil {
		logger.Errorf("[CrossHostCopy] UploadStreamToDestination: host_regiester.GetAccountConfig failed: %v", err)
		return nil, err
	}

	normHost := strings.ToLower(strings.TrimSpace(dstHostname))
	switch normHost {
	case "streamtape":
		return uploadMultipartStreamtape(ctx, cfg, stream, fileName, fileSize, dstFolderID, progressCb)
	case "voe":
		return uploadMultipartVOE(ctx, cfg, stream, fileName, fileSize, dstFolderID, progressCb)
	case "cloudflare_r2", "s3", "storj":
		return uploadStreamS3Family(ctx, normHost, cfg, stream, fileName, fileSize, dstFolderID, progressCb)
	case "google_drive":
		return uploadStreamGoogleDrive(ctx, cfg, stream, fileName, fileSize, dstFolderID, progressCb)
	case "dropbox":
		return uploadStreamDropbox(ctx, cfg, stream, fileName, fileSize, dstFolderID, progressCb)
	case "onedrive":
		return uploadStreamOneDrive(ctx, cfg, stream, fileName, fileSize, dstFolderID, progressCb)
	case "telegram":
		mgr := host_regiester.NewTelegramManager(*cfg)
		return mgr.UploadStreamWithContext(ctx, stream, fileName, fileSize, dstFolderID, progressCb)
	case "protondrive":
		mgr := host_regiester.NewProtonDriveManager(cfg)
		return mgr.UploadStreamWithContext(ctx, stream, fileName, fileSize, dstFolderID, progressCb)
	default:
		return nil, fmt.Errorf("streaming direct upload not implemented for destination host %q", dstHostname)
	}
}

func httpGetMetadataWithLimit(ctx context.Context, targetURL, caller string) ([]byte, error) {
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
	if err != nil {
		logger.Errorf("[CrossHostCopy] %s: http.NewRequestWithContext failed: %v", caller, err)
		return nil, err
	}
	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] %s: client.Do failed: %v", caller, err)
		return nil, err
	}
	defer resp.Body.Close()
	return io.ReadAll(io.LimitReader(resp.Body, 16*1024*1024))
}

func uploadMultipartStreamtape(ctx context.Context, cfg *host_regiester.UploadConfig, stream io.Reader, fileName string, fileSize int64, folderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	apiURL := fmt.Sprintf("https://api.streamtape.com/file/ul?login=%s&key=%s", cfg.Username, cfg.APIKey)
	if folderID != "" {
		apiURL += "&folder=" + folderID
	}
	body, err := httpGetMetadataWithLimit(ctx, apiURL, "uploadMultipartStreamtape")
	if err != nil {
		return nil, err
	}

	var data struct {
		Status int `json:"status"`
		Result struct {
			URL string `json:"url"`
		} `json:"result"`
	}
	if err := json.Unmarshal(body, &data); err != nil || data.Status != 200 || data.Result.URL == "" {
		return nil, fmt.Errorf("failed to get streamtape upload URL")
	}

	return uploadHTTPMultipartStream(ctx, data.Result.URL, "file1", fileName, fileSize, stream, progressCb)
}

func uploadMultipartVOE(ctx context.Context, cfg *host_regiester.UploadConfig, stream io.Reader, fileName string, fileSize int64, folderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	apiURL := fmt.Sprintf("https://voe.sx/api/upload/server?key=%s", cfg.APIKey)
	if folderID != "" {
		apiURL += "&folder_id=" + folderID
	}
	body, err := httpGetMetadataWithLimit(ctx, apiURL, "uploadMultipartVOE")
	if err != nil {
		return nil, err
	}

	var data struct {
		Success bool `json:"success"`
		Result  struct {
			URL string `json:"url"`
		} `json:"result"`
	}
	if err := json.Unmarshal(body, &data); err != nil || !data.Success || data.Result.URL == "" {
		return nil, fmt.Errorf("failed to get VOE upload URL")
	}

	return uploadHTTPMultipartStream(ctx, data.Result.URL, "file", fileName, fileSize, stream, progressCb)
}

func uploadHTTPMultipartStream(ctx context.Context, uploadURL, fieldName, fileName string, fileSize int64, stream io.Reader, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	pr, pw := io.Pipe()
	defer pr.Close()
	mpWriter := multipart.NewWriter(pw)

	go func() {
		defer pw.Close()
		defer mpWriter.Close()

		part, err := mpWriter.CreateFormFile(fieldName, fileName)
		if err != nil {
			logger.Errorf("[CrossHostCopy] uploadHTTPMultipartStream: mpWriter.CreateFormFile failed: %v", err)
			pw.CloseWithError(err)
			return
		}
		buf := make([]byte, 128*1024)
		_, err = io.CopyBuffer(part, stream, buf)
		if err != nil {
			logger.Errorf("[CrossHostCopy] uploadHTTPMultipartStream: io.CopyBuffer failed: %v", err)
			pw.CloseWithError(err)
		}
	}()

	progReader := &progress.HostProgressReader{
		HostName:   "StreamingUpload",
		Reader:     pr,
		Total:      fileSize,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressCb,
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, uploadURL, progReader)
	if err != nil {
		_ = pr.CloseWithError(err)
		logger.Errorf("[CrossHostCopy] uploadHTTPMultipartStream: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	httpReq.Header.Set("Content-Type", mpWriter.FormDataContentType())

	client := &http.Client{Timeout: 0}
	res, err := client.Do(httpReq)
	if err != nil {
		_ = pr.CloseWithError(err)
		logger.Errorf("[CrossHostCopy] uploadHTTPMultipartStream: client.Do failed: %v", err)
		return nil, err
	}
	defer res.Body.Close()

	resBody, _ := io.ReadAll(io.LimitReader(res.Body, 16*1024*1024))
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("upload HTTP %d: %s", res.StatusCode, string(resBody))
	}
	return string(resBody), nil
}

func uploadStreamS3Family(ctx context.Context, hostname string, cfg *host_regiester.UploadConfig, stream io.Reader, fileName string, fileSize int64, folderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	r2 := newS3FamilyManager(hostname, cfg)
	if err := r2.ValidateConfig(); err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamS3Family: r2.ValidateConfig failed: %v", err)
		return nil, err
	}
	bucket, prefix := r2.ResolveLocation(folderID)
	if bucket == "" {
		return nil, fmt.Errorf("S3 destination requires a bucket in folder or root configuration")
	}
	objectKey := r2.EscapeS3KeyPath(filepath.Join(prefix, fileName))
	targetURL := fmt.Sprintf("%s/%s/%s", r2.Endpoint, url.PathEscape(bucket), objectKey)

	progReader := &progress.HostProgressReader{
		HostName:   hostname + "-Streaming",
		Reader:     stream,
		Total:      fileSize,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressCb,
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPut, targetURL, progReader)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamS3Family: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	if fileSize > 0 {
		httpReq.ContentLength = fileSize
	}
	r2.SignR2Request(httpReq, cloudflarer2.R2UnsignedPayloadHash)

	res, err := r2.Client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamS3Family: r2.Client.Do failed: %v", err)
		return nil, err
	}
	defer res.Body.Close()

	if res.StatusCode < 200 || res.StatusCode >= 300 {
		b, _ := io.ReadAll(io.LimitReader(res.Body, 1024))
		return nil, fmt.Errorf("%s upload HTTP %d: %s", hostname, res.StatusCode, string(b))
	}
	return fmt.Sprintf("https://%s/%s/%s", r2.Endpoint, bucket, objectKey), nil
}

func uploadStreamGoogleDrive(ctx context.Context, cfg *host_regiester.UploadConfig, stream io.Reader, fileName string, fileSize int64, folderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	mgr := host_regiester.NewGoogleDriveManager(*cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamGoogleDrive: mgr.GetAccessToken failed: %v", err)
		return nil, err
	}

	targetFolder := mgr.ResolveRootFolder(folderID)
	boundary := fmt.Sprintf("up_stream_mp_%d", time.Now().UnixNano())
	var meta struct {
		Name    string   `json:"name"`
		Parents []string `json:"parents,omitempty"`
	}
	meta.Name = fileName
	if targetFolder != "" && !strings.EqualFold(targetFolder, "root") {
		meta.Parents = []string{targetFolder}
	}
	metaBytes, _ := json.Marshal(meta)

	var prefixBuf bytes.Buffer
	_, _ = fmt.Fprintf(&prefixBuf, "--%s\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n", boundary)
	_, _ = prefixBuf.Write(metaBytes)
	_, _ = fmt.Fprintf(&prefixBuf, "\r\n--%s\r\nContent-Type: application/octet-stream\r\n\r\n", boundary)
	prefixBytes := prefixBuf.Bytes()
	suffixBytes := fmt.Appendf(nil, "\r\n--%s--\r\n", boundary)

	var totalLength int64 = -1
	if fileSize > 0 {
		totalLength = int64(len(prefixBytes)) + fileSize + int64(len(suffixBytes))
	}

	multiReader := io.MultiReader(
		bytes.NewReader(prefixBytes),
		stream,
		bytes.NewReader(suffixBytes),
	)

	progReader := &progress.HostProgressReader{
		HostName:   "GoogleDrive-Streaming",
		Reader:     multiReader,
		Total:      totalLength,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressCb,
	}

	uploadURL := "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,size,webViewLink"
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, uploadURL, progReader)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamGoogleDrive: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+tok)
	httpReq.Header.Set("Content-Type", "multipart/related; boundary="+boundary)
	if totalLength > 0 {
		httpReq.ContentLength = totalLength
	}

	client := &http.Client{Timeout: 0}
	res, err := client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamGoogleDrive: client.Do failed: %v", err)
		return nil, err
	}
	defer res.Body.Close()

	bodyBytes, _ := io.ReadAll(io.LimitReader(res.Body, 16*1024*1024))
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("Google Drive upload HTTP %d: %s", res.StatusCode, string(bodyBytes))
	}
	return string(bodyBytes), nil
}

func uploadStreamDropbox(ctx context.Context, cfg *host_regiester.UploadConfig, stream io.Reader, fileName string, fileSize int64, folderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	mgr := host_regiester.NewDropboxManager(cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamDropbox: mgr.GetAccessToken failed: %v", err)
		return nil, err
	}

	dbxPath := filepath.ToSlash(filepath.Join(mgr.NormalizeDropboxPath(folderID), fileName))
	argBytes, _ := json.Marshal(map[string]any{
		"path":            dbxPath,
		"mode":            "add",
		"autorename":      true,
		"mute":            false,
		"strict_conflict": false,
	})

	progReader := &progress.HostProgressReader{
		HostName:   "Dropbox-Streaming",
		Reader:     stream,
		Total:      fileSize,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressCb,
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, dropbox.DropboxContentBaseURL+"/files/upload", progReader)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamDropbox: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+tok)
	httpReq.Header.Set("Dropbox-API-Arg", string(argBytes))
	httpReq.Header.Set("Content-Type", "application/octet-stream")
	if fileSize > 0 {
		httpReq.ContentLength = fileSize
	}

	client := &http.Client{Timeout: 0}
	res, err := client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamDropbox: client.Do failed: %v", err)
		return nil, err
	}
	defer res.Body.Close()

	bodyBytes, _ := io.ReadAll(io.LimitReader(res.Body, 16*1024*1024))
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("Dropbox upload HTTP %d: %s", res.StatusCode, string(bodyBytes))
	}
	return string(bodyBytes), nil
}

func uploadStreamOneDrive(ctx context.Context, cfg *host_regiester.UploadConfig, stream io.Reader, fileName string, fileSize int64, folderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	mgr := host_regiester.NewOneDriveManager(*cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamOneDrive: mgr.GetAccessToken failed: %v", err)
		return nil, err
	}

	rootFolder := strings.TrimSpace(folderID)
	if rootFolder == "" || rootFolder == "/" || rootFolder == "0" {
		rootFolder = strings.TrimSpace(cfg.RootFolderID)
	}
	if rootFolder == "" || rootFolder == "/" {
		rootFolder = "root"
	}
	targetURL := fmt.Sprintf("%s/root:/%s:/content", mgr.DriveBaseURL(), url.PathEscape(filepath.Join(rootFolder, fileName)))

	progReader := &progress.HostProgressReader{
		HostName:   "OneDrive-Streaming",
		Reader:     stream,
		Total:      fileSize,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressCb,
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPut, targetURL, progReader)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamOneDrive: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+tok)
	httpReq.Header.Set("Content-Type", "application/octet-stream")
	if fileSize > 0 {
		httpReq.ContentLength = fileSize
	}

	client := &http.Client{Timeout: 0}
	res, err := client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadStreamOneDrive: client.Do failed: %v", err)
		return nil, err
	}
	defer res.Body.Close()

	bodyBytes, _ := io.ReadAll(io.LimitReader(res.Body, 16*1024*1024))
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, fmt.Errorf("OneDrive upload HTTP %d: %s", res.StatusCode, string(bodyBytes))
	}
	return string(bodyBytes), nil
}

// StreamCrossHostCopy streams bytes directly from source cloud host to destination cloud host via io.Pipe
// without writing any intermediate file to local disk.
func StreamCrossHostCopy(ctx context.Context, req CopyFileRequest, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	if !SupportsZeroDiskStreamUpload(req.DstHostname) {
		return nil, fmt.Errorf("streaming direct upload not implemented for destination host %q", req.DstHostname)
	}

	srcStream, srcSize, err := OpenHostDownloadStream(ctx, req)
	if err != nil {
		logger.Errorf("[CrossHostCopy] StreamCrossHostCopy: OpenHostDownloadStream failed: %v", err)
		return nil, fmt.Errorf("failed to open source stream (%s): %w", req.SrcHostname, err)
	}
	defer srcStream.Close()

	pr, pw := io.Pipe()
	defer pr.Close()

	// Goroutine: stream bytes from source host into pipe
	go func() {
		defer pw.Close()
		buf := make([]byte, 128*1024)
		_, copyErr := io.CopyBuffer(pw, srcStream, buf)
		if copyErr != nil && copyErr != io.EOF {
			logger.Errorf("[CrossHostCopy] StreamCrossHostCopy: io.CopyBuffer failed: %v", copyErr)
			pw.CloseWithError(copyErr)
		}
	}()

	logger.Infof("[StreamingBridge] Directly streaming %q (%d bytes) from %s -> %s without disk buffer",
		req.FileName, srcSize, req.SrcHostname, req.DstHostname)

	res, err := UploadStreamToDestination(ctx, req.DstHostname, req.DstTitle, pr, req.FileName, srcSize, req.DstFolderID, progressCb)
	if err != nil {
		_ = pr.CloseWithError(err)
		logger.Errorf("[CrossHostCopy] StreamCrossHostCopy: UploadStreamToDestination failed: %v", err)
		return nil, fmt.Errorf("failed to upload stream to destination (%s): %w", req.DstHostname, err)
	}

	// Delete source file if Mode == "cut" / "move"
	if req.Mode == "cut" || req.Mode == "move" {
		if delErr := deleteSourceFileAfterMove(req.SrcHostname, req.SrcTitle, req.FileID); delErr != nil {
			logger.Warnf("[StreamingBridge] File uploaded to %s, but deleting source file %s on %s failed: %v",
				req.DstHostname, req.FileID, req.SrcHostname, delErr)
			res = &CopyMoveWarningResult{
				Result:              res,
				SourceDeleteWarning: delErr.Error(),
			}
		}
		cache.InvalidateHostAccountCache(req.SrcHostname, req.SrcTitle)
	}
	cache.InvalidateHostAccountCache(req.DstHostname, req.DstTitle)

	return res, nil
}
