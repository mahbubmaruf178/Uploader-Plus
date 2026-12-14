package s3

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
)

const (
	s3DefaultRegion = "us-east-1"
)

// S3Manager implements config.HostDriver for Amazon S3 and all 32 S3-compatible object storage providers
// (IDrive e2, Cloudflare R2, MinIO, StackPath, Ceph, IONOS, Huawei OBS, Alibaba OSS, Tencent COS,
// Linode, Google Cloud Storage S3, DigitalOcean, IBM COS, Synology C2, Seagate Lyve, Arvan, Wasabi,
// Scaleway, Selectel, Storj, Outscale, Magalu, Leviia, Liara, RackCorp, SeaweedFS, DreamHost,
// Petabox, Custom S3 Server, China Mobile, Qiniu, and Other).
type S3Manager struct {
	*cloudflarer2.CloudflareR2Manager
	Provider S3ProviderSpec
}

// NewS3Manager constructs an S3Manager from an UploadConfig.
// Mapping:
// - Provider:           cfg.DeviceID (one of the 33 S3 provider IDs; defaults to "aws")
// - AccessKeyID:        cfg.APIKey (or cfg.Username / cfg.ClientID)
// - SecretAccessKey:    cfg.Pass (or cfg.ClientSecret)
// - Endpoint:           cfg.Host (optional for Amazon S3; required for other S3-compatible providers)
// - LocationConstraint: cfg.TwoFA or cfg.SharePwd (required for China Mobile and Qiniu; also used as signing region)
// - Bucket/Prefix:      cfg.RootFolderID (e.g. "my-bucket" or "my-bucket/videos")
// - PublicBaseURL:      cfg.ShareID (optional CDN / custom domain URL)
func NewS3Manager(cfg *config.UploadConfig) *S3Manager {
	providerID := "aws"
	if cfg != nil && strings.TrimSpace(cfg.DeviceID) != "" {
		providerID = strings.TrimSpace(cfg.DeviceID)
	}
	spec, ok := GetProviderSpec(providerID)
	if !ok {
		spec = Providers[0]
	}

	// Build a normalized copy so CloudflareR2Manager doesn't misinterpret cfg.DeviceID (provider ID) as an R2 account ID.
	var normCfg *config.UploadConfig
	if cfg != nil {
		cp := *cfg
		if _, isKnownProvider := GetProviderSpec(cp.DeviceID); isKnownProvider {
			cp.DeviceID = ""
		}
		normCfg = &cp
	}

	base := cloudflarer2.NewCloudflareR2Manager(normCfg)
	base.ProviderID = spec.ID

	// Resolve Region / Location Constraint
	explicitRegion := ""
	if cfg != nil {
		explicitRegion = strings.TrimSpace(cfg.TwoFA)
		if explicitRegion == "" {
			explicitRegion = strings.TrimSpace(cfg.SharePwd)
		}
	}
	if explicitRegion != "" {
		base.Region = explicitRegion
		base.LocationConstraint = explicitRegion
	} else if inferred := inferRegionFromEndpoint(base.Endpoint); inferred != "" {
		base.Region = inferred
	} else if spec.DefaultRegion != "" {
		base.Region = spec.DefaultRegion
	} else {
		base.Region = s3DefaultRegion
	}

	// Resolve Endpoint
	if base.Endpoint == "" {
		if spec.ID == "aws" {
			if base.Region == "" || base.Region == "us-east-1" {
				base.Endpoint = "https://s3.amazonaws.com"
			} else {
				base.Endpoint = fmt.Sprintf("https://s3.%s.amazonaws.com", base.Region)
			}
		} else if spec.DefaultEndpoint != "" {
			base.Endpoint = spec.DefaultEndpoint
		}
	}

	if base.Client == nil {
		base.Client = &http.Client{Timeout: 0}
	}

	return &S3Manager{
		CloudflareR2Manager: base,
		Provider:            spec,
	}
}

// ValidateConfig checks required fields according to the selected S3 provider specification.
func (s *S3Manager) ValidateConfig() error {
	if s.AccessKeyID == "" || s.SecretAccessKey == "" {
		return fmt.Errorf("%s credentials missing: Access Key ID and Secret Access Key are required", s.Provider.Name)
	}
	if s.Provider.EndpointRequired && s.Endpoint == "" {
		return fmt.Errorf("%s endpoint is required (e.g. %s)", s.Provider.Name, s.Provider.EndpointPlaceholder)
	}
	if s.Provider.LocationConstraintRequired && strings.TrimSpace(s.LocationConstraint) == "" {
		return fmt.Errorf("%s requires a Location Constraint / Region (%s)", s.Provider.Name, s.Provider.LocationPlaceholder)
	}
	return nil
}

// inferRegionFromEndpoint extracts an S3 signing region from common provider endpoint hostnames.
func inferRegionFromEndpoint(rawEndpoint string) string {
	if rawEndpoint == "" {
		return ""
	}
	u, err := url.Parse(rawEndpoint)
	if err != nil || u.Hostname() == "" {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	parts := strings.Split(host, ".")
	if len(parts) < 3 {
		return ""
	}

	switch {
	// s3.<region>.amazonaws.com, s3.<region>.wasabisys.com, s3.<region>.scw.cloud, s3.<region>.qiniucs.com, etc.
	case (parts[0] == "s3" || parts[0] == "cos" || parts[0] == "obs" || parts[0] == "oos") &&
		parts[1] != "amazonaws" && parts[1] != "wasabisys" && parts[1] != "storage" && parts[1] != "leviia" && parts[1] != "rackcorp" && parts[1] != "petabox":
		return parts[1]
	// s3-eu-central-1.ionoscloud.com
	case strings.HasPrefix(parts[0], "s3-"):
		return strings.TrimPrefix(parts[0], "s3-")
	// eos-beijing-1.cmecloud.cn
	case strings.HasPrefix(parts[0], "eos-"):
		return strings.TrimPrefix(parts[0], "eos-")
	// oss-cn-hangzhou.aliyuncs.com
	case strings.HasPrefix(parts[0], "oss-"):
		return strings.TrimPrefix(parts[0], "oss-")
	// nyc3.digitaloceanspaces.com, us-east-1.linodeobjects.com, br-se1.magaluobjects.com, us-001.s3.synologyc2.net
	case strings.HasSuffix(host, ".digitaloceanspaces.com") ||
		strings.HasSuffix(host, ".linodeobjects.com") ||
		strings.HasSuffix(host, ".magaluobjects.com") ||
		strings.HasSuffix(host, ".synologyc2.net"):
		return parts[0]
	// objects-us-east-1.dream.io
	case strings.HasPrefix(parts[0], "objects-"):
		return strings.TrimPrefix(parts[0], "objects-")
	}
	return ""
}

// GetS3Files lists buckets/prefixes/objects from an S3 or S3-compatible storage account.
func GetS3Files(cfg *config.UploadConfig, folderID string, noCache ...bool) (map[string]any, error) {
	return GetS3FilesPage(cfg, folderID, "", noCache...)
}

// GetS3FilesPage lists a single page of buckets/prefixes/objects from an S3 or S3-compatible storage account.
func GetS3FilesPage(cfg *config.UploadConfig, folderID, pageToken string, noCache ...bool) (map[string]any, error) {
	mgr := NewS3Manager(cfg)
	if err := mgr.ValidateConfig(); err != nil {
		return nil, err
	}
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListDirectoryPage(folderID, token)
	}
	return cache.CachedHostList("s3", cfg, folderID, noCache, func() (map[string]any, error) {
		return mgr.ListDirectoryPage(folderID, "")
	})
}
