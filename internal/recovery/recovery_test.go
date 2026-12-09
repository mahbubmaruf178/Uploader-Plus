package recovery

import (
	"os"
	"path/filepath"
	"testing"
	"time"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
)

func TestCrashRecovery_ReconcilesInterruptedTask(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "recovery_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	dbPath := filepath.Join(tempDir, "test_downloads.db")
	repo, err := persistence.NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer repo.Close()

	destPath := filepath.Join(tempDir, "interrupted.bin")
	partPath := destPath + ".part"

	// Create a dummy .part file with 2048 bytes written before crash
	dummyData := make([]byte, 2048)
	if err := os.WriteFile(partPath, dummyData, 0644); err != nil {
		t.Fatalf("Failed to write dummy part file: %v", err)
	}

	// Save task record with status DOWNLOADING (simulating process crash during download)
	task := &events.Task{
		ID:          "task-crash-1",
		Name:        "interrupted.bin",
		URL:         "https://example.com/interrupted.bin",
		Destination: destPath,
		Engine:      events.EngineTypeHTTP,
		Size:        4096,
		Downloaded:  3000, // Database had optimistic estimate, but disk has 2048
		Status:      events.StatusDownloading,
		Progress:    0.75,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}
	if err := repo.SaveTask(task); err != nil {
		t.Fatalf("SaveTask failed: %v", err)
	}

	// Run recovery subsystem
	rec := NewSubsystem(repo)
	if err := rec.RecoverOnStartup(); err != nil {
		t.Fatalf("RecoverOnStartup failed: %v", err)
	}

	// Retrieve reconciled task
	reconciled, err := repo.GetTask("task-crash-1")
	if err != nil {
		t.Fatalf("GetTask failed: %v", err)
	}

	if reconciled.Status != events.StatusQueued {
		t.Errorf("Expected reconciled status to be QUEUED, got %s", reconciled.Status)
	}
	if reconciled.Downloaded != 2048 {
		t.Errorf("Expected reconciled downloaded bytes to be adjusted to 2048, got %d", reconciled.Downloaded)
	}
}
