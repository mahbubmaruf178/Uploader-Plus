package autostart

import (
	"runtime"
	"strings"
	"testing"
)

func TestOptionsNormalizeAndBuildArgs(t *testing.T) {
	opts, err := (Options{
		Mode:       ModeDesktop,
		Minimized:  true,
		Executable: `/opt/uploaderplus/uploaderplus`,
	}).Normalize(false)
	if err != nil {
		t.Fatalf("Normalize failed: %v", err)
	}
	args := BuildArgs(opts)
	joined := strings.Join(args, " ")
	if joined != "desktop --minimized" {
		t.Fatalf("expected 'desktop --minimized', got %q", joined)
	}

	srvOpts, err := (Options{
		Mode:       ModeServer,
		Host:       "0.0.0.0",
		Port:       9090,
		Executable: `/opt/uploaderplus/uploaderplus`,
	}).Normalize(true)
	if err != nil {
		t.Fatalf("Normalize server failed: %v", err)
	}
	srvArgs := strings.Join(BuildArgs(srvOpts), " ")
	if runtime.GOOS == "windows" {
		if srvArgs != "daemon start --host 0.0.0.0 --port 9090" {
			t.Fatalf("unexpected windows server args: %q", srvArgs)
		}
	} else {
		if srvArgs != "serve --host 0.0.0.0 --port 9090" {
			t.Fatalf("unexpected unix server args: %q", srvArgs)
		}
	}
}

func TestParseCommandHints(t *testing.T) {
	cmd := `"C:\Program Files\Uploader Plus\uploaderplus.exe" desktop --minimized --host 0.0.0.0 --port 9001`
	mode, minimized, host, port := ParseCommandHints(cmd)
	if mode != ModeDesktop || !minimized || host != "0.0.0.0" || port != 9001 {
		t.Fatalf("unexpected parsed hints: mode=%q minimized=%v host=%q port=%d", mode, minimized, host, port)
	}

	srvCmd := `"/usr/local/bin/uploaderplus" serve --host 127.0.0.1 --port 8085`
	mode, minimized, host, port = ParseCommandHints(srvCmd)
	if mode != ModeServer || minimized || host != "127.0.0.1" || port != 8085 {
		t.Fatalf("unexpected server hints: mode=%q minimized=%v host=%q port=%d", mode, minimized, host, port)
	}
}

func TestQuoteCommand(t *testing.T) {
	got := QuoteCommand(`C:\My Apps\uploaderplus.exe`, []string{"desktop", "--minimized"})
	want := `"C:\My Apps\uploaderplus.exe" desktop --minimized`
	if got != want {
		t.Fatalf("QuoteCommand = %q, want %q", got, want)
	}
}
