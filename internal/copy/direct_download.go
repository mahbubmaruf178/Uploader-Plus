package copy

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/driver/pcloud"
)

// DirectDownloadSpec holds a resolved HTTP GET URL and required headers for multi-segment downloading.
type DirectDownloadSpec struct {
	URL      string            `json:"url"`
	Headers  map[string]string `json:"headers,omitempty"`
	FileName string            `json:"file_name"`
}

// ResolveAuthenticatedDownloadSpec resolves a direct HTTP GET URL and authentication headers
// for a cloud file so the multi-segment Download Manager can download it with pause/resume/speed limits.
func ResolveAuthenticatedDownloadSpec(ctx context.Context, req CopyFileRequest) (*DirectDownloadSpec, error) {
	normHost := strings.ToLower(strings.TrimSpace(req.SrcHostname))
	if err := checkSourceDownloadSupported(normHost); err != nil {
		return nil, err
	}

	fileName := strings.TrimSpace(req.FileName)
	if fileName == "" {
		fileName = strings.TrimSpace(req.FileID)
	}

	cfg, err := host_regiester.GetAccountConfig(normHost, req.SrcTitle)
	if err != nil {
		return nil, err
	}

	switch normHost {
	case "google_drive":
		mgr := host_regiester.NewGoogleDriveManager(*cfg)
		tok, err := mgr.GetAccessToken(ctx)
		if err != nil {
			return nil, err
		}
		return &DirectDownloadSpec{
			URL:      fmt.Sprintf("https://www.googleapis.com/drive/v3/files/%s?alt=media&supportsAllDrives=true", url.PathEscape(req.FileID)),
			Headers:  map[string]string{"Authorization": "Bearer " + tok},
			FileName: fileName,
		}, nil

	case "onedrive":
		mgr := host_regiester.NewOneDriveManager(*cfg)
		tok, err := mgr.GetAccessToken(ctx)
		if err != nil {
			return nil, err
		}
		return &DirectDownloadSpec{
			URL:      fmt.Sprintf("%s/items/%s/content", mgr.DriveBaseURL(), url.PathEscape(req.FileID)),
			Headers:  map[string]string{"Authorization": "Bearer " + tok},
			FileName: fileName,
		}, nil

	case "dropbox":
		mgr := host_regiester.NewDropboxManager(cfg)
		tok, err := mgr.GetAccessToken(ctx)
		if err != nil {
			return nil, err
		}
		dbxPath := mgr.NormalizeDropboxPath(req.FileID)
		payload, _ := json.Marshal(map[string]string{"path": dbxPath})
		httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.dropboxapi.com/2/files/get_temporary_link", bytes.NewReader(payload))
		if err != nil {
			return nil, err
		}
		httpReq.Header.Set("Authorization", "Bearer "+tok)
		httpReq.Header.Set("Content-Type", "application/json")
		resp, err := (&http.Client{Timeout: 20 * time.Second}).Do(httpReq)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 64*1024))
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return nil, fmt.Errorf("dropbox get_temporary_link HTTP %d: %s", resp.StatusCode, string(body))
		}
		var parsed struct {
			Link string `json:"link"`
		}
		if err := json.Unmarshal(body, &parsed); err != nil || strings.TrimSpace(parsed.Link) == "" {
			return nil, fmt.Errorf("dropbox returned no temporary download link")
		}
		return &DirectDownloadSpec{
			URL:      parsed.Link,
			FileName: fileName,
		}, nil

	case "cloudflare_r2", "s3", "storj":
		r2 := newS3FamilyManager(normHost, cfg)
		if err := r2.ValidateConfig(); err != nil {
			return nil, err
		}
		bucket, key := r2.ResolveLocation(req.FileID)
		if bucket == "" || key == "" {
			if (strings.HasPrefix(req.DownloadURL, "http://") || strings.HasPrefix(req.DownloadURL, "https://")) && !isWebViewerURL(req.DownloadURL) {
				return &DirectDownloadSpec{URL: req.DownloadURL, FileName: fileName}, nil
			}
			return nil, fmt.Errorf("%s file path %q must include bucket and object key", normHost, req.FileID)
		}
		presigned := r2.PresignGetURL(bucket, key, 6*time.Hour)
		return &DirectDownloadSpec{
			URL:      presigned,
			FileName: fileName,
		}, nil

	case "pcloud":
		mgr := host_regiester.NewPCloudManager(cfg)
		authQ, err := mgr.ResolveAuthQuery(ctx)
		if err != nil {
			return nil, err
		}
		numFileID, err := pcloud.ParsePCloudNumericFileID(req.FileID)
		if err != nil {
			return nil, err
		}
		authQ.Set("fileid", strconv.FormatInt(numFileID, 10))
		linkAPI := fmt.Sprintf("https://%s/getfilelink?%s", mgr.Hostname, authQ.Encode())
		resp, err := mgr.Client.Get(linkAPI)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 64*1024))
		var flRes struct {
			Result int      `json:"result"`
			Error  string   `json:"error"`
			Hosts  []string `json:"hosts"`
			Path   string   `json:"path"`
		}
		if err := json.Unmarshal(body, &flRes); err != nil || flRes.Result != 0 || len(flRes.Hosts) == 0 || flRes.Path == "" {
			return nil, fmt.Errorf("pcloud getfilelink failed: %s", flRes.Error)
		}
		return &DirectDownloadSpec{
			URL:      "https://" + flRes.Hosts[0] + flRes.Path,
			FileName: fileName,
		}, nil

	case "streamtape":
		directURL, err := resolveStreamtapeDirectDownloadURL(ctx, cfg, req)
		if err != nil {
			return nil, err
		}
		return &DirectDownloadSpec{
			URL:      directURL,
			FileName: fileName,
		}, nil

	case "pikpak", "pikpak_share":
		dlLink, ua, err := resolvePikPakDirectDownloadURL(ctx, cfg, req)
		if err != nil {
			return nil, err
		}
		headers := map[string]string{}
		if ua != "" {
			headers["User-Agent"] = ua
		}
		return &DirectDownloadSpec{
			URL:      dlLink,
			Headers:  headers,
			FileName: fileName,
		}, nil

	case "cloudinary":
		if (strings.HasPrefix(req.DownloadURL, "http://") || strings.HasPrefix(req.DownloadURL, "https://")) && !isWebViewerURL(req.DownloadURL) {
			return &DirectDownloadSpec{
				URL:      req.DownloadURL,
				FileName: fileName,
			}, nil
		}
		return nil, fmt.Errorf("%w: cloudinary item has no direct download URL", ErrHostDownloadNotSupported)

	default:
		return nil, fmt.Errorf("%w: multi-segment HTTP download is not available for %s", ErrHostDownloadNotSupported, normHost)
	}
}
