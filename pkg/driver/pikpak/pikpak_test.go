package pikpak

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"uploaderplus/internal/config"
)

func TestPikPakGCIDAndCaptchaSign(t *testing.T) {
	data := []byte("hello pikpak gcid verification")
	tmpFile := filepath.Join(t.TempDir(), "sample.bin")
	if err := os.WriteFile(tmpFile, data, 0600); err != nil {
		t.Fatalf("write temp file: %v", err)
	}
	gcid, err := calcPikPakGCID(tmpFile, int64(len(data)))
	if err != nil {
		t.Fatalf("calcPikPakGCID failed: %v", err)
	}
	if len(gcid) != 40 {
		t.Fatalf("expected 40-char uppercase SHA-1 GCID hex, got %q", gcid)
	}

	sign := computePikPakCaptchaSign(rclonePikPakClientID, "1700000000000")
	if !strings.HasPrefix(sign, "1.") || len(sign) != 34 {
		t.Fatalf("unexpected captcha sign format: sign=%q", sign)
	}
}

func TestPikPakPersonalAccessTokenDirectBearer(t *testing.T) {
	samplePAT := "eyJhbGciOiJSUzI1NiIsImtpZCI6InRlc3QifQ.eyJzdWIiOiJ1c2VyXzEyMyIsImV4cCI6MTkwMDAwMDAwMH0.signature_segment_here"

	// Pasted into RefreshToken alongside Username/Pass must be used directly without password signin
	mgr := NewPikPakManager(config.UploadConfig{
		Title:        "marufpikpak",
		Username:     "user@example.com",
		Pass:         "secret",
		RefreshToken: samplePAT,
	})
	tok, capTok, err := mgr.GetAccessToken(context.Background())
	if err != nil {
		t.Fatalf("GetAccessToken with PAT failed: %v", err)
	}
	if tok != samplePAT {
		t.Fatalf("expected direct PAT %q, got %q", samplePAT, tok)
	}
	if capTok != "" {
		t.Fatalf("expected empty captcha token for direct PAT, got %q", capTok)
	}

	// Also works with Bearer prefix or inside JSON
	mgrBearer := NewPikPakManager(config.UploadConfig{
		RefreshToken: "Bearer " + samplePAT,
	})
	tok2, _, err := mgrBearer.GetAccessToken(context.Background())
	if err != nil || tok2 != samplePAT {
		t.Fatalf("Bearer-prefixed PAT failed: tok=%q err=%v", tok2, err)
	}
}
