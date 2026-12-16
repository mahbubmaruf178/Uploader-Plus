package config

import (
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"sync"
	"uploaderplus/pkg/logger"
)

var (
	sqliteGetHostConfig  func() (string, error)
	sqliteSaveHostConfig func(data string) error
	sqliteSettingMu      sync.RWMutex
)

// RegisterSQLiteStore wires the shared SQLite persistence into host configuration.
func RegisterSQLiteStore(getFn func() (string, error), saveFn func(data string) error) {
	sqliteSettingMu.Lock()
	sqliteGetHostConfig = getFn
	sqliteSaveHostConfig = saveFn
	sqliteSettingMu.Unlock()

	_, _ = ReloadHostConfig()
}

var (
	hostConfigPath = DefaultHostConfigPath
	hostConfig     *HostsConfig
	hostConfigMu   sync.RWMutex

	onHostConfigChangeMu sync.RWMutex
	onHostConfigChange   func(hostname, title string)
)

// SetHostConfigChangeHook registers a callback invoked when a host config is updated or deleted.
func SetHostConfigChangeHook(fn func(hostname, title string)) {
	onHostConfigChangeMu.Lock()
	defer onHostConfigChangeMu.Unlock()
	onHostConfigChange = fn
}

// NotifyHostAccountInvalidated triggers the invalidation hook for a given host and title.
func NotifyHostAccountInvalidated(hostname, title string) {
	onHostConfigChangeMu.RLock()
	fn := onHostConfigChange
	onHostConfigChangeMu.RUnlock()
	if fn != nil {
		fn(hostname, title)
	}
}

// SetHostConfigPath overrides the host.json file location for configuration persistence.
func SetHostConfigPath(path string) {
	hostConfigMu.Lock()
	defer hostConfigMu.Unlock()
	hostConfigPath = path
	hostConfig = nil
}

func cloneServiceConfig(s ServiceConfig) ServiceConfig {
	return ServiceConfig{
		UploadURL: s.UploadURL,
		Upload:    slices.Clone(s.Upload),
	}
}

// deepCopyHostsConfig creates an isolated, deep clone of HostsConfig to prevent slice sharing.
func deepCopyHostsConfig(src *HostsConfig) *HostsConfig {
	if src == nil {
		return nil
	}
	return &HostsConfig{
		Doodstream:   cloneServiceConfig(src.Doodstream),
		Streamtape:   cloneServiceConfig(src.Streamtape),
		GoogleDrive:  cloneServiceConfig(src.GoogleDrive),
		OneDrive:     cloneServiceConfig(src.OneDrive),
		Dropbox:      cloneServiceConfig(src.Dropbox),
		CloudflareR2: cloneServiceConfig(src.CloudflareR2),
		NetStorage:   cloneServiceConfig(src.NetStorage),
		S3:           cloneServiceConfig(src.S3),
		Cloudinary:   cloneServiceConfig(src.Cloudinary),
		PCloud:       cloneServiceConfig(src.PCloud),
		ProtonDrive:  cloneServiceConfig(src.ProtonDrive),
		Storj:        cloneServiceConfig(src.Storj),
		PikPak:       cloneServiceConfig(src.PikPak),
		PikPakShare:  cloneServiceConfig(src.PikPakShare),
		Mega:         cloneServiceConfig(src.Mega),
		Terabox:      cloneServiceConfig(src.Terabox),
		Mixdrop:      cloneServiceConfig(src.Mixdrop),
		Lulustream:   cloneServiceConfig(src.Lulustream),
		VOE:          cloneServiceConfig(src.VOE),
		FTP:          cloneServiceConfig(src.FTP),
		Telegram:     cloneServiceConfig(src.Telegram),
	}
}

func ensureServiceDefault(svc *ServiceConfig, defaultURL string) {
	if svc.UploadURL == "" {
		svc.UploadURL = defaultURL
	}
	if svc.Upload == nil {
		svc.Upload = []UploadConfig{}
	}
}

func ensureHostDefaults(hosts *HostsConfig) {
	if hosts == nil {
		return
	}
	ensureServiceDefault(&hosts.Doodstream, "https://doodapi.co/api")
	ensureServiceDefault(&hosts.Streamtape, "https://streamtape.com/upload")
	ensureServiceDefault(&hosts.GoogleDrive, "https://www.googleapis.com/upload/drive/v3")
	ensureServiceDefault(&hosts.OneDrive, "https://graph.microsoft.com/v1.0")
	ensureServiceDefault(&hosts.Dropbox, "https://content.dropboxapi.com/2/files")
	ensureServiceDefault(&hosts.CloudflareR2, "https://r2.cloudflarestorage.com")
	ensureServiceDefault(&hosts.NetStorage, "https://akamaihd.net")
	ensureServiceDefault(&hosts.S3, "https://s3.amazonaws.com")
	ensureServiceDefault(&hosts.Cloudinary, "https://api.cloudinary.com/v1_1")
	ensureServiceDefault(&hosts.PCloud, "https://api.pcloud.com")
	ensureServiceDefault(&hosts.ProtonDrive, "https://drive.proton.me/api")
	ensureServiceDefault(&hosts.Storj, "https://gateway.storjshare.io")
	ensureServiceDefault(&hosts.PikPak, "https://api-drive.mypikpak.com/drive/v1/files")
	ensureServiceDefault(&hosts.PikPakShare, "https://api-drive.mypikpak.com/drive/v1")
	ensureServiceDefault(&hosts.Mega, "https://g.api.mega.co.nz/cs")
	ensureServiceDefault(&hosts.Terabox, "https://www.terabox.com/api")
	ensureServiceDefault(&hosts.Mixdrop, "https://ul.mixdrop.ag/api")
	ensureServiceDefault(&hosts.Lulustream, "https://api.lulustream.com/api")
	ensureServiceDefault(&hosts.VOE, "https://voe.sx/api")
	ensureServiceDefault(&hosts.FTP, "ftp://ftp.lulustream.com")
	ensureServiceDefault(&hosts.Telegram, "mtproto://telegram")
}

// GetAllHostConfig returns cached host configurations from memory.
func GetAllHostConfig() (*HostsConfig, error) {
	hostConfigMu.RLock()
	if hostConfig != nil {
		clone := deepCopyHostsConfig(hostConfig)
		hostConfigMu.RUnlock()
		return clone, nil
	}
	hostConfigMu.RUnlock()

	return ReloadHostConfig()
}

// ReloadHostConfig reads host configurations from SQLite upload_hosts table (or falls back/migrates host.json) under write lock.
func ReloadHostConfig() (*HostsConfig, error) {
	hostConfigMu.Lock()
	defer hostConfigMu.Unlock()

	sqliteSettingMu.RLock()
	getFn := sqliteGetHostConfig
	saveFn := sqliteSaveHostConfig
	sqliteSettingMu.RUnlock()

	// 1. Try reading from dedicated upload_hosts SQLite table first
	if getFn != nil {
		if val, err := getFn(); err == nil && val != "" {
			var hosts HostsConfig
			if err := json.Unmarshal([]byte(val), &hosts); err == nil {
				ensureHostDefaults(&hosts)
				hostConfig = &hosts
				return deepCopyHostsConfig(hostConfig), nil
			}
		}
	}

	// 2. Migration fallback: read legacy host.json if it exists on disk
	file, err := os.ReadFile(hostConfigPath)
	if err != nil {
		if os.IsNotExist(err) {
			empty := &HostsConfig{}
			ensureHostDefaults(empty)
			hostConfig = empty
			return deepCopyHostsConfig(hostConfig), nil
		}
		logger.Errorf("[Config] ReloadHostConfig: os.ReadFile failed: %v", err)
		return nil, fmt.Errorf("failed to read host config file %s: %w", hostConfigPath, err)
	}

	var hosts HostsConfig
	if err := json.Unmarshal(file, &hosts); err != nil {
		logger.Errorf("[Config] ReloadHostConfig: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse host config json: %w", err)
	}
	ensureHostDefaults(&hosts)

	// Migrate to SQLite upload_hosts table for future loads
	if saveFn != nil {
		if raw, err := json.Marshal(hosts); err == nil {
			if err := saveFn(string(raw)); err == nil {
				logger.Infof("[Storage] Successfully migrated %s to SQLite upload_hosts table", hostConfigPath)
			}
		}
	}

	hostConfig = &hosts
	return deepCopyHostsConfig(hostConfig), nil
}

// SaveHostConfig updates in-memory cache and writes host config atomically to SQLite upload_hosts (or host.json when SQLite is not configured).
func SaveHostConfig(hosts *HostsConfig) error {
	if hosts == nil {
		return ErrNilHostConfig
	}

	cloned := deepCopyHostsConfig(hosts)
	ensureHostDefaults(cloned)

	hostConfigMu.Lock()
	defer hostConfigMu.Unlock()

	data, err := json.MarshalIndent(cloned, "", "  ")
	if err != nil {
		logger.Errorf("[Config] SaveHostConfig: json.MarshalIndent failed: %v", err)
		return fmt.Errorf("failed to marshal host config: %w", err)
	}

	// Persist to dedicated SQLite table upload_hosts when registered
	sqliteSettingMu.RLock()
	saveFn := sqliteSaveHostConfig
	sqliteSettingMu.RUnlock()

	if saveFn != nil {
		if err := saveFn(string(data)); err != nil {
			logger.Errorf("[Storage] Failed to save host config to SQLite upload_hosts: %v", err)
			return fmt.Errorf("failed to save host config to SQLite: %w", err)
		}
		hostConfig = cloned
		return nil
	}

	// Fallback file storage when SQLite store is not active
	if err := writeAtomic(hostConfigPath, data); err != nil {
		logger.Errorf("[Storage] Failed to save host config to %s: %v", hostConfigPath, err)
		return fmt.Errorf("failed to save host config to %s: %w", hostConfigPath, err)
	}

	hostConfig = cloned
	return nil
}
