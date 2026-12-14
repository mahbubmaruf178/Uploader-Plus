package automotion

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/persistence"
	"uploaderplus/pkg/logger"
)

// OnDownloadComplete is the middleware hook triggered when any download finishes.
func (m *Manager) OnDownloadComplete(targetPath string) ([]*AutoUploadTask, error) {
	cfg, err := LoadConfig()
	if err != nil {
		logger.Warnf("[AutoMotion] Failed to load config on download complete: %v", err)
		return nil, err
	}

	if !cfg.Enabled {
		logger.Debugf("[AutoMotion] Pipeline disabled in AutoMotion config, skipping: %s", targetPath)
		return nil, nil
	}

	if m.isThrottledDownload(targetPath) {
		return nil, nil
	}

	tasks, err := m.ScanAndQueue(targetPath, cfg)
	if err != nil {
		logger.Errorf("[AutoMotion] ScanAndQueue error for %s: %v", targetPath, err)
		return nil, err
	}
	return tasks, nil
}

func (m *Manager) isThrottledDownload(targetPath string) bool {
	m.recentMu.Lock()
	defer m.recentMu.Unlock()

	if m.recentDownloads == nil {
		m.recentDownloads = make(map[string]time.Time)
	}
	cleanTarget := normalizeComparePath(targetPath)
	if lastSeen, ok := m.recentDownloads[cleanTarget]; ok && time.Since(lastSeen) < 10*time.Second {
		logger.Debugf("[AutoMotion] Skipping duplicate trigger for %s (triggered %v ago)", targetPath, time.Since(lastSeen))
		return true
	}
	m.recentDownloads[cleanTarget] = time.Now()

	// Periodic cleanup of recent downloads cache
	if len(m.recentDownloads) > 100 {
		cutoff := time.Now().Add(-5 * time.Minute)
		for k, v := range m.recentDownloads {
			if v.Before(cutoff) {
				delete(m.recentDownloads, k)
			}
		}
	}
	return false
}

func collectCandidateFiles(targetPath string, isDir bool, activeTargets []HostTarget) ([]string, error) {
	var candidateFiles []string
	if isDir {
		err := filepath.Walk(targetPath, func(path string, f os.FileInfo, err error) error {
			if err != nil || f == nil || f.IsDir() {
				return nil
			}
			for _, t := range activeTargets {
				if MatchesExtension(path, t.Extensions) {
					candidateFiles = append(candidateFiles, path)
					break
				}
			}
			return nil
		})
		if err != nil {
			logger.Errorf("[AutoMotion] collectCandidateFiles: filepath.Walk failed: %v", err)
			return nil, fmt.Errorf("failed walking directory %s: %w", targetPath, err)
		}
	} else {
		for _, t := range activeTargets {
			if MatchesExtension(targetPath, t.Extensions) {
				candidateFiles = append(candidateFiles, targetPath)
				break
			}
		}
	}
	return candidateFiles, nil
}

func detectSubfolderName(fPath string) string {
	dlDir := config.GetDownloadDir()
	fileDir := filepath.Dir(fPath)
	cleanFileDir := filepath.Clean(fileDir)
	if cleanFileDir == filepath.Clean(dlDir) || cleanFileDir == "." {
		return ""
	}

	if rel, err := filepath.Rel(dlDir, fileDir); err == nil && rel != "." && !strings.HasPrefix(rel, "..") {
		parts := strings.Split(filepath.ToSlash(rel), "/")
		if len(parts) > 0 && parts[0] != "" {
			return parts[0]
		}
	}
	return filepath.Base(fileDir)
}

func shouldDeleteAfterUpload(fPath string, repo *persistence.Repository) bool {
	if appCfg, err := config.GetAppConfig(); err == nil && appCfg != nil && appCfg.DeleteAfterUpload {
		return true
	}
	if repo == nil {
		return false
	}
	dlTasks, err := repo.GetAllTasks()
	if err != nil {
		logger.Errorf("[AutoMotion] shouldDeleteAfterUpload: repo.GetAllTasks failed: %v", err)
		return false
	}
	normFile := normalizeComparePath(fPath)
	normRoot := normalizeComparePath(config.GetDownloadDir())
	sep := string(filepath.Separator)
	for _, dt := range dlTasks {
		if dt.DeleteAfterUpload {
			normDest := normalizeComparePath(dt.Destination)
			if normDest == "" || normDest == normRoot {
				continue
			}
			if normDest == normFile || strings.HasPrefix(normFile, normDest+sep) {
				return true
			}
		}
	}
	return false
}

func createQueuedTask(fPath string, size int64, fIdx, tIdx int, target HostTarget, subfolderName string, deleteAfterUpload bool) *AutoUploadTask {
	ctx, cancel := context.WithCancel(context.Background())
	return &AutoUploadTask{
		ID:                fmt.Sprintf("auto_%d_%d_%d_%s_%s", time.Now().UnixNano(), fIdx, tIdx, strings.ToLower(target.Host), filepath.Base(fPath)),
		FileName:          filepath.Base(fPath),
		FilePath:          fPath,
		FileSize:          size,
		Host:                 strings.ToLower(target.Host),
		AccountTitle:         target.AccountTitle,
		FolderID:             target.FolderID,
		FolderName:           subfolderName,
		RotateAccounts:       target.RotateAccounts,
		FallbackHost:         strings.ToLower(strings.TrimSpace(target.FallbackHost)),
		FallbackAccountTitle: strings.TrimSpace(target.FallbackAccountTitle),
		FallbackFolderID:     strings.TrimSpace(target.FallbackFolderID),
		DeleteAfterUpload:    deleteAfterUpload,
		Status:            StatusQueued,
		CreatedAt:         time.Now(),
		ctx:               ctx,
		cancel:            cancel,
	}
}

// ScanAndQueue scans the target file or directory and queues upload tasks for matching extensions.
func (m *Manager) ScanAndQueue(targetPath string, cfg *Config) ([]*AutoUploadTask, error) {
	if cfg == nil {
		var err error
		cfg, err = LoadConfig()
		if err != nil {
			logger.Errorf("[AutoMotion] Manager.ScanAndQueue: LoadConfig failed: %v", err)
			return nil, err
		}
	}

	info, err := os.Stat(targetPath)
	if err != nil {
		logger.Errorf("[AutoMotion] Manager.ScanAndQueue: os.Stat failed: %v", err)
		return nil, fmt.Errorf("target path not found: %s: %w", targetPath, err)
	}

	allTargets := cfg.GetTargets()
	var activeTargets []HostTarget
	for _, t := range allTargets {
		if t.Enabled {
			activeTargets = append(activeTargets, t)
		}
	}
	if len(activeTargets) == 0 {
		logger.Infof("[AutoMotion] No enabled targets in config for %s", targetPath)
		return nil, nil
	}

	candidateFiles, err := collectCandidateFiles(targetPath, info.IsDir(), activeTargets)
	if err != nil {
		logger.Errorf("[AutoMotion] Manager.ScanAndQueue: collectCandidateFiles failed: %v", err)
		return nil, err
	}

	if len(candidateFiles) == 0 {
		logger.Debugf("[AutoMotion] No matching video files found in %s for active targets", targetPath)
		return nil, nil
	}

	logger.Infof("[AutoMotion] Found %d matching file(s) for auto-upload across %d active target(s): %v",
		len(candidateFiles), len(activeTargets), candidateFiles)

	m.tasksMu.RLock()
	repo := m.repo
	m.tasksMu.RUnlock()

	var queued []*AutoUploadTask
	for fIdx, fPath := range candidateFiles {
		if absPath, aErr := filepath.Abs(fPath); aErr == nil {
			fPath = absPath
		}
		stat, statErr := os.Stat(fPath)
		var size int64
		if statErr == nil {
			size = stat.Size()
		}

		subfolderName := detectSubfolderName(fPath)
		deleteAfterUpload := shouldDeleteAfterUpload(fPath, repo)

		// Atomically deduplicate AND append ALL target tasks for this file before launching ANY goroutine
		// so a fast first host can never delete the local file before sibling target tasks are registered.
		var fileBatch []*AutoUploadTask
		m.tasksMu.Lock()
		for tIdx, target := range activeTargets {
			if !MatchesExtension(fPath, target.Extensions) {
				continue
			}

			if m.isDuplicateTaskLocked(fPath, target.Host, target.AccountTitle) {
				logger.Infof("[AutoMotion] Skipping duplicate upload for %s -> %s (%s)", fPath, target.Host, target.AccountTitle)
				continue
			}

			task := createQueuedTask(fPath, size, fIdx, tIdx, target, subfolderName, deleteAfterUpload)
			m.tasks = append([]*AutoUploadTask{task}, m.tasks...) // newest first
			fileBatch = append(fileBatch, task)
		}
		m.pruneFinishedTasksLocked()
		m.tasksMu.Unlock()

		for _, task := range fileBatch {
			m.saveTask(task)
			queued = append(queued, task)
			m.broadcast(EventTaskQueued, task.SnapshotPtr())
		}
		for _, task := range fileBatch {
			m.enqueueTask(task)
		}
	}

	return queued, nil
}
