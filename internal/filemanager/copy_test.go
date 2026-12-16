package filemanager

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCopyOrMoveSkipIfExistsAndRecursive(t *testing.T) {
	root := t.TempDir()
	svc := NewServiceWithRoot(root)

	srcDir := filepath.Join(root, "left")
	dstDir := filepath.Join(root, "right")
	if err := os.MkdirAll(filepath.Join(srcDir, "sub"), 0755); err != nil {
		t.Fatalf("mkdir src: %v", err)
	}
	if err := os.MkdirAll(dstDir, 0755); err != nil {
		t.Fatalf("mkdir dst: %v", err)
	}
	if err := os.WriteFile(filepath.Join(srcDir, "a.txt"), []byte("new-content"), 0644); err != nil {
		t.Fatalf("write src a.txt: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dstDir, "a.txt"), []byte("existing"), 0644); err != nil {
		t.Fatalf("write dst a.txt: %v", err)
	}
	if err := os.WriteFile(filepath.Join(srcDir, "sub", "b.txt"), []byte("nested"), 0644); err != nil {
		t.Fatalf("write nested: %v", err)
	}

	// Skip when destination exists
	skipped, err := svc.CopyOrMove("left", "a.txt", "right", false, true)
	if err != nil || !skipped {
		t.Fatalf("expected skipped=true, err=nil; got skipped=%v, err=%v", skipped, err)
	}
	got, _ := os.ReadFile(filepath.Join(dstDir, "a.txt"))
	if string(got) != "existing" {
		t.Fatalf("expected existing content preserved, got %q", string(got))
	}

	// Overwrite when skipIfExists is false
	skipped, err = svc.CopyOrMove("left", "a.txt", "right", false, false)
	if err != nil || skipped {
		t.Fatalf("expected skipped=false, err=nil; got skipped=%v, err=%v", skipped, err)
	}
	got, _ = os.ReadFile(filepath.Join(dstDir, "a.txt"))
	if string(got) != "new-content" {
		t.Fatalf("expected overwritten content, got %q", string(got))
	}

	// Recursive folder copy
	skipped, err = svc.CopyOrMove("left", "sub", "right", false, true)
	if err != nil || skipped {
		t.Fatalf("expected folder copy success; got skipped=%v, err=%v", skipped, err)
	}
	gotNested, err := os.ReadFile(filepath.Join(dstDir, "sub", "b.txt"))
	if err != nil || string(gotNested) != "nested" {
		t.Fatalf("expected nested file copied, got %q (err=%v)", string(gotNested), err)
	}
}
