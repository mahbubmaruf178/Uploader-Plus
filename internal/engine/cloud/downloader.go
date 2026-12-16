package cloud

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
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/events"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/persistence"
	"uploaderplus/pkg/logger"
)

// DownloadFunc downloads a file from a cloud provider into dstPath while reporting live progress.
type DownloadFunc func(ctx context.Context, host, title, fileID, dstPath string, progressCb config.HostUploadProgressFunc) error

// Downloader implements events.Engine for native cloud drivers (MEGA, Telegram, Proton Drive)
// that require custom decryption or protocol streaming instead of multi-segment HTTP.
type Downloader struct {
	repo       *persistence.Repository
	eventBus   *events.Bus
	mu         sync.Mutex
	nextGen    uint64
	activeGen  map[string]uint64
	cancels    map[string]context.CancelFunc
	paused     map[string]bool
	canceled   map[string]bool
	downloadFn DownloadFunc
}

// NewDownloader instantiates a Cloud Downloader engine.
func NewDownloader(repo *persistence.Repository, bus *events.Bus) *Downloader {
	return &Downloader{
		repo:       repo,
		eventBus:   bus,
		activeGen:  make(map[string]uint64),
		cancels:    make(map[string]context.CancelFunc),
		paused:     make(map[string]bool),
		canceled:   make(map[string]bool),
		downloadFn: defaultDownloadFn,
	}
}

func defaultDownloadFn(ctx context.Context, host, title, fileID, dstPath string, progressCb config.HostUploadProgressFunc) error {
	canonHost := host_regiester.CanonicalHostID(host)
	cfg, err := host_regiester.GetAccountConfig(canonHost, title)
	if err != nil {
		return err
	}
	switch strings.ToLower(canonHost) {
	case "mega":
		return host_regiester.NewMegaManager(*cfg).DownloadFileToPath(ctx, fileID, dstPath, progressCb)
	case "telegram":
		return host_regiester.NewTelegramManager(*cfg).DownloadFileToPath(ctx, fileID, dstPath, progressCb)
	case "protondrive":
		return host_regiester.NewProtonDriveManager(cfg).DownloadFileToPath(ctx, fileID, dstPath, progressCb)
	default:
		return fmt.Errorf("unsupported native cloud download host: %s", canonHost)
	}
}

// ID returns the cloud engine identifier.
func (d *Downloader) ID() events.EngineType {
	return events.EngineTypeCloud
}

// Start begins downloading a cloud file using its native driver and emits live Download Manager events.
func (d *Downloader) Start(_ context.Context, task *events.Task) error {
	if task == nil {
		return fmt.Errorf("cloud download task is nil")
	}
	host := strings.ToLower(strings.TrimSpace(task.Headers["X-Cloud-Host"]))
	title := strings.TrimSpace(task.Headers["X-Cloud-Title"])
	fileID := strings.TrimSpace(task.Headers["X-Cloud-FileID"])
	if host == "" || fileID == "" {
		return d.failMissingMeta(task)
	}

	// Copy value so the background goroutine owns its own task snapshot without data races.
	cur := *task
	taskCtx, cancel := context.WithCancel(context.Background())
	gen := d.registerTask(cur.ID, cancel)
	d.markDownloading(&cur)
	go d.runDownload(&cur, taskCtx, cancel, gen, host, title, fileID)
	return nil
}

func (d *Downloader) failMissingMeta(task *events.Task) error {
	errMsg := "missing cloud download metadata (X-Cloud-Host / X-Cloud-FileID)"
	failSnap := *task
	failSnap.Status = events.StatusFailed
	failSnap.Error = errMsg
	failSnap.SpeedDL = 0
	failSnap.ETA = 0
	if d.repo != nil {
		_ = d.repo.UpdateTask(&failSnap)
	}
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{Type: events.EventTaskFailed, Task: &failSnap, Error: errMsg})
	}
	return fmt.Errorf("%s", errMsg)
}

func (d *Downloader) registerTask(taskID string, cancel context.CancelFunc) uint64 {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.activeGen == nil {
		d.activeGen = make(map[string]uint64)
	}
	if oldCancel, exists := d.cancels[taskID]; exists && oldCancel != nil {
		oldCancel()
	}
	d.nextGen++
	gen := d.nextGen
	d.activeGen[taskID] = gen
	d.cancels[taskID] = cancel
	delete(d.paused, taskID)
	delete(d.canceled, taskID)
	return gen
}

func (d *Downloader) markDownloading(cur *events.Task) {
	cur.Status = events.StatusDownloading
	cur.Error = ""
	cur.SpeedDL = 0
	cur.ETA = 0
	if d.repo != nil {
		_ = d.repo.UpdateTask(cur)
	}
	if d.eventBus != nil {
		startSnap := *cur
		d.eventBus.Publish(events.Event{Type: events.EventTaskProgress, Task: &startSnap})
	}
}

func (d *Downloader) cleanupGeneration(taskID string, cancel context.CancelFunc, gen uint64) {
	cancel()
	d.mu.Lock()
	if d.activeGen[taskID] == gen {
		delete(d.activeGen, taskID)
		delete(d.cancels, taskID)
		delete(d.paused, taskID)
		delete(d.canceled, taskID)
	}
	d.mu.Unlock()
}

func (d *Downloader) runDownload(cur *events.Task, taskCtx context.Context, cancel context.CancelFunc, gen uint64, host, title, fileID string) {
	defer crashguard.Recover("cloud-downloader")
	defer d.cleanupGeneration(cur.ID, cancel, gen)

	var curMu sync.Mutex
	if mkErr := os.MkdirAll(filepath.Dir(cur.Destination), 0o755); mkErr != nil {
		curMu.Lock()
		d.failTask(cur, fmt.Errorf("failed to create destination folder: %w", mkErr))
		curMu.Unlock()
		return
	}

	partPath := cur.Destination + ".part"
	_ = os.Remove(partPath)

	dlErr := d.resolveDownloadFn()(taskCtx, host, title, fileID, partPath, d.newProgressCallback(taskCtx, cur, &curMu))
	if d.isPausedOrCanceled(cur.ID) {
		_ = os.Remove(partPath)
		return
	}
	if dlErr == nil {
		dlErr = os.Rename(partPath, cur.Destination)
	}
	if dlErr != nil {
		d.handleDownloadError(cur, &curMu, partPath, host, dlErr)
		return
	}
	d.completeTask(cur, &curMu)
}

func (d *Downloader) resolveDownloadFn() DownloadFunc {
	if d.downloadFn != nil {
		return d.downloadFn
	}
	return defaultDownloadFn
}

func (d *Downloader) newProgressCallback(taskCtx context.Context, cur *events.Task, curMu *sync.Mutex) config.HostUploadProgressFunc {
	lastDBSave := time.Now()
	return func(downloaded, total int64, speed, percent float64) {
		if taskCtx.Err() != nil || d.isPausedOrCanceled(cur.ID) {
			return
		}
		curMu.Lock()
		applyCloudProgress(cur, downloaded, total, speed, percent)
		snap := *cur
		shouldSaveDB := d.repo != nil && time.Since(lastDBSave) >= 2*time.Second
		if shouldSaveDB {
			lastDBSave = time.Now()
		}
		curMu.Unlock()

		if shouldSaveDB {
			_ = d.repo.UpdateTask(&snap)
		}
		if d.eventBus != nil {
			d.eventBus.Publish(events.Event{Type: events.EventTaskProgress, Task: &snap})
		}
	}
}

func applyCloudProgress(cur *events.Task, downloaded, total int64, speed, percent float64) {
	if total > 0 {
		cur.Size = total
	}
	cur.Downloaded = downloaded

	var prog float64
	if total > 0 {
		prog = float64(downloaded) / float64(total)
	} else if percent > 0 {
		prog = percent / 100.0
	}
	if prog < 0 {
		prog = 0
	} else if prog > 1 {
		prog = 1
	}
	cur.Progress = prog
	cur.SpeedDL = int64(speed)
	if speed > 0 && total > downloaded {
		cur.ETA = int64(float64(total-downloaded) / speed)
	} else {
		cur.ETA = 0
	}
}

func (d *Downloader) handleDownloadError(cur *events.Task, curMu *sync.Mutex, partPath, host string, dlErr error) {
	_ = os.Remove(partPath)
	curMu.Lock()
	if errors.Is(dlErr, context.Canceled) {
		cur.Status = events.StatusCancelled
		cur.SpeedDL = 0
		cur.ETA = 0
		cancelSnap := *cur
		curMu.Unlock()
		if d.repo != nil {
			_ = d.repo.UpdateTask(&cancelSnap)
		}
		return
	}
	logger.Errorf("[CloudDownloader] Failed %s (%s): %v", cur.Name, host, dlErr)
	d.failTask(cur, dlErr)
	curMu.Unlock()
}

func (d *Downloader) completeTask(cur *events.Task, curMu *sync.Mutex) {
	curMu.Lock()
	finalSize := cur.Size
	if fi, statErr := os.Stat(cur.Destination); statErr == nil && fi.Size() >= 0 {
		finalSize = fi.Size()
	}
	cur.Status = events.StatusCompleted
	cur.Progress = 1.0
	cur.Size = finalSize
	cur.Downloaded = finalSize
	cur.SpeedDL = 0
	cur.ETA = 0
	cur.Error = ""
	doneSnap := *cur
	curMu.Unlock()
	if d.repo != nil {
		_ = d.repo.UpdateTask(&doneSnap)
	}
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{Type: events.EventTaskCompleted, Task: &doneSnap})
	}
}

func (d *Downloader) isPausedOrCanceled(taskID string) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.paused[taskID] || d.canceled[taskID]
}

func (d *Downloader) failTask(task *events.Task, err error) {
	task.Status = events.StatusFailed
	task.Error = err.Error()
	task.SpeedDL = 0
	task.ETA = 0
	snap := *task
	if d.repo != nil {
		_ = d.repo.UpdateTask(&snap)
	}
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{
			Type:  events.EventTaskFailed,
			Task:  &snap,
			Error: err.Error(),
		})
	}
}

// Pause halts an active cloud download and transitions it to PAUSED.
func (d *Downloader) Pause(_ context.Context, task *events.Task) error {
	if task == nil {
		return nil
	}
	d.mu.Lock()
	cancel, active := d.cancels[task.ID]
	if active {
		d.paused[task.ID] = true
	}
	d.mu.Unlock()

	if cancel != nil {
		cancel()
	}

	task.Status = events.StatusPaused
	task.SpeedDL = 0
	task.ETA = 0
	snap := *task
	if d.repo != nil {
		_ = d.repo.UpdateTask(&snap)
	}
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{Type: events.EventTaskPaused, Task: &snap})
	}
	return nil
}

// Resume restarts a paused or failed cloud download.
func (d *Downloader) Resume(ctx context.Context, task *events.Task) error {
	return d.Start(ctx, task)
}

// Cancel stops an active cloud download and deletes any partial file on disk.
func (d *Downloader) Cancel(_ context.Context, task *events.Task) error {
	if task == nil {
		return nil
	}
	d.mu.Lock()
	cancel, active := d.cancels[task.ID]
	if active {
		d.canceled[task.ID] = true
	}
	d.mu.Unlock()

	if cancel != nil {
		cancel()
	}
	if task.Destination != "" {
		_ = os.Remove(task.Destination + ".part")
	}
	return nil
}

// Close cancels all active cloud download transfers cleanly during shutdown.
func (d *Downloader) Close() {
	d.mu.Lock()
	cancels := make([]context.CancelFunc, 0, len(d.cancels))
	for id, fn := range d.cancels {
		d.canceled[id] = true
		if fn != nil {
			cancels = append(cancels, fn)
		}
	}
	d.mu.Unlock()

	for _, fn := range cancels {
		fn()
	}
}
