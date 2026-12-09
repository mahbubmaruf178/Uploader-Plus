package notifications

import (
	"database/sql"
	"path/filepath"
	"sync"
	"testing"
	"time"

	_ "modernc.org/sqlite"
	"uploaderplus/pkg/logger"
)

func TestBusPublishSubscribeAndFilter(t *testing.T) {
	bus := NewBus()

	var mu sync.Mutex
	var gotTyped, gotAll int
	done := make(chan struct{}, 2)

	bus.Subscribe(EventUploadCompleted, func(n Notification) {
		mu.Lock()
		gotTyped++
		mu.Unlock()
		done <- struct{}{}
	})
	bus.SubscribeAll(func(n Notification) {
		mu.Lock()
		gotAll++
		mu.Unlock()
		done <- struct{}{}
	})

	bus.Publish(Notification{
		Type:     EventUploadCompleted,
		Title:    "movie.mp4",
		Message:  "Successfully uploaded to VOE",
		Host:     "voe",
		FileName: "movie.mp4",
		URL:      "https://voe.sx/abc",
	})
	bus.Publish(Notification{
		Type:     EventDownloadFailed,
		Title:    "broken.mkv",
		Message:  "connection reset",
		FileName: "broken.mkv",
	})

	for i := 0; i < 3; i++ {
		select {
		case <-done:
		case <-time.After(2 * time.Second):
			t.Fatalf("timed out waiting for subscriber callbacks")
		}
	}

	mu.Lock()
	if gotTyped != 1 || gotAll != 2 {
		t.Errorf("expected gotTyped=1, gotAll=2; got %d, %d", gotTyped, gotAll)
	}
	mu.Unlock()

	all, total, counts := bus.List(1, 10, "ALL", "", "")
	if total != 2 || len(all) != 2 {
		t.Fatalf("expected 2 notifications, got total=%d len=%d", total, len(all))
	}
	if counts["uploads"] != 1 || counts["downloads"] != 1 || counts["errors"] != 1 {
		t.Errorf("unexpected counts: %+v", counts)
	}

	errs, errTotal, _ := bus.List(1, 10, "ERRORS", "", "")
	if errTotal != 1 || len(errs) != 1 || errs[0].Type != EventDownloadFailed {
		t.Errorf("expected 1 error notification, got %+v", errs)
	}
}

func TestBusSQLitePersistenceAndClear(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "notifs.db")
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		t.Fatalf("sql.Open failed: %v", err)
	}
	defer db.Close()

	bus1 := NewBus()
	bus1.SetDB(db)
	bus1.Publish(Notification{
		Type:     EventDownloadCompleted,
		Title:    "clip.mp4",
		Message:  "Finished downloading clip.mp4",
		FileName: "clip.mp4",
		FileSize: 1024,
	})

	time.Sleep(150 * time.Millisecond)

	// New bus instance hydrated from the same SQLite DB should restore the notification
	bus2 := NewBus()
	bus2.SetDB(db)
	items, total, _ := bus2.List(1, 10, "ALL", "", "")
	if total != 1 || len(items) != 1 || items[0].Title != "clip.mp4" {
		t.Fatalf("expected 1 hydrated notification, got total=%d items=%+v", total, items)
	}

	bus2.Clear()
	_, totalAfterClear, _ := bus2.List(1, 10, "ALL", "", "")
	if totalAfterClear != 0 {
		t.Fatalf("expected 0 notifications after Clear, got %d", totalAfterClear)
	}
}

func TestBusPublishAndLog(t *testing.T) {
	logger.ClearLogEntries()
	bus := NewBus()

	got := make(chan Notification, 2)
	bus.SubscribeAll(func(n Notification) {
		got <- n
	})

	bus.PublishAndLog(Notification{
		Type:     EventUploadCompleted,
		Title:    "episode.mp4",
		Message:  "Successfully uploaded episode.mp4 to voe.",
		TaskID:   "up_99",
		Host:     "voe",
		FileName: "episode.mp4",
		URL:      "https://voe.sx/xyz",
	})

	select {
	case n := <-got:
		if n.Title != "episode.mp4" || n.Severity != SeveritySuccess {
			t.Fatalf("unexpected notification payload: %+v", n)
		}
	case <-time.After(time.Second):
		t.Fatalf("timed out waiting for PublishAndLog event")
	}

	// Verify exactly one notification log entry was written in logger
	logs, total, _ := logger.GetLogEntries(1, 10, "all", "episode.mp4", true)
	if total != 1 || len(logs) != 1 {
		t.Fatalf("expected 1 logged notification entry, got total=%d len=%d", total, len(logs))
	}
	if logs[0].TaskID != "up_99" || !logs[0].IsNotification() {
		t.Fatalf("unexpected log entry: %+v", logs[0])
	}
}
