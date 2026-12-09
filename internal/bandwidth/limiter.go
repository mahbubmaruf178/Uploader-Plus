package bandwidth

import (
	"context"
	"sync"
	"sync/atomic"

	"golang.org/x/time/rate"
)

// Limiter manages bandwidth rate limits across global and per-download scopes.
type Limiter struct {
	hasDL     atomic.Bool
	hasUL     atomic.Bool
	mu        sync.RWMutex
	globalDL  *rate.Limiter
	globalUL  *rate.Limiter
	downloadDL map[string]*rate.Limiter
	downloadUL map[string]*rate.Limiter
}

// NewLimiter initializes a rate Limiter instance.
func NewLimiter() *Limiter {
	return &Limiter{
		downloadDL: make(map[string]*rate.Limiter),
		downloadUL: make(map[string]*rate.Limiter),
	}
}

const minLimiterBurst = 64 * 1024 // 64 KiB minimum burst so chunks never exceed burst

func newByteLimiter(bytesPerSec int64) *rate.Limiter {
	burst := int(bytesPerSec)
	if burst < minLimiterBurst {
		burst = minLimiterBurst
	}
	return rate.NewLimiter(rate.Limit(bytesPerSec), burst)
}

func waitChunked(ctx context.Context, lim *rate.Limiter, n int) error {
	if lim == nil || n <= 0 {
		return nil
	}
	burst := lim.Burst()
	if burst <= 0 {
		burst = minLimiterBurst
	}
	remaining := n
	for remaining > 0 {
		chunk := remaining
		if chunk > burst {
			chunk = burst
		}
		if err := lim.WaitN(ctx, chunk); err != nil {
			return err
		}
		remaining -= chunk
	}
	return nil
}

// SetGlobalLimits updates maximum byte rates per second for download and upload.
// A rate of 0 indicates unlimited speed.
func (l *Limiter) SetGlobalLimits(dlBytesPerSec, ulBytesPerSec int64) {
	l.mu.Lock()
	defer l.mu.Unlock()

	if dlBytesPerSec > 0 {
		l.globalDL = newByteLimiter(dlBytesPerSec)
	} else {
		l.globalDL = nil
	}

	if ulBytesPerSec > 0 {
		l.globalUL = newByteLimiter(ulBytesPerSec)
	} else {
		l.globalUL = nil
	}

	l.hasDL.Store(l.globalDL != nil || len(l.downloadDL) > 0)
	l.hasUL.Store(l.globalUL != nil || len(l.downloadUL) > 0)
}

// SetTaskLimits sets task-specific download and upload rate limits in bytes per second.
func (l *Limiter) SetTaskLimits(taskID string, dlBytesPerSec, ulBytesPerSec int64) {
	l.mu.Lock()
	defer l.mu.Unlock()

	if dlBytesPerSec > 0 {
		l.downloadDL[taskID] = newByteLimiter(dlBytesPerSec)
	} else {
		delete(l.downloadDL, taskID)
	}

	if ulBytesPerSec > 0 {
		l.downloadUL[taskID] = newByteLimiter(ulBytesPerSec)
	} else {
		delete(l.downloadUL, taskID)
	}

	l.hasDL.Store(l.globalDL != nil || len(l.downloadDL) > 0)
	l.hasUL.Store(l.globalUL != nil || len(l.downloadUL) > 0)
}

// WaitDownload blocks until n bytes are permitted to be downloaded for taskID under rate constraints.
func (l *Limiter) WaitDownload(ctx context.Context, taskID string, n int) error {
	if !l.hasDL.Load() || n <= 0 {
		return nil
	}

	l.mu.RLock()
	gDL := l.globalDL
	tDL := l.downloadDL[taskID]
	l.mu.RUnlock()

	if gDL != nil {
		if err := waitChunked(ctx, gDL, n); err != nil {
			return err
		}
	}

	if tDL != nil {
		if err := waitChunked(ctx, tDL, n); err != nil {
			return err
		}
	}

	return nil
}

// WaitUpload blocks until n bytes are permitted to be uploaded for taskID under rate constraints.
func (l *Limiter) WaitUpload(ctx context.Context, taskID string, n int) error {
	if !l.hasUL.Load() || n <= 0 {
		return nil
	}

	l.mu.RLock()
	gUL := l.globalUL
	tUL := l.downloadUL[taskID]
	l.mu.RUnlock()

	if gUL != nil {
		if err := waitChunked(ctx, gUL, n); err != nil {
			return err
		}
	}

	if tUL != nil {
		if err := waitChunked(ctx, tUL, n); err != nil {
			return err
		}
	}

	return nil
}
