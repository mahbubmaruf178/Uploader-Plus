package events

import "errors"

// EventType identifies the lifecycle event category.
type EventType string

const (
	EventTaskCreated   EventType = "download.created"
	EventTaskUpdated   EventType = "download.updated"
	EventTaskProgress  EventType = "download.progress"
	EventTaskCompleted EventType = "download.completed"
	EventFileCompleted EventType = "download.file.completed"
	EventTaskFailed    EventType = "download.failed"
	EventTaskPaused    EventType = "download.paused"
	EventTaskResumed   EventType = "download.resumed"
	EventTaskDeleted   EventType = "download.deleted"
)

// TaskStatus represents the lifecycle state of a download task.
type TaskStatus string

const (
	StatusQueued      TaskStatus = "QUEUED"
	StatusStarting    TaskStatus = "STARTING"
	StatusDownloading TaskStatus = "DOWNLOADING"
	StatusPausing     TaskStatus = "PAUSING"
	StatusPaused      TaskStatus = "PAUSED"
	StatusResuming    TaskStatus = "RESUMING"
	StatusCompleted   TaskStatus = "COMPLETED"
	StatusFailed      TaskStatus = "FAILED"
	StatusCancelled   TaskStatus = "CANCELLED"
)

// EngineType defines the transport protocol engine used for a download.
type EngineType string

const (
	EngineTypeHTTP    EngineType = "HTTP"
	EngineTypeTorrent EngineType = "TORRENT"
	EngineTypeCloud   EngineType = "CLOUD"
)

// ErrEngineDisabled indicates a configured download engine has been turned off in settings.
var ErrEngineDisabled = errors.New("download engine is disabled")
