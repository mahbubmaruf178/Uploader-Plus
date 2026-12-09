package syncrunner

import (
	"context"
	"sync"
	"testing"
	"time"

	copy2 "uploaderplus/internal/copy"
)

func TestRunner_OnceVsWatchSchedulingAndPersistence(t *testing.T) {
	var savedJSON string
	var mu sync.Mutex
	var execCalls []string
	doneCh := make(chan string, 4)

	r := NewRunner(Callbacks{
		LoadRaw: func() (string, error) {
			mu.Lock()
			defer mu.Unlock()
			return savedJSON, nil
		},
		SaveRaw: func(raw string) error {
			mu.Lock()
			defer mu.Unlock()
			savedJSON = raw
			return nil
		},
		Execute: func(ctx context.Context, req copy2.CopyFolderRequest, cb copy2.FolderSyncProgressFunc) (*copy2.FolderSyncSummary, error) {
			mu.Lock()
			execCalls = append(execCalls, req.SrcFolderName)
			mu.Unlock()
			doneCh <- req.SrcFolderName
			return &copy2.FolderSyncSummary{
				CheckedFiles:   5,
				CompletedFiles: 2,
				SkippedFiles:   3,
			}, nil
		},
	})

	// 1. Create a 1-time task (run_mode: "once")
	onceTask, err := r.CreateTask(SyncTask{
		Name:          "One-Time Backup",
		Enabled:       true,
		RunMode:       RunModeOnce,
		Mode:          copy2.SyncModeCopy,
		SrcHostname:   "google_drive",
		SrcFolderID:   "fld1",
		SrcFolderName: "Archive",
		DstHostname:   "mega",
	})
	if err != nil {
		t.Fatalf("CreateTask once failed: %v", err)
	}
	if onceTask.NextRunAt != "" {
		t.Fatalf("expected once task to have empty NextRunAt, got %q", onceTask.NextRunAt)
	}

	// 2. Create a watch task (run_mode: "watch")
	watchTask, err := r.CreateTask(SyncTask{
		Name:            "Watch Incoming",
		Enabled:         true,
		RunMode:         RunModeWatch,
		IntervalMinutes: 5,
		Mode:            copy2.SyncModeCopy,
		SrcHostname:     "google_drive",
		SrcFolderID:     "fld2",
		SrcFolderName:   "Incoming",
		DstHostname:     "onedrive",
	})
	if err != nil {
		t.Fatalf("CreateTask watch failed: %v", err)
	}
	if watchTask.NextRunAt == "" {
		t.Fatalf("expected watch task to schedule NextRunAt")
	}

	// 3. TriggerDueTasks 10 minutes in the future -> ONLY the watch task should trigger, NEVER the once task!
	triggered := r.TriggerDueTasks(context.Background(), time.Now().Add(10*time.Minute))
	if triggered != 1 {
		t.Fatalf("expected exactly 1 watch task triggered, got %d", triggered)
	}
	select {
	case folder := <-doneCh:
		if folder != "Incoming" {
			t.Fatalf("expected Incoming watch task to run, got %q", folder)
		}
	case <-time.After(2 * time.Second):
		t.Fatalf("timed out waiting for watch task execution")
	}

	// Wait briefly for state update + persistence
	time.Sleep(50 * time.Millisecond)

	// 4. Reload a brand-new Runner from savedJSON and verify both tasks persisted
	r2 := NewRunner(Callbacks{
		LoadRaw: func() (string, error) {
			mu.Lock()
			defer mu.Unlock()
			return savedJSON, nil
		},
	})
	loaded := r2.ListTasks()
	if len(loaded) != 2 {
		t.Fatalf("expected 2 persisted tasks, got %d", len(loaded))
	}
	var foundWatch *SyncTask
	for i := range loaded {
		if loaded[i].ID == watchTask.ID {
			foundWatch = &loaded[i]
		}
	}
	if foundWatch == nil || foundWatch.TotalRuns != 1 || foundWatch.TotalFilesSynced != 2 {
		t.Fatalf("unexpected persisted watch task stats: %+v", foundWatch)
	}
}
