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
	return resolveRegisteredDownloadSpec(ctx, normHost, cfg, req, fileName)
}

func resolveRegisteredDownloadSpec(ctx context.Context, normHost string, cfg *host_regiester.UploadConfig, req CopyFileRequest, fileName string) (*DirectDownloadSpec, error) {
	switch normHost {
	case "google_drive":
		return resolveGoogleDriveDownloadSpec(ctx, cfg, req.FileID, fileName)
	case "onedrive":
		return resolveOneDriveDownloadSpec(ctx, cfg, req.FileID, fileName)
	case "dropbox":
		return resolveDropboxDownloadSpec(ctx, cfg, req.FileID, fileName)
	case "cloudflare_r2", "s3", "storj":
		return resolveS3FamilyDownloadSpec(normHost, cfg, req, fileName)
	case "pcloud":
		return resolvePCloudDownloadSpec(ctx, cfg, req.FileID, fileName)
	case "streamtape":
		return resolveStreamtapeDownloadSpec(ctx, cfg, req, fileName)
	case "pikpak", "pikpak_share":
		return resolvePikPakDownloadSpec(ctx, cfg, req, fileName)
	case "cloudinary":
		return resolveCloudinaryDownloadSpec(req.DownloadURL, fileName)
	default:
		return nil, fmt.Errorf("%w: multi-segment HTTP download is not available for %s", ErrHostDownloadNotSupported, normHost)
	}
}

func resolveGoogleDriveDownloadSpec(ctx context.Context, cfg *host_regiester.UploadConfig, fileID, fileName string) (*DirectDownloadSpec, error) {
	tok, err := host_regiester.NewGoogleDriveManager(*cfg).GetAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	return &DirectDownloadSpec{
		URL:      fmt.Sprintf("https://www.googleapis.com/drive/v3/files/%s?alt=media&supportsAllDrives=true", url.PathEscape(fileID)),
		Headers:  map[string]string{"Authorization": "Bearer " + tok},
		FileName: fileName,
	}, nil
}

func resolveOneDriveDownloadSpec(ctx context.Context, cfg *host_regiester.UploadConfig, fileID, fileName string) (*DirectDownloadSpec, error) {
	mgr := host_regiester.NewOneDriveManager(*cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	return &DirectDownloadSpec{
		URL:      fmt.Sprintf("%s/items/%s/content", mgr.DriveBaseURL(), url.PathEscape(fileID)),
		Headers:  map[string]string{"Authorization": "Bearer " + tok},
		FileName: fileName,
	}, nil
}

func resolveDropboxDownloadSpec(ctx context.Context, cfg *host_regiester.UploadConfig, fileID, fileName string) (*DirectDownloadSpec, error) {
	mgr := host_regiester.NewDropboxManager(cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	payload, _ := json.Marshal(map[string]string{"path": mgr.NormalizeDropboxPath(fileID)})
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
	return parseDropboxTempLink(resp, fileName)
}

func parseDropboxTempLink(resp *http.Response, fileName string) (*DirectDownloadSpec, error) {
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
	return &DirectDownloadSpec{URL: parsed.Link, FileName: fileName}, nil
}

func resolveS3FamilyDownloadSpec(normHost string, cfg *host_regiester.UploadConfig, req CopyFileRequest, fileName string) (*DirectDownloadSpec, error) {
	r2 := newS3FamilyManager(normHost, cfg)
	if err := r2.ValidateConfig(); err != nil {
		return nil, err
	}
	bucket, key := r2.ResolveLocation(req.FileID)
	if bucket == "" || key == "" {
		if isDirectHTTPURL(req.DownloadURL) {
			return &DirectDownloadSpec{URL: req.DownloadURL, FileName: fileName}, nil
		}
		return nil, fmt.Errorf("%s file path %q must include bucket and object key", normHost, req.FileID)
	}
	return &DirectDownloadSpec{
		URL:      r2.PresignGetURL(bucket, key, 6*time.Hour),
		FileName: fileName,
	}, nil
}

func resolvePCloudDownloadSpec(ctx context.Context, cfg *host_regiester.UploadConfig, fileID, fileName string) (*DirectDownloadSpec, error) {
	mgr := host_regiester.NewPCloudManager(cfg)
	authQ, err := mgr.ResolveAuthQuery(ctx)
	if err != nil {
		return nil, err
	}
	numFileID, err := pcloud.ParsePCloudNumericFileID(fileID)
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
	return &DirectDownloadSpec{URL: "https://" + flRes.Hosts[0] + flRes.Path, FileName: fileName}, nil
}

func resolveStreamtapeDownloadSpec(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, fileName string) (*DirectDownloadSpec, error) {
	directURL, err := resolveStreamtapeDirectDownloadURL(ctx, cfg, req)
	if err != nil {
		return nil, err
	}
	return &DirectDownloadSpec{URL: directURL, FileName: fileName}, nil
}

func resolvePikPakDownloadSpec(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, fileName string) (*DirectDownloadSpec, error) {
	dlLink, ua, err := resolvePikPakDirectDownloadURL(ctx, cfg, req)
	if err != nil {
		return nil, err
	}
	headers := map[string]string{}
	if ua != "" {
		headers["User-Agent"] = ua
	}
	return &DirectDownloadSpec{URL: dlLink, Headers: headers, FileName: fileName}, nil
}

func resolveCloudinaryDownloadSpec(downloadURL, fileName string) (*DirectDownloadSpec, error) {
	if isDirectHTTPURL(downloadURL) {
		return &DirectDownloadSpec{URL: downloadURL, FileName: fileName}, nil
	}
	return nil, fmt.Errorf("%w: cloudinary item has no direct download URL", ErrHostDownloadNotSupported)
}
