package copy

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/progress"
	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
	cloudinary "uploaderplus/pkg/driver/cloudinary"
	"uploaderplus/pkg/driver/dropbox"
	"uploaderplus/pkg/driver/pcloud"
	"uploaderplus/pkg/logger"
)

func newS3FamilyManager(hostname string, cfg *host_regiester.UploadConfig) *cloudflarer2.CloudflareR2Manager {
	switch hostname {
	case "s3":
		return host_regiester.NewS3Manager(cfg).CloudflareR2Manager
	case "storj":
		return host_regiester.NewStorjManager(cfg).CloudflareR2Manager
	default:
		return host_regiester.NewCloudflareR2Manager(cfg)
	}
}

func downloadS3FamilyToPath(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
	r2 := newS3FamilyManager(req.SrcHostname, cfg)
	if err := r2.ValidateConfig(); err != nil {
		logger.Errorf("[CrossHostCopy] downloadS3FamilyToPath: r2.ValidateConfig failed: %v", err)
		return err
	}
	bucket, key := r2.ResolveLocation(req.FileID)
	if bucket == "" || key == "" {
		if (strings.HasPrefix(req.DownloadURL, "http://") || strings.HasPrefix(req.DownloadURL, "https://")) && !isWebViewerURL(req.DownloadURL) {
			return streamHTTPToFile(ctx, http.MethodGet, req.DownloadURL, nil, nil, dstFilePath, req.FileName, req.SrcHostname, progressCb)
		}
		return fmt.Errorf("%s file path %q must include bucket and object key", req.SrcHostname, req.FileID)
	}
	objURL := fmt.Sprintf("%s/%s/%s", r2.Endpoint, url.PathEscape(bucket), r2.EscapeS3KeyPath(key))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, objURL, nil)
	if err != nil {
		logger.Errorf("[CrossHostCopy] downloadS3FamilyToPath: http.NewRequestWithContext failed: %v", err)
		return err
	}
	r2.SignR2Request(httpReq, cloudflarer2.R2UnsignedPayloadHash)
	return executeRequestToFile(r2.Client, httpReq, dstFilePath, req.FileName, req.SrcHostname, progressCb)
}

func downloadStreamtapeFileToPath(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
	directURL, err := resolveStreamtapeDirectDownloadURL(ctx, cfg, req)
	if err != nil {
		return err
	}
	return streamHTTPToFile(ctx, http.MethodGet, directURL, nil, nil, dstFilePath, req.FileName, req.SrcHostname, progressCb)
}

func downloadPikPakFileToPath(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
	dlLink, ua, err := resolvePikPakDirectDownloadURL(ctx, cfg, req)
	if err != nil {
		return err
	}
	return streamHTTPToFile(ctx, http.MethodGet, dlLink, map[string]string{
		"User-Agent": ua,
	}, nil, dstFilePath, req.FileName, req.SrcHostname, progressCb)
}

var hostDownloadHandlers = map[string]hostDownloadHandler{
	"google_drive": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		mgr := host_regiester.NewGoogleDriveManager(*cfg)
		return mgr.DownloadFileToPath(ctx, req.FileID, dstFilePath, progressCb)
	},
	"onedrive": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		mgr := host_regiester.NewOneDriveManager(*cfg)
		tok, err := mgr.GetAccessToken(ctx)
		if err != nil {
			logger.Errorf("[CrossHostCopy] init: mgr.GetAccessToken failed: %v", err)
			return err
		}
		dlURL := fmt.Sprintf("%s/items/%s/content", mgr.DriveBaseURL(), url.PathEscape(req.FileID))
		return streamHTTPToFile(ctx, http.MethodGet, dlURL, map[string]string{
			"Authorization": "Bearer " + tok,
		}, nil, dstFilePath, req.FileName, req.SrcHostname, progressCb)
	},
	"dropbox": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		mgr := host_regiester.NewDropboxManager(cfg)
		tok, err := mgr.GetAccessToken(ctx)
		if err != nil {
			logger.Errorf("[CrossHostCopy] init: mgr.GetAccessToken failed: %v", err)
			return err
		}
		dbxPath := mgr.NormalizeDropboxPath(req.FileID)
		argBytes, _ := json.Marshal(map[string]string{"path": dbxPath})
		return streamHTTPToFile(ctx, http.MethodPost, dropbox.DropboxContentBaseURL+"/files/download", map[string]string{
			"Authorization":   "Bearer " + tok,
			"Dropbox-API-Arg": string(argBytes),
		}, nil, dstFilePath, req.FileName, req.SrcHostname, progressCb)
	},
	"cloudflare_r2": downloadS3FamilyToPath,
	"s3":            downloadS3FamilyToPath,
	"storj":         downloadS3FamilyToPath,
	"netstorage": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		mgr := host_regiester.NewNetStorageManager(cfg)
		resp, err := mgr.DoNetStorageRequest(ctx, http.MethodGet, req.FileID, "version=1&action=download", nil, 0)
		if err != nil {
			logger.Errorf("[CrossHostCopy] init: mgr.DoNetStorageRequest failed: %v", err)
			return err
		}
		return saveResponseToFile(resp, dstFilePath, req.FileName, req.SrcHostname, progressCb)
	},
	"pcloud": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		mgr := host_regiester.NewPCloudManager(cfg)
		authQ, err := mgr.ResolveAuthQuery(ctx)
		if err != nil {
			logger.Errorf("[CrossHostCopy] init: mgr.ResolveAuthQuery failed: %v", err)
			return err
		}
		numFileID, err := pcloud.ParsePCloudNumericFileID(req.FileID)
		if err != nil {
			logger.Errorf("[CrossHostCopy] init: pcloud.ParsePCloudNumericFileID failed: %v", err)
			return err
		}
		authQ.Set("fileid", strconv.FormatInt(numFileID, 10))
		linkAPI := fmt.Sprintf("https://%s/getfilelink?%s", mgr.Hostname, authQ.Encode())
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, linkAPI, nil)
		if err != nil {
			logger.Errorf("[CrossHostCopy] init: http.NewRequestWithContext failed: %v", err)
			return err
		}
		resp, err := mgr.Client.Do(httpReq)
		if err != nil {
			logger.Errorf("[CrossHostCopy] init: mgr.Client.Do failed: %v", err)
			return err
		}
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 16*1024*1024))
		resp.Body.Close()
		var flRes struct {
			Result int      `json:"result"`
			Error  string   `json:"error"`
			Hosts  []string `json:"hosts"`
			Path   string   `json:"path"`
		}
		if err := json.Unmarshal(body, &flRes); err != nil {
			logger.Errorf("[CrossHostCopy] init: json.Unmarshal failed: %v", err)
			return err
		}
		if flRes.Result != 0 || len(flRes.Hosts) == 0 || flRes.Path == "" {
			return fmt.Errorf("pcloud getfilelink failed (%d): %s", flRes.Result, flRes.Error)
		}
		directURL := fmt.Sprintf("https://%s%s", flRes.Hosts[0], flRes.Path)
		return streamHTTPToFile(ctx, http.MethodGet, directURL, nil, nil, dstFilePath, req.FileName, req.SrcHostname, progressCb)
	},
	"cloudinary": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		if (strings.HasPrefix(req.DownloadURL, "http://") || strings.HasPrefix(req.DownloadURL, "https://")) && !isWebViewerURL(req.DownloadURL) {
			return streamHTTPToFile(ctx, http.MethodGet, req.DownloadURL, nil, nil, dstFilePath, req.FileName, req.SrcHostname, progressCb)
		}
		mgr := host_regiester.NewCloudinaryManager(cfg)
		if err := mgr.ValidateConfig(); err != nil {
			logger.Errorf("[CrossHostCopy] init: mgr.ValidateConfig failed: %v", err)
			return err
		}
		resType, pubID := cloudinary.SplitCloudinaryResourceID(req.FileID)
		directURL := fmt.Sprintf("https://res.cloudinary.com/%s/%s/upload/%s", url.PathEscape(mgr.CloudName), resType, pubID)
		return streamHTTPToFile(ctx, http.MethodGet, directURL, nil, nil, dstFilePath, req.FileName, req.SrcHostname, progressCb)
	},
	"streamtape":   downloadStreamtapeFileToPath,
	"pikpak":       downloadPikPakFileToPath,
	"pikpak_share": downloadPikPakFileToPath,
	"mega": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		return downloadMegaFileToPath(ctx, *cfg, req.FileID, dstFilePath, progressCb)
	},
	"telegram": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		mgr := host_regiester.NewTelegramManager(*cfg)
		return mgr.DownloadFileToPath(ctx, req.FileID, dstFilePath, progressCb)
	},
	"protondrive": func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
		mgr := host_regiester.NewProtonDriveManager(cfg)
		return mgr.DownloadFileToPath(ctx, req.FileID, dstFilePath, progressCb)
	},
}

// DownloadHostFileToPath streams a file from any supported source host driver into dstFilePath.
func DownloadHostFileToPath(ctx context.Context, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
	normHost := strings.ToLower(strings.TrimSpace(req.SrcHostname))
	if err := checkSourceDownloadSupported(normHost); err != nil {
		return err
	}

	cfg, err := host_regiester.GetAccountConfig(normHost, req.SrcTitle)
	if err != nil {
		logger.Errorf("[CrossHostCopy] DownloadHostFileToPath: host_regiester.GetAccountConfig failed: %v", err)
		return err
	}

	if handler, ok := hostDownloadHandlers[normHost]; ok {
		return handler(ctx, cfg, req, dstFilePath, progressCb)
	}

	return fmt.Errorf("%w: %s (file=%s)", ErrHostDownloadNotSupported, req.SrcHostname, req.FileID)
}

// downloadMegaFileToPath downloads and AES-CTR decrypts a MEGA file node by handle.
func downloadMegaFileToPath(ctx context.Context, cfg host_regiester.UploadConfig, fileHandle, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error {
	mgr := host_regiester.NewMegaManager(cfg)
	return mgr.DownloadFileToPath(ctx, fileHandle, dstFilePath, progressCb)
}

func streamHTTPToFile(ctx context.Context, method, targetURL string, headers map[string]string, body io.Reader, dstFilePath, fileName, hostLabel string, progressCb host_regiester.HostUploadProgressFunc) error {
	client := &http.Client{Timeout: 0}
	const maxAttempts = 10
	for attempt := 0; attempt < maxAttempts; attempt++ {
		httpReq, err := http.NewRequestWithContext(ctx, method, targetURL, body)
		if err != nil {
			logger.Errorf("[CrossHostCopy] streamHTTPToFile: http.NewRequestWithContext failed: %v", err)
			return err
		}
		httpReq.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) rclone/v1.68.2")
		for k, v := range headers {
			httpReq.Header.Set(k, v)
		}
		resp, err := client.Do(httpReq)
		if err != nil {
			logger.Errorf("[CrossHostCopy] streamHTTPToFile: client.Do failed: %v", err)
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if body == nil && attempt+1 < maxAttempts {
				if sleepErr := sleepWithContext(ctx, time.Duration(1<<attempt)*200*time.Millisecond); sleepErr != nil {
					return sleepErr
				}
				continue
			}
			return err
		}
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			errBody, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
			resp.Body.Close()
			if body == nil && (resp.StatusCode == 429 || resp.StatusCode >= 500) && attempt+1 < maxAttempts {
				if sleepErr := sleepWithContext(ctx, time.Duration(1<<attempt)*200*time.Millisecond); sleepErr != nil {
					return sleepErr
				}
				continue
			}
			return fmt.Errorf("%s download HTTP %d: %s", hostLabel, resp.StatusCode, strings.TrimSpace(string(errBody)))
		}
		return saveResponseToFile(resp, dstFilePath, fileName, hostLabel, progressCb)
	}
	return fmt.Errorf("%s download exhausted retries", hostLabel)
}

func sleepWithContext(ctx context.Context, d time.Duration) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(d):
		return nil
	}
}

func executeRequestToFile(client *http.Client, httpReq *http.Request, dstFilePath, fileName, hostLabel string, progressCb host_regiester.HostUploadProgressFunc) error {
	resp, err := client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] executeRequestToFile: client.Do failed: %v", err)
		return err
	}
	return saveResponseToFile(resp, dstFilePath, fileName, hostLabel, progressCb)
}

func saveResponseToFile(resp *http.Response, dstFilePath, fileName, hostLabel string, progressCb host_regiester.HostUploadProgressFunc) error {
	validatedBody, err := validateDownloadResponse(resp, fileName, hostLabel)
	if err != nil {
		return err
	}
	defer validatedBody.Close()

	outFile, err := os.Create(dstFilePath)
	if err != nil {
		logger.Errorf("[CrossHostCopy] saveResponseToFile: os.Create failed: %v", err)
		return err
	}
	defer outFile.Close()

	total := resp.ContentLength
	if total <= 0 {
		total = 100 * 1024 * 1024 // fallback estimate if chunked
	}
	pr := &progress.HostProgressReader{
		HostName:   hostLabel + "-Download",
		Reader:     validatedBody,
		Total:      total,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressCb,
	}
	_, err = io.Copy(outFile, pr)
	return err
}
