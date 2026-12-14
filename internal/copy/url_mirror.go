package copy

import (
	"context"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/logger"
)

// URLMirrorRequest describes a Direct URL -> Cloud streaming upload job.
type URLMirrorRequest struct {
	SourceURL   string            `json:"source_url"`
	FileName    string            `json:"file_name,omitempty"`
	DstHostname string            `json:"dst_hostname"`
	DstTitle    string            `json:"dst_title,omitempty"`
	DstFolderID string            `json:"dst_folder_id,omitempty"`
	Headers     map[string]string `json:"headers,omitempty"`
}

// SupportsZeroDiskStreamUpload reports whether the destination host supports direct io.Pipe
// streaming without any temporary disk buffer.
func SupportsZeroDiskStreamUpload(hostname string) bool {
	switch strings.ToLower(strings.TrimSpace(hostname)) {
	case "streamtape", "voe", "cloudflare_r2", "s3", "storj", "google_drive", "dropbox", "onedrive":
		return true
	default:
		return false
	}
}

// InferFileNameFromURL derives a clean filename from Content-Disposition or the URL path.
func InferFileNameFromURL(rawURL, contentDisposition string) string {
	if cd := strings.TrimSpace(contentDisposition); cd != "" {
		if _, params, err := mime.ParseMediaType(cd); err == nil {
			if fn := strings.TrimSpace(params["filename"]); fn != "" {
				return sanitizeMirrorFileName(fn)
			}
		}
	}

	if parsed, err := url.Parse(strings.TrimSpace(rawURL)); err == nil {
		base := path.Base(parsed.Path)
		if decoded, uErr := url.PathUnescape(base); uErr == nil && decoded != "" {
			base = decoded
		}
		if base != "" && base != "/" && base != "." {
			return sanitizeMirrorFileName(base)
		}
	}

	return fmt.Sprintf("stream_%d.bin", time.Now().Unix())
}

func sanitizeMirrorFileName(name string) string {
	base := filepath.Base(strings.TrimSpace(strings.ReplaceAll(name, "\\", "/")))
	replacer := strings.NewReplacer(
		"<", "_", ">", "_", ":", "_", "\"", "_",
		"/", "_", "\\", "_", "|", "_", "?", "_", "*", "_",
	)
	cleaned := strings.TrimSpace(replacer.Replace(base))
	cleaned = strings.TrimRight(cleaned, ". ")
	if cleaned == "" || cleaned == "." || cleaned == ".." {
		return fmt.Sprintf("stream_%d.bin", time.Now().Unix())
	}
	return cleaned
}

// StreamURLToCloud fetches an HTTP/HTTPS URL and streams it directly to a cloud host via io.Pipe
// (zero local disk writes for supported hosts, with automatic temp-file fallback for others).
func StreamURLToCloud(ctx context.Context, req URLMirrorRequest, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	rawURL := strings.TrimSpace(req.SourceURL)
	if !strings.HasPrefix(rawURL, "http://") && !strings.HasPrefix(rawURL, "https://") {
		return nil, fmt.Errorf("source_url must start with http:// or https://")
	}

	dstHost := strings.ToLower(strings.TrimSpace(req.DstHostname))
	if dstHost == "" {
		return nil, fmt.Errorf("dst_hostname is required")
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, fmt.Errorf("invalid source URL: %w", err)
	}
	for k, v := range req.Headers {
		if strings.TrimSpace(k) != "" && strings.TrimSpace(v) != "" {
			httpReq.Header.Set(k, v)
		}
	}
	if httpReq.Header.Get("User-Agent") == "" {
		httpReq.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) UploaderPlus/2.0")
	}

	client := &http.Client{Timeout: 0}
	resp, err := client.Do(httpReq)
	if err != nil {
		logger.Errorf("[URLMirror] HTTP GET %s failed: %v", rawURL, err)
		return nil, fmt.Errorf("failed to fetch source URL: %w", err)
	}

	fileName := strings.TrimSpace(req.FileName)
	if fileName == "" {
		fileName = InferFileNameFromURL(rawURL, resp.Header.Get("Content-Disposition"))
	} else {
		fileName = sanitizeMirrorFileName(fileName)
	}

	validatedBody, vErr := validateDownloadResponse(resp, fileName, "url")
	if vErr != nil {
		return nil, vErr
	}
	defer validatedBody.Close()

	contentLen := resp.ContentLength

	// Path 1: Zero-Disk io.Pipe Streaming directly into destination host
	if SupportsZeroDiskStreamUpload(dstHost) {
		pr, pw := io.Pipe()
		defer pr.Close()
		go func() {
			defer pw.Close()
			buf := make([]byte, 128*1024)
			if _, copyErr := io.CopyBuffer(pw, validatedBody, buf); copyErr != nil && copyErr != io.EOF {
				pw.CloseWithError(copyErr)
			}
		}()

		logger.Infof("[URLMirror] Zero-disk streaming %q (%d bytes) from %s -> %s", fileName, contentLen, rawURL, dstHost)
		res, err := UploadStreamToDestination(ctx, dstHost, req.DstTitle, pr, fileName, contentLen, req.DstFolderID, progressCb)
		if err != nil {
			_ = pr.CloseWithError(err)
			return nil, fmt.Errorf("zero-disk upload to %s failed: %w", dstHost, err)
		}
		cache.InvalidateHostAccountCache(dstHost, req.DstTitle)
		return res, nil
	}

	// Path 2: Fallback for hosts that require file-based uploads (e.g., Doodstream, MEGA, pCloud, PikPak, FTP)
	tmpDir, err := os.MkdirTemp("", "uploaderplus-urlmirror-*")
	if err != nil {
		return nil, fmt.Errorf("failed to create temp directory: %w", err)
	}
	defer os.RemoveAll(tmpDir)

	tmpPath := filepath.Join(tmpDir, fileName)
	outFile, err := os.Create(tmpPath)
	if err != nil {
		return nil, fmt.Errorf("failed to create temp file: %w", err)
	}
	buf := make([]byte, 128*1024)
	if _, err := io.CopyBuffer(outFile, validatedBody, buf); err != nil {
		_ = outFile.Close()
		return nil, fmt.Errorf("failed downloading source stream: %w", err)
	}
	if err := outFile.Close(); err != nil {
		return nil, err
	}

	driver, _, err := host_regiester.ResolveHostDriver(dstHost, req.DstTitle)
	if err != nil {
		return nil, fmt.Errorf("failed to resolve destination host %s: %w", dstHost, err)
	}

	logger.Infof("[URLMirror] Uploading %q from %s -> %s via temp buffer", fileName, rawURL, dstHost)
	res, err := driver.UploadFileFromFileWithContext(ctx, tmpPath, req.DstFolderID, progressCb)
	if err != nil {
		return nil, fmt.Errorf("upload to %s failed: %w", dstHost, err)
	}
	cache.InvalidateHostAccountCache(dstHost, req.DstTitle)
	return res, nil
}
