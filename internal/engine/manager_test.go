package engine

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
	"uploaderplus/internal/events"
)

func TestDownloadManager_TaskLifecycle(t *testing.T) {
	// Create mock HTTP server that streams slowly so task is actively DOWNLOADING when paused
	releaseCh := make(chan struct{})
	defer close(releaseCh)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Accept-Ranges", "bytes")
		w.Header().Set("Content-Length", "1024")
		w.WriteHeader(http.StatusOK)
		if r.Method == http.MethodHead {
			return
		}
		_, _ = w.Write(make([]byte, 256))
		if fl, ok := w.(http.Flusher); ok {
			fl.Flush()
		}
		select {
		case <-releaseCh:
		case <-r.Context().Done():
			return
		}
		_, _ = w.Write(make([]byte, 768))
	}))
	defer server.Close()

	tempDir, err := os.MkdirTemp("", "dm_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	dbPath := filepath.Join(tempDir, "dm_test.db")
	dm, err := NewDownloadManager(tempDir, dbPath)
	if err != nil {
		t.Fatalf("NewDownloadManager failed: %v", err)
	}
	defer dm.Close()

	ctx := context.Background()
	task, err := dm.CreateTask(ctx, "sample.bin", server.URL+"/sample.bin", "", tempDir, events.EngineTypeHTTP)
	if err != nil {
		t.Fatalf("CreateTask failed: %v", err)
	}

	if task.ID == "" {
		t.Errorf("Expected valid task ID, got empty")
	}

	// Wait for task to be stored
	time.Sleep(50 * time.Millisecond)

	tasks, err := dm.GetAllTasks()
	if err != nil {
		t.Fatalf("GetAllTasks failed: %v", err)
	}
	if len(tasks) != 1 {
		t.Errorf("Expected 1 task in database, got %d", len(tasks))
	}

	if err := dm.PauseTask(ctx, task.ID); err != nil {
		t.Fatalf("PauseTask failed: %v", err)
	}

	pausedTask, _ := dm.GetTask(task.ID)
	if pausedTask.Status != events.StatusPaused {
		t.Errorf("Expected task to be PAUSED, got %s", pausedTask.Status)
	}

	if err := dm.DeleteTask(ctx, task.ID, true); err != nil {
		t.Fatalf("DeleteTask failed: %v", err)
	}

	remainingTasks, _ := dm.GetAllTasks()
	if len(remainingTasks) != 0 {
		t.Errorf("Expected 0 tasks after delete, got %d", len(remainingTasks))
	}
}

func TestDownloadManager_RedownloadChecksDisk(t *testing.T) {
	payload := make([]byte, 2048)
	for i := range payload {
		payload[i] = byte(i % 251)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Accept-Ranges", "bytes")
		w.Header().Set("Content-Length", "2048")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payload)
	}))
	defer server.Close()

	tempDir, err := os.MkdirTemp("", "dm_redl_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	dbPath := filepath.Join(tempDir, "dm_redl.db")
	dm, err := NewDownloadManager(tempDir, dbPath)
	if err != nil {
		t.Fatalf("NewDownloadManager failed: %v", err)
	}
	defer dm.Close()

	ctx := context.Background()
	destPath := filepath.Join(tempDir, "video.mp4")

	// Seed a completed task in DB with the file still present on disk
	if err := os.WriteFile(destPath, payload, 0644); err != nil {
		t.Fatalf("Failed to write existing file: %v", err)
	}
	completedTask := &events.Task{
		ID:          "task_completed_1",
		Name:        "video.mp4",
		URL:         server.URL + "/video.mp4",
		Destination: destPath,
		Engine:      events.EngineTypeHTTP,
		Status:      events.StatusCompleted,
		Size:        int64(len(payload)),
		Downloaded:  int64(len(payload)),
		Progress:    1.0,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}
	if err := dm.Repo().SaveTask(completedTask); err != nil {
		t.Fatalf("SaveTask failed: %v", err)
	}

	// 1. File exists on disk & forceRedownload=false -> should return ErrFileAlreadyExists
	_, err = dm.CreateTaskWithOptions(ctx, "video.mp4", server.URL+"/video.mp4", "", tempDir, events.EngineTypeHTTP, 4, nil, false, false)
	var existsErr *ErrFileAlreadyExists
	if !errors.As(err, &existsErr) {
		t.Fatalf("Expected ErrFileAlreadyExists when file exists on disk, got: %v", err)
	}
	if existsErr.TaskID != completedTask.ID || existsErr.FileSize != int64(len(payload)) {
		t.Errorf("Unexpected ErrFileAlreadyExists fields: %+v", existsErr)
	}

	// 2. File exists on disk & forceRedownload=true -> should remove old record and create a new task
	forcedTask, err := dm.CreateTaskWithOptions(ctx, "video.mp4", server.URL+"/video.mp4", "", tempDir, events.EngineTypeHTTP, 4, nil, false, true)
	if err != nil {
		t.Fatalf("Expected force redownload to succeed, got error: %v", err)
	}
	if forcedTask.ID == completedTask.ID {
		t.Errorf("Expected new task ID on force redownload, got old ID %s", forcedTask.ID)
	}
	_ = dm.DeleteTask(ctx, forcedTask.ID, true)

	// 3. Completed task in DB, but file is deleted from disk -> should auto-redownload without prompting
	if err := dm.Repo().SaveTask(completedTask); err != nil {
		t.Fatalf("SaveTask failed: %v", err)
	}
	_ = os.Remove(destPath)

	autoRedlTask, err := dm.CreateTaskWithOptions(ctx, "video.mp4", server.URL+"/video.mp4", "", tempDir, events.EngineTypeHTTP, 4, nil, false, false)
	if err != nil {
		t.Fatalf("Expected auto-redownload when file is missing on disk, got error: %v", err)
	}
	if autoRedlTask.ID == completedTask.ID {
		t.Errorf("Expected new task ID when file is missing on disk, got old ID %s", autoRedlTask.ID)
	}
	_ = dm.DeleteTask(ctx, autoRedlTask.ID, true)
}

func TestDownloadManager_CreateTaskWithConfig_SkipAutoUpload(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", "128")
		w.WriteHeader(http.StatusOK)
		if r.Method != http.MethodHead {
			_, _ = w.Write(make([]byte, 128))
		}
	}))
	defer server.Close()

	tempDir, err := os.MkdirTemp("", "dm_skip_auto_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	dbPath := filepath.Join(tempDir, "dm_skip_auto.db")
	dm, err := NewDownloadManager(tempDir, dbPath)
	if err != nil {
		t.Fatalf("NewDownloadManager failed: %v", err)
	}
	defer dm.Close()

	ctx := context.Background()
	task, err := dm.CreateTaskWithConfig(ctx, CreateTaskOpts{
		Name:           "cloud-file.bin",
		URL:            server.URL + "/cloud-file.bin",
		DestDir:        tempDir,
		EngineType:     events.EngineTypeHTTP,
		Connections:    2,
		SkipAutoUpload: true,
	})
	if err != nil {
		t.Fatalf("CreateTaskWithConfig failed: %v", err)
	}
	if !task.SkipAutoUpload {
		t.Fatal("expected returned task to have SkipAutoUpload=true")
	}

	persisted, err := dm.Repo().GetTask(task.ID)
	if err != nil {
		t.Fatalf("GetTask failed: %v", err)
	}
	if !persisted.SkipAutoUpload {
		t.Fatal("expected persisted task in SQLite to have SkipAutoUpload=true")
	}
	_ = dm.DeleteTask(ctx, task.ID, true)
}
