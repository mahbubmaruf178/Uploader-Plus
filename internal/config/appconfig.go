package config

import (
	"fmt"
	"os"
	"strings"
	"sync"

	"github.com/pelletier/go-toml/v2"
	"uploaderplus/pkg/logger"
)

var (
	appConfigPath = DefaultAppConfigPath
	appConfig     *AppSettings
	appConfigMu   sync.RWMutex
)

const (
	DuplicateUploadAsk    = "ask"
	DuplicateUploadSkip   = "skip"
	DuplicateUploadAlways = "upload"
)

// NormalizeDuplicateUploadAction normalizes the duplicate upload policy to ask, skip, or upload.
func NormalizeDuplicateUploadAction(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case DuplicateUploadSkip:
		return DuplicateUploadSkip
	case DuplicateUploadAlways:
		return DuplicateUploadAlways
	default:
		return DuplicateUploadAsk
	}
}

// GetDuplicateUploadAction returns the active normalized duplicate upload policy from app config.
func GetDuplicateUploadAction() string {
	cfg, err := GetAppConfig()
	if err != nil || cfg == nil {
		return DuplicateUploadAsk
	}
	return NormalizeDuplicateUploadAction(cfg.DuplicateUploadAction)
}

// GetDefaultAppConfig returns recommended factory default settings.
func GetDefaultAppConfig() AppSettings {
	return AppSettings{
		DownloadPath:           DefaultDownloadSubDir,
		AutoCreateFolder:       false,
		DeleteAfterUpload:      false,
		DuplicateUploadAction:  DuplicateUploadAsk,
		ServerHost:             "127.0.0.1",
		ServerPort:             8080,
		Timeout:                30,
		ChunkSize:              32 * 1024 * 1024,
		Retry:                  5,
		IdleConnTimeout:        90,
		ResponseHeaderTimeout:  15,
		MaxActiveDownloads:     5,
		MaxActiveUploads:       5,
		GlobalDownloadLimit:    0,
		GlobalUploadLimit:      0,
		DefaultConnections:     8,
		MaxSegments:            32,
		EnableDynamicSplitting: true,
		MinSplitSizeMB:         1,
		ChunkBufferSizeKB:      64,
		UserAgent:              "UploaderPlus/2.0",
		EnableBitTorrent:       true,
		TorrentPort:            0,
		EnableDHT:              false,
		EnableUTP:              false,
		EnablePEX:              true,
		EnableUPnP:             true,
		MaxPeersPerTorrent:     80,
		AllowSeeding:           true,
		CustomTrackers:         "",
	}
}

// EnsureAppDefaults populates any missing or zero-value fields with recommended defaults.
func EnsureAppDefaults(settings *AppSettings) {
	if settings == nil {
		return
	}
	def := GetDefaultAppConfig()
	if strings.TrimSpace(settings.DownloadPath) == "" {
		settings.DownloadPath = def.DownloadPath
	}
	settings.DuplicateUploadAction = NormalizeDuplicateUploadAction(settings.DuplicateUploadAction)
	if strings.TrimSpace(settings.ServerHost) == "" {
		settings.ServerHost = def.ServerHost
	}
	if settings.ServerPort <= 0 || settings.ServerPort > 65535 {
		settings.ServerPort = def.ServerPort
	}
	if settings.Timeout <= 0 {
		settings.Timeout = def.Timeout
	}
	if settings.ChunkSize <= 0 {
		settings.ChunkSize = def.ChunkSize
	}
	if settings.Retry <= 0 {
		settings.Retry = def.Retry
	}
	if settings.IdleConnTimeout <= 0 {
		settings.IdleConnTimeout = def.IdleConnTimeout
	}
	if settings.ResponseHeaderTimeout <= 0 {
		settings.ResponseHeaderTimeout = def.ResponseHeaderTimeout
	}
	if settings.MaxActiveDownloads <= 0 {
		settings.MaxActiveDownloads = def.MaxActiveDownloads
	}
	if settings.MaxActiveUploads <= 0 {
		settings.MaxActiveUploads = def.MaxActiveUploads
	}
	if settings.DefaultConnections <= 0 {
		settings.DefaultConnections = def.DefaultConnections
	}
	if settings.MaxSegments <= 0 {
		settings.MaxSegments = def.MaxSegments
	}
	if settings.MinSplitSizeMB <= 0 {
		settings.MinSplitSizeMB = def.MinSplitSizeMB
	}
	if settings.ChunkBufferSizeKB <= 0 {
		settings.ChunkBufferSizeKB = def.ChunkBufferSizeKB
	}
	if strings.TrimSpace(settings.UserAgent) == "" {
		settings.UserAgent = def.UserAgent
	}
	if settings.MaxPeersPerTorrent <= 0 {
		settings.MaxPeersPerTorrent = def.MaxPeersPerTorrent
	}
}

// GetAppConfig returns cached application settings from memory, loading from disk on initial access.
func GetAppConfig() (*AppSettings, error) {
	appConfigMu.RLock()
	if appConfig != nil {
		cfg := *appConfig
		appConfigMu.RUnlock()
		return &cfg, nil
	}
	appConfigMu.RUnlock()

	return ReloadAppConfig()
}

// ReloadAppConfig reads app settings from disk into in-memory cache under a write lock.
func ReloadAppConfig() (*AppSettings, error) {
	appConfigMu.Lock()
	defer appConfigMu.Unlock()

	file, err := os.ReadFile(appConfigPath)
	if err != nil {
		if os.IsNotExist(err) {
			def := GetDefaultAppConfig()
			cached := def
			appConfig = &cached
			_ = saveAppConfigLocked(&def)
			ret := *appConfig
			return &ret, nil
		}
		logger.Errorf("[Config] ReloadAppConfig: os.ReadFile failed: %v", err)
		return nil, fmt.Errorf("failed to read config file %s: %w", appConfigPath, err)
	}

	settings := GetDefaultAppConfig()
	if err := toml.Unmarshal(file, &settings); err != nil {
		logger.Errorf("[Config] ReloadAppConfig: toml.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse config file %s: %w", appConfigPath, err)
	}

	EnsureAppDefaults(&settings)
	appConfig = &settings
	cfg := *appConfig
	return &cfg, nil
}

// SaveAppConfig updates in-memory cache and writes settings atomically to disk.
func SaveAppConfig(settings *AppSettings) error {
	if settings == nil {
		return ErrNilSettings
	}

	appConfigMu.Lock()
	defer appConfigMu.Unlock()

	return saveAppConfigLocked(settings)
}

func saveAppConfigLocked(settings *AppSettings) error {
	data, err := toml.Marshal(settings)
	if err != nil {
		logger.Errorf("[Config] saveAppConfigLocked: toml.Marshal failed: %v", err)
		return fmt.Errorf("failed to marshal app settings: %w", err)
	}

	if err := writeAtomic(appConfigPath, data); err != nil {
		logger.Errorf("[Config] saveAppConfigLocked: writeAtomic failed: %v", err)
		return err
	}

	cached := *settings
	appConfig = &cached
	return nil
}

// SetAppConfigPath overrides the config.toml path and clears the in-memory cache (primarily for tests).
func SetAppConfigPath(path string) {
	appConfigMu.Lock()
	defer appConfigMu.Unlock()
	appConfigPath = path
	appConfig = nil
}

// GetServerAddr returns the configured ServerHost and ServerPort from config.toml,
// falling back to 127.0.0.1:8080 if not configured.
func GetServerAddr() (string, int) {
	host := "127.0.0.1"
	port := 8080
	if cfg, err := GetAppConfig(); err == nil && cfg != nil {
		if strings.TrimSpace(cfg.ServerHost) != "" {
			host = strings.TrimSpace(cfg.ServerHost)
		}
		if cfg.ServerPort > 0 && cfg.ServerPort <= 65535 {
			port = cfg.ServerPort
		}
	}
	return host, port
}

// IsBitTorrentEnabled reports whether the BitTorrent engine is enabled in app configuration (defaults to true).
func IsBitTorrentEnabled() bool {
	if cfg, err := GetAppConfig(); err == nil && cfg != nil {
		return cfg.EnableBitTorrent
	}
	return true
}
