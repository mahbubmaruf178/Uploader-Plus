package api

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/crashguard"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

func handleHostURLUpload(c *sockr.Ctx) {
	sourceURL := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "source_url"))
	if sourceURL == "" {
		sourceURL = strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "url"))
	}
	hostname := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "hostname"))
	if hostname == "" {
		hostname = strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_hostname"))
	}
	title := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))
	if title == "" {
		title = strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_title"))
	}
	folderID := resolveFolderParam(c)
	if folderID == "" {
		folderID = strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_folder_id"))
	}
	folderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "folder_name"))
	fileName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "file_name"))
	uploadID := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "upload_id"))

	if sourceURL == "" || hostname == "" {
		c.Write(sockr.Msg{"status": "error", "message": "source_url and hostname are required"})
		return
	}
	if !strings.HasPrefix(sourceURL, "http://") && !strings.HasPrefix(sourceURL, "https://") {
		c.Write(sockr.Msg{"status": "error", "message": "source_url must start with http:// or https://"})
		return
	}

	if fileName == "" {
		fileName = copy2.InferFileNameFromURL(sourceURL, "")
	}
	if uploadID == "" {
		uploadID = fmt.Sprintf("url_%d_%s", time.Now().UnixNano(), fileName)
	}

	zeroDisk := copy2.SupportsZeroDiskStreamUpload(hostname)
	ctx, cancel := context.WithCancel(context.Background())

	task := &HostUploadTask{
		ID:           uploadID,
		Hostname:     hostname,
		AccountTitle: title,
		Name:         fileName,
		FilePath:     sourceURL,
		FolderID:     folderID,
		FolderName:   folderName,
		SrcHostname:  "url",
		Status:       "UPLOADING",
		Uploaded:     0,
		Total:        0,
		Speed:        0,
		Percent:      0,
		CreatedAt:    time.Now(),
		UpdatedAt:    time.Now(),
		Cancel:       cancel,
	}
	activeUploads.Store(uploadID, task)
	saveHostUploadTask(task)

	c.Write(sockr.Msg{
		"status":    "ok",
		"upload_id": uploadID,
		"file_name": fileName,
		"zero_disk": zeroDisk,
		"message":   fmt.Sprintf("Direct URL stream to %s initiated", hostname),
	})

	c.BroadcastEvent("host/upload-progress", sockr.Msg{
		"event":         "host/upload-progress",
		"upload_id":     uploadID,
		"hostname":      hostname,
		"account_title": title,
		"folder_id":     folderID,
		"folder_name":   folderName,
		"src_hostname":  "url",
		"filePath":      sourceURL,
		"file_name":     fileName,
		"uploaded":      int64(0),
		"total":         int64(0),
		"speed":         float64(0),
		"percent":       float64(0),
		"status":        "UPLOADING",
		"createdAt":     task.CreatedAt.Format(time.RFC3339),
	})
	broadcastUploadTaskProgressThrottled(0)

	req := copy2.URLMirrorRequest{
		SourceURL:   sourceURL,
		FileName:    fileName,
		DstHostname: hostname,
		DstTitle:    title,
		DstFolderID: folderID,
	}

	go func() {
		defer crashguard.Recover("host-url-mirror")
		defer cancel()
		var lastBroadcast time.Time

		res, err := copy2.StreamURLToCloud(ctx, req, func(uploaded, total int64, speed, percent float64) {
			task.UpdateProgress(uploaded, total, speed, percent)
			broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)

			now := time.Now()
			if percent < 100 && now.Sub(lastBroadcast) < 1500*time.Millisecond {
				return
			}
			lastBroadcast = now

			c.BroadcastEvent("host/upload-progress", sockr.Msg{
				"event":         "host/upload-progress",
				"upload_id":     uploadID,
				"hostname":      hostname,
				"account_title": title,
				"folder_id":     folderID,
				"folder_name":   folderName,
				"src_hostname":  "url",
				"filePath":      sourceURL,
				"file_name":     fileName,
				"uploaded":      uploaded,
				"total":         total,
				"speed":         speed,
				"percent":       percent,
				"status":        "UPLOADING",
			})
		})

		if err != nil {
			if errors.Is(err, context.Canceled) || ctx.Err() != nil {
				logger.Infof("[Host] URL upload canceled by user: %s (%s)", fileName, hostname)
				task.MarkCancelled()
				saveHostUploadTask(task)
				broadcastUploadTaskProgressThrottled(0)
				c.BroadcastEvent("host/upload-cancelled", sockr.Msg{
					"event":     "host/upload-cancelled",
					"upload_id": uploadID,
					"hostname":  hostname,
					"filePath":  sourceURL,
					"message":   "Canceled by user",
				})
				return
			}
			logger.Errorf("[Host] handleHostURLUpload failed: %v", err)
			task.MarkFailed(err.Error())
			saveHostUploadTask(task)
			broadcastUploadTaskProgressThrottled(0)
			c.BroadcastEvent("host/upload-error", sockr.Msg{
				"event":     "host/upload-error",
				"upload_id": uploadID,
				"hostname":  hostname,
				"filePath":  sourceURL,
				"message":   err.Error(),
			})
			return
		}

		completedTotal := task.MarkCompleted(res)
		if completedTotal > 0 {
			task.mu.Lock()
			task.Uploaded = completedTotal
			task.mu.Unlock()
		}
		saveHostUploadTask(task)
		broadcastUploadTaskProgressThrottled(0)

		c.BroadcastEvent("host/upload-complete", sockr.Msg{
			"event":     "host/upload-complete",
			"upload_id": uploadID,
			"hostname":  hostname,
			"filePath":  sourceURL,
			"result":    res,
		})
	}()
}
