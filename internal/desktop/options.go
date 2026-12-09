package desktop

import (
	"fmt"
	"os/exec"
	"runtime"
)

// Options configures how the Uploader Plus native desktop app launches.
type Options struct {
	Host           string
	Port           int
	StartMinimized bool
	DevTools       bool
	ForceServer    bool
	OpenBrowser    bool
	Version        string
}

// OpenInBrowser opens a URL in the user's default system browser.
func OpenInBrowser(targetURL string) error {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", targetURL)
	case "darwin":
		cmd = exec.Command("open", targetURL)
	default:
		cmd = exec.Command("xdg-open", targetURL)
	}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed to open browser for %s: %w", targetURL, err)
	}
	return nil
}

// OpenPathInExplorer opens a local folder or file path in the OS file manager.
func OpenPathInExplorer(targetPath string) error {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("explorer", targetPath)
	case "darwin":
		cmd = exec.Command("open", targetPath)
	default:
		cmd = exec.Command("xdg-open", targetPath)
	}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed to open path %s: %w", targetPath, err)
	}
	return nil
}
