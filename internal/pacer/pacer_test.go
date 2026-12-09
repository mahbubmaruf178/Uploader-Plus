package pacer

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"
)

func TestPacerRetryAndBackoff(t *testing.T) {
	pacer := NewPacer(PacerConfig{
		MinSleep:    5 * time.Millisecond,
		MaxSleep:    50 * time.Millisecond,
		MaxAttempts: 4,
		DecayRate:   2.0,
	})

	attempts := 0
	err := pacer.ExecuteWithRetry(context.Background(), "test-op", func(attempt int) error {
		attempts++
		if attempts < 3 {
			return errors.New("connection reset by peer")
		}
		return nil
	})

	if err != nil {
		t.Fatalf("expected success on 3rd attempt, got: %v", err)
	}
	if attempts != 3 {
		t.Fatalf("expected 3 attempts, got: %d", attempts)
	}
}

func TestPacerNonTransientFailsFast(t *testing.T) {
	pacer := NewPacer(PacerConfig{
		MinSleep:    5 * time.Millisecond,
		MaxSleep:    50 * time.Millisecond,
		MaxAttempts: 4,
	})

	attempts := 0
	err := pacer.ExecuteWithRetry(context.Background(), "test-fail-fast", func(attempt int) error {
		attempts++
		return errors.New("401 unauthorized")
	})

	if err == nil {
		t.Fatalf("expected error, got nil")
	}
	if attempts != 1 {
		t.Fatalf("expected fail fast (1 attempt), got: %d", attempts)
	}
}

func TestParseRetryAfter(t *testing.T) {
	hdr := http.Header{}
	hdr.Set("Retry-After", "15")

	wait := ParseRetryAfterHeader(hdr)
	if wait != 15*time.Second {
		t.Fatalf("expected 15s wait, got: %v", wait)
	}
}

func TestRcloneMimeTypes(t *testing.T) {
	tests := []struct {
		name     string
		expected string
	}{
		{"movie.mp4", "video/mp4"},
		{"series.mkv", "video/x-matroska"},
		{"song.mp3", "audio/mpeg"},
		{"archive.7z", "application/x-7z-compressed"},
		{"subtitles.srt", "application/x-subrip"},
		{"unknown.xyz123", "application/octet-stream"},
	}

	for _, tc := range tests {
		actual := RcloneMimeType(tc.name)
		if actual != tc.expected {
			t.Errorf("for %s, expected %s, got %s", tc.name, tc.expected, actual)
		}
	}
}
