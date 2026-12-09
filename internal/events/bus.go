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

// Bus provides a thread-safe publish-subscribe event broker.
type Bus struct {
	mu          sync.RWMutex
	subscribers map[EventType][]EventHandler
}

// NewBus instantiates an EventBus instance.
func NewBus() *Bus {
	return &Bus{
		subscribers: make(map[EventType][]EventHandler),
	}
}

// Subscribe registers a handler for a specific event type.
func (b *Bus) Subscribe(eventType EventType, handler EventHandler) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.subscribers[eventType] = append(b.subscribers[eventType], handler)
}

// Publish dispatches an event to all registered subscriber callbacks asynchronously.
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

	for _, h := range handlers {
		handler := h
		go func(ev Event) {
			defer crashguard.Recover("eventbus:" + string(ev.Type))
			handler(ev)
		}(event)
	}
}
