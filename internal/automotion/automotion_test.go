package automotion

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"uploaderplus/internal/persistence"
)

func TestMatchesExtension(t *testing.T) {
	exts := []string{"mp4", "mp5", "mkv"}

	positiveCases := []string{
		"movie.mp4",
		"VIDEO.MP4",
		"clip.mp5",
		"series.S01E01.mkv",
		"/var/downloads/folder/sample.clip.480p.mp4",
		"C:\\downloads\\test.MKV",
	}

	for _, p := range positiveCases {
		if !MatchesExtension(p, exts) {
			t.Errorf("Expected %s to match extensions %v", p, exts)
		}
	}

	negativeCases := []string{
		"readme.txt",
		"image.png",
		"archive.zip",
		"movie.nfo",
		"file_without_ext",
	}

	for _, p := range negativeCases {
		if MatchesExtension(p, exts) {
			t.Errorf("Expected %s NOT to match extensions %v", p, exts)
		}
	}
}

func TestConfigPersistence(t *testing.T) {
	tmpDir, err := os.MkdirTemp("", "automotion_test_*")
	if err != nil {
		t.Fatalf("failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tmpDir)

	testCfgFile := filepath.Join(tmpDir, "automotion.json")
	SetConfigPath(testCfgFile)

	// Load default config
	cfg, err := LoadConfig()
	if err != nil {
		t.Fatalf("LoadConfig failed: %v", err)
	}
	if !cfg.Enabled || cfg.Host != "doodstream" {
		t.Errorf("Unexpected default config values: %+v", cfg)
	}

	// Update and save
	cfg.Host = "streamtape"
	cfg.AccountTitle = "custom account"
	cfg.Extensions = []string{".MP4", "MKV", "mp5"}
	if err := SaveConfig(cfg); err != nil {
		t.Fatalf("SaveConfig failed: %v", err)
	}

	// Reset cache and reload
	currConfig = nil
	loaded, err := LoadConfig()
	if err != nil {
		t.Fatalf("Reload failed: %v", err)
	}

	if loaded.Host != "streamtape" || loaded.AccountTitle != "custom account" {
		t.Errorf("Loaded config does not match saved values: %+v", loaded)
	}
	// Check normalization
	if loaded.Extensions[0] != "mp4" || loaded.Extensions[1] != "mkv" || loaded.Extensions[2] != "mp5" {
		t.Errorf("Extensions were not normalized properly: %v", loaded.Extensions)
	}
}

func TestScanDirectoryMatchingFiles(t *testing.T) {
	tmpDir, err := os.MkdirTemp("", "automotion_dir_*")
	if err != nil {
		t.Fatalf("failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tmpDir)

	// Create test files: 2 matching, 2 non-matching
	_ = os.WriteFile(filepath.Join(tmpDir, "video1.mp4"), []byte("dummy video"), 0644)
	_ = os.WriteFile(filepath.Join(tmpDir, "video2.mkv"), []byte("dummy mkv"), 0644)
	_ = os.WriteFile(filepath.Join(tmpDir, "subtitle.nfo"), []byte("info"), 0644)
	_ = os.WriteFile(filepath.Join(tmpDir, "cover.jpg"), []byte("cover"), 0644)

	cfg := &Config{
		Enabled:    true,
		Host:       "doodstream",
		Extensions: []string{"mp4", "mp5", "mkv"},
	}

	mgr := NewManager()
	tasks, err := mgr.ScanAndQueue(tmpDir, cfg)
	if err != nil {
		t.Fatalf("ScanAndQueue failed: %v", err)
	}

	if len(tasks) != 2 {
		t.Fatalf("Expected 2 matching files queued, got %d", len(tasks))
	}

	foundMp4, foundMkv := false, false
	for _, task := range tasks {
		if task.FileName == "video1.mp4" {
			foundMp4 = true
		}
		if task.FileName == "video2.mkv" {
			foundMkv = true
		}
	}

	if !foundMp4 || !foundMkv {
		t.Errorf("Expected video1.mp4 and video2.mkv to be queued, got: %+v", tasks)
	}
}

func TestOnDownloadComplete_PlaceholderSafety(t *testing.T) {
	mgr := NewManager()
	// Should reject "Fetching metadata..." placeholder
	_, err := mgr.OnDownloadComplete("downloads\\Fetching metadata...")
	if err == nil {
		t.Errorf("Expected error for placeholder path, got nil")
	}
}

func TestMultiHostScanAndQueue(t *testing.T) {
	tmpDir, err := os.MkdirTemp("", "automotion_multihost_*")
	if err != nil {
		t.Fatalf("failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tmpDir)

	_ = os.WriteFile(filepath.Join(tmpDir, "episode1.mp4"), []byte("dummy video"), 0644)

	cfg := &Config{
		Enabled: true,
		Targets: []HostTarget{
			{Host: "doodstream", AccountTitle: "doodstream upload", FolderID: "f1"},
			{Host: "streamtape", AccountTitle: "streamtape upload", FolderID: "f2"},
		},
		Extensions: []string{"mp4", "mkv"},
	}

	mgr := NewManager()
	tasks, err := mgr.ScanAndQueue(tmpDir, cfg)
	if err != nil {
		t.Fatalf("ScanAndQueue failed: %v", err)
	}

	if len(tasks) != 2 {
		t.Fatalf("Expected 2 tasks queued (1 file x 2 target hosts), got %d", len(tasks))
	}

	hostsSeen := map[string]bool{}
	for _, task := range tasks {
		hostsSeen[task.Host] = true
	}
	if !hostsSeen["doodstream"] || !hostsSeen["streamtape"] {
		t.Errorf("Expected tasks for both doodstream and streamtape, got: %+v", tasks)
	}
}

func TestDuplicateTaskPrevention(t *testing.T) {
	mgr := NewManager()
	testPath := "C:\\Downloads\\SampleFolder\\clip_004.mp4"

	// Initially not duplicate
	if mgr.isDuplicateTask(testPath, "streamtape", "streamtape upload") {
		t.Errorf("Expected isDuplicateTask to be false initially")
	}

	// Add a completed task for 004.mp4
	mgr.tasks = append(mgr.tasks, &AutoUploadTask{
		ID:           "test_auto_1",
		FilePath:     testPath,
		Host:         "streamtape",
		AccountTitle: "streamtape upload",
		Status:       "COMPLETED",
	})

	// Now should be detected as duplicate
	if !mgr.isDuplicateTask(testPath, "streamtape", "streamtape upload") {
		t.Errorf("Expected isDuplicateTask to be true for completed task")
	}

	// Case insensitivity & slash variations
	altPath := "C:/Downloads/SampleFolder/clip_004.mp4"
	if !mgr.isDuplicateTask(altPath, "STREAMTAPE", "") {
		t.Errorf("Expected isDuplicateTask to match case-insensitively and with default account")
	}
}

func TestFTPAutoMotionQueue(t *testing.T) {
	tmpDir, err := os.MkdirTemp("", "automotion_ftp_*")
	if err != nil {
		t.Fatalf("failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tmpDir)

	_ = os.WriteFile(filepath.Join(tmpDir, "upload_test.mp4"), []byte("ftp video payload"), 0644)

	cfg := &Config{
		Enabled: true,
		Targets: []HostTarget{
			{Host: "ftp", AccountTitle: "LuluStream FTP", FolderID: "/uploads", Enabled: true, Extensions: []string{"mp4"}},
		},
	}

	mgr := NewManager()
	tasks, err := mgr.ScanAndQueue(tmpDir, cfg)
	if err != nil {
		t.Fatalf("ScanAndQueue with FTP target failed: %v", err)
	}

	if len(tasks) != 1 {
		t.Fatalf("Expected 1 task queued for FTP, got %d", len(tasks))
	}

	if tasks[0].Host != "ftp" || tasks[0].AccountTitle != "LuluStream FTP" || tasks[0].FolderID != "/uploads" {
		t.Errorf("Unexpected task fields for FTP target: %+v", tasks[0])
	}
}

func TestSQLiteConfigIsSourceOfTruth(t *testing.T) {
	tmpDir := t.TempDir()
	dbPath := filepath.Join(tmpDir, "test_automotion.db")
	jsonPath := filepath.Join(tmpDir, "automotion.json")

	repo, err := persistence.NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer func() {
		persistence.SetSharedDB(nil)
		_ = repo.Close()
	}()

	SetConfigPath(jsonPath)

	// Save targets to SQLite — must NOT create automotion.json on disk.
	cfg := &Config{
		Enabled: true,
		Targets: []HostTarget{
			{Enabled: true, Host: "voe", AccountTitle: "voe-main", FolderID: "f1", Extensions: []string{"mp4", "mkv"}},
		},
	}
	if err := SaveConfig(cfg); err != nil {
		t.Fatalf("SaveConfig failed: %v", err)
	}
	if _, err := os.Stat(jsonPath); !os.IsNotExist(err) {
		t.Fatalf("Expected automotion.json NOT to be created when SQLite is active")
	}

	// Write a conflicting automotion.json on disk; LoadConfig must still read SQLite.
	_ = os.WriteFile(jsonPath, []byte(`{"targets":[{"enabled":true,"host":"doodstream","account_title":"stale","extensions":["mp4"]}]}`), 0644)
	loaded, err := LoadConfig()
	if err != nil {
		t.Fatalf("LoadConfig failed: %v", err)
	}
	if len(loaded.Targets) != 1 || loaded.Targets[0].Host != "voe" || loaded.Targets[0].AccountTitle != "voe-main" {
		t.Fatalf("Expected SQLite target 'voe', got %+v", loaded.Targets)
	}

	// Clearing all targets must persist empty list in SQLite and NOT re-import stale automotion.json.
	if err := SaveConfig(&Config{Targets: []HostTarget{}}); err != nil {
		t.Fatalf("SaveConfig empty failed: %v", err)
	}
	loadedEmpty, err := LoadConfig()
	if err != nil {
		t.Fatalf("LoadConfig empty failed: %v", err)
	}
	if len(loadedEmpty.Targets) != 0 {
		t.Fatalf("Expected 0 targets after clearing in SQLite, got %+v", loadedEmpty.Targets)
	}
}

func TestDisableAllTargetsPersists(t *testing.T) {
	tmpDir := t.TempDir()
	dbPath := filepath.Join(tmpDir, "downloads.db")
	repo, err := persistence.NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	t.Cleanup(func() {
		persistence.SetSharedDB(nil)
		_ = repo.Close()
		currConfig = nil
	})

	cfg := &Config{
		Enabled: false,
		Targets: []HostTarget{
			{Enabled: false, Host: "streamtape", AccountTitle: "st1", Extensions: []string{"mp4"}},
			{Enabled: false, Host: "ftp", AccountTitle: "ftp1", Extensions: []string{"mp4"}},
			{Enabled: false, Host: "voe", AccountTitle: "voe1", Extensions: []string{"mp4"}},
		},
	}
	if err := SaveConfig(cfg); err != nil {
		t.Fatalf("SaveConfig failed: %v", err)
	}

	currConfig = nil
	loaded, err := LoadConfig()
	if err != nil {
		t.Fatalf("LoadConfig failed: %v", err)
	}
	if loaded.Enabled {
		t.Fatalf("Expected loaded.Enabled=false when all targets are disabled")
	}
	if len(loaded.Targets) != 3 {
		t.Fatalf("Expected 3 targets, got %d", len(loaded.Targets))
	}
	for i, target := range loaded.Targets {
		if target.Enabled {
			t.Fatalf("Expected target[%d] (%s) to remain disabled, got Enabled=true", i, target.Host)
		}
	}
}

func TestPruneFinishedTasksCapsMemory(t *testing.T) {
	mgr := NewManager()
	base := time.Now().Add(-time.Hour)

	mgr.tasksMu.Lock()
	for i := 0; i < 3; i++ {
		mgr.tasks = append(mgr.tasks, &AutoUploadTask{
			ID:        fmt.Sprintf("active_%d", i),
			Status:    StatusQueued,
			CreatedAt: base.Add(time.Duration(i) * time.Second),
		})
	}
	for i := 0; i < 620; i++ {
		doneAt := base.Add(time.Duration(i) * time.Second)
		mgr.tasks = append(mgr.tasks, &AutoUploadTask{
			ID:          fmt.Sprintf("done_%04d", i),
			Status:      StatusCompleted,
			CreatedAt:   doneAt,
			CompletedAt: &doneAt,
		})
	}
	mgr.pruneFinishedTasksLocked()
	total := len(mgr.tasks)
	mgr.tasksMu.Unlock()

	if total != 3+maxFinishedTasksInMemory {
		t.Fatalf("expected %d tasks retained (3 active + %d finished), got %d", 3+maxFinishedTasksInMemory, maxFinishedTasksInMemory, total)
	}
}
