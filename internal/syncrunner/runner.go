package syncrunner

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	copy2 "uploaderplus/internal/copy"
	"uploaderplus/pkg/logger"
)

const (
	RunModeOnce  = "once"  // 1-time sync: runs only when triggered manually
	RunModeWatch = "watch" // watches folder on interval and syncs newly added/changed files

	StatusIdle      = "IDLE"
	StatusRunning   = "RUNNING"
	StatusCompleted = "COMPLETED"
	StatusFailed    = "FAILED"
)

// SyncTask represents a user-configured cloud folder sync task in the Task Runner.
type SyncTask struct {
	ID              string   `json:"id"`
	Name            string   `json:"name"`
	Enabled         bool     `json:"enabled"`
	RunMode         string   `json:"run_mode"`         // "once" | "watch"
	IntervalMinutes int      `json:"interval_minutes"` // poll interval when run_mode == "watch"
	Mode            string   `json:"mode"`             // "copy" | "sync" | "move"
	CompareMode     string   `json:"compare_mode"`     // "size_mtime" | "size_only" | "ignore_existing" | "update_newer"
	DeleteMode      string   `json:"delete_mode"`      // "never" | "after" | "during" | "before"
	MaxDelete       int      `json:"max_delete"`
	Transfers       int      `json:"transfers"`
	Checkers        int      `json:"checkers"`
	MaxRetries      int      `json:"max_retries"`
	DisableRetries  bool     `json:"disable_retries,omitempty"`
	IncludeGlobs    []string `json:"include_globs,omitempty"`
	ExcludeGlobs    []string `json:"exclude_globs,omitempty"`
	CreateEmpty     bool     `json:"create_empty_dirs,omitempty"`

	SrcHostname   string `json:"src_hostname"`
	SrcTitle      string `json:"src_title"`
	SrcFolderID   string `json:"src_folder_id"`
	SrcFolderName string `json:"src_folder_name"`
	DstHostname   string `json:"dst_hostname"`
	DstTitle      string `json:"dst_title"`
	DstFolderID   string `json:"dst_folder_id"`

	// Live / Last Run telemetry
	Status           string                    `json:"status"`
	LastRunAt        string                    `json:"last_run_at,omitempty"`
	NextRunAt        string                    `json:"next_run_at,omitempty"`
	LastMessage      string                    `json:"last_message,omitempty"`
	LastError        string                    `json:"last_error,omitempty"`
	LastCopied       int                       `json:"last_copied"`
	LastUpdated      int                       `json:"last_updated"`
	LastSkipped      int                       `json:"last_skipped"`
	LastDeleted      int                       `json:"last_deleted"`
	LastFailed       int                       `json:"last_failed"`
	TotalRuns        int                       `json:"total_runs"`
	TotalFilesSynced int                       `json:"total_files_synced"`
	CreatedAt        string                    `json:"created_at"`
	LiveProgress     *copy2.FolderSyncProgress `json:"live_progress,omitempty"`
}

// Callbacks decouples persistence, execution, and WebSocket event broadcasting.
type Callbacks struct {
	LoadRaw    func() (string, error)
	SaveRaw    func(raw string) error
	Execute    func(ctx context.Context, req copy2.CopyFolderRequest, cb copy2.FolderSyncProgressFunc) (*copy2.FolderSyncSummary, error)
	OnTask     func(task SyncTask)
	OnProgress func(taskID string, p copy2.FolderSyncProgress)
}

// NormalizeTask ensures clean defaults and bounds for a SyncTask.
func NormalizeTask(t SyncTask) SyncTask {
	t.ID = strings.TrimSpace(t.ID)
	if t.ID == "" {
		t.ID = fmt.Sprintf("synctask_%d", time.Now().UnixNano())
	}
	t.SrcHostname = strings.ToLower(strings.TrimSpace(t.SrcHostname))
	t.DstHostname = strings.ToLower(strings.TrimSpace(t.DstHostname))
	t.SrcTitle = strings.TrimSpace(t.SrcTitle)
	t.DstTitle = strings.TrimSpace(t.DstTitle)
	t.SrcFolderID = strings.TrimSpace(t.SrcFolderID)
	t.SrcFolderName = strings.TrimSpace(t.SrcFolderName)
	t.DstFolderID = strings.TrimSpace(t.DstFolderID)

	t.Name = strings.TrimSpace(t.Name)
	if t.Name == "" {
		folderLabel := t.SrcFolderName
		if folderLabel == "" {
			folderLabel = "Root"
		}
		t.Name = fmt.Sprintf("%s (%s -> %s)", folderLabel, t.SrcHostname, t.DstHostname)
	}

	switch strings.ToLower(strings.TrimSpace(t.RunMode)) {
	case RunModeWatch:
		t.RunMode = RunModeWatch
	default:
		t.RunMode = RunModeOnce
	}

	if t.IntervalMinutes <= 0 {
		t.IntervalMinutes = 15
	}
	if t.IntervalMinutes > 1440 {
		t.IntervalMinutes = 1440
	}

	req := copy2.NormalizeCopyFolderRequest(copy2.CopyFolderRequest{
		Mode:           t.Mode,
		CompareMode:    t.CompareMode,
		DeleteMode:     t.DeleteMode,
		MaxDelete:      t.MaxDelete,
		Transfers:      t.Transfers,
		Checkers:       t.Checkers,
		MaxRetries:     t.MaxRetries,
		DisableRetries: t.DisableRetries,
	})
	t.Mode = req.Mode
	t.CompareMode = req.CompareMode
	t.DeleteMode = req.DeleteMode
	t.MaxDelete = req.MaxDelete
	t.Transfers = req.Transfers
	t.Checkers = req.Checkers
	t.MaxRetries = req.MaxRetries
	t.DisableRetries = req.DisableRetries

	if t.Status == "" {
		t.Status = StatusIdle
	}
	if t.CreatedAt == "" {
		t.CreatedAt = time.Now().Format(time.RFC3339)
	}
	return t
}

// ToCopyFolderRequest builds an executable rclone-style CopyFolderRequest from a SyncTask.
func (t SyncTask) ToCopyFolderRequest(dryRun bool) copy2.CopyFolderRequest {
	return copy2.NormalizeCopyFolderRequest(copy2.CopyFolderRequest{
		Mode:          t.Mode,
		SrcHostname:   t.SrcHostname,
		SrcTitle:      t.SrcTitle,
		SrcFolderID:   t.SrcFolderID,
		SrcFolderName: t.SrcFolderName,
		DstHostname:   t.DstHostname,
		DstTitle:      t.DstTitle,
		DstFolderID:   t.DstFolderID,
		CompareMode:   t.CompareMode,
		DeleteMode:    t.DeleteMode,
		MaxDelete:     t.MaxDelete,
		Transfers:      t.Transfers,
		Checkers:       t.Checkers,
		MaxRetries:     t.MaxRetries,
		DisableRetries: t.DisableRetries,
		DryRun:         dryRun,
		IncludeGlobs:  append([]string(nil), t.IncludeGlobs...),
		ExcludeGlobs:  append([]string(nil), t.ExcludeGlobs...),
		CreateEmpty:   t.CreateEmpty,
	})
}

// Runner manages saved one-time and periodic folder-watch sync tasks.
type Runner struct {
	mu           sync.RWMutex
	tasks        []*SyncTask
	running      map[string]context.CancelFunc
	cb           Callbacks
	tickInterval time.Duration
}

// NewRunner creates a Task Runner manager.
func NewRunner(cb Callbacks) *Runner {
	if cb.Execute == nil {
		cb.Execute = copy2.CopyOrSyncFolderBetweenHosts
	}
	r := &Runner{
		tasks:        make([]*SyncTask, 0),
		running:      make(map[string]context.CancelFunc),
		cb:           cb,
		tickInterval: 15 * time.Second,
	}
	r.load()
	return r
}

func cloneTask(t *SyncTask) SyncTask {
	cp := *t
	cp.IncludeGlobs = append([]string(nil), t.IncludeGlobs...)
	cp.ExcludeGlobs = append([]string(nil), t.ExcludeGlobs...)
	if t.LiveProgress != nil {
		lp := *t.LiveProgress
		lp.ActiveTransfers = append([]string(nil), t.LiveProgress.ActiveTransfers...)
		cp.LiveProgress = &lp
	}
	return cp
}

func (r *Runner) load() {
	if r.cb.LoadRaw == nil {
		return
	}
	raw, err := r.cb.LoadRaw()
	if err != nil || strings.TrimSpace(raw) == "" {
		return
	}
	var parsed []SyncTask
	if err := json.Unmarshal([]byte(raw), &parsed); err != nil {
		logger.Errorf("[SyncRunner] failed to unmarshal saved tasks: %v", err)
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.tasks = make([]*SyncTask, 0, len(parsed))
	now := time.Now()
	for _, item := range parsed {
		norm := NormalizeTask(item)
		// Reset stale RUNNING status left over from an unexpected crash/restart
		if norm.Status == StatusRunning {
			norm.Status = StatusIdle
			norm.LiveProgress = nil
		}
		if norm.RunMode == RunModeWatch && norm.Enabled && norm.NextRunAt == "" {
			norm.NextRunAt = now.Add(time.Duration(norm.IntervalMinutes) * time.Minute).Format(time.RFC3339)
		}
		cp := norm
		r.tasks = append(r.tasks, &cp)
	}
}

func (r *Runner) persistLocked() {
	if r.cb.SaveRaw == nil {
		return
	}
	snap := make([]SyncTask, 0, len(r.tasks))
	for _, t := range r.tasks {
		cp := cloneTask(t)
		cp.LiveProgress = nil // keep persisted JSON compact
		snap = append(snap, cp)
	}
	encoded, err := json.Marshal(snap)
	if err != nil {
		logger.Errorf("[SyncRunner] marshal tasks failed: %v", err)
		return
	}
	if err := r.cb.SaveRaw(string(encoded)); err != nil {
		logger.Errorf("[SyncRunner] save tasks failed: %v", err)
	}
}

// Start runs the background scheduler loop for enabled `watch` tasks until ctx is canceled.
func (r *Runner) Start(ctx context.Context) {
	ticker := time.NewTicker(r.tickInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			r.StopAll()
			return
		case now := <-ticker.C:
			r.TriggerDueTasks(ctx, now)
		}
	}
}

// TriggerDueTasks checks all enabled `watch` tasks and starts any whose NextRunAt <= now.
// `once` tasks are NEVER triggered automatically.
func (r *Runner) TriggerDueTasks(ctx context.Context, now time.Time) int {
	var dueIDs []string
	r.mu.RLock()
	for _, t := range r.tasks {
		if !t.Enabled || t.RunMode != RunModeWatch {
			continue
		}
		if _, isRunning := r.running[t.ID]; isRunning {
			continue
		}
		if t.NextRunAt == "" {
			dueIDs = append(dueIDs, t.ID)
			continue
		}
		if nextTime, err := time.Parse(time.RFC3339, t.NextRunAt); err != nil || !now.Before(nextTime) {
			dueIDs = append(dueIDs, t.ID)
		}
	}
	r.mu.RUnlock()

	triggered := 0
	for _, id := range dueIDs {
		if _, err := r.RunTaskAsync(ctx, id); err == nil {
			triggered++
		}
	}
	return triggered
}

// ListTasks returns snapshots of all saved sync tasks.
func (r *Runner) ListTasks() []SyncTask {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]SyncTask, 0, len(r.tasks))
	for _, t := range r.tasks {
		out = append(out, cloneTask(t))
	}
	return out
}

// CreateTask adds a new task to the Task Runner.
func (r *Runner) CreateTask(t SyncTask) (SyncTask, error) {
	norm := NormalizeTask(t)
	if norm.SrcHostname == "" || norm.DstHostname == "" {
		return SyncTask{}, fmt.Errorf("src_hostname and dst_hostname are required")
	}
	if norm.RunMode == RunModeWatch && norm.Enabled {
		norm.NextRunAt = time.Now().Add(time.Duration(norm.IntervalMinutes) * time.Minute).Format(time.RFC3339)
	} else {
		norm.NextRunAt = ""
	}

	r.mu.Lock()
	cp := norm
	r.tasks = append([]*SyncTask{&cp}, r.tasks...)
	r.persistLocked()
	res := cloneTask(&cp)
	r.mu.Unlock()

	if r.cb.OnTask != nil {
		r.cb.OnTask(res)
	}
	return res, nil
}

// UpdateTask updates an existing task's configuration.
func (r *Runner) UpdateTask(t SyncTask) (SyncTask, error) {
	id := strings.TrimSpace(t.ID)
	if id == "" {
		return SyncTask{}, fmt.Errorf("task id is required")
	}

	r.mu.Lock()
	var found *SyncTask
	for _, existing := range r.tasks {
		if existing.ID == id {
			found = existing
			break
		}
	}
	if found == nil {
		r.mu.Unlock()
		return SyncTask{}, fmt.Errorf("task %s not found", id)
	}

	norm := NormalizeTask(t)
	// Preserve runtime telemetry
	norm.Status = found.Status
	norm.LastRunAt = found.LastRunAt
	norm.LastMessage = found.LastMessage
	norm.LastError = found.LastError
	norm.LastCopied = found.LastCopied
	norm.LastUpdated = found.LastUpdated
	norm.LastSkipped = found.LastSkipped
	norm.LastDeleted = found.LastDeleted
	norm.LastFailed = found.LastFailed
	norm.TotalRuns = found.TotalRuns
	norm.TotalFilesSynced = found.TotalFilesSynced
	norm.CreatedAt = found.CreatedAt
	norm.LiveProgress = found.LiveProgress

	if norm.RunMode == RunModeWatch && norm.Enabled {
		norm.NextRunAt = time.Now().Add(time.Duration(norm.IntervalMinutes) * time.Minute).Format(time.RFC3339)
	} else {
		norm.NextRunAt = ""
	}

	*found = norm
	r.persistLocked()
	res := cloneTask(found)
	r.mu.Unlock()

	if r.cb.OnTask != nil {
		r.cb.OnTask(res)
	}
	return res, nil
}

// DeleteTask stops any active run and removes the task.
func (r *Runner) DeleteTask(id string) error {
	r.StopTask(id)
	r.mu.Lock()
	idx := -1
	for i, t := range r.tasks {
		if t.ID == id {
			idx = i
			break
		}
	}
	if idx < 0 {
		r.mu.Unlock()
		return fmt.Errorf("task %s not found", id)
	}
	r.tasks = append(r.tasks[:idx], r.tasks[idx+1:]...)
	r.persistLocked()
	r.mu.Unlock()
	return nil
}

// StopTask cancels a running task if active.
func (r *Runner) StopTask(id string) bool {
	r.mu.Lock()
	cancel, ok := r.running[id]
	r.mu.Unlock()
	if ok && cancel != nil {
		cancel()
		return true
	}
	return false
}

// StopAll cancels all currently running tasks.
func (r *Runner) StopAll() {
	r.mu.Lock()
	cancels := make([]context.CancelFunc, 0, len(r.running))
	for _, fn := range r.running {
		cancels = append(cancels, fn)
	}
	r.mu.Unlock()
	for _, fn := range cancels {
		if fn != nil {
			fn()
		}
	}
}

// DryRunTask computes a non-destructive rclone diff preview for a saved task.
func (r *Runner) DryRunTask(ctx context.Context, id string) (*copy2.FolderSyncSummary, error) {
	r.mu.RLock()
	var target *SyncTask
	for _, t := range r.tasks {
		if t.ID == id {
			cp := cloneTask(t)
			target = &cp
			break
		}
	}
	r.mu.RUnlock()
	if target == nil {
		return nil, fmt.Errorf("task %s not found", id)
	}
	return r.cb.Execute(ctx, target.ToCopyFolderRequest(true), nil)
}

// RunTaskAsync launches a single execution of a saved task in a background goroutine.
func (r *Runner) RunTaskAsync(parentCtx context.Context, id string) (SyncTask, error) {
	r.mu.Lock()
	var target *SyncTask
	for _, t := range r.tasks {
		if t.ID == id {
			target = t
			break
		}
	}
	if target == nil {
		r.mu.Unlock()
		return SyncTask{}, fmt.Errorf("task %s not found", id)
	}
	if _, alreadyRunning := r.running[id]; alreadyRunning {
		snap := cloneTask(target)
		r.mu.Unlock()
		return snap, fmt.Errorf("task %q is already running", target.Name)
	}

	taskCtx, cancel := context.WithCancel(parentCtx)
	r.running[id] = cancel
	target.Status = StatusRunning
	target.LastError = ""
	target.LastMessage = "Scanning folders for new/changed files..."
	target.LiveProgress = &copy2.FolderSyncProgress{Phase: "scanning"}
	req := target.ToCopyFolderRequest(false)
	snap := cloneTask(target)
	r.mu.Unlock()

	if r.cb.OnTask != nil {
		r.cb.OnTask(snap)
	}

	go r.executeTask(taskCtx, cancel, id, req)
	return snap, nil
}

func (r *Runner) executeTask(ctx context.Context, cancel context.CancelFunc, id string, req copy2.CopyFolderRequest) {
	defer func() {
		cancel()
		r.mu.Lock()
		delete(r.running, id)
		r.mu.Unlock()
	}()

	summary, err := r.cb.Execute(ctx, req, r.newTaskProgressHandler(id))
	finalSnap, ok := r.finalizeTaskRun(id, time.Now(), summary, err, ctx.Err() != nil)
	if ok && r.cb.OnTask != nil {
		r.cb.OnTask(finalSnap)
	}
}

func (r *Runner) newTaskProgressHandler(id string) func(copy2.FolderSyncProgress) {
	var progressMu sync.Mutex
	var lastProgressEmit time.Time
	var lastProgressPhase string
	return func(p copy2.FolderSyncProgress) {
		if shouldThrottleProgress(&progressMu, &lastProgressEmit, &lastProgressPhase, p) {
			return
		}
		r.setTaskLiveProgress(id, p)
		if r.cb.OnProgress != nil {
			r.cb.OnProgress(id, p)
		}
	}
}

func shouldThrottleProgress(mu *sync.Mutex, lastEmit *time.Time, lastPhase *string, p copy2.FolderSyncProgress) bool {
	mu.Lock()
	defer mu.Unlock()
	now := time.Now()
	if (p.Phase == "transferring" || p.Phase == "scanning") && p.Phase == *lastPhase && p.Percent < 100 && now.Sub(*lastEmit) < 400*time.Millisecond {
		return true
	}
	*lastEmit = now
	*lastPhase = p.Phase
	return false
}

func (r *Runner) setTaskLiveProgress(id string, p copy2.FolderSyncProgress) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, t := range r.tasks {
		if t.ID == id {
			lp := p
			t.LiveProgress = &lp
			break
		}
	}
}

func (r *Runner) finalizeTaskRun(id string, finishedAt time.Time, summary *copy2.FolderSyncSummary, err error, canceled bool) (SyncTask, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()

	updated := r.findTaskLocked(id)
	if updated == nil {
		return SyncTask{}, false
	}
	updated.LastRunAt = finishedAt.Format(time.RFC3339)
	updated.LiveProgress = nil
	updated.TotalRuns++
	applyTaskSummaryCounts(updated, summary)
	applyTaskOutcome(updated, summary, err, canceled)
	if updated.RunMode == RunModeWatch && updated.Enabled {
		updated.NextRunAt = finishedAt.Add(time.Duration(updated.IntervalMinutes) * time.Minute).Format(time.RFC3339)
	} else {
		updated.NextRunAt = ""
	}
	r.persistLocked()
	return cloneTask(updated), true
}

func (r *Runner) findTaskLocked(id string) *SyncTask {
	for _, t := range r.tasks {
		if t.ID == id {
			return t
		}
	}
	return nil
}

func applyTaskSummaryCounts(updated *SyncTask, summary *copy2.FolderSyncSummary) {
	if summary == nil {
		return
	}
	updated.LastCopied = summary.CompletedFiles
	updated.LastUpdated = summary.UpdatedFiles
	updated.LastSkipped = summary.SkippedFiles
	updated.LastDeleted = summary.DeletedFiles
	updated.LastFailed = summary.FailedFiles
	updated.TotalFilesSynced += summary.CompletedFiles + summary.UpdatedFiles
}

func applyTaskOutcome(updated *SyncTask, summary *copy2.FolderSyncSummary, err error, canceled bool) {
	if err != nil {
		applyTaskErrorOutcome(updated, summary, err, canceled)
		return
	}
	if summary != nil && (summary.FailedFiles > 0 || len(summary.Errors) > 0) {
		updated.Status = StatusFailed
		if len(summary.Errors) > 0 {
			updated.LastError = strings.Join(summary.Errors, "; ")
		} else {
			updated.LastError = fmt.Sprintf("%d file(s) failed to sync", summary.FailedFiles)
		}
		updated.LastMessage = fmt.Sprintf("Failed (%d new, %d updated, %d skipped, %d failed)",
			summary.CompletedFiles, summary.UpdatedFiles, summary.SkippedFiles, summary.FailedFiles)
		return
	}
	applyTaskSuccessOutcome(updated, summary)
}

func applyTaskErrorOutcome(updated *SyncTask, summary *copy2.FolderSyncSummary, err error, canceled bool) {
	if canceled {
		updated.Status = StatusIdle
		updated.LastMessage = "Sync canceled by user"
		updated.LastError = ""
		return
	}
	updated.Status = StatusFailed
	updated.LastError = err.Error()
	if summary != nil && (summary.CompletedFiles > 0 || summary.UpdatedFiles > 0 || summary.FailedFiles > 0 || summary.SkippedFiles > 0) {
		updated.LastMessage = fmt.Sprintf("Failed (%d new, %d updated, %d skipped, %d failed)",
			summary.CompletedFiles, summary.UpdatedFiles, summary.SkippedFiles, summary.FailedFiles)
		return
	}
	updated.LastMessage = "Sync failed"
}

func applyTaskSuccessOutcome(updated *SyncTask, summary *copy2.FolderSyncSummary) {
	updated.Status = StatusCompleted
	updated.LastError = ""
	if summary == nil {
		return
	}
	if summary.CompletedFiles == 0 && summary.UpdatedFiles == 0 && summary.DeletedFiles == 0 {
		updated.LastMessage = fmt.Sprintf("Up to date (%d file(s) checked, 0 new)", summary.CheckedFiles)
		return
	}
	updated.LastMessage = fmt.Sprintf("Synced %d new, %d updated, %d skipped, %d deleted",
		summary.CompletedFiles, summary.UpdatedFiles, summary.SkippedFiles, summary.DeletedFiles)
}
