package app

import (
	"testing"

	"uploaderplus/internal/events"
)

func TestShouldTriggerAutoMotion(t *testing.T) {
	if shouldTriggerAutoMotion(nil) {
		t.Fatal("expected nil task not to trigger AutoMotion")
	}
	if shouldTriggerAutoMotion(&events.Task{ID: "t1", SkipAutoUpload: true}) {
		t.Fatal("expected task with SkipAutoUpload=true not to trigger AutoMotion")
	}
	if !shouldTriggerAutoMotion(&events.Task{ID: "t2", SkipAutoUpload: false}) {
		t.Fatal("expected normal task with SkipAutoUpload=false to trigger AutoMotion")
	}
}

func TestTaskNotificationHost(t *testing.T) {
	if got := taskNotificationHost(nil); got != "Download Manager" {
		t.Fatalf("expected 'Download Manager' for nil task, got %q", got)
	}
	if got := taskNotificationHost(&events.Task{ID: "t1"}); got != "Download Manager" {
		t.Fatalf("expected 'Download Manager' for empty headers, got %q", got)
	}
	if got := taskNotificationHost(&events.Task{
		ID:      "t2",
		Headers: map[string]string{"X-Cloud-Host": "mega"},
	}); got != "mega" {
		t.Fatalf("expected 'mega' for X-Cloud-Host header, got %q", got)
	}
}
