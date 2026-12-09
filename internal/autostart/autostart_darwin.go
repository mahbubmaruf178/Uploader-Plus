//go:build darwin

package autostart

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

const darwinPlistLabel = "com.uploaderplus.app"

func launchAgentPath() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("unable to locate user home directory: %w", err)
	}
	return filepath.Join(home, "Library", "LaunchAgents", darwinPlistLabel+".plist"), nil
}

// Enable installs a per-user macOS LaunchAgent plist.
func Enable(opts Options) (*Status, error) {
	norm, err := opts.Normalize(false)
	if err != nil {
		return nil, err
	}

	plistPath, err := launchAgentPath()
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Dir(plistPath), 0o755); err != nil {
		return nil, fmt.Errorf("failed to create LaunchAgents directory: %w", err)
	}

	args := BuildArgs(norm)
	var argXML strings.Builder
	argXML.WriteString(fmt.Sprintf("    <string>%s</string>\n", xmlEscape(norm.Executable)))
	for _, a := range args {
		argXML.WriteString(fmt.Sprintf("    <string>%s</string>\n", xmlEscape(a)))
	}

	plist := fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>%s</string>
  <key>ProgramArguments</key>
  <array>
%s  </array>
  <key>WorkingDirectory</key>
  <string>%s</string>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
`, darwinPlistLabel, argXML.String(), xmlEscape(filepath.Dir(norm.Executable)))

	if err := os.WriteFile(plistPath, []byte(plist), 0o644); err != nil {
		return nil, fmt.Errorf("failed to write LaunchAgent plist: %w", err)
	}

	cmdLine := QuoteCommand(norm.Executable, args)
	return &Status{
		Enabled:    true,
		Supported:  true,
		Platform:   runtime.GOOS,
		Method:     "macos-launchagent",
		Mode:       norm.Mode,
		Minimized:  norm.Minimized,
		Host:       norm.Host,
		Port:       norm.Port,
		Command:    cmdLine,
		Location:   plistPath,
		Executable: norm.Executable,
		Detail:     "Enabled via macOS LaunchAgent (~/Library/LaunchAgents).",
	}, nil
}

// Disable removes the macOS LaunchAgent plist.
func Disable() error {
	plistPath, err := launchAgentPath()
	if err != nil {
		return err
	}
	if err := os.Remove(plistPath); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

// GetStatus reports whether the macOS LaunchAgent plist is installed.
func GetStatus(isHeadless bool) Status {
	def := DefaultOptions(isHeadless)
	st := Status{
		Enabled:   false,
		Supported: true,
		Platform:  runtime.GOOS,
		Method:    "macos-launchagent",
		Mode:      def.Mode,
		Minimized: def.Minimized,
		Host:      def.Host,
		Port:      def.Port,
		Detail:    "macOS LaunchAgent (~/Library/LaunchAgents).",
	}
	plistPath, err := launchAgentPath()
	if err != nil {
		return st
	}
	st.Location = plistPath
	raw, err := os.ReadFile(plistPath)
	if err != nil {
		return st
	}
	content := string(raw)
	st.Enabled = true
	if strings.Contains(content, "<string>serve</string>") {
		st.Mode = ModeServer
	} else {
		st.Mode = ModeDesktop
	}
	st.Minimized = strings.Contains(content, "<string>--minimized</string>")
	return st
}

func xmlEscape(s string) string {
	r := strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;", "'", "&apos;")
	return r.Replace(s)
}
