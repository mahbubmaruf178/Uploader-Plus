package notifications

import "time"

// Category classifies a user-facing notification for filtering in the UI.
type Category string

const (
	CategoryDownload Category = "DOWNLOAD"
	CategoryUpload   Category = "UPLOAD"
	CategoryError    Category = "ERROR"
	CategorySystem   Category = "SYSTEM"
)

// Severity represents the visual importance of a notification.
type Severity string

const (
	SeverityInfo    Severity = "info"
	SeveritySuccess Severity = "success"
	SeverityWarning Severity = "warn"
	SeverityError   Severity = "error"
)

// EventType identifies the specific domain action that emitted a notification.
type EventType string

const (
	EventDownloadStarted   EventType = "download.started"
	EventDownloadResumed   EventType = "download.resumed"
	EventDownloadPaused    EventType = "download.paused"
	EventDownloadCompleted EventType = "download.completed"
	EventDownloadFailed    EventType = "download.failed"

	EventUploadStarted   EventType = "upload.started"
	EventUploadPaused    EventType = "upload.paused"
	EventUploadCompleted EventType = "upload.completed"
	EventUploadFailed    EventType = "upload.failed"

	EventSystemAlert EventType = "system.alert"
)

// Notification is a structured user-facing notification dispatched through the Notification EventBus.
type Notification struct {
	ID          string         `json:"id"`
	Timestamp   time.Time      `json:"timestamp"`
	Type        EventType      `json:"type"`
	Category    Category       `json:"category"`
	Severity    Severity       `json:"severity"`
	Title       string         `json:"title"`
	Message     string         `json:"message"`
	TaskID      string         `json:"task_id,omitempty"`
	Host        string         `json:"host,omitempty"`
	FileName    string         `json:"file_name,omitempty"`
	FileSize    int64          `json:"file_size,omitempty"`
	SavedPath   string         `json:"saved_path,omitempty"`
	URL         string         `json:"url,omitempty"`
	ActionLabel string         `json:"action_label,omitempty"`
	ActionHref  string         `json:"action_href,omitempty"`
	Metadata    map[string]any `json:"metadata,omitempty"`
}

// Handler receives notifications published on the EventBus.
type Handler func(Notification)
