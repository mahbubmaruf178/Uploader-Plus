package host_regiester

import "uploaderplus/internal/config"

// Type aliases re-exported from config for convenience.
type UploadConfig = config.UploadConfig
type ServiceConfig = config.ServiceConfig
type HostsConfig = config.HostsConfig
type HostUploadProgressFunc = config.HostUploadProgressFunc
type AutoUploadRecord = config.AutoUploadRecord
type HostUploadRecord = config.HostUploadRecord
type HostFileManager = config.HostFileManager
type HostUploader = config.HostUploader
type HostDriver = config.HostDriver
type PaginationMeta = config.PaginationMeta
type PaginatedList = config.PaginatedList

// FieldSpec describes an account configuration form field rendered dynamically by the frontend.
type FieldSpec struct {
	Key         string `json:"key"`
	Label       string `json:"label"`
	Placeholder string `json:"placeholder,omitempty"`
	Type        string `json:"type,omitempty"`
	Required    bool   `json:"required,omitempty"`
	Mono        bool   `json:"mono,omitempty"`
	Col         string `json:"col,omitempty"`
}

// DriverInfo describes a registered host storage backend modeled after rclone's fs.RegInfo.
// It serves as the single source of truth for both backend routing and frontend UI metadata.
type DriverInfo struct {
	Name        string      `json:"id"`
	DisplayName string      `json:"display_name"`
	OptionLabel string      `json:"option_label,omitempty"`
	ShortLabel  string      `json:"short_label"`
	Category    string      `json:"category"`
	AccentColor string      `json:"accent_color"`
	UploadURL   string      `json:"upload_url,omitempty"`
	HasOAuth    bool        `json:"has_oauth,omitempty"`
	OAuthTitle  string      `json:"oauth_title,omitempty"`
	Aliases     []string    `json:"aliases,omitempty"`
	Description string      `json:"description,omitempty"`
	Fields      []FieldSpec `json:"fields,omitempty"`

	NewDriver     func(cfg UploadConfig) HostDriver                                                     `json:"-"`
	NewManager    func(cfg UploadConfig) any                                                            `json:"-"`
	ListFiles     func(cfg UploadConfig, folderID string, noCache bool) (any, error)                    `json:"-"`
	ListFilesPage func(cfg UploadConfig, folderID string, pageToken string, noCache bool) (any, error)  `json:"-"`
}
