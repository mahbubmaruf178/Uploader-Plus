package storage

import (
	"os"
	"path/filepath"
	"testing"
)

func TestFileWriter_RandomAccessAndAtomicRename(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "storage_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	targetPath := filepath.Join(tempDir, "final_file.txt")
	fw := NewFileWriter(targetPath)

	if err := fw.Open(); err != nil {
		t.Fatalf("Failed to open file writer: %v", err)
	}

	if err := fw.Preallocate(1024); err != nil {
		t.Fatalf("Failed to preallocate: %v", err)
	}

	chunk1 := []byte("Hello, ")
	chunk2 := []byte("World!")

	// Write chunk 2 at offset 7 first (out-of-order random access write)
	if _, err := fw.WriteAt(chunk2, 7); err != nil {
		t.Fatalf("Failed to WriteAt offset 7: %v", err)
	}

	// Write chunk 1 at offset 0
	if _, err := fw.WriteAt(chunk1, 0); err != nil {
		t.Fatalf("Failed to WriteAt offset 0: %v", err)
	}

	if err := fw.Finalize(); err != nil {
		t.Fatalf("Failed to finalize file writer: %v", err)
	}

	// Read final target file
	content, err := os.ReadFile(targetPath)
	if err != nil {
		t.Fatalf("Failed to read target file: %v", err)
	}

	expectedPrefix := "Hello, World!"
	if string(content[:len(expectedPrefix)]) != expectedPrefix {
		t.Errorf("Expected prefix %q, got %q", expectedPrefix, string(content[:len(expectedPrefix)]))
	}

	// Verify .part file is removed
	if _, err := os.Stat(targetPath + ".part"); !os.IsNotExist(err) {
		t.Errorf("Expected .part file to be removed after Finalize")
	}
}
