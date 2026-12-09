package s3

import (
	"fmt"
	"net/http"
	"strings"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
)

// Constants modeled after https://rclone.org/s3/ (github.com/rclone/rclone/backend/s3).
const (
	s3DefaultRegion = "us-east-1"
)

// S3Manager implements domain.HostFileManager for Amazon S3 and any S3-compatible object storage
// (AWS S3, Wasabi, Backblaze B2, MinIO, DigitalOcean Spaces, Scaleway, IDrive e2, Ceph, Alibaba OSS).
// It embeds CloudflareR2Manager to share the AWS Signature V4 signer and 16 MiB S3 Multipart Upload engine.
type S3Manager struct {
	*cloudflarer2.CloudflareR2Manager
}

// NewS3Manager constructs an S3Manager from an UploadConfig.
// Mapping:
// - AccessKeyID:     cfg.Username (or cfg.ClientID)
// - SecretAccessKey: cfg.Pass (or cfg.ClientSecret; plain or rclone-obscured)
// - Endpoint:        cfg.APIKey or cfg.DeviceID (optional for AWS S3 — defaults to https://s3.<region>.amazonaws.com)
// - Region:          cfg.TwoFA (defaults to "us-east-1")
// - Bucket/Prefix:   cfg.RootFolderID (e.g. "my-bucket" or "my-bucket/videos")
// - PublicBaseURL:   cfg.ShareID (optional CDN / custom domain URL)
func NewS3Manager(cfg *config.UploadConfig) *S3Manager {
	base := cloudflarer2.NewCloudflareR2Manager(cfg)
	if base.Region == "" || base.Region == cloudflarer2.R2DefaultRegion {
		if cfg != nil && strings.TrimSpace(cfg.TwoFA) != "" {
			base.Region = strings.TrimSpace(cfg.TwoFA)
		} else {
			base.Region = s3DefaultRegion
		}
	}
	if base.Endpoint == "" {
		if base.Region == "us-east-1" {
			base.Endpoint = "https://s3.amazonaws.com"
		} else {
			base.Endpoint = fmt.Sprintf("https://s3.%s.amazonaws.com", base.Region)
		}
	}
	if base.Client == nil {
		base.Client = &http.Client{Timeout: 0}
	}
	return &S3Manager{CloudflareR2Manager: base}
}

// GetS3Files lists buckets/prefixes/objects from an S3 or S3-compatible storage account.
func GetS3Files(cfg *config.UploadConfig, folderID string, noCache ...bool) (map[string]any, error) {
	return GetS3FilesPage(cfg, folderID, "", noCache...)
}

// GetS3FilesPage lists a single page of buckets/prefixes/objects from an S3 or S3-compatible storage account.
func GetS3FilesPage(cfg *config.UploadConfig, folderID, pageToken string, noCache ...bool) (map[string]any, error) {
	mgr := NewS3Manager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListDirectoryPage(folderID, token)
	}
	return cache.CachedHostList("s3", cfg, folderID, noCache, func() (map[string]any, error) {
		return mgr.ListDirectoryPage(folderID, "")
	})
}
