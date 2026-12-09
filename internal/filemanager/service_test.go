package filemanager

import (
	"os"
	"path/filepath"
	"testing"
)

func TestFileManagerOperations(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "fm_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	svc := NewServiceWithRoot(tempDir)

	// Test Mkdir within jail
	if err := svc.Mkdir(tempDir, "test_folder"); err != nil {
		t.Fatalf("Mkdir failed: %v", err)
	}

	folderPath := filepath.Join(tempDir, "test_folder")
	if info, err := os.Stat(folderPath); err != nil || !info.IsDir() {
		t.Errorf("Expected folder to exist at %s", folderPath)
	}

	// Test ListDirectory within jail
	_, items, err := svc.ListDirectory(tempDir)
	if err != nil {
		t.Fatalf("ListDirectory failed: %v", err)
	}
	if len(items) != 1 || items[0].Name != "test_folder" {
		t.Errorf("Unexpected directory list result: %+v", items)
	}

	// Test Rename within jail
	if err := svc.Rename(tempDir, "test_folder", "renamed_folder"); err != nil {
		t.Fatalf("Rename failed: %v", err)
	}

	renamedPath := filepath.Join(tempDir, "renamed_folder")
	if info, err := os.Stat(renamedPath); err != nil || !info.IsDir() {
		t.Errorf("Expected renamed folder to exist at %s", renamedPath)
	}

	// Test Delete within jail
	if err := svc.Delete(tempDir, "renamed_folder"); err != nil {
		t.Fatalf("Delete failed: %v", err)
	}

	if _, err := os.Stat(renamedPath); !os.IsNotExist(err) {
		t.Errorf("Expected folder to be deleted")
	}
}

func TestListDirectoryRejectsEscape(t *testing.T) {
	root := t.TempDir()
	svc := NewServiceWithRoot(root)

	// Attempt to list parent directory outside download root
	parentDir := filepath.Dir(root)
	if _, _, err := svc.ListDirectory(parentDir); err == nil {
		t.Fatal("expected path outside download root to fail")
	}

	// Attempt traversal with ..
	escapeDir := filepath.Join(root, "..", "windows")
	if _, _, err := svc.ListDirectory(escapeDir); err == nil {
		t.Fatal("expected escape path with .. to fail")
	}

	// Attempt to read file outside root
	if _, err := svc.ReadFile(filepath.Join(parentDir, "secret.txt")); err == nil {
		t.Fatal("expected read outside root to fail")
	}

	// Attempt to delete outside root
	if err := svc.Delete(parentDir, "Documents"); err == nil {
		t.Fatal("expected delete outside root to fail")
	}
}

func TestFileManagerItemCountAndBatchDelete(t *testing.T) {
	root := t.TempDir()
	svc := NewServiceWithRoot(root)

	// Create subfolder with 2 files inside
	subDir := filepath.Join(root, "folder_a")
	if err := os.Mkdir(subDir, 0755); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(subDir, "f1.txt"), []byte("1"), 0644)
	_ = os.WriteFile(filepath.Join(subDir, "f2.txt"), []byte("2"), 0644)

	// Also create a standalone file
	_ = os.WriteFile(filepath.Join(root, "standalone.txt"), []byte("hi"), 0644)

	// Check ListDirectory item count
	_, items, err := svc.ListDirectory(root)
	if err != nil {
		t.Fatal(err)
	}

	var foundFolder bool
	for _, item := range items {
		if item.Name == "folder_a" {
			foundFolder = true
			if item.ItemCount != 2 {
				t.Errorf("expected folder_a to have ItemCount=2, got %d", item.ItemCount)
			}
		}
	}
	if !foundFolder {
		t.Error("folder_a not found in directory listing")
	}

	// Test BatchDelete
	deleted, err := svc.BatchDelete(root, []string{"folder_a", "standalone.txt"})
	if err != nil {
		t.Fatalf("BatchDelete error: %v", err)
	}
	if deleted != 2 {
		t.Errorf("expected 2 deleted items, got %d", deleted)
	}
}
