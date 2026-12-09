package persistence

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
	"uploaderplus/internal/events"
	"uploaderplus/internal/host_regiester"

	"uploaderplus/internal/cache"
	"uploaderplus/pkg/logger"
	"uploaderplus/pkg/requests"
)

func TestSQLiteRepository_TaskAndSegmentCRUD(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "persistence_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	dbPath := filepath.Join(tempDir, "test_downloads.db")
	repo, err := NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer repo.Close()

	task := &events.Task{
		ID:          "task-1001",
		Name:        "example.zip",
		URL:         "https://example.com/example.zip",
		Destination: filepath.Join(tempDir, "example.zip"),
		Engine:      events.EngineTypeHTTP,
		Size:        10485760,
		Downloaded:  5242880,
		Status:      events.StatusDownloading,
		Progress:    0.5,
		Headers: map[string]string{
			"Authorization": "Bearer secret_token",
			"Referer":       "https://example.com/",
		},
		CreatedAt: time.Now(),
		UpdatedAt: time.Now(),
	}

	if err := repo.SaveTask(task); err != nil {
		t.Fatalf("SaveTask failed: %v", err)
	}

	retrieved, err := repo.GetTask("task-1001")
	if err != nil {
		t.Fatalf("GetTask failed: %v", err)
	}
	if retrieved.Name != task.Name || retrieved.Downloaded != task.Downloaded {
		t.Errorf("Mismatch in retrieved task. Got %+v, expected %+v", retrieved, task)
	}
	if retrieved.Headers["Authorization"] != "Bearer secret_token" || retrieved.Headers["Referer"] != "https://example.com/" {
		t.Errorf("Mismatch in retrieved task headers: %+v", retrieved.Headers)
	}

	segments := []events.HTTPSegment{
		{ID: "seg-0", TaskID: "task-1001", Index: 0, StartOffset: 0, EndOffset: 5242880, CurrentOffset: 5242880, Completed: true},
		{ID: "seg-1", TaskID: "task-1001", Index: 1, StartOffset: 5242880, EndOffset: 10485760, CurrentOffset: 5242880, Completed: false},
	}

	if err := repo.SaveSegments(segments); err != nil {
		t.Fatalf("SaveSegments failed: %v", err)
	}

	retrievedSegs, err := repo.GetSegments("task-1001")
	if err != nil {
		t.Fatalf("GetSegments failed: %v", err)
	}
	if len(retrievedSegs) != 2 {
		t.Fatalf("Expected 2 segments, got %d", len(retrievedSegs))
	}
	if !retrievedSegs[0].Completed || retrievedSegs[1].Completed {
		t.Errorf("Segment completion state mismatch")
	}

	// Save torrent pieces
	pieces := []events.TorrentPiece{
		{TaskID: "task-1001", PieceIndex: 0, Completed: true, Verified: true},
		{TaskID: "task-1001", PieceIndex: 1, Completed: true, Verified: true},
	}
	if err := repo.SaveTorrentPieces(pieces); err != nil {
		t.Fatalf("SaveTorrentPieces failed: %v", err)
	}

	retrievedPieces, err := repo.GetTorrentPieces("task-1001")
	if err != nil {
		t.Fatalf("GetTorrentPieces failed: %v", err)
	}
	if len(retrievedPieces) != 2 {
		t.Errorf("Expected 2 pieces, got %d", len(retrievedPieces))
	}

	// Test DeleteTask and verify cascade cleanup of segments and pieces
	if err := repo.DeleteTask("task-1001"); err != nil {
		t.Fatalf("DeleteTask failed: %v", err)
	}
	segsAfterDelete, err := repo.GetSegments("task-1001")
	if err != nil {
		t.Fatalf("GetSegments failed: %v", err)
	}
	if len(segsAfterDelete) != 0 {
		t.Errorf("Expected 0 segments after DeleteTask, got %d", len(segsAfterDelete))
	}
	piecesAfterDelete, err := repo.GetTorrentPieces("task-1001")
	if err != nil {
		t.Fatalf("GetTorrentPieces failed: %v", err)
	}
	if len(piecesAfterDelete) != 0 {
		t.Errorf("Expected 0 pieces after DeleteTask, got %d", len(piecesAfterDelete))
	}
}

func TestSQLiteRepository_SettingsCRUD(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "persistence_settings_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	dbPath := filepath.Join(tempDir, "test_settings.db")
	repo, err := NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer repo.Close()

	// Save setting
	if err := repo.SaveSetting("custom_key", "custom_val"); err != nil {
		t.Fatalf("SaveSetting failed: %v", err)
	}

	val, err := repo.GetSetting("custom_key")
	if err != nil {
		t.Fatalf("GetSetting failed: %v", err)
	}
	if val != "custom_val" {
		t.Errorf("Expected custom_val, got %s", val)
	}

	// Delete setting
	if err := repo.DeleteSetting("custom_key"); err != nil {
		t.Fatalf("DeleteSetting failed: %v", err)
	}

	_, err = repo.GetSetting("custom_key")
	if err == nil {
		t.Errorf("Expected error getting deleted setting, got nil")
	}
}

func TestSQLiteRepository_UploadsCRUD(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "persistence_uploads_test_*")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}
	defer os.RemoveAll(tempDir)

	dbPath := filepath.Join(tempDir, "test_uploads.db")
	repo, err := NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer repo.Close()

	now := time.Now()
	auto1 := &host_regiester.AutoUploadRecord{
		ID:           "auto_1",
		FileName:     "video1.mp4",
		FilePath:     "./downloads/video1.mp4",
		FileSize:     1024000,
		Host:         "streamtape",
		AccountTitle: "streamtape upload",
		Status:       "PAUSED",
		CreatedAt:    now,
	}
	auto2 := &host_regiester.AutoUploadRecord{
		ID:           "auto_2",
		FileName:     "video2.mkv",
		FilePath:     "./downloads/video2.mkv",
		FileSize:     2048000,
		Host:         "doodstream",
		AccountTitle: "doodstream upload",
		Status:       "COMPLETED",
		Percent:      100,
		VideoURL:     "https://dood.to/d/abc",
		CreatedAt:    now.Add(time.Second),
		CompletedAt:  &now,
	}

	if err := repo.SaveAutoUpload(auto1); err != nil {
		t.Fatalf("SaveAutoUpload auto1 failed: %v", err)
	}
	if err := repo.SaveAutoUpload(auto2); err != nil {
		t.Fatalf("SaveAutoUpload auto2 failed: %v", err)
	}

	autoList, err := repo.GetAllAutoUploads()
	if err != nil {
		t.Fatalf("GetAllAutoUploads failed: %v", err)
	}
	if len(autoList) != 2 {
		t.Fatalf("Expected 2 auto uploads, got %d", len(autoList))
	}

	if err := repo.ClearFinishedAutoUploads(); err != nil {
		t.Fatalf("ClearFinishedAutoUploads failed: %v", err)
	}
	autoListAfterClear, _ := repo.GetAllAutoUploads()
	if len(autoListAfterClear) != 1 || autoListAfterClear[0].ID != "auto_1" {
		t.Fatalf("Expected only PAUSED auto_1 to remain after ClearFinishedAutoUploads, got %+v", autoListAfterClear)
	}

	host1 := &host_regiester.HostUploadRecord{
		ID:           "up_1",
		Hostname:     "doodstream",
		AccountTitle: "doodstream upload",
		Name:         "manual.mp4",
		FilePath:     "./downloads/manual.mp4",
		Status:       "FAILED",
		Error:        "network timeout",
		CreatedAt:    now,
	}
	if err := repo.SaveHostUpload(host1); err != nil {
		t.Fatalf("SaveHostUpload failed: %v", err)
	}
	hostList, err := repo.GetAllHostUploads()
	if err != nil {
		t.Fatalf("GetAllHostUploads failed: %v", err)
	}
	if len(hostList) != 1 || hostList[0].Status != "FAILED" {
		t.Fatalf("Expected 1 FAILED host upload, got %+v", hostList)
	}
	if err := repo.DeleteHostUpload("up_1"); err != nil {
		t.Fatalf("DeleteHostUpload failed: %v", err)
	}
	hostListAfterDel, _ := repo.GetAllHostUploads()
	if len(hostListAfterDel) != 0 {
		t.Fatalf("Expected 0 host uploads after delete, got %d", len(hostListAfterDel))
	}
}

func TestSingleSharedSQLiteInstance(t *testing.T) {
	tempDir := t.TempDir()
	dbPath := filepath.Join(tempDir, "shared_test.db")

	repo, err := NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer repo.Close()

	sharedDB := repo.DB()
	if sharedDB == nil {
		t.Fatal("expected repo.DB() to be non-nil")
	}

	// Verify persistence GetSharedDB matches
	if GetSharedDB() != sharedDB {
		t.Errorf("GetSharedDB() != repo.DB()")
	}

	cache.SetDB(sharedDB)

	// Verify cache.GetDB matches
	if cache.GetDB() != sharedDB {
		t.Errorf("cache.GetDB() != repo.DB()")
	}

	// Verify logger.GetAuditDB matches
	if logger.GetAuditDB() != sharedDB {
		t.Errorf("logger.GetAuditDB() != repo.DB()")
	}

	// Verify requests cache uses the same database handle
	reqCache := requests.GetDefaultCache()
	if reqCache == nil || reqCache.DB() != sharedDB {
		t.Errorf("requests.GetDefaultCache().DB() != repo.DB()")
	}

	// Test writing through requests cache
	testURL := "https://api.example.com/data"
	testResp := &requests.Response{
		StatusCode: 200,
		Status:     "200 OK",
		Body:       []byte(`{"hello":"world"}`),
		URL:        testURL,
	}
	if err := reqCache.Set("test_key", testResp, 10*time.Minute); err != nil {
		t.Fatalf("reqCache.Set failed: %v", err)
	}

	// Verify that the record can be read directly from sharedDB
	var rowCount int
	if err := sharedDB.QueryRow("SELECT COUNT(*) FROM requests_cache WHERE key = 'test_key'").Scan(&rowCount); err != nil {
		t.Fatalf("failed to query requests_cache on sharedDB: %v", err)
	}
	if rowCount != 1 {
		t.Errorf("expected 1 record in requests_cache on sharedDB, got %d", rowCount)
	}
}

func TestDedicatedConfigsTables(t *testing.T) {
	tempDir := t.TempDir()
	dbPath := filepath.Join(tempDir, "configs_test.db")

	repo, err := NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	defer repo.Close()

	// 1. Test upload_hosts and upload_accounts tables
	hostJSON := `{"streamtape":{"upload_url":"https://streamtape.com/upload","upload":[{"title":"Account 1","api_key":"secret_api_key_123","username":"user1","email":"user@example.com"}]}}`
	if err := SaveHostConfig(hostJSON); err != nil {
		t.Fatalf("SaveHostConfig failed: %v", err)
	}

	gotHost, err := GetHostConfig()
	if err != nil {
		t.Fatalf("GetHostConfig failed: %v", err)
	}

	// Verify the decrypted secrets are returned properly
	var parsedHosts map[string]rawHostService
	if err := json.Unmarshal([]byte(gotHost), &parsedHosts); err != nil {
		t.Fatalf("failed to unmarshal retrieved host config: %v", err)
	}
	st, ok := parsedHosts["streamtape"]
	if !ok || len(st.Upload) != 1 {
		t.Fatalf("streamtape host or account not found in retrieved config")
	}
	if st.Upload[0].APIKey != "secret_api_key_123" || st.Upload[0].Username != "user1" || st.Upload[0].Email != "user@example.com" {
		t.Errorf("decrypted account secrets mismatch: %+v", st.Upload[0])
	}

	// Verify rows in upload_hosts table
	var hostCount int
	if err := repo.DB().QueryRow("SELECT COUNT(*) FROM upload_hosts WHERE provider = 'streamtape'").Scan(&hostCount); err != nil || hostCount != 1 {
		t.Errorf("expected 1 row in upload_hosts, got %d (err: %v)", hostCount, err)
	}

	// Verify rows in upload_accounts table
	var accountCount int
	var secretsBlob []byte
	if err := repo.DB().QueryRow("SELECT COUNT(*), secrets FROM upload_accounts WHERE title = 'Account 1'").Scan(&accountCount, &secretsBlob); err != nil || accountCount != 1 {
		t.Errorf("expected 1 row in upload_accounts, got %d (err: %v)", accountCount, err)
	}
	// Verify that secrets in the database are encrypted (do not contain plaintext "secret_api_key_123")
	if string(secretsBlob) == "secret_api_key_123" || len(secretsBlob) == 0 {
		t.Errorf("secrets in upload_accounts should be encrypted ciphertext BLOB")
	}

	// Verify neither host_configs nor settings contain config:hosts
	var inSettingsCount int
	if err := repo.DB().QueryRow("SELECT COUNT(*) FROM settings WHERE key = 'config:hosts'").Scan(&inSettingsCount); err != nil || inSettingsCount != 0 {
		t.Errorf("expected 0 row in settings for config:hosts, got %d", inSettingsCount)
	}

	// 2. Test automation_targets and automation_extensions tables
	autoJSON := `{"targets":[{"enabled":true,"host":"streamtape","account_title":"Account 1","folder_id":"folder_42","extensions":["mp4","mkv"]}]}`
	if err := SaveAutoMotionConfig(autoJSON); err != nil {
		t.Fatalf("SaveAutoMotionConfig failed: %v", err)
	}

	gotAuto, err := GetAutoMotionConfig()
	if err != nil {
		t.Fatalf("GetAutoMotionConfig failed: %v", err)
	}

	var parsedAuto rawAutoConfig
	if err := json.Unmarshal([]byte(gotAuto), &parsedAuto); err != nil {
		t.Fatalf("failed to unmarshal retrieved automotion config: %v", err)
	}
	if len(parsedAuto.Targets) != 1 {
		t.Fatalf("expected 1 target, got %d", len(parsedAuto.Targets))
	}
	tgt := parsedAuto.Targets[0]
	if tgt.Host != "streamtape" || tgt.AccountTitle != "Account 1" || tgt.FolderID != "folder_42" || !tgt.Enabled {
		t.Errorf("mismatch in automotion target: %+v", tgt)
	}
	if len(tgt.Extensions) != 2 || tgt.Extensions[0] != "mp4" || tgt.Extensions[1] != "mkv" {
		t.Errorf("mismatch in automotion target extensions: %+v", tgt.Extensions)
	}

	// Verify rows in automation_targets and automation_extensions
	var targetCount, extCount int
	if err := repo.DB().QueryRow("SELECT COUNT(*) FROM automation_targets WHERE host = 'streamtape'").Scan(&targetCount); err != nil || targetCount != 1 {
		t.Errorf("expected 1 row in automation_targets, got %d (err: %v)", targetCount, err)
	}
	if err := repo.DB().QueryRow("SELECT COUNT(*) FROM automation_extensions WHERE extension IN ('mp4', 'mkv')").Scan(&extCount); err != nil || extCount != 2 {
		t.Errorf("expected 2 rows in automation_extensions, got %d (err: %v)", extCount, err)
	}
	if err := repo.DB().QueryRow("SELECT COUNT(*) FROM settings WHERE key = 'config:automotion'").Scan(&inSettingsCount); err != nil || inSettingsCount != 0 {
		t.Errorf("expected 0 row in settings for config:automotion, got %d", inSettingsCount)
	}

	// 3. Test Foreign Key Cascading Deletions
	// Deleting target cascades to extensions
	if _, err := repo.DB().Exec("DELETE FROM automation_targets WHERE host = 'streamtape'"); err != nil {
		t.Fatalf("failed to delete target: %v", err)
	}
	if err := repo.DB().QueryRow("SELECT COUNT(*) FROM automation_extensions").Scan(&extCount); err != nil || extCount != 0 {
		t.Errorf("expected 0 rows in automation_extensions after cascade, got %d", extCount)
	}

	// Deleting host cascades to accounts
	if _, err := repo.DB().Exec("DELETE FROM upload_hosts WHERE provider = 'streamtape'"); err != nil {
		t.Fatalf("failed to delete host: %v", err)
	}
	if err := repo.DB().QueryRow("SELECT COUNT(*) FROM upload_accounts").Scan(&accountCount); err != nil || accountCount != 0 {
		t.Errorf("expected 0 rows in upload_accounts after cascade, got %d", accountCount)
	}
}
