package api

import (
	"context"
	"encoding/base64"
	"fmt"
	"strings"
	"testing"
	"time"

	copy2 "uploaderplus/internal/copy"
)

func TestCompactFolderSyncSummaryStripsPlannedActionsAndCapsErrors(t *testing.T) {
	errs := make([]string, 35)
	for i := range errs {
		errs[i] = fmt.Sprintf("err-%d", i)
	}
	actions := make([]copy2.SyncPlanAction, 100)
	orig := &copy2.FolderSyncSummary{
		Mode:             "sync",
		CompletedFiles:   42,
		FailedFiles:      35,
		BytesTransferred: 123456,
		PlannedActions:   actions,
		Errors:           errs,
	}

	compact := compactFolderSyncSummary(orig)
	if compact == nil {
		t.Fatal("expected non-nil compact summary")
	}
	if len(compact.PlannedActions) != 0 {
		t.Fatalf("expected PlannedActions stripped, got %d", len(compact.PlannedActions))
	}
	if len(compact.Errors) != maxStoredSyncSummaryErrors {
		t.Fatalf("expected %d errors retained, got %d", maxStoredSyncSummaryErrors, len(compact.Errors))
	}
	if compact.CompletedFiles != 42 || compact.FailedFiles != 35 || compact.BytesTransferred != 123456 {
		t.Fatalf("counts should be preserved: %+v", compact)
	}
	// Original summary must not be mutated
	if len(orig.PlannedActions) != 100 || len(orig.Errors) != 35 {
		t.Fatalf("original summary was unexpectedly mutated")
	}
}

func TestHostUploadTaskContextCleanupAndPruning(t *testing.T) {
	// Clear any leftover entries from other tests
	activeUploads.Range(func(k, _ any) bool {
		activeUploads.Delete(k)
		return true
	})
	defer activeUploads.Range(func(k, _ any) bool {
		activeUploads.Delete(k)
		return true
	})

	ctx, cancel := context.WithCancel(context.Background())
	task := &HostUploadTask{ID: "ctx_test", Status: "UPLOADING", Ctx: ctx, Cancel: cancel}
	task.MarkCompleted(map[string]any{"ok": true})
	if ctx.Err() == nil {
		t.Fatal("expected MarkCompleted to cancel task context")
	}
	if task.Ctx != nil || task.Cancel != nil {
		t.Fatal("expected MarkCompleted to nil Ctx and Cancel")
	}

	base := time.Now().Add(-time.Hour)
	for i := 0; i < 4; i++ {
		id := fmt.Sprintf("act_%d", i)
		activeUploads.Store(id, &HostUploadTask{ID: id, Status: "UPLOADING", CreatedAt: base, UpdatedAt: base})
	}
	for i := 0; i < 260; i++ {
		id := fmt.Sprintf("fin_%04d", i)
		ts := base.Add(time.Duration(i) * time.Second)
		activeUploads.Store(id, &HostUploadTask{ID: id, Status: "COMPLETED", CreatedAt: ts, UpdatedAt: ts})
	}

	pruneFinishedHostUploads()

	activeCount := 0
	finishedCount := 0
	activeUploads.Range(func(_, v any) bool {
		ht := v.(*HostUploadTask)
		if isHostUploadFinished(ht.Status) {
			finishedCount++
		} else {
			activeCount++
		}
		return true
	})
	if activeCount != 4 {
		t.Fatalf("expected all 4 active tasks preserved, got %d", activeCount)
	}
	if finishedCount != maxFinishedHostUploadsInMemory {
		t.Fatalf("expected %d finished tasks retained, got %d", maxFinishedHostUploadsInMemory, finishedCount)
	}
}

func TestDecodeTorrentBase64Enforces10MiBLimit(t *testing.T) {
	small := base64.StdEncoding.EncodeToString([]byte("d8:announce10:http://a.be"))
	if data, err := decodeTorrentBase64(small); err != nil || len(data) == 0 {
		t.Fatalf("expected small torrent payload to decode cleanly, got err=%v", err)
	}

	// Oversized string (> 10 MiB decoded) should fail before decoding
	oversizedLen := ((maxTorrentPayloadBytes + 1024) / 3) * 4
	oversized := strings.Repeat("A", oversizedLen)
	if _, err := decodeTorrentBase64(oversized); err == nil {
		t.Fatal("expected error for >10 MiB torrent payload")
	}
}
