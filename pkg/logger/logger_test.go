package logger

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"path/filepath"
	"testing"

	_ "modernc.org/sqlite"
)

func TestFormatRelativePath(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{`C:/workspace/uploader-plus/api/auth.go`, "api/auth.go"},
		{`C:\workspace\uploader-plus\internal\cli\root.go`, "internal/cli/root.go"},
		{`uploaderplus/pkg/driver/streamtape/streamtape.go`, "pkg/driver/streamtape/streamtape.go"},
		{`/home/runner/work/uploader-plus/uploader-plus/main.go`, "main.go"},
		{`/usr/local/go/src/net/http/server.go`, "http/server.go"},
	}

	for _, tc := range cases {
		if got := formatRelativePath(tc.in); got != tc.want {
			t.Errorf("formatRelativePath(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestAuditNoDoubleDispatchAndShutdown(t *testing.T) {
	ClearLogEntries()

	Audit("TESTCOMP", "act1", "single-audit-msg-xyz")
	AuditTask("TESTCOMP", "task_42", "started", "single-task-msg-xyz")
	AuditAPIError("voe", "/upload", 500, []byte("err body"), errors.New("boom"))

	entries, total, _ := GetLogEntries(1, 50, "all", "single-audit-msg-xyz", false)
	if total != 1 || len(entries) != 1 {
		t.Fatalf("expected exactly 1 entry for Audit (no double dispatch), got total=%d len=%d", total, len(entries))
	}

	taskEntries, taskTotal, _ := GetLogEntries(1, 50, "all", "single-task-msg-xyz", false)
	if taskTotal != 1 || len(taskEntries) != 1 {
		t.Fatalf("expected exactly 1 entry for AuditTask (no double dispatch), got total=%d len=%d", taskTotal, len(taskEntries))
	}

	apiErrEntries, apiErrTotal, _ := GetLogEntries(1, 50, "error", "API failure: /upload", false)
	if apiErrTotal != 1 || len(apiErrEntries) != 1 {
		t.Fatalf("expected exactly 1 entry for AuditAPIError (no double dispatch), got total=%d len=%d", apiErrTotal, len(apiErrEntries))
	}

	dbPath := filepath.Join(t.TempDir(), "audit.db")
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		t.Fatalf("sql.Open failed: %v", err)
	}
	defer db.Close()

	InitAuditStoreWithDB(db)
	Audit("SHUTDOWNTEST", "flush", "persisted-before-shutdown")
	Shutdown()

	var count int
	if err := db.QueryRow(`SELECT COUNT(*) FROM audit_logs WHERE message LIKE '%persisted-before-shutdown%'`).Scan(&count); err != nil {
		t.Fatalf("query audit_logs failed: %v", err)
	}
	if count != 1 {
		t.Fatalf("expected 1 flushed audit row after Shutdown, got %d", count)
	}
}

func TestContextCanceledLoggedAsUserCancelInfo(t *testing.T) {
	ClearLogEntries()

	wrapped := fmt.Errorf("Post \"https://example.com/upload\": %w", context.Canceled)
	Errorf("[LuluStream] uploadStreamOnce failed: %v", wrapped)

	errEntries, errTotal, _ := GetLogEntries(1, 20, "error", "LuluStream", false)
	if errTotal != 0 || len(errEntries) != 0 {
		t.Fatalf("expected 0 error logs for context.Canceled, got total=%d entries=%+v", errTotal, errEntries)
	}

	infoEntries, infoTotal, _ := GetLogEntries(1, 20, "info", "Canceled by user", false)
	if infoTotal != 1 || len(infoEntries) != 1 {
		t.Fatalf("expected 1 info log with 'Canceled by user', got total=%d entries=%+v", infoTotal, infoEntries)
	}
	if infoEntries[0].Message != "[LuluStream] Canceled by user" {
		t.Fatalf("unexpected log message: %q", infoEntries[0].Message)
	}
}
