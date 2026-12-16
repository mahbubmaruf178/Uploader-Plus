package api

import (
	"context"
	"fmt"
	"strings"
	"time"

	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/crashguard"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

func parseCopyFolderRequest(c *sockr.Ctx) copy2.CopyFolderRequest {
	req := copy2.CopyFolderRequest{
		Mode:          strings.ToLower(strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "mode"))),
		SrcHostname:   strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "src_hostname")),
		SrcTitle:      strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "src_title")),
		SrcFolderID:   strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "src_folder_id")),
		SrcFolderName: strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "src_folder_name")),
		DstHostname:   strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_hostname")),
		DstTitle:      strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_title")),
		DstFolderID:   strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_folder_id")),
		SkipExisting:  sockr.PayloadAs[bool](c.Payload, "skip_existing"),
		CompareMode:   strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "compare_mode")),
		DeleteMode:    strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "delete_mode")),
		MaxDelete:     int(sockr.PayloadInt64(c.Payload, "max_delete")),
		Transfers:     int(sockr.PayloadInt64(c.Payload, "transfers")),
		Checkers:      int(sockr.PayloadInt64(c.Payload, "checkers")),
		MaxRetries:    int(sockr.PayloadInt64(c.Payload, "max_retries")),
		DryRun:        sockr.PayloadAs[bool](c.Payload, "dry_run"),
		MinSize:       sockr.PayloadInt64(c.Payload, "min_size"),
		MaxSize:       sockr.PayloadInt64(c.Payload, "max_size"),
		CreateEmpty:   sockr.PayloadAs[bool](c.Payload, "create_empty_dirs"),
	}
	if c.Payload != nil && c.Payload.Data != nil {
		req.IncludeGlobs = extractStringSlice(c.Payload.Data["include_globs"])
		req.ExcludeGlobs = extractStringSlice(c.Payload.Data["exclude_globs"])
		if _, hasRetries := c.Payload.Data["max_retries"]; hasRetries && req.MaxRetries == 0 {
			req.DisableRetries = true
		}
	}
	return copy2.NormalizeCopyFolderRequest(req)
}

const maxStoredSyncSummaryErrors = 20

// compactFolderSyncSummary returns a lightweight copy of FolderSyncSummary suitable for
// in-memory retention and SQLite persistence: drops the large PlannedActions slice while
// keeping all summary counts and at most the first maxStoredSyncSummaryErrors errors.
func compactFolderSyncSummary(summary *copy2.FolderSyncSummary) *copy2.FolderSyncSummary {
	if summary == nil {
		return nil
	}
	cp := *summary
	cp.PlannedActions = nil
	if len(cp.Errors) > maxStoredSyncSummaryErrors {
		errs := make([]string, maxStoredSyncSummaryErrors)
		copy(errs, cp.Errors[:maxStoredSyncSummaryErrors])
		cp.Errors = errs
	} else if len(cp.Errors) > 0 {
		errs := make([]string, len(cp.Errors))
		copy(errs, cp.Errors)
		cp.Errors = errs
	}
	return &cp
}

func handleHostCopyFolderCancel(c *sockr.Ctx) {
	taskID := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "task_id"))
	if taskID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "task_id is required"})
		return
	}
	if val, ok := activeUploads.Load(taskID); ok {
		if task, ok := val.(*HostUploadTask); ok && task != nil {
			task.mu.RLock()
			cancelFn := task.Cancel
			task.mu.RUnlock()
			if cancelFn != nil {
				cancelFn()
				c.Write(sockr.Msg{"status": "ok", "task_id": taskID, "message": "Folder sync cancellation requested"})
				return
			}
		}
	}
	c.Write(sockr.Msg{"status": "error", "message": "active folder sync task not found"})
}

func handleHostCopyFolder(c *sockr.Ctx) {
	req := parseCopyFolderRequest(c)

	if req.SrcHostname == "" || req.DstHostname == "" {
		c.Write(sockr.Msg{"status": "error", "message": "src_hostname and dst_hostname are required"})
		return
	}

	// Dry-Run Preview: compute the full rclone dual-tree diff plan and return immediately without mutating anything.
	if req.DryRun {
		ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
		defer cancel()

		summary, err := copy2.CopyOrSyncFolderBetweenHosts(ctx, req, nil)
		if err != nil {
			logger.Errorf("[Host] handleHostCopyFolder dry-run failed: %v", err)
			c.Write(sockr.Msg{"status": "error", "dry_run": true, "message": err.Error()})
			return
		}
		c.Write(sockr.Msg{
			"status":  "ok",
			"dry_run": true,
			"summary": summary,
			"message": fmt.Sprintf("Dry-run plan: %d copy, %d update, %d skip, %d delete",
				summary.ToCopyCount, summary.ToUpdateCount, summary.SkippedFiles, summary.ToDeleteCount),
		})
		return
	}

	dstFolderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_folder_name"))
	taskID := fmt.Sprintf("copyfolder_%d_%s", time.Now().UnixNano(), req.SrcFolderName)

	srcLabel := req.SrcHostname
	if req.SrcTitle != "" && !strings.EqualFold(req.SrcTitle, req.SrcHostname) {
		srcLabel = fmt.Sprintf("%s (%s)", req.SrcHostname, req.SrcTitle)
	}
	dstLabel := req.DstHostname
	if req.DstTitle != "" && !strings.EqualFold(req.DstTitle, req.DstHostname) {
		dstLabel = fmt.Sprintf("%s (%s)", req.DstHostname, req.DstTitle)
	}
	srcFolderDisplay := strings.TrimSpace(req.SrcFolderName)
	if srcFolderDisplay == "" {
		srcFolderDisplay = strings.TrimSpace(req.SrcFolderID)
	}
	if srcFolderDisplay == "" {
		srcFolderDisplay = "Root"
	}
	dstFolderDisplay := dstFolderName
	if dstFolderDisplay == "" {
		dstFolderDisplay = strings.TrimSpace(req.DstFolderID)
	}
	if dstFolderDisplay == "" {
		dstFolderDisplay = "Root"
	}

	modeLabel := "Folder Sync"
	switch req.Mode {
	case copy2.SyncModeCopy:
		modeLabel = "Folder Copy"
	case copy2.SyncModeMove:
		modeLabel = "Folder Move"
	}
	virtualPath := fmt.Sprintf("[%s] %s / %s ➔ %s / %s", modeLabel, srcLabel, srcFolderDisplay, dstLabel, dstFolderDisplay)
	ctx, cancel := context.WithCancel(context.Background())

	task := &HostUploadTask{
		ID:            taskID,
		Hostname:      req.DstHostname,
		AccountTitle:  req.DstTitle,
		Name:          fmt.Sprintf("%s (%s)", srcFolderDisplay, modeLabel),
		FilePath:      virtualPath,
		FolderID:      req.DstFolderID,
		FolderName:    dstFolderName,
		SrcHostname:   req.SrcHostname,
		SrcTitle:      req.SrcTitle,
		SrcFolderName: srcFolderDisplay,
		Status:        "UPLOADING",
		CreatedAt:     time.Now(),
		UpdatedAt:     time.Now(),
		Ctx:           ctx,
		Cancel:        cancel,
	}
	activeUploads.Store(taskID, task)
	saveHostUploadTask(task)

	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       taskID,
		"hostname":        req.DstHostname,
		"account_title":   req.DstTitle,
		"folder_id":       req.DstFolderID,
		"folder_name":     dstFolderName,
		"src_hostname":    req.SrcHostname,
		"src_title":       req.SrcTitle,
		"src_folder_name": srcFolderDisplay,
		"filePath":        virtualPath,
		"file_name":       task.Name,
		"uploaded":        int64(0),
		"total":           int64(0),
		"speed":           float64(0),
		"percent":         float64(0),
		"status":          "UPLOADING",
		"createdAt":       task.CreatedAt.Format(time.RFC3339),
	})
	broadcastUploadTaskProgressThrottled(0)

	c.Write(sockr.Msg{
		"status":       "ok",
		"started":      true,
		"task_id":      taskID,
		"mode":         req.Mode,
		"compare_mode": req.CompareMode,
		"delete_mode":  req.DeleteMode,
		"transfers":    req.Transfers,
		"message":      fmt.Sprintf("Started folder %s of %q (%s -> %s, %d workers)", req.Mode, req.SrcFolderName, req.SrcHostname, req.DstHostname, req.Transfers),
	})

	go func() {
		defer crashguard.Recover("host-copy-folder")
		defer func() {
			cancel()
			task.mu.Lock()
			task.Ctx = nil
			task.Cancel = nil
			task.mu.Unlock()
		}()

		var lastEmit time.Time
		summary, err := copy2.CopyOrSyncFolderBetweenHosts(ctx, req, func(p copy2.FolderSyncProgress) {
			task.UpdateProgress(p.BytesTransferred, p.TotalBytes, p.SpeedBps, p.Percent)
			broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)

			now := time.Now()
			if p.Phase == "transferring" && p.Percent < 100 && now.Sub(lastEmit) < 400*time.Millisecond {
				return
			}
			lastEmit = now

			c.BroadcastEvent("host/copyfolder-progress", sockr.Msg{
				"event":             "host/copyfolder-progress",
				"task_id":           taskID,
				"mode":              req.Mode,
				"phase":             p.Phase,
				"src_hostname":      req.SrcHostname,
				"dst_hostname":      req.DstHostname,
				"folder_name":       req.SrcFolderName,
				"current_folder":    p.CurrentFolder,
				"current_file":      p.CurrentFile,
				"active_transfers":  p.ActiveTransfers,
				"checked_files":     p.CheckedFiles,
				"total_files":       p.TotalFiles,
				"completed_files":   p.CompletedFiles,
				"updated_files":     p.UpdatedFiles,
				"skipped_files":     p.SkippedFiles,
				"deleted_files":     p.DeletedFiles,
				"failed_files":      p.FailedFiles,
				"bytes_transferred": p.BytesTransferred,
				"total_bytes":       p.TotalBytes,
				"speed_bps":         p.SpeedBps,
				"percent":           p.Percent,
			})
			broadcastHostEvent("host/upload-progress", sockr.Msg{
				"event":           "host/upload-progress",
				"upload_id":       taskID,
				"hostname":        req.DstHostname,
				"account_title":   req.DstTitle,
				"folder_id":       req.DstFolderID,
				"folder_name":     dstFolderName,
				"src_hostname":    req.SrcHostname,
				"src_title":       req.SrcTitle,
				"src_folder_name": srcFolderDisplay,
				"filePath":        virtualPath,
				"file_name":       fmt.Sprintf("%s (%d/%d files · %s)", req.SrcFolderName, p.CompletedFiles+p.UpdatedFiles+p.SkippedFiles, p.TotalFiles, p.Phase),
				"uploaded":        p.BytesTransferred,
				"total":           p.TotalBytes,
				"speed":           p.SpeedBps,
				"percent":         p.Percent,
				"status":          "UPLOADING",
			})
		})

		compactSummary := compactFolderSyncSummary(summary)

		if err != nil {
			if ctx.Err() != nil {
				_, cancelFn, _, _, _, _ := task.MarkPaused("Canceled by user")
				if cancelFn != nil {
					cancelFn()
				}
				saveHostUploadTask(task)
				broadcastUploadTaskProgressThrottled(0)
				broadcastHostEvent("host/upload-cancelled", sockr.Msg{
					"event":     "host/upload-cancelled",
					"upload_id": taskID,
					"hostname":  req.DstHostname,
					"filePath":  virtualPath,
				})
				c.BroadcastEvent("host/copyfolder", sockr.Msg{
					"status":       "error",
					"completed":    true,
					"canceled":     true,
					"task_id":      taskID,
					"src_hostname": req.SrcHostname,
					"dst_hostname": req.DstHostname,
					"folder_name":  req.SrcFolderName,
					"summary":      compactSummary,
					"message":      "Folder sync canceled",
				})
				return
			}

			logger.Errorf("[Host] handleHostCopyFolder failed: %v", err)
			task.MarkFailed(err.Error())
			saveHostUploadTask(task)
			pruneFinishedHostUploads()
			broadcastUploadTaskProgressThrottled(0)

			broadcastHostEvent("host/upload-error", sockr.Msg{
				"event":     "host/upload-error",
				"upload_id": taskID,
				"hostname":  req.DstHostname,
				"filePath":  virtualPath,
				"message":   err.Error(),
			})
			c.BroadcastEvent("host/copyfolder", sockr.Msg{
				"status":       "error",
				"completed":    true,
				"task_id":      taskID,
				"src_hostname": req.SrcHostname,
				"dst_hostname": req.DstHostname,
				"folder_name":  req.SrcFolderName,
				"summary":      compactSummary,
				"message":      err.Error(),
			})
			return
		}

		if compactSummary != nil {
			task.UpdateProgress(compactSummary.BytesTransferred, compactSummary.TotalBytes, 0, 100)
		}
		task.MarkCompleted(compactSummary)
		saveHostUploadTask(task)
		pruneFinishedHostUploads()
		broadcastUploadTaskProgressThrottled(0)

		msg := fmt.Sprintf("Completed %s %q: %d copied, %d updated, %d skipped, %d deleted, %d failed",
			req.Mode, req.SrcFolderName, summary.CompletedFiles, summary.UpdatedFiles,
			summary.SkippedFiles, summary.DeletedFiles, summary.FailedFiles)
		if summary.DeleteSkippedReason != "" {
			msg += " (" + summary.DeleteSkippedReason + ")"
		}

		broadcastHostEvent("host/upload-complete", sockr.Msg{
			"event":     "host/upload-complete",
			"upload_id": taskID,
			"hostname":  req.DstHostname,
			"filePath":  virtualPath,
			"result":    compactSummary,
		})
		c.BroadcastEvent("host/copyfolder", sockr.Msg{
			"status":       "ok",
			"completed":    true,
			"task_id":      taskID,
			"src_hostname": req.SrcHostname,
			"dst_hostname": req.DstHostname,
			"folder_name":  req.SrcFolderName,
			"summary":      compactSummary,
			"message":      msg,
		})
	}()
}
