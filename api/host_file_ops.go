package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/driver/s3"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

func resolveHostFileManager(hostname, title string) (host_regiester.HostFileManager, error) {
	driver, _, err := host_regiester.ResolveHostDriver(hostname, title)
	return driver, err
}

func resolveFolderParam(c *sockr.Ctx) string {
	if c == nil || c.Payload == nil {
		return ""
	}
	fld := sockr.PayloadString(c.Payload, "folder_id")
	if fld == "" {
		fld = sockr.PayloadString(c.Payload, "fld_id")
	}
	return fld
}

func handleListProviders(c *sockr.Ctx) {
	c.Write(sockr.Msg{
		"status":       "ok",
		"providers":    host_regiester.ListDrivers(),
		"s3_providers": s3.ListProviders(),
	})
}

func resolvePageTokenParam(c *sockr.Ctx) string {
	if c == nil || c.Payload == nil {
		return ""
	}
	for _, key := range []string{"page_token", "next_token", "cursor"} {
		if tok := strings.TrimSpace(sockr.PayloadString(c.Payload, key)); tok != "" {
			return tok
		}
	}
	return ""
}

// normalizeHostListResponse converts any driver's listing payload into the unified
// `{ pagination: { next_token, has_more, total }, list: [...] }` contract.
func normalizeHostListResponse(raw any) (config.PaginationMeta, []map[string]any) {
	list := make([]map[string]any, 0)
	meta := config.PaginationMeta{}
	if raw == nil {
		return meta, list
	}

	rawBytes, err := json.Marshal(raw)
	if err != nil {
		return meta, list
	}
	var doc map[string]any
	if err := json.Unmarshal(rawBytes, &doc); err != nil {
		return meta, list
	}

	// Extract pagination metadata if provided by the driver.
	if pgMap, ok := doc["pagination"].(map[string]any); ok {
		if tok, ok := pgMap["next_token"].(string); ok {
			meta.NextToken = strings.TrimSpace(tok)
		}
		if hm, ok := pgMap["has_more"].(bool); ok {
			meta.HasMore = hm
		}
		if tot, ok := pgMap["total"].(float64); ok {
			meta.Total = int(tot)
		}
	}

	// If the driver already returned a flat `list`, use it directly.
	if flat, ok := doc["list"].([]any); ok {
		for _, entry := range flat {
			if m, ok := entry.(map[string]any); ok {
				list = append(list, m)
			}
		}
	} else {
		// Extract folders + files from `result.{folders, files}` or top-level `{folders, files}`.
		container := doc
		if resMap, ok := doc["result"].(map[string]any); ok {
			container = resMap
		}
		if rawFolders, ok := container["folders"].([]any); ok {
			for _, f := range rawFolders {
				if m, ok := f.(map[string]any); ok {
					m["type"] = "folder"
					list = append(list, m)
				}
			}
		}
		if rawFiles, ok := container["files"].([]any); ok {
			for _, f := range rawFiles {
				if m, ok := f.(map[string]any); ok {
					m["type"] = "file"
					list = append(list, m)
				}
			}
		}
	}

	if meta.NextToken != "" {
		meta.HasMore = true
	}
	if meta.Total == 0 {
		meta.Total = len(list)
	}
	return meta, list
}

func execListFiles(c *sockr.Ctx, hostname string) {
	title := sockr.PayloadAs[string](c.Payload, "title")
	noCache := sockr.PayloadAs[bool](c.Payload, "no_cache")
	folderID := resolveFolderParam(c)
	pageToken := resolvePageTokenParam(c)

	files, err := host_regiester.ListHostFilesPage(hostname, title, folderID, pageToken, noCache)
	if err != nil {
		logger.Errorf("[Host] execListFiles(%s): %v", hostname, err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	pagination, list := normalizeHostListResponse(files)
	c.Write(sockr.Msg{
		"status":     "ok",
		"pagination": pagination,
		"list":       list,
		"data":       files,
	})
}

func execCreateFolder(c *sockr.Ctx, hostname string) {
	title := sockr.PayloadAs[string](c.Payload, "title")
	parentID := sockr.PayloadAs[string](c.Payload, "parent_id")
	name := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "name"))
	if name == "" {
		c.Write(sockr.Msg{"status": "error", "message": "folder name is required"})
		return
	}
	mgr, err := resolveHostFileManager(hostname, title)
	if err != nil {
		logger.Errorf("[Host] execCreateFolder: resolveHostFileManager failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if err := mgr.CreateFolder(parentID, name); err != nil {
		logger.Errorf("[Host] execCreateFolder: mgr.CreateFolder failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	cache.InvalidateHostAccountCache(hostname, title)
	c.Write(sockr.Msg{"status": "ok", "message": "Folder created successfully"})
}

func execDeleteFile(c *sockr.Ctx, hostname string) {
	title := sockr.PayloadAs[string](c.Payload, "title")
	fileID := sockr.PayloadAs[string](c.Payload, "file_id")
	if fileID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "file_id is required"})
		return
	}
	mgr, err := resolveHostFileManager(hostname, title)
	if err != nil {
		logger.Errorf("[Host] execDeleteFile: resolveHostFileManager failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if err := mgr.DeleteFile(fileID); err != nil {
		logger.Errorf("[Host] execDeleteFile: mgr.DeleteFile failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	cache.InvalidateHostAccountCache(hostname, title)
	c.Write(sockr.Msg{"status": "ok", "message": "File deleted successfully"})
}

func execDeleteFolder(c *sockr.Ctx, hostname string) {
	title := sockr.PayloadAs[string](c.Payload, "title")
	folderID := resolveFolderParam(c)
	if folderID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "folder_id is required"})
		return
	}
	mgr, err := resolveHostFileManager(hostname, title)
	if err != nil {
		logger.Errorf("[Host] execDeleteFolder: resolveHostFileManager failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if err := mgr.DeleteFolder(folderID); err != nil {
		logger.Errorf("[Host] execDeleteFolder: mgr.DeleteFolder failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	cache.InvalidateHostAccountCache(hostname, title)
	c.Write(sockr.Msg{"status": "ok", "message": "Folder deleted successfully"})
}

func handleHostCreateFolder(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	execCreateFolder(c, hostname)
}

func handleHostDeleteFile(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	execDeleteFile(c, hostname)
}

func handleHostDeleteFolder(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	execDeleteFolder(c, hostname)
}

func handleHostRenameFile(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	title := sockr.PayloadAs[string](c.Payload, "title")
	fileID := sockr.PayloadAs[string](c.Payload, "file_id")
	newName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "name"))
	if fileID == "" || newName == "" {
		c.Write(sockr.Msg{"status": "error", "message": "file_id and new name are required"})
		return
	}
	mgr, err := resolveHostFileManager(hostname, title)
	if err != nil {
		logger.Errorf("[Host] handleHostRenameFile: resolveHostFileManager failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if err := mgr.RenameFile(fileID, newName); err != nil {
		logger.Errorf("[Host] handleHostRenameFile: mgr.RenameFile failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	cache.InvalidateHostAccountCache(hostname, title)
	c.Write(sockr.Msg{"status": "ok", "hostname": hostname, "message": "File renamed successfully"})
}

func handleHostRenameFolder(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	title := sockr.PayloadAs[string](c.Payload, "title")
	folderID := resolveFolderParam(c)
	newName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "name"))
	if folderID == "" || newName == "" {
		c.Write(sockr.Msg{"status": "error", "message": "folder_id and new name are required"})
		return
	}
	mgr, err := resolveHostFileManager(hostname, title)
	if err != nil {
		logger.Errorf("[Host] handleHostRenameFolder: resolveHostFileManager failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if err := mgr.RenameFolder(folderID, newName); err != nil {
		logger.Errorf("[Host] handleHostRenameFolder: mgr.RenameFolder failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	cache.InvalidateHostAccountCache(hostname, title)
	c.Write(sockr.Msg{"status": "ok", "hostname": hostname, "message": "Folder renamed successfully"})
}

type hostCopyFileSpec struct {
	req           copy2.CopyFileRequest
	taskID        string
	srcFolderName string
	dstFolderName string
	virtualPath   string
	initialTotal  int64
}

func handleHostCopyFile(c *sockr.Ctx) {
	spec := parseHostCopyFileSpec(c)
	task, ctx, cancel := initHostCopyFileTask(spec)
	go runHostCopyFileAsync(c, spec, task, ctx, cancel)
}

func parseHostCopyFileSpec(c *sockr.Ctx) hostCopyFileSpec {
	mode := sockr.PayloadAs[string](c.Payload, "mode")
	srcHostname := sockr.PayloadAs[string](c.Payload, "src_hostname")
	srcTitle := sockr.PayloadAs[string](c.Payload, "src_title")
	srcFolderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "src_folder_name"))
	fileID := sockr.PayloadAs[string](c.Payload, "file_id")
	fileName := sockr.PayloadAs[string](c.Payload, "file_name")
	downloadURL := sockr.PayloadAs[string](c.Payload, "download_url")
	dstHostname := sockr.PayloadAs[string](c.Payload, "dst_hostname")
	dstTitle := sockr.PayloadAs[string](c.Payload, "dst_title")
	dstFolderID := sockr.PayloadAs[string](c.Payload, "dst_folder_id")
	dstFolderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_folder_name"))
	if dstFolderName == "" {
		dstFolderName = strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "folder_name"))
	}

	if srcHostname == "" {
		srcHostname = sockr.PayloadAs[string](c.Payload, "hostname")
	}
	if srcTitle == "" {
		srcTitle = sockr.PayloadAs[string](c.Payload, "title")
	}
	if dstHostname == "" {
		dstHostname = srcHostname
	}
	if dstTitle == "" && dstHostname == srcHostname {
		dstTitle = srcTitle
	}
	if dstFolderID == "" {
		dstFolderID = resolveFolderParam(c)
	}
	if fileName == "" && fileID != "" {
		fileName = filepath.Base(fileID)
	}
	if strings.EqualFold(srcHostname, "local") && srcFolderName == "" && fileID != "" {
		srcFolderName = localParentFolderName(fileID)
	}

	req := copy2.CopyFileRequest{
		Mode:        mode,
		SrcHostname: srcHostname,
		SrcTitle:    srcTitle,
		FileID:      fileID,
		FileName:    fileName,
		DownloadURL: downloadURL,
		DstHostname: dstHostname,
		DstTitle:    dstTitle,
		DstFolderID: dstFolderID,
	}

	taskID := fmt.Sprintf("up_copy_%d_%s", time.Now().UnixNano(), filepath.Base(fileName))
	if taskID == "" || strings.HasSuffix(taskID, "_") || strings.HasSuffix(taskID, "_.") {
		taskID = fmt.Sprintf("up_copy_%d_file.mp4", time.Now().UnixNano())
	}

	initialTotal := sockr.PayloadInt64(c.Payload, "file_size")
	if initialTotal <= 0 && strings.EqualFold(req.SrcHostname, "local") {
		if st, err := os.Stat(req.FileID); err == nil {
			initialTotal = st.Size()
		}
	}

	return hostCopyFileSpec{
		req:           req,
		taskID:        taskID,
		srcFolderName: srcFolderName,
		dstFolderName: dstFolderName,
		virtualPath:   buildHostCopyFileVirtualPath(req, srcFolderName, dstFolderName),
		initialTotal:  initialTotal,
	}
}

func buildHostCopyFileVirtualPath(req copy2.CopyFileRequest, srcFolderName, dstFolderName string) string {
	actionWord := "Copy"
	if strings.EqualFold(req.Mode, "cut") || strings.EqualFold(req.Mode, "move") {
		actionWord = "Move"
	}

	srcLabel := req.SrcHostname
	if strings.EqualFold(req.SrcHostname, "local") {
		srcLabel = "Local File"
	} else if req.SrcTitle != "" && !strings.EqualFold(req.SrcTitle, req.SrcHostname) {
		srcLabel = fmt.Sprintf("%s (%s)", req.SrcHostname, req.SrcTitle)
	}
	dstLabel := req.DstHostname
	if req.DstTitle != "" && !strings.EqualFold(req.DstTitle, req.DstHostname) {
		dstLabel = fmt.Sprintf("%s (%s)", req.DstHostname, req.DstTitle)
	}

	srcFolderDisplay := srcFolderName
	if srcFolderDisplay == "" {
		srcFolderDisplay = "Root"
	}
	dstFolderDisplay := dstFolderName
	if dstFolderDisplay == "" {
		dstFolderDisplay = req.DstFolderID
	}
	if dstFolderDisplay == "" {
		dstFolderDisplay = "Root"
	}
	return fmt.Sprintf("[%s] %s / %s ➔ %s / %s", actionWord, srcLabel, srcFolderDisplay, dstLabel, dstFolderDisplay)
}

func initHostCopyFileTask(spec hostCopyFileSpec) (*HostUploadTask, context.Context, context.CancelFunc) {
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Hour)
	now := time.Now()
	copyTask := &HostUploadTask{
		ID:            spec.taskID,
		Hostname:      spec.req.DstHostname,
		AccountTitle:  spec.req.DstTitle,
		Name:          spec.req.FileName,
		FilePath:      spec.virtualPath,
		FolderID:      spec.req.DstFolderID,
		FolderName:    spec.dstFolderName,
		SrcHostname:   spec.req.SrcHostname,
		SrcTitle:      spec.req.SrcTitle,
		SrcFolderName: spec.srcFolderName,
		Status:        "UPLOADING",
		Uploaded:      0,
		Total:         spec.initialTotal,
		Speed:         0,
		Percent:       0,
		CreatedAt:     now,
		UpdatedAt:     now,
		Ctx:           ctx,
		Cancel:        cancel,
	}
	activeUploads.Store(spec.taskID, copyTask)
	saveHostUploadTask(copyTask)

	// Broadcast initial upload task so Upload Manager displays it right away
	msg := buildHostCopyProgressMsg(spec, 0, spec.initialTotal, 0, 0)
	msg["createdAt"] = copyTask.CreatedAt.Format(time.RFC3339)
	broadcastHostEvent("host/upload-progress", msg)
	broadcastUploadTaskProgressThrottled(0)
	return copyTask, ctx, cancel
}

func buildHostCopyProgressMsg(spec hostCopyFileSpec, uploaded, total int64, speed, pct float64) sockr.Msg {
	return sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       spec.taskID,
		"hostname":        spec.req.DstHostname,
		"account_title":   spec.req.DstTitle,
		"folder_id":       spec.req.DstFolderID,
		"folder_name":     spec.dstFolderName,
		"src_hostname":    spec.req.SrcHostname,
		"src_title":       spec.req.SrcTitle,
		"src_folder_name": spec.srcFolderName,
		"filePath":        spec.virtualPath,
		"file_name":       spec.req.FileName,
		"uploaded":        uploaded,
		"total":           total,
		"speed":           speed,
		"percent":         pct,
		"status":          "UPLOADING",
	}
}

func runHostCopyFileAsync(c *sockr.Ctx, spec hostCopyFileSpec, copyTask *HostUploadTask, ctx context.Context, cancel context.CancelFunc) {
	defer crashguard.Recover("host-copy-file")
	defer cancel()

	var lastCopyBroadcast time.Time
	res, err := copy2.CopyOrMoveFileBetweenHosts(ctx, spec.req, func(transferred, total int64, speedBps, pct float64) {
		if total <= 0 && spec.initialTotal > 0 {
			total = spec.initialTotal
		}
		copyTask.UpdateProgress(transferred, total, speedBps, pct)
		broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)

		now := time.Now()
		if pct < 100 && now.Sub(lastCopyBroadcast) < 1500*time.Millisecond {
			return
		}
		lastCopyBroadcast = now

		broadcastHostEvent("host/upload-progress", buildHostCopyProgressMsg(spec, transferred, total, speedBps, pct))
		c.BroadcastEvent("host/copy-progress", sockr.Msg{
			"event":        "host/copy-progress",
			"mode":         spec.req.Mode,
			"src_hostname": spec.req.SrcHostname,
			"src_title":    spec.req.SrcTitle,
			"dst_hostname": spec.req.DstHostname,
			"dst_title":    spec.req.DstTitle,
			"file_id":      spec.req.FileID,
			"file_name":    spec.req.FileName,
			"transferred":  transferred,
			"total":        total,
			"speed":        speedBps,
			"speed_mbps":   speedBps / (1024 * 1024),
			"percent":      pct,
		})
	})

	if err != nil {
		handleHostCopyFileError(c, spec, copyTask, ctx, err)
		return
	}
	handleHostCopyFileSuccess(c, spec, copyTask, res)
}

func handleHostCopyFileError(c *sockr.Ctx, spec hostCopyFileSpec, copyTask *HostUploadTask, ctx context.Context, err error) {
	if errors.Is(err, context.Canceled) || ctx.Err() == context.Canceled {
		logger.Infof("[Host] Cross-host copy canceled by user: %s (%s -> %s)", spec.req.FileName, spec.req.SrcHostname, spec.req.DstHostname)
		copyTask.MarkCancelled()
		saveHostUploadTask(copyTask)
		broadcastUploadTaskProgressThrottled(0)

		broadcastHostEvent("host/upload-cancelled", sockr.Msg{
			"event":     "host/upload-cancelled",
			"upload_id": spec.taskID,
			"hostname":  spec.req.DstHostname,
			"filePath":  spec.virtualPath,
			"message":   "Canceled by user",
		})
		c.BroadcastEvent("host/copyfile", sockr.Msg{
			"status":       "cancelled",
			"mode":         spec.req.Mode,
			"src_hostname": spec.req.SrcHostname,
			"dst_hostname": spec.req.DstHostname,
			"file_name":    spec.req.FileName,
			"message":      "Canceled by user",
		})
		return
	}

	logger.Errorf("[Host] handleHostCopyFile: copy2.CopyOrMoveFileBetweenHosts failed: %v", err)
	copyTask.MarkFailed(err.Error())
	saveHostUploadTask(copyTask)
	pruneFinishedHostUploads()
	broadcastUploadTaskProgressThrottled(0)

	broadcastHostEvent("host/upload-error", sockr.Msg{
		"event":     "host/upload-error",
		"upload_id": spec.taskID,
		"hostname":  spec.req.DstHostname,
		"filePath":  spec.virtualPath,
		"message":   err.Error(),
	})
	c.BroadcastEvent("host/copyfile", sockr.Msg{
		"status":       "error",
		"mode":         spec.req.Mode,
		"src_hostname": spec.req.SrcHostname,
		"dst_hostname": spec.req.DstHostname,
		"file_name":    spec.req.FileName,
		"message":      err.Error(),
	})
}

func handleHostCopyFileSuccess(c *sockr.Ctx, spec hostCopyFileSpec, copyTask *HostUploadTask, res any) {
	pastTense := "Copied"
	if strings.EqualFold(spec.req.Mode, "cut") || strings.EqualFold(spec.req.Mode, "move") {
		pastTense = "Moved"
	}
	msg := fmt.Sprintf("%s %q from %s to %s", pastTense, spec.req.FileName, spec.req.SrcHostname, spec.req.DstHostname)
	var warning string
	if warnRes, ok := res.(*copy2.CopyMoveWarningResult); ok && warnRes != nil {
		warning = warnRes.SourceDeleteWarning
		res = warnRes.Result
		msg = fmt.Sprintf("Copied to destination, but could not delete source file: %s", warning)
	}

	completedTotal := copyTask.MarkCompleted(res)
	if completedTotal > 0 {
		copyTask.UpdateProgress(completedTotal, completedTotal, 0, 100)
	}
	saveHostUploadTask(copyTask)
	pruneFinishedHostUploads()
	broadcastUploadTaskProgressThrottled(0)

	broadcastHostEvent("host/upload-complete", sockr.Msg{
		"event":     "host/upload-complete",
		"upload_id": spec.taskID,
		"hostname":  spec.req.DstHostname,
		"filePath":  spec.virtualPath,
		"result":    res,
	})

	doneMsg := sockr.Msg{
		"status":        "ok",
		"mode":          spec.req.Mode,
		"src_hostname":  spec.req.SrcHostname,
		"src_title":     spec.req.SrcTitle,
		"dst_hostname":  spec.req.DstHostname,
		"dst_title":     spec.req.DstTitle,
		"dst_folder_id": spec.req.DstFolderID,
		"file_name":     spec.req.FileName,
		"data":          res,
		"message":       msg,
	}
	if warning != "" {
		doneMsg["warning"] = warning
	}
	c.BroadcastEvent("host/copyfile", doneMsg)
}
