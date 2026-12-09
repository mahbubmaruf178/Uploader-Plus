package persistence

import (
	"database/sql"
	"encoding/json"
	"fmt"

	"uploaderplus/pkg/logger"
)

type hostAccountSettings struct {
	Email        string `json:"email,omitempty"`
	RootFolderID string `json:"root_folder_id,omitempty"`
	ShareID      string `json:"share_id,omitempty"`
	DeviceID     string `json:"device_id,omitempty"`
	TwoFA        string `json:"two_fa,omitempty"`
	Host         string `json:"host,omitempty"`
	Port         int    `json:"port,omitempty"`
	Secure       bool   `json:"secure,omitempty"`
}

type hostAccountSecrets struct {
	APIKey       string `json:"api_key,omitempty"`
	Username     string `json:"username,omitempty"`
	Pass         string `json:"pass,omitempty"`
	RefreshToken string `json:"refresh_token,omitempty"`
	ClientID     string `json:"client_id,omitempty"`
	ClientSecret string `json:"client_secret,omitempty"`
	Cookie       string `json:"cookie,omitempty"`
	SharePwd     string `json:"share_pwd,omitempty"`
}

type rawUploadAccount struct {
	Title        string `json:"title"`
	APIKey       string `json:"api_key"`
	Username     string `json:"username"`
	Pass         string `json:"pass"`
	Email        string `json:"email,omitempty"`
	RefreshToken string `json:"refresh_token,omitempty"`
	ClientID     string `json:"client_id,omitempty"`
	ClientSecret string `json:"client_secret,omitempty"`
	RootFolderID string `json:"root_folder_id,omitempty"`
	Cookie       string `json:"cookie,omitempty"`
	ShareID      string `json:"share_id,omitempty"`
	SharePwd     string `json:"share_pwd,omitempty"`
	DeviceID     string `json:"device_id,omitempty"`
	TwoFA        string `json:"two_fa,omitempty"`
	Host         string `json:"host,omitempty"`
	Port         int    `json:"port,omitempty"`
	Secure       bool   `json:"secure,omitempty"`
}

type rawHostService struct {
	UploadURL string             `json:"upload_url"`
	Upload    []rawUploadAccount `json:"upload"`
}

func saveHostConfigDB(db *sql.DB, data string) error {
	var services map[string]rawHostService
	if err := json.Unmarshal([]byte(data), &services); err != nil {
		logger.Errorf("[Persistence] saveHostConfigDB: json.Unmarshal failed: %v", err)
		return fmt.Errorf("invalid host config JSON: %w", err)
	}

	tx, err := db.Begin()
	if err != nil {
		logger.Errorf("[Persistence] saveHostConfigDB: db.Begin failed: %v", err)
		return err
	}
	defer tx.Rollback()

	for provider, svc := range services {
		_, err := tx.Exec(`
			INSERT INTO upload_hosts (provider, upload_url, enabled, created_at, updated_at)
			VALUES (?, ?, 1, datetime('now'), datetime('now'))
			ON CONFLICT(provider) DO UPDATE SET upload_url = excluded.upload_url, updated_at = datetime('now');
		`, provider, svc.UploadURL)
		if err != nil {
			logger.Errorf("[Persistence] saveHostConfigDB: tx.Exec failed: %v", err)
			return err
		}

		var hostID int64
		err = tx.QueryRow(`SELECT id FROM upload_hosts WHERE provider = ?`, provider).Scan(&hostID)
		if err != nil {
			logger.Errorf("[Persistence] saveHostConfigDB error: %v", err)
			return err
		}

		if _, err := tx.Exec(`DELETE FROM upload_accounts WHERE host_id = ?`, hostID); err != nil {
			logger.Errorf("[Persistence] saveHostConfigDB: tx.Exec failed: %v", err)
			return err
		}

		for _, acc := range svc.Upload {
			settings := hostAccountSettings{
				Email:        acc.Email,
				RootFolderID: acc.RootFolderID,
				ShareID:      acc.ShareID,
				DeviceID:     acc.DeviceID,
				TwoFA:        acc.TwoFA,
				Host:         acc.Host,
				Port:         acc.Port,
				Secure:       acc.Secure,
			}
			settingsBytes, _ := json.Marshal(settings)

			secrets := hostAccountSecrets{
				APIKey:       acc.APIKey,
				Username:     acc.Username,
				Pass:         acc.Pass,
				RefreshToken: acc.RefreshToken,
				ClientID:     acc.ClientID,
				ClientSecret: acc.ClientSecret,
				Cookie:       acc.Cookie,
				SharePwd:     acc.SharePwd,
			}
			secretsBytes, _ := json.Marshal(secrets)
			encryptedSecrets, err := encryptSecretsBlob(secretsBytes)
			if err != nil {
				logger.Errorf("[Persistence] saveHostConfigDB: encryptSecretsBlob failed: %v", err)
				return fmt.Errorf("failed to encrypt account secrets: %w", err)
			}

			_, err = tx.Exec(`
				INSERT INTO upload_accounts (host_id, title, enabled, settings_json, secrets, created_at, updated_at)
				VALUES (?, ?, 1, ?, ?, datetime('now'), datetime('now'))
			`, hostID, acc.Title, string(settingsBytes), encryptedSecrets)
			if err != nil {
				logger.Errorf("[Persistence] saveHostConfigDB: tx.Exec failed: %v", err)
				return err
			}
		}
	}

	// Remove providers that are no longer present in services so deleted providers/credentials don't linger
	existingRows, err := tx.Query(`SELECT id, provider FROM upload_hosts`)
	if err != nil {
		logger.Errorf("[Persistence] saveHostConfigDB: query existing hosts failed: %v", err)
		return err
	}
	var staleHostIDs []int64
	for existingRows.Next() {
		var hid int64
		var prov string
		if sErr := existingRows.Scan(&hid, &prov); sErr != nil {
			existingRows.Close()
			return sErr
		}
		if _, keep := services[prov]; !keep {
			staleHostIDs = append(staleHostIDs, hid)
		}
	}
	existingRows.Close()
	for _, hid := range staleHostIDs {
		if _, err := tx.Exec(`DELETE FROM upload_accounts WHERE host_id = ?`, hid); err != nil {
			return err
		}
		if _, err := tx.Exec(`DELETE FROM upload_hosts WHERE id = ?`, hid); err != nil {
			return err
		}
	}

	return tx.Commit()
}

func getHostConfigDB(db *sql.DB) (string, error) {
	tx, err := db.Begin()
	if err != nil {
		logger.Errorf("[Persistence] getHostConfigDB: db.Begin failed: %v", err)
		return "", err
	}
	defer tx.Rollback()

	rows, err := tx.Query(`SELECT id, provider, upload_url FROM upload_hosts ORDER BY id ASC`)
	if err != nil {
		logger.Errorf("[Persistence] getHostConfigDB: tx.Query failed: %v", err)
		return "", err
	}
	defer rows.Close()

	type hostEntry struct {
		id        int64
		provider  string
		uploadURL string
	}
	var hosts []hostEntry
	for rows.Next() {
		var h hostEntry
		if err := rows.Scan(&h.id, &h.provider, &h.uploadURL); err != nil {
			logger.Errorf("[Persistence] getHostConfigDB: rows.Scan failed: %v", err)
			return "", err
		}
		hosts = append(hosts, h)
	}
	if err := rows.Err(); err != nil {
		return "", err
	}
	rows.Close()

	if len(hosts) == 0 {
		return "", sql.ErrNoRows
	}

	services := make(map[string]rawHostService)
	for _, h := range hosts {
		svc := rawHostService{
			UploadURL: h.uploadURL,
			Upload:    []rawUploadAccount{},
		}

		accRows, err := tx.Query(`SELECT title, settings_json, secrets FROM upload_accounts WHERE host_id = ? ORDER BY id ASC`, h.id)
		if err != nil {
			logger.Errorf("[Persistence] getHostConfigDB: db.Query failed: %v", err)
			return "", err
		}

		for accRows.Next() {
			var title, settingsJSON string
			var secretsBlob []byte
			if err := accRows.Scan(&title, &settingsJSON, &secretsBlob); err != nil {
				logger.Errorf("[Persistence] getHostConfigDB: accRows.Scan failed: %v", err)
				accRows.Close()
				return "", err
			}

			var settings hostAccountSettings
			if settingsJSON != "" {
				_ = json.Unmarshal([]byte(settingsJSON), &settings)
			}

			var secrets hostAccountSecrets
			if len(secretsBlob) > 0 {
				decrypted, err := decryptSecretsBlob(secretsBlob)
				if err == nil {
					_ = json.Unmarshal(decrypted, &secrets)
				}
			}

			svc.Upload = append(svc.Upload, rawUploadAccount{
				Title:        title,
				APIKey:       secrets.APIKey,
				Username:     secrets.Username,
				Pass:         secrets.Pass,
				Email:        settings.Email,
				RefreshToken: secrets.RefreshToken,
				ClientID:     secrets.ClientID,
				ClientSecret: secrets.ClientSecret,
				RootFolderID: settings.RootFolderID,
				Cookie:       secrets.Cookie,
				ShareID:      settings.ShareID,
				SharePwd:     secrets.SharePwd,
				DeviceID:     settings.DeviceID,
				TwoFA:        settings.TwoFA,
				Host:         settings.Host,
				Port:         settings.Port,
				Secure:       settings.Secure,
			})
		}
		accRows.Close()

		services[h.provider] = svc
	}

	out, err := json.Marshal(services)
	if err != nil {
		logger.Errorf("[Persistence] getHostConfigDB: json.Marshal failed: %v", err)
		return "", err
	}
	return string(out), nil
}

// GetHostConfig retrieves the host configuration JSON by querying upload_hosts and upload_accounts.
func GetHostConfig() (string, error) {
	db := GetSharedDB()
	if db == nil {
		return "", fmt.Errorf("shared database not initialized")
	}
	return getHostConfigDB(db)
}

// SaveHostConfig stores the host configuration JSON normalized into upload_hosts and upload_accounts tables.
func SaveHostConfig(data string) error {
	db := GetSharedDB()
	if db == nil {
		return fmt.Errorf("shared database not initialized")
	}
	return saveHostConfigDB(db, data)
}
