package persistence

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"uploaderplus/pkg/logger"
)

// AuthCredentialsRecord represents the persisted Web UI & API login credentials stored in SQLite.
// PasswordHash stores a one-way bcrypt hash (never plaintext or reversible encryption).
type AuthCredentialsRecord struct {
	Username     string
	PasswordHash string
}

// GetAuthCredentials loads the stored admin credentials from SQLite.
// Returns (nil, nil) if the database is not initialized or no record exists yet.
func GetAuthCredentials() (*AuthCredentialsRecord, error) {
	db := GetSharedDB()
	if db == nil {
		return nil, nil
	}
	return getAuthCredentialsDB(db)
}

func getAuthCredentialsDB(db *sql.DB) (*AuthCredentialsRecord, error) {
	var rec AuthCredentialsRecord
	err := db.QueryRow(`SELECT username, password_hash FROM auth_credentials WHERE id = 1`).
		Scan(&rec.Username, &rec.PasswordHash)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		logger.Errorf("[Persistence] getAuthCredentialsDB: QueryRow failed: %v", err)
		return nil, err
	}
	return &rec, nil
}

// SaveAuthCredentials upserts the single admin credential record in SQLite.
func SaveAuthCredentials(username, passwordHash string) error {
	db := GetSharedDB()
	if db == nil {
		return fmt.Errorf("shared database not initialized")
	}
	return saveAuthCredentialsDB(db, username, passwordHash)
}

func saveAuthCredentialsDB(db *sql.DB, username, passwordHash string) error {
	cleanUser := strings.TrimSpace(username)
	if cleanUser == "" {
		return fmt.Errorf("username cannot be empty")
	}
	if strings.TrimSpace(passwordHash) == "" {
		return fmt.Errorf("password hash cannot be empty")
	}

	_, err := db.Exec(`
		INSERT INTO auth_credentials (id, username, password_hash, updated_at)
		VALUES (1, ?, ?, datetime('now'))
		ON CONFLICT(id) DO UPDATE SET
			username = excluded.username,
			password_hash = excluded.password_hash,
			updated_at = datetime('now')
	`, cleanUser, passwordHash)
	if err != nil {
		logger.Errorf("[Persistence] saveAuthCredentialsDB: db.Exec failed: %v", err)
		return err
	}
	return nil
}

// ClearAuthCredentials removes the stored credential record from SQLite (primarily for tests).
func ClearAuthCredentials() error {
	db := GetSharedDB()
	if db == nil {
		return nil
	}
	_, err := db.Exec(`DELETE FROM auth_credentials`)
	return err
}

// SaveAuthSession upserts a hashed session token and its Unix expiration timestamp into SQLite
// so logged-in users remain signed in across app restarts.
func SaveAuthSession(tokenHash string, expiresAtUnix int64) error {
	db := GetSharedDB()
	if db == nil || strings.TrimSpace(tokenHash) == "" {
		return nil
	}
	_, err := db.Exec(`
		INSERT INTO auth_sessions (token_hash, expires_at, created_at)
		VALUES (?, ?, datetime('now'))
		ON CONFLICT(token_hash) DO UPDATE SET
			expires_at = excluded.expires_at
	`, tokenHash, expiresAtUnix)
	if err != nil {
		logger.Errorf("[Persistence] SaveAuthSession: db.Exec failed: %v", err)
		return err
	}
	return nil
}

// GetAuthSession looks up a single hashed session token in SQLite.
func GetAuthSession(tokenHash string) (int64, bool, error) {
	db := GetSharedDB()
	if db == nil || strings.TrimSpace(tokenHash) == "" {
		return 0, false, nil
	}
	var exp int64
	err := db.QueryRow(`SELECT expires_at FROM auth_sessions WHERE token_hash = ?`, tokenHash).Scan(&exp)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 0, false, nil
		}
		return 0, false, err
	}
	return exp, true, nil
}

// LoadActiveAuthSessions returns all non-expired session hashes from SQLite and purges expired rows.
func LoadActiveAuthSessions(nowUnix int64) (map[string]int64, error) {
	db := GetSharedDB()
	if db == nil {
		return nil, nil
	}
	_, _ = db.Exec(`DELETE FROM auth_sessions WHERE expires_at <= ?`, nowUnix)

	rows, err := db.Query(`SELECT token_hash, expires_at FROM auth_sessions WHERE expires_at > ?`, nowUnix)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	sessions := make(map[string]int64)
	for rows.Next() {
		var h string
		var exp int64
		if scanErr := rows.Scan(&h, &exp); scanErr == nil && h != "" {
			sessions[h] = exp
		}
	}
	return sessions, rows.Err()
}

// DeleteAuthSession deletes a single hashed session token from SQLite (e.g. on logout).
func DeleteAuthSession(tokenHash string) error {
	db := GetSharedDB()
	if db == nil || strings.TrimSpace(tokenHash) == "" {
		return nil
	}
	_, err := db.Exec(`DELETE FROM auth_sessions WHERE token_hash = ?`, tokenHash)
	return err
}

// DeleteAllAuthSessions removes all persisted sessions from SQLite (e.g. on password change).
func DeleteAllAuthSessions() error {
	db := GetSharedDB()
	if db == nil {
		return nil
	}
	_, err := db.Exec(`DELETE FROM auth_sessions`)
	return err
}

// DeleteExpiredAuthSessions purges expired sessions from SQLite.
func DeleteExpiredAuthSessions(nowUnix int64) error {
	db := GetSharedDB()
	if db == nil {
		return nil
	}
	_, err := db.Exec(`DELETE FROM auth_sessions WHERE expires_at <= ?`, nowUnix)
	return err
}
