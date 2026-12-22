package config

import (
	"context"
	"time"
)

// FileItem represents a file system entry returned by directory listing.
type FileItem struct {
	Name      string `json:"name"`
	Type      string `json:"type"` // "file" or "folder"
	Date      string `json:"date"`
	Size      int64  `json:"size,omitempty"`
	ItemCount int    `json:"item_count,omitempty"`
}

// AppSettings defines runtime configuration settings loaded from config.toml.
type AppSettings struct {
	// Storage & General
	DownloadPath      string `toml:"DownloadPath" json:"DownloadPath"`
	AutoCreateFolder      bool   `toml:"AutoCreateFolder" json:"AutoCreateFolder"`
	DeleteAfterUpload     bool   `toml:"DeleteAfterUpload" json:"DeleteAfterUpload"`
	DuplicateUploadAction string `toml:"DuplicateUploadAction" json:"DuplicateUploadAction"` // "ask" | "skip" | "upload"
	AuthUsername      string `toml:"AuthUsername,omitempty" json:"AuthUsername,omitempty"` // Legacy fallback; primary credentials live in SQLite auth_credentials
	AuthPassword      string `toml:"AuthPassword,omitempty" json:"AuthPassword,omitempty"` // Legacy fallback; primary password hash lives in SQLite auth_credentials

	// General Server & Network
	ServerHost            string `toml:"ServerHost" json:"ServerHost"`                       // bind host (127.0.0.1 = local only, 0.0.0.0 = public/LAN IP access)
	ServerPort            int    `toml:"ServerPort" json:"ServerPort"`                       // HTTP/WS control plane port (default: 8080)
	Timeout               int    `toml:"Timeout" json:"Timeout"`                             // seconds
	ChunkSize             int `toml:"ChunkSize" json:"ChunkSize"`                         // bytes
	Retry                 int `toml:"Retry" json:"Retry"`                                 // retry limit
	IdleConnTimeout       int `toml:"IdleConnTimeout" json:"IdleConnTimeout"`             // seconds
	ResponseHeaderTimeout int `toml:"ResponseHeaderTimeout" json:"ResponseHeaderTimeout"` // seconds

	// Concurrency & Bandwidth Limits
	MaxActiveDownloads  int   `toml:"MaxActiveDownloads" json:"MaxActiveDownloads"`   // simultaneous download tasks (default: 5)
	MaxActiveUploads    int   `toml:"MaxActiveUploads" json:"MaxActiveUploads"`       // simultaneous host uploads (default: 5)
	GlobalDownloadLimit int64 `toml:"GlobalDownloadLimit" json:"GlobalDownloadLimit"` // bytes/sec, 0 = unlimited
	GlobalUploadLimit   int64 `toml:"GlobalUploadLimit" json:"GlobalUploadLimit"`     // bytes/sec, 0 = unlimited

	// HTTP Engine Settings
	DefaultConnections     int    `toml:"DefaultConnections" json:"DefaultConnections"`         // default parallel connections per task (e.g. 8)
	MaxSegments            int    `toml:"MaxSegments" json:"MaxSegments"`                       // max allowed connections per task (e.g. 32)
	EnableDynamicSplitting bool   `toml:"EnableDynamicSplitting" json:"EnableDynamicSplitting"` // dynamic chunk work-stealing (default: true)
	MinSplitSizeMB         int    `toml:"MinSplitSizeMB" json:"MinSplitSizeMB"`                 // minimum remaining size to split in MB (e.g. 1)
	ChunkBufferSizeKB      int    `toml:"ChunkBufferSizeKB" json:"ChunkBufferSizeKB"`           // buffer size per worker in KB (e.g. 64)
	UserAgent              string `toml:"UserAgent" json:"UserAgent"`                           // custom User-Agent

	// BitTorrent Engine Settings
	EnableBitTorrent   bool   `toml:"EnableBitTorrent" json:"EnableBitTorrent"`     // Enable/Disable BitTorrent engine (default: true)
	TorrentPort        int    `toml:"TorrentPort" json:"TorrentPort"`               // 0 = random dynamic, or custom (e.g. 6881)
	EnableDHT          bool   `toml:"EnableDHT" json:"EnableDHT"`                   // Distributed Hash Table (default: true)
	EnableUTP          bool   `toml:"EnableUTP" json:"EnableUTP"`                   // Micro Transport Protocol uTP (default: false)
	EnablePEX          bool   `toml:"EnablePEX" json:"EnablePEX"`                   // Peer Exchange (default: true)
	EnableUPnP         bool   `toml:"EnableUPnP" json:"EnableUPnP"`                 // UPnP Port Forwarding (default: true)
	MaxPeersPerTorrent int    `toml:"MaxPeersPerTorrent" json:"MaxPeersPerTorrent"` // Established conns per torrent (default: 80)
	AllowSeeding       bool   `toml:"AllowSeeding" json:"AllowSeeding"`             // Allow seeding/uploading (default: true)
	CustomTrackers     string `toml:"CustomTrackers" json:"CustomTrackers"`         // extra newline-separated public trackers
}

// UploadConfig contains credentials and options for an individual upload target.
type UploadConfig struct {
	Title        string `json:"title"`
	APIKey       string `json:"api_key"`
	Username     string `json:"username"`
	Pass         string `json:"pass"`
	Email        string `json:"email,omitempty"`
	RefreshToken string `json:"refresh_token,omitempty"`
	ClientID     string `json:"client_id,omitempty"`
	ClientSecret string `json:"client_secret,omitempty"`
	RootFolderID string `json:"root_folder_id,omitempty"`
	Cookie       string `json:"cookie,omitempty"`
	ShareID      string `json:"share_id,omitempty"`
	SharePwd     string `json:"share_pwd,omitempty"`
	DeviceID     string `json:"device_id,omitempty"`
	TwoFA        string `json:"two_fa,omitempty"`
	Host         string `json:"host,omitempty"`
	Port         int    `json:"port,omitempty"`
	Secure       bool   `json:"secure,omitempty"`
}

// ServiceConfig maps host provider endpoints and associated credential lists.
type ServiceConfig struct {
	UploadURL string         `json:"upload_url"`
	Upload    []UploadConfig `json:"upload"`
}

// HostsConfig holds configurations for all supported remote hosting services.
type HostsConfig struct {
	Doodstream   ServiceConfig `json:"doodstream"`
	Streamtape   ServiceConfig `json:"streamtape"`
	GoogleDrive  ServiceConfig `json:"google_drive"`
	OneDrive     ServiceConfig `json:"onedrive"`
	Dropbox      ServiceConfig `json:"dropbox"`
	CloudflareR2 ServiceConfig `json:"cloudflare_r2"`
	NetStorage   ServiceConfig `json:"netstorage"`
	S3           ServiceConfig `json:"s3"`
	Cloudinary   ServiceConfig `json:"cloudinary"`
	PCloud       ServiceConfig `json:"pcloud"`
	ProtonDrive  ServiceConfig `json:"protondrive"`
	Storj        ServiceConfig `json:"storj"`
	PikPak       ServiceConfig `json:"pikpak"`
	PikPakShare  ServiceConfig `json:"pikpak_share"`
	Mega         ServiceConfig `json:"mega"`
	Terabox      ServiceConfig `json:"terabox"`
	Mixdrop      ServiceConfig `json:"mixdrop"`
	Lulustream   ServiceConfig `json:"lulustream"`
	VOE          ServiceConfig `json:"voe"`
	FTP          ServiceConfig `json:"ftp"`
	Telegram     ServiceConfig `json:"telegram"`
}

// HostUploadProgressFunc receives progress updates during an upload.
type HostUploadProgressFunc func(uploaded int64, total int64, speed float64, percent float64)

// AutoUploadRecord represents a persisted AutoMotion upload task in SQLite.
type AutoUploadRecord struct {
	ID                string     `json:"id"`
	FileName          string     `json:"file_name"`
	FilePath          string     `json:"file_path"`
	FileSize          int64      `json:"file_size"`
	Host              string     `json:"host"`
	AccountTitle      string     `json:"account_title"`
	FolderID          string     `json:"folder_id,omitempty"`
	FolderName        string     `json:"folder_name,omitempty"`
	DeleteAfterUpload bool       `json:"delete_after_upload,omitempty"`
	Status            string     `json:"status"` // "QUEUED", "UPLOADING", "PAUSED", "COMPLETED", "FAILED"
	Uploaded          int64      `json:"uploaded"`
	Total             int64      `json:"total"`
	Speed             float64    `json:"speed"`
	Percent           float64    `json:"percent"`
	VideoURL          string     `json:"video_url,omitempty"`
	FileCode          string     `json:"file_code,omitempty"`
	Error             string     `json:"error,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
	CompletedAt       *time.Time `json:"completed_at,omitempty"`
}

// HostUploadRecord represents a persisted manual host upload task in SQLite.
type HostUploadRecord struct {
	ID           string    `json:"id"`
	Hostname     string    `json:"hostname"`
	AccountTitle string    `json:"account_title,omitempty"`
	Name         string    `json:"name"`
	FilePath     string    `json:"filePath"`
	FolderID     string    `json:"folderID,omitempty"`
	Status       string    `json:"status"` // "QUEUED", "UPLOADING", "PAUSED", "COMPLETED", "FAILED", "CANCELLED"
	Uploaded     int64     `json:"uploaded"`
	Total        int64     `json:"total"`
	Speed        float64   `json:"speed"`
	Percent      float64   `json:"percent"`
	ResultJSON   string    `json:"result_json,omitempty"`
	Error        string    `json:"error,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// PaginationMeta holds cursor/page metadata for remote host listings.
type PaginationMeta struct {
	NextToken string `json:"next_token,omitempty"`
	HasMore   bool   `json:"has_more"`
	Total     int    `json:"total"`
}

// PaginatedList is the standardized `{ "pagination": {...}, "list": [...] }` envelope
// returned by host drivers and normalized remote listing APIs.
type PaginatedList struct {
	Pagination PaginationMeta `json:"pagination"`
	List       any            `json:"list"`
}

// NewPaginatedList builds a standardized PaginatedList envelope.
func NewPaginatedList(list any, total int, nextToken string, hasMore bool) *PaginatedList {
	if nextToken != "" {
		hasMore = true
	}
	return &PaginatedList{
		Pagination: PaginationMeta{
			NextToken: nextToken,
			HasMore:   hasMore,
			Total:     total,
		},
		List: list,
	}
}

// HostFileManager defines operations for interacting with remote host providers.
type HostFileManager interface {
	GetFiles(folderID string) (any, error)
	GetFolders(folderID string) (any, error)
	DeleteFile(fileID string) error
	DeleteFolder(folderID string) error
	RenameFile(fileID string, newName string) error
	RenameFolder(folderID string, newName string) error
	UploadFile(filename string, file []byte) (any, error)
	UploadFileFromFile(filePath string, folderID string, progressFn HostUploadProgressFunc) (any, error)
	CreateFolder(parentID string, name string) error
}

// HostUploader defines context-aware streaming upload capability.
type HostUploader interface {
	UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn HostUploadProgressFunc) (any, error)
}

// HostDriver unifies file management and context-aware streaming upload.
type HostDriver interface {
	HostFileManager
	HostUploader
}
