package api

import (
	"context"
	"fmt"
	"strings"
	"time"

	copy2 "uploaderplus/internal/copy"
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
	}
	return copy2.NormalizeCopyFolderRequest(req)
}

func handleHostCopyFolderCancel(c *sockr.Ctx) {
	taskID := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "task_id"))
	if taskID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "task_id is required"})
		return
	}
	if val, ok := activeUploads.Load(taskID); ok {
		if task, ok := val.(*HostUploadTask); ok && task.Cancel != nil {
			task.Cancel()
			c.Write(sockr.Msg{"status": "ok", "task_id": taskID, "message": "Folder sync cancellation requested"})
			return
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

	taskID := fmt.Sprintf("copyfolder_%d_%s", time.Now().UnixNano(), req.SrcFolderName)
	virtualPath := fmt.Sprintf("[%s -> %s] %s/", req.SrcHostname, req.DstHostname, req.SrcFolderName)
	ctx, cancel := context.WithCancel(context.Background())

	modeLabel := "Folder Sync"
	switch req.Mode {
	case copy2.SyncModeCopy:
		modeLabel = "Folder Copy"
	case copy2.SyncModeMove:
		modeLabel = "Folder Move"
	}

	task := &HostUploadTask{
		ID:           taskID,
		Hostname:     req.DstHostname,
		AccountTitle: req.DstTitle,
		Name:         fmt.Sprintf("%s (%s)", req.SrcFolderName, modeLabel),
		FilePath:     virtualPath,
		FolderID:     req.DstFolderID,
		Status:       "UPLOADING",
		CreatedAt:    time.Now(),
		UpdatedAt:    time.Now(),
		Cancel:       cancel,
	}
	activeUploads.Store(taskID, task)
	saveHostUploadTask(task)

	c.Write(sockr.Msg{
		"status":       "ok",
		"task_id":      taskID,
		"mode":         req.Mode,
		"compare_mode": req.CompareMode,
		"delete_mode":  req.DeleteMode,
		"transfers":    req.Transfers,
		"message":      fmt.Sprintf("Started rclone-style %s of %q (%s -> %s, %d workers)", req.Mode, req.SrcFolderName, req.SrcHostname, req.DstHostname, req.Transfers),
	})

	go func() {
		defer cancel()

		var lastEmit time.Time
		summary, err := copy2.CopyOrSyncFolderBetweenHosts(ctx, req, func(p copy2.FolderSyncProgress) {
			task.Percent = p.Percent
			task.Uploaded = p.BytesTransferred
			task.Total = p.TotalBytes
			task.Speed = p.SpeedBps
			task.UpdatedAt = time.Now()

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
			c.BroadcastEvent("host/upload-progress", sockr.Msg{
				"event":         "host/upload-progress",
				"upload_id":     taskID,
				"hostname":      req.DstHostname,
				"account_title": req.DstTitle,
				"filePath":      virtualPath,
				"file_name":     fmt.Sprintf("%s (%d/%d files · %s)", req.SrcFolderName, p.CompletedFiles+p.UpdatedFiles+p.SkippedFiles, p.TotalFiles, p.Phase),
				"uploaded":      p.BytesTransferred,
				"total":         p.TotalBytes,
				"speed":         p.SpeedBps,
				"percent":       p.Percent,
				"status":        "UPLOADING",
			})
		})

		if err != nil {
			if ctx.Err() != nil {
				task.Status = "PAUSED"
				task.Error = "Canceled by user"
				task.Speed = 0
				task.UpdatedAt = time.Now()
				saveHostUploadTask(task)
				c.BroadcastEvent("host/upload-cancelled", sockr.Msg{
					"event":     "host/upload-cancelled",
					"upload_id": taskID,
					"hostname":  req.DstHostname,
					"filePath":  virtualPath,
				})
				c.BroadcastEvent("host/copyfolder", sockr.Msg{
					"status":       "error",
					"canceled":     true,
					"task_id":      taskID,
					"src_hostname": req.SrcHostname,
					"dst_hostname": req.DstHostname,
					"folder_name":  req.SrcFolderName,
					"summary":      summary,
					"message":      "Folder sync canceled",
				})
				return
			}

			logger.Errorf("[Host] handleHostCopyFolder failed: %v", err)
			task.Status = "FAILED"
			task.Error = err.Error()
			task.Speed = 0
			task.UpdatedAt = time.Now()
			saveHostUploadTask(task)

			c.BroadcastEvent("host/upload-error", sockr.Msg{
				"event":     "host/upload-error",
				"upload_id": taskID,
				"hostname":  req.DstHostname,
				"filePath":  virtualPath,
				"message":   err.Error(),
			})
			c.BroadcastEvent("host/copyfolder", sockr.Msg{
				"status":       "error",
				"task_id":      taskID,
				"src_hostname": req.SrcHostname,
				"dst_hostname": req.DstHostname,
				"folder_name":  req.SrcFolderName,
				"summary":      summary,
				"message":      err.Error(),
			})
			return
		}

		task.Status = "COMPLETED"
		task.Percent = 100
		task.Speed = 0
		if summary != nil {
			task.Total = summary.TotalBytes
			task.Uploaded = summary.BytesTransferred
		}
		task.UpdatedAt = time.Now()
		task.Result = summary
		saveHostUploadTask(task)

		msg := fmt.Sprintf("Completed %s %q: %d copied, %d updated, %d skipped, %d deleted, %d failed",
			req.Mode, req.SrcFolderName, summary.CompletedFiles, summary.UpdatedFiles,
			summary.SkippedFiles, summary.DeletedFiles, summary.FailedFiles)
		if summary.DeleteSkippedReason != "" {
			msg += " (" + summary.DeleteSkippedReason + ")"
		}

		c.BroadcastEvent("host/upload-complete", sockr.Msg{
			"event":     "host/upload-complete",
			"upload_id": taskID,
			"hostname":  req.DstHostname,
			"filePath":  virtualPath,
			"result":    summary,
		})
		c.BroadcastEvent("host/copyfolder", sockr.Msg{
			"status":       "ok",
			"task_id":      taskID,
			"src_hostname": req.SrcHostname,
			"dst_hostname": req.DstHostname,
			"folder_name":  req.SrcFolderName,
			"summary":      summary,
			"message":      msg,
		})
	}()
}
