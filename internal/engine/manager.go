package engine

import (
	"context"
	"fmt"
	"path/filepath"
	"time"

	"uploaderplus/internal/bandwidth"
	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	cloudengine "uploaderplus/internal/engine/cloud"
	httpengine "uploaderplus/internal/engine/http"
	torrentengine "uploaderplus/internal/engine/torrent"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/recovery"
	"uploaderplus/internal/scheduler"
	"uploaderplus/pkg/logger"
)

// InitGlobalManager initializes the singleton DownloadManager.
func InitGlobalManager(dataDir, dbPath string) error {
	var err error
	once.Do(func() {
		m, initErr := NewDownloadManager(dataDir, dbPath)
		if initErr != nil {
			logger.Errorf("[Engine] InitGlobalManager: NewDownloadManager failed: %v", initErr)
			err = initErr
			return
		}
		Instance = m
	})
	return err
}

// NewDownloadManager instantiates and initializes all download manager components.
func NewDownloadManager(dataDir, dbPath string) (*DownloadManager, error) {
	repo, err := persistence.NewRepository(dbPath)
	if err != nil {
		logger.Errorf("[Engine] NewDownloadManager: persistence.NewRepository failed: %v", err)
		return nil, fmt.Errorf("failed to initialize repository: %w", err)
	}

	bus := events.NewBus()
	limiter := bandwidth.NewLimiter()
	registry := NewRegistry()

	// Initialize engines
	httpEng := httpengine.NewDownloader(repo, bus, limiter)
	registry.Register(httpEng)

	cloudEng := cloudengine.NewDownloader(repo, bus)
	registry.Register(cloudEng)

	btEnabled := config.IsBitTorrentEnabled()
	if btEnabled {
		torrentEng, tErr := torrentengine.NewDownloader(dataDir, repo, bus, limiter)
		if tErr != nil {
			logger.Errorf("[Engine] NewDownloadManager: torrentengine.NewDownloader failed: %v", tErr)
			repo.Close()
			return nil, fmt.Errorf("failed to initialize torrent engine: %w", tErr)
		}
		registry.Register(torrentEng)
	} else {
		logger.Info("[Engine] BitTorrent engine disabled by configuration (EnableBitTorrent=false); skipping torrent client startup.")
	}

	// Initialize scheduler with configured max active downloads (default: 5)
	maxActiveDL := 5
	if appCfg, err := config.GetAppConfig(); err == nil && appCfg != nil && appCfg.MaxActiveDownloads > 0 {
		maxActiveDL = appCfg.MaxActiveDownloads
	}
	sched := scheduler.NewScheduler(maxActiveDL, repo, bus, func(t events.EngineType) (events.Engine, error) {
		if t == events.EngineTypeTorrent && !btEnabled {
			return nil, fmt.Errorf("%w: BitTorrent engine is disabled (enable it in Settings -> BitTorrent Engine and restart)", events.ErrEngineDisabled)
		}
		return registry.Get(t)
	})

	// Run crash recovery subsystem asynchronously before draining the queue so startup is non-blocking
	rec := recovery.NewSubsystem(repo)

	dm := &DownloadManager{
		repo:           repo,
		eventBus:       bus,
		limiter:        limiter,
		registry:       registry,
		scheduler:      sched,
		recovery:       rec,
		dataDir:        dataDir,
		torrentEnabled: btEnabled,
		activeTasks:    make(map[string]events.Task),
		terminalTasks:  make(map[string]time.Time),
	}

	dm.registerActiveTaskTracker()

	// Run startup recovery and automatically resume / start recovered and queued downloads in background
	go func() {
		defer crashguard.Recover("engine-startup-recovery")
		if err := rec.RecoverOnStartup(); err != nil {
			logger.Warnf("Recovery subsystem notice: %v", err)
		}
		sched.ProcessQueue()
	}()

	return dm, nil
}

// IsBitTorrentEnabled returns whether the BitTorrent engine was started for this runtime.
func (m *DownloadManager) IsBitTorrentEnabled() bool {
	if m == nil {
		return false
	}
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.torrentEnabled
}

// registerActiveTaskTracker maintains an in-memory map of active task snapshots updated
// directly from EventBus events so 1s/2s telemetry never hits SQLite.
func (m *DownloadManager) registerActiveTaskTracker() {
	if m.eventBus == nil {
		return
	}
	const terminalTaskTTL = 60 * time.Second

	clearTerminal := func(evt events.Event) {
		if evt.Task == nil || evt.Task.ID == "" {
			return
		}
		m.activeMu.Lock()
		delete(m.terminalTasks, evt.Task.ID)
		m.activeMu.Unlock()
	}
	updateActive := func(evt events.Event) {
		if evt.Task == nil || evt.Task.ID == "" {
			return
		}
		snap := *evt.Task
		now := time.Now()
		m.activeMu.Lock()
		if ts, isTerm := m.terminalTasks[snap.ID]; isTerm {
			if now.Sub(ts) <= terminalTaskTTL {
				m.activeMu.Unlock()
				return
			}
			delete(m.terminalTasks, snap.ID)
		}
		switch snap.Status {
		case events.StatusDownloading, events.StatusStarting, events.StatusResuming:
			m.activeTasks[snap.ID] = snap
		default:
			delete(m.activeTasks, snap.ID)
		}
		m.activeMu.Unlock()
	}
	removeActive := func(evt events.Event) {
		if evt.Task == nil || evt.Task.ID == "" {
			return
		}
		now := time.Now()
		m.activeMu.Lock()
		delete(m.activeTasks, evt.Task.ID)
		m.terminalTasks[evt.Task.ID] = now
		for id, ts := range m.terminalTasks {
			if now.Sub(ts) > terminalTaskTTL {
				delete(m.terminalTasks, id)
			}
		}
		m.activeMu.Unlock()
	}

	m.eventBus.Subscribe(events.EventTaskCreated, clearTerminal)
	m.eventBus.Subscribe(events.EventTaskResumed, func(evt events.Event) {
		clearTerminal(evt)
		updateActive(evt)
	})
	m.eventBus.Subscribe(events.EventTaskProgress, updateActive)
	m.eventBus.Subscribe(events.EventTaskUpdated, updateActive)
	m.eventBus.Subscribe(events.EventTaskCompleted, removeActive)
	m.eventBus.Subscribe(events.EventTaskFailed, removeActive)
	m.eventBus.Subscribe(events.EventTaskPaused, removeActive)
	m.eventBus.Subscribe(events.EventTaskDeleted, removeActive)
}

// GetActiveDownloadSpeed returns the cumulative download and upload speeds (bytes/sec)
// of currently active downloads from memory without querying SQLite.
func (m *DownloadManager) GetActiveDownloadSpeed() (dl int64, ul int64) {
	m.activeMu.RLock()
	defer m.activeMu.RUnlock()
	for _, t := range m.activeTasks {
		dl += t.SpeedDL
		ul += t.SpeedUL
	}
	return dl, ul
}

// GetActiveTaskSnapshots returns value-copy snapshots of all active downloads from memory
// without querying SQLite.
func (m *DownloadManager) GetActiveTaskSnapshots() []events.Task {
	m.activeMu.RLock()
	defer m.activeMu.RUnlock()
	if len(m.activeTasks) == 0 {
		return nil
	}
	out := make([]events.Task, 0, len(m.activeTasks))
	for _, t := range m.activeTasks {
		out = append(out, t)
	}
	return out
}

// EventBus returns the EventBus instance.
func (m *DownloadManager) EventBus() *events.Bus {
	return m.eventBus
}

// Repo returns the underlying SQLite Repository instance.
func (m *DownloadManager) Repo() *persistence.Repository {
	return m.repo
}

// StopEngines gracefully stops active HTTP and BitTorrent download engines while SQLite remains open.
func (m *DownloadManager) StopEngines() {
	m.mu.Lock()
	defer m.mu.Unlock()

	// Stop active HTTP downloads first so writers flush/close before DB teardown
	if eng, err := m.registry.Get(events.EngineTypeHTTP); err == nil {
		if hEng, ok := eng.(*httpengine.Downloader); ok {
			hEng.Close()
		}
	}

	// Close cloud engine if present
	if eng, err := m.registry.Get(events.EngineTypeCloud); err == nil {
		if cEng, ok := eng.(*cloudengine.Downloader); ok {
			cEng.Close()
		}
	}

	// Close torrent engine if present
	if eng, err := m.registry.Get(events.EngineTypeTorrent); err == nil {
		if tEng, ok := eng.(*torrentengine.Downloader); ok {
			tEng.Close()
		}
	}
}

// CloseDB closes the underlying SQLite repository handle. Call after all loggers/engines have flushed.
func (m *DownloadManager) CloseDB() {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.repo != nil {
		_ = m.repo.Close()
	}
}

// Close gracefully terminates all background engines, flushes database handles, and saves session.
func (m *DownloadManager) Close() {
	m.StopEngines()
	m.CloseDB()
}

// ResolveHTTP probes an HTTP URL before starting a download (Gopeed Resolve step).
func (m *DownloadManager) ResolveHTTP(ctx context.Context, urlStr string, headers map[string]string) (*httpengine.ResolveResult, error) {
	eng, err := m.registry.Get(events.EngineTypeHTTP)
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.ResolveHTTP: m.registry.Get failed: %v", err)
		return nil, err
	}
	httpEng, ok := eng.(*httpengine.Downloader)
	if !ok {
		return nil, fmt.Errorf("HTTP engine not available")
	}
	return httpEng.Resolve(ctx, urlStr, headers)
}

// GetGlobalStats calculates cumulative download/upload speeds from in-memory active tasks.
func (m *DownloadManager) GetGlobalStats() torrentengine.GlobalStats {
	totalDL, totalUL := m.GetActiveDownloadSpeed()
	freeBytes := int64(0)
	if wd, err := filepath.Abs(m.dataDir); err == nil {
		_ = wd
	}

	return torrentengine.GlobalStats{
		DownloadSpeed: totalDL,
		UploadSpeed:   totalUL,
		DiskFree:      freeBytes,
	}
}

// SetGlobalLimits configures global bandwidth limits in bytes per second.
func (m *DownloadManager) SetGlobalLimits(downloadLimit, uploadLimit int64) {
	if m.limiter != nil {
		m.limiter.SetGlobalLimits(downloadLimit, uploadLimit)
	}
}

// SetMaxActiveDownloads configures maximum concurrent active downloads.
func (m *DownloadManager) SetMaxActiveDownloads(limit int) {
	if m.scheduler != nil {
		m.scheduler.SetMaxActiveDownloads(limit)
	}
}

// GetMaxActiveDownloads returns the maximum concurrent active downloads limit.
func (m *DownloadManager) GetMaxActiveDownloads() int {
	if m.scheduler != nil {
		return m.scheduler.GetMaxActiveDownloads()
	}
	return 5
}

// SetDataDir updates the default download directory managed by this instance.
func (m *DownloadManager) SetDataDir(dir string) {
	m.mu.Lock()
	m.dataDir = dir
	m.mu.Unlock()
	if eng, err := m.registry.Get(events.EngineTypeTorrent); err == nil {
		if tEng, ok := eng.(*torrentengine.Downloader); ok {
			tEng.SetDataDir(dir)
		}
	}
}
