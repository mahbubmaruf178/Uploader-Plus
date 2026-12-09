package cache

import (
	"testing"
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
