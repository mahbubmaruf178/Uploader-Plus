package persistence

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"

	"uploaderplus/pkg/logger"
)

type rawAutoTarget struct {
	Enabled              bool     `json:"enabled"`
	Host                 string   `json:"host"`
	AccountTitle         string   `json:"account_title"`
	FolderID             string   `json:"folder_id"`
	Extensions           []string `json:"extensions"`
	RotateAccounts       bool     `json:"rotate_accounts,omitempty"`
	FallbackHost         string   `json:"fallback_host,omitempty"`
	FallbackAccountTitle string   `json:"fallback_account_title,omitempty"`
	FallbackFolderID     string   `json:"fallback_folder_id,omitempty"`
}

func ensureAutoMotionFailoverColumns(db *sql.DB) {
	stmts := []string{
		`ALTER TABLE automation_targets ADD COLUMN rotate_accounts INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE automation_targets ADD COLUMN fallback_host TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE automation_targets ADD COLUMN fallback_account_title TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE automation_targets ADD COLUMN fallback_folder_id TEXT NOT NULL DEFAULT ''`,
	}
	for _, stmt := range stmts {
		_, _ = db.Exec(stmt)
	}
}

type rawAutoConfig struct {
	Targets []rawAutoTarget `json:"targets"`
}

func saveAutoMotionConfigDB(db *sql.DB, data string) error {
	ensureAutoMotionFailoverColumns(db)
	var cfg rawAutoConfig
	if err := json.Unmarshal([]byte(data), &cfg); err != nil {
		logger.Errorf("[Persistence] saveAutoMotionConfigDB: json.Unmarshal failed: %v", err)
		return fmt.Errorf("invalid automotion config JSON: %w", err)
	}

	tx, err := db.Begin()
	if err != nil {
		logger.Errorf("[Persistence] saveAutoMotionConfigDB: db.Begin failed: %v", err)
		return err
	}
	defer tx.Rollback()

	if _, err := tx.Exec(`DELETE FROM automation_targets`); err != nil {
		logger.Errorf("[Persistence] saveAutoMotionConfigDB: tx.Exec failed: %v", err)
		return err
	}
	if _, err := tx.Exec(`DELETE FROM automation_extensions`); err != nil {
		logger.Errorf("[Persistence] saveAutoMotionConfigDB: tx.Exec failed: %v", err)
		return err
	}

	for _, t := range cfg.Targets {
		enabledInt := 1
		if !t.Enabled {
			enabledInt = 0
		}
		rotateInt := 0
		if t.RotateAccounts {
			rotateInt = 1
		}
		res, err := tx.Exec(`
			INSERT INTO automation_targets (host, account_title, folder_id, enabled, rotate_accounts, fallback_host, fallback_account_title, fallback_folder_id, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
		`, t.Host, t.AccountTitle, t.FolderID, enabledInt, rotateInt, t.FallbackHost, t.FallbackAccountTitle, t.FallbackFolderID)
		if err != nil {
			logger.Errorf("[Persistence] saveAutoMotionConfigDB: tx.Exec failed: %v", err)
			return err
		}
		targetID, err := res.LastInsertId()
		if err != nil {
			logger.Errorf("[Persistence] saveAutoMotionConfigDB: res.LastInsertId failed: %v", err)
			return err
		}

		for _, ext := range t.Extensions {
			ext = strings.TrimSpace(ext)
			if ext == "" {
				continue
			}
			_, err = tx.Exec(`
				INSERT OR IGNORE INTO automation_extensions (target_id, extension)
				VALUES (?, ?)
			`, targetID, ext)
			if err != nil {
				logger.Errorf("[Persistence] saveAutoMotionConfigDB: tx.Exec failed: %v", err)
				return err
			}
		}
	}

	if _, err := tx.Exec(`
		INSERT INTO settings (key, value) VALUES ('automotion_migrated', '1')
		ON CONFLICT(key) DO UPDATE SET value = '1'
	`); err != nil {
		logger.Errorf("[Persistence] saveAutoMotionConfigDB: tx.Exec failed: %v", err)
		return err
	}

	return tx.Commit()
}

type autoMotionTargetRow struct {
	id                   int64
	host                 string
	accountTitle         string
	folderID             string
	enabled              bool
	rotateAccounts       bool
	fallbackHost         string
	fallbackAccountTitle string
	fallbackFolderID     string
}

func getAutoMotionConfigDB(db *sql.DB) (string, error) {
	ensureAutoMotionFailoverColumns(db)
	tx, err := db.Begin()
	if err != nil {
		logger.Errorf("[Persistence] getAutoMotionConfigDB: db.Begin failed: %v", err)
		return "", err
	}
	defer tx.Rollback()

	targets, err := queryAutoMotionTargets(tx)
	if err != nil {
		return "", err
	}
	if len(targets) == 0 {
		return emptyAutoMotionConfig(tx)
	}
	resTargets, err := buildRawAutoTargets(tx, targets)
	if err != nil {
		return "", err
	}
	out, err := json.Marshal(rawAutoConfig{Targets: resTargets})
	if err != nil {
		logger.Errorf("[Persistence] getAutoMotionConfigDB: json.Marshal failed: %v", err)
		return "", err
	}
	return string(out), nil
}

func queryAutoMotionTargets(tx *sql.Tx) ([]autoMotionTargetRow, error) {
	rows, err := tx.Query(`
		SELECT id, host, account_title, folder_id, enabled,
		       COALESCE(rotate_accounts, 0), COALESCE(fallback_host, ''),
		       COALESCE(fallback_account_title, ''), COALESCE(fallback_folder_id, '')
		FROM automation_targets
		ORDER BY id ASC
	`)
	if err != nil {
		logger.Errorf("[Persistence] getAutoMotionConfigDB: tx.Query failed: %v", err)
		return nil, err
	}
	defer rows.Close()

	var targets []autoMotionTargetRow
	for rows.Next() {
		item, err := scanAutoMotionTarget(rows)
		if err != nil {
			return nil, err
		}
		targets = append(targets, item)
	}
	return targets, rows.Err()
}

func scanAutoMotionTarget(rows *sql.Rows) (autoMotionTargetRow, error) {
	var item autoMotionTargetRow
	var enabledInt, rotateInt int
	err := rows.Scan(
		&item.id, &item.host, &item.accountTitle, &item.folderID,
		&enabledInt, &rotateInt, &item.fallbackHost, &item.fallbackAccountTitle, &item.fallbackFolderID,
	)
	if err != nil {
		logger.Errorf("[Persistence] getAutoMotionConfigDB: rows.Scan failed: %v", err)
		return autoMotionTargetRow{}, err
	}
	item.enabled = enabledInt == 1
	item.rotateAccounts = rotateInt == 1
	return item, nil
}

func emptyAutoMotionConfig(tx *sql.Tx) (string, error) {
	var migrated string
	if err := tx.QueryRow(`SELECT value FROM settings WHERE key = 'automotion_migrated'`).Scan(&migrated); err == nil && migrated == "1" {
		return `{"targets":[]}`, nil
	}
	return "", sql.ErrNoRows
}

func queryAutoMotionExtensions(tx *sql.Tx, targetID int64) ([]string, error) {
	extRows, err := tx.Query(`SELECT extension FROM automation_extensions WHERE target_id = ? ORDER BY id ASC`, targetID)
	if err != nil {
		logger.Errorf("[Persistence] getAutoMotionConfigDB: tx.Query failed: %v", err)
		return nil, err
	}
	defer extRows.Close()

	exts := []string{}
	for extRows.Next() {
		var ext string
		if err := extRows.Scan(&ext); err == nil && ext != "" {
			exts = append(exts, ext)
		}
	}
	return exts, extRows.Err()
}

func buildRawAutoTargets(tx *sql.Tx, targets []autoMotionTargetRow) ([]rawAutoTarget, error) {
	var resTargets []rawAutoTarget
	for _, t := range targets {
		exts, err := queryAutoMotionExtensions(tx, t.id)
		if err != nil {
			return nil, err
		}
		resTargets = append(resTargets, rawAutoTarget{
			Enabled:              t.enabled,
			Host:                 t.host,
			AccountTitle:         t.accountTitle,
			FolderID:             t.folderID,
			Extensions:           exts,
			RotateAccounts:       t.rotateAccounts,
			FallbackHost:         t.fallbackHost,
			FallbackAccountTitle: t.fallbackAccountTitle,
			FallbackFolderID:     t.fallbackFolderID,
		})
	}
	return resTargets, nil
}

// GetAutoMotionConfig retrieves the automotion configuration JSON from the automation_targets and automation_extensions tables.
func GetAutoMotionConfig() (string, error) {
	db := GetSharedDB()
	if db == nil {
		return "", fmt.Errorf("shared database not initialized")
	}
	return getAutoMotionConfigDB(db)
}

// SaveAutoMotionConfig stores the automotion configuration JSON normalized into automation_targets and automation_extensions tables.
func SaveAutoMotionConfig(data string) error {
	db := GetSharedDB()
	if db == nil {
		return fmt.Errorf("shared database not initialized")
	}
	return saveAutoMotionConfigDB(db, data)
}
