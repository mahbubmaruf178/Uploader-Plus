package events

import (
	"time"
)

// Task defines the core unified download task model.
type Task struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	URL         string     `json:"url"`
	Destination string     `json:"destination"`
	Engine      EngineType `json:"engine"`
	Size        int64      `json:"size"`
	Downloaded  int64      `json:"downloaded"`
	Uploaded    int64      `json:"uploaded"`
	Status      TaskStatus `json:"status"`
	Progress    float64    `json:"progress"`
	SpeedDL     int64      `json:"speedDl"`
	SpeedUL     int64      `json:"speedUl"`
	ETA         int64      `json:"eta"`
	Error       string     `json:"error,omitempty"`
	Category    string     `json:"category,omitempty"`

	// Post-upload options
	DeleteAfterUpload bool `json:"deleteAfterUpload,omitempty"`
	SkipAutoUpload    bool `json:"skipAutoUpload,omitempty"`

	// HTTP specific options (Gopeed-style multi-connection & custom headers)
	Connections int               `json:"connections,omitempty"`
	Headers     map[string]string `json:"headers,omitempty"`
	AcceptRange bool              `json:"acceptRange,omitempty"`

	// Torrent specific metadata
	InfoHash       string `json:"infoHash,omitempty"`
	Magnet         string `json:"magnet,omitempty"`
	PeersConnected int    `json:"peersConnected"`
	PeersTotal     int    `json:"peersTotal"`
	Seeders        int    `json:"seeders"`

	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// HTTPSegment represents a byte range slice for multi-connection HTTP downloads.
type HTTPSegment struct {
	ID            string `json:"id"`
	TaskID        string `json:"taskId"`
	Index         int    `json:"index"`
	StartOffset   int64  `json:"startOffset"`
	EndOffset     int64  `json:"endOffset"`
	CurrentOffset int64  `json:"currentOffset"`
	Completed     bool   `json:"completed"`
	RetryCount    int    `json:"retryCount"`
}

// TorrentPiece represents a single piece state for BitTorrent downloads.
type TorrentPiece struct {
	TaskID     string `json:"taskId"`
	PieceIndex int    `json:"pieceIndex"`
	Completed  bool   `json:"completed"`
	Verified   bool   `json:"verified"`
}
