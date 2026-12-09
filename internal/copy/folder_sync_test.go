package copy

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"uploaderplus/internal/host_regiester"
)

type mockSyncBackend struct {
	mu             sync.Mutex
	trees          map[string]map[string]struct{ folders, files []remoteEntry } // host -> folderID -> entries
	copied         []CopyFileRequest
	createdFolders []string
	deletedFiles   []string
	deletedFolders []string
	failCopyCount  map[string]int // fileID -> remaining transient failures
	permFailCopy   map[string]error
	nextFolderSeq  int
}

func newMockSyncBackend() *mockSyncBackend {
	return &mockSyncBackend{
		trees:         make(map[string]map[string]struct{ folders, files []remoteEntry }),
		failCopyCount: make(map[string]int),
		permFailCopy:  make(map[string]error),
	}
}

func (m *mockSyncBackend) setDir(host, folderID string, folders, files []remoteEntry) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.trees[host] == nil {
		m.trees[host] = make(map[string]struct{ folders, files []remoteEntry })
	}
	m.trees[host][folderID] = struct{ folders, files []remoteEntry }{folders: folders, files: files}
}

func (m *mockSyncBackend) List(ctx context.Context, hostname, title, folderID string) ([]remoteEntry, []remoteEntry, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if hostMap, ok := m.trees[hostname]; ok {
		if entry, ok := hostMap[folderID]; ok {
			return append([]remoteEntry(nil), entry.folders...), append([]remoteEntry(nil), entry.files...), nil
		}
	}
	return nil, nil, nil
}

func (m *mockSyncBackend) CreateFolder(ctx context.Context, hostname, title, parentID, name string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.nextFolderSeq++
	id := fmt.Sprintf("created_%s_%d", name, m.nextFolderSeq)
	m.createdFolders = append(m.createdFolders, parentID+"/"+name)
	return id, nil
}

func (m *mockSyncBackend) CopyFile(ctx context.Context, req CopyFileRequest, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err, ok := m.permFailCopy[req.FileID]; ok {
		return nil, err
	}
	if rem := m.failCopyCount[req.FileID]; rem > 0 {
		m.failCopyCount[req.FileID] = rem - 1
		return nil, errors.New("temporary 503 network error")
	}
	m.copied = append(m.copied, req)
	return "ok", nil
}

func (m *mockSyncBackend) DeleteFile(ctx context.Context, hostname, title, fileID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.deletedFiles = append(m.deletedFiles, hostname+":"+fileID)
	return nil
}

func (m *mockSyncBackend) DeleteFolder(ctx context.Context, hostname, title, folderID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.deletedFolders = append(m.deletedFolders, hostname+":"+folderID)
	return nil
}

func (m *mockSyncBackend) InvalidateCache(hostname, title string) {}

func TestExtractListingEntries_UnifiedAndLegacy(t *testing.T) {
	unified := map[string]any{
		"pagination": map[string]any{"next_token": "tok_2", "has_more": true},
		"list": []any{
			map[string]any{"type": "folder", "id": "fld_1", "name": "Season 1"},
			map[string]any{"type": "file", "id": "file_1", "name": "ep1.mp4", "size": float64(1024)},
		},
	}
	flds, fls, nextTok := extractListingEntries(unified)
	if len(flds) != 1 || flds[0].ID != "fld_1" || len(fls) != 1 || fls[0].Size != 1024 || nextTok != "tok_2" {
		t.Fatalf("unexpected unified extraction: folders=%+v files=%+v nextTok=%q", flds, fls, nextTok)
	}

	legacy := map[string]any{
		"result": map[string]any{
			"folders": []any{map[string]any{"fld_id": "99", "name": "Clips"}},
			"files":   []any{map[string]any{"file_code": "abc", "fld_id": "parent_99", "title": "demo.mkv", "length": "2048"}},
		},
	}
	flds2, fls2, _ := extractListingEntries(legacy)
	if len(flds2) != 1 || flds2[0].ID != "99" || len(fls2) != 1 || fls2[0].ID != "abc" || fls2[0].Name != "demo.mkv" || fls2[0].Size != 2048 {
		t.Fatalf("unexpected legacy extraction: folders=%+v files=%+v", flds2, fls2)
	}

	// Regression: Google Drive file entries carry fld_id = parent folder ID.
	gdriveUnified := map[string]any{
		"list": []any{
			map[string]any{"type": "folder", "fld_id": "parent_folder_id", "name": "Movies"},
			map[string]any{"type": "file", "file_code": "real_file_id_123", "fld_id": "parent_folder_id", "name": "video.mp4", "size": float64(4096)},
		},
	}
	gflds, gfls, _ := extractListingEntries(gdriveUnified)
	if len(gflds) != 1 || gflds[0].ID != "parent_folder_id" {
		t.Fatalf("expected folder ID parent_folder_id, got %+v", gflds)
	}
	if len(gfls) != 1 || gfls[0].ID != "real_file_id_123" {
		t.Fatalf("expected file ID real_file_id_123 (not parent fld_id), got %+v", gfls)
	}
}

func TestExistingFileMatches_Deduplication(t *testing.T) {
	dst := []remoteEntry{
		{Name: "Movie.MP4", Size: 5000},
		{Name: "Subtitle.srt", Size: 0},
	}
	if !existingFileMatches(dst, "movie.mp4", 5000) {
		t.Fatalf("expected case-insensitive exact size match")
	}
	if existingFileMatches(dst, "movie.mp4", 9999) {
		t.Fatalf("expected mismatch when sizes differ")
	}
	if !existingFileMatches(dst, "subtitle.srt", 120) {
		t.Fatalf("expected match when remote size is unknown (0)")
	}
}

func TestRcloneSync_DryRunProducesPlanWithoutMutations(t *testing.T) {
	b := newMockSyncBackend()
	t1 := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	t2 := time.Date(2026, 12, 2, 10, 0, 0, 0, time.UTC)

	b.setDir("google_drive", "src_root",
		[]remoteEntry{{ID: "src_sub", Name: "Sub", IsFolder: true}},
		[]remoteEntry{
			{ID: "f_same", Name: "same.mp4", Size: 1000, ModTime: t1},
			{ID: "f_changed", Name: "changed.mp4", Size: 2000, ModTime: t2},
			{ID: "f_new", Name: "new.mp4", Size: 3000, ModTime: t2},
		},
	)
	b.setDir("google_drive", "src_sub", nil, []remoteEntry{{ID: "f_nested", Name: "nested.mp4", Size: 500}})

	b.setDir("mega", "dst_parent", []remoteEntry{{ID: "dst_root", Name: "Backup", IsFolder: true}}, nil)
	b.setDir("mega", "dst_root", nil, []remoteEntry{
		{ID: "d_same", Name: "same.mp4", Size: 1000, ModTime: t1},
		{ID: "d_changed", Name: "changed.mp4", Size: 1500, ModTime: t1},
		{ID: "d_extra", Name: "old_extra.mp4", Size: 800, ModTime: t1},
	})

	summary, err := runFolderSync(context.Background(), CopyFolderRequest{
		Mode:          SyncModeSync,
		SrcHostname:   "google_drive",
		SrcFolderID:   "src_root",
		SrcFolderName: "Backup",
		DstHostname:   "mega",
		DstFolderID:   "dst_parent",
		DryRun:        true,
	}, b, time.Millisecond, nil)
	if err != nil {
		t.Fatalf("dry run failed: %v", err)
	}
	if !summary.DryRun {
		t.Fatalf("expected DryRun=true")
	}
	if summary.ToCopyCount != 2 || summary.ToUpdateCount != 1 || summary.SkippedFiles != 1 || summary.ToDeleteCount != 1 {
		t.Fatalf("unexpected dry-run counts: %+v", summary)
	}
	if len(b.copied) != 0 || len(b.createdFolders) != 0 || len(b.deletedFiles) != 0 {
		t.Fatalf("dry run must not perform any mutations: copied=%d created=%d deleted=%d", len(b.copied), len(b.createdFolders), len(b.deletedFiles))
	}
}

func TestRcloneSync_DeleteAfterAndIOErrorSafetyGuard(t *testing.T) {
	b := newMockSyncBackend()
	b.setDir("google_drive", "src_root", nil, []remoteEntry{
		{ID: "f_ok", Name: "ok.mp4", Size: 100},
		{ID: "f_fail", Name: "broken.mp4", Size: 200},
	})
	b.setDir("mega", "dst_parent", []remoteEntry{{ID: "dst_root", Name: "Mirror", IsFolder: true}}, nil)
	b.setDir("mega", "dst_root", nil, []remoteEntry{
		{ID: "d_extra", Name: "orphan.mp4", Size: 50},
	})
	b.permFailCopy["f_fail"] = fmt.Errorf("%w: blocked", ErrHostDownloadNotSupported)

	summary, err := runFolderSync(context.Background(), CopyFolderRequest{
		Mode:          SyncModeSync,
		SrcHostname:   "google_drive",
		SrcFolderID:   "src_root",
		SrcFolderName: "Mirror",
		DstHostname:   "mega",
		DstFolderID:   "dst_parent",
		DeleteMode:    DeleteModeAfter,
		Transfers:     2,
		MaxRetries:    1,
	}, b, time.Millisecond, nil)
	if err != nil {
		t.Fatalf("partial sync should return summary without hard abort, got err: %v", err)
	}
	if summary.CompletedFiles != 1 || summary.FailedFiles != 1 {
		t.Fatalf("expected 1 completed and 1 failed, got %+v", summary)
	}
	if len(b.deletedFiles) != 0 {
		t.Fatalf("rclone IOError guard violated: extra destination files were deleted despite transfer error: %v", b.deletedFiles)
	}
	if summary.DeleteSkippedReason == "" {
		t.Fatalf("expected DeleteSkippedReason explaining IOError safety guard")
	}
}

func TestRcloneSync_RetriesAndMaxDeleteGuard(t *testing.T) {
	b := newMockSyncBackend()
	b.setDir("google_drive", "src_root", nil, []remoteEntry{
		{ID: "f_flaky", Name: "flaky.mp4", Size: 400},
	})
	b.setDir("mega", "dst_parent", []remoteEntry{{ID: "dst_root", Name: "SyncDir", IsFolder: true}}, nil)
	b.setDir("mega", "dst_root", nil, []remoteEntry{
		{ID: "d1", Name: "extra1.mp4", Size: 10},
		{ID: "d2", Name: "extra2.mp4", Size: 10},
		{ID: "d3", Name: "extra3.mp4", Size: 10},
	})
	b.failCopyCount["f_flaky"] = 2 // fails twice transiently, succeeds on 3rd attempt

	summary, err := runFolderSync(context.Background(), CopyFolderRequest{
		Mode:          SyncModeSync,
		SrcHostname:   "google_drive",
		SrcFolderID:   "src_root",
		SrcFolderName: "SyncDir",
		DstHostname:   "mega",
		DstFolderID:   "dst_parent",
		DeleteMode:    DeleteModeAfter,
		MaxDelete:     2, // 3 extra files > 2 => must refuse deletes
		MaxRetries:    3,
	}, b, time.Millisecond, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if summary.CompletedFiles != 1 || summary.FailedFiles != 0 {
		t.Fatalf("expected flaky file to succeed after retries, got %+v", summary)
	}
	if len(b.deletedFiles) != 0 || summary.DeleteSkippedReason == "" {
		t.Fatalf("expected MaxDelete guard to block deleting 3 files when max_delete=2, got deleted=%v reason=%q", b.deletedFiles, summary.DeleteSkippedReason)
	}
}

func TestRcloneSync_FiltersCompareUpdateNewerAndMove(t *testing.T) {
	b := newMockSyncBackend()
	older := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	newer := time.Date(2026, 12, 5, 10, 0, 0, 0, time.UTC)

	b.setDir("google_drive", "src_root", nil, []remoteEntry{
		{ID: "f_keep", Name: "movie.mp4", Size: 5000, ModTime: older},
		{ID: "f_skip_tmp", Name: "temp.tmp", Size: 5000, ModTime: newer},
		{ID: "f_dst_newer", Name: "already_newer.mp4", Size: 1000, ModTime: older},
	})
	b.setDir("mega", "dst_parent", []remoteEntry{{ID: "dst_root", Name: "Videos", IsFolder: true}}, nil)
	b.setDir("mega", "dst_root", nil, []remoteEntry{
		{ID: "d_newer", Name: "already_newer.mp4", Size: 1200, ModTime: newer},
	})

	summary, err := runFolderSync(context.Background(), CopyFolderRequest{
		Mode:          SyncModeMove,
		CompareMode:   CompareUpdateNewer,
		SrcHostname:   "google_drive",
		SrcFolderID:   "src_root",
		SrcFolderName: "Videos",
		DstHostname:   "mega",
		DstFolderID:   "dst_parent",
		IncludeGlobs:  []string{"*.mp4"},
		ExcludeGlobs:  []string{"*.tmp"},
	}, b, time.Millisecond, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if summary.CompletedFiles != 1 || summary.SkippedFiles != 1 {
		t.Fatalf("expected 1 moved (.mp4) and 1 skipped (dst newer), got %+v", summary)
	}
	// Verify move deleted source file after copy
	if len(b.deletedFiles) != 1 || b.deletedFiles[0] != "google_drive:f_keep" {
		t.Fatalf("expected source file google_drive:f_keep deleted after move, got %v", b.deletedFiles)
	}
}
