package automotion

import (
	"context"
	"sync"
	"time"

	"uploaderplus/internal/host_regiester"
)

// BroadcasterFunc sends real-time updates to connected WebSocket clients.
type BroadcasterFunc func(event string, payload any)

// AutoUploadTask represents an automated upload job.
type AutoUploadTask struct {
	mu                sync.RWMutex
	ID                string     `json:"id"`
	FileName          string     `json:"file_name"`
	FilePath          string     `json:"file_path"`
	FileSize          int64      `json:"file_size"`
	Host              string     `json:"host"`          // e.g. "doodstream", "streamtape", etc.
	AccountTitle      string     `json:"account_title"` // matching account title in host.json
	FolderID             string     `json:"folder_id,omitempty"`
	FolderName           string     `json:"folder_name,omitempty"`
	RotateAccounts       bool       `json:"rotate_accounts,omitempty"`
	FallbackHost         string     `json:"fallback_host,omitempty"`
	FallbackAccountTitle string     `json:"fallback_account_title,omitempty"`
	FallbackFolderID     string     `json:"fallback_folder_id,omitempty"`
	DeleteAfterUpload    bool       `json:"delete_after_upload,omitempty"`
	Status            string     `json:"status"` // StatusQueued, StatusUploading, StatusPaused, StatusCompleted, StatusFailed
	Uploaded          int64      `json:"uploaded"`
	Total             int64      `json:"total"`
	Speed             float64    `json:"speed"`
	Percent           float64    `json:"percent"`
	VideoURL          string     `json:"video_url,omitempty"`
	FileCode          string     `json:"file_code,omitempty"`
	Error             string     `json:"error,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
	CompletedAt       *time.Time `json:"completed_at,omitempty"`

	ctx     context.Context    `json:"-"`
	cancel  context.CancelFunc `json:"-"`
	runGen  uint64             `json:"-"`
	deleted bool               `json:"-"`
}

func (t *AutoUploadTask) UpdateProgress(uploaded, total int64, speed, percent float64) {
	t.mu.Lock()
	t.Uploaded = uploaded
	t.Total = total
	t.Speed = speed
	t.Percent = percent
	t.mu.Unlock()
}

func (t *AutoUploadTask) ProgressSnapshot() (status string, uploaded, total int64, speed, percent float64) {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return t.Status, t.Uploaded, t.Total, t.Speed, t.Percent
}

func (t *AutoUploadTask) SnapshotPtr() *AutoUploadTask {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return &AutoUploadTask{
		ID:                t.ID,
		FileName:          t.FileName,
		FilePath:          t.FilePath,
		FileSize:          t.FileSize,
		Host:              t.Host,
		AccountTitle:      t.AccountTitle,
		FolderID:             t.FolderID,
		FolderName:           t.FolderName,
		RotateAccounts:       t.RotateAccounts,
		FallbackHost:         t.FallbackHost,
		FallbackAccountTitle: t.FallbackAccountTitle,
		FallbackFolderID:     t.FallbackFolderID,
		DeleteAfterUpload:    t.DeleteAfterUpload,
		Status:            t.Status,
		Uploaded:          t.Uploaded,
		Total:             t.Total,
		Speed:             t.Speed,
		Percent:           t.Percent,
		VideoURL:          t.VideoURL,
		FileCode:          t.FileCode,
		Error:             t.Error,
		CreatedAt:         t.CreatedAt,
		CompletedAt:       t.CompletedAt,
	}
}

// HostTarget represents a single upload destination rule with its own enabled state,
// host, account title, folder ID, and matching file extensions.
type HostTarget struct {
	Enabled              bool     `json:"enabled"`
	Host                 string   `json:"host"`          // e.g. "doodstream", "streamtape"
	AccountTitle         string   `json:"account_title"` // matching title in host.json
	FolderID             string   `json:"folder_id"`     // optional folder ID on target host
	Extensions           []string `json:"extensions"`    // e.g. ["mp4", "mp5", "mkv", "mp3"]
	RotateAccounts       bool     `json:"rotate_accounts,omitempty"`
	FallbackHost         string   `json:"fallback_host,omitempty"`
	FallbackAccountTitle string   `json:"fallback_account_title,omitempty"`
	FallbackFolderID     string   `json:"fallback_folder_id,omitempty"`
}

// toAutoUploadRecord converts an AutoUploadTask into a persistence record.
func toAutoUploadRecord(t *AutoUploadTask) *host_regiester.AutoUploadRecord {
	if t == nil {
		return nil
	}
	t.mu.RLock()
	defer t.mu.RUnlock()
	return &host_regiester.AutoUploadRecord{
		ID:                t.ID,
		FileName:          t.FileName,
		FilePath:          t.FilePath,
		FileSize:          t.FileSize,
		Host:              t.Host,
		AccountTitle:      t.AccountTitle,
		FolderID:          t.FolderID,
		FolderName:        t.FolderName,
		DeleteAfterUpload: t.DeleteAfterUpload,
		Status:            t.Status,
		Uploaded:          t.Uploaded,
		Total:             t.Total,
		Speed:             t.Speed,
		Percent:           t.Percent,
		VideoURL:          t.VideoURL,
		FileCode:          t.FileCode,
		Error:             t.Error,
		CreatedAt:         t.CreatedAt,
		CompletedAt:       t.CompletedAt,
	}
}
