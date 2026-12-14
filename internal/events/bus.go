package events

import (
	"sync"

	"uploaderplus/internal/crashguard"
)

// Event payload containing task state change metadata.
type Event struct {
	Type     EventType `json:"type"`
	Task     *Task     `json:"task"`
	FilePath string    `json:"file_path,omitempty"`
	Error    string    `json:"error,omitempty"`
}

// EventHandler is a callback function for processing events.
type EventHandler func(event Event)

const (
	busWorkerCount       = 8
	busQueueCapacity     = 1024
	busProgressHighWater = 512
)

type dispatchTask struct {
	handler EventHandler
	event   Event
}

// Bus provides a thread-safe publish-subscribe event broker.
type Bus struct {
	mu          sync.RWMutex
	subscribers map[EventType][]EventHandler
	queue       chan dispatchTask
	workerOnce  sync.Once
}

// NewBus instantiates an EventBus instance.
func NewBus() *Bus {
	return &Bus{
		subscribers: make(map[EventType][]EventHandler),
		queue:       make(chan dispatchTask, busQueueCapacity),
	}
}

func (b *Bus) ensureWorkers() {
	b.workerOnce.Do(func() {
		b.mu.Lock()
		if b.queue == nil {
			b.queue = make(chan dispatchTask, busQueueCapacity)
		}
		q := b.queue
		b.mu.Unlock()

		for i := 0; i < busWorkerCount; i++ {
			go func() {
				for item := range q {
					func(it dispatchTask) {
						defer crashguard.Recover("eventbus:" + string(it.event.Type))
						it.handler(it.event)
					}(item)
				}
			}()
		}
	})
}

// Subscribe registers a handler for a specific event type.
func (b *Bus) Subscribe(eventType EventType, handler EventHandler) {
	if handler == nil {
		return
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.subscribers == nil {
		b.subscribers = make(map[EventType][]EventHandler)
	}
	b.subscribers[eventType] = append(b.subscribers[eventType], handler)
}

// Publish dispatches an event to all registered subscriber callbacks asynchronously
// using a bounded worker pool to avoid spawning unbounded goroutines on high-frequency events.
func (b *Bus) Publish(event Event) {
	b.mu.RLock()
	orig, exists := b.subscribers[event.Type]
	if !exists || len(orig) == 0 {
		b.mu.RUnlock()
		return
	}
	handlers := make([]EventHandler, len(orig))
	copy(handlers, orig)
	b.mu.RUnlock()

	b.ensureWorkers()

	isProgress := event.Type == EventTaskProgress
	for _, h := range handlers {
		item := dispatchTask{handler: h, event: event}
		if isProgress && len(b.queue) >= busProgressHighWater {
			continue
		}
		select {
		case b.queue <- item:
		default:
			if isProgress {
				continue
			}
			// Fallback for critical lifecycle events when queue is saturated to prevent deadlocks or drops.
			go func(it dispatchTask) {
				defer crashguard.Recover("eventbus:" + string(it.event.Type))
				it.handler(it.event)
			}(item)
		}
	}
}
