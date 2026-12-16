package cloud

import (
	"context"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
)

func TestCloudDownloader_ProgressAndCompletion(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "cloud_dl_ok_*")
	if err != nil {
		t.Fatalf("MkdirTemp failed: %v", err)
	}
	defer os.RemoveAll(tempDir)

	repo, err := persistence.NewRepository(filepath.Join(tempDir, "test.db"))
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer repo.Close()

	bus := events.NewBus()
	d := NewDownloader(repo, bus)

	var (
		mu         sync.Mutex
		progresses []events.Task
		completed  = make(chan *events.Task, 1)
		failed     = make(chan string, 1)
	)

	bus.Subscribe(events.EventTaskProgress, func(evt events.Event) {
		if evt.Task != nil {
			mu.Lock()
			progresses = append(progresses, *evt.Task)
			mu.Unlock()
		}
	})
	bus.Subscribe(events.EventTaskCompleted, func(evt events.Event) {
		if evt.Task != nil {
			completed <- evt.Task
		}
	})
	bus.Subscribe(events.EventTaskFailed, func(evt events.Event) {
		failed <- evt.Error
	})

	d.downloadFn = func(_ context.Context, host, title, fileID, dstPath string, progressCb config.HostUploadProgressFunc) error {
		if host != "mega" || title != "MyMega" || fileID != "node123" {
			t.Errorf("unexpected metadata: host=%q title=%q fileID=%q", host, title, fileID)
		}
		if progressCb != nil {
			progressCb(512, 1024, 256, 50)
		}
		return os.WriteFile(dstPath, make([]byte, 1024), 0o644)
	}

	destPath := filepath.Join(tempDir, "movie.mp4")
	task := &events.Task{
		ID:          "cloud-task-1",
		Name:        "movie.mp4",
		URL:         "cloud://mega/node123",
		Destination: destPath,
		Engine:      events.EngineTypeCloud,
		Status:      events.StatusQueued,
		Headers: map[string]string{
			"X-Cloud-Host":   "mega",
			"X-Cloud-Title":  "MyMega",
			"X-Cloud-FileID": "node123",
		},
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
	if err := repo.SaveTask(task); err != nil {
		t.Fatalf("SaveTask failed: %v", err)
	}

	if err := d.Start(context.Background(), task); err != nil {
		t.Fatalf("Start failed: %v", err)
	}

	var doneTask *events.Task
	select {
	case doneTask = <-completed:
	case errMsg := <-failed:
		t.Fatalf("unexpected EventTaskFailed: %s", errMsg)
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for EventTaskCompleted")
	}

	if doneTask.Status != events.StatusCompleted {
		t.Fatalf("expected StatusCompleted, got %s", doneTask.Status)
	}
	if doneTask.Progress != 1.0 || doneTask.Downloaded != 1024 || doneTask.Size != 1024 {
		t.Fatalf("unexpected completed stats: %+v", doneTask)
	}
	if _, err := os.Stat(destPath); err != nil {
		t.Fatalf("expected final destination file to exist: %v", err)
	}
	if _, err := os.Stat(destPath + ".part"); !os.IsNotExist(err) {
		t.Fatalf("expected .part file to be removed, stat err=%v", err)
	}

	mu.Lock()
	defer mu.Unlock()
	sawMidProgress := false
	for _, p := range progresses {
		if p.Downloaded == 512 && p.Size == 1024 && p.Progress == 0.5 && p.SpeedDL == 256 && p.ETA == 2 {
			sawMidProgress = true
			break
		}
	}
	if !sawMidProgress {
		t.Fatalf("expected EventTaskProgress with 50%% progress/speed/ETA, got %+v", progresses)
	}
}

func TestCloudDownloader_CancelRemovesPartAndSkipsFailure(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "cloud_dl_cancel_*")
	if err != nil {
		t.Fatalf("MkdirTemp failed: %v", err)
	}
	defer os.RemoveAll(tempDir)

	repo, err := persistence.NewRepository(filepath.Join(tempDir, "test.db"))
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer repo.Close()

	bus := events.NewBus()
	d := NewDownloader(repo, bus)

	started := make(chan struct{})
	stopped := make(chan struct{})
	failed := make(chan string, 1)

	bus.Subscribe(events.EventTaskFailed, func(evt events.Event) {
		failed <- evt.Error
	})

	d.downloadFn = func(ctx context.Context, _, _, _, dstPath string, _ config.HostUploadProgressFunc) error {
		if err := os.WriteFile(dstPath, []byte("partial"), 0o644); err != nil {
			return err
		}
		close(started)
		<-ctx.Done()
		close(stopped)
		return ctx.Err()
	}

	destPath := filepath.Join(tempDir, "canceled.mp4")
	task := &events.Task{
		ID:          "cloud-task-cancel",
		Name:        "canceled.mp4",
		URL:         "cloud://mega/node456",
		Destination: destPath,
		Engine:      events.EngineTypeCloud,
		Status:      events.StatusQueued,
		Headers: map[string]string{
			"X-Cloud-Host":   "mega",
			"X-Cloud-FileID": "node456",
		},
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}
	if err := repo.SaveTask(task); err != nil {
		t.Fatalf("SaveTask failed: %v", err)
	}

	if err := d.Start(context.Background(), task); err != nil {
		t.Fatalf("Start failed: %v", err)
	}

	<-started
	if err := d.Cancel(context.Background(), task); err != nil {
		t.Fatalf("Cancel failed: %v", err)
	}
	<-stopped

	// Wait briefly to ensure goroutine cleanup finishes and does not emit EventTaskFailed.
	select {
	case errMsg := <-failed:
		t.Fatalf("did not expect EventTaskFailed on cancel, got: %s", errMsg)
	case <-time.After(150 * time.Millisecond):
	}

	if _, err := os.Stat(destPath + ".part"); !os.IsNotExist(err) {
		t.Fatalf("expected .part file to be deleted on cancel, stat err=%v", err)
	}
}
