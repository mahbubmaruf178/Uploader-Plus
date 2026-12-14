package protondrive

import (
	"testing"
	"time"

	"uploaderplus/internal/config"
)

func TestResolveTwoFACode(t *testing.T) {
	now := time.Unix(1700000000, 0)

	// 6-digit OTP code passes through directly
	if got := ResolveTwoFACode(" 123 456 ", now); got != "123456" {
		t.Fatalf("expected 123456, got %q", got)
	}

	// Blank stays blank
	if got := ResolveTwoFACode("   ", now); got != "" {
		t.Fatalf("expected empty, got %q", got)
	}

	// Base32 TOTP secret computes a 6-digit numeric code
	code := ResolveTwoFACode("JBSWY3DPEHPK3PXP", now)
	if len(code) != 6 {
		t.Fatalf("expected 6-digit TOTP code from Base32 secret, got %q", code)
	}
	for _, r := range code {
		if r < '0' || r > '9' {
			t.Fatalf("expected numeric TOTP code, got %q", code)
		}
	}
}

func TestNewProtonDriveManagerFields(t *testing.T) {
	mgr := NewProtonDriveManager(&config.UploadConfig{
		Username:     "user@proton.me",
		Pass:         "my-password",
		TwoFA:        "654321",
		SharePwd:     "mailbox-pass",
		DeviceID:     "uid-123",
		RefreshToken: "ref-456",
		RootFolderID: "folder-abc",
	})
	if mgr.Username != "user@proton.me" || mgr.Password != "my-password" || mgr.TwoFA != "654321" || mgr.MailboxPassword != "mailbox-pass" {
		t.Fatalf("unexpected ProtonDriveManager fields: %+v", mgr)
	}
	if mgr.ClientUID != "uid-123" || mgr.RefreshToken != "ref-456" || mgr.RootFolderID != "folder-abc" {
		t.Fatalf("unexpected compatibility fields: %+v", mgr)
	}
}
