package engine

import (
	"sync"

	"uploaderplus/internal/bandwidth"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/recovery"
	"uploaderplus/internal/scheduler"
)

// DownloadManager is the central orchestrator for all download tasks and engines.
type DownloadManager struct {
	repo      *persistence.Repository
	eventBus  *events.Bus
	limiter   *bandwidth.Limiter
	registry  *Registry
	scheduler *scheduler.Scheduler
	recovery  *recovery.Subsystem
	dataDir   string

	activeMu      sync.RWMutex
	activeTasks   map[string]events.Task
	terminalTasks map[string]bool

	mu sync.RWMutex
}

var (
	Instance *DownloadManager
	once     sync.Once
	taskSeq  uint64
)
