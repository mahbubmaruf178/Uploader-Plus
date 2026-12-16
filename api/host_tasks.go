package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/automotion"
	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/engine"
	"uploaderplus/internal/filemanager"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/progress"
	"uploaderplus/internal/uploadqueue"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

type HostUploadTask struct {
	mu            sync.RWMutex
	ID            string             `json:"id"`
	Hostname      string             `json:"hostname"`
	AccountTitle  string             `json:"accountTitle,omitempty"`
	Name          string             `json:"name"`
	FilePath      string             `json:"filePath"`
	FolderID      string             `json:"folderID,omitempty"`
	FolderName    string             `json:"folderName,omitempty"`
	SrcHostname   string             `json:"srcHostname,omitempty"`
	SrcTitle      string             `json:"srcTitle,omitempty"`
	SrcFolderName string             `json:"srcFolderName,omitempty"`
	Status        string             `json:"status"` // "QUEUED", "UPLOADING", "PAUSED", "COMPLETED", "FAILED", "CANCELLED"
	Uploaded      int64              `json:"uploaded"`
	Total         int64              `json:"total"`
	Speed         float64            `json:"speed"`
	Percent       float64            `json:"percent"`
	Result        any                `json:"result,omitempty"`
	Error         string             `json:"error,omitempty"`
	CreatedAt     time.Time          `json:"createdAt"`
	UpdatedAt     time.Time          `json:"updatedAt"`
	Ctx           context.Context    `json:"-"`
	Cancel        context.CancelFunc `json:"-"`
}

func (t *HostUploadTask) StatusAndSpeed() (string, float64) {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return t.Status, t.Speed
}

func (t *HostUploadTask) ProgressSnapshot() (status string, uploaded, total int64, speed, percent float64) {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return t.Status, t.Uploaded, t.Total, t.Speed, t.Percent
}

func (t *HostUploadTask) UpdateProgress(uploaded, total int64, speed, percent float64) {
	t.mu.Lock()
	t.Uploaded = uploaded
	t.Total = total
	t.Speed = speed
	t.Percent = percent
	t.mu.Unlock()
}

func (t *HostUploadTask) MarkPaused(errMsg string) (wasPaused bool, cancelFn context.CancelFunc, name, hostname, filePath string, total int64) {
	t.mu.Lock()
	wasPaused = t.Status == "PAUSED" || t.Status == "CANCELLED"
	t.Status = "PAUSED"
	t.Speed = 0
	t.Error = errMsg
	t.UpdatedAt = time.Now()
	cancelFn = t.Cancel
	t.Ctx = nil
	t.Cancel = nil
	name = t.Name
	hostname = t.Hostname
	filePath = t.FilePath
	total = t.Total
	t.mu.Unlock()
	return
}

func (t *HostUploadTask) MarkCancelled() (wasCancelled bool, cancelFn context.CancelFunc, name, hostname, filePath string, total int64) {
	t.mu.Lock()
	wasCancelled = t.Status == "CANCELLED" || t.Status == "PAUSED"
	t.Status = "CANCELLED"
	t.Speed = 0
	t.Error = ""
	t.UpdatedAt = time.Now()
	cancelFn = t.Cancel
	t.Ctx = nil
	t.Cancel = nil
	name = t.Name
	hostname = t.Hostname
	filePath = t.FilePath
	total = t.Total
	t.mu.Unlock()
	return
}

func (t *HostUploadTask) MarkFailed(errMsg string) int64 {
	t.mu.Lock()
	t.Status = "FAILED"
	t.Speed = 0
	t.Error = errMsg
	cancelFn := t.Cancel
	t.Ctx = nil
	t.Cancel = nil
	total := t.Total
	t.mu.Unlock()
	if cancelFn != nil {
		cancelFn()
	}
	return total
}

func (t *HostUploadTask) MarkCompleted(result any) int64 {
	t.mu.Lock()
	t.Status = "COMPLETED"
	t.Speed = 0
	t.Percent = 100.0
	t.Result = result
	cancelFn := t.Cancel
	t.Ctx = nil
	t.Cancel = nil
	total := t.Total
	t.mu.Unlock()
	if cancelFn != nil {
		cancelFn()
	}
	return total
}

func (t *HostUploadTask) SnapshotPtr() *HostUploadTask {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return &HostUploadTask{
		ID:            t.ID,
		Hostname:      t.Hostname,
		AccountTitle:  t.AccountTitle,
		Name:          t.Name,
		FilePath:      t.FilePath,
		FolderID:      t.FolderID,
		FolderName:    t.FolderName,
		SrcHostname:   t.SrcHostname,
		SrcTitle:      t.SrcTitle,
		SrcFolderName: t.SrcFolderName,
		Status:        t.Status,
		Uploaded:      t.Uploaded,
		Total:         t.Total,
		Speed:         t.Speed,
		Percent:       t.Percent,
		Result:        t.Result,
		Error:         t.Error,
		CreatedAt:     t.CreatedAt,
		UpdatedAt:     t.UpdatedAt,
	}
}

const maxFinishedHostUploadsInMemory = 200

var activeUploads sync.Map // map[string]*HostUploadTask

func isHostUploadFinished(status string) bool {
	return status != "QUEUED" && status != "UPLOADING" && status != "PAUSED"
}

// pruneFinishedHostUploads retains ALL active (QUEUED/UPLOADING/PAUSED) tasks in activeUploads
// and bounds finished (COMPLETED/FAILED/CANCELLED) tasks to the newest maxFinishedHostUploadsInMemory.
func pruneFinishedHostUploads() {
	type finishedItem struct {
		id        string
		updatedAt time.Time
		createdAt time.Time
	}
	var finished []finishedItem
	activeUploads.Range(func(key, value any) bool {
		t, ok := value.(*HostUploadTask)
		if !ok || t == nil {
			return true
		}
		t.mu.RLock()
		st := t.Status
		upd := t.UpdatedAt
		cre := t.CreatedAt
		id := t.ID
		t.mu.RUnlock()
		if isHostUploadFinished(st) {
			finished = append(finished, finishedItem{id: id, updatedAt: upd, createdAt: cre})
		}
		return true
	})

	if len(finished) <= maxFinishedHostUploadsInMemory {
		return
	}

	sort.Slice(finished, func(i, j int) bool {
		ti := finished[i].updatedAt
		if ti.IsZero() {
			ti = finished[i].createdAt
		}
		tj := finished[j].updatedAt
		if tj.IsZero() {
			tj = finished[j].createdAt
		}
		if !ti.Equal(tj) {
			return ti.After(tj)
		}
		if !finished[i].createdAt.Equal(finished[j].createdAt) {
			return finished[i].createdAt.After(finished[j].createdAt)
		}
		return finished[i].id > finished[j].id
	})

	for _, item := range finished[maxFinishedHostUploadsInMemory:] {
		activeUploads.Delete(item.id)
	}
}

type uploadProgressItem struct {
	ID       string  `json:"id"`
	Status   string  `json:"status,omitempty"`
	Uploaded int64   `json:"uploaded"`
	Total    int64   `json:"total"`
	Percent  float64 `json:"percent"`
	Speed    float64 `json:"speed"`
	ETA      *int64  `json:"eta,omitempty"`
}

var (
	uploadProgressThrottleMu sync.Mutex
	uploadProgressLastPush   time.Time
	uploadProgressScheduled  bool
)

func broadcastUploadTaskProgressThrottled(minInterval time.Duration) {
	if automotionHub == nil || automotionHub.TopicClientCount("uploads") == 0 {
		return
	}

	uploadProgressThrottleMu.Lock()
	now := time.Now()
	elapsed := now.Sub(uploadProgressLastPush)

	if minInterval > 0 && elapsed < minInterval {
		if !uploadProgressScheduled {
			uploadProgressScheduled = true
			remaining := minInterval - elapsed
			time.AfterFunc(remaining, func() {
				uploadProgressThrottleMu.Lock()
				uploadProgressScheduled = false
				uploadProgressThrottleMu.Unlock()
				broadcastUploadTaskProgressThrottled(minInterval)
			})
		}
		uploadProgressThrottleMu.Unlock()
		return
	}
	uploadProgressLastPush = now
	uploadProgressThrottleMu.Unlock()

	var items []uploadProgressItem
	uploadingCount := 0
	queuedCount := 0
	pausedCount := 0
	completedCount := 0
	failedCount := 0
	totalCount := 0

	activeUploads.Range(func(key, value any) bool {
		if t, ok := value.(*HostUploadTask); ok && t != nil {
			status, uploaded, total, speed, percent := t.ProgressSnapshot()
			totalCount++
			switch status {
			case "UPLOADING":
				uploadingCount++
				var eta *int64
				if speed > 0 && total > uploaded {
					sec := int64(float64(total-uploaded) / speed)
					eta = &sec
				}
				items = append(items, uploadProgressItem{
					ID:       t.ID,
					Status:   status,
					Uploaded: uploaded,
					Total:    total,
					Percent:  percent,
					Speed:    speed,
					ETA:      eta,
				})
			case "QUEUED":
				queuedCount++
			case "PAUSED", "CANCELLED":
				pausedCount++
			case "COMPLETED":
				completedCount++
			case "FAILED":
				failedCount++
			}
		}
		return true
	})

	if automotion.Instance != nil {
		summary := automotion.Instance.GetProgressSummary()
		totalCount += summary.Total
		uploadingCount += summary.Uploading
		queuedCount += summary.Queued
		pausedCount += summary.Paused
		completedCount += summary.Completed
		failedCount += summary.Failed
		for _, t := range summary.Active {
			var eta *int64
			if t.Speed > 0 && t.Total > t.Uploaded {
				sec := int64(float64(t.Total-t.Uploaded) / t.Speed)
				eta = &sec
			}
			items = append(items, uploadProgressItem{
				ID:       t.ID,
				Status:   "UPLOADING",
				Uploaded: t.Uploaded,
				Total:    t.Total,
				Percent:  t.Percent,
				Speed:    t.Speed,
				ETA:      eta,
			})
		}
	}

	payload := sockr.Msg{
		"event": "upload/task-progress",
		"tasks": items,
		"metrics": map[string]int{
			"uploading": uploadingCount,
			"queued":    queuedCount,
			"paused":    pausedCount,
			"completed": completedCount,
			"failed":    failedCount,
			"total":     totalCount,
		},
	}

	automotionHub.BroadcastTopic("uploads", "upload/task-progress", payload)
}

func broadcastHostEvent(event string, payload sockr.Msg) {
	if automotionHub != nil {
		automotionHub.BroadcastTopic("uploads", event, payload)
	}
}

func loadPersistedHostUploads() {
	if engine.Instance == nil || engine.Instance.Repo() == nil {
		return
	}
	records, err := engine.Instance.Repo().GetAllHostUploads()
	if err != nil {
		logger.Warnf("Failed to load persisted host_uploads from SQLite: %v", err)
		return
	}

	var pendingToStart []*HostUploadTask
	var activeLoaded []*HostUploadTask
	var finishedLoaded []*HostUploadTask

	for _, rec := range records {
		t := &HostUploadTask{
			ID:           rec.ID,
			Hostname:     rec.Hostname,
			AccountTitle: rec.AccountTitle,
			Name:         rec.Name,
			FilePath:     rec.FilePath,
			FolderID:     rec.FolderID,
			Status:       rec.Status,
			Uploaded:     rec.Uploaded,
			Total:        rec.Total,
			Speed:        0,
			Percent:      rec.Percent,
			Error:        rec.Error,
			CreatedAt:    rec.CreatedAt,
			UpdatedAt:    rec.UpdatedAt,
		}

		// Automatically resume tasks that were in-flight (UPLOADING) or pending (QUEUED)
		if t.Status == "UPLOADING" || t.Status == "QUEUED" {
			filePath := t.FilePath
			stat, sErr := os.Stat(filePath)
			if sErr != nil {
				logger.Errorf("[Host] loadPersistedHostUploads: os.Stat failed: %v", sErr)
				alt := filepath.Join(config.GetDownloadDir(), filepath.Base(filePath))
				if altStat, altErr := os.Stat(alt); altErr == nil {
					filePath = alt
					stat = altStat
					sErr = nil
				}
			}

			if sErr == nil {
				t.FilePath = filePath
				t.Status = "QUEUED"
				t.Error = ""
				if stat != nil && stat.Size() > 0 {
					t.Total = stat.Size()
				}
				ctx, cancel := context.WithCancel(context.Background())
				t.Ctx = ctx
				t.Cancel = cancel
				saveHostUploadTask(t)
				pendingToStart = append(pendingToStart, t)
			} else {
				logger.Errorf("[Host] loadPersistedHostUploads error: %v", sErr)
				t.Status = "FAILED"
				t.Error = "Local file not found after restart"
				saveHostUploadTask(t)
			}
		}

		if isHostUploadFinished(t.Status) {
			// Temporarily keep raw ResultJSON in Result only for sorting/slicing; unmarshal only retained rows
			t.Result = rec.ResultJSON
			finishedLoaded = append(finishedLoaded, t)
		} else {
			if rec.ResultJSON != "" {
				var parsedResult any
				_ = json.Unmarshal([]byte(rec.ResultJSON), &parsedResult)
				t.Result = parsedResult
			}
			activeLoaded = append(activeLoaded, t)
		}
	}

	// Retain only the newest maxFinishedHostUploadsInMemory finished tasks in memory
	if len(finishedLoaded) > maxFinishedHostUploadsInMemory {
		sort.Slice(finishedLoaded, func(i, j int) bool {
			ti := finishedLoaded[i].UpdatedAt
			if ti.IsZero() {
				ti = finishedLoaded[i].CreatedAt
			}
			tj := finishedLoaded[j].UpdatedAt
			if tj.IsZero() {
				tj = finishedLoaded[j].CreatedAt
			}
			if !ti.Equal(tj) {
				return ti.After(tj)
			}
			if !finishedLoaded[i].CreatedAt.Equal(finishedLoaded[j].CreatedAt) {
				return finishedLoaded[i].CreatedAt.After(finishedLoaded[j].CreatedAt)
			}
			return finishedLoaded[i].ID > finishedLoaded[j].ID
		})
		finishedLoaded = finishedLoaded[:maxFinishedHostUploadsInMemory]
	}

	for _, t := range activeLoaded {
		activeUploads.Store(t.ID, t)
	}
	for _, t := range finishedLoaded {
		rawJSON, _ := t.Result.(string)
		t.Result = nil
		if rawJSON != "" {
			var parsedResult any
			_ = json.Unmarshal([]byte(rawJSON), &parsedResult)
			t.Result = parsedResult
		}
		activeUploads.Store(t.ID, t)
	}

	if len(records) > 0 {
		logger.Infof("Restored %d manual host upload task(s) from SQLite (retained %d active + %d finished in memory, %d queued to automatically start)",
			len(records), len(activeLoaded), len(finishedLoaded), len(pendingToStart))
	}

	// Automatically launch pending/interrupted host uploads (bounded by uploadqueue.Global)
	for _, task := range pendingToStart {
		go executeHostUpload(task)
	}
}

func saveHostUploadTask(task *HostUploadTask) {
	if task == nil || engine.Instance == nil || engine.Instance.Repo() == nil {
		return
	}
	task.mu.Lock()
	if task.CreatedAt.IsZero() {
		task.CreatedAt = time.Now()
	}
	task.UpdatedAt = time.Now()
	snap := &HostUploadTask{
		ID:           task.ID,
		Hostname:     task.Hostname,
		AccountTitle: task.AccountTitle,
		Name:         task.Name,
		FilePath:     task.FilePath,
		FolderID:     task.FolderID,
		Status:       task.Status,
		Uploaded:     task.Uploaded,
		Total:        task.Total,
		Speed:        task.Speed,
		Percent:      task.Percent,
		Result:       task.Result,
		Error:        task.Error,
		CreatedAt:    task.CreatedAt,
		UpdatedAt:    task.UpdatedAt,
	}
	task.mu.Unlock()

	resultStr := ""
	if snap.Result != nil {
		resultToStore := snap.Result
		switch v := resultToStore.(type) {
		case *copy2.FolderSyncSummary:
			resultToStore = compactFolderSyncSummary(v)
		case copy2.FolderSyncSummary:
			resultToStore = compactFolderSyncSummary(&v)
		}
		if b, err := json.Marshal(resultToStore); err == nil {
			resultStr = string(b)
		}
	}
	_ = engine.Instance.Repo().SaveHostUpload(&host_regiester.HostUploadRecord{
		ID:           snap.ID,
		Hostname:     snap.Hostname,
		AccountTitle: snap.AccountTitle,
		Name:         snap.Name,
		FilePath:     snap.FilePath,
		FolderID:     snap.FolderID,
		Status:       snap.Status,
		Uploaded:     snap.Uploaded,
		Total:        snap.Total,
		Speed:        snap.Speed,
		Percent:      snap.Percent,
		ResultJSON:   resultStr,
		Error:        snap.Error,
		CreatedAt:    snap.CreatedAt,
		UpdatedAt:    snap.UpdatedAt,
	})
	if isHostUploadFinished(snap.Status) {
		pruneFinishedHostUploads()
	}
}

func handleHostUploadList(c *sockr.Ctx) {
	var tasks []*HostUploadTask
	activeUploads.Range(func(key, value any) bool {
		if task, ok := value.(*HostUploadTask); ok && task != nil {
			tasks = append(tasks, task.SnapshotPtr())
		}
		return true
	})
	sort.Slice(tasks, func(i, j int) bool {
		if !tasks[i].CreatedAt.Equal(tasks[j].CreatedAt) {
			return tasks[i].CreatedAt.After(tasks[j].CreatedAt)
		}
		return tasks[i].ID > tasks[j].ID
	})
	totalCount := len(tasks)
	limit := int(sockr.PayloadInt64(c.Payload, "limit"))
	offset := int(sockr.PayloadInt64(c.Payload, "offset"))
	if limit > 0 {
		if offset < 0 {
			offset = 0
		}
		if offset >= len(tasks) {
			tasks = []*HostUploadTask{}
		} else {
			end := offset + limit
			if end > len(tasks) {
				end = len(tasks)
			}
			tasks = tasks[offset:end]
		}
	}
	c.Write(sockr.Msg{
		"status":      "ok",
		"tasks":       tasks,
		"total_count": totalCount,
	})
}

func handleUnifiedUploadList(c *sockr.Ctx) {
	var manualTasks []*HostUploadTask
	activeUploads.Range(func(key, value any) bool {
		if task, ok := value.(*HostUploadTask); ok && task != nil {
			manualTasks = append(manualTasks, task.SnapshotPtr())
		}
		return true
	})
	sort.Slice(manualTasks, func(i, j int) bool {
		if !manualTasks[i].CreatedAt.Equal(manualTasks[j].CreatedAt) {
			return manualTasks[i].CreatedAt.After(manualTasks[j].CreatedAt)
		}
		return manualTasks[i].ID > manualTasks[j].ID
	})

	var autoTasks []*automotion.AutoUploadTask
	if automotion.Instance != nil {
		autoTasks = automotion.Instance.GetTasks()
	}

	uploadingCount := 0
	queuedCount := 0
	pausedCount := 0
	completedCount := 0
	failedCount := 0

	for _, t := range manualTasks {
		switch t.Status {
		case "UPLOADING":
			uploadingCount++
		case "QUEUED":
			queuedCount++
		case "PAUSED", "CANCELLED":
			pausedCount++
		case "COMPLETED":
			completedCount++
		case "FAILED":
			failedCount++
		}
	}

	for _, t := range autoTasks {
		switch t.Status {
		case automotion.StatusUploading:
			uploadingCount++
		case automotion.StatusQueued:
			queuedCount++
		case automotion.StatusPaused:
			pausedCount++
		case automotion.StatusCompleted:
			completedCount++
		case automotion.StatusFailed:
			failedCount++
		}
	}

	totalCount := len(manualTasks) + len(autoTasks)

	statusFilter := strings.ToUpper(strings.TrimSpace(sockr.PayloadString(c.Payload, "status")))
	if statusFilter == "" {
		statusFilter = "UPLOADING"
	}

	var filteredManual []*HostUploadTask
	var filteredAuto []*automotion.AutoUploadTask

	if statusFilter == "ALL" {
		filteredManual = manualTasks
		filteredAuto = autoTasks
	} else {
		for _, t := range manualTasks {
			switch statusFilter {
			case "UPLOADING":
				if t.Status == "UPLOADING" || t.Status == "QUEUED" || t.Status == "PAUSED" {
					filteredManual = append(filteredManual, t)
				}
			case "QUEUED":
				if t.Status == "QUEUED" {
					filteredManual = append(filteredManual, t)
				}
			case "PAUSED":
				if t.Status == "PAUSED" || t.Status == "CANCELLED" {
					filteredManual = append(filteredManual, t)
				}
			case "COMPLETED":
				if t.Status == "COMPLETED" {
					filteredManual = append(filteredManual, t)
				}
			case "FAILED":
				if t.Status == "FAILED" {
					filteredManual = append(filteredManual, t)
				}
			}
		}

		for _, t := range autoTasks {
			switch statusFilter {
			case "UPLOADING":
				if t.Status == automotion.StatusUploading || t.Status == automotion.StatusQueued || t.Status == automotion.StatusPaused {
					filteredAuto = append(filteredAuto, t)
				}
			case "QUEUED":
				if t.Status == automotion.StatusQueued {
					filteredAuto = append(filteredAuto, t)
				}
			case "PAUSED":
				if t.Status == automotion.StatusPaused {
					filteredAuto = append(filteredAuto, t)
				}
			case "COMPLETED":
				if t.Status == automotion.StatusCompleted {
					filteredAuto = append(filteredAuto, t)
				}
			case "FAILED":
				if t.Status == automotion.StatusFailed {
					filteredAuto = append(filteredAuto, t)
				}
			}
		}
	}

	if filteredManual == nil {
		filteredManual = []*HostUploadTask{}
	}
	if filteredAuto == nil {
		filteredAuto = []*automotion.AutoUploadTask{}
	}

	c.Write(sockr.Msg{
		"status":     "ok",
		"manual":     filteredManual,
		"automotion": filteredAuto,
		"metrics": map[string]int{
			"uploading": uploadingCount,
			"queued":    queuedCount,
			"paused":    pausedCount,
			"completed": completedCount,
			"failed":    failedCount,
			"total":     totalCount,
		},
	})
}

func handleHostUploadDelete(c *sockr.Ctx) {
	uploadID := sockr.PayloadAs[string](c.Payload, "upload_id")
	if uploadID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "upload_id is required"})
		return
	}
	if taskVal, ok := activeUploads.Load(uploadID); ok {
		if task, ok := taskVal.(*HostUploadTask); ok && task != nil {
			task.mu.Lock()
			cancelFn := task.Cancel
			task.Ctx = nil
			task.Cancel = nil
			task.mu.Unlock()
			if cancelFn != nil {
				cancelFn()
			}
		}
		activeUploads.Delete(uploadID)
	}
	if engine.Instance != nil && engine.Instance.Repo() != nil {
		_ = engine.Instance.Repo().DeleteHostUpload(uploadID)
	}
	c.Write(sockr.Msg{"status": "ok", "message": "Upload deleted", "upload_id": uploadID})
	broadcastUploadTaskProgressThrottled(0)
}

func handleHostUploadClear(c *sockr.Ctx) {
	activeUploads.Range(func(key, value any) bool {
		if task, ok := value.(*HostUploadTask); ok && task != nil {
			st, _, _, _, _ := task.ProgressSnapshot()
			if st != "UPLOADING" && st != "QUEUED" && st != "PAUSED" {
				activeUploads.Delete(key)
			}
		}
		return true
	})
	if engine.Instance != nil && engine.Instance.Repo() != nil {
		_ = engine.Instance.Repo().ClearFinishedHostUploads()
	}
	c.Write(sockr.Msg{"status": "ok", "message": "Cleared finished host uploads"})
	broadcastUploadTaskProgressThrottled(0)
}

func handleUploadSetLimits(c *sockr.Ctx) {
	appCfg, err := config.GetAppConfig()
	if err != nil || appCfg == nil {
		def := config.GetDefaultAppConfig()
		appCfg = &def
	}

	if _, hasKey := c.Payload.Data["uploadLimit"]; hasKey {
		if ulLimit := sockr.PayloadInt64(c.Payload, "uploadLimit"); ulLimit >= 0 {
			appCfg.GlobalUploadLimit = ulLimit
		}
	}
	if maxActiveUL := int(sockr.PayloadInt64(c.Payload, "maxActiveUploads")); maxActiveUL > 0 {
		if maxActiveUL > 50 {
			maxActiveUL = 50
		}
		appCfg.MaxActiveUploads = maxActiveUL
	}

	config.EnsureAppDefaults(appCfg)
	if err := config.SaveAppConfig(appCfg); err != nil {
		logger.Errorf("[Upload] handleUploadSetLimits: config.SaveAppConfig failed: %v", err)
		c.Write(sockr.Msg{
			"status":  "error",
			"message": fmt.Sprintf("failed to save upload limits: %v", err),
		})
		return
	}

	progress.SetGlobalUploadLimit(appCfg.GlobalUploadLimit)
	if engine.Instance != nil {
		engine.Instance.SetGlobalLimits(appCfg.GlobalDownloadLimit, appCfg.GlobalUploadLimit)
	}
	if automotion.Instance != nil {
		automotion.Instance.SetMaxActiveUploads(appCfg.MaxActiveUploads)
	}
	uploadqueue.Global.SetLimit(appCfg.MaxActiveUploads)

	logger.Infof("[Upload] Updated upload limits: GlobalUploadLimit=%d B/s, MaxActiveUploads=%d",
		appCfg.GlobalUploadLimit, appCfg.MaxActiveUploads)

	c.Write(sockr.Msg{
		"status":           "ok",
		"message":          "Upload limits updated",
		"uploadLimit":      appCfg.GlobalUploadLimit,
		"maxActiveUploads": appCfg.MaxActiveUploads,
	})
}

func handleHostUploadCancel(c *sockr.Ctx) {
	uploadID := sockr.PayloadAs[string](c.Payload, "upload_id")
	if uploadID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "upload_id is required"})
		return
	}

	if taskVal, ok := activeUploads.Load(uploadID); ok {
		if task, ok := taskVal.(*HostUploadTask); ok && task != nil {
			wasCancelled, cancelFn, taskName, taskHost, taskFilePath, taskTotal := task.MarkCancelled()
			if cancelFn != nil {
				cancelFn()
			}
			saveHostUploadTask(task)
			if !wasCancelled {
				logger.Infof("[Host] Upload canceled by user: %s (%s)", taskName, taskHost)
				notifications.PublishAndLog(notifications.Notification{
					Type:        notifications.EventUploadPaused,
					Category:    notifications.CategoryUpload,
					Severity:    notifications.SeverityInfo,
					Title:       taskName,
					Message:     fmt.Sprintf("Upload canceled by user for %s on %s.", taskName, taskHost),
					TaskID:      uploadID,
					Host:        taskHost,
					FileName:    taskName,
					FileSize:    taskTotal,
					ActionLabel: "Upload Manager",
					ActionHref:  "/uploder",
				})
			}
			c.Write(sockr.Msg{"status": "ok", "message": "Upload canceled by user", "upload_id": uploadID})
			c.BroadcastEvent("host/upload-cancelled", sockr.Msg{
				"event":     "host/upload-cancelled",
				"upload_id": uploadID,
				"hostname":  taskHost,
				"filePath":  taskFilePath,
				"message":   "Canceled by user",
			})
			broadcastUploadTaskProgressThrottled(0)
			return
		}
	}

	c.Write(sockr.Msg{"status": "error", "message": "upload task not found or already finished"})
}

func localParentFolderName(p string) string {
	dir := filepath.Base(filepath.Dir(strings.TrimSpace(p)))
	if dir == "" || dir == "." || dir == "/" || dir == `\` {
		return ""
	}
	return dir
}

func handleHostUpload(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	title := sockr.PayloadAs[string](c.Payload, "title")
	filePath := sockr.PayloadAs[string](c.Payload, "file_path")
	folderID := sockr.PayloadAs[string](c.Payload, "folder_id")
	folderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "folder_name"))
	uploadID := sockr.PayloadAs[string](c.Payload, "upload_id")

	if uploadID == "" {
		uploadID = fmt.Sprintf("up_%d_%s", time.Now().UnixNano(), filepath.Base(filePath))
	}

	if hostname == "" || filePath == "" {
		c.Write(sockr.Msg{"status": "error", "message": "hostname and file_path are required"})
		return
	}

	// File Sandbox Guard: strictly reject any path escaping the download sandbox
	safePath, sErr := filemanager.ValidateSafePath(config.GetDownloadDir(), filePath)
	if sErr != nil {
		logger.Warnf("[Host] handleHostUpload blocked out-of-sandbox path %q: %v", filePath, sErr)
		c.Write(sockr.Msg{"status": "error", "message": sErr.Error()})
		return
	}
	filePath = safePath

	stat, err := os.Stat(filePath)
	if err != nil {
		logger.Errorf("[Host] handleHostUpload: os.Stat failed: %v", err)
		alt := filepath.Join(config.GetDownloadDir(), filepath.Base(filePath))
		if altStat, altErr := os.Stat(alt); altErr == nil {
			filePath = alt
			stat = altStat
			err = nil
		}
	}
	if err != nil {
		logger.Errorf("[Host] handleHostUpload error: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("file not found: %s", filePath)})
		return
	}

	srcFolderName := localParentFolderName(filePath)
	ctx, cancel := context.WithCancel(context.Background())
	now := time.Now()

	task := &HostUploadTask{
		ID:            uploadID,
		Hostname:      hostname,
		AccountTitle:  title,
		Name:          filepath.Base(filePath),
		FilePath:      filePath,
		FolderID:      folderID,
		FolderName:    folderName,
		SrcHostname:   "local",
		SrcFolderName: srcFolderName,
		Status:        "QUEUED",
		Total:         stat.Size(),
		CreatedAt:     now,
		UpdatedAt:     now,
		Ctx:           ctx,
		Cancel:        cancel,
	}
	activeUploads.Store(uploadID, task)
	saveHostUploadTask(task)

	c.Write(sockr.Msg{"status": "ok", "message": "Upload queued", "upload_id": uploadID, "status_name": "QUEUED"})
	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       uploadID,
		"hostname":        hostname,
		"account_title":   title,
		"folder_id":       folderID,
		"folder_name":     folderName,
		"src_hostname":    "local",
		"src_folder_name": srcFolderName,
		"filePath":        filePath,
		"status":          "QUEUED",
		"uploaded":        0,
		"total":           stat.Size(),
		"speed":           0,
		"percent":         0,
	})
	broadcastUploadTaskProgressThrottled(0)

	go executeHostUpload(task)
}

func executeHostUpload(task *HostUploadTask) {
	defer crashguard.Recover("host-upload")
	if task == nil {
		return
	}
	task.mu.Lock()
	if task.Ctx == nil {
		ctx, cancel := context.WithCancel(context.Background())
		task.Ctx = ctx
		task.Cancel = cancel
	}
	ctx := task.Ctx
	runCancel := task.Cancel
	uploadID := task.ID
	hostname := task.Hostname
	filePath := task.FilePath
	folderID := task.FolderID
	title := task.AccountTitle
	task.mu.Unlock()

	defer func() {
		task.mu.Lock()
		cancelFn := task.Cancel
		task.Ctx = nil
		task.Cancel = nil
		task.mu.Unlock()
		if cancelFn != nil {
			cancelFn()
		} else if runCancel != nil {
			runCancel()
		}
	}()

	stat, err := os.Stat(filePath)
	if err != nil {
		logger.Errorf("[Host] executeHostUpload: os.Stat failed: %v", err)
		alt := filepath.Join(config.GetDownloadDir(), filepath.Base(filePath))
		if altStat, altErr := os.Stat(alt); altErr == nil {
			filePath = alt
			stat = altStat
			task.mu.Lock()
			task.FilePath = alt
			task.mu.Unlock()
			err = nil
		}
	}
	if err != nil {
		logger.Errorf("[Host] executeHostUpload error: %v", err)
		errMsg := fmt.Sprintf("file not found: %s", filePath)
		task.MarkFailed(errMsg)
		saveHostUploadTask(task)
		pruneFinishedHostUploads()
		broadcastHostEvent("host/upload-error", sockr.Msg{
			"event":     "host/upload-error",
			"upload_id": uploadID,
			"hostname":  hostname,
			"filePath":  filePath,
			"message":   errMsg,
		})
		return
	}

	task.mu.Lock()
	if stat != nil && stat.Size() > 0 {
		task.Total = stat.Size()
	}
	task.Status = "QUEUED"
	queuedUploaded := task.Uploaded
	queuedTotal := task.Total
	queuedPercent := task.Percent
	task.mu.Unlock()
	saveHostUploadTask(task)
	task.mu.RLock()
	folderName := task.FolderName
	srcHostname := task.SrcHostname
	srcFolderName := task.SrcFolderName
	if srcHostname == "" {
		srcHostname = "local"
	}
	if srcFolderName == "" && srcHostname == "local" {
		srcFolderName = localParentFolderName(filePath)
	}
	task.mu.RUnlock()

	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       uploadID,
		"hostname":        hostname,
		"account_title":   title,
		"folder_id":       folderID,
		"folder_name":     folderName,
		"src_hostname":    srcHostname,
		"src_folder_name": srcFolderName,
		"filePath":        filePath,
		"status":          "QUEUED",
		"uploaded":        queuedUploaded,
		"total":           queuedTotal,
		"speed":           0,
		"percent":         queuedPercent,
	})

	if err := uploadqueue.Global.Acquire(ctx); err != nil {
		if errors.Is(err, context.Canceled) || ctx.Err() == context.Canceled {
			logger.Infof("[Host] Queued upload canceled by user: %s", filepath.Base(filePath))
		} else {
			logger.Errorf("[Host] executeHostUpload: uploadqueue.Global.Acquire failed: %v", err)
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

	fileName := filepath.Base(filePath)
	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventUploadStarted,
		Category:    notifications.CategoryUpload,
		Severity:    notifications.SeverityInfo,
		Title:       fileName,
		Message:     fmt.Sprintf("Started uploading %s to %s.", fileName, hostname),
		TaskID:      uploadID,
		Host:        hostname,
		FileName:    fileName,
		FileSize:    curTotal,
		ActionLabel: "Upload Manager",
		ActionHref:  "/uploder",
	})
	broadcastHostEvent("host/upload-start", sockr.Msg{
		"event":     "host/upload-start",
		"upload_id": uploadID,
		"hostname":  hostname,
		"filePath":  filePath,
		"file_name": fileName,
		"size":      curTotal,
	})
	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       uploadID,
		"hostname":        hostname,
		"account_title":   title,
		"folder_id":       folderID,
		"folder_name":     folderName,
		"src_hostname":    srcHostname,
		"src_folder_name": srcFolderName,
		"filePath":        filePath,
		"status":          "UPLOADING",
		"uploaded":        curUploaded,
		"total":           curTotal,
		"speed":           0,
		"percent":         curPercent,
	})
	broadcastUploadTaskProgressThrottled(0)

	var lastBroadcast time.Time
	progressCb := func(uploaded, total int64, speed, percent float64) {
		task.UpdateProgress(uploaded, total, speed, percent)

		broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)

		now := time.Now()
		if percent < 100 && now.Sub(lastBroadcast) < 1500*time.Millisecond {
			return
		}
		lastBroadcast = now

		broadcastHostEvent("host/upload-progress", sockr.Msg{
			"event":           "host/upload-progress",
			"upload_id":       uploadID,
			"hostname":        hostname,
			"account_title":   title,
			"folder_id":       folderID,
			"folder_name":     folderName,
			"src_hostname":    srcHostname,
			"src_folder_name": srcFolderName,
			"filePath":        filePath,
			"file_name":       fileName,
			"status":          "UPLOADING",
			"uploaded":        uploaded,
			"total":           total,
			"speed":           speed,
			"percent":         percent,
		})
	}

	driver, _, credErr := host_regiester.ResolveHostDriver(hostname, title)
	if credErr != nil {
		failedTotal := task.MarkFailed(credErr.Error())
		saveHostUploadTask(task)
		pruneFinishedHostUploads()
		broadcastUploadTaskProgressThrottled(0)
		notifications.PublishAndLog(notifications.Notification{
			Type:        notifications.EventUploadFailed,
			Category:    notifications.CategoryUpload,
			Severity:    notifications.SeverityError,
			Title:       fileName,
			Message:     credErr.Error(),
			TaskID:      uploadID,
			Host:        hostname,
			FileName:    fileName,
			FileSize:    failedTotal,
			ActionLabel: "Upload Manager",
			ActionHref:  "/uploder",
		})
		broadcastHostEvent("host/upload-error", sockr.Msg{
			"event":     "host/upload-error",
			"upload_id": uploadID,
			"hostname":  hostname,
			"filePath":  filePath,
			"message":   credErr.Error(),
		})
		return
	}

	result, err := driver.UploadFileFromFileWithContext(ctx, filePath, folderID, progressCb)

	if errors.Is(err, context.Canceled) || ctx.Err() == context.Canceled {
		wasCancelled, cancelFn, _, _, _, pausedTotal := task.MarkCancelled()
		if cancelFn != nil {
			cancelFn()
		}
		saveHostUploadTask(task)
		broadcastUploadTaskProgressThrottled(0)
		if !wasCancelled {
			logger.Infof("[Host] Upload canceled by user: %s (%s)", fileName, hostname)
			notifications.PublishAndLog(notifications.Notification{
				Type:        notifications.EventUploadPaused,
				Category:    notifications.CategoryUpload,
				Severity:    notifications.SeverityInfo,
				Title:       fileName,
				Message:     fmt.Sprintf("Upload canceled by user for %s on %s.", fileName, hostname),
				TaskID:      uploadID,
				Host:        hostname,
				FileName:    fileName,
				FileSize:    pausedTotal,
				ActionLabel: "Upload Manager",
				ActionHref:  "/uploder",
			})
		}
		broadcastHostEvent("host/upload-cancelled", sockr.Msg{
			"event":     "host/upload-cancelled",
			"upload_id": uploadID,
			"hostname":  hostname,
			"filePath":  filePath,
			"message":   "Canceled by user",
		})
		return
	}

	if err != nil {
		failedTotal := task.MarkFailed(err.Error())
		saveHostUploadTask(task)
		pruneFinishedHostUploads()
		broadcastUploadTaskProgressThrottled(0)
		notifications.PublishAndLog(notifications.Notification{
			Type:        notifications.EventUploadFailed,
			Category:    notifications.CategoryUpload,
			Severity:    notifications.SeverityError,
			Title:       fileName,
			Message:     err.Error(),
			TaskID:      uploadID,
			Host:        hostname,
			FileName:    fileName,
			FileSize:    failedTotal,
			ActionLabel: "Upload Manager",
			ActionHref:  "/uploder",
		})
		broadcastHostEvent("host/upload-error", sockr.Msg{
			"event":     "host/upload-error",
			"upload_id": uploadID,
			"hostname":  hostname,
			"filePath":  filePath,
			"message":   err.Error(),
		})
	} else {
		completedTotal := task.MarkCompleted(result)
		saveHostUploadTask(task)
		pruneFinishedHostUploads()
		cache.InvalidateHostAccountCache(hostname, title)
		broadcastUploadTaskProgressThrottled(0)

		watchURL := ""
		if resMap, ok := result.(map[string]any); ok {
			if u, ok := resMap["url"].(string); ok {
				watchURL = u
			}
		}
		actionLabel := "Upload Manager"
		actionHref := "/uploder"
		if watchURL != "" {
			actionLabel = "Watch Link"
			actionHref = ""
		}
		notifications.PublishAndLog(notifications.Notification{
			Type:        notifications.EventUploadCompleted,
			Category:    notifications.CategoryUpload,
			Severity:    notifications.SeveritySuccess,
			Title:       fileName,
			Message:     fmt.Sprintf("Successfully uploaded %s to %s.", fileName, hostname),
			TaskID:      uploadID,
			Host:        hostname,
			FileName:    fileName,
			FileSize:    completedTotal,
			URL:         watchURL,
			ActionLabel: actionLabel,
			ActionHref:  actionHref,
		})

		broadcastHostEvent("host/upload-complete", sockr.Msg{
			"event":     "host/upload-complete",
			"upload_id": uploadID,
			"hostname":  hostname,
			"filePath":  filePath,
			"result":    result,
		})
	}
}
