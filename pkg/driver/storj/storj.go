package storj

import (
	"net/http"
	"strings"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
)

// Constants modeled after https://rclone.org/storj/ (Storj DCS S3-compatible gateway).
const (
	storjDefaultEndpoint = "https://gateway.storjshare.io"
	storjDefaultRegion   = "global"
)

// StorjManager implements domain.HostFileManager for Storj DCS via its S3-compatible Gateway
// (https://gateway.storjshare.io) using AWS Signature V4 and S3 Multipart Uploads.
type StorjManager struct {
	*cloudflarer2.CloudflareR2Manager
}

// NewStorjManager constructs a StorjManager from an UploadConfig.
// Mapping:
// - AccessKeyID:     cfg.Username (or cfg.ClientID — Storj S3 Gateway Access Key)
// - SecretAccessKey: cfg.Pass (or cfg.ClientSecret — Storj S3 Gateway Secret Key; plain or rclone-obscured)
// - Endpoint:        cfg.APIKey or cfg.DeviceID (defaults to "https://gateway.storjshare.io")
// - Region:          cfg.TwoFA (defaults to "global")
// - Bucket/Prefix:   cfg.RootFolderID (e.g. "my-bucket" or "my-bucket/videos")
// - PublicBaseURL:   cfg.ShareID (optional https://link.storjshare.io/raw/<share_key>/<bucket>)
func NewStorjManager(cfg *config.UploadConfig) *StorjManager {
	base := cloudflarer2.NewCloudflareR2Manager(cfg)
	if base.Endpoint == "" || strings.HasSuffix(base.Endpoint, ".r2.cloudflarestorage.com") {
		rawEp := ""
		if cfg != nil {
			rawEp = strings.TrimSpace(cfg.APIKey)
			if rawEp == "" {
				rawEp = strings.TrimSpace(cfg.DeviceID)
			}
		}
		if rawEp == "" || !strings.Contains(rawEp, ".") {
			base.Endpoint = storjDefaultEndpoint
		}
	}
	if base.Region == "" || base.Region == cloudflarer2.R2DefaultRegion {
		if cfg != nil && strings.TrimSpace(cfg.TwoFA) != "" {
			base.Region = strings.TrimSpace(cfg.TwoFA)
		} else {
			base.Region = storjDefaultRegion
		}
	}
	if base.Client == nil {
		base.Client = &http.Client{Timeout: 0}
	}
	return &StorjManager{CloudflareR2Manager: base}
}

// GetStorjFiles lists buckets, prefixes, and objects from Storj DCS.
func GetStorjFiles(cfg *config.UploadConfig, folderID string, noCache ...bool) (map[string]any, error) {
	return GetStorjFilesPage(cfg, folderID, "", noCache...)
}

// GetStorjFilesPage lists a single page of buckets, prefixes, and objects from Storj DCS.
func GetStorjFilesPage(cfg *config.UploadConfig, folderID, pageToken string, noCache ...bool) (map[string]any, error) {
	mgr := NewStorjManager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListDirectoryPage(folderID, token)
	}
	return cache.CachedHostList("storj", cfg, folderID, noCache, func() (map[string]any, error) {
		return mgr.ListDirectoryPage(folderID, "")
	})
}
