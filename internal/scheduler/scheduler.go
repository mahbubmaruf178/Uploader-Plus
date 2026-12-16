package scheduler

import (
	"context"
	"errors"
	"sort"
	"sync"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
	"uploaderplus/pkg/logger"
)

// Scheduler manages queued tasks and enforces concurrency limits.
type Scheduler struct {
	repo               *persistence.Repository
	eventBus           *events.Bus
	maxActiveDownloads int
	mu                 sync.Mutex
	activeCount        int
	engineResolver     func(events.EngineType) (events.Engine, error)
}

// NewScheduler creates a Scheduler instance.
func NewScheduler(maxActive int, repo *persistence.Repository, bus *events.Bus, resolver func(events.EngineType) (events.Engine, error)) *Scheduler {
	if maxActive <= 0 {
		maxActive = 5 // Default limit (5 at once)
	}
	s := &Scheduler{
		repo:               repo,
		eventBus:           bus,
		maxActiveDownloads: maxActive,
		engineResolver:     resolver,
	}

	// Listen for task completion/failure/pause/deletion to process remaining queue items
	bus.Subscribe(events.EventTaskCompleted, s.onTaskFinished)
	bus.Subscribe(events.EventTaskFailed, s.onTaskFinished)
	bus.Subscribe(events.EventTaskPaused, s.onTaskFinished)
	bus.Subscribe(events.EventTaskDeleted, s.onTaskFinished)

	return s
}

// GetMaxActiveDownloads returns the maximum active downloads limit.
func (s *Scheduler) GetMaxActiveDownloads() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.maxActiveDownloads
}

// SetMaxActiveDownloads updates maximum concurrency limit.
func (s *Scheduler) SetMaxActiveDownloads(limit int) {
	s.mu.Lock()
	if limit > 0 {
		s.maxActiveDownloads = limit
	}
	s.mu.Unlock()
	s.ProcessQueue()
}

// Enqueue marks a task as QUEUED and attempts to process queue.
func (s *Scheduler) Enqueue(ctx context.Context, task *events.Task) error {
	task.Status = events.StatusQueued
	if err := s.repo.SaveTask(task); err != nil {
		logger.Errorf("[Scheduler] Scheduler.Enqueue: s.repo.SaveTask failed: %v", err)
		return err
	}
	s.eventBus.Publish(events.Event{Type: events.EventTaskCreated, Task: task})

	s.ProcessQueue()
	return nil
}

// Requeue transitions an existing paused/failed task back to QUEUED so concurrency limits are enforced.
func (s *Scheduler) Requeue(ctx context.Context, task *events.Task) error {
	task.Status = events.StatusQueued
	task.Error = ""
	if err := s.repo.SaveTask(task); err != nil {
		logger.Errorf("[Scheduler] Scheduler.Requeue: s.repo.SaveTask failed: %v", err)
		return err
	}
	snap := *task
	s.eventBus.Publish(events.Event{Type: events.EventTaskResumed, Task: &snap})

	s.ProcessQueue()
	return nil
}

// ProcessQueue evaluates active downloads against concurrency limit and starts queued items FIFO.
func (s *Scheduler) ProcessQueue() {
	s.mu.Lock()
	defer s.mu.Unlock()

	tasks, err := s.repo.GetAllTasks()
	if err != nil {
		logger.Errorf("Scheduler failed to query tasks: %v", err)
		return
	}

	activeCount := 0
	var queued []*events.Task

	for _, task := range tasks {
		if task.Status == events.StatusDownloading || task.Status == events.StatusStarting || task.Status == events.StatusResuming {
			activeCount++
		} else if task.Status == events.StatusQueued {
			queued = append(queued, task)
		}
	}

	s.activeCount = activeCount

	slotsAvailable := s.maxActiveDownloads - activeCount
	if slotsAvailable <= 0 || len(queued) == 0 {
		return
	}

	// Process queued tasks FIFO (oldest CreatedAt first)
	sort.SliceStable(queued, func(i, j int) bool {
		return queued[i].CreatedAt.Before(queued[j].CreatedAt)
	})

	for i := 0; i < slotsAvailable && i < len(queued); i++ {
		t := queued[i]
		eng, err := s.engineResolver(t.Engine)
		if err != nil {
			if errors.Is(err, events.ErrEngineDisabled) {
				logger.Warnf("Scheduler paused queued task %s: %v", t.ID, err)
				t.Status = events.StatusPaused
				t.Error = "Paused: BitTorrent engine is disabled"
				_ = s.repo.SaveTask(t)
				snap := *t
				s.eventBus.Publish(events.Event{Type: events.EventTaskPaused, Task: &snap, Error: t.Error})
				continue
			}
			logger.Errorf("Scheduler failed resolving engine for task %s: %v", t.ID, err)
			t.Status = events.StatusFailed
			t.Error = err.Error()
			_ = s.repo.SaveTask(t)
			snap := *t
			s.eventBus.Publish(events.Event{Type: events.EventTaskFailed, Task: &snap, Error: err.Error()})
			continue
		}

		s.activeCount++
		t.Status = events.StatusStarting
		_ = s.repo.SaveTask(t)
		snap := *t
		s.eventBus.Publish(events.Event{Type: events.EventTaskUpdated, Task: &snap})

		go func(task *events.Task, engine events.Engine) {
			defer crashguard.Recover("scheduler-start-task")
			if err := engine.Start(context.Background(), task); err != nil {
				logger.Errorf("Scheduler error starting task %s: %v", task.ID, err)
				if current, getErr := s.repo.GetTask(task.ID); getErr == nil && current != nil && current.Status == events.StatusStarting {
					current.Status = events.StatusFailed
					current.Error = err.Error()
					_ = s.repo.SaveTask(current)
					failSnap := *current
					s.eventBus.Publish(events.Event{Type: events.EventTaskFailed, Task: &failSnap, Error: err.Error()})
				}
				s.ProcessQueue()
			}
		}(t, eng)
	}
}

func (s *Scheduler) onTaskFinished(event events.Event) {
	s.ProcessQueue()
}
