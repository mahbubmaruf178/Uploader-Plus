package automotion

import (
	"os"
	"path/filepath"
	"slices"
	"sync"
	"testing"
)

func TestDuplicateUploadPrompt_SkipAndForceUpload(t *testing.T) {
	videoPath := filepath.Join(t.TempDir(), "sample.mp4")
	if err := os.WriteFile(videoPath, []byte("video"), 0o644); err != nil {
		t.Fatalf("write temp video failed: %v", err)
	}
	m := NewManager()
	var mu sync.Mutex
	var events []string
	m.SetBroadcaster(func(ev string, _ any) { mu.Lock(); events = append(events, ev); mu.Unlock() })
	cfg := &Config{Enabled: true, Targets: []HostTarget{{Enabled: true, Host: "telegram", AccountTitle: "main", Extensions: []string{"mp4"}}}}
	if first, err := m.ScanAndQueue(videoPath, cfg); err != nil || len(first) != 1 {
		t.Fatalf("first ScanAndQueue got len=%d err=%v, want 1", len(first), err)
	}
	if second, err := m.ScanAndQueue(videoPath, cfg); err != nil || len(second) != 0 {
		t.Fatalf("second ScanAndQueue should wait for user action, got len=%d err=%v", len(second), err)
	}
	prompts := m.GetPendingDuplicatePrompts()
	if len(prompts) != 1 {
		t.Fatalf("unexpected pending prompts: %+v", prompts)
	}
	if task, err := m.ResolveDuplicatePrompt(prompts[0].ID, false); err != nil || task != nil {
		t.Fatalf("skip failed: task=%v err=%v", task, err)
	}
	if _, err := m.ScanAndQueue(videoPath, cfg); err != nil {
		t.Fatalf("third ScanAndQueue failed: %v", err)
	}
	task, err := m.ResolveDuplicatePrompt(m.GetPendingDuplicatePrompts()[0].ID, true)
	if err != nil || task == nil || task.Status != StatusQueued {
		t.Fatalf("force upload failed: task=%+v err=%v", task, err)
	}
	mu.Lock()
	hasDupEvent := slices.Contains(events, EventDuplicateUpload)
	mu.Unlock()
	if !hasDupEvent {
		t.Fatalf("expected %s event to be broadcast", EventDuplicateUpload)
	}
}

func TestHandleDuplicateCandidatePolicies(t *testing.T) {
	m := NewManager()
	cand := scanCandidateMeta{absPath: `C:\tmp\clip.mp4`, size: 100}
	target := HostTarget{Enabled: true, Host: "telegram", AccountTitle: "main"}

	if skip, p := m.handleDuplicateCandidate(cand, target, StatusCompleted, "k1", "skip"); !skip || p != nil {
		t.Fatalf("skip policy got skip=%v prompt=%v, want true/nil", skip, p)
	}
	if skip, p := m.handleDuplicateCandidate(cand, target, StatusCompleted, "k2", "upload"); skip || p != nil {
		t.Fatalf("upload policy got skip=%v prompt=%v, want false/nil", skip, p)
	}
	if skip, p := m.handleDuplicateCandidate(cand, target, StatusCompleted, "k3", "ask"); !skip || p == nil {
		t.Fatalf("ask policy got skip=%v prompt=%v, want true/non-nil", skip, p)
	}
}
