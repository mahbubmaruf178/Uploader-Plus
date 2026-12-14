package cache

import (
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"time"

	"uploaderplus/pkg/logger"

	_ "modernc.org/sqlite"
)

const sqlitePurgeEveryWrites = 100

var (
	// L2 SQLite persistent storage
	cacheDB           *sql.DB
	cacheDBMu         sync.RWMutex
	cacheDBPath       = "./data/uploaderplus.db"
	cacheDBIsExternal bool
	cacheWriteCount   uint64
)

func purgeExpiredSQLiteCache(db *sql.DB) {
	if db == nil {
		return
	}
	_, _ = db.Exec(`DELETE FROM host_list_cache WHERE expires_at < ?`, time.Now())
}

// SetDB allows injecting an existing *sql.DB handle (e.g. from central persistence repository).
func SetDB(db *sql.DB) {
	cacheDBMu.Lock()
	if cacheDB != nil && cacheDB != db && !cacheDBIsExternal {
		_ = cacheDB.Close()
	}
	cacheDB = db
	cacheDBIsExternal = (db != nil)
	cacheDBMu.Unlock()

	if db != nil {
		purgeExpiredSQLiteCache(db)
	}
}

// GetDB returns the currently attached SQLite database instance.
func GetDB() *sql.DB {
	cacheDBMu.RLock()
	defer cacheDBMu.RUnlock()
	return cacheDB
}

func getCacheDB() (*sql.DB, error) {
	cacheDBMu.RLock()
	if cacheDB != nil {
		db := cacheDB
		cacheDBMu.RUnlock()
		return db, nil
	}
	cacheDBMu.RUnlock()

	cacheDBMu.Lock()
	defer cacheDBMu.Unlock()
	if cacheDB != nil {
		return cacheDB, nil
	}

	p := cacheDBPath
	if p == "" {
		p = "./data/uploaderplus.db"
		cacheDBPath = p
	}

	if dir := filepath.Dir(p); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0755); err != nil {
			logger.Errorf("[Cache] getCacheDB: os.MkdirAll failed: %v", err)
			return nil, fmt.Errorf("failed to create cache database directory %s: %w", dir, err)
		}
	}

	db, err := sql.Open("sqlite", p)
	if err != nil {
		logger.Errorf("[Cache] getCacheDB: sql.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open sqlite cache db at %s: %w", p, err)
	}

	db.SetMaxOpenConns(1)
	_, _ = db.Exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA synchronous = NORMAL;
		PRAGMA busy_timeout = 5000;
	`)

	schema := `
	CREATE TABLE IF NOT EXISTS host_list_cache (
		cache_key   TEXT PRIMARY KEY,
		hostname    TEXT NOT NULL,
		title       TEXT NOT NULL,
		account_id  TEXT NOT NULL,
		folder_id   TEXT NOT NULL,
		raw_json    BLOB NOT NULL,
		cached_at   DATETIME NOT NULL,
		expires_at  DATETIME NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_host_list_cache_host ON host_list_cache(hostname);
	CREATE INDEX IF NOT EXISTS idx_host_list_cache_account ON host_list_cache(hostname, account_id, title);
	CREATE INDEX IF NOT EXISTS idx_host_list_cache_expires_at ON host_list_cache(expires_at);
	`
	if _, err := db.Exec(schema); err != nil {
		logger.Errorf("[Cache] getCacheDB: db.Exec failed: %v", err)
		_ = db.Close()
		return nil, fmt.Errorf("failed to initialize host_list_cache schema: %w", err)
	}

	purgeExpiredSQLiteCache(db)
	cacheDB = db
	return cacheDB, nil
}

func getSQLiteCacheEntry(cacheKey string) (*HostListCacheEntry, error) {
	db, err := getCacheDB()
	if err != nil {
		logger.Errorf("[Cache] getSQLiteCacheEntry: getCacheDB failed: %v", err)
		return nil, err
	}

	row := db.QueryRow(`
		SELECT hostname, title, account_id, folder_id, raw_json, cached_at, expires_at
		FROM host_list_cache
		WHERE cache_key = ?
	`, cacheKey)

	var (
		dbHostname, dbTitle, dbAccID, dbFolderID string
		dbRaw                                    []byte
		dbCachedAt, dbExpiresAt                  time.Time
	)

	if err := row.Scan(&dbHostname, &dbTitle, &dbAccID, &dbFolderID, &dbRaw, &dbCachedAt, &dbExpiresAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		logger.Errorf("[Cache] getSQLiteCacheEntry: row.Scan failed: %v", err)
		return nil, err
	}

	return &HostListCacheEntry{
		Hostname:  dbHostname,
		Title:     dbTitle,
		AccountID: dbAccID,
		FolderID:  dbFolderID,
		RawJSON:   dbRaw,
		CachedAt:  dbCachedAt,
		ExpiresAt: dbExpiresAt,
	}, nil
}

func saveSQLiteCacheEntry(cacheKey string, entry *HostListCacheEntry) error {
	db, err := getCacheDB()
	if err != nil {
		logger.Errorf("[Cache] saveSQLiteCacheEntry: getCacheDB failed: %v", err)
		return err
	}

	query := `
	INSERT INTO host_list_cache (cache_key, hostname, title, account_id, folder_id, raw_json, cached_at, expires_at)
	VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	ON CONFLICT(cache_key) DO UPDATE SET
		hostname   = excluded.hostname,
		title      = excluded.title,
		account_id = excluded.account_id,
		folder_id  = excluded.folder_id,
		raw_json   = excluded.raw_json,
		cached_at  = excluded.cached_at,
		expires_at = excluded.expires_at;
	`
	_, err = db.Exec(query, cacheKey, entry.Hostname, entry.Title, entry.AccountID, entry.FolderID, entry.RawJSON, entry.CachedAt, entry.ExpiresAt)
	if err == nil && atomic.AddUint64(&cacheWriteCount, 1)%sqlitePurgeEveryWrites == 0 {
		purgeExpiredSQLiteCache(db)
	}
	return err
}

func deleteSQLiteCacheByHostname(hostname, title string) error {
	db, err := getCacheDB()
	if err != nil {
		logger.Errorf("[Cache] deleteSQLiteCacheByHostname: getCacheDB failed: %v", err)
		return err
	}

	if title == "" {
		_, err = db.Exec(`DELETE FROM host_list_cache WHERE hostname = ?`, hostname)
	} else {
		_, err = db.Exec(`DELETE FROM host_list_cache WHERE hostname = ? AND (title = ? OR title = '')`, hostname, title)
	}
	return err
}

func deleteSQLiteCacheByConfig(hostname, accID, title string) error {
	db, err := getCacheDB()
	if err != nil {
		logger.Errorf("[Cache] deleteSQLiteCacheByConfig: getCacheDB failed: %v", err)
		return err
	}

	if title != "" {
		_, err = db.Exec(`DELETE FROM host_list_cache WHERE hostname = ? AND (account_id = ? OR title = ?)`, hostname, accID, title)
	} else {
		_, err = db.Exec(`DELETE FROM host_list_cache WHERE hostname = ? AND account_id = ?`, hostname, accID)
	}
	return err
}

func clearSQLiteCache() error {
	db, err := getCacheDB()
	if err != nil {
		logger.Errorf("[Cache] clearSQLiteCache: getCacheDB failed: %v", err)
		return err
	}
	_, err = db.Exec(`DELETE FROM host_list_cache`)
	return err
}
