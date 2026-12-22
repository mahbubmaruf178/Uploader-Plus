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

type uploadProgressSnapshot struct {
	items     []uploadProgressItem
	uploading int
	queued    int
	paused    int
	completed int
	failed    int
	total     int
}

func acquireUploadProgressBroadcastSlot(minInterval time.Duration) bool {
	uploadProgressThrottleMu.Lock()
	defer uploadProgressThrottleMu.Unlock()

	now := time.Now()
	elapsed := now.Sub(uploadProgressLastPush)
	if minInterval > 0 && elapsed < minInterval {
		if !uploadProgressScheduled {
			uploadProgressScheduled = true
			time.AfterFunc(minInterval-elapsed, func() {
				uploadProgressThrottleMu.Lock()
				uploadProgressScheduled = false
				uploadProgressThrottleMu.Unlock()
				broadcastUploadTaskProgressThrottled(minInterval)
			})
		}
		return false
	}
	uploadProgressLastPush = now
	return true
}

func computeUploadETA(uploaded, total int64, speed float64) *int64 {
	if speed > 0 && total > uploaded {
		sec := int64(float64(total-uploaded) / speed)
		return &sec
	}
	return nil
}

func (s *uploadProgressSnapshot) recordActiveTask(t *HostUploadTask) {
	status, uploaded, total, speed, percent := t.ProgressSnapshot()
	s.total++
	switch status {
	case "UPLOADING":
		s.uploading++
		s.items = append(s.items, uploadProgressItem{
			ID: t.ID, Status: status, Uploaded: uploaded, Total: total,
			Percent: percent, Speed: speed, ETA: computeUploadETA(uploaded, total, speed),
		})
	case "QUEUED":
		s.queued++
	case "PAUSED", "CANCELLED":
		s.paused++
	case "COMPLETED":
		s.completed++
	case "FAILED":
		s.failed++
	}
}

func (s *uploadProgressSnapshot) collectActiveUploads() {
	activeUploads.Range(func(key, value any) bool {
		if t, ok := value.(*HostUploadTask); ok && t != nil {
			s.recordActiveTask(t)
		}
		return true
	})
}

func (s *uploadProgressSnapshot) collectAutomotionProgress() {
	if automotion.Instance == nil {
		return
	}
	summary := automotion.Instance.GetProgressSummary()
	s.total += summary.Total
	s.uploading += summary.Uploading
	s.queued += summary.Queued
	s.paused += summary.Paused
	s.completed += summary.Completed
	s.failed += summary.Failed
	for _, t := range summary.Active {
		s.items = append(s.items, uploadProgressItem{
			ID:       t.ID,
			Status:   "UPLOADING",
			Uploaded: t.Uploaded,
			Total:    t.Total,
			Percent:  t.Percent,
			Speed:    t.Speed,
			ETA:      computeUploadETA(t.Uploaded, t.Total, t.Speed),
		})
	}
}

func broadcastUploadTaskProgressThrottled(minInterval time.Duration) {
	if automotionHub == nil || automotionHub.TopicClientCount("uploads") == 0 {
		return
	}
	if !acquireUploadProgressBroadcastSlot(minInterval) {
		return
	}
	var snap uploadProgressSnapshot
	snap.collectActiveUploads()
	snap.collectAutomotionProgress()

	payload := sockr.Msg{
		"event": "upload/task-progress",
		"tasks": snap.items,
		"metrics": map[string]int{
			"uploading": snap.uploading,
			"queued":    snap.queued,
			"paused":    snap.paused,
			"completed": snap.completed,
			"failed":    snap.failed,
			"total":     snap.total,
		},
	}
	automotionHub.BroadcastTopic("uploads", "upload/task-progress", payload)
}

func broadcastHostEvent(event string, payload sockr.Msg) {
	if automotionHub != nil {
		automotionHub.BroadcastTopic("uploads", event, payload)
	}
}

func hostUploadTaskFromRecord(rec *host_regiester.HostUploadRecord) *HostUploadTask {
	return &HostUploadTask{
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
}

func statHostUploadFile(filePath string) (string, os.FileInfo, error) {
	stat, err := os.Stat(filePath)
	if err == nil {
		return filePath, stat, nil
	}
	logger.Errorf("[Host] loadPersistedHostUploads: os.Stat failed: %v", err)
	alt := filepath.Join(config.GetDownloadDir(), filepath.Base(filePath))
	if altStat, altErr := os.Stat(alt); altErr == nil {
		return alt, altStat, nil
	}
	return filePath, nil, err
}

func isSyntheticTransferPath(filePath string) bool {
	s := strings.TrimSpace(filePath)
	return strings.HasPrefix(s, "[") || strings.Contains(s, "://")
}

func prepareResumedHostUpload(t *HostUploadTask) bool {
	if isSyntheticTransferPath(t.FilePath) {
		t.Status = "FAILED"
		t.Error = "Transfer interrupted by app restart (cannot auto-resume)"
		saveHostUploadTask(t)
		return false
	}
	filePath, stat, err := statHostUploadFile(t.FilePath)
	if err != nil {
		logger.Errorf("[Host] loadPersistedHostUploads error: %v", err)
		t.Status = "FAILED"
		t.Error = "Local file not found after restart"
		saveHostUploadTask(t)
		return false
	}
	t.FilePath = filePath
	t.Status = "QUEUED"
	t.Error = ""
	if stat != nil && stat.Size() > 0 {
		t.Total = stat.Size()
	}
	t.Ctx, t.Cancel = context.WithCancel(context.Background())
	saveHostUploadTask(t)
	return true
}

func unmarshalHostUploadResult(raw string) any {
	if raw == "" {
		return nil
	}
	var parsed any
	_ = json.Unmarshal([]byte(raw), &parsed)
	return parsed
}

func hostUploadSortTime(t *HostUploadTask) time.Time {
	if !t.UpdatedAt.IsZero() {
		return t.UpdatedAt
	}
	return t.CreatedAt
}

func retainRecentFinishedUploads(finished []*HostUploadTask) []*HostUploadTask {
	if len(finished) <= maxFinishedHostUploadsInMemory {
		return finished
	}
	sort.Slice(finished, func(i, j int) bool {
		ti, tj := hostUploadSortTime(finished[i]), hostUploadSortTime(finished[j])
		if !ti.Equal(tj) {
			return ti.After(tj)
		}
		if !finished[i].CreatedAt.Equal(finished[j].CreatedAt) {
			return finished[i].CreatedAt.After(finished[j].CreatedAt)
		}
		return finished[i].ID > finished[j].ID
	})
	return finished[:maxFinishedHostUploadsInMemory]
}

func partitionPersistedHostUploads(records []*host_regiester.HostUploadRecord) (active, finished, pending []*HostUploadTask) {
	for _, rec := range records {
		t := hostUploadTaskFromRecord(rec)
		// Automatically resume tasks that were in-flight (UPLOADING) or pending (QUEUED)
		if t.Status == "UPLOADING" || t.Status == "QUEUED" {
			if prepareResumedHostUpload(t) {
				pending = append(pending, t)
			}
		}
		if isHostUploadFinished(t.Status) {
			// Temporarily keep raw ResultJSON in Result only for sorting/slicing; unmarshal only retained rows
			t.Result = rec.ResultJSON
			finished = append(finished, t)
			continue
		}
		t.Result = unmarshalHostUploadResult(rec.ResultJSON)
		active = append(active, t)
	}
	return active, finished, pending
}

func storeRestoredHostUploads(activeLoaded, finishedLoaded []*HostUploadTask) {
	for _, t := range activeLoaded {
		activeUploads.Store(t.ID, t)
	}
	for _, t := range finishedLoaded {
		rawJSON, _ := t.Result.(string)
		t.Result = unmarshalHostUploadResult(rawJSON)
		activeUploads.Store(t.ID, t)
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
	activeLoaded, finishedLoaded, pendingToStart := partitionPersistedHostUploads(records)
	finishedLoaded = retainRecentFinishedUploads(finishedLoaded)
	storeRestoredHostUploads(activeLoaded, finishedLoaded)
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
	manualTasks := collectSortedManualUploadTasks()
	var autoTasks []*automotion.AutoUploadTask
	if automotion.Instance != nil {
		autoTasks = automotion.Instance.GetTasks()
	}
	metrics := computeUnifiedUploadMetrics(manualTasks, autoTasks)
	statusFilter := strings.ToUpper(strings.TrimSpace(sockr.PayloadString(c.Payload, "status")))
	if statusFilter == "" {
		statusFilter = "UPLOADING"
	}
	filteredManual, filteredAuto := filterUnifiedUploadTasks(manualTasks, autoTasks, statusFilter)
	c.Write(sockr.Msg{
		"status":     "ok",
		"manual":     filteredManual,
		"automotion": filteredAuto,
		"metrics":    metrics,
	})
}

func collectSortedManualUploadTasks() []*HostUploadTask {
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
	return manualTasks
}

func uploadStatusMetricKey(status string, includeCancelled bool) string {
	switch status {
	case "UPLOADING":
		return "uploading"
	case "QUEUED":
		return "queued"
	case "PAUSED":
		return "paused"
	case "CANCELLED":
		if includeCancelled {
			return "paused"
		}
	case "COMPLETED":
		return "completed"
	case "FAILED":
		return "failed"
	}
	return ""
}

func computeUnifiedUploadMetrics(manualTasks []*HostUploadTask, autoTasks []*automotion.AutoUploadTask) map[string]int {
	metrics := map[string]int{
		"uploading": 0, "queued": 0, "paused": 0,
		"completed": 0, "failed": 0, "total": len(manualTasks) + len(autoTasks),
	}
	for _, t := range manualTasks {
		if key := uploadStatusMetricKey(t.Status, true); key != "" {
			metrics[key]++
		}
	}
	for _, t := range autoTasks {
		if key := uploadStatusMetricKey(t.Status, false); key != "" {
			metrics[key]++
		}
	}
	return metrics
}

func matchesUploadStatusFilter(status, statusFilter string, includeCancelled bool) bool {
	switch statusFilter {
	case "UPLOADING":
		return status == "UPLOADING" || status == "QUEUED" || status == "PAUSED"
	case "QUEUED":
		return status == "QUEUED"
	case "PAUSED":
		return status == "PAUSED" || (includeCancelled && status == "CANCELLED")
	case "COMPLETED":
		return status == "COMPLETED"
	case "FAILED":
		return status == "FAILED"
	default:
		return false
	}
}

func filterUnifiedUploadTasks(manualTasks []*HostUploadTask, autoTasks []*automotion.AutoUploadTask, statusFilter string) ([]*HostUploadTask, []*automotion.AutoUploadTask) {
	filteredManual, filteredAuto := manualTasks, autoTasks
	if statusFilter != "ALL" {
		filteredManual, filteredAuto = nil, nil
		for _, t := range manualTasks {
			if matchesUploadStatusFilter(t.Status, statusFilter, true) {
				filteredManual = append(filteredManual, t)
			}
		}
		for _, t := range autoTasks {
			if matchesUploadStatusFilter(t.Status, statusFilter, false) {
				filteredAuto = append(filteredAuto, t)
			}
		}
	}
	if filteredManual == nil {
		filteredManual = []*HostUploadTask{}
	}
	if filteredAuto == nil {
		filteredAuto = []*automotion.AutoUploadTask{}
	}
	return filteredManual, filteredAuto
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

func matchesUploadTarget(existingPath, existingHost, existingAcc, filePath, hostname, title string) bool {
	if !strings.EqualFold(filepath.Clean(strings.TrimSpace(existingPath)), filepath.Clean(strings.TrimSpace(filePath))) {
		return false
	}
	if !strings.EqualFold(strings.TrimSpace(existingHost), strings.TrimSpace(hostname)) {
		return false
	}
	ea := strings.ToLower(strings.TrimSpace(existingAcc))
	ta := strings.ToLower(strings.TrimSpace(title))
	return ta == "" || ea == "" || ea == ta
}

func findDuplicateUploadTarget(filePath, hostname, title string) (bool, string, string) {
	var existingStatus string
	found := false
	activeUploads.Range(func(_, v any) bool {
		t, ok := v.(*HostUploadTask)
		if !ok || t == nil {
			return true
		}
		t.mu.Lock()
		st := t.Status
		isDup := (st == "QUEUED" || st == "UPLOADING" || st == "COMPLETED") &&
			matchesUploadTarget(t.FilePath, t.Hostname, t.AccountTitle, filePath, hostname, title)
		t.mu.Unlock()
		if isDup {
			found, existingStatus = true, st
			return false
		}
		return true
	})
	if found {
		return true, "Upload Manager", existingStatus
	}
	if automotion.Instance != nil {
		if dup, st := automotion.Instance.HasDuplicateUpload(filePath, hostname, title); dup {
			return true, "AutoMotion", st
		}
	}
	return false, "", ""
}

func emitDuplicateUploadPrompt(c *sockr.Ctx, filePath, hostname, title, folderID, folderName, source, existingStatus string) {
	fileName := filepath.Base(filePath)
	msg := fmt.Sprintf("%s already exists for %s (%s: %s)", fileName, hostname, source, existingStatus)
	payload := sockr.Msg{
		"status": "duplicate", "duplicate": true, "message": msg,
		"file_path": filePath, "file_name": fileName,
		"hostname": hostname, "title": title,
		"folder_id": folderID, "folder_name": folderName,
		"existing_status": existingStatus, "source": source,
	}
	c.Write(payload)
	c.WriteEvent("host/upload-duplicate", payload)
}

func hasActiveUploadForTarget(filePath, hostname, title string) (bool, string) {
	found := false
	activeUploads.Range(func(_, v any) bool {
		t, ok := v.(*HostUploadTask)
		if !ok || t == nil {
			return true
		}
		t.mu.Lock()
		active := t.Status == "QUEUED" || t.Status == "UPLOADING"
		matched := active && matchesUploadTarget(t.FilePath, t.Hostname, t.AccountTitle, filePath, hostname, title)
		t.mu.Unlock()
		if matched {
			found = true
			return false
		}
		return true
	})
	if found {
		return true, "Upload Manager"
	}
	if automotion.Instance != nil && automotion.Instance.HasActiveUpload(filePath, hostname, title) {
		return true, "AutoMotion"
	}
	return false, ""
}

func resolveValidatedUploadFile(filePath string) (string, os.FileInfo, error) {
	safePath, sErr := filemanager.ValidateSafePath(config.GetDownloadDir(), filePath)
	if sErr != nil {
		return "", nil, sErr
	}
	stat, err := os.Stat(safePath)
	if err == nil {
		return safePath, stat, nil
	}
	alt := filepath.Join(config.GetDownloadDir(), filepath.Base(safePath))
	if altStat, altErr := os.Stat(alt); altErr == nil {
		return alt, altStat, nil
	}
	return safePath, nil, fmt.Errorf("file not found: %s", safePath)
}

func enqueueManualHostUpload(c *sockr.Ctx, uploadID, hostname, title, filePath, folderID, folderName string, fileSize int64) {
	srcFolderName := localParentFolderName(filePath)
	ctx, cancel := context.WithCancel(context.Background())
	now := time.Now()
	task := &HostUploadTask{
		ID: uploadID, Hostname: hostname, AccountTitle: title, Name: filepath.Base(filePath),
		FilePath: filePath, FolderID: folderID, FolderName: folderName, SrcHostname: "local",
		SrcFolderName: srcFolderName, Status: "QUEUED", Total: fileSize,
		CreatedAt: now, UpdatedAt: now, Ctx: ctx, Cancel: cancel,
	}
	activeUploads.Store(uploadID, task)
	saveHostUploadTask(task)
	c.Write(sockr.Msg{"status": "ok", "message": "Upload queued", "upload_id": uploadID, "status_name": "QUEUED"})
	broadcastHostEvent("host/upload-progress", sockr.Msg{
		"event": "host/upload-progress", "upload_id": uploadID, "hostname": hostname,
		"account_title": title, "folder_id": folderID, "folder_name": folderName,
		"src_hostname": "local", "src_folder_name": srcFolderName, "filePath": filePath,
		"status": "QUEUED", "uploaded": 0, "total": fileSize, "speed": 0, "percent": 0,
	})
	broadcastUploadTaskProgressThrottled(0)
	go executeHostUpload(task)
}

func checkManualDuplicatePolicy(c *sockr.Ctx, filePath, hostname, title, folderID, folderName string, force bool) bool {
	if force {
		return false
	}
	policy := config.GetDuplicateUploadAction()
	if policy == config.DuplicateUploadAlways {
		return false
	}
	dup, source, st := findDuplicateUploadTarget(filePath, hostname, title)
	if !dup {
		return false
	}
	if policy == config.DuplicateUploadSkip {
		msg := fmt.Sprintf("Skipped duplicate upload: %s already exists for %s (%s: %s)", filepath.Base(filePath), hostname, source, st)
		logger.Infof("[Host] %s", msg)
		c.Write(sockr.Msg{"status": "skipped", "duplicate": true, "skipped": true, "message": msg})
		return true
	}
	emitDuplicateUploadPrompt(c, filePath, hostname, title, folderID, folderName, source, st)
	return true
}

func handleHostUpload(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	title := sockr.PayloadAs[string](c.Payload, "title")
	rawPath := sockr.PayloadAs[string](c.Payload, "file_path")
	folderID := sockr.PayloadAs[string](c.Payload, "folder_id")
	folderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "folder_name"))
	uploadID := sockr.PayloadAs[string](c.Payload, "upload_id")
	if hostname == "" || rawPath == "" {
		c.Write(sockr.Msg{"status": "error", "message": "hostname and file_path are required"})
		return
	}
	filePath, stat, err := resolveValidatedUploadFile(rawPath)
	if err != nil {
		logger.Warnf("[Host] handleHostUpload rejected path %q: %v", rawPath, err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if checkManualDuplicatePolicy(c, filePath, hostname, title, folderID, folderName, sockr.PayloadAs[bool](c.Payload, "force")) {
		return
	}
	if uploadID == "" {
		uploadID = fmt.Sprintf("up_%d_%s", time.Now().UnixNano(), filepath.Base(filePath))
	}
	enqueueManualHostUpload(c, uploadID, hostname, title, filePath, folderID, folderName, stat.Size())
}

type hostUploadExecMeta struct {
	uploadID      string
	hostname      string
	filePath      string
	folderID      string
	title         string
	folderName    string
	srcHostname   string
	srcFolderName string
}

func executeHostUpload(task *HostUploadTask) {
	defer crashguard.Recover("host-upload")
	if task == nil {
		return
	}
	ctx, runCancel, meta := initHostUploadExec(task)
	defer clearHostUploadCancel(task, runCancel)

	resolvedPath, stat, ok := resolveHostUploadSourcePath(task, meta.uploadID, meta.hostname, meta.filePath)
	if !ok {
		return
	}
	meta = markHostUploadQueued(task, resolvedPath, stat, meta)
	if !acquireHostUploadSlot(ctx, resolvedPath) {
		return
	}
	defer uploadqueue.Global.Release()

	fileName, ok := startHostUploadExecution(ctx, task, meta)
	if !ok {
		return
	}
	driver, _, credErr := host_regiester.ResolveHostDriver(meta.hostname, meta.title)
	if credErr != nil {
		failHostUploadDriverError(task, meta, fileName, credErr)
		return
	}
	result, err := driver.UploadFileFromFileWithContext(ctx, meta.filePath, meta.folderID, newHostUploadProgressCb(task, meta, fileName))
	finalizeHostUploadOutcome(ctx, task, result, err, meta.uploadID, meta.hostname, meta.title, meta.filePath, fileName)
}

func initHostUploadExec(task *HostUploadTask) (context.Context, context.CancelFunc, hostUploadExecMeta) {
	task.mu.Lock()
	defer task.mu.Unlock()
	if task.Ctx == nil {
		ctx, cancel := context.WithCancel(context.Background())
		task.Ctx = ctx
		task.Cancel = cancel
	}
	return task.Ctx, task.Cancel, hostUploadExecMeta{
		uploadID: task.ID,
		hostname: task.Hostname,
		filePath: task.FilePath,
		folderID: task.FolderID,
		title:    task.AccountTitle,
	}
}

func clearHostUploadCancel(task *HostUploadTask, runCancel context.CancelFunc) {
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
}

func markHostUploadQueued(task *HostUploadTask, filePath string, stat os.FileInfo, meta hostUploadExecMeta) hostUploadExecMeta {
	task.mu.Lock()
	if stat != nil && stat.Size() > 0 {
		task.Total = stat.Size()
	}
	task.Status = "QUEUED"
	queuedUploaded, queuedTotal, queuedPercent := task.Uploaded, task.Total, task.Percent
	meta.filePath = filePath
	meta.folderName = task.FolderName
	meta.srcHostname = task.SrcHostname
	if meta.srcHostname == "" {
		meta.srcHostname = "local"
	}
	meta.srcFolderName = task.SrcFolderName
	if meta.srcFolderName == "" && meta.srcHostname == "local" {
		meta.srcFolderName = localParentFolderName(filePath)
	}
	task.mu.Unlock()

	saveHostUploadTask(task)
	broadcastHostUploadProgress(meta, "", "QUEUED", queuedUploaded, queuedTotal, 0, queuedPercent)
	return meta
}

func broadcastHostUploadProgress(meta hostUploadExecMeta, fileName, status string, uploaded, total int64, speed, percent float64) {
	msg := sockr.Msg{
		"event":           "host/upload-progress",
		"upload_id":       meta.uploadID,
		"hostname":        meta.hostname,
		"account_title":   meta.title,
		"folder_id":       meta.folderID,
		"folder_name":     meta.folderName,
		"src_hostname":    meta.srcHostname,
		"src_folder_name": meta.srcFolderName,
		"filePath":        meta.filePath,
		"status":          status,
		"uploaded":        uploaded,
		"total":           total,
		"speed":           speed,
		"percent":         percent,
	}
	if fileName != "" {
		msg["file_name"] = fileName
	}
	broadcastHostEvent("host/upload-progress", msg)
}

func acquireHostUploadSlot(ctx context.Context, filePath string) bool {
	if err := uploadqueue.Global.Acquire(ctx); err != nil {
		if errors.Is(err, context.Canceled) || ctx.Err() == context.Canceled {
			logger.Infof("[Host] Queued upload canceled by user: %s", filepath.Base(filePath))
		} else {
			logger.Errorf("[Host] executeHostUpload: uploadqueue.Global.Acquire failed: %v", err)
		}
		return false
	}
	return true
}

func startHostUploadExecution(ctx context.Context, task *HostUploadTask, meta hostUploadExecMeta) (string, bool) {
	curStatus, curUploaded, curTotal, _, curPercent := task.ProgressSnapshot()
	if ctx.Err() != nil || curStatus == "PAUSED" || curStatus == "CANCELLED" {
		return "", false
	}
	task.mu.Lock()
	task.Status = "UPLOADING"
	task.UpdatedAt = time.Now()
	task.mu.Unlock()
	saveHostUploadTask(task)

	fileName := filepath.Base(meta.filePath)
	emitHostUploadStarted(meta.uploadID, meta.hostname, meta.title, meta.folderID, meta.folderName, meta.srcHostname, meta.srcFolderName, meta.filePath, fileName, curUploaded, curTotal, curPercent)
	return fileName, true
}

func newHostUploadProgressCb(task *HostUploadTask, meta hostUploadExecMeta, fileName string) func(int64, int64, float64, float64) {
	var broadcastMu sync.Mutex
	var lastBroadcast time.Time
	return func(uploaded, total int64, speed, percent float64) {
		task.UpdateProgress(uploaded, total, speed, percent)
		broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)

		broadcastMu.Lock()
		now := time.Now()
		if percent < 100 && now.Sub(lastBroadcast) < 1500*time.Millisecond {
			broadcastMu.Unlock()
			return
		}
		lastBroadcast = now
		broadcastMu.Unlock()

		broadcastHostUploadProgress(meta, fileName, "UPLOADING", uploaded, total, speed, percent)
	}
}

func failHostUploadDriverError(task *HostUploadTask, meta hostUploadExecMeta, fileName string, credErr error) {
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
		TaskID:      meta.uploadID,
		Host:        meta.hostname,
		FileName:    fileName,
		FileSize:    failedTotal,
		ActionLabel: "Upload Manager",
		ActionHref:  "/uploder",
	})
	broadcastHostEvent("host/upload-error", sockr.Msg{
		"event":     "host/upload-error",
		"upload_id": meta.uploadID,
		"hostname":  meta.hostname,
		"filePath":  meta.filePath,
		"message":   credErr.Error(),
	})
}

func resolveHostUploadSourcePath(task *HostUploadTask, uploadID, hostname, filePath string) (string, os.FileInfo, bool) {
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
		return "", nil, false
	}
	return filePath, stat, true
}

func emitHostUploadStarted(
	uploadID, hostname, title, folderID, folderName, srcHostname, srcFolderName, filePath, fileName string,
	curUploaded, curTotal int64, curPercent float64,
) {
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
}

func finalizeHostUploadCancelled(task *HostUploadTask, uploadID, hostname, filePath, fileName string) {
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
		"event": "host/upload-cancelled", "upload_id": uploadID,
		"hostname": hostname, "filePath": filePath, "message": "Canceled by user",
	})
}

func finalizeHostUploadFailed(task *HostUploadTask, err error, uploadID, hostname, filePath, fileName string) {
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
		"event": "host/upload-error", "upload_id": uploadID,
		"hostname": hostname, "filePath": filePath, "message": err.Error(),
	})
}

func finalizeHostUploadSuccess(task *HostUploadTask, result any, uploadID, hostname, title, filePath, fileName string) {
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
	actionLabel, actionHref := "Upload Manager", "/uploder"
	if watchURL != "" {
		actionLabel, actionHref = "Watch Link", ""
	}
	notifications.PublishAndLog(notifications.Notification{
		Type: notifications.EventUploadCompleted, Category: notifications.CategoryUpload,
		Severity: notifications.SeveritySuccess, Title: fileName,
		Message: fmt.Sprintf("Successfully uploaded %s to %s.", fileName, hostname),
		TaskID: uploadID, Host: hostname, FileName: fileName, FileSize: completedTotal,
		URL: watchURL, ActionLabel: actionLabel, ActionHref: actionHref,
	})
	broadcastHostEvent("host/upload-complete", sockr.Msg{
		"event": "host/upload-complete", "upload_id": uploadID,
		"hostname": hostname, "filePath": filePath, "result": result,
	})
}

func finalizeHostUploadOutcome(
	ctx context.Context, task *HostUploadTask, result any, err error,
	uploadID, hostname, title, filePath, fileName string,
) {
	if errors.Is(ctx.Err(), context.Canceled) {
		finalizeHostUploadCancelled(task, uploadID, hostname, filePath, fileName)
		return
	}
	if err != nil {
		finalizeHostUploadFailed(task, err, uploadID, hostname, filePath, fileName)
		return
	}
	finalizeHostUploadSuccess(task, result, uploadID, hostname, title, filePath, fileName)
}
