package automotion

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/uploadqueue"
	"uploaderplus/pkg/logger"
)

func (m *Manager) createUploadProgressCallback(task *AutoUploadTask, runGen uint64) host_regiester.HostUploadProgressFunc {
	var lastBroadcast time.Time
	return func(uploaded, total int64, speed, percent float64) {
		task.mu.Lock()
		if task.deleted || task.runGen != runGen {
			task.mu.Unlock()
			return
		}
		task.Uploaded = uploaded
		task.Total = total
		task.Speed = speed
		task.Percent = percent
		task.mu.Unlock()

		now := time.Now()
		if percent < 100 && now.Sub(lastBroadcast) < 1500*time.Millisecond {
			return
		}
		lastBroadcast = now

		m.broadcast(EventTaskProgress, task.SnapshotPtr())
	}
}

func (m *Manager) completeUploadTask(task *AutoUploadTask, runGen uint64, uploadResult any) {
	now := time.Now()
	task.mu.Lock()
	if task.deleted || task.runGen != runGen {
		task.mu.Unlock()
		return
	}
	task.CompletedAt = &now
	task.Status = StatusCompleted
	task.Percent = 100.0
	task.Speed = 0

	if resMap, ok := uploadResult.(map[string]any); ok {
		if url, ok := resMap["url"].(string); ok {
			task.VideoURL = url
		}
		if code, ok := resMap["filecode"].(string); ok {
			task.FileCode = code
		}
	}
	snap := &AutoUploadTask{
		ID:                task.ID,
		FileName:          task.FileName,
		FilePath:          task.FilePath,
		FileSize:          task.FileSize,
		Host:              task.Host,
		AccountTitle:      task.AccountTitle,
		FolderID:          task.FolderID,
		FolderName:        task.FolderName,
		DeleteAfterUpload: task.DeleteAfterUpload,
		Status:            task.Status,
		Uploaded:          task.Uploaded,
		Total:             task.Total,
		Speed:             task.Speed,
		Percent:           task.Percent,
		VideoURL:          task.VideoURL,
		FileCode:          task.FileCode,
		Error:             task.Error,
		CreatedAt:         task.CreatedAt,
		CompletedAt:       task.CompletedAt,
	}
	task.mu.Unlock()

	m.saveTask(task)
	actionLabel := "Upload Manager"
	actionHref := "/uploder"
	if snap.VideoURL != "" {
		actionLabel = "Watch Link"
		actionHref = ""
	}
	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventUploadCompleted,
		Category:    notifications.CategoryUpload,
		Severity:    notifications.SeveritySuccess,
		Title:       snap.FileName,
		Message:     fmt.Sprintf("Successfully uploaded %s to %s.", snap.FileName, snap.Host),
		TaskID:      snap.ID,
		Host:        snap.Host,
		FileName:    snap.FileName,
		FileSize:    snap.FileSize,
		URL:         snap.VideoURL,
		ActionLabel: actionLabel,
		ActionHref:  actionHref,
	})
	m.broadcast(EventTaskCompleted, snap)
	m.broadcast(EventHostUploadComplete, map[string]any{
		"event":     EventHostUploadComplete,
		"upload_id": snap.ID,
		"hostname":  snap.Host,
		"filePath":  snap.FilePath,
		"result":    uploadResult,
	})

	if snap.DeleteAfterUpload {
		m.checkAndDeleteLocalFile(snap.FilePath)
	}
	m.pruneFinishedTasks()
}

func (m *Manager) runUploadTask(task *AutoUploadTask) {
	var runGen uint64
	defer crashguard.RecoverWithCallback("automotion-upload", func(r any, reportPath string) {
		msg := fmt.Sprintf("upload worker panicked: %v", r)
		if reportPath != "" {
			msg = fmt.Sprintf("%s (crash report: %s)", msg, reportPath)
		}
		m.failTaskIfCurrent(task, runGen, msg)
	})

	task.mu.Lock()
	if task.deleted {
		cancelFn := task.cancel
		task.ctx = nil
		task.cancel = nil
		task.mu.Unlock()
		if cancelFn != nil {
			cancelFn()
		}
		return
	}
	runGen = task.runGen
	ctx := task.ctx
	runCancel := task.cancel
	if ctx == nil {
		ctx = context.Background()
	}
	task.Status = StatusQueued
	taskID := task.ID
	taskHost := task.Host
	taskFilePath := task.FilePath
	taskFileName := task.FileName
	taskFileSize := task.FileSize
	taskAccountTitle := task.AccountTitle
	uploaded := task.Uploaded
	total := task.Total
	percent := task.Percent
	task.mu.Unlock()

	defer func() {
		var cancelToCall context.CancelFunc
		task.mu.Lock()
		if task.runGen == runGen {
			cancelToCall = task.cancel
			task.ctx = nil
			task.cancel = nil
		}
		task.mu.Unlock()
		if cancelToCall != nil {
			cancelToCall()
		} else if runCancel != nil {
			runCancel()
		}
	}()

	m.saveTask(task)
	m.broadcast(EventTaskQueued, task.SnapshotPtr())
	m.broadcast(EventHostUploadProgress, map[string]any{
		"event":     EventHostUploadProgress,
		"upload_id": taskID,
		"hostname":  taskHost,
		"filePath":  taskFilePath,
		"status":    "QUEUED",
		"uploaded":  uploaded,
		"total":     total,
		"speed":     0,
		"percent":   percent,
	})

	if err := uploadqueue.Global.Acquire(ctx); err != nil {
		if !errors.Is(err, context.Canceled) {
			logger.Errorf("[AutoMotion] Manager.runUploadTask: uploadqueue.Global.Acquire failed: %v", err)
		}
		return
	}
	defer uploadqueue.Global.Release()

	task.mu.Lock()
	if task.deleted || task.runGen != runGen || task.Status == StatusPaused || ctx.Err() != nil {
		task.mu.Unlock()
		return
	}
	task.Status = StatusUploading
	task.mu.Unlock()

	m.saveTask(task)
	m.broadcast(EventTaskStarted, task.SnapshotPtr())

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventUploadStarted,
		Category:    notifications.CategoryUpload,
		Severity:    notifications.SeverityInfo,
		Title:       taskFileName,
		Message:     fmt.Sprintf("Started uploading %s to %s (Account: %s, Size: %.2f MB).", taskFileName, taskHost, taskAccountTitle, float64(taskFileSize)/1024/1024),
		TaskID:      taskID,
		Host:        taskHost,
		FileName:    taskFileName,
		FileSize:    taskFileSize,
		ActionLabel: "Upload Manager",
		ActionHref:  "/uploder",
	})

	hostsCfg, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[AutoMotion] Manager.runUploadTask: config.GetAllHostConfig failed: %v", err)
		m.failTaskIfCurrent(task, runGen, fmt.Sprintf("failed to read host.json credentials: %v", err))
		return
	}

	attempts := buildUploadAttemptChain(task, hostsCfg)
	if len(attempts) == 0 {
		m.failTaskIfCurrent(task, runGen, fmt.Sprintf("%v: %s", ErrUnsupportedHost, taskHost))
		return
	}

	var attemptErrors []string
	var uploadResult any
	var succeeded bool

	for idx, cand := range attempts {
		handler, ok := getAutoUploadHandler(cand.Host)
		if !ok {
			attemptErrors = append(attemptErrors, fmt.Sprintf("%s (%s): %v", cand.Host, cand.AccountTitle, ErrUnsupportedHost))
			continue
		}

		if idx > 0 {
			task.mu.Lock()
			if task.deleted || task.runGen != runGen || task.Status == StatusPaused || ctx.Err() != nil {
				task.mu.Unlock()
				return
			}
			prevHost := task.Host
			prevAcc := task.AccountTitle
			task.Host = cand.Host
			task.AccountTitle = cand.AccountTitle
			task.FolderID = cand.FolderID
			task.Uploaded = 0
			task.Percent = 0
			task.Speed = 0
			task.Error = ""
			task.mu.Unlock()

			m.saveTask(task)
			m.broadcast(EventTaskStarted, task.SnapshotPtr())

			reasonLabel := "Account Rotation"
			if cand.Reason == "host_failover" {
				reasonLabel = "Backup Host Failover"
			}
			logger.Warnf("[AutoMotion] %s for %s: switching from %s (%s) -> %s (%s)",
				reasonLabel, taskFileName, prevHost, prevAcc, cand.Host, cand.AccountTitle)
			notifications.PublishAndLog(notifications.Notification{
				Type:        notifications.EventUploadStarted,
				Category:    notifications.CategoryUpload,
				Severity:    notifications.SeverityWarning,
				Title:       fmt.Sprintf("%s: %s", reasonLabel, taskFileName),
				Message:     fmt.Sprintf("Primary upload failed on %s (%s); automatically retrying on %s (%s).", prevHost, prevAcc, cand.Host, cand.AccountTitle),
				TaskID:      taskID,
				Host:        cand.Host,
				FileName:    taskFileName,
				FileSize:    taskFileSize,
				ActionLabel: "Upload Manager",
				ActionHref:  "/uploder",
			})
		}

		progressCb := m.createUploadProgressCallback(task, runGen)
		res, uploadErr := handler(ctx, m, task, hostsCfg, progressCb)
		if uploadErr == nil {
			uploadResult = res
			succeeded = true
			break
		}

		task.mu.RLock()
		stale := task.deleted || task.runGen != runGen
		curStatus := task.Status
		task.mu.RUnlock()
		if stale || curStatus == StatusPaused || errors.Is(uploadErr, context.Canceled) || ctx.Err() != nil {
			if errors.Is(uploadErr, context.Canceled) || ctx.Err() == context.Canceled {
				logger.Infof("[AutoMotion] Upload canceled by user: %s (%s)", taskFileName, cand.Host)
			}
			return
		}

		logger.Errorf("[AutoMotion] Manager.runUploadTask: attempt %d/%d (%s:%s) failed: %v",
			idx+1, len(attempts), cand.Host, cand.AccountTitle, uploadErr)
		attemptErrors = append(attemptErrors, fmt.Sprintf("%s (%s): %v", cand.Host, cand.AccountTitle, uploadErr))
	}

	if !succeeded {
		finalErr := strings.Join(attemptErrors, " | ")
		if finalErr == "" {
			finalErr = "upload failed"
		}
		m.failTaskIfCurrent(task, runGen, finalErr)
		return
	}

	m.completeUploadTask(task, runGen, uploadResult)
}

type uploadAttemptTarget struct {
	Host         string
	AccountTitle string
	FolderID     string
	Reason       string // "primary" | "account_rotation" | "host_failover"
}

func buildUploadAttemptChain(task *AutoUploadTask, hostsCfg *config.HostsConfig) []uploadAttemptTarget {
	if task == nil {
		return nil
	}
	task.mu.RLock()
	primaryHost := strings.ToLower(strings.TrimSpace(task.Host))
	primaryAcc := strings.TrimSpace(task.AccountTitle)
	primaryFolder := strings.TrimSpace(task.FolderID)
	rotateAccounts := task.RotateAccounts
	fbHost := strings.ToLower(strings.TrimSpace(task.FallbackHost))
	fbAcc := strings.TrimSpace(task.FallbackAccountTitle)
	fbFolder := strings.TrimSpace(task.FallbackFolderID)
	task.mu.RUnlock()

	if primaryHost == "" {
		return nil
	}

	seen := make(map[string]bool)
	addCandidate := func(out *[]uploadAttemptTarget, host, acc, folder, reason string) {
		h := strings.ToLower(strings.TrimSpace(host))
		a := strings.TrimSpace(acc)
		if h == "" {
			return
		}
		key := h + "::" + strings.ToLower(a)
		if seen[key] {
			return
		}
		seen[key] = true
		*out = append(*out, uploadAttemptTarget{
			Host:         h,
			AccountTitle: a,
			FolderID:     strings.TrimSpace(folder),
			Reason:       reason,
		})
	}

	var chain []uploadAttemptTarget
	addCandidate(&chain, primaryHost, primaryAcc, primaryFolder, "primary")

	// 1. Account rotation across remaining configured accounts for the same host
	if rotateAccounts && hostsCfg != nil {
		if slicePtr, err := host_regiester.GetServiceUploadsSlice(hostsCfg, primaryHost); err == nil && slicePtr != nil {
			for _, u := range *slicePtr {
				title := strings.TrimSpace(u.Title)
				if title != "" {
					addCandidate(&chain, primaryHost, title, primaryFolder, "account_rotation")
				}
			}
		}
	}

	// 2. Backup / failover host target
	if fbHost != "" {
		if fbAcc == "" && hostsCfg != nil {
			if slicePtr, err := host_regiester.GetServiceUploadsSlice(hostsCfg, fbHost); err == nil && slicePtr != nil && len(*slicePtr) > 0 {
				fbAcc = strings.TrimSpace((*slicePtr)[0].Title)
			}
		}
		addCandidate(&chain, fbHost, fbAcc, fbFolder, "host_failover")
	}

	return chain
}

func (m *Manager) failTaskIfCurrent(task *AutoUploadTask, runGen uint64, errMsg string) {
	task.mu.RLock()
	stale := task.deleted || task.runGen != runGen
	task.mu.RUnlock()
	if stale {
		return
	}
	m.failTask(task, errMsg)
}
