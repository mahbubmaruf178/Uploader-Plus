package api

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/syncrunner"
	"uploaderplus/pkg/driver/telegram"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

const syncRunnerSettingKey = "sync_runner_tasks"

var (
	syncRunnerMu sync.RWMutex
	syncRunner   *syncrunner.Runner
)

// InitSyncRunnerRoutes registers SockR WebSocket routes for the Cloud Folder Task Runner.
func InitSyncRunnerRoutes(router *sockr.Router) {
	router.On("tasks/list", handleTasksList)
	router.On("tasks/create", handleTasksCreate)
	router.On("tasks/update", handleTasksUpdate)
	router.On("tasks/delete", handleTasksDelete)
	router.On("tasks/run", handleTasksRun)
	router.On("tasks/stop", handleTasksStop)
}

func getOrInitSyncRunner() *syncrunner.Runner {
	syncRunnerMu.Lock()
	defer syncRunnerMu.Unlock()
	if syncRunner != nil {
		return syncRunner
	}

	syncRunner = syncrunner.NewRunner(syncrunner.Callbacks{
		LoadRaw: loadSyncRunnerTasksRaw,
		SaveRaw: saveSyncRunnerTasksRaw,
		Execute: executeSyncRunnerTask,
		OnTask: func(task syncrunner.SyncTask) {
			broadcastSettingsHubEvent("tasks/updated", map[string]any{
				"status": "ok",
				"task":   task,
			})
		},
		OnProgress: func(taskID string, p copy2.FolderSyncProgress) {
			broadcastSettingsHubEvent("tasks/progress", map[string]any{
				"task_id":  taskID,
				"progress": p,
			})
		},
	})
	return syncRunner
}

func loadSyncRunnerTasksRaw() (string, error) {
	if persistence.GetSharedDB() == nil {
		return "", nil
	}
	return persistence.GetGlobalSetting(syncRunnerSettingKey)
}

func saveSyncRunnerTasksRaw(raw string) error {
	if persistence.GetSharedDB() == nil {
		return nil
	}
	return persistence.SaveGlobalSetting(syncRunnerSettingKey, raw)
}

func executeSyncRunnerTask(ctx context.Context, req copy2.CopyFolderRequest, cb copy2.FolderSyncProgressFunc) (*copy2.FolderSyncSummary, error) {
	if req.DryRun {
		return copy2.CopyOrSyncFolderBetweenHosts(ctx, req, cb)
	}

	runCtx, runCancel := context.WithCancel(ctx)
	defer runCancel()

	tracker := newSyncRunnerUploadTracker(runCtx, runCancel, req)
	summary, err := copy2.CopyOrSyncFolderBetweenHosts(runCtx, req, func(p copy2.FolderSyncProgress) {
		if cb != nil {
			cb(p)
		}
		tracker.onProgress(p)
	})
	tracker.finalize(summary, err)
	if err != nil {
		return summary, err
	}
	return summary, nil
}

type syncRunnerUploadTracker struct {
	runCtx        context.Context
	runCancel     context.CancelFunc
	req           copy2.CopyFolderRequest
	folderLabel   string
	uploadID      string
	virtualPath   string
	mu            sync.Mutex
	uploadTask    *HostUploadTask
	lastHostEmit  time.Time
	lastHostPhase string
}

func newSyncRunnerUploadTracker(runCtx context.Context, runCancel context.CancelFunc, req copy2.CopyFolderRequest) *syncRunnerUploadTracker {
	folderLabel := strings.TrimSpace(req.SrcFolderName)
	if folderLabel == "" {
		folderLabel = strings.TrimSpace(req.SrcFolderID)
	}
	if folderLabel == "" {
		folderLabel = "Root"
	}

	srcLabel := req.SrcHostname
	if req.SrcTitle != "" && !strings.EqualFold(req.SrcTitle, req.SrcHostname) {
		srcLabel = fmt.Sprintf("%s (%s)", req.SrcHostname, req.SrcTitle)
	}
	dstLabel := req.DstHostname
	if req.DstTitle != "" && !strings.EqualFold(req.DstTitle, req.DstHostname) {
		dstLabel = fmt.Sprintf("%s (%s)", req.DstHostname, req.DstTitle)
	}
	dstFolderDisplay := strings.TrimSpace(req.DstFolderID)
	if dstFolderDisplay == "" {
		dstFolderDisplay = "Root"
	}

	return &syncRunnerUploadTracker{
		runCtx:      runCtx,
		runCancel:   runCancel,
		req:         req,
		folderLabel: folderLabel,
		uploadID:    fmt.Sprintf("runner_%d_%s", time.Now().UnixNano(), folderLabel),
		virtualPath: fmt.Sprintf("[Task Runner] %s / %s ➔ %s / %s", srcLabel, folderLabel, dstLabel, dstFolderDisplay),
	}
}

func hasSyncRunnerTransferProgress(p copy2.FolderSyncProgress) bool {
	return p.Phase == "transferring" ||
		len(p.ActiveTransfers) > 0 ||
		p.TotalBytes > 0 ||
		p.BytesTransferred > 0 ||
		p.CompletedFiles > 0 ||
		p.UpdatedFiles > 0
}

func (tr *syncRunnerUploadTracker) onProgress(p copy2.FolderSyncProgress) {
	if !hasSyncRunnerTransferProgress(p) {
		return
	}
	t, created := tr.ensureTask(p)
	if !created {
		t.UpdateProgress(p.BytesTransferred, p.TotalBytes, p.SpeedBps, p.Percent)
	}

	tr.mu.Lock()
	now := time.Now()
	if (p.Phase == "transferring" || p.Phase == "scanning") && p.Phase == tr.lastHostPhase && p.Percent < 100 && now.Sub(tr.lastHostEmit) < 400*time.Millisecond {
		tr.mu.Unlock()
		return
	}
	tr.lastHostEmit = now
	tr.lastHostPhase = p.Phase
	tr.mu.Unlock()

	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       tr.uploadID,
		"hostname":        tr.req.DstHostname,
		"account_title":   tr.req.DstTitle,
		"folder_id":       tr.req.DstFolderID,
		"src_hostname":    tr.req.SrcHostname,
		"src_title":       tr.req.SrcTitle,
		"src_folder_name": tr.folderLabel,
		"filePath":        tr.virtualPath,
		"file_name":       fmt.Sprintf("%s (%d/%d files · %s)", tr.folderLabel, p.CompletedFiles+p.UpdatedFiles+p.SkippedFiles, p.TotalFiles, p.Phase),
		"uploaded":        p.BytesTransferred,
		"total":           p.TotalBytes,
		"speed":           p.SpeedBps,
		"percent":         p.Percent,
		"status":          "UPLOADING",
	})
	broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)
}

func (tr *syncRunnerUploadTracker) ensureTask(p copy2.FolderSyncProgress) (*HostUploadTask, bool) {
	tr.mu.Lock()
	if tr.uploadTask != nil {
		t := tr.uploadTask
		tr.mu.Unlock()
		return t, false
	}
	now := time.Now()
	t := &HostUploadTask{
		ID:            tr.uploadID,
		Hostname:      tr.req.DstHostname,
		AccountTitle:  tr.req.DstTitle,
		Name:          fmt.Sprintf("%s (Task Runner)", tr.folderLabel),
		FilePath:      tr.virtualPath,
		FolderID:      tr.req.DstFolderID,
		SrcHostname:   tr.req.SrcHostname,
		SrcTitle:      tr.req.SrcTitle,
		SrcFolderName: tr.folderLabel,
		Status:        "UPLOADING",
		CreatedAt:     now,
		UpdatedAt:     now,
		Ctx:           tr.runCtx,
		Cancel:        tr.runCancel,
	}
	t.UpdateProgress(p.BytesTransferred, p.TotalBytes, p.SpeedBps, p.Percent)
	tr.uploadTask = t
	tr.lastHostEmit = now
	tr.lastHostPhase = p.Phase
	tr.mu.Unlock()

	activeUploads.Store(tr.uploadID, t)
	saveHostUploadTask(t)

	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       tr.uploadID,
		"hostname":        tr.req.DstHostname,
		"account_title":   tr.req.DstTitle,
		"folder_id":       tr.req.DstFolderID,
		"src_hostname":    tr.req.SrcHostname,
		"src_title":       tr.req.SrcTitle,
		"src_folder_name": tr.folderLabel,
		"filePath":        tr.virtualPath,
		"file_name":       t.Name,
		"uploaded":        p.BytesTransferred,
		"total":           p.TotalBytes,
		"speed":           p.SpeedBps,
		"percent":         p.Percent,
		"status":          "UPLOADING",
		"createdAt":       t.CreatedAt.Format(time.RFC3339),
	})
	broadcastUploadTaskProgressThrottled(0)
	return t, true
}

func (tr *syncRunnerUploadTracker) finalize(summary *copy2.FolderSyncSummary, err error) {
	if tr.uploadTask == nil {
		return
	}
	if err != nil {
		if tr.runCtx.Err() != nil {
			_, cancelFn, _, _, _, _ := tr.uploadTask.MarkCancelled()
			if cancelFn != nil {
				cancelFn()
			}
			saveHostUploadTask(tr.uploadTask)
			pruneFinishedHostUploads()
			broadcastHostEvent("host/upload-cancelled", sockr.Msg{
				"event":     "host/upload-cancelled",
				"upload_id": tr.uploadID,
				"hostname":  tr.req.DstHostname,
				"filePath":  tr.virtualPath,
			})
		} else {
			tr.uploadTask.MarkFailed(err.Error())
			saveHostUploadTask(tr.uploadTask)
			pruneFinishedHostUploads()
			broadcastHostEvent("host/upload-error", sockr.Msg{
				"event":     "host/upload-error",
				"upload_id": tr.uploadID,
				"hostname":  tr.req.DstHostname,
				"filePath":  tr.virtualPath,
				"message":   err.Error(),
			})
		}
		broadcastUploadTaskProgressThrottled(0)
		return
	}

	compactSummary := compactFolderSyncSummary(summary)
	if compactSummary != nil {
		tr.uploadTask.UpdateProgress(compactSummary.BytesTransferred, compactSummary.TotalBytes, 0, 100)
	}
	tr.uploadTask.MarkCompleted(compactSummary)
	saveHostUploadTask(tr.uploadTask)
	pruneFinishedHostUploads()
	broadcastHostEvent("host/upload-complete", sockr.Msg{
		"event":     "host/upload-complete",
		"upload_id": tr.uploadID,
		"hostname":  tr.req.DstHostname,
		"filePath":  tr.virtualPath,
		"result":    compactSummary,
	})
	broadcastUploadTaskProgressThrottled(0)
}

// StartSyncRunner starts the background folder-watch sync scheduler loop.
func StartSyncRunner(ctx context.Context) {
	setAPILifecycleContext(ctx)
	r := getOrInitSyncRunner()
	go r.Start(ctx)
}

// StopAllActiveTasks cancels all running Task Runner jobs, background stream broadcasters,
// and active manual/copy/sync uploads cleanly.
func StopAllActiveTasks() {
	stopSharedTorrentStreamBroadcaster()
	telegram.CloseAllClients()

	syncRunnerMu.RLock()
	r := syncRunner
	syncRunnerMu.RUnlock()
	if r != nil {
		r.StopAll()
	}

	activeUploads.Range(func(key, value any) bool {
		if t, ok := value.(*HostUploadTask); ok && t != nil {
			t.mu.RLock()
			status := t.Status
			cancelFn := t.Cancel
			t.mu.RUnlock()
			if (status == "UPLOADING" || status == "QUEUED") && cancelFn != nil {
				cancelFn()
			}
		}
		return true
	})
}

func decodeSyncTaskPayload(c *sockr.Ctx) (syncrunner.SyncTask, error) {
	raw, err := json.Marshal(c.Payload.Data)
	if err != nil {
		return syncrunner.SyncTask{}, err
	}
	var task syncrunner.SyncTask
	if err := json.Unmarshal(raw, &task); err != nil {
		return syncrunner.SyncTask{}, err
	}
	if c.Payload != nil && c.Payload.Data != nil {
		if len(task.IncludeGlobs) == 0 {
			task.IncludeGlobs = extractStringSlice(c.Payload.Data["include_globs"])
		}
		if len(task.ExcludeGlobs) == 0 {
			task.ExcludeGlobs = extractStringSlice(c.Payload.Data["exclude_globs"])
		}
		if _, hasRetries := c.Payload.Data["max_retries"]; hasRetries && task.MaxRetries == 0 {
			task.DisableRetries = true
		}
	}
	return task, nil
}

func handleTasksList(c *sockr.Ctx) {
	r := getOrInitSyncRunner()
	c.Write(sockr.Msg{
		"status": "ok",
		"tasks":  r.ListTasks(),
	})
}

func handleTasksCreate(c *sockr.Ctx) {
	task, err := decodeSyncTaskPayload(c)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("invalid task payload: %v", err)})
		return
	}
	r := getOrInitSyncRunner()
	created, err := r.CreateTask(task)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	var runErrMsg string
	if sockr.PayloadAs[bool](c.Payload, "run_immediately") {
		if started, runErr := r.RunTaskAsync(context.Background(), created.ID); runErr == nil {
			created = started
		} else {
			logger.Errorf("[SyncRunner] immediate run failed for task %s: %v", created.ID, runErr)
			runErrMsg = runErr.Error()
		}
	}

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeveritySuccess,
		Title:       "Sync Task Created",
		Message:     fmt.Sprintf("Added %s task %q (%s → %s, mode: %s).", created.RunMode, created.Name, created.SrcHostname, created.DstHostname, created.Mode),
		TaskID:      created.ID,
		Host:        created.DstHostname,
		ActionLabel: "Open Task Runner",
		ActionHref:  "/tasks",
		Metadata: map[string]any{
			"resource": "task_runner",
			"action":   "add",
			"task_id":  created.ID,
			"name":     created.Name,
			"run_mode": created.RunMode,
		},
	})

	msg := fmt.Sprintf("Task %q saved to Task Runner", created.Name)
	if runErrMsg != "" {
		msg = fmt.Sprintf("Task %q saved, but initial run failed to start: %s", created.Name, runErrMsg)
	}

	reply := sockr.Msg{
		"status":  "ok",
		"task":    created,
		"tasks":   r.ListTasks(),
		"message": msg,
	}
	if runErrMsg != "" {
		reply["run_error"] = runErrMsg
	}
	c.Write(reply)
}

func handleTasksUpdate(c *sockr.Ctx) {
	task, err := decodeSyncTaskPayload(c)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("invalid task payload: %v", err)})
		return
	}
	r := getOrInitSyncRunner()
	updated, err := r.UpdateTask(task)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeverityInfo,
		Title:       "Sync Task Updated",
		Message:     fmt.Sprintf("Updated sync task %q (%s → %s, enabled: %v).", updated.Name, updated.SrcHostname, updated.DstHostname, updated.Enabled),
		TaskID:      updated.ID,
		Host:        updated.DstHostname,
		ActionLabel: "Open Task Runner",
		ActionHref:  "/tasks",
		Metadata: map[string]any{
			"resource": "task_runner",
			"action":   "edit",
			"task_id":  updated.ID,
			"name":     updated.Name,
			"enabled":  updated.Enabled,
		},
	})

	c.Write(sockr.Msg{
		"status":  "ok",
		"task":    updated,
		"tasks":   r.ListTasks(),
		"message": fmt.Sprintf("Task %q updated", updated.Name),
	})
}

func handleTasksDelete(c *sockr.Ctx) {
	id := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "id"))
	if id == "" {
		c.Write(sockr.Msg{"status": "error", "message": "id is required"})
		return
	}
	r := getOrInitSyncRunner()
	deletedName := id
	for _, existing := range r.ListTasks() {
		if existing.ID == id && existing.Name != "" {
			deletedName = existing.Name
			break
		}
	}
	if err := r.DeleteTask(id); err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeverityWarning,
		Title:       "Sync Task Deleted",
		Message:     fmt.Sprintf("Deleted sync task %q.", deletedName),
		TaskID:      id,
		ActionLabel: "Open Task Runner",
		ActionHref:  "/tasks",
		Metadata: map[string]any{
			"resource": "task_runner",
			"action":   "delete",
			"task_id":  id,
			"name":     deletedName,
		},
	})

	c.Write(sockr.Msg{
		"status":  "ok",
		"id":      id,
		"tasks":   r.ListTasks(),
		"message": "Sync task deleted",
	})
}

func handleTasksRun(c *sockr.Ctx) {
	id := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "id"))
	if id == "" {
		c.Write(sockr.Msg{"status": "error", "message": "id is required"})
		return
	}
	r := getOrInitSyncRunner()

	if sockr.PayloadAs[bool](c.Payload, "dry_run") {
		ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
		defer cancel()
		summary, err := r.DryRunTask(ctx, id)
		if err != nil {
			c.Write(sockr.Msg{"status": "error", "dry_run": true, "message": err.Error()})
			return
		}
		c.Write(sockr.Msg{
			"status":  "ok",
			"dry_run": true,
			"summary": summary,
			"message": fmt.Sprintf("Dry-run: %d new, %d update, %d skip, %d delete",
				summary.ToCopyCount, summary.ToUpdateCount, summary.SkippedFiles, summary.ToDeleteCount),
		})
		return
	}

	task, err := r.RunTaskAsync(context.Background(), id)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	runLabel := "1-time sync run"
	if task.RunMode == syncrunner.RunModeWatch {
		runLabel = "sync run"
	}
	c.Write(sockr.Msg{
		"status":  "ok",
		"task":    task,
		"message": fmt.Sprintf("Started %s for %q", runLabel, task.Name),
	})
}

func handleTasksStop(c *sockr.Ctx) {
	id := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "id"))
	if id == "" {
		c.Write(sockr.Msg{"status": "error", "message": "id is required"})
		return
	}
	r := getOrInitSyncRunner()
	stopped := r.StopTask(id)
	if !stopped {
		c.Write(sockr.Msg{"status": "error", "message": "task is not currently running"})
		return
	}
	c.Write(sockr.Msg{
		"status":  "ok",
		"id":      id,
		"message": "Stop requested for running sync task",
	})
}
