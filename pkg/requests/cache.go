package requests

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	_ "modernc.org/sqlite"
	"uploaderplus/pkg/logger"
)

const (
	requestsCacheMaxRows       = 5000
	requestsCachePurgeInterval = 100
)

// CacheEntry defines the structure of stored response payloads in SQLite.
type CacheEntry struct {
	StatusCode int                 `json:"status_code"`
	Status     string              `json:"status"`
	Headers    map[string][]string `json:"headers"`
	Body       []byte              `json:"body"`
	URL        string              `json:"url"`
	CreatedAt  time.Time           `json:"created_at"`
	ExpiresAt  time.Time           `json:"expires_at"`
}

// SQLiteCache provides a thread-safe embedded key-value HTTP cache backed by SQLite DB.
type SQLiteCache struct {
	dbPath   string
	db       *sql.DB
	external bool
	mu       sync.Mutex
	setCount uint64
}

// BoltCache is an alias for SQLiteCache for backwards compatibility.
type BoltCache = SQLiteCache

var (
	defaultCache   *SQLiteCache
	defaultCacheMu sync.Mutex
)

// NewSQLiteCacheWithDB initializes a SQLiteCache using an existing shared *sql.DB instance.
func NewSQLiteCacheWithDB(db *sql.DB) (*SQLiteCache, error) {
	if db == nil {
		return nil, fmt.Errorf("provided database handle is nil")
	}

	schema := `
	CREATE TABLE IF NOT EXISTS requests_cache (
		key TEXT PRIMARY KEY,
		value BLOB NOT NULL,
		expires_at DATETIME NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_requests_cache_expires_at ON requests_cache(expires_at);
	`
	if _, err := db.Exec(schema); err != nil {
		logger.Errorf("[Requests] NewSQLiteCacheWithDB: db.Exec failed: %v", err)
		return nil, fmt.Errorf("failed to create requests_cache table: %w", err)
	}

	c := &SQLiteCache{
		dbPath:   "shared",
		db:       db,
		external: true,
	}
	_ = c.PurgeExpired()
	return c, nil
}

// SetDefaultDB configures the default HTTP requests cache to use a shared *sql.DB instance.
func SetDefaultDB(db *sql.DB) error {
	defaultCacheMu.Lock()
	defer defaultCacheMu.Unlock()

	if defaultCache != nil && !defaultCache.external {
		_ = defaultCache.Close()
	}

	c, err := NewSQLiteCacheWithDB(db)
	if err != nil {
		logger.Errorf("[Requests] SetDefaultDB: NewSQLiteCacheWithDB failed: %v", err)
		return err
	}
	defaultCache = c
	return nil
}

// NewSQLiteCache initializes or reopens a SQLite database for caching responses.
func NewSQLiteCache(dbPath string) (*SQLiteCache, error) {
	if dir := filepath.Dir(dbPath); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0755); err != nil {
			logger.Errorf("[Requests] NewSQLiteCache: os.MkdirAll failed: %v", err)
			return nil, fmt.Errorf("failed to create cache directory: %w", err)
		}
	}

	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		logger.Errorf("[Requests] NewSQLiteCache: sql.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open sqlite db at %s: %w", dbPath, err)
	}

	db.SetMaxOpenConns(1)
	if _, err := db.Exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA synchronous = NORMAL;
		PRAGMA busy_timeout = 5000;
	`); err != nil {
		logger.Errorf("[Requests] NewSQLiteCache: db.Exec failed: %v", err)
		// Non-fatal warning ignore
	}

	schema := `
	CREATE TABLE IF NOT EXISTS requests_cache (
		key TEXT PRIMARY KEY,
		value BLOB NOT NULL,
		expires_at DATETIME NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_requests_cache_expires_at ON requests_cache(expires_at);
	`
	if _, err := db.Exec(schema); err != nil {
		logger.Errorf("[Requests] NewSQLiteCache: db.Exec failed: %v", err)
		_ = db.Close()
		return nil, fmt.Errorf("failed to create cache table: %w", err)
	}

	c := &SQLiteCache{
		dbPath: dbPath,
		db:     db,
	}
	_ = c.PurgeExpired()
	return c, nil
}

// GetDefaultCache returns the singleton default SQLite cache instance.
func GetDefaultCache() *SQLiteCache {
	return getDefaultCache()
}

// getDefaultCache returns the singleton default SQLite cache instance.
func getDefaultCache() *SQLiteCache {
	defaultCacheMu.Lock()
	defer defaultCacheMu.Unlock()

	if defaultCache == nil {
		c, err := NewSQLiteCache("./data/uploaderplus.db")
		if err != nil {
			logger.Errorf("[Requests] getDefaultCache: NewSQLiteCache failed: %v", err)
			panic(fmt.Sprintf("requests: unable to initialize default cache: %v", err))
		}
		defaultCache = c
	}
	return defaultCache
}

// SetCachePath updates the storage file location for the default SQLite cache.
func SetCachePath(dbPath string) error {
	defaultCacheMu.Lock()
	defer defaultCacheMu.Unlock()

	if defaultCache != nil {
		_ = defaultCache.Close()
	}

	c, err := NewSQLiteCache(dbPath)
	if err != nil {
		logger.Errorf("[Requests] SetCachePath: NewSQLiteCache failed: %v", err)
		return err
	}
	defaultCache = c
	return nil
}

// CloseDefaultCache safely shuts down the default SQLite database handle if owned.
func CloseDefaultCache() error {
	defaultCacheMu.Lock()
	defer defaultCacheMu.Unlock()

	if defaultCache != nil {
		var err error
		if !defaultCache.external {
			err = defaultCache.Close()
		}
		defaultCache = nil
		return err
	}
	return nil
}

// Get retrieves an active (non-expired) cached Response by key.
func (c *SQLiteCache) Get(key string) (*Response, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()

	var data []byte
	var expiresAt time.Time

	row := c.db.QueryRow(`SELECT value, expires_at FROM requests_cache WHERE key = ?`, key)
	if err := row.Scan(&data, &expiresAt); err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			logger.Errorf("[Requests] SQLiteCache.Get: row.Scan failed: %v", err)
		}
		return nil, false
	}

	if time.Now().After(expiresAt) {
		_, _ = c.db.Exec(`DELETE FROM requests_cache WHERE key = ?`, key)
		return nil, false
	}

	var entry CacheEntry
	if err := json.Unmarshal(data, &entry); err != nil {
		logger.Errorf("[Requests] SQLiteCache.Get: json.Unmarshal failed: %v", err)
		return nil, false
	}

	return &Response{
		StatusCode: entry.StatusCode,
		Status:     entry.Status,
		Headers:    entry.Headers,
		Body:       entry.Body,
		URL:        entry.URL,
		FromCache:  true,
	}, true
}

// Set serializes and stores a Response object with a defined expiration TTL.
func (c *SQLiteCache) Set(key string, resp *Response, ttl time.Duration) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	now := time.Now()
	expiresAt := now.Add(ttl)

	entry := CacheEntry{
		StatusCode: resp.StatusCode,
		Status:     resp.Status,
		Headers:    resp.Headers,
		Body:       resp.Body,
		URL:        resp.URL,
		CreatedAt:  now,
		ExpiresAt:  expiresAt,
	}

	data, err := json.Marshal(entry)
	if err != nil {
		logger.Errorf("[Requests] SQLiteCache.Set: json.Marshal failed: %v", err)
		return fmt.Errorf("failed to encode cache entry: %w", err)
	}

	query := `
	INSERT INTO requests_cache (key, value, expires_at)
	VALUES (?, ?, ?)
	ON CONFLICT(key) DO UPDATE SET
		value = excluded.value,
		expires_at = excluded.expires_at;
	`
	_, err = c.db.Exec(query, key, data, expiresAt)
	if err != nil {
		return err
	}

	c.setCount++
	if c.setCount%requestsCachePurgeInterval == 0 {
		c.purgeAndCapLocked(now)
	}
	return nil
}

func (c *SQLiteCache) purgeAndCapLocked(now time.Time) {
	_, _ = c.db.Exec(`DELETE FROM requests_cache WHERE expires_at <= ?`, now)
	_, _ = c.db.Exec(`
		DELETE FROM requests_cache
		WHERE key NOT IN (
			SELECT key FROM requests_cache ORDER BY expires_at DESC LIMIT ?
		)
	`, requestsCacheMaxRows)
}

// Delete removes a single entry from the cache by key.
func (c *SQLiteCache) Delete(key string) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	_, err := c.db.Exec(`DELETE FROM requests_cache WHERE key = ?`, key)
	return err
}

// Clear drops all records from the requests_cache table.
func (c *SQLiteCache) Clear() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	_, err := c.db.Exec(`DELETE FROM requests_cache`)
	return err
}

// PurgeExpired removes all expired entries from SQLite and enforces the max row cap.
func (c *SQLiteCache) PurgeExpired() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	_, err := c.db.Exec(`DELETE FROM requests_cache WHERE expires_at <= ?`, time.Now())
	if err != nil {
		return err
	}
	_, err = c.db.Exec(`
		DELETE FROM requests_cache
		WHERE key NOT IN (
			SELECT key FROM requests_cache ORDER BY expires_at DESC LIMIT ?
		)
	`, requestsCacheMaxRows)
	return err
}

// DB returns the underlying *sql.DB instance used by the cache.
func (c *SQLiteCache) DB() *sql.DB {
	return c.db
}

// Close gracefully closes the SQLite database connection if owned by this cache.
func (c *SQLiteCache) Close() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	if c.db != nil && !c.external {
		return c.db.Close()
	}
	return nil
}
