package copy

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestInferFileNameFromURL(t *testing.T) {
	if got := InferFileNameFromURL("https://example.com/files/movie%20sample.mp4?token=123", ""); got != "movie sample.mp4" {
		t.Fatalf("expected 'movie sample.mp4', got %q", got)
	}
	if got := InferFileNameFromURL("https://example.com/dl?id=42", `attachment; filename="clip_hd.mkv"`); got != "clip_hd.mkv" {
		t.Fatalf("expected 'clip_hd.mkv', got %q", got)
	}
}

func TestSupportsZeroDiskStreamUpload(t *testing.T) {
	for _, host := range []string{"google_drive", "onedrive", "cloudflare_r2", "s3", "storj", "dropbox", "streamtape", "voe"} {
		if !SupportsZeroDiskStreamUpload(host) {
			t.Fatalf("expected %s to support zero-disk streaming", host)
		}
	}
	if SupportsZeroDiskStreamUpload("doodstream") {
		t.Fatalf("expected doodstream to require temp-file fallback")
	}
}

func TestStreamURLToCloud_RejectsHTMLPageForBinaryName(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("<!DOCTYPE html><html><body>404 Not Found</body></html>"))
	}))
	defer srv.Close()

	_, err := StreamURLToCloud(context.Background(), URLMirrorRequest{
		SourceURL:   srv.URL + "/video.mp4",
		DstHostname: "google_drive",
	}, nil)
	if err == nil {
		t.Fatalf("expected error when source URL returns HTML for video.mp4")
	}
	if !strings.Contains(strings.ToLower(err.Error()), "html") && !strings.Contains(strings.ToLower(err.Error()), "error") {
		t.Fatalf("unexpected error: %v", err)
	}
}
