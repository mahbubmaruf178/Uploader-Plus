package persistence

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"database/sql"
	"errors"
	"fmt"
	"io"

	"uploaderplus/pkg/logger"
)

// SaveSetting inserts or updates a key-value pair in the settings table.
func (r *Repository) SaveSetting(key string, value string) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	query := `
	INSERT INTO settings (key, value)
	VALUES (?, ?)
	ON CONFLICT(key) DO UPDATE SET value = excluded.value;
	`
	_, err := r.db.Exec(query, key, value)
	return err
}

// GetSetting retrieves a configuration value from the settings table by key.
func (r *Repository) GetSetting(key string) (string, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	var value string
	err := r.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, key).Scan(&value)
	if err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			logger.Errorf("[Persistence] Repository.GetSetting error: %v", err)
		}
		return "", err
	}
	return value, nil
}

// DeleteSetting removes a key-value pair from the settings table by key.
func (r *Repository) DeleteSetting(key string) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	_, err := r.db.Exec(`DELETE FROM settings WHERE key = ?`, key)
	return err
}

// GetGlobalSetting retrieves a configuration value from the settings table using the shared database handle.
func GetGlobalSetting(key string) (string, error) {
	db := GetSharedDB()
	if db == nil {
		return "", fmt.Errorf("shared database not initialized")
	}
	var value string
	err := db.QueryRow(`SELECT value FROM settings WHERE key = ?`, key).Scan(&value)
	if err != nil {
		if !errors.Is(err, sql.ErrNoRows) {
			logger.Errorf("[Persistence] GetGlobalSetting error: %v", err)
		}
		return "", err
	}
	return value, nil
}

// SaveGlobalSetting inserts or updates a key-value pair in the settings table using the shared database handle.
func SaveGlobalSetting(key, value string) error {
	db := GetSharedDB()
	if db == nil {
		return fmt.Errorf("shared database not initialized")
	}
	_, err := db.Exec(`
		INSERT INTO settings (key, value)
		VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value;
	`, key, value)
	return err
}

// DeleteGlobalSetting removes a key-value pair from the settings table using the shared database handle.
func DeleteGlobalSetting(key string) error {
	db := GetSharedDB()
	if db == nil {
		return fmt.Errorf("shared database not initialized")
	}
	_, err := db.Exec(`DELETE FROM settings WHERE key = ?`, key)
	return err
}

var secretCipherKey = []byte("UploaderPlusSecretEncryptionKey!") // 32 bytes AES-256

func encryptSecretsBlob(plaintext []byte) ([]byte, error) {
	if len(plaintext) == 0 {
		return nil, nil
	}
	block, err := aes.NewCipher(secretCipherKey)
	if err != nil {
		logger.Errorf("[Persistence] encryptSecretsBlob: aes.NewCipher failed: %v", err)
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		logger.Errorf("[Persistence] encryptSecretsBlob: cipher.NewGCM failed: %v", err)
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		logger.Errorf("[Persistence] encryptSecretsBlob: io.ReadFull failed: %v", err)
		return nil, err
	}
	return gcm.Seal(nonce, nonce, plaintext, nil), nil
}

func decryptSecretsBlob(ciphertext []byte) ([]byte, error) {
	if len(ciphertext) == 0 {
		return nil, nil
	}
	block, err := aes.NewCipher(secretCipherKey)
	if err != nil {
		logger.Errorf("[Persistence] decryptSecretsBlob: aes.NewCipher failed: %v", err)
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		logger.Errorf("[Persistence] decryptSecretsBlob: cipher.NewGCM failed: %v", err)
		return nil, err
	}
	nonceSize := gcm.NonceSize()
	if len(ciphertext) < nonceSize {
		return nil, fmt.Errorf("secrets ciphertext too short")
	}
	nonce, ct := ciphertext[:nonceSize], ciphertext[nonceSize:]
	return gcm.Open(nil, nonce, ct, nil)
}
