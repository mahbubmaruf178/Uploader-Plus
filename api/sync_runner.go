package api

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/syncrunner"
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
		LoadRaw: func() (string, error) {
			if persistence.GetSharedDB() == nil {
				return "", nil
			}
			return persistence.GetGlobalSetting(syncRunnerSettingKey)
		},
		SaveRaw: func(raw string) error {
			if persistence.GetSharedDB() == nil {
				return nil
			}
			return persistence.SaveGlobalSetting(syncRunnerSettingKey, raw)
		},
		Execute: func(ctx context.Context, req copy2.CopyFolderRequest, cb copy2.FolderSyncProgressFunc) (*copy2.FolderSyncSummary, error) {
			if req.DryRun {
				return copy2.CopyOrSyncFolderBetweenHosts(ctx, req, cb)
			}

			runCtx, runCancel := context.WithCancel(ctx)
			defer runCancel()

			folderLabel := strings.TrimSpace(req.SrcFolderName)
			if folderLabel == "" {
				folderLabel = strings.TrimSpace(req.SrcFolderID)
			}
			if folderLabel == "" {
				folderLabel = "Root"
			}

			uploadID := fmt.Sprintf("runner_%d_%s", time.Now().UnixNano(), folderLabel)
			virtualPath := fmt.Sprintf("[Task Runner: %s -> %s] %s/", req.SrcHostname, req.DstHostname, folderLabel)
			uploadTask := &HostUploadTask{
				ID:           uploadID,
				Hostname:     req.DstHostname,
				AccountTitle: req.DstTitle,
				Name:         fmt.Sprintf("%s (Task Runner)", folderLabel),
				FilePath:     virtualPath,
				FolderID:     req.DstFolderID,
				Status:       "UPLOADING",
				CreatedAt:    time.Now(),
				UpdatedAt:    time.Now(),
				Cancel:       runCancel,
			}
			activeUploads.Store(uploadID, uploadTask)
			saveHostUploadTask(uploadTask)

			broadcastHostEvent("host/upload-progress", sockr.Msg{
				"event":         "host/upload-progress",
				"upload_id":     uploadID,
				"hostname":      req.DstHostname,
				"account_title": req.DstTitle,
				"filePath":      virtualPath,
				"file_name":     uploadTask.Name,
				"uploaded":      int64(0),
				"total":         int64(0),
				"speed":         float64(0),
				"percent":       float64(0),
				"status":        "UPLOADING",
				"createdAt":     uploadTask.CreatedAt.Format(time.RFC3339),
			})
			broadcastUploadTaskProgressThrottled(0)

			var lastHostEmit time.Time
			summary, err := copy2.CopyOrSyncFolderBetweenHosts(runCtx, req, func(p copy2.FolderSyncProgress) {
				uploadTask.UpdateProgress(p.BytesTransferred, p.TotalBytes, p.SpeedBps, p.Percent)
				if cb != nil {
					cb(p)
				}

				now := time.Now()
				if p.Phase == "transferring" && p.Percent < 100 && now.Sub(lastHostEmit) < 500*time.Millisecond {
					return
				}
				lastHostEmit = now

				broadcastHostEvent("host/upload-progress", sockr.Msg{
					"event":         "host/upload-progress",
					"upload_id":     uploadID,
					"hostname":      req.DstHostname,
					"account_title": req.DstTitle,
					"filePath":      virtualPath,
					"file_name":     fmt.Sprintf("%s (%d/%d files · %s)", folderLabel, p.CompletedFiles+p.UpdatedFiles+p.SkippedFiles, p.TotalFiles, p.Phase),
					"uploaded":      p.BytesTransferred,
					"total":         p.TotalBytes,
					"speed":         p.SpeedBps,
					"percent":       p.Percent,
					"status":        "UPLOADING",
				})
				broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)
			})

			if err != nil {
				if runCtx.Err() != nil {
					uploadTask.MarkPaused("Canceled by user")
					saveHostUploadTask(uploadTask)
					broadcastHostEvent("host/upload-cancelled", sockr.Msg{
						"event":     "host/upload-cancelled",
						"upload_id": uploadID,
						"hostname":  req.DstHostname,
						"filePath":  virtualPath,
					})
				} else {
					uploadTask.MarkFailed(err.Error())
					saveHostUploadTask(uploadTask)
					broadcastHostEvent("host/upload-error", sockr.Msg{
						"event":     "host/upload-error",
						"upload_id": uploadID,
						"hostname":  req.DstHostname,
						"filePath":  virtualPath,
						"message":   err.Error(),
					})
				}
				broadcastUploadTaskProgressThrottled(0)
				return summary, err
			}

			if summary != nil {
				uploadTask.UpdateProgress(summary.BytesTransferred, summary.TotalBytes, 0, 100)
			}
			uploadTask.MarkCompleted(summary)
			saveHostUploadTask(uploadTask)
			broadcastHostEvent("host/upload-complete", sockr.Msg{
				"event":     "host/upload-complete",
				"upload_id": uploadID,
				"hostname":  req.DstHostname,
				"filePath":  virtualPath,
				"result":    summary,
			})
			broadcastUploadTaskProgressThrottled(0)
			return summary, nil
		},
		OnTask: func(task syncrunner.SyncTask) {
			settingsHubMu.RLock()
			h := settingsHub
			settingsHubMu.RUnlock()
			if h != nil {
				h.BroadcastEvent("tasks/updated", map[string]any{
					"status": "ok",
					"task":   task,
				})
			}
		},
		OnProgress: func(taskID string, p copy2.FolderSyncProgress) {
			settingsHubMu.RLock()
			h := settingsHub
			settingsHubMu.RUnlock()
			if h != nil {
				h.BroadcastEvent("tasks/progress", map[string]any{
					"task_id":  taskID,
					"progress": p,
				})
			}
		},
	})
	return syncRunner
}

// StartSyncRunner starts the background folder-watch sync scheduler loop.
func StartSyncRunner(ctx context.Context) {
	r := getOrInitSyncRunner()
	go r.Start(ctx)
}

// StopAllActiveTasks cancels all running Task Runner jobs and active manual/copy/sync uploads cleanly.
func StopAllActiveTasks() {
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

	if sockr.PayloadAs[bool](c.Payload, "run_immediately") {
		if started, runErr := r.RunTaskAsync(context.Background(), created.ID); runErr == nil {
			created = started
		}
	}

	c.Write(sockr.Msg{
		"status":  "ok",
		"task":    created,
		"tasks":   r.ListTasks(),
		"message": fmt.Sprintf("Task %q saved to Task Runner", created.Name),
	})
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
	if err := r.DeleteTask(id); err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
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
	c.Write(sockr.Msg{
		"status":  "ok",
		"task":    task,
		"message": fmt.Sprintf("Started 1-time sync run for %q", task.Name),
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
