package api

import (
	"strings"
	"testing"

	"github.com/anacrolix/torrent"
	"github.com/anacrolix/torrent/metainfo"
	"uploaderplus/internal/events"
)

func TestParseMagnetPayload(t *testing.T) {
	magnetStr := "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=SampleVi\ndeo%20E01%20Demo%20Clip%201080\np%20MP4-\nTEST%20[SAMPLE]&tr=udp://tracker.example.org:451/announce&tr=udp:/"

	lines := splitNonEmptyLines(magnetStr)
	if len(lines) != 1 {
		t.Fatalf("expected 1 line, got %d", len(lines))
	}

	u, m, eng := classifyLinkOrMagnet(lines[0], events.EngineTypeTorrent)
	if u != "" {
		t.Errorf("expected empty url, got %q", u)
	}
	if !strings.HasPrefix(m, "magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567") {
		t.Errorf("unexpected magnet URI: %q", m)
	}
	if strings.Contains(m, "\n") || strings.Contains(m, "\r") {
		t.Errorf("magnet URI still contains newlines: %q", m)
	}
	if strings.HasSuffix(m, "&tr=udp:/") {
		t.Errorf("magnet URI still contains broken trailing tracker: %q", m)
	}
	if eng != events.EngineTypeTorrent {
		t.Errorf("expected TORRENT engine, got %v", eng)
	}

	parsed, err := metainfo.ParseMagnetURI(m)
	if err != nil {
		t.Fatalf("ParseMagnetURI error: %v", err)
	}
	if parsed.InfoHash.HexString() != "0123456789abcdef0123456789abcdef01234567" {
		t.Errorf("unexpected infoHash: %s", parsed.InfoHash.HexString())
	}

	cfg := torrent.NewDefaultClientConfig()
	cfg.DataDir = t.TempDir()
	client, err := torrent.NewClient(cfg)
	if err != nil {
		t.Fatalf("NewClient err: %v", err)
	}
	defer client.Close()

	torr, err := client.AddMagnet(m)
	if err != nil {
		t.Fatalf("AddMagnet err: %v", err)
	}
	if torr == nil {
		t.Fatal("expected non-nil torrent")
	}
}
