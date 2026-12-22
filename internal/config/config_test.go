package config

import (
	"os"
	"testing"
)

func TestAtomicWrite(t *testing.T) {
	tempFile := "./test_atomic_write.txt"
	defer os.Remove(tempFile)

	content := []byte("hello atomic world")
	if err := writeAtomic(tempFile, content); err != nil {
		t.Fatalf("writeAtomic failed: %v", err)
	}

	readData, err := os.ReadFile(tempFile)
	if err != nil {
		t.Fatalf("ReadFile failed: %v", err)
	}

	if string(readData) != string(content) {
		t.Errorf("Expected content %q, got %q", string(content), string(readData))
	}
}

func TestHostConfigLifecycle(t *testing.T) {
	tempHostCfg := "./test_host.json"
	defer os.Remove(tempHostCfg)

	SetHostConfigPath(tempHostCfg)

	// When file does not exist, it should return an empty config without error
	hosts, err := GetAllHostConfig()
	if err != nil {
		t.Fatalf("GetAllHostConfig failed for missing file: %v", err)
	}
	if len(hosts.Doodstream.Upload) != 0 || len(hosts.Streamtape.Upload) != 0 {
		t.Errorf("Expected empty upload lists, got %+v", hosts)
	}

	// Update hosts config
	testCfg := &HostsConfig{
		Doodstream: ServiceConfig{
			UploadURL: "https://doodapi.co/api",
			Upload: []UploadConfig{
				{
					Title:  "dood test",
					APIKey: "key123",
				},
			},
		},
		Streamtape: ServiceConfig{
			UploadURL: "https://streamtape.com/upload",
			Upload: []UploadConfig{
				{
					Title:    "streamtape test",
					Username: "user123",
					Pass:     "pass123",
				},
			},
		},
	}

	if err := SaveHostConfig(testCfg); err != nil {
		t.Fatalf("SaveHostConfig failed: %v", err)
	}

	// Reload from disk
	loaded, err := ReloadHostConfig()
	if err != nil {
		t.Fatalf("ReloadHostConfig failed: %v", err)
	}

	if loaded.Doodstream.UploadURL != testCfg.Doodstream.UploadURL {
		t.Errorf("UploadURL mismatch: got %s, want %s", loaded.Doodstream.UploadURL, testCfg.Doodstream.UploadURL)
	}
	if len(loaded.Doodstream.Upload) != 1 || loaded.Doodstream.Upload[0].APIKey != "key123" {
		t.Errorf("Doodstream upload credential mismatch: %+v", loaded.Doodstream.Upload)
	}
	if len(loaded.Streamtape.Upload) != 1 || loaded.Streamtape.Upload[0].Username != "user123" {
		t.Errorf("Streamtape upload credential mismatch: %+v", loaded.Streamtape.Upload)
	}

	// Restore default path
	SetHostConfigPath("./host.json")
}

func TestAppConfigServerAddr(t *testing.T) {
	tmpCfg := t.TempDir() + "/config.toml"
	SetAppConfigPath(tmpCfg)
	t.Cleanup(func() {
		SetAppConfigPath(DefaultAppConfigPath)
	})

	// Missing file should auto-create defaults (127.0.0.1:8080)
	host, port := GetServerAddr()
	if host != "127.0.0.1" || port != 8080 {
		t.Fatalf("expected default 127.0.0.1:8080, got %s:%d", host, port)
	}

	// Update ServerHost and ServerPort and persist
	cfg, err := GetAppConfig()
	if err != nil {
		t.Fatalf("GetAppConfig failed: %v", err)
	}
	cfg.ServerHost = "0.0.0.0"
	cfg.ServerPort = 9090
	if err := SaveAppConfig(cfg); err != nil {
		t.Fatalf("SaveAppConfig failed: %v", err)
	}

	// Reload from disk and verify
	if _, err := ReloadAppConfig(); err != nil {
		t.Fatalf("ReloadAppConfig failed: %v", err)
	}
	host, port = GetServerAddr()
	if host != "0.0.0.0" || port != 9090 {
		t.Fatalf("expected 0.0.0.0:9090 after reload, got %s:%d", host, port)
	}
}

func TestEnableBitTorrentDefaultAndPersist(t *testing.T) {
	tmpCfg := t.TempDir() + "/config.toml"
	SetAppConfigPath(tmpCfg)
	t.Cleanup(func() {
		SetAppConfigPath(DefaultAppConfigPath)
	})

	// Legacy config.toml omitting EnableBitTorrent should default to true
	legacy := []byte("DownloadPath = \"UploaderPlus\"\nServerPort = 8080\n")
	if err := os.WriteFile(tmpCfg, legacy, 0o644); err != nil {
		t.Fatalf("WriteFile failed: %v", err)
	}
	if _, err := ReloadAppConfig(); err != nil {
		t.Fatalf("ReloadAppConfig failed: %v", err)
	}
	if !IsBitTorrentEnabled() {
		t.Fatalf("expected EnableBitTorrent to default to true when omitted from config.toml")
	}

	// Explicit EnableBitTorrent = false must persist across reload
	cfg, err := GetAppConfig()
	if err != nil {
		t.Fatalf("GetAppConfig failed: %v", err)
	}
	cfg.EnableBitTorrent = false
	if err := SaveAppConfig(cfg); err != nil {
		t.Fatalf("SaveAppConfig failed: %v", err)
	}
	if _, err := ReloadAppConfig(); err != nil {
		t.Fatalf("ReloadAppConfig after save failed: %v", err)
	}
	if IsBitTorrentEnabled() {
		t.Fatalf("expected EnableBitTorrent=false to persist across reload")
	}
}

func TestNormalizeDuplicateUploadAction(t *testing.T) {
	cases := map[string]string{
		"":         DuplicateUploadAsk,
		"ask":      DuplicateUploadAsk,
		"UNKNOWN":  DuplicateUploadAsk,
		"skip":     DuplicateUploadSkip,
		" SKIP ":   DuplicateUploadSkip,
		"upload":   DuplicateUploadAlways,
		" Upload ": DuplicateUploadAlways,
	}
	for in, want := range cases {
		if got := NormalizeDuplicateUploadAction(in); got != want {
			t.Fatalf("NormalizeDuplicateUploadAction(%q) = %q, want %q", in, got, want)
		}
	}
	if def := GetDefaultAppConfig(); def.DuplicateUploadAction != DuplicateUploadAsk {
		t.Fatalf("default DuplicateUploadAction = %q, want %q", def.DuplicateUploadAction, DuplicateUploadAsk)
	}
}
