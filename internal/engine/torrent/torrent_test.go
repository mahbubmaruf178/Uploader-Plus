package torrent

import (
	"os"
	"testing"
)

func TestTorrentManagerInitAndClose(t *testing.T) {
	tempDataDir, err := os.MkdirTemp("", "torrent_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDataDir)

	sessionFile := tempDataDir + "/torrents.json"
	tm, err := NewTorrentManager(tempDataDir, sessionFile)
	if err != nil {
		t.Fatalf("NewTorrentManager failed: %v", err)
	}

	stats := tm.GetTorrentStats()
	if len(stats) != 0 {
		t.Errorf("Expected initial torrent stats count to be 0, got %d", len(stats))
	}

	tm.Close()
}

func TestBuildClientConfigSpeedDefaults(t *testing.T) {
	tempDataDir, err := os.MkdirTemp("", "torrent_cfg_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDataDir)

	cfg := BuildClientConfig(tempDataDir, nil)
	if cfg.NoUpload {
		t.Errorf("Expected NoUpload=false for BitTorrent tit-for-tat reciprocation, got true")
	}
	if cfg.DisableIPv6 {
		t.Errorf("Expected DisableIPv6=false so IPv6 seeders remain reachable, got true")
	}
	if !cfg.DisableWebtorrent {
		t.Errorf("Expected DisableWebtorrent=true to avoid WebRTC ICE overhead, got false")
	}
	if cfg.PieceHashersPerTorrent < 4 {
		t.Errorf("Expected PieceHashersPerTorrent >= 4, got %d", cfg.PieceHashersPerTorrent)
	}
	if cfg.MaxUnverifiedBytes < 128<<20 {
		t.Errorf("Expected MaxUnverifiedBytes >= 128 MiB, got %d", cfg.MaxUnverifiedBytes)
	}
	if cfg.TorrentPeersHighWater < 1000 {
		t.Errorf("Expected TorrentPeersHighWater >= 1000, got %d", cfg.TorrentPeersHighWater)
	}
	if cfg.TotalHalfOpenConns < 160 {
		t.Errorf("Expected TotalHalfOpenConns >= 160, got %d", cfg.TotalHalfOpenConns)
	}
}
