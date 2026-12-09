package uploadqueue

import (
	"context"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestQueue_ConcurrencyLimit(t *testing.T) {
	q := NewQueue(2)
	var activeNow int64
	var maxObserved int64
	var wg sync.WaitGroup

	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()

			if err := q.Acquire(ctx); err != nil {
				t.Errorf("Acquire error: %v", err)
				return
			}
			curr := atomic.AddInt64(&activeNow, 1)
			for {
				old := atomic.LoadInt64(&maxObserved)
				if curr <= old || atomic.CompareAndSwapInt64(&maxObserved, old, curr) {
					break
				}
			}

			time.Sleep(50 * time.Millisecond)
			atomic.AddInt64(&activeNow, -1)
			q.Release()
		}()
	}

	wg.Wait()

	if maxObserved > 2 {
		t.Fatalf("Expected max concurrency 2, got %d", maxObserved)
	}
}

func TestQueue_SetLimitDynamic(t *testing.T) {
	q := NewQueue(1)
	if q.Limit() != 1 {
		t.Fatalf("Expected limit 1, got %d", q.Limit())
	}

	q.SetLimit(5)
	if q.Limit() != 5 {
		t.Fatalf("Expected limit 5, got %d", q.Limit())
	}

	q.SetLimit(-1)
	if q.Limit() != 5 {
		t.Fatalf("Expected default fallback 5, got %d", q.Limit())
	}
}
