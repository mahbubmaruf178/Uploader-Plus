package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/persistence"
)

func TestClientErrors_StoreListAndClear(t *testing.T) {
	tmpDir := t.TempDir()
	crashguard.SetCrashDir(filepath.Join(tmpDir, "crashes"))
	t.Cleanup(func() { crashguard.SetCrashDir("") })

	dbPath := filepath.Join(tmpDir, "client_errors.db")
	repo, err := persistence.NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	t.Cleanup(func() {
		persistence.SetSharedDB(nil)
		_ = repo.Close()
	})

	InitAuthStore()
	token := CreateSession()

	// 1. POST /api/client-errors stores report in SQLite & crash dir
	body, _ := json.Marshal(map[string]any{
		"boundary":        "component:TaskInspector",
		"route":           "/download",
		"message":         "TypeError: Cannot read properties of null (reading 'files')",
		"stack":           "at TaskInspector (TaskInspector.js:131:55)",
		"component_stack": "TaskInspector -> DownloadManagerPage",
	})
	postReq := httptest.NewRequest(http.MethodPost, "/api/client-errors", bytes.NewReader(body))
	postReq.Header.Set("X-Auth-Token", token)
	postRec := httptest.NewRecorder()
	HandleClientErrors(postRec, postReq)
	if postRec.Code != http.StatusOK {
		t.Fatalf("POST /api/client-errors = %d, want 200 (%s)", postRec.Code, postRec.Body.String())
	}

	var postRes map[string]any
	if err := json.Unmarshal(postRec.Body.Bytes(), &postRes); err != nil {
		t.Fatalf("unmarshal POST response failed: %v", err)
	}
	if postRes["status"] != "ok" || postRes["id"] == float64(0) {
		t.Fatalf("expected saved id > 0, got %+v", postRes)
	}

	// 2. GET /api/client-errors returns the stored error
	getReq := httptest.NewRequest(http.MethodGet, "/api/client-errors?limit=10", nil)
	getReq.Header.Set("X-Auth-Token", token)
	getRec := httptest.NewRecorder()
	HandleClientErrors(getRec, getReq)
	if getRec.Code != http.StatusOK {
		t.Fatalf("GET /api/client-errors = %d, want 200", getRec.Code)
	}
	var listRes struct {
		Status string                          `json:"status"`
		Errors []persistence.ClientErrorRecord `json:"errors"`
	}
	if err := json.Unmarshal(getRec.Body.Bytes(), &listRes); err != nil {
		t.Fatalf("unmarshal GET response failed: %v", err)
	}
	if len(listRes.Errors) != 1 || listRes.Errors[0].Boundary != "component:TaskInspector" {
		t.Fatalf("unexpected stored errors: %+v", listRes.Errors)
	}

	// 3. DELETE /api/client-errors clears all stored errors
	delReq := httptest.NewRequest(http.MethodDelete, "/api/client-errors", nil)
	delReq.Header.Set("X-Auth-Token", token)
	delRec := httptest.NewRecorder()
	HandleClientErrors(delRec, delReq)
	if delRec.Code != http.StatusOK {
		t.Fatalf("DELETE /api/client-errors = %d, want 200", delRec.Code)
	}

	remaining, err := persistence.ListClientErrors(10)
	if err != nil || len(remaining) != 0 {
		t.Fatalf("expected 0 remaining errors after clear, got %d (err=%v)", len(remaining), err)
	}
}
