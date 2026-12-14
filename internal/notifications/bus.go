package notifications

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"uploaderplus/pkg/logger"
)

const (
	maxInMemoryNotifications = 1000
	hydrateLimit             = 500
	maxPersistedRows         = 5000
	dbQueueCapacity          = 512
	dispatchQueueCapacity    = 512
	pruneEveryInserts        = 200
)

type dbOp struct {
	fn   func(db *sql.DB)
	done chan struct{}
}

type dispatchItem struct {
	notif     Notification
	typed     []Handler
	wildcards []Handler
}

// Bus is a dedicated, thread-safe EventBus and persistent store for user-facing notifications.
// It is completely decoupled from pkg/logger so developer/system logs never pollute user notifications.
type Bus struct {
	subMu       sync.RWMutex
	subscribers map[EventType][]Handler
	allSubs     []Handler

	dispatchCh         chan dispatchItem
	dispatchWorkerOnce sync.Once

	itemsMu sync.RWMutex
	items   []Notification
	seq     uint64

	dbMu         sync.RWMutex
	db           *sql.DB
	dbOps        chan dbOp
	dbWorkerOnce sync.Once
	insertCount  uint64
}

// DefaultBus is the global Notification EventBus instance.
var DefaultBus = NewBus()

// NewBus instantiates a new Notification EventBus.
func NewBus() *Bus {
	return &Bus{
		subscribers: make(map[EventType][]Handler),
		dispatchCh:  make(chan dispatchItem, dispatchQueueCapacity),
		dbOps:       make(chan dbOp, dbQueueCapacity),
	}
}

func (b *Bus) ensureDispatchWorker() {
	b.dispatchWorkerOnce.Do(func() {
		if b.dispatchCh == nil {
			b.dispatchCh = make(chan dispatchItem, dispatchQueueCapacity)
		}
		go func() {
			invokeSafe := func(fn Handler, notif Notification) {
				defer func() {
					if r := recover(); r != nil {
						logger.Errorf("[Notifications] Subscriber panic recovered for %s: %v", notif.Type, r)
					}
				}()
				fn(notif)
			}
			for item := range b.dispatchCh {
				for _, fn := range item.typed {
					invokeSafe(fn, item.notif)
				}
				for _, fn := range item.wildcards {
					invokeSafe(fn, item.notif)
				}
			}
		}()
	})
}

func (b *Bus) ensureDBWorker() {
	b.dbWorkerOnce.Do(func() {
		if b.dbOps == nil {
			b.dbOps = make(chan dbOp, dbQueueCapacity)
		}
		go func() {
			for op := range b.dbOps {
				b.dbMu.RLock()
				db := b.db
				b.dbMu.RUnlock()
				if db != nil && op.fn != nil {
					op.fn(db)
				}
				if op.done != nil {
					close(op.done)
				}
			}
		}()
	})
}

func pruneNotificationsDB(db *sql.DB) {
	if _, err := db.Exec(`DELETE FROM notifications WHERE timestamp < datetime('now', '-30 days')`); err != nil {
		logger.Errorf("[Notifications] pruneNotificationsDB (age) failed: %v", err)
	}
	if _, err := db.Exec(`
		DELETE FROM notifications
		WHERE id NOT IN (
			SELECT id FROM notifications ORDER BY timestamp DESC LIMIT ?
		)
	`, maxPersistedRows); err != nil {
		logger.Errorf("[Notifications] pruneNotificationsDB (cap) failed: %v", err)
	}
}

// SetDB attaches a SQLite database handle, creates the notifications table, and hydrates recent history.
func (b *Bus) SetDB(db *sql.DB) {
	if db == nil {
		return
	}
	b.dbMu.Lock()
	b.db = db
	b.dbMu.Unlock()

	schema := `
	CREATE TABLE IF NOT EXISTS notifications (
		id TEXT PRIMARY KEY,
		timestamp DATETIME NOT NULL,
		type TEXT NOT NULL,
		category TEXT NOT NULL,
		severity TEXT NOT NULL,
		title TEXT NOT NULL,
		message TEXT NOT NULL,
		task_id TEXT DEFAULT '',
		host TEXT DEFAULT '',
		file_name TEXT DEFAULT '',
		file_size INTEGER DEFAULT 0,
		saved_path TEXT DEFAULT '',
		url TEXT DEFAULT '',
		action_label TEXT DEFAULT '',
		action_href TEXT DEFAULT '',
		metadata_json TEXT DEFAULT '{}'
	);
	CREATE INDEX IF NOT EXISTS idx_notifications_timestamp ON notifications(timestamp);
	CREATE INDEX IF NOT EXISTS idx_notifications_category ON notifications(category);
	CREATE INDEX IF NOT EXISTS idx_notifications_severity ON notifications(severity);
	`
	if _, err := db.Exec(schema); err != nil {
		logger.Errorf("[Notifications] Bus.SetDB: db.Exec schema failed: %v", err)
		return
	}

	b.ensureDBWorker()

	// Prune notifications older than 30 days and enforce row cap via serialized DB worker
	select {
	case b.dbOps <- dbOp{fn: pruneNotificationsDB}:
	default:
	}

	b.hydrateFromDB(db)
}

func (b *Bus) hydrateFromDB(db *sql.DB) {
	rows, err := db.Query(`
		SELECT id, timestamp, type, category, severity, title, message,
		       task_id, host, file_name, file_size, saved_path, url,
		       action_label, action_href, metadata_json
		FROM notifications
		ORDER BY timestamp DESC
		LIMIT ?
	`, hydrateLimit)
	if err != nil {
		logger.Errorf("[Notifications] Bus.hydrateFromDB: db.Query failed: %v", err)
		return
	}
	defer rows.Close()

	var loaded []Notification
	for rows.Next() {
		var (
			n        Notification
			tsStr    string
			evType   string
			cat      string
			sev      string
			metaJSON string
		)
		if err := rows.Scan(
			&n.ID, &tsStr, &evType, &cat, &sev, &n.Title, &n.Message,
			&n.TaskID, &n.Host, &n.FileName, &n.FileSize, &n.SavedPath, &n.URL,
			&n.ActionLabel, &n.ActionHref, &metaJSON,
		); err != nil {
			continue
		}
		ts, err := time.ParseInLocation("2006-01-02 15:04:05.000", tsStr, time.UTC)
		if err != nil {
			ts, err = time.Parse(time.RFC3339, tsStr)
			if err != nil {
				ts = time.Now().UTC()
			}
		}
		n.Timestamp = ts
		n.Type = EventType(evType)
		n.Category = Category(cat)
		n.Severity = Severity(sev)
		if metaJSON != "" && metaJSON != "{}" {
			_ = json.Unmarshal([]byte(metaJSON), &n.Metadata)
		}
		loaded = append(loaded, n)
	}
	if err := rows.Err(); err != nil {
		logger.Errorf("[Notifications] Bus.hydrateFromDB: rows iteration failed: %v", err)
	}

	if len(loaded) == 0 {
		return
	}

	// Reverse so items are ordered oldest -> newest
	for i, j := 0, len(loaded)-1; i < j; i, j = i+1, j-1 {
		loaded[i], loaded[j] = loaded[j], loaded[i]
	}

	b.itemsMu.Lock()
	existing := make(map[string]bool, len(b.items))
	for _, item := range b.items {
		existing[item.ID] = true
	}
	merged := make([]Notification, 0, len(loaded)+len(b.items))
	for _, item := range loaded {
		if !existing[item.ID] {
			merged = append(merged, item)
		}
	}
	merged = append(merged, b.items...)
	if len(merged) > maxInMemoryNotifications {
		excess := len(merged) - maxInMemoryNotifications
		copy(merged, merged[excess:])
		for i := maxInMemoryNotifications; i < len(merged); i++ {
			merged[i] = Notification{}
		}
		merged = merged[:maxInMemoryNotifications]
	}
	b.items = merged
	b.itemsMu.Unlock()
}

// Subscribe registers a handler for a specific notification EventType.
func (b *Bus) Subscribe(eventType EventType, fn Handler) {
	if fn == nil {
		return
	}
	b.subMu.Lock()
	defer b.subMu.Unlock()
	b.subscribers[eventType] = append(b.subscribers[eventType], fn)
}

// SubscribeAll registers a wildcard handler invoked for every published notification.
func (b *Bus) SubscribeAll(fn Handler) {
	if fn == nil {
		return
	}
	b.subMu.Lock()
	defer b.subMu.Unlock()
	b.allSubs = append(b.allSubs, fn)
}

func inferDefaults(n *Notification) {
	if n.Timestamp.IsZero() {
		n.Timestamp = time.Now().UTC()
	} else {
		n.Timestamp = n.Timestamp.UTC()
	}
	if n.Category == "" {
		switch {
		case strings.HasPrefix(string(n.Type), "download."):
			n.Category = CategoryDownload
		case strings.HasPrefix(string(n.Type), "upload."):
			n.Category = CategoryUpload
		case n.Severity == SeverityError:
			n.Category = CategoryError
		default:
			n.Category = CategorySystem
		}
	}
	if n.Severity == "" {
		switch n.Type {
		case EventDownloadCompleted, EventUploadCompleted:
			n.Severity = SeveritySuccess
		case EventDownloadPaused, EventUploadPaused:
			n.Severity = SeverityWarning
		case EventDownloadFailed, EventUploadFailed:
			n.Severity = SeverityError
		default:
			n.Severity = SeverityInfo
		}
	}
	if n.Title == "" {
		n.Title = n.FileName
	}
}

// Publish stores, persists, and asynchronously dispatches a Notification to all matching subscribers.
func (b *Bus) Publish(n Notification) Notification {
	inferDefaults(&n)
	if n.ID == "" {
		seq := atomic.AddUint64(&b.seq, 1)
		n.ID = fmt.Sprintf("notif_%d_%d", n.Timestamp.UnixNano(), seq)
	}

	b.itemsMu.Lock()
	b.items = append(b.items, n)
	if len(b.items) > maxInMemoryNotifications {
		excess := len(b.items) - maxInMemoryNotifications
		copy(b.items, b.items[excess:])
		for i := maxInMemoryNotifications; i < len(b.items); i++ {
			b.items[i] = Notification{}
		}
		b.items = b.items[:maxInMemoryNotifications]
	}
	b.itemsMu.Unlock()

	b.persistAsync(n)

	b.subMu.RLock()
	typed := make([]Handler, len(b.subscribers[n.Type]))
	copy(typed, b.subscribers[n.Type])
	wildcards := make([]Handler, len(b.allSubs))
	copy(wildcards, b.allSubs)
	b.subMu.RUnlock()

	if len(typed) > 0 || len(wildcards) > 0 {
		b.ensureDispatchWorker()
		select {
		case b.dispatchCh <- dispatchItem{notif: n, typed: typed, wildcards: wildcards}:
		default:
			logger.Warnf("[Notifications] Dispatch queue full; dropping subscriber delivery for %s", n.ID)
		}
	}

	return n
}

// PublishAndLog atomically publishes a structured user notification on the EventBus
// and records a single matching structured log entry (IsNotify=true) without re-triggering
// the logger notify callback or doing any string-matching heuristics.
func (b *Bus) PublishAndLog(n Notification) Notification {
	published := b.Publish(n)

	level := "info"
	switch published.Severity {
	case SeverityError:
		level = "error"
	case SeverityWarning:
		level = "warn"
	}

	component := string(published.Category)
	if component == "" {
		component = "SYSTEM"
	}
	action := string(published.Type)

	logMsg := published.Message
	if published.Host != "" && published.Title != "" {
		logMsg = fmt.Sprintf("[%s] %s — %s", published.Host, published.Title, published.Message)
	} else if published.Title != "" && published.Title != published.Message {
		logMsg = fmt.Sprintf("%s — %s", published.Title, published.Message)
	}
	if published.URL != "" {
		logMsg = fmt.Sprintf("%s (URL: %s)", logMsg, published.URL)
	}

	logger.RecordNotificationLog(level, component, action, published.TaskID, logMsg)
	return published
}

func (b *Bus) persistAsync(n Notification) {
	b.dbMu.RLock()
	hasDB := b.db != nil
	b.dbMu.RUnlock()
	if !hasDB {
		return
	}

	b.ensureDBWorker()
	op := dbOp{
		fn: func(db *sql.DB) {
			metaJSON := "{}"
			if len(n.Metadata) > 0 {
				if raw, err := json.Marshal(n.Metadata); err == nil {
					metaJSON = string(raw)
				}
			}
			_, err := db.Exec(`
				INSERT OR IGNORE INTO notifications (
					id, timestamp, type, category, severity, title, message,
					task_id, host, file_name, file_size, saved_path, url,
					action_label, action_href, metadata_json
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			`,
				n.ID,
				n.Timestamp.UTC().Format("2006-01-02 15:04:05.000"),
				string(n.Type),
				string(n.Category),
				string(n.Severity),
				n.Title,
				n.Message,
				n.TaskID,
				n.Host,
				n.FileName,
				n.FileSize,
				n.SavedPath,
				n.URL,
				n.ActionLabel,
				n.ActionHref,
				metaJSON,
			)
			if err != nil {
				logger.Errorf("[Notifications] Bus.persistAsync: db.Exec failed: %v", err)
				return
			}
			if atomic.AddUint64(&b.insertCount, 1)%pruneEveryInserts == 0 {
				pruneNotificationsDB(db)
			}
		},
	}

	select {
	case b.dbOps <- op:
	default:
		logger.Warnf("[Notifications] DB persistence queue full; dropping persisted write for %s", n.ID)
	}
}

// List returns paginated, filtered notifications (newest first) along with total count and category/severity counts.
func (b *Bus) List(page, limit int, category, severity, search string) ([]Notification, int, map[string]int) {
	b.itemsMu.RLock()
	defer b.itemsMu.RUnlock()

	counts := map[string]int{
		"all":       0,
		"downloads": 0,
		"uploads":   0,
		"errors":    0,
	}

	cleanCat := strings.ToUpper(strings.TrimSpace(category))
	cleanSev := strings.ToLower(strings.TrimSpace(severity))
	cleanSearch := strings.ToLower(strings.TrimSpace(search))

	var filtered []Notification
	for i := len(b.items) - 1; i >= 0; i-- {
		item := b.items[i]

		counts["all"]++
		if item.Category == CategoryDownload {
			counts["downloads"]++
		} else if item.Category == CategoryUpload {
			counts["uploads"]++
		}
		if item.Severity == SeverityError || item.Category == CategoryError {
			counts["errors"]++
		}

		if cleanCat != "" && cleanCat != "ALL" {
			switch cleanCat {
			case "DOWNLOADS", "DOWNLOAD":
				if item.Category != CategoryDownload {
					continue
				}
			case "UPLOADS", "UPLOAD":
				if item.Category != CategoryUpload {
					continue
				}
			case "ERRORS", "ERROR":
				if item.Severity != SeverityError && item.Category != CategoryError {
					continue
				}
			default:
				if strings.ToUpper(string(item.Category)) != cleanCat {
					continue
				}
			}
		}

		if cleanSev != "" && cleanSev != "all" {
			if strings.ToLower(string(item.Severity)) != cleanSev {
				continue
			}
		}

		if cleanSearch != "" {
			if !strings.Contains(strings.ToLower(item.Title), cleanSearch) &&
				!strings.Contains(strings.ToLower(item.Message), cleanSearch) &&
				!strings.Contains(strings.ToLower(item.Host), cleanSearch) &&
				!strings.Contains(strings.ToLower(item.FileName), cleanSearch) &&
				!strings.Contains(strings.ToLower(string(item.Type)), cleanSearch) {
				continue
			}
		}

		filtered = append(filtered, item)
	}

	total := len(filtered)
	if limit <= 0 {
		limit = 20
	}
	if page <= 0 {
		page = 1
	}

	start := (page - 1) * limit
	if start >= total {
		return []Notification{}, total, counts
	}
	end := start + limit
	if end > total {
		end = total
	}
	out := make([]Notification, end-start)
	copy(out, filtered[start:end])
	return out, total, counts
}

// Clear removes all notifications from memory and SQLite (serialized after any queued inserts).
func (b *Bus) Clear() {
	b.itemsMu.Lock()
	b.items = nil
	b.itemsMu.Unlock()

	b.dbMu.RLock()
	hasDB := b.db != nil
	b.dbMu.RUnlock()
	if !hasDB {
		return
	}

	b.ensureDBWorker()
	done := make(chan struct{})
	b.dbOps <- dbOp{
		fn: func(db *sql.DB) {
			if _, err := db.Exec(`DELETE FROM notifications`); err != nil {
				logger.Errorf("[Notifications] Bus.Clear: db.Exec failed: %v", err)
			}
		},
		done: done,
	}
	<-done
}

// ExportText renders all notifications as plain text for download/export.
func (b *Bus) ExportText() string {
	b.itemsMu.RLock()
	defer b.itemsMu.RUnlock()

	var sb strings.Builder
	for _, n := range b.items {
		sb.WriteString(fmt.Sprintf("[%s] [%s] [%s] %s — %s\n",
			n.Timestamp.Format("2006-01-02 15:04:05"),
			strings.ToUpper(string(n.Severity)),
			string(n.Type),
			n.Title,
			n.Message,
		))
	}
	return sb.String()
}

// Package-level helpers operating on DefaultBus.

func SetDB(db *sql.DB)                        { DefaultBus.SetDB(db) }
func Subscribe(t EventType, fn Handler)       { DefaultBus.Subscribe(t, fn) }
func SubscribeAll(fn Handler)                 { DefaultBus.SubscribeAll(fn) }
func Publish(n Notification) Notification       { return DefaultBus.Publish(n) }
func PublishAndLog(n Notification) Notification { return DefaultBus.PublishAndLog(n) }
func Clear()                                    { DefaultBus.Clear() }
func ExportText() string                      { return DefaultBus.ExportText() }
func List(page, limit int, category, severity, search string) ([]Notification, int, map[string]int) {
	return DefaultBus.List(page, limit, category, severity, search)
}
