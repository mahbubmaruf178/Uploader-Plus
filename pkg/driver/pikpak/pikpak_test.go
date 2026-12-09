package pikpak

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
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
