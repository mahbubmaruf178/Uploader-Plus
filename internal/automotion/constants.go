package automotion

// Task execution status constants
const (
	StatusQueued    = "QUEUED"
	StatusUploading = "UPLOADING"
	StatusPaused    = "PAUSED"
	StatusCompleted = "COMPLETED"
	StatusFailed    = "FAILED"
)

// Default automotion configuration values
const (
	DefaultConfigPath = "./automotion.json"
	DefaultHost       = "doodstream"
)

// WebSocket broadcast event names
const (
	EventTaskQueued         = "automotion/task-queued"
	EventTaskStarted        = "automotion/task-started"
	EventTaskProgress       = "automotion/task-progress"
	EventTaskCompleted      = "automotion/task-completed"
	EventTaskFailed         = "automotion/task-failed"
	EventDuplicateUpload    = "automotion/duplicate-upload"
	EventHostUploadProgress = "host/upload-progress"
	EventHostUploadComplete = "host/upload-complete"
	EventHostUploadError    = "host/upload-error"
)
