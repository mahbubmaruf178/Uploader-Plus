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

const maxFinishedTasksInMemory = 500

// Manager coordinates automated post-download uploads.
type Manager struct {
	tasks           []*AutoUploadTask
	tasksMu         sync.RWMutex
	broadcaster     BroadcasterFunc
	bcastMu         sync.RWMutex
	repo            *persistence.Repository
	recentDownloads map[string]time.Time
	recentMu        sync.Mutex

	dispatchMu      sync.Mutex
	dispatchQueue   []*AutoUploadTask
	dispatchNotify  chan struct{}
	dispatchWorkers int
	dispatcherOnce  sync.Once

	pendingDupMu sync.Mutex
	pendingDups  []*DuplicateUploadPrompt
}

var (
	Instance = NewManager()
)

// NewManager creates a new Automotion manager instance.
func NewManager() *Manager {
	return &Manager{
		tasks:           make([]*AutoUploadTask, 0),
		recentDownloads: make(map[string]time.Time),
		dispatchNotify:  make(chan struct{}, 1),
	}
}

func isFinishedTaskStatus(status string) bool {
	return status == StatusCompleted || status == StatusFailed || status == "CANCELLED"
}

// pruneFinishedTasksLocked caps finished tasks in m.tasks to the most recent maxFinishedTasksInMemory
// while preserving all active (QUEUED/UPLOADING/PAUSED) tasks.
// Caller must hold m.tasksMu.Lock().
func (m *Manager) pruneFinishedTasksLocked() {
	type taskEntry struct {
		task      *AutoUploadTask
		finished  bool
		failed    bool
		filePath  string
		sortTime  time.Time
		createdAt time.Time
		id        string
	}

	finishedCount := 0
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		t.mu.RLock()
		st := t.Status
		t.mu.RUnlock()
		if isFinishedTaskStatus(st) {
			finishedCount++
		}
	}
	if finishedCount <= maxFinishedTasksInMemory {
		return
	}

	var active []*AutoUploadTask
	finished := make([]taskEntry, 0, finishedCount)
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		t.mu.RLock()
		st := t.Status
		fp := normalizeComparePath(t.FilePath)
		cre := t.CreatedAt
		sortT := cre
		if t.CompletedAt != nil && !t.CompletedAt.IsZero() {
			sortT = *t.CompletedAt
		}
		id := t.ID
		t.mu.RUnlock()

		if isFinishedTaskStatus(st) {
			finished = append(finished, taskEntry{
				task:      t,
				finished:  true,
				failed:    st == StatusFailed,
				filePath:  fp,
				sortTime:  sortT,
				createdAt: cre,
				id:        id,
			})
		} else {
			active = append(active, t)
		}
	}

	sort.SliceStable(finished, func(i, j int) bool {
		if !finished[i].sortTime.Equal(finished[j].sortTime) {
			return finished[i].sortTime.After(finished[j].sortTime)
		}
		if !finished[i].createdAt.Equal(finished[j].createdAt) {
			return finished[i].createdAt.After(finished[j].createdAt)
		}
		return finished[i].id > finished[j].id
	})

	failedEvictedFiles := make(map[string]bool)
	for _, evicted := range finished[maxFinishedTasksInMemory:] {
		if evicted.failed && evicted.filePath != "" {
			failedEvictedFiles[evicted.filePath] = true
		}
	}
	if len(failedEvictedFiles) > 0 {
		for _, t := range active {
			t.mu.Lock()
			if failedEvictedFiles[normalizeComparePath(t.FilePath)] {
				t.DeleteAfterUpload = false
			}
			t.mu.Unlock()
		}
	}

	kept := make([]*AutoUploadTask, 0, len(active)+maxFinishedTasksInMemory)
	kept = append(kept, active...)
	for _, item := range finished[:maxFinishedTasksInMemory] {
		kept = append(kept, item.task)
	}
	m.tasks = kept
}

func (m *Manager) pruneFinishedTasks() {
	m.tasksMu.Lock()
	m.pruneFinishedTasksLocked()
	m.tasksMu.Unlock()
}

func (m *Manager) notifyDispatcher() {
	m.dispatchMu.Lock()
	ch := m.dispatchNotify
	m.dispatchMu.Unlock()
	if ch != nil {
		select {
		case ch <- struct{}{}:
		default:
		}
	}
}

func (m *Manager) ensureDispatcher() {
	m.dispatcherOnce.Do(func() {
		m.dispatchMu.Lock()
		if m.dispatchNotify == nil {
			m.dispatchNotify = make(chan struct{}, 1)
		}
		notifyCh := m.dispatchNotify
		m.dispatchMu.Unlock()

		go m.runDispatcher(notifyCh)
	})
}

func (m *Manager) enqueueTask(task *AutoUploadTask) {
	if task == nil {
		return
	}
	m.ensureDispatcher()
	m.dispatchMu.Lock()
	m.dispatchQueue = append(m.dispatchQueue, task)
	m.dispatchMu.Unlock()
	m.notifyDispatcher()
}

func (m *Manager) onDispatchWorkerDone() {
	m.dispatchMu.Lock()
	if m.dispatchWorkers > 0 {
		m.dispatchWorkers--
	}
	m.dispatchMu.Unlock()
	m.notifyDispatcher()
}

func (m *Manager) runDispatcher(notifyCh <-chan struct{}) {
	for {
		var toLaunch []*AutoUploadTask
		m.dispatchMu.Lock()
		workerCap := uploadqueue.Global.Limit()
		if workerCap < 1 {
			workerCap = 1
		}
		if workerCap > 64 {
			workerCap = 64
		}

		for len(m.dispatchQueue) > 0 && m.dispatchWorkers < workerCap {
			task := m.dispatchQueue[0]
			m.dispatchQueue[0] = nil
			m.dispatchQueue = m.dispatchQueue[1:]
			if len(m.dispatchQueue) == 0 {
				m.dispatchQueue = nil
			}
			if task == nil {
				continue
			}

			task.mu.Lock()
			skip := task.deleted || task.Status == StatusPaused || task.Status == StatusCompleted || task.Status == StatusFailed
			var skipCancel context.CancelFunc
			if skip && task.deleted {
				skipCancel = task.cancel
				task.ctx = nil
				task.cancel = nil
			}
			task.mu.Unlock()
			if skipCancel != nil {
				skipCancel()
			}
			if skip {
				continue
			}

			m.dispatchWorkers++
			toLaunch = append(toLaunch, task)
		}
		m.dispatchMu.Unlock()

		for _, task := range toLaunch {
			go func(t *AutoUploadTask) {
				defer m.onDispatchWorkerDone()
				m.runUploadTask(t)
			}(task)
		}

		<-notifyCh
	}
}

// SetMaxActiveUploads configures the maximum concurrent uploads limit across the system.
func (m *Manager) SetMaxActiveUploads(limit int) {
	uploadqueue.Global.SetLimit(limit)
	m.notifyDispatcher()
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
	m.pruneFinishedTasksLocked()
	retainedCount := len(m.tasks)
	m.tasksMu.Unlock()

	if len(loaded) > 0 {
		logger.Infof("[AutoMotion] Restored %d upload task(s) from SQLite (retained %d in memory, %d queued to automatically start)", len(loaded), retainedCount, len(pendingToStart))
	}

	// Automatically launch pending/interrupted upload tasks via bounded dispatcher
	for _, task := range pendingToStart {
		m.enqueueTask(task)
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
	Paused    int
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
		case StatusPaused, "CANCELLED":
			summary.Paused++
		case StatusCompleted:
			summary.Completed++
		case StatusFailed:
			summary.Failed++
		}
	}
	return summary
}

// HasDuplicateUpload reports whether an active, paused, or completed task already targets the same file, host, and account.
func (m *Manager) HasDuplicateUpload(filePath, hostname, accountTitle string) (bool, string) {
	if m == nil {
		return false, ""
	}
	targetPath := filepath.Clean(strings.TrimSpace(filePath))
	targetHost := strings.ToLower(strings.TrimSpace(hostname))
	targetAcc := strings.ToLower(strings.TrimSpace(accountTitle))
	if targetPath == "" || targetHost == "" {
		return false, ""
	}
	m.tasksMu.RLock()
	defer m.tasksMu.RUnlock()
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		t.mu.RLock()
		st := t.Status
		dupStatus := st == StatusQueued || st == StatusUploading || st == StatusPaused || st == StatusCompleted
		sameFile := strings.EqualFold(filepath.Clean(strings.TrimSpace(t.FilePath)), targetPath)
		sameHost := strings.EqualFold(strings.TrimSpace(t.Host), targetHost)
		sameAcc := targetAcc == "" || strings.TrimSpace(t.AccountTitle) == "" || strings.EqualFold(strings.TrimSpace(t.AccountTitle), targetAcc)
		t.mu.RUnlock()
		if dupStatus && sameFile && sameHost && sameAcc {
			return true, st
		}
	}
	return false, ""
}

// HasActiveUpload reports whether AutoMotion already has a queued or running upload for the same file and target account.
func (m *Manager) HasActiveUpload(filePath, hostname, accountTitle string) bool {
	if m == nil {
		return false
	}
	targetPath := filepath.Clean(strings.TrimSpace(filePath))
	targetHost := strings.ToLower(strings.TrimSpace(hostname))
	targetAcc := strings.ToLower(strings.TrimSpace(accountTitle))
	if targetPath == "" || targetHost == "" {
		return false
	}
	m.tasksMu.RLock()
	defer m.tasksMu.RUnlock()
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		t.mu.RLock()
		active := t.Status == StatusQueued || t.Status == StatusUploading
		sameFile := strings.EqualFold(filepath.Clean(strings.TrimSpace(t.FilePath)), targetPath)
		sameHost := strings.EqualFold(strings.TrimSpace(t.Host), targetHost)
		sameAcc := targetAcc == "" || strings.TrimSpace(t.AccountTitle) == "" || strings.EqualFold(strings.TrimSpace(t.AccountTitle), targetAcc)
		t.mu.RUnlock()
		if active && sameFile && sameHost && sameAcc {
			return true
		}
	}
	return false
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
			t.ctx = nil
			t.cancel = nil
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
	target.Error = ""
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
		logger.Infof("[AutoMotion] Upload canceled/paused by user: %s (%s)", fileName, host)
		notifications.PublishAndLog(notifications.Notification{
			Type:        notifications.EventUploadPaused,
			Category:    notifications.CategoryUpload,
			Severity:    notifications.SeverityInfo,
			Title:       fileName,
			Message:     fmt.Sprintf("Upload canceled/paused by user for %s on %s.", fileName, host),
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
		m.enqueueTask(target)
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
	m.pruneFinishedTasksLocked()
	m.tasksMu.Unlock()

	m.saveTask(task)
	m.broadcast(EventTaskQueued, task)
	m.enqueueTask(task)
	return task, nil
}
