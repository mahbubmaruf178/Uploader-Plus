package recovery

import (
	"fmt"
	"os"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
	"uploaderplus/pkg/logger"
)

// Subsystem provides startup recovery and file system integrity reconciliation.
type Subsystem struct {
	repo *persistence.Repository
}

// NewSubsystem creates a Recovery Subsystem instance.
func NewSubsystem(repo *persistence.Repository) *Subsystem {
	return &Subsystem{repo: repo}
}

// RecoverOnStartup inspects database task records against disk files and repairs interrupted downloads.
func (r *Subsystem) RecoverOnStartup() error {
	tasks, err := r.repo.GetAllTasks()
	if err != nil {
		logger.Errorf("[Recovery] Subsystem.RecoverOnStartup: r.repo.GetAllTasks failed: %v", err)
		return fmt.Errorf("failed to fetch tasks for crash recovery: %w", err)
	}

	recoveredCount := 0
	for _, task := range tasks {
		// Only check tasks that were actively running or transitioning when app terminated
		if task.Status == events.StatusDownloading || task.Status == events.StatusStarting ||
			task.Status == events.StatusResuming || task.Status == events.StatusPausing {

			r.reconcileTask(task)
			recoveredCount++
		}
	}

	if recoveredCount > 0 {
		logger.Infof("Crash Recovery: reconciled %d interrupted task(s) to QUEUED state for automatic resume", recoveredCount)
	}

	return nil
}

// reconcileTask checks filesystem file existence, verifies byte size, and updates database status to QUEUED.
func (r *Subsystem) reconcileTask(task *events.Task) {
	partPath := task.Destination + ".part"
	finalPath := task.Destination

	// Case 1: For HTTP downloads (which write to .part and atomically rename on completion),
	// a full-size finalPath means rename succeeded right before crash.
	// Torrents write sparse files directly to finalPath (with first/last piece prioritized),
	// so they MUST always be re-queued for piece hash verification rather than marked complete by stat size.
	if task.Engine == events.EngineTypeHTTP || task.Engine == events.EngineTypeCloud {
		if info, err := os.Stat(finalPath); err == nil && !info.IsDir() && info.Size() >= task.Size && task.Size > 0 {
			task.Status = events.StatusCompleted
			task.Progress = 1.0
			task.Downloaded = info.Size()
			task.SpeedDL = 0
			task.SpeedUL = 0
			_ = r.repo.SaveTask(task)
			return
		}
	}

	// Case 2: Inspect partial .part file
	if info, err := os.Stat(partPath); err == nil {
		actualBytes := info.Size()
		if actualBytes < task.Downloaded {
			// Filesystem truncated unexpectedly; adjust durable downloaded counter
			task.Downloaded = actualBytes
			if task.Size > 0 {
				task.Progress = float64(actualBytes) / float64(task.Size)
			}
		}
	} else if !os.IsNotExist(err) {
		logger.Warnf("Recovery check error for task %s: %v", task.ID, err)
	}

	// Safely transition active state to QUEUED so scheduler automatically resumes it
	task.Status = events.StatusQueued
	task.SpeedDL = 0
	task.SpeedUL = 0
	_ = r.repo.SaveTask(task)
}
