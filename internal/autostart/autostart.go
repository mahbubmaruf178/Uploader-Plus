package autostart

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
)

// Mode selects how Uploader Plus is launched automatically when the computer starts / user logs in.
type Mode string

const (
	// ModeDesktop launches the Wails v3 desktop app (system tray + native window).
	// On Linux without a graphical session, Uploader Plus itself falls back to server mode.
	ModeDesktop Mode = "desktop"

	// ModeServer launches Uploader Plus strictly as a background HTTP/WebSocket server.
	ModeServer Mode = "server"
)

// Options configures how the OS startup entry is created.
type Options struct {
	// Mode is "desktop" or "server". Defaults to "desktop" on desktop OSes and "server" on headless Linux.
	Mode Mode `json:"mode"`
	// Minimized starts the desktop app hidden in the system tray (only used for ModeDesktop).
	Minimized bool `json:"minimized"`
	// Host is the bind address when Mode == ModeServer (default: 127.0.0.1).
	Host string `json:"host"`
	// Port is the bind port when Mode == ModeServer (default: 8080).
	Port int `json:"port"`
	// Executable overrides os.Executable() (primarily useful for testing).
	Executable string `json:"-"`
}

// Status describes the current OS-level autorun configuration for Uploader Plus.
type Status struct {
	Enabled    bool   `json:"enabled"`
	Supported  bool   `json:"supported"`
	Platform   string `json:"platform"`
	Method     string `json:"method"`
	Mode       Mode   `json:"mode"`
	Minimized  bool   `json:"minimized"`
	Host       string `json:"host"`
	Port       int    `json:"port"`
	Command    string `json:"command,omitempty"`
	Location   string `json:"location,omitempty"`
	Executable string `json:"executable,omitempty"`
	Detail     string `json:"detail,omitempty"`
}

// Normalize fills in sensible defaults for Options.
func (o Options) Normalize(isHeadless bool) (Options, error) {
	out := o

	switch strings.ToLower(strings.TrimSpace(string(out.Mode))) {
	case "", "auto":
		if isHeadless {
			out.Mode = ModeServer
		} else {
			out.Mode = ModeDesktop
		}
	case "desktop", "app", "gui", "tray":
		out.Mode = ModeDesktop
	case "server", "serve", "daemon", "headless", "bg":
		out.Mode = ModeServer
	default:
		return out, fmt.Errorf("invalid autostart mode %q (allowed: desktop, server)", out.Mode)
	}

	if strings.TrimSpace(out.Host) == "" {
		out.Host = "127.0.0.1"
	} else {
		out.Host = strings.TrimSpace(out.Host)
	}
	if out.Port <= 0 || out.Port > 65535 {
		out.Port = 8080
	}

	if strings.TrimSpace(out.Executable) == "" {
		exe, err := os.Executable()
		if err != nil {
			return out, fmt.Errorf("failed to resolve executable path: %w", err)
		}
		if resolved, err := filepath.EvalSymlinks(exe); err == nil && resolved != "" {
			exe = resolved
		}
		out.Executable = exe
	}

	return out, nil
}

// BuildArgs builds the CLI argument slice for the configured startup mode.
func BuildArgs(opts Options) []string {
	if opts.Mode == ModeServer {
		if runtime.GOOS == "windows" {
			return []string{"daemon", "start", "--host", opts.Host, "--port", strconv.Itoa(opts.Port)}
		}
		return []string{"serve", "--host", opts.Host, "--port", strconv.Itoa(opts.Port)}
	}

	args := []string{"desktop"}
	if opts.Minimized {
		args = append(args, "--minimized")
	}
	if opts.Host != "" && opts.Host != "127.0.0.1" {
		args = append(args, "--host", opts.Host)
	}
	if opts.Port > 0 && opts.Port != 8080 {
		args = append(args, "--port", strconv.Itoa(opts.Port))
	}
	return args
}

// ParseCommandHints extracts Mode, Minimized, Host, and Port from a persisted command string.
func ParseCommandHints(cmdLine string) (mode Mode, minimized bool, host string, port int) {
	mode = ModeDesktop
	host = "127.0.0.1"
	port = 8080

	lower := strings.ToLower(cmdLine)
	if strings.Contains(lower, " serve") || strings.Contains(lower, " daemon start") || strings.Contains(lower, "--server") || strings.Contains(lower, "--headless") {
		mode = ModeServer
	}
	if strings.Contains(lower, "--minimized") {
		minimized = true
	}

	fields := strings.Fields(cmdLine)
	for i := 0; i < len(fields); i++ {
		f := strings.Trim(fields[i], `"'`)
		switch {
		case f == "--host" && i+1 < len(fields):
			host = strings.Trim(fields[i+1], `"'`)
			i++
		case strings.HasPrefix(f, "--host="):
			host = strings.Trim(strings.TrimPrefix(f, "--host="), `"'`)
		case (f == "--port" || f == "-p") && i+1 < len(fields):
			if p, err := strconv.Atoi(strings.Trim(fields[i+1], `"'`)); err == nil && p > 0 && p <= 65535 {
				port = p
			}
			i++
		case strings.HasPrefix(f, "--port="):
			if p, err := strconv.Atoi(strings.Trim(strings.TrimPrefix(f, "--port="), `"'`)); err == nil && p > 0 && p <= 65535 {
				port = p
			}
		}
	}

	return mode, minimized, host, port
}

// QuoteCommand formats an executable path and arguments for registry / desktop Exec lines.
func QuoteCommand(exe string, args []string) string {
	parts := make([]string, 0, 1+len(args))
	parts = append(parts, quoteArg(exe))
	for _, a := range args {
		parts = append(parts, quoteArg(a))
	}
	return strings.Join(parts, " ")
}

func quoteArg(s string) string {
	if s == "" {
		return `""`
	}
	if strings.ContainsAny(s, " \t\"") {
		return `"` + strings.ReplaceAll(s, `"`, `\"`) + `"`
	}
	return s
}

// DefaultOptions returns recommended startup defaults for the current build.
func DefaultOptions(isHeadless bool) Options {
	if isHeadless {
		return Options{
			Mode:      ModeServer,
			Minimized: true,
			Host:      "127.0.0.1",
			Port:      8080,
		}
	}
	return Options{
		Mode:      ModeDesktop,
		Minimized: true,
		Host:      "127.0.0.1",
		Port:      8080,
	}
}
