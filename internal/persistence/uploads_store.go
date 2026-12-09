package persistence

import (
	"database/sql"
	"time"

	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/logger"
)

// SaveAutoUpload inserts or updates an AutoUploadRecord in the auto_uploads table.
func (r *Repository) SaveAutoUpload(rec *host_regiester.AutoUploadRecord) error {
	if rec == nil {
		return nil
	}
	r.mu.Lock()
	defer r.mu.Unlock()

	if rec.CreatedAt.IsZero() {
		rec.CreatedAt = time.Now()
	}

	var completedAt any = nil
	if rec.CompletedAt != nil && !rec.CompletedAt.IsZero() {
		completedAt = *rec.CompletedAt
	}

	deleteAfterUploadInt := 0
	if rec.DeleteAfterUpload {
		deleteAfterUploadInt = 1
	}

	query := `
	INSERT INTO auto_uploads (
		id, file_name, file_path, file_size, host, account_title, folder_id, folder_name, delete_after_upload,
		status, uploaded, total, speed, percent, video_url, file_code, error,
		created_at, completed_at
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	ON CONFLICT(id) DO UPDATE SET
		file_name = excluded.file_name,
		file_path = excluded.file_path,
		file_size = excluded.file_size,
		host = excluded.host,
		account_title = excluded.account_title,
		folder_id = excluded.folder_id,
		folder_name = excluded.folder_name,
		delete_after_upload = excluded.delete_after_upload,
		status = excluded.status,
		uploaded = excluded.uploaded,
		total = excluded.total,
		speed = excluded.speed,
		percent = excluded.percent,
		video_url = excluded.video_url,
		file_code = excluded.file_code,
		error = excluded.error,
		completed_at = excluded.completed_at;
	`
	_, err := r.db.Exec(query,
		rec.ID, rec.FileName, rec.FilePath, rec.FileSize, rec.Host, rec.AccountTitle, rec.FolderID, rec.FolderName, deleteAfterUploadInt,
		rec.Status, rec.Uploaded, rec.Total, rec.Speed, rec.Percent, rec.VideoURL, rec.FileCode, rec.Error,
		rec.CreatedAt, completedAt,
	)
	return err
}

// GetAllAutoUploads retrieves all AutoMotion upload records ordered by created_at DESC.
func (r *Repository) GetAllAutoUploads() ([]*host_regiester.AutoUploadRecord, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	rows, err := r.db.Query(`
		SELECT id, file_name, file_path, file_size, host, account_title, folder_id,
			COALESCE(folder_name, ''), COALESCE(delete_after_upload, 0),
			status, uploaded, total, speed, percent, video_url, file_code, error,
			created_at, completed_at
		FROM auto_uploads ORDER BY rowid DESC, created_at DESC
	`)
	if err != nil {
		logger.Errorf("[Persistence] Repository.GetAllAutoUploads: r.db.Query failed: %v", err)
		return nil, err
	}
	defer rows.Close()

	var list []*host_regiester.AutoUploadRecord
	for rows.Next() {
		var rec host_regiester.AutoUploadRecord
		var compAt sql.NullTime
		var deleteAfterInt int
		if err := rows.Scan(
			&rec.ID, &rec.FileName, &rec.FilePath, &rec.FileSize, &rec.Host, &rec.AccountTitle, &rec.FolderID,
			&rec.FolderName, &deleteAfterInt,
			&rec.Status, &rec.Uploaded, &rec.Total, &rec.Speed, &rec.Percent, &rec.VideoURL, &rec.FileCode, &rec.Error,
			&rec.CreatedAt, &compAt,
		); err != nil {
			logger.Errorf("[Persistence] Repository.GetAllAutoUploads: rows.Scan failed: %v", err)
			return nil, err
		}
		rec.DeleteAfterUpload = deleteAfterInt == 1
		if compAt.Valid {
			t := compAt.Time
			rec.CompletedAt = &t
		}
		list = append(list, &rec)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return list, nil
}

// DeleteAutoUpload deletes an AutoMotion upload record by ID.
func (r *Repository) DeleteAutoUpload(id string) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	_, err := r.db.Exec(`DELETE FROM auto_uploads WHERE id = ?`, id)
	return err
}

// ClearFinishedAutoUploads deletes completed, failed, or cancelled AutoMotion upload records.
func (r *Repository) ClearFinishedAutoUploads() error {
	r.mu.Lock()
	defer r.mu.Unlock()

	_, err := r.db.Exec(`DELETE FROM auto_uploads WHERE status NOT IN ('UPLOADING', 'QUEUED', 'PAUSED')`)
	return err
}

// SaveHostUpload inserts or updates a manual HostUploadRecord in the host_uploads table.
func (r *Repository) SaveHostUpload(rec *host_regiester.HostUploadRecord) error {
	if rec == nil {
		return nil
	}
	r.mu.Lock()
	defer r.mu.Unlock()

	now := time.Now()
	if rec.CreatedAt.IsZero() {
		rec.CreatedAt = now
	}
	rec.UpdatedAt = now

	query := `
	INSERT INTO host_uploads (
		id, hostname, account_title, name, file_path, folder_id,
		status, uploaded, total, speed, percent, result_json, error,
		created_at, updated_at
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	ON CONFLICT(id) DO UPDATE SET
		hostname = excluded.hostname,
		account_title = excluded.account_title,
		name = excluded.name,
		file_path = excluded.file_path,
		folder_id = excluded.folder_id,
		status = excluded.status,
		uploaded = excluded.uploaded,
		total = excluded.total,
		speed = excluded.speed,
		percent = excluded.percent,
		result_json = excluded.result_json,
		error = excluded.error,
		updated_at = excluded.updated_at;
	`
	_, err := r.db.Exec(query,
		rec.ID, rec.Hostname, rec.AccountTitle, rec.Name, rec.FilePath, rec.FolderID,
		rec.Status, rec.Uploaded, rec.Total, rec.Speed, rec.Percent, rec.ResultJSON, rec.Error,
		rec.CreatedAt, rec.UpdatedAt,
	)
	return err
}

// GetAllHostUploads retrieves all manual host upload records ordered by created_at DESC.
func (r *Repository) GetAllHostUploads() ([]*host_regiester.HostUploadRecord, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	rows, err := r.db.Query(`
		SELECT id, hostname, account_title, name, file_path, folder_id,
			status, uploaded, total, speed, percent, result_json, error,
			created_at, updated_at
		FROM host_uploads ORDER BY rowid DESC, created_at DESC
	`)
	if err != nil {
		logger.Errorf("[Persistence] Repository.GetAllHostUploads: r.db.Query failed: %v", err)
		return nil, err
	}
	defer rows.Close()

	var list []*host_regiester.HostUploadRecord
	for rows.Next() {
		var rec host_regiester.HostUploadRecord
		if err := rows.Scan(
			&rec.ID, &rec.Hostname, &rec.AccountTitle, &rec.Name, &rec.FilePath, &rec.FolderID,
			&rec.Status, &rec.Uploaded, &rec.Total, &rec.Speed, &rec.Percent, &rec.ResultJSON, &rec.Error,
			&rec.CreatedAt, &rec.UpdatedAt,
		); err != nil {
			logger.Errorf("[Persistence] Repository.GetAllHostUploads: rows.Scan failed: %v", err)
			return nil, err
		}
		list = append(list, &rec)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return list, nil
}

// DeleteHostUpload deletes a manual host upload record by ID.
func (r *Repository) DeleteHostUpload(id string) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	_, err := r.db.Exec(`DELETE FROM host_uploads WHERE id = ?`, id)
	return err
}

// ClearFinishedHostUploads removes completed, failed, or cancelled manual host upload records.
func (r *Repository) ClearFinishedHostUploads() error {
	r.mu.Lock()
	defer r.mu.Unlock()

	_, err := r.db.Exec(`DELETE FROM host_uploads WHERE status NOT IN ('UPLOADING', 'QUEUED', 'PAUSED')`)
	return err
}
