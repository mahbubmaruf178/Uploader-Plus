package automotion

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/uploadqueue"
	"uploaderplus/pkg/logger"
)

// Manager coordinates automated post-download uploads.
type Manager struct {
	tasks           []*AutoUploadTask
	tasksMu         sync.RWMutex
	broadcaster     BroadcasterFunc
	bcastMu         sync.RWMutex
	repo            *persistence.Repository
	recentDownloads map[string]time.Time
	recentMu        sync.Mutex
}

var (
	Instance = NewManager()
)

// NewManager creates a new Automotion manager instance.
func NewManager() *Manager {
	return &Manager{
		tasks:           make([]*AutoUploadTask, 0),
		recentDownloads: make(map[string]time.Time),
	}
}

// SetMaxActiveUploads configures the maximum concurrent uploads limit across the system.
func (m *Manager) SetMaxActiveUploads(limit int) {
	uploadqueue.Global.SetLimit(limit)
}

// GetMaxActiveUploads returns the maximum concurrent uploads limit.
func (m *Manager) GetMaxActiveUploads() int {
	return uploadqueue.Global.Limit()
}

// SetRepository attaches a SQLite repository and loads persisted AutoMotion tasks.
func (m *Manager) SetRepository(repo *persistence.Repository) {
	m.tasksMu.Lock()
	m.repo = repo
	m.tasksMu.Unlock()

	if repo == nil {
		return
	}

	records, err := repo.GetAllAutoUploads()
	if err != nil {
		logger.Warnf("[AutoMotion] Failed to load persisted auto_uploads from SQLite: %v", err)
		return
	}

	var loaded []*AutoUploadTask
	var pendingToStart []*AutoUploadTask

	for _, rec := range records {
		t := &AutoUploadTask{
			ID:                rec.ID,
			FileName:          rec.FileName,
			FilePath:          rec.FilePath,
			FileSize:          rec.FileSize,
			Host:              rec.Host,
			AccountTitle:      rec.AccountTitle,
			FolderID:          rec.FolderID,
			FolderName:        rec.FolderName,
			DeleteAfterUpload: rec.DeleteAfterUpload,
			Status:            rec.Status,
			Uploaded:          rec.Uploaded,
			Total:             rec.Total,
			Speed:             0,
			Percent:           rec.Percent,
			VideoURL:          rec.VideoURL,
			FileCode:          rec.FileCode,
			Error:             rec.Error,
			CreatedAt:         rec.CreatedAt,
			CompletedAt:       rec.CompletedAt,
		}

		// Automatically resume tasks that were in-flight (StatusUploading) or pending (StatusQueued)
		if t.Status == StatusUploading || t.Status == StatusQueued {
			resolvedPath, err := resolveFilePath(t.FilePath)
			if err == nil {
				t.FilePath = resolvedPath
				t.Status = StatusQueued
				t.Error = ""
				ctx, cancel := context.WithCancel(context.Background())
				t.ctx = ctx
				t.cancel = cancel
				_ = repo.SaveAutoUpload(toAutoUploadRecord(t))
				pendingToStart = append(pendingToStart, t)
			} else {
				logger.Errorf("[AutoMotion] Manager.SetRepository: resolveFilePath failed: %v", err)
				t.Status = StatusFailed
				t.Error = fmt.Sprintf("Local file not found after restart: %v", err)
				_ = repo.SaveAutoUpload(toAutoUploadRecord(t))
			}
		}

		loaded = append(loaded, t)
	}

	m.tasksMu.Lock()
	m.tasks = loaded
	m.tasksMu.Unlock()

	if len(loaded) > 0 {
		logger.Infof("[AutoMotion] Restored %d upload task(s) from SQLite (%d queued to automatically start)", len(loaded), len(pendingToStart))
	}

	// Automatically launch pending/interrupted upload tasks (concurrency bounded by uploadqueue.Global)
	for _, task := range pendingToStart {
		go m.runUploadTask(task)
	}
}

// SetBroadcaster attaches a WebSocket event broadcast callback.
func (m *Manager) SetBroadcaster(fn BroadcasterFunc) {
	m.bcastMu.Lock()
	defer m.bcastMu.Unlock()
	m.broadcaster = fn
}

func (m *Manager) broadcast(event string, payload any) {
	m.bcastMu.RLock()
	fn := m.broadcaster
	m.bcastMu.RUnlock()

	if fn != nil {
		fn(event, payload)
	}
}

// UploadProgressItem represents a lightweight active upload progress snapshot.
type UploadProgressItem struct {
	ID       string
	Uploaded int64
	Total    int64
	Percent  float64
	Speed    float64
}

// UploadProgressSummary aggregates active upload snapshots and status counts without sorting.
type UploadProgressSummary struct {
	Active    []UploadProgressItem
	Uploading int
	Queued    int
	Completed int
	Failed    int
	Total     int
}

// GetActiveUploadSpeed returns the cumulative speed (bytes/sec) of active AutoMotion uploads
// in O(N) without copying or sorting the task slice.
func (m *Manager) GetActiveUploadSpeed() float64 {
	m.tasksMu.RLock()
	defer m.tasksMu.RUnlock()

	var total float64
	for _, t := range m.tasks {
		if t != nil {
			if status, _, _, speed, _ := t.ProgressSnapshot(); status == StatusUploading {
				total += speed
			}
		}
	}
	return total
}

// GetProgressSummary collects active upload snapshots and status counts without sorting or full slice copies.
func (m *Manager) GetProgressSummary() UploadProgressSummary {
	m.tasksMu.RLock()
	defer m.tasksMu.RUnlock()

	var summary UploadProgressSummary
	summary.Total = len(m.tasks)
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		status, uploaded, total, speed, percent := t.ProgressSnapshot()
		switch status {
		case StatusUploading:
			summary.Uploading++
			summary.Active = append(summary.Active, UploadProgressItem{
				ID:       t.ID,
				Uploaded: uploaded,
				Total:    total,
				Percent:  percent,
				Speed:    speed,
			})
		case StatusQueued:
			summary.Queued++
		case StatusCompleted:
			summary.Completed++
		case StatusFailed:
			summary.Failed++
		}
	}
	return summary
}

// GetTasks returns a snapshot of all automotion upload tasks ordered newest first (LIFO).
func (m *Manager) GetTasks() []*AutoUploadTask {
	m.tasksMu.RLock()
	out := make([]*AutoUploadTask, 0, len(m.tasks))
	for _, t := range m.tasks {
		if t != nil {
			out = append(out, t.SnapshotPtr())
		}
	}
	m.tasksMu.RUnlock()

	sort.SliceStable(out, func(i, j int) bool {
		if !out[i].CreatedAt.Equal(out[j].CreatedAt) {
			return out[i].CreatedAt.After(out[j].CreatedAt)
		}
		return out[i].ID > out[j].ID
	})
	return out
}

// ClearHistory removes completed and failed tasks from history.
// If any cleared task had StatusFailed, disables DeleteAfterUpload on remaining sibling tasks for that file
// so clearing history never causes premature local file deletion.
func (m *Manager) ClearHistory() {
	m.tasksMu.Lock()
	failedFiles := make(map[string]bool)
	var kept []*AutoUploadTask
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		t.mu.RLock()
		st := t.Status
		fp := normalizeComparePath(t.FilePath)
		t.mu.RUnlock()
		if st == StatusUploading || st == StatusQueued || st == StatusPaused {
			kept = append(kept, t)
		} else if st == StatusFailed && fp != "" {
			failedFiles[fp] = true
		}
	}
	if len(failedFiles) > 0 {
		for _, t := range kept {
			t.mu.Lock()
			if failedFiles[normalizeComparePath(t.FilePath)] {
				t.DeleteAfterUpload = false
			}
			t.mu.Unlock()
		}
	}
	m.tasks = kept
	repo := m.repo
	m.tasksMu.Unlock()

	if repo != nil {
		_ = repo.ClearFinishedAutoUploads()
	}
}

// DeleteTask cancels (if running) and removes a specific task by ID.
func (m *Manager) DeleteTask(id string) bool {
	m.tasksMu.Lock()
	repo := m.repo
	found := false
	var cancelFn context.CancelFunc
	for i, t := range m.tasks {
		if t != nil && t.ID == id {
			t.mu.Lock()
			t.deleted = true
			t.runGen++
			cancelFn = t.cancel
			t.mu.Unlock()
			m.tasks = append(m.tasks[:i], m.tasks[i+1:]...)
			found = true
			break
		}
	}
	m.tasksMu.Unlock()

	if cancelFn != nil {
		cancelFn()
	}
	if found && repo != nil {
		_ = repo.DeleteAutoUpload(id)
	}
	return found
}

// PauseTask pauses a running or queued AutoMotion upload task.
func (m *Manager) PauseTask(id string) (*AutoUploadTask, error) {
	m.tasksMu.Lock()
	var target *AutoUploadTask
	for _, t := range m.tasks {
		if t != nil && t.ID == id {
			target = t
			break
		}
	}
	if target == nil {
		m.tasksMu.Unlock()
		return nil, fmt.Errorf("%w: %s", ErrTaskNotFound, id)
	}
	target.mu.Lock()
	if target.Status == StatusCompleted || target.Status == StatusFailed {
		st := target.Status
		target.mu.Unlock()
		m.tasksMu.Unlock()
		return nil, fmt.Errorf("cannot pause upload task %s in status %s", id, st)
	}
	wasPaused := target.Status == StatusPaused
	target.Status = StatusPaused
	target.Speed = 0
	cancelFn := target.cancel
	fileName := target.FileName
	fileSize := target.FileSize
	host := target.Host
	taskID := target.ID
	target.mu.Unlock()
	m.tasksMu.Unlock()

	if cancelFn != nil {
		cancelFn()
	}

	if !wasPaused {
		notifications.PublishAndLog(notifications.Notification{
			Type:        notifications.EventUploadPaused,
			Category:    notifications.CategoryUpload,
			Severity:    notifications.SeverityWarning,
			Title:       fileName,
			Message:     fmt.Sprintf("Upload paused for %s on %s.", fileName, host),
			TaskID:      taskID,
			Host:        host,
			FileName:    fileName,
			FileSize:    fileSize,
			ActionLabel: "Upload Manager",
			ActionHref:  "/uploder",
		})
	}

	m.saveTask(target)
	snap := target.SnapshotPtr()
	m.broadcast(EventTaskProgress, snap)
	return snap, nil
}

// UpdateTask updates a task's editable fields and optionally restarts the upload.
func (m *Manager) UpdateTask(id, filePath, hostName, accountTitle, folderID string, restart bool) (*AutoUploadTask, error) {
	m.tasksMu.Lock()
	var target *AutoUploadTask
	for _, t := range m.tasks {
		if t != nil && t.ID == id {
			target = t
			break
		}
	}
	if target == nil {
		m.tasksMu.Unlock()
		return nil, fmt.Errorf("%w: %s", ErrTaskNotFound, id)
	}

	var prevCancel context.CancelFunc
	target.mu.Lock()
	if strings.TrimSpace(filePath) != "" {
		target.FilePath = strings.TrimSpace(filePath)
		target.FileName = filepath.Base(target.FilePath)
		if stat, err := os.Stat(target.FilePath); err == nil {
			target.FileSize = stat.Size()
		}
	}
	hostChanged := false
	if strings.TrimSpace(hostName) != "" {
		newHost := strings.ToLower(strings.TrimSpace(hostName))
		if newHost != target.Host {
			target.Host = newHost
			hostChanged = true
		}
	}
	if strings.TrimSpace(accountTitle) != "" || hostChanged || target.AccountTitle == "" {
		target.AccountTitle = resolveDefaultAccountTitle(target.Host, accountTitle)
	}
	if strings.TrimSpace(folderID) != "" || hostChanged {
		target.FolderID = strings.TrimSpace(folderID)
	}

	if restart {
		prevCancel = target.cancel
		target.runGen++
		ctx, cancel := context.WithCancel(context.Background())
		target.ctx = ctx
		target.cancel = cancel
		target.Status = StatusQueued
		target.Error = ""
		target.Percent = 0
		target.Uploaded = 0
		target.Speed = 0
		target.CompletedAt = nil
	}
	target.mu.Unlock()
	m.tasksMu.Unlock()

	if prevCancel != nil {
		prevCancel()
	}

	m.saveTask(target)
	snap := target.SnapshotPtr()

	if restart {
		m.broadcast(EventTaskQueued, snap)
		go m.runUploadTask(target)
	} else {
		m.broadcast(EventTaskProgress, snap)
	}
	return snap, nil
}

func resolveFilePath(rawPath string) (string, error) {
	filePath := strings.TrimSpace(rawPath)
	if filePath == "" {
		return "", ErrFilePathRequired
	}
	if _, err := os.Stat(filePath); err == nil {
		return filePath, nil
	}
	alt := filepath.Join(config.GetDownloadDir(), filepath.Base(filePath))
	if _, err := os.Stat(alt); err == nil {
		return alt, nil
	}
	legacyAlt := filepath.Join("./downloads", filepath.Base(filePath))
	if _, err := os.Stat(legacyAlt); err == nil {
		return legacyAlt, nil
	}
	return "", fmt.Errorf("%w: %s", ErrFileNotFound, filePath)
}

// AddTask creates and queues a single upload task for a given file and target host.
func (m *Manager) AddTask(filePath string, target HostTarget) (*AutoUploadTask, error) {
	resolvedPath, err := resolveFilePath(filePath)
	if err != nil {
		logger.Errorf("[AutoMotion] Manager.AddTask: resolveFilePath failed: %v", err)
		return nil, err
	}
	filePath = resolvedPath

	stat, err := os.Stat(filePath)
	if err != nil {
		logger.Errorf("[AutoMotion] Manager.AddTask: os.Stat failed: %v", err)
		return nil, err
	}
	if stat.IsDir() {
		cfg := &Config{
			Enabled:    true,
			Targets:    []HostTarget{target},
			Extensions: []string{"mp4", "mp5", "mkv"},
		}
		if loaded, lErr := LoadConfig(); lErr == nil && len(loaded.Extensions) > 0 {
			cfg.Extensions = loaded.Extensions
		}
		tasks, qErr := m.ScanAndQueue(filePath, cfg)
		if qErr != nil {
			logger.Errorf("[AutoMotion] Manager.AddTask: m.ScanAndQueue failed: %v", qErr)
			return nil, qErr
		}
		if len(tasks) == 0 {
			return nil, fmt.Errorf("%w: %s", ErrNoMatchingFiles, filePath)
		}
		return tasks[0], nil
	}

	h := strings.ToLower(strings.TrimSpace(target.Host))
	if h == "" {
		h = DefaultHost
	}
	acc := resolveDefaultAccountTitle(h, target.AccountTitle)

	ctx, cancel := context.WithCancel(context.Background())
	task := &AutoUploadTask{
		ID:           fmt.Sprintf("auto_%d_0_0_%s_%s", time.Now().UnixNano(), h, filepath.Base(filePath)),
		FileName:     filepath.Base(filePath),
		FilePath:     filePath,
		FileSize:     stat.Size(),
		Host:         h,
		AccountTitle: acc,
		FolderID:     strings.TrimSpace(target.FolderID),
		Status:       StatusQueued,
		CreatedAt:    time.Now(),
		ctx:          ctx,
		cancel:       cancel,
	}

	m.tasksMu.Lock()
	m.tasks = append([]*AutoUploadTask{task}, m.tasks...)
	m.tasksMu.Unlock()

	m.saveTask(task)
	m.broadcast(EventTaskQueued, task)
	go m.runUploadTask(task)
	return task, nil
}
