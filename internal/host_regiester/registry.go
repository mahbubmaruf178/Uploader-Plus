package host_regiester

import (
	"fmt"
	"strings"

	"uploaderplus/pkg/logger"
)

var (
	driverRegistry = make(map[string]DriverInfo)
	driverOrder    = make([]string, 0, 24)
)

// RegisterDriver registers a backend driver into the central registry.
func RegisterDriver(info DriverInfo) {
	canonical := strings.ToLower(strings.TrimSpace(info.Name))
	if canonical == "" {
		return
	}
	info.Name = canonical

	if info.DisplayName == "" {
		info.DisplayName = canonical
	}
	if info.ShortLabel == "" {
		upper := strings.ToUpper(strings.ReplaceAll(canonical, "_", ""))
		if len(upper) > 4 {
			upper = upper[:4]
		}
		info.ShortLabel = upper
	}
	if info.AccentColor == "" {
		info.AccentColor = "indigo"
	}

	if info.NewDriver == nil && info.NewManager != nil {
		mgrFn := info.NewManager
		info.NewDriver = func(cfg UploadConfig) HostDriver {
			if d, ok := mgrFn(cfg).(HostDriver); ok {
				return d
			}
			return nil
		}
	} else if info.NewDriver != nil && info.NewManager == nil {
		driverFn := info.NewDriver
		info.NewManager = func(cfg UploadConfig) any {
			return driverFn(cfg)
		}
	}

	if _, exists := driverRegistry[canonical]; !exists {
		driverOrder = append(driverOrder, canonical)
	}
	driverRegistry[canonical] = info
	for _, alias := range info.Aliases {
		normAlias := strings.ToLower(strings.TrimSpace(alias))
		if normAlias != "" && normAlias != canonical {
			driverRegistry[normAlias] = info
		}
	}
}

// CanonicalHostID resolves any hostname or alias to its canonical registered driver ID.
func CanonicalHostID(hostname string) string {
	norm := strings.ToLower(strings.TrimSpace(hostname))
	if info, ok := driverRegistry[norm]; ok {
		return info.Name
	}
	return norm
}

// ListDrivers returns all registered drivers in deterministic registration order.
func ListDrivers() []DriverInfo {
	out := make([]DriverInfo, 0, len(driverOrder))
	for _, id := range driverOrder {
		if info, ok := driverRegistry[id]; ok {
			out = append(out, info)
		}
	}
	return out
}

// GetDriverInfo retrieves registry metadata for a given hostname or alias.
func GetDriverInfo(hostname string) (DriverInfo, bool) {
	norm := strings.ToLower(strings.TrimSpace(hostname))
	info, ok := driverRegistry[norm]
	return info, ok
}

// ResolveHostDriver finds the driver implementation and account configuration for the given host and title.
func ResolveHostDriver(hostname string, title ...string) (HostDriver, *UploadConfig, error) {
	norm := strings.ToLower(strings.TrimSpace(hostname))
	info, ok := driverRegistry[norm]
	if !ok {
		return nil, nil, fmt.Errorf("unsupported host provider: %s", hostname)
	}

	cfg, err := GetAccountConfig(info.Name, title...)
	if err != nil {
		logger.Errorf("[Host] ResolveHostDriver: GetAccountConfig failed: %v", err)
		return nil, nil, err
	}

	if info.NewDriver == nil {
		if info.NewManager != nil {
			if d, ok := info.NewManager(*cfg).(HostDriver); ok {
				return d, cfg, nil
			}
		}
		return nil, cfg, fmt.Errorf("driver %s does not implement HostDriver", hostname)
	}

	driver := info.NewDriver(*cfg)
	if driver == nil {
		return nil, cfg, fmt.Errorf("failed to instantiate driver for %s", hostname)
	}
	return driver, cfg, nil
}

// GetHostDriver instantiates a HostDriver directly from a given UploadConfig.
func GetHostDriver(hostname string, cfg UploadConfig) (HostDriver, error) {
	norm := strings.ToLower(strings.TrimSpace(hostname))
	info, ok := driverRegistry[norm]
	if !ok {
		return nil, fmt.Errorf("unsupported host provider: %s", hostname)
	}
	if info.NewDriver == nil {
		if info.NewManager != nil {
			if d, ok := info.NewManager(cfg).(HostDriver); ok {
				return d, nil
			}
		}
		return nil, fmt.Errorf("driver %s does not implement HostDriver", hostname)
	}
	driver := info.NewDriver(cfg)
	if driver == nil {
		return nil, fmt.Errorf("failed to instantiate driver for %s", hostname)
	}
	return driver, nil
}

// ListHostFiles lists files/folders for any registered driver (page 1, cached when !noCache).
func ListHostFiles(hostname, title, folderID string, noCache bool) (any, error) {
	return ListHostFilesPage(hostname, title, folderID, "", noCache)
}

// ListHostFilesPage lists a single page of files/folders for any registered driver.
// Drivers that support upstream cursor pagination use ListFilesPage; single-shot drivers fall back to ListFiles.
func ListHostFilesPage(hostname, title, folderID, pageToken string, noCache bool) (any, error) {
	info, ok := GetDriverInfo(hostname)
	if !ok {
		return nil, fmt.Errorf("unsupported host provider: %s", hostname)
	}
	cfg, err := GetAccountConfig(info.Name, title)
	if err != nil {
		return nil, err
	}
	if info.ListFilesPage != nil {
		return info.ListFilesPage(*cfg, folderID, pageToken, noCache)
	}
	if info.ListFiles != nil {
		return info.ListFiles(*cfg, folderID, noCache)
	}
	return nil, fmt.Errorf("driver %s does not support file listing", info.Name)
}

func init() {
	registerVideoHosts()
	registerCloudDrives()
	registerS3Providers()
	registerFTPAndMisc()

	// Preserve exact deterministic registration order across categories.
	driverOrder = []string{
		"doodstream",
		"streamtape",
		"google_drive",
		"onedrive",
		"dropbox",
		"cloudflare_r2",
		"netstorage",
		"s3",
		"cloudinary",
		"pcloud",
		"protondrive",
		"storj",
		"pikpak",
		"pikpak_share",
		"mega",
		"terabox",
		"mixdrop",
		"lulustream",
		"voe",
		"ftp",
		"telegram",
	}
}
