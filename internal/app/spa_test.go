package app

import (
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"strings"
	"testing"
)

func TestSPAHandlerServesEmbeddedAssetsWithoutDiskDir(t *testing.T) {
	origWD, err := os.Getwd()
	if err != nil {
		t.Fatalf("Getwd failed: %v", err)
	}
	tmpDir := t.TempDir()
	// Switch to an empty temp directory with NO ./assets/dist folder on disk.
	// Restore CWD via defer (runs before t.TempDir cleanup on Windows).
	if err := os.Chdir(tmpDir); err != nil {
		t.Fatalf("Chdir failed: %v", err)
	}
	defer func() { _ = os.Chdir(origWD) }()

	handler := newSPAHandler()

	// 1. Root should serve embedded index.html with injected session script.
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET / status = %d, want 200 (body=%q)", rec.Code, rec.Body.String())
	}
	indexHTML := rec.Body.String()
	if !strings.Contains(indexHTML, "window.__UP_SESSION_TOKEN__=") {
		t.Fatalf("GET / missing injected session script")
	}
	if !strings.Contains(indexHTML, "window.__UP_SERVER_HOST__=") || !strings.Contains(indexHTML, "window.__UP_SERVER_PORT__=") {
		t.Fatalf("GET / missing injected server host/port bootstrap")
	}

	// 2. Embedded favicon and Vite-bundled JS/CSS assets referenced in index.html should load directly.
	recFav := httptest.NewRecorder()
	handler.ServeHTTP(recFav, httptest.NewRequest(http.MethodGet, "/favicon.svg", nil))
	if recFav.Code != http.StatusOK || recFav.Body.Len() == 0 {
		t.Fatalf("GET /favicon.svg status = %d len = %d, want 200 non-empty", recFav.Code, recFav.Body.Len())
	}

	assetMatch := regexp.MustCompile(`src="(/assets/[^"]+\.js)"`).FindStringSubmatch(indexHTML)
	if len(assetMatch) < 2 {
		t.Fatalf("GET / index.html missing Vite JS bundle script tag: %q", indexHTML)
	}
	recJS := httptest.NewRecorder()
	handler.ServeHTTP(recJS, httptest.NewRequest(http.MethodGet, assetMatch[1], nil))
	if recJS.Code != http.StatusOK || recJS.Body.Len() == 0 {
		t.Fatalf("GET %s status = %d len = %d, want 200 non-empty", assetMatch[1], recJS.Code, recJS.Body.Len())
	}
	if cc := recJS.Header().Get("Cache-Control"); !strings.Contains(cc, "immutable") {
		t.Fatalf("GET %s Cache-Control = %q, want immutable", assetMatch[1], cc)
	}

	// 3. Client-side SPA route should fall back to embedded index.html.
	recRoute := httptest.NewRecorder()
	handler.ServeHTTP(recRoute, httptest.NewRequest(http.MethodGet, "/settings", nil))
	if recRoute.Code != http.StatusOK || !strings.Contains(recRoute.Body.String(), "window.__UP_SESSION_TOKEN__=") {
		t.Fatalf("GET /settings failed SPA fallback: status=%d", recRoute.Code)
	}
}

func TestSPAHandlerReturns404ForMissingStaticAssets(t *testing.T) {
	handler := newSPAHandler()
	for _, target := range []string{"/assets/page-missing-hash.js", "/missing.css", "/assets/missing.map", "/missing.ico"} {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
		if rec.Code != http.StatusNotFound {
			t.Fatalf("GET %s status = %d, want 404", target, rec.Code)
		}
	}
	recSPA := httptest.NewRecorder()
	handler.ServeHTTP(recSPA, httptest.NewRequest(http.MethodGet, "/download", nil))
	if recSPA.Code != http.StatusOK || !strings.Contains(recSPA.Body.String(), "window.__UP_SESSION_TOKEN__=") {
		t.Fatalf("GET /download status = %d, want 200 SPA fallback", recSPA.Code)
	}
}
