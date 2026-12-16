package api

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/config"
	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/engine"
	"uploaderplus/internal/events"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/uploadqueue"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

func handleFolderCompareHostToLocal(
	c *sockr.Ctx,
	req copy2.CopyFileRequest,
	canonHost, destDir, srcFolderName, dstFolderName string,
	initialSize int64,
	forceRedownload bool,
) {
	if _, err := host_regiester.GetAccountConfig(canonHost, req.SrcTitle); err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	fileName := filepath.Base(strings.TrimSpace(req.FileName))
	if fileName == "" || fileName == "." || fileName == ".." {
		fileName = canonHost + "_" + req.FileID
	}
	dstPath := filepath.Join(destDir, fileName)

	if !forceRedownload {
		if fi, err := os.Stat(dstPath); err == nil && !fi.IsDir() && fi.Size() > 0 {
			c.Write(sockr.Msg{
				"status":  "exists",
				"message": fmt.Sprintf("File %q already exists in %s", fileName, destDir),
			})
			return
		}
	}

	srcLabel := canonHost
	if req.SrcTitle != "" && !strings.EqualFold(req.SrcTitle, canonHost) {
		srcLabel = fmt.Sprintf("%s (%s)", canonHost, req.SrcTitle)
	}
	srcFolderDisplay := strings.TrimSpace(srcFolderName)
	if srcFolderDisplay == "" {
		srcFolderDisplay = "Root"
	}
	dstFolderDisplay := strings.TrimSpace(dstFolderName)
	if dstFolderDisplay == "" {
		dstFolderDisplay = filepath.Base(strings.TrimSpace(destDir))
	}
	if dstFolderDisplay == "" || dstFolderDisplay == "." {
		dstFolderDisplay = "Root"
	}

	virtualPath := fmt.Sprintf("[Sync] %s / %s ➔ Local / %s", srcLabel, srcFolderDisplay, dstFolderDisplay)
	taskID := fmt.Sprintf("copy_dl_%d_%s", time.Now().UnixNano(), fileName)
	ctx, cancel := context.WithCancel(context.Background())
	now := time.Now()

	task := &HostUploadTask{
		ID:            taskID,
		Hostname:      "local",
		Name:          fileName,
		FilePath:      virtualPath,
		FolderName:    dstFolderDisplay,
		SrcHostname:   canonHost,
		SrcTitle:      req.SrcTitle,
		SrcFolderName: srcFolderDisplay,
		Status:        "QUEUED",
		Total:         initialSize,
		CreatedAt:     now,
		UpdatedAt:     now,
		Ctx:           ctx,
		Cancel:        cancel,
	}
	activeUploads.Store(taskID, task)
	saveHostUploadTask(task)

	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       taskID,
		"hostname":        "local",
		"folder_name":     dstFolderDisplay,
		"src_hostname":    canonHost,
		"src_title":       req.SrcTitle,
		"src_folder_name": srcFolderDisplay,
		"filePath":        virtualPath,
		"file_name":       fileName,
		"uploaded":        int64(0),
		"total":           initialSize,
		"speed":           float64(0),
		"percent":         float64(0),
		"status":          "QUEUED",
		"createdAt":       now.Format(time.RFC3339),
	})
	broadcastUploadTaskProgressThrottled(0)

	c.Write(sockr.Msg{
		"status":    "ok",
		"upload_id": taskID,
		"message":   fmt.Sprintf("Queued %q (%s ➔ Local) in Upload Manager", fileName, srcLabel),
	})

	copyReq := req
	copyReq.SrcHostname = canonHost
	copyReq.FileName = fileName

	go func() {
		defer crashguard.Recover("folder-compare-host-to-local")
		defer cancel()

		if err := uploadqueue.Global.Acquire(ctx); err != nil {
			if errors.Is(err, context.Canceled) || ctx.Err() == context.Canceled {
				task.MarkCancelled()
				saveHostUploadTask(task)
				broadcastHostEvent("host/upload-cancelled", sockr.Msg{
					"event":     "host/upload-cancelled",
					"upload_id": taskID,
					"hostname":  "local",
					"filePath":  virtualPath,
					"message":   "Canceled by user",
				})
				broadcastUploadTaskProgressThrottled(0)
			}
			return
		}
		defer uploadqueue.Global.Release()

		curStatus, curUploaded, curTotal, _, curPercent := task.ProgressSnapshot()
		if ctx.Err() != nil || curStatus == "PAUSED" || curStatus == "CANCELLED" {
			return
		}

		task.mu.Lock()
		task.Status = "UPLOADING"
		task.UpdatedAt = time.Now()
		task.mu.Unlock()
		saveHostUploadTask(task)

		broadcastHostEvent("host/upload-progress", sockr.Msg{
			"event":           "host/upload-progress",
			"upload_id":       taskID,
			"hostname":        "local",
			"folder_name":     dstFolderDisplay,
			"src_hostname":    canonHost,
			"src_title":       req.SrcTitle,
			"src_folder_name": srcFolderDisplay,
			"filePath":        virtualPath,
			"file_name":       fileName,
			"uploaded":        curUploaded,
			"total":           curTotal,
			"speed":           float64(0),
			"percent":         curPercent,
			"status":          "UPLOADING",
		})
		broadcastUploadTaskProgressThrottled(0)

		if mkErr := os.MkdirAll(destDir, 0o755); mkErr != nil {
			dlErr := fmt.Errorf("failed to create destination folder: %w", mkErr)
			task.MarkFailed(dlErr.Error())
			saveHostUploadTask(task)
			pruneFinishedHostUploads()
			broadcastHostEvent("host/upload-error", sockr.Msg{
				"event":     "host/upload-error",
				"upload_id": taskID,
				"hostname":  "local",
				"filePath":  virtualPath,
				"message":   dlErr.Error(),
			})
			broadcastUploadTaskProgressThrottled(0)
			notifications.PublishAndLog(notifications.Notification{
				Type:        notifications.EventDownloadFailed,
				Category:    notifications.CategoryDownload,
				Severity:    notifications.SeverityError,
				Title:       fileName,
				Message:     dlErr.Error(),
				TaskID:      taskID,
				Host:        canonHost,
				FileName:    fileName,
				FileSize:    initialSize,
				ActionLabel: "Upload Manager",
				ActionHref:  "/uploder",
			})
			return
		}

		partPath := dstPath + ".part"
		_ = os.Remove(partPath)

		var lastEmit time.Time
		progressCb := func(downloaded, total int64, speed, percent float64) {
			if total <= 0 && initialSize > 0 {
				total = initialSize
				if total > 0 && downloaded > 0 {
					percent = float64(downloaded) * 100.0 / float64(total)
					if percent > 100 {
						percent = 100
					}
				}
			}
			task.UpdateProgress(downloaded, total, speed, percent)
			broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)

			now := time.Now()
			if percent < 100 && now.Sub(lastEmit) < 1000*time.Millisecond {
				return
			}
			lastEmit = now

			broadcastHostEvent("host/upload-progress", sockr.Msg{
				"event":           "host/upload-progress",
				"upload_id":       taskID,
				"hostname":        "local",
				"folder_name":     dstFolderDisplay,
				"src_hostname":    canonHost,
				"src_title":       req.SrcTitle,
				"src_folder_name": srcFolderDisplay,
				"filePath":        virtualPath,
				"file_name":       fileName,
				"uploaded":        downloaded,
				"total":           total,
				"speed":           speed,
				"percent":         percent,
				"status":          "UPLOADING",
			})
		}

		dlErr := copy2.DownloadHostFileToPath(ctx, copyReq, partPath, progressCb)
		if dlErr == nil {
			if renameErr := os.Rename(partPath, dstPath); renameErr != nil {
				dlErr = renameErr
			}
		}

		if dlErr != nil {
			_ = os.Remove(partPath)
			if errors.Is(dlErr, context.Canceled) || ctx.Err() == context.Canceled {
				logger.Infof("[Host] Folder Compare host-to-local canceled by user: %s (%s)", fileName, canonHost)
				task.MarkCancelled()
				saveHostUploadTask(task)
				broadcastHostEvent("host/upload-cancelled", sockr.Msg{
					"event":     "host/upload-cancelled",
					"upload_id": taskID,
					"hostname":  "local",
					"filePath":  virtualPath,
					"message":   "Canceled by user",
				})
				broadcastUploadTaskProgressThrottled(0)
				return
			}

			logger.Errorf("[Host] Folder Compare host-to-local failed (%s/%s): %v", canonHost, fileName, dlErr)
			failedTotal := task.MarkFailed(dlErr.Error())
			saveHostUploadTask(task)
			pruneFinishedHostUploads()
			broadcastHostEvent("host/upload-error", sockr.Msg{
				"event":     "host/upload-error",
				"upload_id": taskID,
				"hostname":  "local",
				"filePath":  virtualPath,
				"message":   dlErr.Error(),
			})
			broadcastUploadTaskProgressThrottled(0)
			notifications.PublishAndLog(notifications.Notification{
				Type:        notifications.EventDownloadFailed,
				Category:    notifications.CategoryDownload,
				Severity:    notifications.SeverityError,
				Title:       fileName,
				Message:     dlErr.Error(),
				TaskID:      taskID,
				Host:        canonHost,
				FileName:    fileName,
				FileSize:    failedTotal,
				ActionLabel: "Upload Manager",
				ActionHref:  "/uploder",
			})
			return
		}

		finalSize := initialSize
		if fi, statErr := os.Stat(dstPath); statErr == nil && fi.Size() >= 0 {
			finalSize = fi.Size()
		}
		task.UpdateProgress(finalSize, finalSize, 0, 100)
		task.MarkCompleted(nil)
		saveHostUploadTask(task)
		pruneFinishedHostUploads()

		broadcastHostEvent("host/upload-complete", sockr.Msg{
			"event":     "host/upload-complete",
			"upload_id": taskID,
			"hostname":  "local",
			"filePath":  virtualPath,
		})
		broadcastUploadTaskProgressThrottled(0)

		notifications.PublishAndLog(notifications.Notification{
			Type:        notifications.EventDownloadCompleted,
			Category:    notifications.CategoryDownload,
			Severity:    notifications.SeveritySuccess,
			Title:       fileName,
			Message:     fmt.Sprintf("Finished downloading %s. Saved to %s.", fileName, destDir),
			TaskID:      taskID,
			Host:        canonHost,
			FileName:    fileName,
			FileSize:    finalSize,
			SavedPath:   dstPath,
			ActionLabel: "View in Files",
			ActionHref:  "/files",
		})
	}()
}

func handleHostDownloadToLocal(c *sockr.Ctx) {
	req := copy2.CopyFileRequest{
		SrcHostname: strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "hostname")),
		SrcTitle:    strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title")),
		FileID:      strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "file_id")),
		FileName:    strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "file_name")),
		DownloadURL: strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "download_url")),
	}
	if req.SrcHostname == "" || req.FileID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "hostname and file_id are required"})
		return
	}

	forceRedownload := sockr.PayloadAs[bool](c.Payload, "force")
	trackInUploader := sockr.PayloadAs[bool](c.Payload, "track_in_uploader")
	srcFolderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "src_folder_name"))
	dstFolderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_folder_name"))
	initialSize := sockr.PayloadInt64(c.Payload, "file_size")
	destDir := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dest_dir"))
	if destDir == "" {
		destDir = config.GetDownloadDir()
	}

	canonHost := host_regiester.CanonicalHostID(req.SrcHostname)

	// Folder Comparison Host -> Local transfers show progress solely in Upload Manager (never Download Manager).
	if trackInUploader {
		handleFolderCompareHostToLocal(c, req, canonHost, destDir, srcFolderName, dstFolderName, initialSize, forceRedownload)
		return
	}

	if engine.Instance == nil {
		c.Write(sockr.Msg{"status": "error", "message": "Download Manager engine is not initialized"})
		return
	}

	// Telegram (MTProto), Proton Drive (OpenPGP E2EE), and MEGA (AES-CTR E2EE) use the native Cloud download engine.
	if strings.EqualFold(canonHost, "telegram") || strings.EqualFold(canonHost, "protondrive") || strings.EqualFold(canonHost, "mega") {
		if _, err := host_regiester.GetAccountConfig(canonHost, req.SrcTitle); err != nil {
			c.Write(sockr.Msg{"status": "error", "message": err.Error()})
			return
		}
		fileName := filepath.Base(strings.TrimSpace(req.FileName))
		if fileName == "" || fileName == "." || fileName == ".." {
			fileName = canonHost + "_" + req.FileID
		}

		var label, proto string
		switch strings.ToLower(canonHost) {
		case "telegram":
			label = "Telegram"
			proto = "MTProto"
		case "protondrive":
			label = "Proton Drive"
			proto = "E2EE"
		case "mega":
			label = "MEGA"
			proto = "E2EE"
		}

		task, err := engine.Instance.CreateTaskWithConfig(
			context.Background(),
			engine.CreateTaskOpts{
				Name:       fileName,
				URL:        fmt.Sprintf("cloud://%s/%s", canonHost, req.FileID),
				DestDir:    destDir,
				EngineType: events.EngineTypeCloud,
				Connections: 1,
				Headers: map[string]string{
					"X-Cloud-Host":   canonHost,
					"X-Cloud-Title":  req.SrcTitle,
					"X-Cloud-FileID": req.FileID,
				},
				DeleteAfterUpload: false,
				ForceRedownload:   forceRedownload,
				SkipAutoUpload:    true,
			},
		)
		if err != nil {
			var existsErr *engine.ErrFileAlreadyExists
			if errors.As(err, &existsErr) {
				c.Write(sockr.Msg{
					"status":   "exists",
					"message":  existsErr.Error(),
					"existing": existsErr,
				})
				return
			}
			logger.Errorf("[Host] handleHostDownloadToLocal (%s): CreateTaskWithConfig failed: %v", canonHost, err)
			c.Write(sockr.Msg{"status": "error", "message": err.Error()})
			return
		}

		c.Write(sockr.Msg{
			"status":  "ok",
			"task":    task,
			"message": fmt.Sprintf("Queued %q from %s (%s) in Download Manager", task.Name, label, proto),
		})
		return
	}

	spec, err := copy2.ResolveAuthenticatedDownloadSpec(context.Background(), req)
	if err != nil {
		logger.Errorf("[Host] handleHostDownloadToLocal: resolve failed (%s/%s): %v", req.SrcHostname, req.FileID, err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	connections := 8
	if appCfg, cfgErr := config.GetAppConfig(); cfgErr == nil && appCfg != nil && appCfg.DefaultConnections > 0 {
		connections = appCfg.DefaultConnections
	}

	task, err := engine.Instance.CreateTaskWithConfig(
		context.Background(),
		engine.CreateTaskOpts{
			Name:              spec.FileName,
			URL:               spec.URL,
			DestDir:           destDir,
			EngineType:        events.EngineTypeHTTP,
			Connections:       connections,
			Headers:           spec.Headers,
			DeleteAfterUpload: false,
			ForceRedownload:   forceRedownload,
			SkipAutoUpload:    true,
		},
	)
	if err != nil {
		var existsErr *engine.ErrFileAlreadyExists
		if errors.As(err, &existsErr) {
			c.Write(sockr.Msg{
				"status":   "exists",
				"message":  existsErr.Error(),
				"existing": existsErr,
			})
			return
		}
		logger.Errorf("[Host] handleHostDownloadToLocal: CreateTaskWithConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	c.Write(sockr.Msg{
		"status":  "ok",
		"task":    task,
		"message": fmt.Sprintf("Queued %q in Download Manager (%d segments)", task.Name, connections),
	})
}
