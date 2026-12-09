package persistence

import (
	"fmt"
	"strings"
	"time"

	"uploaderplus/pkg/logger"
)

const maxStoredClientErrors = 500

// ClientErrorRecord represents a frontend JavaScript / Preact ErrorBoundary failure stored in SQLite.
type ClientErrorRecord struct {
	ID             int64  `json:"id"`
	Boundary       string `json:"boundary"`
	Route          string `json:"route"`
	Message        string `json:"message"`
	Stack          string `json:"stack"`
	ComponentStack string `json:"component_stack"`
	UserAgent      string `json:"user_agent"`
	Metadata       string `json:"metadata,omitempty"`
	CreatedAt      string `json:"created_at"`
}

func truncateStr(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen]
}

// SaveClientError inserts a frontend error record into SQLite and prunes older rows beyond maxStoredClientErrors.
func SaveClientError(rec ClientErrorRecord) (int64, error) {
	db := GetSharedDB()
	if db == nil {
		return 0, fmt.Errorf("shared database not initialized")
	}

	boundary := truncateStr(rec.Boundary, 128)
	if boundary == "" {
		boundary = "unknown"
	}
	route := truncateStr(rec.Route, 512)
	message := truncateStr(rec.Message, 2048)
	if message == "" {
		message = "Unknown frontend error"
	}
	stack := truncateStr(rec.Stack, 16384)
	compStack := truncateStr(rec.ComponentStack, 8192)
	ua := truncateStr(rec.UserAgent, 512)
	meta := truncateStr(rec.Metadata, 4096)
	createdAt := rec.CreatedAt
	if strings.TrimSpace(createdAt) == "" {
		createdAt = time.Now().UTC().Format(time.RFC3339)
	}

	res, err := db.Exec(`
		INSERT INTO client_errors (boundary, route, message, stack, component_stack, user_agent, metadata, created_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`, boundary, route, message, stack, compStack, ua, meta, createdAt)
	if err != nil {
		logger.Errorf("[Persistence] SaveClientError: db.Exec failed: %v", err)
		return 0, err
	}

	id, _ := res.LastInsertId()

	// Keep the table bounded to the latest maxStoredClientErrors entries
	_, _ = db.Exec(`
		DELETE FROM client_errors
		WHERE id NOT IN (
			SELECT id FROM client_errors ORDER BY id DESC LIMIT ?
		)
	`, maxStoredClientErrors)

	return id, nil
}

// ListClientErrors returns recent frontend error records ordered newest first.
func ListClientErrors(limit int) ([]ClientErrorRecord, error) {
	db := GetSharedDB()
	if db == nil {
		return []ClientErrorRecord{}, nil
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}

	rows, err := db.Query(`
		SELECT id, boundary, route, message, stack, component_stack, user_agent, metadata, created_at
		FROM client_errors
		ORDER BY id DESC
		LIMIT ?
	`, limit)
	if err != nil {
		logger.Errorf("[Persistence] ListClientErrors: db.Query failed: %v", err)
		return nil, err
	}
	defer rows.Close()

	out := make([]ClientErrorRecord, 0)
	for rows.Next() {
		var r ClientErrorRecord
		if err := rows.Scan(&r.ID, &r.Boundary, &r.Route, &r.Message, &r.Stack, &r.ComponentStack, &r.UserAgent, &r.Metadata, &r.CreatedAt); err != nil {
			continue
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// ClearClientErrors deletes all stored frontend error records from SQLite.
func ClearClientErrors() error {
	db := GetSharedDB()
	if db == nil {
		return nil
	}
	_, err := db.Exec(`DELETE FROM client_errors`)
	return err
}
