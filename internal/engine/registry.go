package engine

import (
	"fmt"
	"sync"

	"uploaderplus/internal/events"
)

// Registry manages registered download transport engines.
type Registry struct {
	mu      sync.RWMutex
	engines map[events.EngineType]events.Engine
}

// NewRegistry initializes an Engine Registry.
func NewRegistry() *Registry {
	return &Registry{
		engines: make(map[events.EngineType]events.Engine),
	}
}

// Register registers an Engine implementation.
func (r *Registry) Register(engine events.Engine) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.engines[engine.ID()] = engine
}

// Get retrieves an Engine for the specified EngineType.
func (r *Registry) Get(engineType events.EngineType) (events.Engine, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	eng, exists := r.engines[engineType]
	if !exists {
		return nil, fmt.Errorf("engine %s not registered", engineType)
	}
	return eng, nil
}
