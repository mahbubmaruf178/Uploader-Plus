package automotion

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/events"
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

func shouldDeleteAfterUploadFromTasks(fPath string, dlTasks []*events.Task) bool {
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
	return shouldDeleteAfterUploadFromTasks(fPath, dlTasks)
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

type scanCandidateMeta struct {
	absPath           string
	size              int64
	subfolderName     string
	deleteAfterUpload bool
}

// ScanAndQueue scans the target file or directory and queues upload tasks for matching extensions.
func (m *Manager) ScanAndQueue(targetPath string, cfg *Config) ([]*AutoUploadTask, error) {
	info, activeTargets, err := prepareScanTargets(targetPath, cfg)
	if err != nil || len(activeTargets) == 0 {
		return nil, err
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

	globalDelete, dlTasks := m.loadDeleteAfterUploadContext()
	defaultAccByHost := resolveDefaultAccountTitlesForTargets(activeTargets)
	candidates := buildScanCandidates(candidateFiles, globalDelete, dlTasks)
	queued, duplicates := m.queueScanCandidates(candidates, activeTargets, defaultAccByHost)
	m.dispatchQueuedTasks(queued)
	m.broadcastDuplicatePrompts(duplicates)
	return queued, nil
}

func prepareScanTargets(targetPath string, cfg *Config) (os.FileInfo, []HostTarget, error) {
	if cfg == nil {
		var err error
		cfg, err = LoadConfig()
		if err != nil {
			logger.Errorf("[AutoMotion] Manager.ScanAndQueue: LoadConfig failed: %v", err)
			return nil, nil, err
		}
	}
	info, err := os.Stat(targetPath)
	if err != nil {
		logger.Errorf("[AutoMotion] Manager.ScanAndQueue: os.Stat failed: %v", err)
		return nil, nil, fmt.Errorf("target path not found: %s: %w", targetPath, err)
	}
	var activeTargets []HostTarget
	for _, t := range cfg.GetTargets() {
		if t.Enabled {
			activeTargets = append(activeTargets, t)
		}
	}
	if len(activeTargets) == 0 {
		logger.Infof("[AutoMotion] No enabled targets in config for %s", targetPath)
	}
	return info, activeTargets, nil
}

func (m *Manager) loadDeleteAfterUploadContext() (bool, []*events.Task) {
	m.tasksMu.RLock()
	repo := m.repo
	m.tasksMu.RUnlock()

	globalDelete := false
	if appCfg, cfgErr := config.GetAppConfig(); cfgErr == nil && appCfg != nil && appCfg.DeleteAfterUpload {
		globalDelete = true
	}
	if globalDelete || repo == nil {
		return globalDelete, nil
	}
	dlTasks, dlErr := repo.GetAllTasks()
	if dlErr != nil {
		logger.Errorf("[AutoMotion] Manager.ScanAndQueue: repo.GetAllTasks failed: %v", dlErr)
	}
	return false, dlTasks
}

func resolveDefaultAccountTitlesForTargets(activeTargets []HostTarget) map[string]string {
	targetHosts := make([]string, 0, len(activeTargets))
	for _, target := range activeTargets {
		targetHosts = append(targetHosts, target.Host)
	}
	return resolveDefaultAccountTitles(targetHosts)
}

func buildScanCandidates(candidateFiles []string, globalDelete bool, dlTasks []*events.Task) []scanCandidateMeta {
	candidates := make([]scanCandidateMeta, 0, len(candidateFiles))
	for _, fPath := range candidateFiles {
		if absPath, aErr := filepath.Abs(fPath); aErr == nil {
			fPath = absPath
		}
		var size int64
		if stat, statErr := os.Stat(fPath); statErr == nil {
			size = stat.Size()
		}
		delAfter := globalDelete
		if !delAfter && len(dlTasks) > 0 {
			delAfter = shouldDeleteAfterUploadFromTasks(fPath, dlTasks)
		}
		candidates = append(candidates, scanCandidateMeta{
			absPath: fPath, size: size, subfolderName: detectSubfolderName(fPath), deleteAfterUpload: delAfter,
		})
	}
	return candidates
}

func (m *Manager) handleDuplicateCandidate(
	cand scanCandidateMeta, target HostTarget, existingStatus, batchKey, dupAction string,
) (shouldSkip bool, prompt *DuplicateUploadPrompt) {
	if dupAction == config.DuplicateUploadAlways {
		logger.Infof("[AutoMotion] Uploading duplicate (policy=upload) for %s -> %s (%s)", cand.absPath, target.Host, target.AccountTitle)
		return false, nil
	}
	if dupAction == config.DuplicateUploadSkip {
		logger.Infof("[AutoMotion] Skipping duplicate upload (policy=skip) for %s -> %s (%s)", cand.absPath, target.Host, target.AccountTitle)
		return true, nil
	}
	logger.Infof("[AutoMotion] Duplicate upload detected for %s -> %s (%s); awaiting user action", cand.absPath, target.Host, target.AccountTitle)
	return true, m.recordDuplicatePrompt(cand, target, existingStatus, batchKey)
}

func (m *Manager) queueScanCandidates(candidates []scanCandidateMeta, activeTargets []HostTarget, defaultAccByHost map[string]string) ([]*AutoUploadTask, []*DuplicateUploadPrompt) {
	queued := make([]*AutoUploadTask, 0, len(candidates)*len(activeTargets))
	var duplicates []*DuplicateUploadPrompt
	seenBatch := make(map[string]bool)
	dupAction := config.GetDuplicateUploadAction()
	m.tasksMu.Lock()
	defer m.tasksMu.Unlock()
	for fIdx, cand := range candidates {
		normPath := normalizeComparePath(cand.absPath)
		for tIdx, target := range activeTargets {
			if !MatchesExtension(cand.absPath, target.Extensions) {
				continue
			}
			cleanHost := strings.ToLower(strings.TrimSpace(target.Host))
			cleanAcc := strings.ToLower(strings.TrimSpace(resolveDefaultAccountTitleFromMap(cleanHost, target.AccountTitle, defaultAccByHost)))
			batchKey := normPath + "\x00" + cleanHost + "\x00" + cleanAcc
			if seenBatch[batchKey] {
				continue
			}
			if isDup, existingStatus := m.findDuplicateStatusLocked(cand.absPath, target.Host, target.AccountTitle, defaultAccByHost); isDup {
				skip, p := m.handleDuplicateCandidate(cand, target, existingStatus, batchKey, dupAction)
				if p != nil {
					duplicates = append(duplicates, p)
				}
				if skip {
					continue
				}
			}
			seenBatch[batchKey] = true
			queued = append(queued, createQueuedTask(cand.absPath, cand.size, fIdx, tIdx, target, cand.subfolderName, cand.deleteAfterUpload))
		}
	}
	m.prependTasksLocked(queued)
	m.pruneFinishedTasksLocked()
	return queued, duplicates
}

func (m *Manager) prependTasksLocked(queued []*AutoUploadTask) {
	if len(queued) == 0 {
		return
	}
	prepended := make([]*AutoUploadTask, len(queued)+len(m.tasks))
	for i, task := range queued {
		prepended[len(queued)-1-i] = task
	}
	copy(prepended[len(queued):], m.tasks)
	m.tasks = prepended
}

func (m *Manager) dispatchQueuedTasks(queued []*AutoUploadTask) {
	for _, task := range queued {
		m.saveTask(task)
		m.broadcast(EventTaskQueued, task.SnapshotPtr())
	}
	for _, task := range queued {
		m.enqueueTask(task)
	}
}
