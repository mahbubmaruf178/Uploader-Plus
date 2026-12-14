package host_regiester

import (
	"fmt"
	"strings"
	"sync"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"
)

var hostConfigMu sync.Mutex

type serviceConfigGetter func(hosts *HostsConfig) *ServiceConfig

var serviceConfigGetters = map[string]serviceConfigGetter{
	"doodstream":    func(h *HostsConfig) *ServiceConfig { return &h.Doodstream },
	"streamtape":    func(h *HostsConfig) *ServiceConfig { return &h.Streamtape },
	"google_drive":  func(h *HostsConfig) *ServiceConfig { return &h.GoogleDrive },
	"onedrive":      func(h *HostsConfig) *ServiceConfig { return &h.OneDrive },
	"dropbox":       func(h *HostsConfig) *ServiceConfig { return &h.Dropbox },
	"cloudflare_r2": func(h *HostsConfig) *ServiceConfig { return &h.CloudflareR2 },
	"netstorage":    func(h *HostsConfig) *ServiceConfig { return &h.NetStorage },
	"s3":            func(h *HostsConfig) *ServiceConfig { return &h.S3 },
	"cloudinary":    func(h *HostsConfig) *ServiceConfig { return &h.Cloudinary },
	"pcloud":        func(h *HostsConfig) *ServiceConfig { return &h.PCloud },
	"protondrive":   func(h *HostsConfig) *ServiceConfig { return &h.ProtonDrive },
	"storj":         func(h *HostsConfig) *ServiceConfig { return &h.Storj },
	"pikpak":        func(h *HostsConfig) *ServiceConfig { return &h.PikPak },
	"pikpak_share":  func(h *HostsConfig) *ServiceConfig { return &h.PikPakShare },
	"mega":          func(h *HostsConfig) *ServiceConfig { return &h.Mega },
	"terabox":       func(h *HostsConfig) *ServiceConfig { return &h.Terabox },
	"mixdrop":       func(h *HostsConfig) *ServiceConfig { return &h.Mixdrop },
	"lulustream":    func(h *HostsConfig) *ServiceConfig { return &h.Lulustream },
	"voe":           func(h *HostsConfig) *ServiceConfig { return &h.VOE },
	"ftp":           func(h *HostsConfig) *ServiceConfig { return &h.FTP },
	"telegram":      func(h *HostsConfig) *ServiceConfig { return &h.Telegram },
}

// GetServiceConfig returns a pointer to the ServiceConfig for a given hostname or alias.
func GetServiceConfig(hosts *HostsConfig, hostname string) (*ServiceConfig, error) {
	if hosts == nil {
		return nil, fmt.Errorf("hosts config is nil")
	}
	canonical := CanonicalHostID(hostname)
	if getter, ok := serviceConfigGetters[canonical]; ok {
		return getter(hosts), nil
	}
	return nil, fmt.Errorf("unknown host service: %s", hostname)
}

// GetServiceUploadsSlice returns a pointer to the uploads slice for a given hostname or alias.
func GetServiceUploadsSlice(hosts *HostsConfig, hostname string) (*[]UploadConfig, error) {
	svc, err := GetServiceConfig(hosts, hostname)
	if err != nil {
		return nil, err
	}
	return &svc.Upload, nil
}

// GetHostUploads retrieves all configured accounts for a given host service.
func GetHostUploads(hostname string) ([]UploadConfig, error) {
	hosts, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[Host] GetHostUploads: config.GetAllHostConfig failed: %v", err)
		return nil, err
	}
	slicePtr, err := GetServiceUploadsSlice(hosts, hostname)
	if err != nil {
		logger.Errorf("[Host] GetHostUploads: GetServiceUploadsSlice failed: %v", err)
		return nil, err
	}
	if slicePtr == nil {
		return nil, nil
	}
	return *slicePtr, nil
}

// GetAccountConfig looks up an UploadConfig by hostname and optional account title (falling back to the first account).
func GetAccountConfig(hostname string, title ...string) (*UploadConfig, error) {
	hosts, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[Host] GetAccountConfig: config.GetAllHostConfig failed: %v", err)
		return nil, err
	}

	slicePtr, err := GetServiceUploadsSlice(hosts, hostname)
	if err != nil {
		logger.Errorf("[Host] GetAccountConfig: GetServiceUploadsSlice failed: %v", err)
		return nil, err
	}
	uploads := *slicePtr
	if len(uploads) == 0 {
		return nil, fmt.Errorf("no %s account configured in host.json", hostname)
	}

	targetTitle := ""
	if len(title) > 0 {
		targetTitle = strings.TrimSpace(title[0])
	}

	if targetTitle != "" {
		for _, u := range uploads {
			if strings.EqualFold(strings.TrimSpace(u.Title), targetTitle) {
				cp := u
				return &cp, nil
			}
		}
		return nil, fmt.Errorf("account %q not found for %s", targetTitle, hostname)
	}

	cp := uploads[0]
	return &cp, nil
}

// AddHostConfig appends a new upload configuration for a specified host service.
func AddHostConfig(hostname string, uploadConf UploadConfig) error {
	hostConfigMu.Lock()
	defer hostConfigMu.Unlock()

	hosts, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[Host] AddHostConfig: config.GetAllHostConfig failed: %v", err)
		return err
	}

	slicePtr, err := GetServiceUploadsSlice(hosts, hostname)
	if err != nil {
		logger.Errorf("[Host] AddHostConfig: GetServiceUploadsSlice failed: %v", err)
		return err
	}
	*slicePtr = append(*slicePtr, uploadConf)

	return config.SaveHostConfig(hosts)
}

// UpdateHostConfig updates an existing upload config matching oldTitle under a given hostname.
func UpdateHostConfig(hostname string, oldTitle string, uploadConf UploadConfig) error {
	hostConfigMu.Lock()
	defer hostConfigMu.Unlock()

	hosts, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[Host] UpdateHostConfig: config.GetAllHostConfig failed: %v", err)
		return err
	}

	slicePtr, err := GetServiceUploadsSlice(hosts, hostname)
	if err != nil {
		logger.Errorf("[Host] UpdateHostConfig: GetServiceUploadsSlice failed: %v", err)
		return err
	}

	uploads := *slicePtr
	idx := findUploadIndex(uploads, oldTitle)
	if idx == -1 {
		return fmt.Errorf("host configuration titled %q not found for %s", oldTitle, hostname)
	}
	uploads[idx] = uploadConf

	config.NotifyHostAccountInvalidated(hostname, oldTitle)
	config.NotifyHostAccountInvalidated(hostname, uploadConf.Title)
	return config.SaveHostConfig(hosts)
}

// findUploadIndex finds the index of an upload matching target title by exact, trimmed, or case-insensitive match.
func findUploadIndex(uploads []UploadConfig, targetTitle string) int {
	trimmed := strings.TrimSpace(targetTitle)
	// Exact or trimmed match
	for i, upload := range uploads {
		if upload.Title == targetTitle || strings.TrimSpace(upload.Title) == trimmed {
			return i
		}
	}
	// Case-insensitive fallback
	for i, upload := range uploads {
		if strings.EqualFold(strings.TrimSpace(upload.Title), trimmed) {
			return i
		}
	}
	return -1
}

// DeleteHostConfig removes a host configuration by title and hostname.
func DeleteHostConfig(hostname string, title string) error {
	hostConfigMu.Lock()
	defer hostConfigMu.Unlock()

	hosts, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[Host] DeleteHostConfig: config.GetAllHostConfig failed: %v", err)
		return err
	}

	slicePtr, err := GetServiceUploadsSlice(hosts, hostname)
	if err != nil {
		logger.Errorf("[Host] DeleteHostConfig: GetServiceUploadsSlice failed: %v", err)
		return err
	}

	uploads := *slicePtr
	idx := findUploadIndex(uploads, title)

	if idx == -1 {
		var candidateTitles []string
		for _, u := range uploads {
			candidateTitles = append(candidateTitles, fmt.Sprintf("%q", u.Title))
		}
		logger.Audit("CONFIG", "delete_host_mismatch", fmt.Sprintf("Host configuration titled %q not found for %s. Available account titles: [%s]", title, hostname, strings.Join(candidateTitles, ", ")))
		return fmt.Errorf("host configuration titled %q not found for %s", title, hostname)
	}

	*slicePtr = append(uploads[:idx], uploads[idx+1:]...)
	logger.Audit("CONFIG", "delete_host", fmt.Sprintf("Deleted host account %q from %s", title, hostname))
	config.NotifyHostAccountInvalidated(hostname, title)
	return config.SaveHostConfig(hosts)
}
