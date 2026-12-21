package telegram

import (
	"context"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/gotd/td/tg"
)

func TestIsVideoFileAndMimeType(t *testing.T) {
	if !isVideoFile("movie.MP4") || !isVideoFile("clip.mkv") || !isVideoFile("clip.avi") {
		t.Fatalf("expected video extensions to return true")
	}
	if isVideoFile("photo.jpg") || isVideoFile("archive.zip") {
		t.Fatalf("expected non-video extensions to return false")
	}
	if got := videoMimeType("video.mp4"); got != "video/mp4" {
		t.Fatalf("videoMimeType(video.mp4) = %q, want video/mp4", got)
	}
	if got := videoMimeType("video.webm"); got != "video/webm" {
		t.Fatalf("videoMimeType(video.webm) = %q, want video/webm", got)
	}
}

func TestParseFFprobeJSON_LandscapeAndRotated(t *testing.T) {
	landscape := `{"streams":[{"width":1920,"height":1080,"duration":"125.5"}],"format":{"duration":"125.5"}}`
	dur, w, h := parseFFprobeJSON([]byte(landscape))
	if dur != 125.5 || w != 1920 || h != 1080 {
		t.Fatalf("landscape = (%v, %d, %d), want (125.5, 1920, 1080)", dur, w, h)
	}

	tagRotated := `{"streams":[{"width":1920,"height":1080,"tags":{"rotate":"90"}}],"format":{"duration":"10.25"}}`
	dur, w, h = parseFFprobeJSON([]byte(tagRotated))
	if dur != 10.25 || w != 1080 || h != 1920 {
		t.Fatalf("tagRotated = (%v, %d, %d), want (10.25, 1080, 1920)", dur, w, h)
	}

	sideDataRotated := `{"streams":[{"width":1280,"height":720,"duration":"5.0","side_data_list":[{"rotation":-90}]}]}`
	dur, w, h = parseFFprobeJSON([]byte(sideDataRotated))
	if dur != 5.0 || w != 720 || h != 1280 {
		t.Fatalf("sideDataRotated = (%v, %d, %d), want (5.0, 720, 1280)", dur, w, h)
	}
}

func TestBuildDocumentAttributes_VideoMetadata(t *testing.T) {
	meta := &videoMetadata{Duration: 42.5, Width: 1280, Height: 720}
	attrs, mimeType := buildDocumentAttributes("sample.mp4", meta)
	if mimeType != "video/mp4" {
		t.Fatalf("mimeType = %q, want video/mp4", mimeType)
	}
	if len(attrs) != 2 {
		t.Fatalf("len(attrs) = %d, want 2", len(attrs))
	}
	va, ok := attrs[1].(*tg.DocumentAttributeVideo)
	if !ok || !va.SupportsStreaming || va.W != 1280 || va.H != 720 || va.Duration != 42.5 {
		t.Fatalf("unexpected DocumentAttributeVideo: %+v", va)
	}
}

func TestBuildDocumentAttributes_VideoNilMeta(t *testing.T) {
	attrs, mimeType := buildDocumentAttributes("stream.mkv", nil)
	if mimeType != "video/x-matroska" {
		t.Fatalf("mimeType = %q, want video/x-matroska", mimeType)
	}
	va, ok := attrs[1].(*tg.DocumentAttributeVideo)
	if !ok || !va.SupportsStreaming {
		t.Fatalf("expected SupportsStreaming DocumentAttributeVideo even with nil meta")
	}
}

func TestThumbSeekAndValidJPEG(t *testing.T) {
	if thumbSeekSeconds(2.0) != 0 || thumbSeekSeconds(20.0) != 2.0 || thumbSeekSeconds(120.0) != 5.0 {
		t.Fatalf("unexpected thumbSeekSeconds results")
	}
	if !isValidJPEG([]byte{0xFF, 0xD8, 0xFF, 0xE0}) || isValidJPEG([]byte{0x89, 0x50, 0x4E, 0x47}) {
		t.Fatalf("unexpected isValidJPEG result")
	}
}

func TestExtractVideoMetadata_FFmpegIntegration(t *testing.T) {
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not available")
	}
	mp4Path := filepath.Join(t.TempDir(), "test.mp4")
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ffmpeg", "-y", "-f", "lavfi", "-i", "testsrc=duration=1:size=320x240:rate=10", "-c:v", "mpeg4", mp4Path)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Skipf("ffmpeg testsrc generation unavailable: %v (%s)", err, string(out))
	}
	meta := extractVideoMetadata(ctx, mp4Path)
	if meta == nil || meta.Width != 320 || meta.Height != 240 || meta.Duration < 0.5 {
		t.Fatalf("unexpected extracted metadata: %+v", meta)
	}
	if !isValidJPEG(meta.ThumbBytes) || len(meta.ThumbBytes) > telegramMaxThumbBytes {
		t.Fatalf("invalid thumbnail bytes: len=%d", len(meta.ThumbBytes))
	}
}

func TestBuildUploadCaption(t *testing.T) {
	if got := BuildUploadCaption("", "go2 bank create live .mp4"); got != "go2 bank create live" {
		t.Fatalf("root video caption = %q", got)
	}
	if got := BuildUploadCaption("", "Movie.2026.1080p.MP4"); got != "Movie.2026.1080p" {
		t.Fatalf("dotted video caption = %q", got)
	}
	if f, n, d := ParseMessageMeta("go2 bank create live"); f != "" || n != "" || d != "" {
		t.Fatalf("unexpected meta from root video caption: (%q,%q,%q)", f, n, d)
	}
	nested := BuildUploadCaption("/Movies/Action/", "clip.mkv")
	if nested != "clip\n[Folder: Movies/Action]" {
		t.Fatalf("nested video caption = %q", nested)
	}
	if f, _, _ := ParseMessageMeta(nested); f != "Movies/Action" {
		t.Fatalf("parsed folder = %q, want Movies/Action", f)
	}
	if got := BuildUploadCaption("Docs", "notes.pdf"); got != "[Folder: Docs]" {
		t.Fatalf("non-video caption = %q, want [Folder: Docs]", got)
	}
	longName := strings.Repeat("a", 1005) + ".mp4"
	if got := BuildUploadCaption("", longName); utf8.RuneCountInString(got) != telegramMaxCaptionRunes {
		t.Fatalf("truncated rune count = %d, want %d", utf8.RuneCountInString(got), telegramMaxCaptionRunes)
	}
}
