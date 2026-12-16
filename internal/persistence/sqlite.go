package persistence

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"uploaderplus/pkg/logger"
	"uploaderplus/pkg/requests"

	_ "modernc.org/sqlite"
)

var (
	sharedDB           *sql.DB
	sharedDBMu         sync.RWMutex
	onSharedDBSetHooks []func(*sql.DB)
)

// RegisterDBHook registers a callback that is invoked whenever the shared *sql.DB is set.
func RegisterDBHook(fn func(*sql.DB)) {
	sharedDBMu.Lock()
	defer sharedDBMu.Unlock()
	onSharedDBSetHooks = append(onSharedDBSetHooks, fn)
	if sharedDB != nil {
		fn(sharedDB)
	}
}

// GetSharedDB returns the active shared SQLite database instance across the application.
func GetSharedDB() *sql.DB {
	sharedDBMu.RLock()
	defer sharedDBMu.RUnlock()
	return sharedDB
}

// SetSharedDB sets the global shared SQLite database instance.
func SetSharedDB(db *sql.DB) {
	sharedDBMu.Lock()
	defer sharedDBMu.Unlock()
	sharedDB = db
	if db != nil {
		for _, fn := range onSharedDBSetHooks {
			fn(db)
		}
	}
}

// Repository handles durable storage operations in SQLite.
type Repository struct {
	db *sql.DB
	mu sync.Mutex
}

// DB returns the underlying *sql.DB instance for this repository.
func (r *Repository) DB() *sql.DB {
	return r.db
}

// migrateLegacyDBPath transparently renames legacy "downloads.db" (and its WAL/SHM sidecars)
// to "uploaderplus.db" when the new path does not exist yet so existing users keep all data.
func migrateLegacyDBPath(dbPath string) {
	if !strings.EqualFold(filepath.Base(dbPath), "uploaderplus.db") {
		return
	}
	if _, err := os.Stat(dbPath); err == nil {
		return
	}
	legacyPath := filepath.Join(filepath.Dir(dbPath), "downloads.db")
	if _, err := os.Stat(legacyPath); err != nil {
		return
	}
	if err := os.Rename(legacyPath, dbPath); err != nil {
		logger.Warnf("[Persistence] Could not migrate legacy DB %s -> %s: %v", legacyPath, dbPath, err)
		return
	}
	for _, suffix := range []string{"-wal", "-shm"} {
		if _, err := os.Stat(legacyPath + suffix); err == nil {
			_ = os.Rename(legacyPath+suffix, dbPath+suffix)
		}
	}
	logger.Infof("[Persistence] Migrated legacy database %s -> %s", legacyPath, dbPath)
}

// NewRepository initializes a SQLite database connection and runs migrations.
func NewRepository(dbPath string) (*Repository, error) {
	dir := filepath.Dir(dbPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Errorf("[Persistence] NewRepository: os.MkdirAll failed: %v", err)
		return nil, fmt.Errorf("failed to create database directory %s: %w", dir, err)
	}

	migrateLegacyDBPath(dbPath)

	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		logger.Errorf("[Persistence] NewRepository: sql.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open sqlite db at %s: %w", dbPath, err)
	}

	// Optimize SQLite performance for high-throughput random access writes
	db.SetMaxOpenConns(1) // Single writer for SQLite safety
	if _, err := db.Exec(`
		PRAGMA journal_mode = WAL;
		PRAGMA synchronous = NORMAL;
		PRAGMA busy_timeout = 5000;
		PRAGMA foreign_keys = ON;
	`); err != nil {
		logger.Warnf("Failed to set SQLite PRAGMAs: %v", err)
	}

	repo := &Repository{db: db}
	if err := repo.migrate(); err != nil {
		logger.Errorf("[Persistence] NewRepository: repo.migrate failed: %v", err)
		db.Close()
		return nil, fmt.Errorf("database migration failed: %w", err)
	}

	// Register shared DB instance globally
	SetSharedDB(db)

	// Propagate single shared *sql.DB instance across logger and requests
	logger.InitAuditStoreWithDB(db)
	if err := requests.SetDefaultDB(db); err != nil {
		logger.Warnf("Failed to attach shared SQLite instance to requests cache: %v", err)
	}

	return repo, nil
}

// NewRepositoryWithDB wraps an existing *sql.DB handle in a Repository and runs migrations.
func NewRepositoryWithDB(db *sql.DB) (*Repository, error) {
	if db == nil {
		return nil, fmt.Errorf("provided database handle is nil")
	}

	repo := &Repository{db: db}
	if err := repo.migrate(); err != nil {
		logger.Errorf("[Persistence] NewRepositoryWithDB: repo.migrate failed: %v", err)
		return nil, fmt.Errorf("database migration failed: %w", err)
	}

	SetSharedDB(db)
	logger.InitAuditStoreWithDB(db)
	if err := requests.SetDefaultDB(db); err != nil {
		logger.Warnf("Failed to attach shared SQLite instance to requests cache: %v", err)
	}

	return repo, nil
}

const schemaDDL = `
	CREATE TABLE IF NOT EXISTS downloads (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		url TEXT NOT NULL,
		destination TEXT NOT NULL,
		engine TEXT NOT NULL,
		size INTEGER DEFAULT 0,
		downloaded INTEGER DEFAULT 0,
		uploaded INTEGER DEFAULT 0,
		status TEXT NOT NULL,
		progress REAL DEFAULT 0.0,
		speed_dl INTEGER DEFAULT 0,
		speed_ul INTEGER DEFAULT 0,
		eta INTEGER DEFAULT -1,
		error TEXT DEFAULT '',
		category TEXT DEFAULT 'General',
		info_hash TEXT DEFAULT '',
		magnet TEXT DEFAULT '',
		peers_connected INTEGER DEFAULT 0,
		peers_total INTEGER DEFAULT 0,
		seeders INTEGER DEFAULT 0,
		connections INTEGER DEFAULT 0,
		accept_range INTEGER DEFAULT 0,
		delete_after_upload INTEGER DEFAULT 0,
		skip_auto_upload INTEGER DEFAULT 0,
		headers TEXT DEFAULT '',
		created_at DATETIME NOT NULL,
		updated_at DATETIME NOT NULL
	);

	CREATE TABLE IF NOT EXISTS download_segments (
		id TEXT PRIMARY KEY,
		task_id TEXT NOT NULL,
		idx INTEGER NOT NULL,
		start_offset INTEGER NOT NULL,
		end_offset INTEGER NOT NULL,
		current_offset INTEGER NOT NULL,
		completed INTEGER DEFAULT 0,
		retry_count INTEGER DEFAULT 0,
		FOREIGN KEY(task_id) REFERENCES downloads(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS torrent_pieces (
		task_id TEXT NOT NULL,
		piece_index INTEGER NOT NULL,
		completed INTEGER DEFAULT 0,
		verified INTEGER DEFAULT 0,
		PRIMARY KEY (task_id, piece_index),
		FOREIGN KEY(task_id) REFERENCES downloads(id) ON DELETE CASCADE
	);

	CREATE TABLE IF NOT EXISTS settings (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS auth_credentials (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		username TEXT NOT NULL,
		password_hash TEXT NOT NULL,
		updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS auth_sessions (
		token_hash TEXT PRIMARY KEY,
		expires_at INTEGER NOT NULL,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	);
	CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions(expires_at);

	CREATE TABLE IF NOT EXISTS client_errors (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		boundary TEXT NOT NULL,
		route TEXT NOT NULL DEFAULT '',
		message TEXT NOT NULL,
		stack TEXT NOT NULL DEFAULT '',
		component_stack TEXT NOT NULL DEFAULT '',
		user_agent TEXT NOT NULL DEFAULT '',
		metadata TEXT NOT NULL DEFAULT '',
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	);
	CREATE INDEX IF NOT EXISTS idx_client_errors_created_at ON client_errors(created_at DESC);

	CREATE TABLE IF NOT EXISTS automation_targets (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		host TEXT NOT NULL,
		account_title TEXT NOT NULL,
		folder_id TEXT DEFAULT '',
		enabled INTEGER NOT NULL DEFAULT 1,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS automation_extensions (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		target_id INTEGER NOT NULL,
		extension TEXT NOT NULL,
		FOREIGN KEY (target_id)
			REFERENCES automation_targets(id)
			ON DELETE CASCADE,
		UNIQUE(target_id, extension)
	);

	CREATE TABLE IF NOT EXISTS upload_hosts (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		provider TEXT NOT NULL UNIQUE,
		upload_url TEXT NOT NULL DEFAULT '',
		enabled INTEGER NOT NULL DEFAULT 1,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
	);

	CREATE TABLE IF NOT EXISTS upload_accounts (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		host_id INTEGER NOT NULL,
		title TEXT NOT NULL DEFAULT '',
		enabled INTEGER NOT NULL DEFAULT 1,
		settings_json TEXT NOT NULL DEFAULT '{}',
		secrets BLOB,
		created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (host_id)
			REFERENCES upload_hosts(id)
			ON DELETE CASCADE
	);

	CREATE INDEX IF NOT EXISTS idx_upload_accounts_host
		ON upload_accounts(host_id);

	CREATE TABLE IF NOT EXISTS auto_uploads (
		id TEXT PRIMARY KEY,
		file_name TEXT NOT NULL,
		file_path TEXT NOT NULL,
		file_size INTEGER DEFAULT 0,
		host TEXT NOT NULL,
		account_title TEXT DEFAULT '',
		folder_id TEXT DEFAULT '',
		status TEXT NOT NULL,
		uploaded INTEGER DEFAULT 0,
		total INTEGER DEFAULT 0,
		speed REAL DEFAULT 0.0,
		percent REAL DEFAULT 0.0,
		video_url TEXT DEFAULT '',
		file_code TEXT DEFAULT '',
		error TEXT DEFAULT '',
		created_at DATETIME NOT NULL,
		completed_at DATETIME
	);

	CREATE TABLE IF NOT EXISTS host_uploads (
		id TEXT PRIMARY KEY,
		hostname TEXT NOT NULL,
		account_title TEXT DEFAULT '',
		name TEXT NOT NULL,
		file_path TEXT NOT NULL,
		folder_id TEXT DEFAULT '',
		status TEXT NOT NULL,
		uploaded INTEGER DEFAULT 0,
		total INTEGER DEFAULT 0,
		speed REAL DEFAULT 0.0,
		percent REAL DEFAULT 0.0,
		result_json TEXT DEFAULT '',
		error TEXT DEFAULT '',
		created_at DATETIME NOT NULL,
		updated_at DATETIME NOT NULL
	);

	CREATE TABLE IF NOT EXISTS host_list_cache (
		cache_key TEXT PRIMARY KEY,
		hostname TEXT NOT NULL,
		title TEXT NOT NULL,
		account_id TEXT NOT NULL,
		folder_id TEXT NOT NULL,
		raw_json BLOB NOT NULL,
		cached_at DATETIME NOT NULL,
		expires_at DATETIME NOT NULL
	);

	CREATE TABLE IF NOT EXISTS requests_cache (
		key TEXT PRIMARY KEY,
		value BLOB NOT NULL,
		expires_at DATETIME NOT NULL
	);

	CREATE TABLE IF NOT EXISTS audit_logs (
		id TEXT PRIMARY KEY,
		timestamp DATETIME NOT NULL,
		level TEXT NOT NULL,
		component TEXT DEFAULT '',
		action TEXT DEFAULT '',
		task_id TEXT DEFAULT '',
		message TEXT NOT NULL,
		caller TEXT DEFAULT '',
		fields_json TEXT DEFAULT '{}'
	);

	CREATE INDEX IF NOT EXISTS idx_downloads_status ON downloads(status);
	CREATE INDEX IF NOT EXISTS idx_downloads_url ON downloads(url);
	CREATE INDEX IF NOT EXISTS idx_downloads_destination ON downloads(destination);
	CREATE INDEX IF NOT EXISTS idx_segments_task_id ON download_segments(task_id);
	CREATE INDEX IF NOT EXISTS idx_auto_uploads_status ON auto_uploads(status);
	CREATE INDEX IF NOT EXISTS idx_host_uploads_status ON host_uploads(status);
	CREATE INDEX IF NOT EXISTS idx_host_list_cache_host ON host_list_cache(hostname);
	CREATE INDEX IF NOT EXISTS idx_host_list_cache_account ON host_list_cache(hostname, account_id, title);
	CREATE INDEX IF NOT EXISTS idx_host_list_cache_expires_at ON host_list_cache(expires_at);
	CREATE INDEX IF NOT EXISTS idx_requests_cache_expires_at ON requests_cache(expires_at);
	CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp);
	CREATE INDEX IF NOT EXISTS idx_audit_logs_component ON audit_logs(component);
	CREATE INDEX IF NOT EXISTS idx_audit_logs_task_id ON audit_logs(task_id);
	CREATE INDEX IF NOT EXISTS idx_audit_logs_level ON audit_logs(level);
`

// migrate creates required database tables and indices.
func (r *Repository) migrate() error {
	if err := r.applySchemaDDL(); err != nil {
		return err
	}
	r.migrateLegacyDBConfigs()
	return r.migrateIncrementalColumns()
}

func (r *Repository) applySchemaDDL() error {
	if _, err := r.db.Exec(schemaDDL); err != nil {
		logger.Errorf("[Persistence] Repository.migrate: r.db.Exec failed: %v", err)
		return err
	}
	return nil
}

func (r *Repository) migrateLegacyDBConfigs() {
	hostMigratedOK := r.migrateLegacyHostConfigs()
	autoMigratedOK := r.migrateLegacyAutomotionConfigs()

	// Only drop legacy single-row tables/keys after their respective migration succeeded
	if hostMigratedOK {
		_, _ = r.db.Exec(`DROP TABLE IF EXISTS host_configs; DELETE FROM settings WHERE key = 'config:hosts';`)
	}
	if autoMigratedOK {
		_, _ = r.db.Exec(`DROP TABLE IF EXISTS automotion_configs; DELETE FROM settings WHERE key = 'config:automotion';`)
	}
}

func (r *Repository) migrateLegacyHostConfigs() bool {
	var hostCount int
	if err := r.db.QueryRow(`SELECT COUNT(*) FROM upload_hosts`).Scan(&hostCount); err != nil || hostCount != 0 {
		return true
	}
	var legacyHostData string
	_ = r.db.QueryRow(`SELECT data FROM host_configs WHERE id = 'default'`).Scan(&legacyHostData)
	if legacyHostData == "" {
		_ = r.db.QueryRow(`SELECT value FROM settings WHERE key = 'config:hosts'`).Scan(&legacyHostData)
	}
	if legacyHostData == "" {
		return true
	}
	if err := saveHostConfigDB(r.db, legacyHostData); err != nil {
		logger.Errorf("[Persistence] Legacy host config migration failed (preserving legacy table): %v", err)
		return false
	}
	return true
}

func (r *Repository) migrateLegacyAutomotionConfigs() bool {
	var autoCount int
	if err := r.db.QueryRow(`SELECT COUNT(*) FROM automation_targets`).Scan(&autoCount); err != nil || autoCount != 0 {
		return true
	}
	var legacyAutoData string
	_ = r.db.QueryRow(`SELECT data FROM automotion_configs WHERE id = 'default'`).Scan(&legacyAutoData)
	if legacyAutoData == "" {
		_ = r.db.QueryRow(`SELECT value FROM settings WHERE key = 'config:automotion'`).Scan(&legacyAutoData)
	}
	if legacyAutoData == "" {
		return true
	}
	if err := saveAutoMotionConfigDB(r.db, legacyAutoData); err != nil {
		logger.Errorf("[Persistence] Legacy automotion config migration failed (preserving legacy table): %v", err)
		return false
	}
	return true
}

func (r *Repository) migrateIncrementalColumns() error {
	// Safe idempotent column migrations verified via PRAGMA table_info
	type colMigration struct {
		table string
		col   string
		def   string
	}
	migrations := []colMigration{
		{"downloads", "peers_connected", "INTEGER DEFAULT 0"},
		{"downloads", "peers_total", "INTEGER DEFAULT 0"},
		{"downloads", "seeders", "INTEGER DEFAULT 0"},
		{"downloads", "connections", "INTEGER DEFAULT 0"},
		{"downloads", "accept_range", "INTEGER DEFAULT 0"},
		{"downloads", "delete_after_upload", "INTEGER DEFAULT 0"},
		{"downloads", "skip_auto_upload", "INTEGER DEFAULT 0"},
		{"downloads", "headers", "TEXT DEFAULT ''"},
		{"auto_uploads", "folder_name", "TEXT DEFAULT ''"},
		{"auto_uploads", "delete_after_upload", "INTEGER DEFAULT 0"},
	}
	for _, m := range migrations {
		if err := ensureColumnExists(r.db, m.table, m.col, m.def); err != nil {
			logger.Errorf("[Persistence] Repository.migrate: ensureColumnExists(%s.%s) failed: %v", m.table, m.col, err)
			return err
		}
	}
	return nil
}

func ensureColumnExists(db *sql.DB, table, col, def string) error {
	rows, err := db.Query(fmt.Sprintf(`PRAGMA table_info(%s);`, table))
	if err != nil {
		return err
	}
	defer rows.Close()

	for rows.Next() {
		var (
			cid       int
			name      string
			colType   string
			notNull   int
			dfltValue sql.NullString
			pk        int
		)
		if err := rows.Scan(&cid, &name, &colType, &notNull, &dfltValue, &pk); err != nil {
			return err
		}
		if strings.EqualFold(name, col) {
			return nil
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}

	_, err = db.Exec(fmt.Sprintf(`ALTER TABLE %s ADD COLUMN %s %s;`, table, col, def))
	if err != nil && !strings.Contains(strings.ToLower(err.Error()), "duplicate column name") {
		return err
	}
	return nil
}

// Close gracefully closes the SQLite database connection.
func (r *Repository) Close() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.db != nil {
		sharedDBMu.Lock()
		if sharedDB == r.db {
			sharedDB = nil
		}
		sharedDBMu.Unlock()

		_, _ = r.db.Exec(`PRAGMA wal_checkpoint(TRUNCATE);`)
		return r.db.Close()
	}
	return nil
}
