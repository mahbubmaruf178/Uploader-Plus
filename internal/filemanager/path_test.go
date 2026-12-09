package filemanager

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestValidateSafePath(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "sandbox_test_*")
	if err != nil {
		t.Fatalf("failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	subDir := filepath.Join(tempDir, "subfolder")
	_ = os.MkdirAll(subDir, 0755)
	testFile := filepath.Join(subDir, "video.mp4")
	_ = os.WriteFile(testFile, []byte("data"), 0644)

	// Valid subpath
	resolved, err := ValidateSafePath(tempDir, "subfolder/video.mp4")
	if err != nil {
		t.Fatalf("expected valid subpath to succeed, got: %v", err)
	}
	if !strings.EqualFold(resolved, testFile) {
		t.Errorf("expected %s, got %s", testFile, resolved)
	}

	// Valid empty path resolves to base
	resolvedBase, err := ValidateSafePath(tempDir, "")
	if err != nil {
		t.Fatalf("expected empty path to succeed, got: %v", err)
	}
	if !strings.EqualFold(resolvedBase, tempDir) {
		t.Errorf("expected %s, got %s", tempDir, resolvedBase)
	}

	// Path traversal attack with ..
	_, err = ValidateSafePath(tempDir, "../../../etc/passwd")
	if err == nil {
		t.Fatalf("expected path traversal attack to fail")
	}

	// Traversal inside subfolder
	_, err = ValidateSafePath(tempDir, "subfolder/../../outside.txt")
	if err == nil {
		t.Fatalf("expected nested traversal to fail")
	}

	// Null byte injection attack
	_, err = ValidateSafePath(tempDir, "subfolder/video.mp4\x00.exe")
	if err == nil {
		t.Fatalf("expected null byte injection to fail")
	}
}
