package uploadqueue

import (
	"context"
	"sync"
)

// Queue coordinates concurrency limits across AutoMotion and manual host uploads.
type Queue struct {
	mu     sync.Mutex
	cond   *sync.Cond
	limit  int
	active int
}

// Global default queue instance with 5 concurrent slots.
var Global = NewQueue(5)

// NewQueue creates a new upload concurrency queue with the specified maximum active uploads.
func NewQueue(limit int) *Queue {
	if limit <= 0 {
		limit = 5
	}
	q := &Queue{limit: limit}
	q.cond = sync.NewCond(&q.mu)
	return q
}

// Acquire requests a slot to perform an upload. It blocks if active >= limit until a slot frees up
// or the context is cancelled. Uses context.AfterFunc once per call (zero watcher goroutines on wait).
func (q *Queue) Acquire(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}

	stop := context.AfterFunc(ctx, func() {
		q.mu.Lock()
		q.cond.Broadcast()
		q.mu.Unlock()
	})
	defer stop()

	q.mu.Lock()
	defer q.mu.Unlock()

	for q.active >= q.limit {
		if err := ctx.Err(); err != nil {
			return err
		}
		q.cond.Wait()
	}

	if err := ctx.Err(); err != nil {
		q.cond.Broadcast()
		return err
	}

	q.active++
	return nil
}

// Release yields an active upload slot and awakens any waiting queued tasks.
func (q *Queue) Release() {
	q.mu.Lock()
	if q.active > 0 {
		q.active--
	}
	q.cond.Broadcast()
	q.mu.Unlock()
}

// SetLimit updates the maximum allowed concurrent uploads and unblocks waiting tasks if increased.
func (q *Queue) SetLimit(newLimit int) {
	if newLimit <= 0 {
		newLimit = 5
	}
	q.mu.Lock()
	q.limit = newLimit
	q.cond.Broadcast()
	q.mu.Unlock()
}

// Limit returns the current maximum active uploads ceiling.
func (q *Queue) Limit() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.limit
}

// Active returns the count of currently running upload operations.
func (q *Queue) Active() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.active
}
