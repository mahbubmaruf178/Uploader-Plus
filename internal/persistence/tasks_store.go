package persistence

import (
	"database/sql"
	"encoding/json"
	"time"

	"uploaderplus/internal/events"
	"uploaderplus/pkg/logger"
)

// SaveTask inserts or updates a Task record.
func (r *Repository) SaveTask(task *events.Task) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	query := `
	INSERT INTO downloads (
		id, name, url, destination, engine, size, downloaded, uploaded,
		status, progress, speed_dl, speed_ul, eta, error, category,
		info_hash, magnet, peers_connected, peers_total, seeders, connections, accept_range, delete_after_upload, skip_auto_upload,
		headers, created_at, updated_at
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	ON CONFLICT(id) DO UPDATE SET
		name = excluded.name,
		url = excluded.url,
		destination = excluded.destination,
		engine = excluded.engine,
		size = excluded.size,
		downloaded = excluded.downloaded,
		uploaded = excluded.uploaded,
		status = excluded.status,
		progress = excluded.progress,
		speed_dl = excluded.speed_dl,
		speed_ul = excluded.speed_ul,
		eta = excluded.eta,
		error = excluded.error,
		category = excluded.category,
		info_hash = excluded.info_hash,
		magnet = excluded.magnet,
		peers_connected = excluded.peers_connected,
		peers_total = excluded.peers_total,
		seeders = excluded.seeders,
		connections = excluded.connections,
		accept_range = excluded.accept_range,
		delete_after_upload = excluded.delete_after_upload,
		skip_auto_upload = excluded.skip_auto_upload,
		headers = excluded.headers,
		updated_at = excluded.updated_at;
	`
	now := time.Now()
	if task.CreatedAt.IsZero() {
		task.CreatedAt = now
	}
	task.UpdatedAt = now

	acceptRangeInt := 0
	if task.AcceptRange {
		acceptRangeInt = 1
	}

	deleteAfterUploadInt := 0
	if task.DeleteAfterUpload {
		deleteAfterUploadInt = 1
	}

	skipAutoUploadInt := 0
	if task.SkipAutoUpload {
		skipAutoUploadInt = 1
	}

	var headersJSON string
	if len(task.Headers) > 0 {
		if b, err := json.Marshal(task.Headers); err == nil {
			headersJSON = string(b)
		}
	}

	_, err := r.db.Exec(query,
		task.ID, task.Name, task.URL, task.Destination, string(task.Engine),
		task.Size, task.Downloaded, task.Uploaded, string(task.Status),
		task.Progress, task.SpeedDL, task.SpeedUL, task.ETA, task.Error,
		task.Category, task.InfoHash, task.Magnet,
		task.PeersConnected, task.PeersTotal, task.Seeders, task.Connections, acceptRangeInt, deleteAfterUploadInt, skipAutoUploadInt,
		headersJSON, task.CreatedAt, task.UpdatedAt,
	)
	return err
}

// UpdateTask updates an existing Task record without re-inserting if it was deleted.
func (r *Repository) UpdateTask(task *events.Task) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	query := `
	UPDATE downloads SET
		name = ?, url = ?, destination = ?, engine = ?, size = ?, downloaded = ?, uploaded = ?,
		status = ?, progress = ?, speed_dl = ?, speed_ul = ?, eta = ?, error = ?, category = ?,
		info_hash = ?, magnet = ?, peers_connected = ?, peers_total = ?, seeders = ?, connections = ?,
		accept_range = ?, delete_after_upload = ?, skip_auto_upload = ?, headers = ?, updated_at = ?
	WHERE id = ?;
	`
	task.UpdatedAt = time.Now()

	acceptRangeInt := 0
	if task.AcceptRange {
		acceptRangeInt = 1
	}

	deleteAfterUploadInt := 0
	if task.DeleteAfterUpload {
		deleteAfterUploadInt = 1
	}

	skipAutoUploadInt := 0
	if task.SkipAutoUpload {
		skipAutoUploadInt = 1
	}

	var headersJSON string
	if len(task.Headers) > 0 {
		if b, err := json.Marshal(task.Headers); err == nil {
			headersJSON = string(b)
		}
	}

	_, err := r.db.Exec(query,
		task.Name, task.URL, task.Destination, string(task.Engine),
		task.Size, task.Downloaded, task.Uploaded, string(task.Status),
		task.Progress, task.SpeedDL, task.SpeedUL, task.ETA, task.Error,
		task.Category, task.InfoHash, task.Magnet,
		task.PeersConnected, task.PeersTotal, task.Seeders, task.Connections, acceptRangeInt, deleteAfterUploadInt, skipAutoUploadInt,
		headersJSON, task.UpdatedAt, task.ID,
	)
	return err
}

// DeleteSegments removes persisted HTTP segments for a task (e.g. on completion or fresh restart).
func (r *Repository) DeleteSegments(taskID string) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	_, err := r.db.Exec(`DELETE FROM download_segments WHERE task_id = ?`, taskID)
	return err
}

// GetTask retrieves a single Task by ID.
func (r *Repository) GetTask(id string) (*events.Task, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	query := `SELECT id, name, url, destination, engine, size, downloaded, uploaded,
		status, progress, speed_dl, speed_ul, eta, error, category, info_hash, magnet,
		peers_connected, peers_total, seeders, connections, accept_range, delete_after_upload, COALESCE(skip_auto_upload, 0),
		headers, created_at, updated_at
		FROM downloads WHERE id = ?`

	row := r.db.QueryRow(query, id)
	return r.scanTask(row)
}

// GetAllTasks retrieves all tasks from the database.
func (r *Repository) GetAllTasks() ([]*events.Task, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	query := `SELECT id, name, url, destination, engine, size, downloaded, uploaded,
		status, progress, speed_dl, speed_ul, eta, error, category, info_hash, magnet,
		peers_connected, peers_total, seeders, connections, accept_range, delete_after_upload, COALESCE(skip_auto_upload, 0),
		headers, created_at, updated_at
		FROM downloads ORDER BY rowid DESC, created_at DESC`

	rows, err := r.db.Query(query)
	if err != nil {
		logger.Errorf("[Persistence] Repository.GetAllTasks: r.db.Query failed: %v", err)
		return nil, err
	}
	defer rows.Close()

	var tasks []*events.Task
	for rows.Next() {
		task, err := r.scanTaskRow(rows)
		if err != nil {
			logger.Errorf("[Persistence] Repository.GetAllTasks: r.scanTaskRow failed: %v", err)
			return nil, err
		}
		tasks = append(tasks, task)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return tasks, nil
}

// DeleteTask removes a task and its associated segments/pieces from the database inside a transaction.
func (r *Repository) DeleteTask(id string) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	tx, err := r.db.Begin()
	if err != nil {
		logger.Errorf("[Persistence] Repository.DeleteTask: r.db.Begin failed: %v", err)
		return err
	}
	defer tx.Rollback()

	_, _ = tx.Exec(`DELETE FROM download_segments WHERE task_id = ?`, id)
	_, _ = tx.Exec(`DELETE FROM torrent_pieces WHERE task_id = ?`, id)
	if _, err := tx.Exec(`DELETE FROM downloads WHERE id = ?`, id); err != nil {
		logger.Errorf("[Persistence] Repository.DeleteTask: tx.Exec failed: %v", err)
		return err
	}
	return tx.Commit()
}

// SaveSegments batch inserts or updates HTTP segments for a task.
func (r *Repository) SaveSegments(segments []events.HTTPSegment) error {
	if len(segments) == 0 {
		return nil
	}

	r.mu.Lock()
	defer r.mu.Unlock()

	tx, err := r.db.Begin()
	if err != nil {
		logger.Errorf("[Persistence] Repository.SaveSegments: r.db.Begin failed: %v", err)
		return err
	}
	defer tx.Rollback()

	stmt, err := tx.Prepare(`
		INSERT INTO download_segments (
			id, task_id, idx, start_offset, end_offset, current_offset, completed, retry_count
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET
			end_offset = excluded.end_offset,
			current_offset = excluded.current_offset,
			completed = excluded.completed,
			retry_count = excluded.retry_count;
	`)
	if err != nil {
		logger.Errorf("[Persistence] Repository.SaveSegments: tx.Prepare failed: %v", err)
		return err
	}
	defer stmt.Close()

	for _, s := range segments {
		completedInt := 0
		if s.Completed {
			completedInt = 1
		}
		if _, err := stmt.Exec(s.ID, s.TaskID, s.Index, s.StartOffset, s.EndOffset, s.CurrentOffset, completedInt, s.RetryCount); err != nil {
			logger.Errorf("[Persistence] Repository.SaveSegments: stmt.Exec failed: %v", err)
			return err
		}
	}

	return tx.Commit()
}

// GetSegments retrieves all HTTP segments for a given task ID.
func (r *Repository) GetSegments(taskID string) ([]events.HTTPSegment, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	rows, err := r.db.Query(`
		SELECT id, task_id, idx, start_offset, end_offset, current_offset, completed, retry_count
		FROM download_segments WHERE task_id = ? ORDER BY idx ASC
	`, taskID)
	if err != nil {
		logger.Errorf("[Persistence] Repository.GetSegments: r.db.Query failed: %v", err)
		return nil, err
	}
	defer rows.Close()

	var segments []events.HTTPSegment
	for rows.Next() {
		var s events.HTTPSegment
		var completedInt int
		if err := rows.Scan(&s.ID, &s.TaskID, &s.Index, &s.StartOffset, &s.EndOffset, &s.CurrentOffset, &completedInt, &s.RetryCount); err != nil {
			logger.Errorf("[Persistence] Repository.GetSegments: rows.Scan failed: %v", err)
			return nil, err
		}
		s.Completed = (completedInt == 1)
		segments = append(segments, s)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return segments, nil
}

// SaveTorrentPieces batch records completed/verified piece states for a torrent.
func (r *Repository) SaveTorrentPieces(pieces []events.TorrentPiece) error {
	if len(pieces) == 0 {
		return nil
	}

	r.mu.Lock()
	defer r.mu.Unlock()

	tx, err := r.db.Begin()
	if err != nil {
		logger.Errorf("[Persistence] Repository.SaveTorrentPieces: r.db.Begin failed: %v", err)
		return err
	}
	defer tx.Rollback()

	stmt, err := tx.Prepare(`
		INSERT INTO torrent_pieces (task_id, piece_index, completed, verified)
		VALUES (?, ?, ?, ?)
		ON CONFLICT(task_id, piece_index) DO UPDATE SET
			completed = excluded.completed,
			verified = excluded.verified;
	`)
	if err != nil {
		logger.Errorf("[Persistence] Repository.SaveTorrentPieces: tx.Prepare failed: %v", err)
		return err
	}
	defer stmt.Close()

	for _, p := range pieces {
		compInt, verInt := 0, 0
		if p.Completed {
			compInt = 1
		}
		if p.Verified {
			verInt = 1
		}
		if _, err := stmt.Exec(p.TaskID, p.PieceIndex, compInt, verInt); err != nil {
			logger.Errorf("[Persistence] Repository.SaveTorrentPieces: stmt.Exec failed: %v", err)
			return err
		}
	}

	return tx.Commit()
}

// GetTorrentPieces retrieves recorded piece states for a torrent task ID.
func (r *Repository) GetTorrentPieces(taskID string) ([]events.TorrentPiece, error) {
	r.mu.Lock()
	defer r.mu.Unlock()

	rows, err := r.db.Query(`
		SELECT task_id, piece_index, completed, verified
		FROM torrent_pieces WHERE task_id = ? ORDER BY piece_index ASC
	`, taskID)
	if err != nil {
		logger.Errorf("[Persistence] Repository.GetTorrentPieces: r.db.Query failed: %v", err)
		return nil, err
	}
	defer rows.Close()

	var pieces []events.TorrentPiece
	for rows.Next() {
		var p events.TorrentPiece
		var compInt, verInt int
		if err := rows.Scan(&p.TaskID, &p.PieceIndex, &compInt, &verInt); err != nil {
			logger.Errorf("[Persistence] Repository.GetTorrentPieces: rows.Scan failed: %v", err)
			return nil, err
		}
		p.Completed = (compInt == 1)
		p.Verified = (verInt == 1)
		pieces = append(pieces, p)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return pieces, nil
}

func (r *Repository) scanTask(row *sql.Row) (*events.Task, error) {
	var task events.Task
	var engineStr, statusStr string
	var acceptRangeInt, deleteAfterUploadInt, skipAutoUploadInt int
	var headersStr sql.NullString

	err := row.Scan(
		&task.ID, &task.Name, &task.URL, &task.Destination, &engineStr,
		&task.Size, &task.Downloaded, &task.Uploaded, &statusStr,
		&task.Progress, &task.SpeedDL, &task.SpeedUL, &task.ETA, &task.Error,
		&task.Category, &task.InfoHash, &task.Magnet,
		&task.PeersConnected, &task.PeersTotal, &task.Seeders, &task.Connections, &acceptRangeInt, &deleteAfterUploadInt, &skipAutoUploadInt,
		&headersStr, &task.CreatedAt, &task.UpdatedAt,
	)
	if err != nil {
		logger.Errorf("[Persistence] Repository.scanTask: row.Scan failed: %v", err)
		return nil, err
	}
	task.Engine = events.EngineType(engineStr)
	task.Status = events.TaskStatus(statusStr)
	task.AcceptRange = acceptRangeInt == 1
	task.DeleteAfterUpload = deleteAfterUploadInt == 1
	task.SkipAutoUpload = skipAutoUploadInt == 1
	if headersStr.Valid && headersStr.String != "" {
		var h map[string]string
		if err := json.Unmarshal([]byte(headersStr.String), &h); err == nil {
			task.Headers = h
		}
	}
	return &task, nil
}

func (r *Repository) scanTaskRow(rows *sql.Rows) (*events.Task, error) {
	var task events.Task
	var engineStr, statusStr string
	var acceptRangeInt, deleteAfterUploadInt, skipAutoUploadInt int
	var headersStr sql.NullString

	err := rows.Scan(
		&task.ID, &task.Name, &task.URL, &task.Destination, &engineStr,
		&task.Size, &task.Downloaded, &task.Uploaded, &statusStr,
		&task.Progress, &task.SpeedDL, &task.SpeedUL, &task.ETA, &task.Error,
		&task.Category, &task.InfoHash, &task.Magnet,
		&task.PeersConnected, &task.PeersTotal, &task.Seeders, &task.Connections, &acceptRangeInt, &deleteAfterUploadInt, &skipAutoUploadInt,
		&headersStr, &task.CreatedAt, &task.UpdatedAt,
	)
	if err != nil {
		logger.Errorf("[Persistence] Repository.scanTaskRow: rows.Scan failed: %v", err)
		return nil, err
	}
	task.Engine = events.EngineType(engineStr)
	task.Status = events.TaskStatus(statusStr)
	task.AcceptRange = acceptRangeInt == 1
	task.DeleteAfterUpload = deleteAfterUploadInt == 1
	task.SkipAutoUpload = skipAutoUploadInt == 1
	if headersStr.Valid && headersStr.String != "" {
		var h map[string]string
		if err := json.Unmarshal([]byte(headersStr.String), &h); err == nil {
			task.Headers = h
		}
	}
	return &task, nil
}
