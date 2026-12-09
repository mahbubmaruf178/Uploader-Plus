package http

import (
	"bytes"
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"uploaderplus/internal/bandwidth"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
)

func TestResolveAndDynamicWorkStealingDownload(t *testing.T) {
	// 4 MB payload so multiple segments & work-stealing can operate
	payloadSize := 4 * 1024 * 1024
	payload := make([]byte, payloadSize)
	for i := range payload {
		payload[i] = byte(i % 251)
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Accept-Ranges", "bytes")
		w.Header().Set("Content-Type", "video/mp4")
		w.Header().Set("Content-Disposition", `attachment; filename="gopeed_movie.mp4"`)

		if r.Method == http.MethodHead {
			w.Header().Set("Content-Length", strconv.Itoa(payloadSize))
			w.WriteHeader(http.StatusOK)
			return
		}

		rangeHeader := r.Header.Get("Range")
		if strings.HasPrefix(rangeHeader, "bytes=") {
			parts := strings.Split(strings.TrimPrefix(rangeHeader, "bytes="), "-")
			start, _ := strconv.Atoi(parts[0])
			end := payloadSize - 1
			if len(parts) > 1 && parts[1] != "" {
				end, _ = strconv.Atoi(parts[1])
			}
			if end >= payloadSize {
				end = payloadSize - 1
			}
			w.Header().Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", start, end, payloadSize))
			w.Header().Set("Content-Length", strconv.Itoa(end-start+1))
			w.WriteHeader(http.StatusPartialContent)
			_, _ = w.Write(payload[start : end+1])
			return
		}

		w.Header().Set("Content-Length", strconv.Itoa(payloadSize))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(payload)
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	store, err := persistence.NewRepository(filepath.Join(tmpDir, "test.db"))
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer store.Close()

	bus := events.NewBus()
	lim := bandwidth.NewLimiter()
	dl := NewDownloader(store, bus, lim)

	// 1. Test Gopeed-style Resolve
	res, err := dl.Resolve(context.Background(), srv.URL+"/download?id=123", map[string]string{
		"Referer": "https://example.org",
	})
	if err != nil {
		t.Fatalf("Resolve failed: %v", err)
	}
	if res.Name != "gopeed_movie.mp4" {
		t.Fatalf("expected filename gopeed_movie.mp4 from Content-Disposition, got %q", res.Name)
	}
	if res.Size != int64(payloadSize) {
		t.Fatalf("expected Size %d, got %d", payloadSize, res.Size)
	}
	if !res.SupportsRange {
		t.Fatalf("expected SupportsRange=true")
	}

	// 2. Test Multi-Connection Download with Dynamic Work-Stealing
	doneCh := make(chan error, 1)
	bus.Subscribe(events.EventTaskCompleted, func(evt events.Event) {
		doneCh <- nil
	})
	bus.Subscribe(events.EventTaskFailed, func(evt events.Event) {
		errMsg := "unknown"
		if evt.Task != nil {
			errMsg = evt.Task.Error
		}
		doneCh <- fmt.Errorf("task failed: %s", errMsg)
	})

	task := &events.Task{
		ID:          "task-gopeed-1",
		Name:        "download",
		URL:         srv.URL + "/download?id=123",
		Destination: filepath.Join(tmpDir, "download"),
		Connections: 8,
		Status:      events.StatusQueued,
		Engine:      events.EngineTypeHTTP,
		CreatedAt:   time.Now(),
		UpdatedAt:   time.Now(),
	}
	if err := store.SaveTask(task); err != nil {
		t.Fatalf("SaveTask failed: %v", err)
	}

	if err := dl.Start(context.Background(), task); err != nil {
		t.Fatalf("dl.Start failed: %v", err)
	}

	select {
	case err := <-doneCh:
		if err != nil {
			t.Fatalf("download failed: %v", err)
		}
	case <-time.After(15 * time.Second):
		t.Fatalf("timed out waiting for HTTP download to complete")
	}

	downloadedBytes, err := os.ReadFile(filepath.Join(tmpDir, "gopeed_movie.mp4"))
	if err != nil {
		t.Fatalf("failed reading downloaded file: %v", err)
	}
	if !bytes.Equal(downloadedBytes, payload) {
		t.Fatalf("downloaded file content mismatch (got %d bytes, want %d bytes)", len(downloadedBytes), len(payload))
	}

	// 3. Verify unit-level work-stealing split helper directly
	dl.mu.Lock()
	dl.taskSegs["split-test"] = []*events.HTTPSegment{
		{
			ID:            "split-test-seg-0",
			TaskID:        "split-test",
			Index:         0,
			StartOffset:   0,
			EndOffset:     4 * 1024 * 1024,
			CurrentOffset: 512 * 1024,
			Completed:     false,
		},
	}
	dl.mu.Unlock()

	newSeg := dl.trySplitSlowestSegment("split-test")
	if newSeg == nil {
		t.Fatalf("expected trySplitSlowestSegment to split large remaining segment")
	}
	if newSeg.StartOffset <= 512*1024 || newSeg.EndOffset != 4*1024*1024 {
		t.Fatalf("unexpected split segment bounds: %+v", newSeg)
	}
	if dl.taskSegs["split-test"][0].EndOffset != newSeg.StartOffset {
		t.Fatalf("expected original segment EndOffset (%d) to equal newSeg.StartOffset (%d)", dl.taskSegs["split-test"][0].EndOffset, newSeg.StartOffset)
	}
}
