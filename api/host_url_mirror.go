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

type hostURLUploadParams struct {
	sourceURL  string
	hostname   string
	title      string
	folderID   string
	folderName string
	fileName   string
	uploadID   string
}

func handleHostURLUpload(c *sockr.Ctx) {
	p, ok := parseHostURLUploadParams(c)
	if !ok {
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	task := newHostURLUploadTask(p, cancel)
	activeUploads.Store(p.uploadID, task)
	saveHostUploadTask(task)
	ackHostURLUploadStart(c, p, task)
	go runHostURLUpload(c, ctx, cancel, task, p)
}

func parseHostURLUploadParams(c *sockr.Ctx) (hostURLUploadParams, bool) {
	p := hostURLUploadParams{
		sourceURL:  firstNonEmptyPayload(c, "source_url", "url"),
		hostname:   firstNonEmptyPayload(c, "hostname", "dst_hostname"),
		title:      firstNonEmptyPayload(c, "title", "dst_title"),
		folderID:   resolveFolderParam(c),
		folderName: strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "folder_name")),
		fileName:   strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "file_name")),
		uploadID:   strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "upload_id")),
	}
	if p.folderID == "" {
		p.folderID = strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_folder_id"))
	}
	if p.sourceURL == "" || p.hostname == "" {
		c.Write(sockr.Msg{"status": "error", "message": "source_url and hostname are required"})
		return p, false
	}
	if !strings.HasPrefix(p.sourceURL, "http://") && !strings.HasPrefix(p.sourceURL, "https://") {
		c.Write(sockr.Msg{"status": "error", "message": "source_url must start with http:// or https://"})
		return p, false
	}
	if p.fileName == "" {
		p.fileName = copy2.InferFileNameFromURL(p.sourceURL, "")
	}
	if p.uploadID == "" {
		p.uploadID = fmt.Sprintf("url_%d_%s", time.Now().UnixNano(), p.fileName)
	}
	return p, true
}

func firstNonEmptyPayload(c *sockr.Ctx, keys ...string) string {
	for _, k := range keys {
		if v := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, k)); v != "" {
			return v
		}
	}
	return ""
}

func newHostURLUploadTask(p hostURLUploadParams, cancel context.CancelFunc) *HostUploadTask {
	now := time.Now()
	return &HostUploadTask{
		ID:           p.uploadID,
		Hostname:     p.hostname,
		AccountTitle: p.title,
		Name:         p.fileName,
		FilePath:     p.sourceURL,
		FolderID:     p.folderID,
		FolderName:   p.folderName,
		SrcHostname:  "url",
		Status:       "UPLOADING",
		CreatedAt:    now,
		UpdatedAt:    now,
		Cancel:       cancel,
	}
}

func ackHostURLUploadStart(c *sockr.Ctx, p hostURLUploadParams, task *HostUploadTask) {
	c.Write(sockr.Msg{
		"status":    "ok",
		"upload_id": p.uploadID,
		"file_name": p.fileName,
		"zero_disk": copy2.SupportsZeroDiskStreamUpload(p.hostname),
		"message":   fmt.Sprintf("Direct URL stream to %s initiated", p.hostname),
	})
	msg := buildHostURLProgressMsg(p, 0, 0, 0, 0)
	msg["createdAt"] = task.CreatedAt.Format(time.RFC3339)
	c.BroadcastEvent("host/upload-progress", msg)
	broadcastUploadTaskProgressThrottled(0)
}

func buildHostURLProgressMsg(p hostURLUploadParams, uploaded, total int64, speed, percent float64) sockr.Msg {
	return sockr.Msg{
		"event":         "host/upload-progress",
		"upload_id":     p.uploadID,
		"hostname":      p.hostname,
		"account_title": p.title,
		"folder_id":     p.folderID,
		"folder_name":   p.folderName,
		"src_hostname":  "url",
		"filePath":      p.sourceURL,
		"file_name":     p.fileName,
		"uploaded":      uploaded,
		"total":         total,
		"speed":         speed,
		"percent":       percent,
		"status":        "UPLOADING",
	}
}

func runHostURLUpload(c *sockr.Ctx, ctx context.Context, cancel context.CancelFunc, task *HostUploadTask, p hostURLUploadParams) {
	defer crashguard.Recover("host-url-mirror")
	defer cancel()

	req := copy2.URLMirrorRequest{
		SourceURL:   p.sourceURL,
		FileName:    p.fileName,
		DstHostname: p.hostname,
		DstTitle:    p.title,
		DstFolderID: p.folderID,
	}
	res, err := copy2.StreamURLToCloud(ctx, req, newHostURLProgressCb(c, task, p))
	if err != nil {
		handleHostURLUploadError(c, ctx, task, p, err)
		return
	}
	completeHostURLUpload(c, task, p, res)
}

func newHostURLProgressCb(c *sockr.Ctx, task *HostUploadTask, p hostURLUploadParams) func(int64, int64, float64, float64) {
	var lastBroadcast time.Time
	return func(uploaded, total int64, speed, percent float64) {
		task.UpdateProgress(uploaded, total, speed, percent)
		broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)

		now := time.Now()
		if percent < 100 && now.Sub(lastBroadcast) < 1500*time.Millisecond {
			return
		}
		lastBroadcast = now
		c.BroadcastEvent("host/upload-progress", buildHostURLProgressMsg(p, uploaded, total, speed, percent))
	}
}

func handleHostURLUploadError(c *sockr.Ctx, ctx context.Context, task *HostUploadTask, p hostURLUploadParams, err error) {
	if errors.Is(err, context.Canceled) || ctx.Err() != nil {
		logger.Infof("[Host] URL upload canceled by user: %s (%s)", p.fileName, p.hostname)
		task.MarkCancelled()
		saveHostUploadTask(task)
		broadcastUploadTaskProgressThrottled(0)
		c.BroadcastEvent("host/upload-cancelled", sockr.Msg{
			"event": "host/upload-cancelled", "upload_id": p.uploadID,
			"hostname": p.hostname, "filePath": p.sourceURL, "message": "Canceled by user",
		})
		return
	}
	logger.Errorf("[Host] handleHostURLUpload failed: %v", err)
	task.MarkFailed(err.Error())
	saveHostUploadTask(task)
	broadcastUploadTaskProgressThrottled(0)
	c.BroadcastEvent("host/upload-error", sockr.Msg{
		"event": "host/upload-error", "upload_id": p.uploadID,
		"hostname": p.hostname, "filePath": p.sourceURL, "message": err.Error(),
	})
}

func completeHostURLUpload(c *sockr.Ctx, task *HostUploadTask, p hostURLUploadParams, res any) {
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
		"upload_id": p.uploadID,
		"hostname":  p.hostname,
		"filePath":  p.sourceURL,
		"result":    res,
	})
}
