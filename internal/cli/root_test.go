package cli

import (
	"bytes"
	"path/filepath"
	"strings"
	"testing"

	"uploaderplus/internal/config"
)

func TestRootCommandStructure(t *testing.T) {
	cmd := NewRootCmd()

	expected := []string{"desktop", "serve", "daemon", "public", "private", "open", "status", "config", "autostart", "update", "version"}
	found := make(map[string]bool)
	for _, sub := range cmd.Commands() {
		found[sub.Name()] = true
	}

	for _, name := range expected {
		if !found[name] {
			t.Errorf("expected subcommand %q to be registered on root CLI", name)
		}
	}

	var out bytes.Buffer
	cmd.SetOut(&out)
	cmd.SetErr(&out)
	cmd.SetArgs([]string{"--help"})
	if err := cmd.Execute(); err != nil {
		t.Fatalf("root --help failed: %v", err)
	}
	help := out.String()
	for _, flag := range []string{"--port", "--host", "--minimized", "--server"} {
		if !strings.Contains(help, flag) {
			t.Errorf("expected flag %q in root help output", flag)
		}
	}
}

func TestPublicPrivateAndSetPortCommands(t *testing.T) {
	tmpCfg := filepath.Join(t.TempDir(), "config.toml")
	config.SetAppConfigPath(tmpCfg)
	t.Cleanup(func() {
		config.SetAppConfigPath(config.DefaultAppConfigPath)
	})

	// 1. config set-port 9191
	cmd := NewRootCmd()
	cmd.SetArgs([]string{"config", "set-port", "9191"})
	if err := cmd.Execute(); err != nil {
		t.Fatalf("config set-port failed: %v", err)
	}
	h, p := config.GetServerAddr()
	if h != "127.0.0.1" || p != 9191 {
		t.Fatalf("after set-port expected 127.0.0.1:9191, got %s:%d", h, p)
	}

	// 2. public -p 9292 -> binds 0.0.0.0:9292
	cmd = NewRootCmd()
	cmd.SetArgs([]string{"public", "-p", "9292"})
	if err := cmd.Execute(); err != nil {
		t.Fatalf("public -p 9292 failed: %v", err)
	}
	h, p = config.GetServerAddr()
	if h != "0.0.0.0" || p != 9292 {
		t.Fatalf("after public -p 9292 expected 0.0.0.0:9292, got %s:%d", h, p)
	}

	// 3. private -> reverts host to 127.0.0.1, keeps port 9292
	cmd = NewRootCmd()
	cmd.SetArgs([]string{"private"})
	if err := cmd.Execute(); err != nil {
		t.Fatalf("private failed: %v", err)
	}
	h, p = config.GetServerAddr()
	if h != "127.0.0.1" || p != 9292 {
		t.Fatalf("after private expected 127.0.0.1:9292, got %s:%d", h, p)
	}

	// 4. public enable -> sets 0.0.0.0, preserves port 9292
	cmd = NewRootCmd()
	cmd.SetArgs([]string{"public", "enable"})
	if err := cmd.Execute(); err != nil {
		t.Fatalf("public enable failed: %v", err)
	}
	h, p = config.GetServerAddr()
	if h != "0.0.0.0" || p != 9292 {
		t.Fatalf("after public enable expected 0.0.0.0:9292, got %s:%d", h, p)
	}

	// 5. public disable -> sets 127.0.0.1
	cmd = NewRootCmd()
	cmd.SetArgs([]string{"public", "disable"})
	if err := cmd.Execute(); err != nil {
		t.Fatalf("public disable failed: %v", err)
	}
	h, p = config.GetServerAddr()
	if h != "127.0.0.1" || p != 9292 {
		t.Fatalf("after public disable expected 127.0.0.1:9292, got %s:%d", h, p)
	}
}
