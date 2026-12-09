package requests

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"
)

func TestRequestGetAndCache(t *testing.T) {
	tempCacheFile := filepath.Join(t.TempDir(), "test_requests_cache.db")

	if err := SetCachePath(tempCacheFile); err != nil {
		t.Fatalf("SetCachePath failed: %v", err)
	}
	defer CloseDefaultCache()

	requestCount := 0
	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requestCount++
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"message":"hello world"}`))
	}))
	defer ts.Close()

	resp1, err := Get(ts.URL, Params{CacheTTL: 2 * time.Second})
	if err != nil {
		t.Fatalf("Get failed: %v", err)
	}
	if resp1.FromCache {
		t.Errorf("Expected first response to not be from cache")
	}
	if requestCount != 1 {
		t.Errorf("Expected 1 backend request, got %d", requestCount)
	}

	resp2, err := Get(ts.URL, Params{CacheTTL: 2 * time.Second})
	if err != nil {
		t.Fatalf("Get cached failed: %v", err)
	}
	if !resp2.FromCache {
		t.Errorf("Expected second response to be served from cache")
	}
	if requestCount != 1 {
		t.Errorf("Expected backend request count to remain 1, got %d", requestCount)
	}
}

func TestSQLiteCacheOperations(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "test_sqlite_cache_ops.db")
	cache, err := NewSQLiteCache(dbPath)
	if err != nil {
		t.Fatalf("NewSQLiteCache failed: %v", err)
	}
	defer cache.Close()

	key := "test-key-1"
	resp := &Response{
		StatusCode: 200,
		Status:     "200 OK",
		Headers:    http.Header{"X-Test": []string{"val"}},
		Body:       []byte("sample body"),
		URL:        "http://example.com",
	}

	// Set & Get
	if err := cache.Set(key, resp, 100*time.Millisecond); err != nil {
		t.Fatalf("cache.Set failed: %v", err)
	}

	cachedResp, found := cache.Get(key)
	if !found {
		t.Fatalf("cache.Get expected key to be found")
	}
	if string(cachedResp.Body) != "sample body" {
		t.Errorf("Expected body 'sample body', got %q", string(cachedResp.Body))
	}

	// Delete
	if err := cache.Delete(key); err != nil {
		t.Fatalf("cache.Delete failed: %v", err)
	}
	if _, found := cache.Get(key); found {
		t.Errorf("Expected key to be deleted")
	}

	// Expiration and PurgeExpired
	keyExpired := "test-key-expired"
	if err := cache.Set(keyExpired, resp, 10*time.Millisecond); err != nil {
		t.Fatalf("cache.Set failed: %v", err)
	}
	time.Sleep(20 * time.Millisecond)

	if _, found := cache.Get(keyExpired); found {
		t.Errorf("Expected expired key to return false on Get")
	}

	if err := cache.PurgeExpired(); err != nil {
		t.Fatalf("cache.PurgeExpired failed: %v", err)
	}

	// Clear
	if err := cache.Set("key-a", resp, 1*time.Minute); err != nil {
		t.Fatalf("cache.Set failed: %v", err)
	}
	if err := cache.Clear(); err != nil {
		t.Fatalf("cache.Clear failed: %v", err)
	}
	if _, found := cache.Get("key-a"); found {
		t.Errorf("Expected cache to be clear")
	}
}
