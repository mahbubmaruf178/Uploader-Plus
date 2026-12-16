package host_regiester

import (
	"uploaderplus/pkg/driver/dropbox"
	googledrive "uploaderplus/pkg/driver/google_drive"
	"uploaderplus/pkg/driver/mega"
	"uploaderplus/pkg/driver/onedrive"
	"uploaderplus/pkg/driver/pcloud"
	"uploaderplus/pkg/driver/pikpak"
	"uploaderplus/pkg/driver/protondrive"
	"uploaderplus/pkg/driver/terabox"
)

func registerCloudDrives() {
	RegisterDriver(googleDriveDriverInfo())
	RegisterDriver(oneDriveDriverInfo())
	RegisterDriver(dropboxDriverInfo())
	RegisterDriver(pcloudDriverInfo())
	RegisterDriver(protonDriveDriverInfo())
	RegisterDriver(pikpakDriverInfo())
	RegisterDriver(pikpakShareDriverInfo())
	RegisterDriver(megaDriverInfo())
	RegisterDriver(teraboxDriverInfo())
}

func googleDriveDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}

func oneDriveDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}

func dropboxDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}

func pcloudDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}

func protonDriveDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}

func pikpakDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}

func pikpakShareDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}

func megaDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}

func teraboxDriverInfo() DriverInfo {
	return DriverInfo{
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
	}
}
