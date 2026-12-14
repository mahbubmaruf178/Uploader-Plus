package cache

import (
	"fmt"
	"testing"
	"time"
	"uploaderplus/internal/config"
)

func TestHostListCacheAndInvalidation(t *testing.T) {
	ClearAllHostListCache()
	defer ClearAllHostListCache()

	cfg := &config.UploadConfig{
		Title:        "TestDriveAccount",
		RefreshToken: "token-abc-123",
		RootFolderID: "root_folder_1",
	}

	calls := 0
	fetchFn := func() (map[string]any, error) {
		calls++
		return map[string]any{
			"folders": []map[string]any{{"id": "fld_1", "name": "Movies"}},
			"files":   []map[string]any{{"id": "file_1", "name": "sample.mp4", "size": 1024}},
		}, nil
	}

	// 1. Initial call populates cache
	res1, err := CachedHostList("google_drive", cfg, "root", []bool{false}, fetchFn)
	if err != nil {
		t.Fatalf("unexpected error on 1st cachedHostList: %v", err)
	}
	if calls != 1 || res1 == nil {
		t.Fatalf("expected 1 fetch call, got calls=%d", calls)
	}

	// 2. Second call with noCache=false hits memory cache without invoking fetchFn
	res2, err := CachedHostList("google_drive", cfg, "root", []bool{false}, fetchFn)
	if err != nil {
		t.Fatalf("unexpected error on 2nd cachedHostList: %v", err)
	}
	if calls != 1 || res2 == nil {
		t.Fatalf("expected cache hit (calls=1), got calls=%d", calls)
	}

	// 3. Call with noCache=true bypasses cache and refreshes it
	_, err = CachedHostList("google_drive", cfg, "root", []bool{true}, fetchFn)
	if err != nil {
		t.Fatalf("unexpected error on noCache=true cachedHostList: %v", err)
	}
	if calls != 2 {
		t.Fatalf("expected noCache=true to increment calls to 2, got %d", calls)
	}

	// 4. InvalidateHostConfigCache invalidates the account's cached folders
	InvalidateHostConfigCache("google_drive", cfg)
	_, err = CachedHostList("google_drive", cfg, "root", []bool{false}, fetchFn)
	if err != nil {
		t.Fatalf("unexpected error after InvalidateHostConfigCache: %v", err)
	}
	if calls != 3 {
		t.Fatalf("expected post-invalidation call to increment calls to 3, got %d", calls)
	}
}

func TestL1CacheByteCapEviction(t *testing.T) {
	hostListCacheMu.Lock()
	clearMemoryCacheLocked()
	hostListCacheMu.Unlock()
	defer func() {
		hostListCacheMu.Lock()
		clearMemoryCacheLocked()
		hostListCacheMu.Unlock()
	}()

	now := time.Now()
	chunk := make([]byte, 4*1024*1024) // 4 MiB each -> 10 entries = 40 MiB > 32 MiB cap
	hostListCacheMu.Lock()
	for i := 0; i < 10; i++ {
		putMemoryEntryLocked(fmt.Sprintf("k_%d", i), hostListCacheEntry{
			Hostname:  "test",
			RawJSON:   chunk,
			CachedAt:  now.Add(time.Duration(i) * time.Second),
			ExpiresAt: now.Add(5 * time.Minute),
		}, now)
	}
	totalBytes := hostListCacheBytes
	entryCount := len(hostListCacheMap)
	_, hasOldest := hostListCacheMap["k_0"]
	_, hasNewest := hostListCacheMap["k_9"]
	hostListCacheMu.Unlock()

	if totalBytes > maxL1CacheBytes {
		t.Fatalf("L1 cache exceeded 32 MiB cap: got %d bytes", totalBytes)
	}
	if entryCount != 8 {
		t.Fatalf("expected 8 x 4MiB entries retained under 32MiB cap, got %d", entryCount)
	}
	if hasOldest || !hasNewest {
		t.Fatalf("expected oldest entry k_0 evicted and newest k_9 retained (hasOldest=%v hasNewest=%v)", hasOldest, hasNewest)
	}
}
