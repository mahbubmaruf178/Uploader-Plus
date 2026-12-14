package app

import (
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"

	"uploaderplus/api"
	"uploaderplus/assets"
	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"
)

// newSPAHandler serves static SPA assets from ./assets when present on disk (dev mode),
// and seamlessly falls back to the compiled-in embedded assets.FS so standalone binaries
// work from any folder with zero external files.
func newSPAHandler() http.HandlerFunc {
	diskFS := http.FileServer(http.Dir(assetsDir))
	embedFS := http.FileServer(http.FS(assets.FS))

	return func(w http.ResponseWriter, r *http.Request) {
		cleanURL := path.Clean("/" + r.URL.Path)
		relPath := strings.TrimPrefix(cleanURL, "/")
		if relPath == "" || relPath == "index.html" {
			setNoCacheHeaders(w)
			serveIndexHTML(w, r)
			return
		}

		// Hashed Vite bundles under /assets/ are immutable — let WebView2/browsers cache them on disk
		// (including V8 bytecode cache) for near-instant repeat launches.
		if strings.HasPrefix(relPath, "assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			setNoCacheHeaders(w)
		}

		// 1. Prefer live on-disk ./assets file when running inside the source tree (dev mode).
		if useDiskAssets() {
			filePath := filepath.Join(assetsDir, filepath.FromSlash(relPath))
			if info, err := os.Stat(filePath); err == nil && !info.IsDir() {
				diskFS.ServeHTTP(w, r)
				return
			}
		}

		// 2. Serve from embedded assets.FS (standalone single-binary mode).
		if info, err := fs.Stat(assets.FS, relPath); err == nil && !info.IsDir() {
			embedFS.ServeHTTP(w, r)
			return
		}

		// 3. Fallback to index.html for client-side SPA routes (e.g. /download, /settings).
		setNoCacheHeaders(w)
		serveIndexHTML(w, r)
	}
}

func useDiskAssets() bool {
	if os.Getenv("UP_USE_EMBED_ASSETS") == "1" {
		return false
	}
	info, err := os.Stat(filepath.Join(assetsDir, "index.html"))
	return err == nil && !info.IsDir()
}

func setNoCacheHeaders(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	w.Header().Set("Pragma", "no-cache")
	w.Header().Set("Expires", "0")
}

// serveIndexHTML reads index.html (disk override in dev mode, embedded FS in standalone mode)
// and injects initial session authentication state into <head>.
func serveIndexHTML(w http.ResponseWriter, r *http.Request) {
	var (
		data []byte
		err  error
	)
	if useDiskAssets() {
		data, err = os.ReadFile(filepath.Join(assetsDir, "index.html"))
	}
	if len(data) == 0 || err != nil {
		data, err = fs.ReadFile(assets.FS, "index.html")
	}
	if err != nil {
		logger.Errorf("[HTTP] serveIndexHTML: failed to load index.html: %v", err)
		http.Error(w, "index.html not found", http.StatusNotFound)
		return
	}

	token := api.ExtractToken(r)
	isAuthReq := api.IsAuthRequired()
	isAuth := api.ValidateSessionToken(token)

	activeToken := ""
	if !isAuthReq {
		activeToken = "open"
		isAuth = true
	} else if isAuth {
		activeToken = token
	}

	cfgHost, cfgPort := config.GetServerAddr()
	if reqHost, reqPortStr, err := net.SplitHostPort(r.Host); err == nil {
		if reqHost != "" {
			cfgHost = reqHost
		}
		if p, err := strconv.Atoi(reqPortStr); err == nil && p > 0 && p <= 65535 {
			cfgPort = p
		}
	}

	injected := fmt.Sprintf(
		"<script>window.__UP_SESSION_TOKEN__=%q;window.__UP_AUTH_REQUIRED__=%t;window.__UP_AUTHENTICATED__=%t;window.__UP_SERVER_HOST__=%q;window.__UP_SERVER_PORT__=%d;</script></head>",
		activeToken, isAuthReq, isAuth, cfgHost, cfgPort,
	)
	htmlStr := strings.Replace(string(data), "</head>", injected, 1)

	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if _, err := w.Write([]byte(htmlStr)); err != nil {
		logger.Errorf("[HTTP] serveIndexHTML: w.Write failed: %v", err)
	}
}
