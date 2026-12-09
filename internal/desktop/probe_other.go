//go:build !linux

package desktop

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

// CanRunWebView verifies whether the desktop WebView runtime is available on non-Linux platforms.
func CanRunWebView() (bool, string) {
	if os.Getenv("UPLOADERPLUS_HEADLESS") == "1" || os.Getenv("UPLOADERPLUS_SERVER_ONLY") == "1" {
		return false, "headless mode requested via environment variable"
	}

	if runtime.GOOS == "windows" {
		// Check standard Edge WebView2 runtime install locations; if completely absent on stripped Windows Server,
		// fall back gracefully to HTTP/WebSocket server mode instead of failing hard.
		if !hasWindowsWebView2() {
			return false, "Microsoft Edge WebView2 Runtime not detected on this system"
		}
	}
	return true, ""
}

func hasWindowsWebView2() bool {
	if strings.TrimSpace(os.Getenv("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER")) != "" {
		return true
	}
	programFilesX86 := os.Getenv("ProgramFiles(x86)")
	programFiles := os.Getenv("ProgramFiles")
	localAppData := os.Getenv("LOCALAPPDATA")

	candidates := []string{
		filepath.Join(programFilesX86, "Microsoft", "EdgeWebView", "Application"),
		filepath.Join(programFiles, "Microsoft", "EdgeWebView", "Application"),
		filepath.Join(localAppData, "Microsoft", "EdgeWebView", "Application"),
		filepath.Join(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
	}
	for _, p := range candidates {
		if p == "" {
			continue
		}
		if _, err := os.Stat(p); err == nil {
			return true
		}
	}
	return false
}
