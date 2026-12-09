package events

import "context"

// Engine is the interface that all download transport engines must implement.
type Engine interface {
	ID() EngineType
	Start(ctx context.Context, task *Task) error
	Pause(ctx context.Context, task *Task) error
	Resume(ctx context.Context, task *Task) error
	Cancel(ctx context.Context, task *Task) error
}
