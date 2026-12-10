package cache

import (
	"strings"
	"sync"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"
)

func init() {
	config.SetHostConfigChangeHook(func(hostname, title string) {
		InvalidateHostAccountCache(hostname, title)
	})
}

var (
	megaHookMu   sync.Mutex
	megaHookFunc func(cfg ...*config.UploadConfig)
)

// SetMegaInvalidateHook registers a hook to evict driver-specific caches (like MEGA nodes).
func SetMegaInvalidateHook(fn func(cfg ...*config.UploadConfig)) {
	megaHookMu.Lock()
	defer megaHookMu.Unlock()
	megaHookFunc = fn
}

func triggerMegaInvalidateHook(cfg ...*config.UploadConfig) {
	megaHookMu.Lock()
	fn := megaHookFunc
	megaHookMu.Unlock()
	if fn != nil {
		fn(cfg...)
	}
}

// InvalidateHostAccountCache evicts all cached folder/file listings for a given host provider
// from both L1 memory and L2 SQLite cache in uploaderplus.db.
// If title is empty, all accounts under that hostname are invalidated.
func InvalidateHostAccountCache(hostname string, title ...string) {
	canonHost := canonicalHostName(hostname)
	targetTitle := ""
	if len(title) > 0 {
		targetTitle = strings.ToLower(strings.TrimSpace(title[0]))
	}

	// 1. Evict from L1 memory cache
	hostListCacheMu.Lock()
	for k, entry := range hostListCacheMap {
		if entry.Hostname == canonHost {
			if targetTitle == "" || entry.Title == "" || entry.Title == targetTitle {
				delete(hostListCacheMap, k)
			}
		}
	}
	hostListCacheMu.Unlock()

	// 2. Evict from L2 SQLite cache in uploaderplus.db
	if err := deleteSQLiteCacheByHostname(canonHost, targetTitle); err != nil {
		logger.Warnf("[HostCache] SQLite invalidate error host=%s title=%q: %v", canonHost, targetTitle, err)
	}

	// If hostname is mega, also invalidate the MEGA decrypted node tree cache
	if canonHost == "mega" {
		triggerMegaInvalidateHook()
	}

	logger.Debugf("[HostCache] Invalidated cache for host=%s title=%q", canonHost, targetTitle)
}

// InvalidateHostConfigCache evicts all cached folder/file listings matching a specific UploadConfig
// from both L1 memory and L2 SQLite cache in uploaderplus.db.
func InvalidateHostConfigCache(hostname string, cfg *config.UploadConfig) {
	canonHost := canonicalHostName(hostname)
	accID, title := accountCacheIdentityFromConfig(cfg)

	// 1. Evict from L1 memory cache
	hostListCacheMu.Lock()
	for k, entry := range hostListCacheMap {
		if entry.Hostname == canonHost && (entry.AccountID == accID || (title != "" && entry.Title == title)) {
			delete(hostListCacheMap, k)
		}
	}
	hostListCacheMu.Unlock()

	// 2. Evict from L2 SQLite cache in uploaderplus.db
	if err := deleteSQLiteCacheByConfig(canonHost, accID, title); err != nil {
		logger.Warnf("[HostCache] SQLite invalidate config error host=%s accID=%s: %v", canonHost, accID, err)
	}

	if canonHost == "mega" {
		triggerMegaInvalidateHook(cfg)
	}
}

// ClearAllHostListCache clears all cached folder and file listings across all drivers in memory and SQLite.
func ClearAllHostListCache() {
	// 1. Clear L1 memory cache
	hostListCacheMu.Lock()
	hostListCacheMap = make(map[string]hostListCacheEntry)
	hostListCacheMu.Unlock()

	// 2. Clear L2 SQLite cache in uploaderplus.db
	if err := clearSQLiteCache(); err != nil {
		logger.Warnf("[HostCache] Failed to clear host_list_cache table: %v", err)
	}

	triggerMegaInvalidateHook()
}
