package automotion

import (
	"context"
	"testing"
)

func TestIsUploadAttemptAborted_InternalCancelNotUserCancel(t *testing.T) {
	task := &AutoUploadTask{runGen: 1, Status: StatusUploading}
	if isUploadAttemptAborted(task, context.Background(), 1, "telegram", "clip.mp4", context.Canceled) {
		t.Fatalf("internal context.Canceled with active ctx must not abort as user cancel")
	}
	canceledCtx, cancel := context.WithCancel(context.Background())
	cancel()
	if !isUploadAttemptAborted(task, canceledCtx, 1, "telegram", "clip.mp4", context.Canceled) {
		t.Fatalf("expected canceled ctx to abort upload attempt")
	}
}
