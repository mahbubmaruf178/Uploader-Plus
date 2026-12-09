//go:build linux

package desktop

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

// CanRunWebView checks whether the current Linux environment has a graphical display
// and WebKitGTK + GTK3 shared libraries available for Wails v3 native WebView.
// If not, Uploader Plus automatically falls back to running the HTTP/WebSocket app server.
func CanRunWebView() (bool, string) {
	if os.Getenv("UPLOADERPLUS_HEADLESS") == "1" || os.Getenv("UPLOADERPLUS_SERVER_ONLY") == "1" {
		return false, "headless mode requested via environment variable"
	}

	display := strings.TrimSpace(os.Getenv("DISPLAY"))
	wayland := strings.TrimSpace(os.Getenv("WAYLAND_DISPLAY"))
	if display == "" && wayland == "" {
		return false, "no graphical display detected (DISPLAY and WAYLAND_DISPLAY are both unset)"
	}

	hasGTK := hasLinuxSharedLib("libgtk-3.so")
	hasWebKit := hasLinuxSharedLib("libwebkit2gtk-4.1.so") || hasLinuxSharedLib("libwebkit2gtk-4.0.so")
	if !hasGTK || !hasWebKit {
		return false, "GTK3 or WebKit2GTK runtime library not found (install libgtk-3-0 and libwebkit2gtk-4.1-0 for native desktop UI)"
	}

	return true, ""
}

func hasLinuxSharedLib(prefix string) bool {
	// 1. Check ldconfig cache first (fast, covers multiarch & custom library paths)
	if out, err := exec.Command("ldconfig", "-p").Output(); err == nil {
		if strings.Contains(string(out), prefix) {
			return true
		}
	}

	// 2. Fallback scan of standard Linux library directories (covers minimal containers without ldconfig)
	searchDirs := []string{
		"/usr/lib",
		"/usr/lib64",
		"/usr/lib/x86_64-linux-gnu",
		"/usr/lib/aarch64-linux-gnu",
		"/lib",
		"/lib64",
		"/lib/x86_64-linux-gnu",
		"/lib/aarch64-linux-gnu",
		"/usr/local/lib",
	}
	if ldPath := os.Getenv("LD_LIBRARY_PATH"); ldPath != "" {
		searchDirs = append(strings.Split(ldPath, ":"), searchDirs...)
	}

	for _, dir := range searchDirs {
		matches, err := filepath.Glob(filepath.Join(dir, prefix+"*"))
		if err == nil && len(matches) > 0 {
			return true
		}
	}
	return false
}
