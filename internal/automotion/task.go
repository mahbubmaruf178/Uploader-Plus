package automotion

import (
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/notifications"
	"uploaderplus/pkg/logger"
)

func normalizeComparePath(raw string) string {
	p := strings.TrimSpace(raw)
	if p == "" {
		return ""
	}
	if abs, err := filepath.Abs(p); err == nil {
		p = abs
	}
	return strings.ToLower(filepath.Clean(p))
}

func (m *Manager) saveTask(t *AutoUploadTask) {
	if t == nil {
		return
	}
	t.mu.RLock()
	deleted := t.deleted
	t.mu.RUnlock()
	if deleted {
		return
	}
	m.tasksMu.RLock()
	repo := m.repo
	m.tasksMu.RUnlock()
	if repo != nil {
		_ = repo.SaveAutoUpload(toAutoUploadRecord(t))
	}
}

func (m *Manager) findDuplicateStatusLocked(filePath, hostName, accountTitle string, defaultAccByHost map[string]string) (bool, string) {
	normPath := normalizeComparePath(filePath)
	cleanHost := strings.ToLower(strings.TrimSpace(hostName))
	cleanAcc := strings.ToLower(strings.TrimSpace(resolveDefaultAccountTitleFromMap(cleanHost, accountTitle, defaultAccByHost)))
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		t.mu.RLock()
		tStatus, tFilePath, tHostRaw, tAccRaw := t.Status, t.FilePath, t.Host, t.AccountTitle
		t.mu.RUnlock()
		if tStatus != StatusQueued && tStatus != StatusUploading && tStatus != StatusPaused && tStatus != StatusCompleted {
			continue
		}
		tHost := strings.ToLower(strings.TrimSpace(tHostRaw))
		if tHost != cleanHost || normalizeComparePath(tFilePath) != normPath {
			continue
		}
		tAcc := strings.ToLower(strings.TrimSpace(resolveDefaultAccountTitleFromMap(tHost, tAccRaw, defaultAccByHost)))
		if cleanAcc == "" || tAcc == "" || cleanAcc == tAcc {
			return true, tStatus
		}
	}
	return false, ""
}

func (m *Manager) isDuplicateTaskLocked(filePath, hostName, accountTitle string, defaultAccByHost map[string]string) bool {
	isDup, _ := m.findDuplicateStatusLocked(filePath, hostName, accountTitle, defaultAccByHost)
	return isDup
}

func (m *Manager) isDuplicateTask(filePath, hostName, accountTitle string) bool {
	lookupHost := strings.ToLower(strings.TrimSpace(hostName))
	if lookupHost == "" {
		lookupHost = DefaultHost
	}
	defaultAccByHost := map[string]string{
		lookupHost: resolveDefaultAccountTitle(lookupHost, ""),
	}
	m.tasksMu.RLock()
	defer m.tasksMu.RUnlock()
	return m.isDuplicateTaskLocked(filePath, hostName, accountTitle, defaultAccByHost)
}

func (m *Manager) failTask(task *AutoUploadTask, errMsg string) {
	task.mu.Lock()
	if task.deleted || task.Status == StatusPaused {
		task.mu.Unlock()
		return
	}
	now := time.Now()
	task.CompletedAt = &now
	task.Status = StatusFailed
	task.Speed = 0
	task.Error = errMsg
	fileName := task.FileName
	filePath := task.FilePath
	fileSize := task.FileSize
	host := task.Host
	taskID := task.ID
	task.mu.Unlock()

	snap := task.SnapshotPtr()
	m.saveTask(task)
	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventUploadFailed,
		Category:    notifications.CategoryUpload,
		Severity:    notifications.SeverityError,
		Title:       fileName,
		Message:     errMsg,
		TaskID:      taskID,
		Host:        host,
		FileName:    fileName,
		FileSize:    fileSize,
		ActionLabel: "Upload Manager",
		ActionHref:  "/uploder",
	})
	m.broadcast(EventTaskFailed, snap)
	m.broadcast(EventHostUploadError, map[string]any{
		"event":     EventHostUploadError,
		"upload_id": taskID,
		"hostname":  host,
		"filePath":  filePath,
		"message":   errMsg,
	})
	m.pruneFinishedTasks()
}

// checkAndDeleteLocalFile safely removes the local file from disk only when all target uploads for that file have completed.
func (m *Manager) checkAndDeleteLocalFile(filePath string) {
	normPath := normalizeComparePath(filePath)
	m.tasksMu.RLock()
	allDone := true
	foundAny := false
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		t.mu.RLock()
		tPath := normalizeComparePath(t.FilePath)
		tStatus := t.Status
		t.mu.RUnlock()

		if tPath == normPath {
			foundAny = true
			if tStatus != StatusCompleted {
				allDone = false
				break
			}
		}
	}
	m.tasksMu.RUnlock()

	if !foundAny || !allDone {
		return
	}

	logger.Infof("[AutoMotion] All uploads completed for %s with DeleteAfterUpload=true. Deleting local file...", filePath)
	if err := os.Remove(filePath); err != nil {
		logger.Warnf("[AutoMotion] Failed to delete file %s after upload: %v", filePath, err)
		return
	}
	logger.Infof("[AutoMotion] Successfully deleted local file %s after upload", filePath)

	// Clean up parent folder only if it is strictly inside downloadRoot and has no active/remaining files
	m.cleanCompletedTorrentFolder(filePath)
}

func (m *Manager) cleanCompletedTorrentFolder(filePath string) {
	absFile, err := filepath.Abs(filePath)
	if err != nil {
		return
	}
	parentDir := filepath.Dir(absFile)
	downloadRoot, err := filepath.Abs(config.GetDownloadDir())
	if err != nil {
		return
	}

	// Resolve symlinks if present and enforce strict containment inside downloadRoot
	if resolvedRoot, rErr := filepath.EvalSymlinks(downloadRoot); rErr == nil {
		downloadRoot = resolvedRoot
	}
	if resolvedParent, pErr := filepath.EvalSymlinks(parentDir); pErr == nil {
		parentDir = resolvedParent
	}

	rel, err := filepath.Rel(downloadRoot, parentDir)
	if err != nil || rel == "." || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		// Never delete downloadRoot itself or any directory outside downloadRoot (e.g. ./downloads or user folders)
		return
	}

	// Abort if any non-completed AutoMotion task still references a file inside parentDir
	normParentPrefix := strings.ToLower(filepath.Clean(parentDir)) + string(filepath.Separator)
	m.tasksMu.RLock()
	repo := m.repo
	for _, t := range m.tasks {
		if t == nil {
			continue
		}
		t.mu.RLock()
		tPath := normalizeComparePath(t.FilePath)
		tStatus := t.Status
		t.mu.RUnlock()
		if tStatus != StatusCompleted && strings.HasPrefix(tPath, normParentPrefix) {
			m.tasksMu.RUnlock()
			return
		}
	}
	m.tasksMu.RUnlock()

	// Abort if any download task targeting parentDir is still active/queued/paused
	if repo != nil {
		if dlTasks, dErr := repo.GetAllTasks(); dErr == nil {
			normParent := strings.ToLower(filepath.Clean(parentDir))
			for _, dt := range dlTasks {
				if dt.Status != "COMPLETED" && dt.Status != "FAILED" && dt.Status != "CANCELLED" {
					normDest := normalizeComparePath(dt.Destination)
					if normDest == normParent || strings.HasPrefix(normDest, normParentPrefix) || strings.HasPrefix(normParent, normDest+string(filepath.Separator)) {
						return
					}
				}
			}
		}
	}

	entries, err := os.ReadDir(parentDir)
	if err != nil {
		return
	}

	// Only allow cleanup when the folder is empty or contains solely tiny torrent text/nfo/image junk
	junkExtensions := map[string]bool{
		".txt": true, ".nfo": true, ".url": true, ".jpg": true, ".jpeg": true, ".png": true,
	}
	for _, entry := range entries {
		if entry.IsDir() {
			return
		}
		ext := strings.ToLower(filepath.Ext(entry.Name()))
		if !junkExtensions[ext] {
			return
		}
	}

	_ = os.RemoveAll(parentDir)
	logger.Infof("[AutoMotion] Cleaned up completed torrent folder: %s", parentDir)
}
