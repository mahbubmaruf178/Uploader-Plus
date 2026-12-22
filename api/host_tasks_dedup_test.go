package api

import (
	"testing"

	"uploaderplus/internal/automotion"
)

func TestPrepareResumedHostUpload_SyntheticCopyPathNoStatError(t *testing.T) {
	task := &HostUploadTask{
		ID:       "copy_test_1",
		FilePath: "[Copy] mega ➔ protondrive (yolonda)",
		Status:   "UPLOADING",
	}
	if prepareResumedHostUpload(task) {
		t.Fatalf("expected synthetic cross-host copy path not to auto-resume")
	}
	if task.Status != "FAILED" || task.Error == "" {
		t.Fatalf("expected FAILED status with message, got status=%q err=%q", task.Status, task.Error)
	}
}

func TestHasActiveUploadForTarget_DetectsManualAndAutoMotionDuplicates(t *testing.T) {
	const testID = "manual_dedup_test_1"
	const path = `C:\Downloads\UploaderPlus\sample.mp4`
	activeUploads.Store(testID, &HostUploadTask{
		ID: testID, Hostname: "telegram", AccountTitle: "uploaderplus", FilePath: path, Status: "UPLOADING",
	})
	t.Cleanup(func() { activeUploads.Delete(testID) })

	if dup, src := hasActiveUploadForTarget(path, "TELEGRAM", "uploaderplus"); !dup || src != "Upload Manager" {
		t.Fatalf("expected manual duplicate detection, got dup=%v src=%q", dup, src)
	}
	if dup, _ := hasActiveUploadForTarget(path, "streamtape", "other"); dup {
		t.Fatalf("did not expect duplicate on different host")
	}

	var mgr *automotion.Manager
	if mgr.HasActiveUpload(path, "telegram", "uploaderplus") {
		t.Fatalf("nil Manager must return false")
	}
}

func TestFindDuplicateUploadTarget_CoversCompletedAndActive(t *testing.T) {
	const testID = "manual_dup_done_1"
	const path = `C:\Downloads\UploaderPlus\done.mp4`
	activeUploads.Store(testID, &HostUploadTask{
		ID: testID, Hostname: "streamtape", AccountTitle: "main", FilePath: path, Status: "COMPLETED",
	})
	t.Cleanup(func() { activeUploads.Delete(testID) })

	dup, src, st := findDuplicateUploadTarget(path, "streamtape", "main")
	if !dup || src != "Upload Manager" || st != "COMPLETED" {
		t.Fatalf("expected COMPLETED duplicate, got dup=%v src=%q st=%q", dup, src, st)
	}
	if dup2, _, _ := findDuplicateUploadTarget(path, "telegram", "main"); dup2 {
		t.Fatalf("did not expect duplicate on different host")
	}
}
