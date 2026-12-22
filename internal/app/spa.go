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

var staticAssetExts = map[string]bool{
	".js": true, ".mjs": true, ".css": true, ".map": true, ".svg": true,
	".png": true, ".jpg": true, ".jpeg": true, ".webp": true, ".ico": true,
	".woff": true, ".woff2": true, ".ttf": true, ".json": true,
}

func isStaticAssetPath(relPath string) bool {
	if strings.HasPrefix(relPath, "assets/") {
		return true
	}
	return staticAssetExts[strings.ToLower(filepath.Ext(relPath))]
}

func serveStaticFile(w http.ResponseWriter, r *http.Request, relPath string, diskFS, embedFS http.Handler) bool {
	if useDiskAssets() {
		filePath := filepath.Join(assetsDir, filepath.FromSlash(relPath))
		if info, err := os.Stat(filePath); err == nil && !info.IsDir() {
			diskFS.ServeHTTP(w, r)
			return true
		}
	}
	if info, err := fs.Stat(assets.FS, relPath); err == nil && !info.IsDir() {
		embedFS.ServeHTTP(w, r)
		return true
	}
	return false
}

// newSPAHandler serves static SPA assets from ./assets when present on disk (dev mode),
// falls back to embedded assets.FS for standalone binaries, returns 404 for missing static assets,
// and serves index.html for client-side SPA routes.
func newSPAHandler() http.HandlerFunc {
	diskFS := http.FileServer(http.Dir(assetsDir))
	embedFS := http.FileServer(http.FS(assets.FS))
	return func(w http.ResponseWriter, r *http.Request) {
		relPath := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		if relPath == "" || relPath == "index.html" {
			setNoCacheHeaders(w)
			serveIndexHTML(w, r)
			return
		}
		if strings.HasPrefix(relPath, "assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			setNoCacheHeaders(w)
		}
		if serveStaticFile(w, r, relPath, diskFS, embedFS) {
			return
		}
		if isStaticAssetPath(relPath) {
			setNoCacheHeaders(w)
			http.NotFound(w, r)
			return
		}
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
