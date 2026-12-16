package engine

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"time"

	httpengine "uploaderplus/internal/engine/http"
	torrentengine "uploaderplus/internal/engine/torrent"
	"uploaderplus/internal/events"
	"uploaderplus/pkg/logger"
)

// ErrFileAlreadyExists is returned when a matching completed task or destination file
// still exists on disk and forceRedownload was not requested.
type ErrFileAlreadyExists struct {
	TaskID   string `json:"taskId,omitempty"`
	Name     string `json:"name"`
	FilePath string `json:"filePath"`
	FileSize int64  `json:"fileSize"`
}

func (e *ErrFileAlreadyExists) Error() string {
	return fmt.Sprintf("file %q already exists on disk at %s", e.Name, e.FilePath)
}

// CreateTaskOpts configures download task creation for DownloadManager.CreateTaskWithConfig.
type CreateTaskOpts struct {
	Name              string
	URL               string
	Magnet            string
	DestDir           string
	EngineType        events.EngineType
	Connections       int
	Headers           map[string]string
	DeleteAfterUpload bool
	ForceRedownload   bool
	SkipAutoUpload    bool
}

// CreateTask creates a new download task and enqueues it.
func (m *DownloadManager) CreateTask(ctx context.Context, name, urlStr, magnet, destDir string, engType events.EngineType) (*events.Task, error) {
	return m.CreateTaskWithOptions(ctx, name, urlStr, magnet, destDir, engType, 8, nil, false)
}

// CreateTaskWithOptions creates a new download task with Gopeed-style connection count and custom headers.
// Pass optional forceRedownload=true to overwrite an existing completed file on disk.
func (m *DownloadManager) CreateTaskWithOptions(ctx context.Context, name, urlStr, magnet, destDir string, engType events.EngineType, connections int, headers map[string]string, deleteAfterUpload bool, forceRedownload ...bool) (*events.Task, error) {
	return m.CreateTaskWithConfig(ctx, CreateTaskOpts{
		Name:              name,
		URL:               urlStr,
		Magnet:            magnet,
		DestDir:           destDir,
		EngineType:        engType,
		Connections:       connections,
		Headers:           headers,
		DeleteAfterUpload: deleteAfterUpload,
		ForceRedownload:   len(forceRedownload) > 0 && forceRedownload[0],
	})
}

// CreateTaskWithConfig creates a new download task from structured options.
func (m *DownloadManager) CreateTaskWithConfig(ctx context.Context, opts CreateTaskOpts) (*events.Task, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	filename, magnetHash, destPath, err := m.resolveCreateTaskTarget(opts)
	if err != nil {
		return nil, err
	}
	if existing, err := m.checkDuplicateTaskLocked(ctx, opts, magnetHash, destPath); err != nil {
		return nil, err
	} else if existing != nil {
		return existing, nil
	}
	if err := checkExistingDestFile(opts.EngineType, destPath, filename, opts.ForceRedownload); err != nil {
		return nil, err
	}
	task := buildQueuedDownloadTask(opts, filename, magnetHash, destPath)
	if err := m.scheduler.Enqueue(ctx, task); err != nil {
		logger.AuditTask("DOWNLOADER", task.ID, "queue_failed", fmt.Sprintf("[Download] Failed to enqueue task: %s, error: %v", task.Name, err))
		return nil, fmt.Errorf("failed to enqueue task: %w", err)
	}
	logger.AuditTask("DOWNLOADER", task.ID, "queued", fmt.Sprintf("[Download] Task queued: %s (Category: %s, Engine: %s)", task.Name, task.Category, task.Engine))
	return task, nil
}

func (m *DownloadManager) resolveCreateTaskTarget(opts CreateTaskOpts) (string, string, string, error) {
	if opts.EngineType == events.EngineTypeTorrent && !m.torrentEnabled {
		return "", "", "", fmt.Errorf("BitTorrent engine is disabled. Enable it in Settings -> BitTorrent Engine and restart the app.")
	}
	destDir := opts.DestDir
	cleanedDest := strings.TrimSpace(destDir)
	if cleanedDest == "" || cleanedDest == "./downloads" || cleanedDest == "downloads" || cleanedDest == `.\downloads` {
		destDir = m.dataDir
	}
	_ = os.MkdirAll(destDir, 0755)
	var magnetHash string
	if opts.Magnet != "" {
		magnetHash = extractMagnetInfoHash(opts.Magnet)
	}
	filename := sanitizeTaskFilename(resolveTaskFilename(opts.Name, opts.URL, opts.Magnet, magnetHash))
	return filename, magnetHash, filepath.Join(destDir, filename), nil
}

func (m *DownloadManager) checkDuplicateTaskLocked(ctx context.Context, opts CreateTaskOpts, magnetHash, destPath string) (*events.Task, error) {
	allTasks, err := m.repo.GetAllTasks()
	if err != nil {
		return nil, nil
	}
	dup := findDuplicateTask(allTasks, opts.URL, opts.Magnet, magnetHash, destPath)
	if dup == nil {
		return nil, nil
	}
	switch dup.Status {
	case events.StatusDownloading, events.StatusQueued, events.StatusStarting, events.StatusResuming:
		logger.Warnf("Skipping duplicate download: task %s is already active (Status: %s)", dup.ID, dup.Status)
		return dup, nil
	case events.StatusPaused:
		if opts.SkipAutoUpload && !dup.SkipAutoUpload {
			dup.SkipAutoUpload = true
			_ = m.repo.UpdateTask(dup)
		}
		logger.Infof("Task %s already exists in paused state. Resuming task.", dup.ID)
		_ = m.ResumeTask(ctx, dup.ID)
		return dup, nil
	case events.StatusCompleted:
		return nil, m.handleCompletedDuplicateLocked(ctx, dup, destPath, opts.ForceRedownload)
	}
	return nil, nil
}

func (m *DownloadManager) handleCompletedDuplicateLocked(ctx context.Context, dup *events.Task, destPath string, force bool) error {
	existingPath, existingSize, existsOnDisk := checkTaskExistsOnDisk(dup, destPath, m.dataDir)
	if !existsOnDisk {
		logger.Infof("Task %s was marked completed, but file is no longer on disk. Removing stale record and redownloading.", dup.ID)
		_ = m.repo.DeleteTask(dup.ID)
		m.eventBus.Publish(events.Event{Type: events.EventTaskDeleted, Task: dup})
		return nil
	}
	if !force {
		logger.Infof("Task %s already completed and file still exists on disk (%s); awaiting redownload confirmation.", dup.ID, existingPath)
		displayName := dup.Name
		if displayName == "" {
			displayName = filepath.Base(existingPath)
		}
		return &ErrFileAlreadyExists{TaskID: dup.ID, Name: displayName, FilePath: existingPath, FileSize: existingSize}
	}
	m.removeCompletedDuplicateLocked(ctx, dup, existingPath, destPath)
	return nil
}

func (m *DownloadManager) removeCompletedDuplicateLocked(ctx context.Context, dup *events.Task, existingPath, destPath string) {
	logger.Infof("Force redownloading completed task %s: removing old record and existing file (%s).", dup.ID, existingPath)
	if eng, eErr := m.registry.Get(dup.Engine); eErr == nil {
		_ = eng.Cancel(ctx, dup)
	}
	_ = m.repo.DeleteTask(dup.ID)
	_ = safeRemoveAll(existingPath)
	_ = safeRemoveAll(existingPath + ".part")
	if destPath != "" && !strings.EqualFold(filepath.Clean(destPath), filepath.Clean(existingPath)) {
		_ = safeRemoveAll(destPath)
		_ = safeRemoveAll(destPath + ".part")
	}
	m.eventBus.Publish(events.Event{Type: events.EventTaskDeleted, Task: dup})
}

func checkExistingDestFile(engType events.EngineType, destPath, filename string, force bool) error {
	if (engType != events.EngineTypeHTTP && engType != events.EngineTypeCloud) || destPath == "" {
		return nil
	}
	existingPath, existingSize, existsOnDisk := checkPathExistsOnDisk(destPath)
	if !existsOnDisk {
		return nil
	}
	if !force {
		logger.Infof("Destination file already exists on disk (%s); awaiting redownload confirmation.", existingPath)
		return &ErrFileAlreadyExists{Name: filename, FilePath: existingPath, FileSize: existingSize}
	}
	logger.Infof("Force redownloading existing file on disk (%s).", existingPath)
	_ = safeRemoveAll(existingPath)
	_ = safeRemoveAll(existingPath + ".part")
	return nil
}

func buildQueuedDownloadTask(opts CreateTaskOpts, filename, magnetHash, destPath string) *events.Task {
	seq := atomic.AddUint64(&taskSeq, 1)
	connections := opts.Connections
	if connections <= 0 {
		connections = 8
	}
	return &events.Task{
		ID: fmt.Sprintf("task_%d_%d", time.Now().UnixNano(), seq), Name: filename,
		URL: opts.URL, Magnet: opts.Magnet, InfoHash: magnetHash, Destination: destPath,
		Engine: opts.EngineType, Connections: connections, Headers: opts.Headers,
		DeleteAfterUpload: opts.DeleteAfterUpload, SkipAutoUpload: opts.SkipAutoUpload,
		Status: events.StatusQueued, Category: AutoClassifyCategory(filename),
		CreatedAt: time.Now(), UpdatedAt: time.Now(),
	}
}

// resolveTaskFilename determines the appropriate filename based on name, URL, or magnet info.
func resolveTaskFilename(name, urlStr, magnet, magnetHash string) string {
	if name != "" {
		return name
	}
	if urlStr != "" {
		filename := filepath.Base(urlStr)
		if idx := strings.Index(filename, "?"); idx != -1 {
			filename = filename[:idx]
		}
		if filename != "" && filename != "/" && filename != "." {
			return filename
		}
		return fmt.Sprintf("download_%d", time.Now().Unix())
	}
	if magnet != "" {
		if dn := extractMagnetDisplayName(magnet); dn != "" {
			return dn
		}
		if magnetHash != "" {
			return fmt.Sprintf("magnet_%s", magnetHash)
		}
		return fmt.Sprintf("magnet_%d", time.Now().Unix())
	}
	return fmt.Sprintf("download_%d", time.Now().Unix())
}

// sanitizeTaskFilename strips path traversal segments and Windows-illegal filename characters.
func sanitizeTaskFilename(raw string) string {
	base := filepath.Base(strings.TrimSpace(strings.ReplaceAll(raw, "\\", "/")))
	if base == "" || base == "." || base == ".." || base == "/" {
		return fmt.Sprintf("download_%d", time.Now().Unix())
	}
	replacer := strings.NewReplacer(
		"<", "_", ">", "_", ":", "_", "\"", "_",
		"/", "_", "\\", "_", "|", "_", "?", "_", "*", "_",
	)
	cleaned := strings.TrimSpace(replacer.Replace(base))
	cleaned = strings.TrimRight(cleaned, ". ")
	if cleaned == "" || cleaned == "." || cleaned == ".." {
		return fmt.Sprintf("download_%d", time.Now().Unix())
	}
	return cleaned
}

// findDuplicateTask checks if an equivalent active, paused, or completed task already exists.
// Skips FAILED/CANCELLED tasks so stale failures never shadow active or completed tasks.
func findDuplicateTask(allTasks []*events.Task, urlStr, magnet, magnetHash, destPath string) *events.Task {
	cleanDest := filepath.Clean(destPath)
	for _, existing := range allTasks {
		if existing.Status == events.StatusFailed || existing.Status == events.StatusCancelled {
			continue
		}
		isSameMagnet := magnet != "" && (strings.EqualFold(strings.TrimSpace(existing.Magnet), strings.TrimSpace(magnet)) || (magnetHash != "" && strings.EqualFold(existing.InfoHash, magnetHash)))
		isSameURL := urlStr != "" && strings.EqualFold(strings.TrimSpace(existing.URL), strings.TrimSpace(urlStr))
		isSameDest := strings.EqualFold(filepath.Clean(existing.Destination), cleanDest)

		if isSameMagnet || isSameURL || isSameDest {
			return existing
		}
	}
	return nil
}

// checkTaskExistsOnDisk checks whether a previously completed task's file or folder still exists on disk.
func checkTaskExistsOnDisk(task *events.Task, fallbackDest, dataDir string) (string, int64, bool) {
	candidates := make([]string, 0, 3)
	if task != nil {
		if task.Destination != "" {
			candidates = append(candidates, task.Destination)
		}
		if task.Name != "" && dataDir != "" {
			candidates = append(candidates, filepath.Join(dataDir, task.Name))
		}
	}
	if fallbackDest != "" {
		candidates = append(candidates, fallbackDest)
	}
	path, size, ok := checkPathExistsOnDisk(candidates...)
	if ok && size == 0 && task != nil && task.Size > 0 {
		size = task.Size
	}
	return path, size, ok
}

// checkPathExistsOnDisk returns the first candidate path that exists on disk as a non-empty file or non-empty directory.
func checkPathExistsOnDisk(paths ...string) (string, int64, bool) {
	seen := make(map[string]struct{}, len(paths))
	for _, raw := range paths {
		p := strings.TrimSpace(raw)
		if p == "" {
			continue
		}
		clean := filepath.Clean(p)
		key := strings.ToLower(clean)
		if _, dup := seen[key]; dup {
			continue
		}
		seen[key] = struct{}{}

		info, err := os.Stat(clean)
		if err != nil {
			continue
		}
		if !info.IsDir() {
			if info.Size() > 0 {
				return clean, info.Size(), true
			}
			continue
		}
		entries, err := os.ReadDir(clean)
		if err == nil && len(entries) > 0 {
			var total int64
			for _, e := range entries {
				if fi, fErr := e.Info(); fErr == nil && !fi.IsDir() {
					total += fi.Size()
				}
			}
			return clean, total, true
		}
	}
	return "", 0, false
}

// GetTaskSegments returns live or persisted HTTP segments for a download task.
func (m *DownloadManager) GetTaskSegments(id string) []events.HTTPSegment {
	if eng, err := m.registry.Get(events.EngineTypeHTTP); err == nil {
		if httpEng, ok := eng.(*httpengine.Downloader); ok {
			return httpEng.GetActiveSegments(id)
		}
	}
	if segs, err := m.repo.GetSegments(id); err == nil {
		return segs
	}
	return nil
}

// PauseTask pauses an active or queued download (refusing terminal Completed/Failed tasks).
func (m *DownloadManager) PauseTask(ctx context.Context, id string) error {
	task, err := m.repo.GetTask(id)
	if err != nil || task == nil {
		return fmt.Errorf("task %s not found", id)
	}

	switch task.Status {
	case events.StatusQueued, events.StatusStarting, events.StatusDownloading, events.StatusResuming:
	case events.StatusPaused:
		return nil
	default:
		return fmt.Errorf("cannot pause task %s in status %s", id, task.Status)
	}

	eng, err := m.registry.Get(task.Engine)
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.PauseTask: m.registry.Get failed: %v", err)
		return err
	}

	if err := eng.Pause(ctx, task); err != nil {
		logger.Errorf("[Engine] DownloadManager.PauseTask: eng.Pause failed: %v", err)
		return err
	}
	logger.AuditTask("DOWNLOADER", task.ID, "paused", fmt.Sprintf("[Download] Paused download: %s", task.Name))
	return nil
}

// ResumeTask re-queues a paused or failed download through the Scheduler so MaxActiveDownloads is respected.
func (m *DownloadManager) ResumeTask(ctx context.Context, id string) error {
	task, err := m.repo.GetTask(id)
	if err != nil || task == nil {
		return fmt.Errorf("task %s not found", id)
	}

	switch task.Status {
	case events.StatusPaused, events.StatusFailed, events.StatusCancelled:
	case events.StatusQueued, events.StatusStarting, events.StatusDownloading, events.StatusResuming:
		return nil
	default:
		return fmt.Errorf("cannot resume task %s in status %s", id, task.Status)
	}

	if task.Engine == events.EngineTypeTorrent && !m.IsBitTorrentEnabled() {
		return fmt.Errorf("BitTorrent engine is disabled. Enable it in Settings -> BitTorrent Engine and restart the app.")
	}

	if err := m.scheduler.Requeue(ctx, task); err != nil {
		logger.Errorf("[Engine] DownloadManager.ResumeTask: m.scheduler.Requeue failed: %v", err)
		return err
	}
	logger.AuditTask("DOWNLOADER", task.ID, "resumed", fmt.Sprintf("[Download] Resumed download: %s", task.Name))
	return nil
}

func safeRemoveAll(path string) error {
	if path == "" {
		return nil
	}
	var err error
	for i := 0; i < 5; i++ {
		err = os.RemoveAll(path)
		if err == nil || os.IsNotExist(err) {
			return nil
		}
		time.Sleep(50 * time.Millisecond)
	}
	return err
}

// DeleteTask removes task record and optionally deletes disk payload files.
func (m *DownloadManager) DeleteTask(ctx context.Context, id string, deleteFiles bool) error {
	task, err := m.repo.GetTask(id)
	if err != nil || task == nil {
		return fmt.Errorf("task %s not found", id)
	}

	eng, err := m.registry.Get(task.Engine)
	if err == nil {
		_ = eng.Cancel(ctx, task)
	}

	// Also ensure standalone TorrentManager drops and closes the torrent if it exists there
	if torrentengine.Manager != nil && task.InfoHash != "" {
		_ = torrentengine.Manager.DeleteTorrent(task.InfoHash, false)
	}

	_ = m.repo.DeleteTask(id)

	if deleteFiles && task.Destination != "" {
		_ = safeRemoveAll(task.Destination)
		_ = safeRemoveAll(task.Destination + ".part")
	}

	logger.AuditTask("DOWNLOADER", task.ID, "deleted", fmt.Sprintf("[Download] Deleted task: %s (deleteFiles=%v)", task.Name, deleteFiles))
	m.eventBus.Publish(events.Event{Type: events.EventTaskDeleted, Task: task})
	return nil
}

// GetAllTasks queries all tasks stored in database and overlays live engine telemetry.
func (m *DownloadManager) GetAllTasks() ([]*events.Task, error) {
	tasks, err := m.repo.GetAllTasks()
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.GetAllTasks: m.repo.GetAllTasks failed: %v", err)
		return nil, err
	}
	var tEng *torrentengine.Downloader
	if eng, eErr := m.registry.Get(events.EngineTypeTorrent); eErr == nil {
		tEng, _ = eng.(*torrentengine.Downloader)
	}
	for _, t := range tasks {
		if t.Category == "" || t.Category == "General" {
			t.Category = AutoClassifyCategory(t.Name)
		}
		if tEng != nil {
			tEng.PopulateLiveStats(t)
		}
	}
	return tasks, nil
}

// GetTask queries a specific task by ID and overlays live engine telemetry.
func (m *DownloadManager) GetTask(id string) (*events.Task, error) {
	task, err := m.repo.GetTask(id)
	if err != nil || task == nil {
		return task, err
	}
	if eng, eErr := m.registry.Get(events.EngineTypeTorrent); eErr == nil {
		if tEng, ok := eng.(*torrentengine.Downloader); ok {
			tEng.PopulateLiveStats(task)
		}
	}
	return task, nil
}

// PauseAllTasks pauses all active/queued downloads.
func (m *DownloadManager) PauseAllTasks(ctx context.Context) int {
	tasks, err := m.repo.GetAllTasks()
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.PauseAllTasks: m.repo.GetAllTasks failed: %v", err)
		return 0
	}
	count := 0
	for _, t := range tasks {
		if t.Status == events.StatusDownloading || t.Status == events.StatusStarting || t.Status == events.StatusResuming || t.Status == events.StatusQueued {
			if err := m.PauseTask(ctx, t.ID); err == nil {
				count++
			}
		}
	}
	return count
}

// ResumeAllTasks re-queues all paused/failed downloads respecting scheduler concurrency limits.
func (m *DownloadManager) ResumeAllTasks(ctx context.Context) int {
	tasks, err := m.repo.GetAllTasks()
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.ResumeAllTasks: m.repo.GetAllTasks failed: %v", err)
		return 0
	}
	count := 0
	for _, t := range tasks {
		if t.Status == events.StatusPaused || t.Status == events.StatusFailed || t.Status == events.StatusCancelled {
			if err := m.ResumeTask(ctx, t.ID); err == nil {
				count++
			}
		}
	}
	return count
}

// ClearCompletedTasks removes all completed download tasks from the list.
func (m *DownloadManager) ClearCompletedTasks(ctx context.Context, deleteFiles bool) int {
	tasks, err := m.repo.GetAllTasks()
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.ClearCompletedTasks: m.repo.GetAllTasks failed: %v", err)
		return 0
	}
	count := 0
	for _, t := range tasks {
		if t.Status == events.StatusCompleted {
			if err := m.DeleteTask(ctx, t.ID, deleteFiles); err == nil {
				count++
			}
		}
	}
	return count
}

// UpdateTaskURL updates an HTTP task's download URL and optional headers.
func (m *DownloadManager) UpdateTaskURL(ctx context.Context, id, newURL string, headers map[string]string) error {
	task, err := m.repo.GetTask(id)
	if err != nil || task == nil {
		return fmt.Errorf("task %s not found", id)
	}
	trimmed := strings.TrimSpace(newURL)
	if trimmed == "" {
		return fmt.Errorf("new URL cannot be empty")
	}
	task.URL = trimmed
	if len(headers) > 0 {
		task.Headers = headers
	}
	task.Error = ""
	task.UpdatedAt = time.Now()
	return m.repo.SaveTask(task)
}
