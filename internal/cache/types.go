package cache

import (
	"time"
)

// DefaultFolderListCacheTTL is how long listed folders and files remain fresh in cache before background/lazy refresh.
const DefaultFolderListCacheTTL = 5 * time.Minute

// HostListCacheEntry represents a stored folder/file listing in memory and SQLite.
type HostListCacheEntry struct {
	Hostname  string    `json:"hostname"`
	Title     string    `json:"title"`
	AccountID string    `json:"account_id"`
	FolderID  string    `json:"folder_id"`
	RawJSON   []byte    `json:"raw_json"`
	CachedAt  time.Time `json:"cached_at"`
	ExpiresAt time.Time `json:"expires_at"`
}

type hostListCacheEntry = HostListCacheEntry

type hostListInflight struct {
	done chan struct{}
	raw  []byte
	err  error
}
