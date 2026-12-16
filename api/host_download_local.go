package api

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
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

type folderCompareDownloadJob struct {
	task             *HostUploadTask
	ctx              context.Context
	cancel           context.CancelFunc
	copyReq          copy2.CopyFileRequest
	canonHost        string
	destDir          string
	dstPath          string
	fileName         string
	virtualPath      string
	srcFolderDisplay string
	dstFolderDisplay string
	initialSize      int64
}

func handleFolderCompareHostToLocal(
	c *sockr.Ctx,
	req copy2.CopyFileRequest,
	canonHost, destDir, srcFolderName, dstFolderName string,
	initialSize int64,
	forceRedownload bool,
) {
	job, ok := createFolderCompareDownloadTask(c, req, canonHost, destDir, srcFolderName, dstFolderName, initialSize, forceRedownload)
	if !ok {
		return
	}
	go runFolderCompareHostToLocal(job)
}

func validateFolderCompareTarget(
	c *sockr.Ctx,
	req copy2.CopyFileRequest,
	canonHost, destDir string,
	forceRedownload bool,
) (string, string, bool) {
	if _, err := host_regiester.GetAccountConfig(canonHost, req.SrcTitle); err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return "", "", false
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
			return "", "", false
		}
	}
	return fileName, dstPath, true
}

func buildFolderCompareDisplayLabels(
	req copy2.CopyFileRequest,
	canonHost, destDir, srcFolderName, dstFolderName string,
) (srcLabel, srcFolderDisplay, dstFolderDisplay string) {
	srcLabel = canonHost
	if req.SrcTitle != "" && !strings.EqualFold(req.SrcTitle, canonHost) {
		srcLabel = fmt.Sprintf("%s (%s)", canonHost, req.SrcTitle)
	}
	srcFolderDisplay = strings.TrimSpace(srcFolderName)
	if srcFolderDisplay == "" {
		srcFolderDisplay = "Root"
	}
	dstFolderDisplay = strings.TrimSpace(dstFolderName)
	if dstFolderDisplay == "" {
		dstFolderDisplay = filepath.Base(strings.TrimSpace(destDir))
	}
	if dstFolderDisplay == "" || dstFolderDisplay == "." {
		dstFolderDisplay = "Root"
	}
	return srcLabel, srcFolderDisplay, dstFolderDisplay
}

func newFolderCompareHostUploadTask(
	req copy2.CopyFileRequest,
	canonHost, fileName, virtualPath, srcFolderDisplay, dstFolderDisplay string,
	initialSize int64,
) (*HostUploadTask, context.Context, context.CancelFunc) {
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
	return task, ctx, cancel
}

func broadcastFolderCompareQueued(task *HostUploadTask) {
	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       task.ID,
		"hostname":        "local",
		"folder_name":     task.FolderName,
		"src_hostname":    task.SrcHostname,
		"src_title":       task.SrcTitle,
		"src_folder_name": task.SrcFolderName,
		"filePath":        task.FilePath,
		"file_name":       task.Name,
		"uploaded":        int64(0),
		"total":           task.Total,
		"speed":           float64(0),
		"percent":         float64(0),
		"status":          "QUEUED",
		"createdAt":       task.CreatedAt.Format(time.RFC3339),
	})
	broadcastUploadTaskProgressThrottled(0)
}

func buildFolderCompareJob(
	task *HostUploadTask,
	ctx context.Context,
	cancel context.CancelFunc,
	req copy2.CopyFileRequest,
	canonHost, destDir, dstPath, fileName string,
	initialSize int64,
) folderCompareDownloadJob {
	copyReq := req
	copyReq.SrcHostname = canonHost
	copyReq.FileName = fileName
	return folderCompareDownloadJob{
		task:             task,
		ctx:              ctx,
		cancel:           cancel,
		copyReq:          copyReq,
		canonHost:        canonHost,
		destDir:          destDir,
		dstPath:          dstPath,
		fileName:         fileName,
		virtualPath:      task.FilePath,
		srcFolderDisplay: task.SrcFolderName,
		dstFolderDisplay: task.FolderName,
		initialSize:      initialSize,
	}
}

func createFolderCompareDownloadTask(
	c *sockr.Ctx,
	req copy2.CopyFileRequest,
	canonHost, destDir, srcFolderName, dstFolderName string,
	initialSize int64,
	forceRedownload bool,
) (folderCompareDownloadJob, bool) {
	fileName, dstPath, ok := validateFolderCompareTarget(c, req, canonHost, destDir, forceRedownload)
	if !ok {
		return folderCompareDownloadJob{}, false
	}
	srcLabel, srcDisplay, dstDisplay := buildFolderCompareDisplayLabels(req, canonHost, destDir, srcFolderName, dstFolderName)
	virtualPath := fmt.Sprintf("[Sync] %s / %s ➔ Local / %s", srcLabel, srcDisplay, dstDisplay)
	task, ctx, cancel := newFolderCompareHostUploadTask(req, canonHost, fileName, virtualPath, srcDisplay, dstDisplay, initialSize)
	broadcastFolderCompareQueued(task)
	c.Write(sockr.Msg{
		"status":    "ok",
		"upload_id": task.ID,
		"message":   fmt.Sprintf("Queued %q (%s ➔ Local) in Upload Manager", fileName, srcLabel),
	})
	return buildFolderCompareJob(task, ctx, cancel, req, canonHost, destDir, dstPath, fileName, initialSize), true
}

func runFolderCompareHostToLocal(job folderCompareDownloadJob) {
	defer crashguard.Recover("folder-compare-host-to-local")
	defer job.cancel()

	if !acquireFolderCompareSlot(job) {
		return
	}
	defer uploadqueue.Global.Release()

	if !prepareFolderCompareDownload(job) {
		return
	}

	partPath := job.dstPath + ".part"
	_ = os.Remove(partPath)

	dlErr := copy2.DownloadHostFileToPath(job.ctx, job.copyReq, partPath, newFolderCompareProgressCb(job))
	if dlErr == nil {
		if renameErr := os.Rename(partPath, job.dstPath); renameErr != nil {
			dlErr = renameErr
		}
	}

	if dlErr != nil {
		_ = os.Remove(partPath)
		if errors.Is(dlErr, context.Canceled) || job.ctx.Err() == context.Canceled {
			cancelFolderCompareDownload(job)
			return
		}
		logger.Errorf("[Host] Folder Compare host-to-local failed (%s/%s): %v", job.canonHost, job.fileName, dlErr)
		failFolderCompareDownload(job, dlErr)
		return
	}

	completeFolderCompareDownload(job)
}

func acquireFolderCompareSlot(job folderCompareDownloadJob) bool {
	if err := uploadqueue.Global.Acquire(job.ctx); err != nil {
		if errors.Is(err, context.Canceled) || job.ctx.Err() == context.Canceled {
			job.task.MarkCancelled()
			saveHostUploadTask(job.task)
			broadcastHostEvent("host/upload-cancelled", sockr.Msg{
				"event":     "host/upload-cancelled",
				"upload_id": job.task.ID,
				"hostname":  "local",
				"filePath":  job.virtualPath,
				"message":   "Canceled by user",
			})
			broadcastUploadTaskProgressThrottled(0)
		}
		return false
	}
	return true
}

func prepareFolderCompareDownload(job folderCompareDownloadJob) bool {
	task := job.task
	curStatus, curUploaded, curTotal, _, curPercent := task.ProgressSnapshot()
	if job.ctx.Err() != nil || curStatus == "PAUSED" || curStatus == "CANCELLED" {
		return false
	}

	task.mu.Lock()
	task.Status = "UPLOADING"
	task.UpdatedAt = time.Now()
	task.mu.Unlock()
	saveHostUploadTask(task)

	broadcastHostEvent("host/upload-progress", buildFolderCompareProgressMsg(job, curUploaded, curTotal, 0, curPercent))
	broadcastUploadTaskProgressThrottled(0)

	if mkErr := os.MkdirAll(job.destDir, 0o755); mkErr != nil {
		failFolderCompareDownload(job, fmt.Errorf("failed to create destination folder: %w", mkErr))
		return false
	}
	return true
}

func buildFolderCompareProgressMsg(job folderCompareDownloadJob, uploaded, total int64, speed, percent float64) sockr.Msg {
	return sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       job.task.ID,
		"hostname":        "local",
		"folder_name":     job.dstFolderDisplay,
		"src_hostname":    job.canonHost,
		"src_title":       job.copyReq.SrcTitle,
		"src_folder_name": job.srcFolderDisplay,
		"filePath":        job.virtualPath,
		"file_name":       job.fileName,
		"uploaded":        uploaded,
		"total":           total,
		"speed":           speed,
		"percent":         percent,
		"status":          "UPLOADING",
	}
}

func newFolderCompareProgressCb(job folderCompareDownloadJob) func(downloaded, total int64, speed, percent float64) {
	var emitMu sync.Mutex
	var lastEmit time.Time
	return func(downloaded, total int64, speed, percent float64) {
		if total <= 0 && job.initialSize > 0 {
			total = job.initialSize
			if total > 0 && downloaded > 0 {
				percent = float64(downloaded) * 100.0 / float64(total)
				if percent > 100 {
					percent = 100
				}
			}
		}
		job.task.UpdateProgress(downloaded, total, speed, percent)
		broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)

		emitMu.Lock()
		now := time.Now()
		if percent < 100 && now.Sub(lastEmit) < 1000*time.Millisecond {
			emitMu.Unlock()
			return
		}
		lastEmit = now
		emitMu.Unlock()

		broadcastHostEvent("host/upload-progress", buildFolderCompareProgressMsg(job, downloaded, total, speed, percent))
	}
}

func cancelFolderCompareDownload(job folderCompareDownloadJob) {
	logger.Infof("[Host] Folder Compare host-to-local canceled by user: %s (%s)", job.fileName, job.canonHost)
	job.task.MarkCancelled()
	saveHostUploadTask(job.task)
	broadcastHostEvent("host/upload-cancelled", sockr.Msg{
		"event":     "host/upload-cancelled",
		"upload_id": job.task.ID,
		"hostname":  "local",
		"filePath":  job.virtualPath,
		"message":   "Canceled by user",
	})
	broadcastUploadTaskProgressThrottled(0)
}

func failFolderCompareDownload(job folderCompareDownloadJob, dlErr error) {
	failedTotal := job.task.MarkFailed(dlErr.Error())
	saveHostUploadTask(job.task)
	pruneFinishedHostUploads()
	broadcastHostEvent("host/upload-error", sockr.Msg{
		"event":     "host/upload-error",
		"upload_id": job.task.ID,
		"hostname":  "local",
		"filePath":  job.virtualPath,
		"message":   dlErr.Error(),
	})
	broadcastUploadTaskProgressThrottled(0)
	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventDownloadFailed,
		Category:    notifications.CategoryDownload,
		Severity:    notifications.SeverityError,
		Title:       job.fileName,
		Message:     dlErr.Error(),
		TaskID:      job.task.ID,
		Host:        job.canonHost,
		FileName:    job.fileName,
		FileSize:    failedTotal,
		ActionLabel: "Upload Manager",
		ActionHref:  "/uploder",
	})
}

func completeFolderCompareDownload(job folderCompareDownloadJob) {
	finalSize := job.initialSize
	if fi, statErr := os.Stat(job.dstPath); statErr == nil && fi.Size() >= 0 {
		finalSize = fi.Size()
	}
	job.task.UpdateProgress(finalSize, finalSize, 0, 100)
	job.task.MarkCompleted(nil)
	saveHostUploadTask(job.task)
	pruneFinishedHostUploads()

	broadcastHostEvent("host/upload-complete", sockr.Msg{
		"event":     "host/upload-complete",
		"upload_id": job.task.ID,
		"hostname":  "local",
		"filePath":  job.virtualPath,
	})
	broadcastUploadTaskProgressThrottled(0)

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventDownloadCompleted,
		Category:    notifications.CategoryDownload,
		Severity:    notifications.SeveritySuccess,
		Title:       job.fileName,
		Message:     fmt.Sprintf("Finished downloading %s. Saved to %s.", job.fileName, job.destDir),
		TaskID:      job.task.ID,
		Host:        job.canonHost,
		FileName:    job.fileName,
		FileSize:    finalSize,
		SavedPath:   job.dstPath,
		ActionLabel: "View in Files",
		ActionHref:  "/files",
	})
}

func handleHostDownloadToLocal(c *sockr.Ctx) {
	req := parseHostDownloadReq(c)
	if req.SrcHostname == "" || req.FileID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "hostname and file_id are required"})
		return
	}
	destDir := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dest_dir"))
	if destDir == "" {
		destDir = config.GetDownloadDir()
	}
	canonHost := host_regiester.CanonicalHostID(req.SrcHostname)
	forceRedownload := sockr.PayloadAs[bool](c.Payload, "force")
	if sockr.PayloadAs[bool](c.Payload, "track_in_uploader") {
		srcFolder := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "src_folder_name"))
		dstFolder := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_folder_name"))
		handleFolderCompareHostToLocal(c, req, canonHost, destDir, srcFolder, dstFolder, sockr.PayloadInt64(c.Payload, "file_size"), forceRedownload)
		return
	}
	if engine.Instance == nil {
		c.Write(sockr.Msg{"status": "error", "message": "Download Manager engine is not initialized"})
		return
	}
	if isNativeCloudDownloadHost(canonHost) {
		enqueueNativeCloudDownload(c, req, canonHost, destDir, forceRedownload)
		return
	}
	enqueueHTTPHostDownload(c, req, destDir, forceRedownload)
}

func parseHostDownloadReq(c *sockr.Ctx) copy2.CopyFileRequest {
	return copy2.CopyFileRequest{
		SrcHostname: strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "hostname")),
		SrcTitle:    strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title")),
		FileID:      strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "file_id")),
		FileName:    strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "file_name")),
		DownloadURL: strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "download_url")),
	}
}

func isNativeCloudDownloadHost(canonHost string) bool {
	return strings.EqualFold(canonHost, "telegram") ||
		strings.EqualFold(canonHost, "protondrive") ||
		strings.EqualFold(canonHost, "mega")
}

func nativeCloudHostLabel(canonHost string) (string, string) {
	switch strings.ToLower(canonHost) {
	case "telegram":
		return "Telegram", "MTProto"
	case "protondrive":
		return "Proton Drive", "E2EE"
	case "mega":
		return "MEGA", "E2EE"
	default:
		return canonHost, "Native"
	}
}

func enqueueNativeCloudDownload(c *sockr.Ctx, req copy2.CopyFileRequest, canonHost, destDir string, forceRedownload bool) {
	if _, err := host_regiester.GetAccountConfig(canonHost, req.SrcTitle); err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	opts := buildNativeCloudDownloadOpts(req, canonHost, destDir, forceRedownload)
	label, proto := nativeCloudHostLabel(canonHost)
	createAndReportDownloadTask(c, opts, "handleHostDownloadToLocal ("+canonHost+")", func(t *events.Task) string {
		return fmt.Sprintf("Queued %q from %s (%s) in Download Manager", t.Name, label, proto)
	})
}

func buildNativeCloudDownloadOpts(req copy2.CopyFileRequest, canonHost, destDir string, forceRedownload bool) engine.CreateTaskOpts {
	fileName := filepath.Base(strings.TrimSpace(req.FileName))
	if fileName == "" || fileName == "." || fileName == ".." {
		fileName = canonHost + "_" + req.FileID
	}
	return engine.CreateTaskOpts{
		Name:        fileName,
		URL:         fmt.Sprintf("cloud://%s/%s", canonHost, req.FileID),
		DestDir:     destDir,
		EngineType:  events.EngineTypeCloud,
		Connections: 1,
		Headers: map[string]string{
			"X-Cloud-Host":   canonHost,
			"X-Cloud-Title":  req.SrcTitle,
			"X-Cloud-FileID": req.FileID,
		},
		ForceRedownload: forceRedownload,
		SkipAutoUpload:  true,
	}
}

func enqueueHTTPHostDownload(c *sockr.Ctx, req copy2.CopyFileRequest, destDir string, forceRedownload bool) {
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
	opts := engine.CreateTaskOpts{
		Name:            spec.FileName,
		URL:             spec.URL,
		DestDir:         destDir,
		EngineType:      events.EngineTypeHTTP,
		Connections:     connections,
		Headers:         spec.Headers,
		ForceRedownload: forceRedownload,
		SkipAutoUpload:  true,
	}
	createAndReportDownloadTask(c, opts, "handleHostDownloadToLocal", func(t *events.Task) string {
		return fmt.Sprintf("Queued %q in Download Manager (%d segments)", t.Name, connections)
	})
}

func createAndReportDownloadTask(c *sockr.Ctx, opts engine.CreateTaskOpts, logTag string, successMsg func(*events.Task) string) {
	task, err := engine.Instance.CreateTaskWithConfig(context.Background(), opts)
	if err != nil {
		var existsErr *engine.ErrFileAlreadyExists
		if errors.As(err, &existsErr) {
			c.Write(sockr.Msg{"status": "exists", "message": existsErr.Error(), "existing": existsErr})
			return
		}
		logger.Errorf("[Host] %s: CreateTaskWithConfig failed: %v", logTag, err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{"status": "ok", "task": task, "message": successMsg(task)})
}
