package host_regiester

import (
	"fmt"
	"strings"

	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
	"uploaderplus/pkg/driver/cloudinary"
	"uploaderplus/pkg/driver/doodstream"
	"uploaderplus/pkg/driver/dropbox"
	"uploaderplus/pkg/driver/ftp"
	googledrive "uploaderplus/pkg/driver/google_drive"
	"uploaderplus/pkg/driver/lulustream"
	"uploaderplus/pkg/driver/mega"
	"uploaderplus/pkg/driver/mixdrop"
	"uploaderplus/pkg/driver/netstorage"
	"uploaderplus/pkg/driver/onedrive"
	"uploaderplus/pkg/driver/pcloud"
	"uploaderplus/pkg/driver/pikpak"
	"uploaderplus/pkg/driver/protondrive"
	"uploaderplus/pkg/driver/s3"
	"uploaderplus/pkg/driver/storj"
	"uploaderplus/pkg/driver/streamtape"
	"uploaderplus/pkg/driver/telegram"
	"uploaderplus/pkg/driver/terabox"
	"uploaderplus/pkg/driver/voe"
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
	RegisterDriver(DriverInfo{
		Name:        "doodstream",
		DisplayName: "Doodstream",
		OptionLabel: "Doodstream",
		ShortLabel:  "DOOD",
		Category:    "video",
		AccentColor: "purple",
		UploadURL:   "https://doodapi.co/api",
		Aliases:     []string{"dood"},
		Fields: []FieldSpec{
			{Key: "api_key", Label: "API Key", Placeholder: "Enter Doodstream API Key", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return doodstream.NewDoodstreamManager(cfg.APIKey)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			if strings.TrimSpace(cfg.APIKey) == "" {
				return nil, fmt.Errorf("No Doodstream API key configured in host.json")
			}
			return doodstream.GetDoodstreamFiles(cfg.APIKey, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "streamtape",
		DisplayName: "Streamtape",
		OptionLabel: "Streamtape",
		ShortLabel:  "ST",
		Category:    "video",
		AccentColor: "cyan",
		UploadURL:   "https://streamtape.com/upload",
		Fields: []FieldSpec{
			{Key: "username", Label: "Login ID", Placeholder: "Enter Streamtape Login ID", Required: true},
			{Key: "api_key", Label: "API Key", Placeholder: "Enter Streamtape API Key", Type: "password", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			apiKey := cfg.APIKey
			if apiKey == "" {
				apiKey = cfg.Pass
			}
			return streamtape.NewStreamtapeManager(cfg.Username, apiKey)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			apiKey := strings.TrimSpace(cfg.Pass)
			if apiKey == "" {
				apiKey = strings.TrimSpace(cfg.APIKey)
			}
			return streamtape.GetStreamtapeFiles(cfg.Username, apiKey, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "google_drive",
		DisplayName: "Google Drive",
		OptionLabel: "Google Drive",
		ShortLabel:  "GD",
		Category:    "cloud",
		AccentColor: "emerald",
		UploadURL:   "https://www.googleapis.com/upload/drive/v3",
		HasOAuth:    true,
		OAuthTitle:  "Google Cloud Console",
		Aliases:     []string{"googledrive"},
		Fields: []FieldSpec{
			{Key: "client_id", Label: "Client ID (Optional)", Placeholder: "Leave blank to use default credentials", Mono: true},
			{Key: "client_secret", Label: "Client Secret (Optional)", Placeholder: "Leave blank to use default credentials", Type: "password", Mono: true},
			{Key: "refresh_token", Label: "Refresh Token", Placeholder: "Captured automatically via OAuth or paste here", Type: "password", Mono: true},
			{Key: "root_folder_id", Label: "Root Folder ID (Optional)", Placeholder: "root (default) or folder ID"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return googledrive.NewGoogleDriveManager(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return googledrive.GetGoogleDriveFiles(cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return googledrive.GetGoogleDriveFilesPage(cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "onedrive",
		DisplayName: "Microsoft OneDrive",
		OptionLabel: "Microsoft OneDrive",
		ShortLabel:  "OD",
		Category:    "cloud",
		AccentColor: "sky",
		UploadURL:   "https://graph.microsoft.com/v1.0",
		HasOAuth:    true,
		OAuthTitle:  "Azure Portal",
		Aliases:     []string{"one_drive"},
		Fields: []FieldSpec{
			{Key: "client_id", Label: "Application (Client) ID (Optional)", Placeholder: "Leave blank to use default credentials", Mono: true},
			{Key: "client_secret", Label: "Client Secret (Optional)", Placeholder: "Leave blank to use default credentials", Type: "password", Mono: true},
			{Key: "refresh_token", Label: "Refresh Token", Placeholder: "Captured automatically via OAuth or paste here", Type: "password", Mono: true},
			{Key: "root_folder_id", Label: "Root Folder Path / ID (Optional)", Placeholder: "/ (default)"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return onedrive.NewOneDriveManager(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return onedrive.GetOneDriveFiles(cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return onedrive.GetOneDriveFilesPage(cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "dropbox",
		DisplayName: "Dropbox",
		OptionLabel: "Dropbox",
		ShortLabel:  "DBX",
		Category:    "cloud",
		AccentColor: "blue",
		UploadURL:   "https://content.dropboxapi.com/2/files",
		HasOAuth:    true,
		OAuthTitle:  "Dropbox App Console",
		Fields: []FieldSpec{
			{Key: "client_id", Label: "App Key / Client ID (Optional)", Placeholder: "Leave blank to use default credentials", Mono: true},
			{Key: "client_secret", Label: "App Secret (Optional)", Placeholder: "Leave blank to use default credentials", Type: "password", Mono: true},
			{Key: "refresh_token", Label: "Refresh Token", Placeholder: "Captured automatically via OAuth or paste here", Type: "password", Mono: true},
			{Key: "root_folder_id", Label: "Root Folder Path (Optional)", Placeholder: "/ (default)"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return dropbox.NewDropboxManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return dropbox.GetDropboxFilesWithCache(&cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return dropbox.GetDropboxFilesPage(&cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "cloudflare_r2",
		DisplayName: "Cloudflare R2",
		OptionLabel: "Cloudflare R2 (S3)",
		ShortLabel:  "R2",
		Category:    "object",
		AccentColor: "orange",
		UploadURL:   "https://r2.cloudflarestorage.com",
		Aliases:     []string{"r2", "s3_r2"},
		Fields: []FieldSpec{
			{Key: "host", Label: "R2 Endpoint URL / Account ID", Placeholder: "https://<account_id>.r2.cloudflarestorage.com", Required: true, Mono: true},
			{Key: "api_key", Label: "R2 Access Key ID", Placeholder: "Enter Access Key ID", Required: true, Mono: true},
			{Key: "pass", Label: "R2 Secret Access Key", Placeholder: "Enter Secret Access Key", Type: "password", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "R2 Bucket Name", Placeholder: "Enter Bucket Name", Required: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return cloudflarer2.NewCloudflareR2Manager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return cloudflarer2.GetCloudflareR2FilesWithCache(&cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return cloudflarer2.GetCloudflareR2FilesPage(&cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "netstorage",
		DisplayName: "Akamai NetStorage",
		OptionLabel: "Akamai NetStorage",
		ShortLabel:  "NS",
		Category:    "object",
		AccentColor: "teal",
		UploadURL:   "https://akamaihd.net",
		Aliases:     []string{"akamai", "akamai_netstorage"},
		Fields: []FieldSpec{
			{Key: "host", Label: "NetStorage Host", Placeholder: "e.g. xxx-nsu.akamaihd.net", Required: true, Mono: true},
			{Key: "api_key", Label: "Key Name", Placeholder: "Enter NetStorage Key Name", Required: true},
			{Key: "pass", Label: "Key Secret", Placeholder: "Enter Key Secret", Type: "password", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "CP Code / Root Path", Placeholder: "e.g. /123456/path", Required: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return netstorage.NewNetStorageManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return netstorage.GetNetStorageFiles(&cfg, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "s3",
		DisplayName: "Amazon S3 & Compatible",
		OptionLabel: "Amazon S3 & S3-Compatible (33 Providers)",
		ShortLabel:  "S3",
		Category:    "object",
		AccentColor: "amber",
		UploadURL:   "https://s3.amazonaws.com",
		Aliases:     []string{"aws_s3", "s3_compatible"},
		Description: "Supports 33 S3-compatible providers including Amazon S3, IDrive e2, Cloudflare R2, MinIO, Wasabi, DigitalOcean, GCS S3, Scaleway, Storj, Huawei OBS, Alibaba, Tencent, China Mobile, Qiniu, and more.",
		Fields: []FieldSpec{
			{Key: "api_key", Label: "Access Key ID", Placeholder: "Enter Access Key ID", Required: true, Mono: true},
			{Key: "pass", Label: "Secret Access Key", Placeholder: "Enter Secret Access Key", Type: "password", Required: true, Mono: true},
			{Key: "host", Label: "Endpoint URL", Placeholder: "https://s3.amazonaws.com or provider endpoint", Required: false, Mono: true},
			{Key: "two_fa", Label: "Location Constraint / Region", Placeholder: "e.g. us-east-1 (required for China Mobile & Qiniu)", Required: false, Mono: true},
			{Key: "root_folder_id", Label: "Bucket Name / Prefix (Optional)", Placeholder: "Leave blank to list all buckets, or enter bucket/prefix"},
			{Key: "secure", Label: "Use SSL / TLS (HTTPS)", Type: "checkbox"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return s3.NewS3Manager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return s3.GetS3Files(&cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return s3.GetS3FilesPage(&cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "cloudinary",
		DisplayName: "Cloudinary",
		OptionLabel: "Cloudinary",
		ShortLabel:  "CLD",
		Category:    "object",
		AccentColor: "violet",
		UploadURL:   "https://api.cloudinary.com/v1_1",
		Fields: []FieldSpec{
			{Key: "host", Label: "Cloud Name", Placeholder: "Enter Cloud Name", Required: true},
			{Key: "api_key", Label: "API Key", Placeholder: "Enter API Key", Required: true, Mono: true},
			{Key: "pass", Label: "API Secret", Placeholder: "Enter API Secret", Type: "password", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "Upload Preset / Folder (Optional)", Placeholder: "Leave blank or enter folder/preset"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return cloudinary.NewCloudinaryManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return cloudinary.GetCloudinaryFiles(&cfg, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "pcloud",
		DisplayName: "pCloud",
		OptionLabel: "pCloud",
		ShortLabel:  "PC",
		Category:    "cloud",
		AccentColor: "cyan",
		UploadURL:   "https://api.pcloud.com",
		HasOAuth:    true,
		OAuthTitle:  "pCloud App Console",
		Fields: []FieldSpec{
			{Key: "username", Label: "Email / Username", Placeholder: "Enter pCloud Email"},
			{Key: "pass", Label: "Password", Placeholder: "Enter pCloud Password", Type: "password"},
			{Key: "refresh_token", Label: "OAuth Access Token (or authorize above)", Placeholder: "Captured via OAuth or paste token here", Type: "password", Mono: true},
			{Key: "root_folder_id", Label: "Root Folder ID (Optional)", Placeholder: "0 (default) or folder ID"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return pcloud.NewPCloudManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return pcloud.GetPCloudFiles(&cfg, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "protondrive",
		DisplayName: "Proton Drive",
		OptionLabel: "Proton Drive",
		ShortLabel:  "PD",
		Category:    "cloud",
		AccentColor: "fuchsia",
		UploadURL:   "https://drive.proton.me/api",
		Aliases:     []string{"proton_drive", "proton"},
		Fields: []FieldSpec{
			{Key: "username", Label: "Proton Email / Username", Placeholder: "e.g. you@proton.me", Required: true},
			{Key: "pass", Label: "Password", Placeholder: "Enter Proton account password", Type: "password", Required: true},
			{Key: "two_fa", Label: "2FA Code or TOTP Secret (Optional)", Placeholder: "6-digit authenticator code or Base32 secret (blank if no 2FA)", Type: "password"},
			{Key: "share_pwd", Label: "Mailbox Password (Optional — 2-Password Mode only)", Placeholder: "Leave blank for standard single-password Proton accounts", Type: "password"},
			{Key: "root_folder_id", Label: "Root Folder Link ID (Optional)", Placeholder: "Leave blank for My Files root"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return protondrive.NewProtonDriveManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return protondrive.GetProtonDriveFiles(&cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return protondrive.GetProtonDriveFilesPage(&cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "storj",
		DisplayName: "Storj DCS",
		OptionLabel: "Storj DCS (S3 Gateway)",
		ShortLabel:  "STJ",
		Category:    "object",
		AccentColor: "blue",
		UploadURL:   "https://gateway.storjshare.io",
		Aliases:     []string{"storj_dcs"},
		Fields: []FieldSpec{
			{Key: "host", Label: "Storj S3 Gateway Endpoint", Placeholder: "https://gateway.storjshare.io", Required: true, Mono: true},
			{Key: "api_key", Label: "Access Key", Placeholder: "Enter Storj Access Key", Required: true, Mono: true},
			{Key: "pass", Label: "Secret Key", Placeholder: "Enter Storj Secret Key", Type: "password", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "Bucket Name", Placeholder: "Enter Bucket Name", Required: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return storj.NewStorjManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return storj.GetStorjFiles(&cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return storj.GetStorjFilesPage(&cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "pikpak",
		DisplayName: "PikPak",
		OptionLabel: "PikPak",
		ShortLabel:  "PP",
		Category:    "cloud",
		AccentColor: "indigo",
		UploadURL:   "https://api-drive.mypikpak.com/drive/v1/files",
		Fields: []FieldSpec{
			{Key: "refresh_token", Label: "Personal Access Token (PAT) / Refresh Token (Recommended)", Placeholder: "Paste PikPak Personal Access Token (eyJ...) from Settings -> Connected Apps", Type: "password", Mono: true},
			{Key: "username", Label: "Phone / Email (Optional if using PAT / Token)", Placeholder: "Enter PikPak login account"},
			{Key: "pass", Label: "Password (Optional if using PAT / Token)", Placeholder: "Enter PikPak password", Type: "password"},
			{Key: "device_id", Label: "Device ID (Optional)", Placeholder: "Leave blank to auto-generate", Mono: true},
			{Key: "root_folder_id", Label: "Parent Folder ID (Optional)", Placeholder: "Leave blank for root"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return pikpak.NewPikPakManager(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return pikpak.GetPikPakFiles(cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return pikpak.GetPikPakFilesPage(cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "pikpak_share",
		DisplayName: "PikPak Share",
		OptionLabel: "PikPak Share",
		ShortLabel:  "PK",
		Category:    "cloud",
		AccentColor: "blue",
		UploadURL:   "https://api-drive.mypikpak.com/drive/v1",
		Fields: []FieldSpec{
			{Key: "share_id", Label: "Share ID / Code", Placeholder: "Enter PikPak Share ID", Required: true, Mono: true},
			{Key: "share_pwd", Label: "Share Password / Code (Optional)", Placeholder: "Leave blank if not protected", Type: "password"},
			{Key: "root_folder_id", Label: "Subfolder Path / ID (Optional)", Placeholder: "Leave blank for root"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return pikpak.NewPikPakShareManager(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return pikpak.GetPikPakShareFiles(cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return pikpak.GetPikPakShareFilesPage(cfg, folderID, pageToken, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "mega",
		DisplayName: "MEGA",
		OptionLabel: "MEGA",
		ShortLabel:  "MEGA",
		Category:    "cloud",
		AccentColor: "rose",
		UploadURL:   "https://g.api.mega.co.nz/cs",
		Aliases:     []string{"mega_nz"},
		Fields: []FieldSpec{
			{Key: "email", Label: "MEGA Email", Placeholder: "Enter MEGA account email", Required: true},
			{Key: "pass", Label: "Password", Placeholder: "Enter MEGA password", Type: "password", Required: true},
			{Key: "root_folder_id", Label: "Root Folder Path / Node ID (Optional)", Placeholder: "/ (default)"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return mega.NewMegaManager(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return mega.GetMegaFiles(cfg, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "terabox",
		DisplayName: "TeraBox",
		OptionLabel: "TeraBox",
		ShortLabel:  "TB",
		Category:    "cloud",
		AccentColor: "amber",
		UploadURL:   "https://www.terabox.com/api",
		Fields: []FieldSpec{
			{Key: "cookie", Label: "NDUS / Cookie", Placeholder: "Enter ndus=... cookie value", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "Root Folder Path (Optional)", Placeholder: "/ (default)"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return terabox.NewTeraboxManager(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return terabox.GetTeraboxFiles(cfg, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "mixdrop",
		DisplayName: "MixDrop",
		OptionLabel: "MixDrop",
		ShortLabel:  "MD",
		Category:    "video",
		AccentColor: "blue",
		UploadURL:   "https://ul.mixdrop.ag/api",
		Aliases:     []string{"mixdrop_ag", "mixdrop_co"},
		Fields: []FieldSpec{
			{Key: "email", Label: "MixDrop Email / Username", Placeholder: "Enter MixDrop Email", Required: true},
			{Key: "api_key", Label: "MixDrop API Key", Placeholder: "Enter MixDrop API Key", Type: "password", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return mixdrop.NewMixdropManagerFromConfig(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			email := strings.TrimSpace(cfg.Email)
			if email == "" {
				email = strings.TrimSpace(cfg.Username)
			}
			return mixdrop.GetMixdropFiles(email, cfg.APIKey, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "lulustream",
		DisplayName: "LuluStream",
		OptionLabel: "LuluStream",
		ShortLabel:  "LULU",
		Category:    "video",
		AccentColor: "pink",
		UploadURL:   "https://api.lulustream.com/api",
		Aliases:     []string{"lulu_stream", "lulu"},
		Fields: []FieldSpec{
			{Key: "api_key", Label: "LuluStream API Key", Placeholder: "Enter LuluStream API Key", Type: "password", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return lulustream.NewLulustreamManagerFromConfig(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			apiKey := strings.TrimSpace(cfg.APIKey)
			if apiKey == "" {
				apiKey = strings.TrimSpace(cfg.Pass)
			}
			return lulustream.GetLulustreamFiles(apiKey, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "voe",
		DisplayName: "VOE",
		OptionLabel: "VOE (voe.sx)",
		ShortLabel:  "VOE",
		Category:    "video",
		AccentColor: "amber",
		UploadURL:   "https://voe.sx/api",
		Aliases:     []string{"voe_sx", "voesx"},
		Fields: []FieldSpec{
			{Key: "api_key", Label: "VOE API Key", Placeholder: "Enter VOE.sx API Key", Type: "password", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return voe.NewVOEManagerFromConfig(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			apiKey := strings.TrimSpace(cfg.APIKey)
			if apiKey == "" {
				apiKey = strings.TrimSpace(cfg.Pass)
			}
			return voe.GetVOEFiles(apiKey, folderID, noCache)
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "ftp",
		DisplayName: "FTP / FTPS",
		OptionLabel: "FTP / FTPS (Universal FTP Driver)",
		ShortLabel:  "FTP",
		Category:    "protocol",
		AccentColor: "indigo",
		UploadURL:   "ftp://ftp.lulustream.com",
		Aliases:     []string{"ftps"},
		Fields: []FieldSpec{
			{Key: "host", Label: "FTP Host / Server", Placeholder: "e.g. ftp.example.com", Required: true, Mono: true, Col: "host"},
			{Key: "port", Label: "Port", Placeholder: "21", Type: "number", Required: true, Mono: true, Col: "port"},
			{Key: "username", Label: "FTP Username", Placeholder: "Enter FTP username", Required: true},
			{Key: "pass", Label: "FTP Password", Placeholder: "Enter FTP password", Type: "password", Required: true},
			{Key: "root_folder_id", Label: "Remote Directory / Path (Optional)", Placeholder: "/ (leave blank for root)", Mono: true},
			{Key: "secure", Label: "Explicit FTPS (TLS / SSL Encryption)", Type: "checkbox"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return ftp.NewFTPManagerFromConfig(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, _ bool) (any, error) {
			mgr := ftp.NewFTPManagerFromConfig(cfg)
			rawFiles, err := mgr.GetFiles(folderID)
			if err != nil {
				return nil, err
			}
			rawFolders, _ := mgr.GetFolders(folderID)
			var filesList any = rawFiles
			if p, ok := rawFiles.(*PaginatedList); ok {
				filesList = p.List
			}
			var foldersList any = rawFolders
			if p, ok := rawFolders.(*PaginatedList); ok {
				foldersList = p.List
			}
			return map[string]any{
				"status": 200,
				"result": map[string]any{
					"files":   filesList,
					"folders": foldersList,
				},
				"files":   filesList,
				"folders": foldersList,
			}, nil
		},
	})

	RegisterDriver(DriverInfo{
		Name:        "telegram",
		DisplayName: "Telegram",
		OptionLabel: "Telegram (MTProto Cloud)",
		ShortLabel:  "TG",
		Category:    "cloud",
		AccentColor: "sky",
		UploadURL:   "mtproto://telegram",
		Aliases:     []string{"tg", "telegram_mtproto"},
		Description: "Use Telegram Saved Messages or a private channel as unlimited cloud storage (up to 2 GB per file, 4 GB with Telegram Premium).",
		Fields: []FieldSpec{
			{Key: "client_id", Label: "API ID (from my.telegram.org)", Placeholder: "e.g. 12345678", Required: true, Mono: true},
			{Key: "client_secret", Label: "API Hash (from my.telegram.org)", Placeholder: "32-character hex API Hash", Type: "password", Required: true, Mono: true},
			{Key: "username", Label: "Phone Number (International Format)", Placeholder: "e.g. +14155552671", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "Target Chat / Channel (Optional)", Placeholder: "me (Saved Messages) or -1001234567890 / @channel", Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return telegram.NewTelegramManager(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return telegram.GetTelegramFiles(cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return telegram.GetTelegramFilesPage(cfg, folderID, pageToken, noCache)
		},
	})
}
