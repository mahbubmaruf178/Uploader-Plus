//go:build windows

package autostart

import (
	"errors"
	"fmt"
	"runtime"
	"strings"

	"golang.org/x/sys/windows/registry"
)

const (
	windowsRunKeyPath   = `Software\Microsoft\Windows\CurrentVersion\Run`
	windowsRunValueName = "UploaderPlus"
	// Legacy value name created by Wails v3 built-in autostart (cleaned up to avoid duplicate launches).
	windowsLegacyValueName = "Uploader Plus"
)

// Enable registers Uploader Plus in the current user's Windows Startup Registry (HKCU\...\Run).
func Enable(opts Options) (*Status, error) {
	norm, err := opts.Normalize(false)
	if err != nil {
		return nil, err
	}

	args := BuildArgs(norm)
	cmdLine := QuoteCommand(norm.Executable, args)

	k, _, err := registry.CreateKey(registry.CURRENT_USER, windowsRunKeyPath, registry.SET_VALUE|registry.QUERY_VALUE)
	if err != nil {
		return nil, fmt.Errorf("failed to open Windows Startup registry key: %w", err)
	}
	defer k.Close()

	if err := k.SetStringValue(windowsRunValueName, cmdLine); err != nil {
		return nil, fmt.Errorf("failed to write Windows Startup entry: %w", err)
	}

	// Remove legacy Wails autostart entry if it existed so the app doesn't launch twice on boot.
	_ = k.DeleteValue(windowsLegacyValueName)

	return &Status{
		Enabled:    true,
		Supported:  true,
		Platform:   runtime.GOOS,
		Method:     "windows-registry-run",
		Mode:       norm.Mode,
		Minimized:  norm.Minimized,
		Host:       norm.Host,
		Port:       norm.Port,
		Command:    cmdLine,
		Location:   `HKCU\` + windowsRunKeyPath + `\` + windowsRunValueName,
		Executable: norm.Executable,
		Detail:     "Runs automatically when you sign in to Windows (no admin privileges required).",
	}, nil
}

// Disable removes Uploader Plus from Windows Startup Registry.
func Disable() error {
	k, err := registry.OpenKey(registry.CURRENT_USER, windowsRunKeyPath, registry.SET_VALUE|registry.QUERY_VALUE)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("failed to open Windows Startup registry key: %w", err)
	}
	defer k.Close()

	var firstErr error
	if err := k.DeleteValue(windowsRunValueName); err != nil && !errors.Is(err, registry.ErrNotExist) {
		firstErr = err
	}
	if err := k.DeleteValue(windowsLegacyValueName); err != nil && !errors.Is(err, registry.ErrNotExist) && firstErr == nil {
		firstErr = err
	}
	if firstErr != nil {
		return fmt.Errorf("failed to remove Windows Startup entry: %w", firstErr)
	}
	return nil
}

// GetStatus inspects the Windows Startup Registry to check whether Uploader Plus is registered to autorun.
func GetStatus(isHeadless bool) Status {
	def := DefaultOptions(isHeadless)
	st := Status{
		Enabled:   false,
		Supported: true,
		Platform:  runtime.GOOS,
		Method:    "windows-registry-run",
		Mode:      def.Mode,
		Minimized: def.Minimized,
		Host:      def.Host,
		Port:      def.Port,
		Location:  `HKCU\` + windowsRunKeyPath + `\` + windowsRunValueName,
		Detail:    "Windows per-user Startup registry (HKCU Run). Visible in Task Manager -> Startup apps.",
	}

	k, err := registry.OpenKey(registry.CURRENT_USER, windowsRunKeyPath, registry.QUERY_VALUE)
	if err != nil {
		return st
	}
	defer k.Close()

	val, _, err := k.GetStringValue(windowsRunValueName)
	if err != nil || strings.TrimSpace(val) == "" {
		// Fall back to checking legacy Wails entry
		val, _, err = k.GetStringValue(windowsLegacyValueName)
		if err != nil || strings.TrimSpace(val) == "" {
			return st
		}
		st.Location = `HKCU\` + windowsRunKeyPath + `\` + windowsLegacyValueName
	}

	mode, minimized, host, port := ParseCommandHints(val)
	st.Enabled = true
	st.Mode = mode
	st.Minimized = minimized
	st.Host = host
	st.Port = port
	st.Command = val
	return st
}
