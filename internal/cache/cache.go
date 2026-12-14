package cache

import (
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"
)

const (
	maxL1CacheEntries       = 500
	maxL1CacheBytes   int64 = 32 * 1024 * 1024 // 32 MiB L1 byte cap
)

var (
	// L1 in-memory cache
	hostListCacheMu    sync.RWMutex
	hostListCacheMap   = make(map[string]hostListCacheEntry)
	hostListCacheBytes int64
	hostListInflightM  = make(map[string]*hostListInflight)
)

// deleteMemoryEntryLocked removes a single entry from L1 cache and adjusts byte accounting.
// Caller must hold hostListCacheMu.Lock().
func deleteMemoryEntryLocked(key string) {
	if existing, ok := hostListCacheMap[key]; ok {
		hostListCacheBytes -= int64(len(existing.RawJSON))
		if hostListCacheBytes < 0 {
			hostListCacheBytes = 0
		}
		delete(hostListCacheMap, key)
	}
}

// clearMemoryCacheLocked clears all L1 entries and resets byte accounting.
// Caller must hold hostListCacheMu.Lock().
func clearMemoryCacheLocked() {
	hostListCacheMap = make(map[string]hostListCacheEntry)
	hostListCacheBytes = 0
}

// putMemoryEntryLocked inserts an entry into L1 cache, evicting expired or oldest entries
// when either the entry count cap (500) or byte cap (32 MiB) would be exceeded.
// Caller must hold hostListCacheMu.Lock().
func putMemoryEntryLocked(cacheKey string, entry hostListCacheEntry, now time.Time) {
	newBytes := int64(len(entry.RawJSON))

	// Remove any existing entry for this key first so byte accounting and count checks are exact
	deleteMemoryEntryLocked(cacheKey)

	// Do not pin an oversized single entry that exceeds the entire L1 byte budget
	if newBytes > maxL1CacheBytes {
		return
	}

	if len(hostListCacheMap) >= maxL1CacheEntries || hostListCacheBytes+newBytes > maxL1CacheBytes {
		// First pass: remove all expired entries
		for k, v := range hostListCacheMap {
			if !now.Before(v.ExpiresAt) {
				deleteMemoryEntryLocked(k)
			}
		}
		// Second pass: if still over count or byte cap, evict oldest entries by CachedAt
		for len(hostListCacheMap) >= maxL1CacheEntries || hostListCacheBytes+newBytes > maxL1CacheBytes {
			var oldestKey string
			var oldestTime time.Time
			first := true
			for k, v := range hostListCacheMap {
				if first || v.CachedAt.Before(oldestTime) {
					oldestKey = k
					oldestTime = v.CachedAt
					first = false
				}
			}
			if first {
				break
			}
			deleteMemoryEntryLocked(oldestKey)
		}
	}

	hostListCacheMap[cacheKey] = entry
	hostListCacheBytes += newBytes
}

func lookupMemoryEntry[T any](cacheKey, canonHost, title, normFolder string, now time.Time) (val T, stale []byte, hit bool) {
	hostListCacheMu.RLock()
	entry, ok := hostListCacheMap[cacheKey]
	if !ok || len(entry.RawJSON) == 0 {
		hostListCacheMu.RUnlock()
		return val, nil, false
	}
	rawJSON := entry.RawJSON
	fresh := now.Before(entry.ExpiresAt)
	hostListCacheMu.RUnlock()

	// Unmarshal outside hostListCacheMu so concurrent cache writers are never blocked by JSON decoding
	if fresh {
		var out T
		if err := json.Unmarshal(rawJSON, &out); err == nil {
			logger.Debugf("[HostCache] HIT (memory) host=%s title=%q folder=%s", canonHost, title, normFolder)
			return out, nil, true
		}
	}
	return val, rawJSON, false
}

func lookupSQLiteEntry[T any](cacheKey, canonHost, title, normFolder string, now time.Time) (val T, stale []byte, hit bool) {
	entry, err := getSQLiteCacheEntry(cacheKey)
	if err != nil || entry == nil || len(entry.RawJSON) == 0 {
		return val, nil, false
	}

	if now.Before(entry.ExpiresAt) {
		var out T
		if json.Unmarshal(entry.RawJSON, &out) == nil {
			// Promote to L1 memory cache
			hostListCacheMu.Lock()
			putMemoryEntryLocked(cacheKey, *entry, now)
			hostListCacheMu.Unlock()
			logger.Debugf("[HostCache] HIT (sqlite) host=%s title=%q folder=%s", canonHost, title, normFolder)
			return out, nil, true
		}
	}
	return val, entry.RawJSON, false
}

func joinInflightRequest[T any](cacheKey string) (*hostListInflight, bool, T, error) {
	var zero T
	hostListCacheMu.Lock()
	if inflight, ok := hostListInflightM[cacheKey]; ok {
		hostListCacheMu.Unlock()
		<-inflight.done
		if inflight.err != nil {
			return nil, true, zero, inflight.err
		}
		var out T
		if err := json.Unmarshal(inflight.raw, &out); err != nil {
			logger.Errorf("[Cache] joinInflightRequest: json.Unmarshal failed: %v", err)
			return nil, true, zero, err
		}
		return nil, true, out, nil
	}

	inflight := &hostListInflight{done: make(chan struct{})}
	hostListInflightM[cacheKey] = inflight
	hostListCacheMu.Unlock()
	return inflight, false, zero, nil
}

func persistFreshEntry[T any](cacheKey, canonHost, title, accID, normFolder string, res T) []byte {
	rawBytes, err := json.Marshal(res)
	if err != nil || len(rawBytes) == 0 {
		return nil
	}

	cleanTitle := strings.ToLower(strings.TrimSpace(title))
	entry := HostListCacheEntry{
		Hostname:  canonHost,
		Title:     cleanTitle,
		AccountID: accID,
		FolderID:  normFolder,
		RawJSON:   rawBytes,
		CachedAt:  time.Now(),
		ExpiresAt: time.Now().Add(DefaultFolderListCacheTTL),
	}

	// 1. Save to L1 memory cache
	hostListCacheMu.Lock()
	putMemoryEntryLocked(cacheKey, entry, entry.CachedAt)
	hostListCacheMu.Unlock()

	// 2. Persist to L2 SQLite cache in uploaderplus.db
	if err := saveSQLiteCacheEntry(cacheKey, &entry); err != nil {
		logger.Warnf("[HostCache] Failed to persist cache entry to sqlite (%s): %v", cacheKey, err)
	}

	return rawBytes
}

// CachedHostList returns cached folder/file listing results when fresh, coalesces concurrent identical requests,
// and stores fresh results in both L1 memory and L2 SQLite cache (data/uploaderplus.db).
func CachedHostList[T any](hostname string, cfg *config.UploadConfig, folderID string, noCache []bool, fetchFn func() (T, error)) (T, error) {
	accID, title := accountCacheIdentityFromConfig(cfg)
	return CachedHostListWithIdentity[T](hostname, accID, title, folderID, noCache, fetchFn)
}

// CachedHostListWithIdentity looks up cached listings by identity, using L1 memory cache and L2 SQLite cache in uploaderplus.db.
func CachedHostListWithIdentity[T any](hostname, accID, title, folderID string, noCache []bool, fetchFn func() (T, error)) (T, error) {
	canonHost := canonicalHostName(hostname)
	normFolder := normalizeCacheFolderID(folderID)
	cacheKey := buildHostListCacheKey(canonHost, accID, normFolder)
	bypass := isBypassCache(noCache)
	now := time.Now()

	var staleRaw []byte

	if !bypass {
		// 1. Check L1 in-memory cache
		if val, stale, hit := lookupMemoryEntry[T](cacheKey, canonHost, title, normFolder, now); hit {
			return val, nil
		} else if len(stale) > 0 {
			staleRaw = stale
		}

		// 2. Check L2 SQLite cache in uploaderplus.db (persists across restarts)
		if len(staleRaw) == 0 {
			if val, stale, hit := lookupSQLiteEntry[T](cacheKey, canonHost, title, normFolder, now); hit {
				return val, nil
			} else if len(stale) > 0 {
				staleRaw = stale
			}
		}
	}

	// 3. Coalesce concurrent in-flight requests for the same cacheKey when not bypassing
	var inflight *hostListInflight
	if !bypass {
		var joined bool
		var out T
		var inErr error
		inflight, joined, out, inErr = joinInflightRequest[T](cacheKey)
		if joined {
			return out, inErr
		}
	} else {
		hostListCacheMu.Lock()
		inflight = &hostListInflight{done: make(chan struct{})}
		hostListInflightM[cacheKey] = inflight
		hostListCacheMu.Unlock()
	}

	defer func() {
		hostListCacheMu.Lock()
		if len(inflight.raw) == 0 && inflight.err == nil {
			inflight.err = fmt.Errorf("cache fetch did not produce a valid result for %s", cacheKey)
		}
		if hostListInflightM[cacheKey] == inflight {
			delete(hostListInflightM, cacheKey)
		}
		close(inflight.done)
		hostListCacheMu.Unlock()
	}()

	// 4. Execute remote fetch
	res, err := fetchFn()
	if err != nil {
		// Fallback to stale cache entry on transient error when not explicitly forcing reload
		if !bypass && len(staleRaw) > 0 {
			var staleOut T
			if uErr := json.Unmarshal(staleRaw, &staleOut); uErr == nil {
				logger.Warnf("[HostCache] Remote fetch failed for %s (%v) — serving last cached snapshot for folder=%s", canonHost, err, normFolder)
				inflight.raw = staleRaw
				return staleOut, nil
			}
		}
		inflight.err = err
		return res, err
	}

	rawBytes := persistFreshEntry[T](cacheKey, canonHost, title, accID, normFolder, res)
	inflight.raw = rawBytes

	return res, nil
}
