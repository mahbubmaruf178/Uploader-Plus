//go:build linux

package autostart

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

const (
	linuxDesktopFileName = "uploaderplus.desktop"
	linuxSystemdUnitName = "uploaderplus.service"
)

func xdgAutostartPath() (string, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		home, hErr := os.UserHomeDir()
		if hErr != nil {
			return "", fmt.Errorf("unable to locate user config directory: %w", err)
		}
		cfgDir = filepath.Join(home, ".config")
	}
	return filepath.Join(cfgDir, "autostart", linuxDesktopFileName), nil
}

func systemdUserUnitPath() (string, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		home, hErr := os.UserHomeDir()
		if hErr != nil {
			return "", fmt.Errorf("unable to locate user config directory: %w", err)
		}
		cfgDir = filepath.Join(home, ".config")
	}
	return filepath.Join(cfgDir, "systemd", "user", linuxSystemdUnitName), nil
}

func hasGraphicalSession() bool {
	return strings.TrimSpace(os.Getenv("DISPLAY")) != "" ||
		strings.TrimSpace(os.Getenv("WAYLAND_DISPLAY")) != "" ||
		strings.TrimSpace(os.Getenv("XDG_CURRENT_DESKTOP")) != ""
}

func hasSystemctlUser() bool {
	if _, err := exec.LookPath("systemctl"); err != nil {
		return false
	}
	// Check if user systemd bus is reachable
	cmd := exec.Command("systemctl", "--user", "show-environment")
	return cmd.Run() == nil
}

// Enable configures Linux autorun via either XDG Autostart (desktop sessions) or systemd --user (server/headless).
func Enable(opts Options) (*Status, error) {
	norm, err := opts.Normalize(!hasGraphicalSession())
	if err != nil {
		return nil, err
	}

	args := BuildArgs(norm)
	cmdLine := QuoteCommand(norm.Executable, args)
	workDir := filepath.Dir(norm.Executable)

	// Prefer systemd --user for server/headless mode when systemd is available
	if norm.Mode == ModeServer && hasSystemctlUser() {
		unitPath, err := systemdUserUnitPath()
		if err != nil {
			return nil, err
		}
		if err := os.MkdirAll(filepath.Dir(unitPath), 0o755); err != nil {
			return nil, fmt.Errorf("failed to create systemd user directory: %w", err)
		}

		unit := fmt.Sprintf(`[Unit]
Description=Uploader Plus Download Engine & Cloud Automation Control Plane
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=%s
ExecStart=%s
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
`, workDir, cmdLine)

		if err := os.WriteFile(unitPath, []byte(unit), 0o644); err != nil {
			return nil, fmt.Errorf("failed to write systemd user unit: %w", err)
		}

		// Clean up XDG desktop file to avoid duplicate launch
		if p, pErr := xdgAutostartPath(); pErr == nil {
			_ = os.Remove(p)
		}

		_ = exec.Command("systemctl", "--user", "daemon-reload").Run()
		if out, err := exec.Command("systemctl", "--user", "enable", linuxSystemdUnitName).CombinedOutput(); err != nil {
			return nil, fmt.Errorf("systemctl --user enable failed: %v (%s)", err, strings.TrimSpace(string(out)))
		}

		return &Status{
			Enabled:    true,
			Supported:  true,
			Platform:   runtime.GOOS,
			Method:     "systemd-user",
			Mode:       norm.Mode,
			Minimized:  norm.Minimized,
			Host:       norm.Host,
			Port:       norm.Port,
			Command:    cmdLine,
			Location:   unitPath,
			Executable: norm.Executable,
			Detail:     "Enabled via systemd --user. Tip: run 'loginctl enable-linger $USER' to start at boot even before login.",
		}, nil
	}

	// Standard XDG autostart desktop entry (works on GNOME, KDE, XFCE, Cinnamon, MATE, etc.)
	desktopPath, err := xdgAutostartPath()
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Dir(desktopPath), 0o755); err != nil {
		return nil, fmt.Errorf("failed to create XDG autostart directory: %w", err)
	}

	entry := fmt.Sprintf(`[Desktop Entry]
Type=Application
Version=1.0
Name=Uploader Plus
Comment=Multi-Protocol Download Engine & Cloud Automation Control Plane
Exec=%s
Path=%s
Terminal=false
X-GNOME-Autostart-enabled=true
`, cmdLine, workDir)

	if err := os.WriteFile(desktopPath, []byte(entry), 0o644); err != nil {
		return nil, fmt.Errorf("failed to write XDG autostart entry: %w", err)
	}

	// Clean up systemd unit if switching from server to desktop mode
	disableSystemdUnit()

	return &Status{
		Enabled:    true,
		Supported:  true,
		Platform:   runtime.GOOS,
		Method:     "xdg-autostart",
		Mode:       norm.Mode,
		Minimized:  norm.Minimized,
		Host:       norm.Host,
		Port:       norm.Port,
		Command:    cmdLine,
		Location:   desktopPath,
		Executable: norm.Executable,
		Detail:     "Enabled via XDG Autostart (~/.config/autostart/uploaderplus.desktop).",
	}, nil
}

func disableSystemdUnit() {
	if _, err := exec.LookPath("systemctl"); err == nil {
		_ = exec.Command("systemctl", "--user", "disable", linuxSystemdUnitName).Run()
	}
	if unitPath, err := systemdUserUnitPath(); err == nil {
		_ = os.Remove(unitPath)
	}
	if _, err := exec.LookPath("systemctl"); err == nil {
		_ = exec.Command("systemctl", "--user", "daemon-reload").Run()
	}
}

// Disable removes both XDG Autostart entries and systemd --user units for Uploader Plus.
func Disable() error {
	var firstErr error
	if desktopPath, err := xdgAutostartPath(); err == nil {
		if rmErr := os.Remove(desktopPath); rmErr != nil && !os.IsNotExist(rmErr) {
			firstErr = rmErr
		}
	}
	disableSystemdUnit()
	return firstErr
}

// GetStatus inspects systemd --user and XDG autostart to report current Linux autorun status.
func GetStatus(isHeadless bool) Status {
	def := DefaultOptions(isHeadless)
	method := "xdg-autostart"
	if isHeadless || !hasGraphicalSession() {
		method = "systemd-user"
	}

	st := Status{
		Enabled:   false,
		Supported: true,
		Platform:  runtime.GOOS,
		Method:    method,
		Mode:      def.Mode,
		Minimized: def.Minimized,
		Host:      def.Host,
		Port:      def.Port,
		Detail:    "Supports XDG Autostart (desktop) and systemd --user (headless/server).",
	}

	// Check systemd --user unit first
	if unitPath, err := systemdUserUnitPath(); err == nil {
		if raw, err := os.ReadFile(unitPath); err == nil {
			cmdLine := extractIniValue(string(raw), "ExecStart=")
			mode, minimized, host, port := ParseCommandHints(cmdLine)
			st.Enabled = true
			st.Method = "systemd-user"
			st.Mode = mode
			st.Minimized = minimized
			st.Host = host
			st.Port = port
			st.Command = cmdLine
			st.Location = unitPath
			return st
		}
	}

	// Check XDG desktop entry
	if desktopPath, err := xdgAutostartPath(); err == nil {
		if raw, err := os.ReadFile(desktopPath); err == nil {
			cmdLine := extractIniValue(string(raw), "Exec=")
			mode, minimized, host, port := ParseCommandHints(cmdLine)
			st.Enabled = true
			st.Method = "xdg-autostart"
			st.Mode = mode
			st.Minimized = minimized
			st.Host = host
			st.Port = port
			st.Command = cmdLine
			st.Location = desktopPath
			return st
		}
	}

	return st
}

func extractIniValue(content, prefix string) string {
	for _, line := range strings.Split(content, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, prefix) {
			return strings.TrimSpace(strings.TrimPrefix(trimmed, prefix))
		}
	}
	return ""
}
