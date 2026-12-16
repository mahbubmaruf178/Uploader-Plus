package logger

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/rs/zerolog"
	_ "modernc.org/sqlite"
)

// LogEntry represents a structured, audit-ready log event stored in memory/SQLite and sent to UI.
type LogEntry struct {
	ID        string         `json:"id"`
	Timestamp time.Time      `json:"timestamp"`
	Level     string         `json:"level"`
	Component string         `json:"component,omitempty"` // e.g. "DRIVER:lulustream", "AUTOMOTION", "UPLOADER", "DOWNLOADER"
	Action    string         `json:"action,omitempty"`    // e.g. "api_error", "started", "completed", "failed", "retry"
	TaskID    string         `json:"task_id,omitempty"`   // Download ID or Upload Task ID
	Message   string         `json:"message"`
	Caller    string         `json:"caller"`
	Fields    map[string]any `json:"fields,omitempty"` // Structured key-value context
	IsNotify  bool           `json:"is_notification,omitempty"`
}

var (
	// Log is the global zerolog logger instance.
	Log zerolog.Logger

	errorFileMu       sync.Mutex
	errorFile         *os.File
	errorFileSize     int64
	logFilePathOnce   sync.Once
	cachedLogFilePath string

	// Ring buffer for UI notifications & fast in-memory query (keeps last 2,000 logs)
	logsMu     sync.RWMutex
	recentLogs []LogEntry
	maxLogs    = 2000
	logSeq     uint64

	// Broadcast listeners (e.g. SockR WebSocket hub)
	listenersMu        sync.RWMutex
	listeners          []func(LogEntry)
	listenerChan       = make(chan LogEntry, 512)
	listenerWorkerOnce sync.Once

	// Optional sink invoked ONLY by explicit LogAndNotify / Notify* calls (never by regular logs)
	notifyHandlerMu sync.RWMutex
	notifyHandler   func(LogEntry)

	inHook uint32

	// Persistent SQLite Audit Log Store
	auditDBMu     sync.RWMutex
	auditDB       *sql.DB
	auditChan     = make(chan LogEntry, 1000)
	auditFlushCh  = make(chan chan struct{}, 4)
	auditWorkerMu sync.Mutex
	auditStopCh   chan struct{}
	auditDoneCh   chan struct{}

	// Regex for masking secrets (API keys, refresh tokens, passwords, cookies)
	sensitiveRegex = regexp.MustCompile(`(?i)(api_key|apikey|password|pass|secret|refresh_token|access_token|token|cookie|auth)=([^\s&,;"]+)`)
)

const (
	maxLogFileSize       = 10 * 1024 * 1024 // 10MB file rotation limit
	maxAuditLogRows      = 50000
	auditPruneEveryWrite = 500
)

// MaskSensitive obscures sensitive credentials like tokens, keys, and passwords.
func MaskSensitive(input string) string {
	if input == "" || strings.IndexByte(input, '=') == -1 {
		return input
	}
	return sensitiveRegex.ReplaceAllStringFunc(input, func(m string) string {
		parts := strings.SplitN(m, "=", 2)
		if len(parts) != 2 {
			return m
		}
		val := parts[1]
		if len(val) <= 6 {
			return parts[0] + "=***REDACTED***"
		}
		return parts[0] + "=" + val[:3] + "***" + val[len(val)-3:]
	})
}

func maskFields(fields map[string]any) map[string]any {
	if len(fields) == 0 {
		return fields
	}
	cleaned := make(map[string]any, len(fields))
	for k, v := range fields {
		kLower := strings.ToLower(k)
		if strings.Contains(kLower, "pass") || strings.Contains(kLower, "token") ||
			strings.Contains(kLower, "secret") || strings.Contains(kLower, "key") ||
			strings.Contains(kLower, "cookie") {
			if str, ok := v.(string); ok {
				cleaned[k] = MaskSensitive(k + "=" + str)
			} else {
				cleaned[k] = "***REDACTED***"
			}
		} else if str, ok := v.(string); ok {
			cleaned[k] = MaskSensitive(str)
		} else {
			cleaned[k] = v
		}
	}
	return cleaned
}

func parseKVArgs(args []any) map[string]any {
	fields := make(map[string]any)
	for i := 0; i < len(args); i += 2 {
		if i+1 < len(args) {
			if key, ok := args[i].(string); ok {
				fields[key] = args[i+1]
			}
		} else {
			fields[fmt.Sprintf("extra_%d", i)] = args[i]
		}
	}
	return fields
}

var projectRootPrefix = detectProjectRootPrefix()

func detectProjectRootPrefix() string {
	_, thisFile, _, ok := runtime.Caller(0)
	if !ok {
		return ""
	}
	slashed := filepath.ToSlash(thisFile)
	const suffix = "pkg/logger/logger.go"
	if idx := strings.LastIndex(slashed, suffix); idx > 0 {
		return slashed[:idx]
	}
	return ""
}

// formatRelativePath converts an absolute or module-prefixed Go source file path
// (e.g. "C:/workspace/uploader-plus/api/auth.go" or "uploaderplus/api/auth.go")
// into a clean project-relative path ("api/auth.go").
func formatRelativePath(file string) string {
	slashed := filepath.ToSlash(file)
	if projectRootPrefix != "" && strings.HasPrefix(slashed, projectRootPrefix) {
		return strings.TrimPrefix(slashed, projectRootPrefix)
	}
	if strings.HasPrefix(slashed, "uploaderplus/") {
		return strings.TrimPrefix(slashed, "uploaderplus/")
	}
	if idx := strings.LastIndex(slashed, "/uploader-plus/"); idx != -1 {
		return slashed[idx+len("/uploader-plus/"):]
	}
	for _, anchor := range []string{"/api/", "/internal/", "/pkg/", "/scripts/"} {
		if idx := strings.LastIndex(slashed, anchor); idx != -1 {
			return slashed[idx+1:]
		}
	}
	// Fallback for external/runtime files: keep at most last 2 segments
	parts := strings.Split(slashed, "/")
	if len(parts) > 2 {
		return strings.Join(parts[len(parts)-2:], "/")
	}
	return slashed
}

func getCaller(skipFrames int) string {
	for skip := skipFrames; skip <= skipFrames+6; skip++ {
		_, file, line, ok := runtime.Caller(skip)
		if ok && !strings.Contains(file, "pkg/logger") && !strings.Contains(file, "zerolog") {
			return fmt.Sprintf("%s:%d", formatRelativePath(file), line)
		}
	}
	return "unknown"
}

var tagToComponentMap = map[string]string{
	"[AUTOMOTION]":    "AUTOMOTION",
	"[GOOGLEDRIVE]":   "DRIVER:google_drive",
	"[GOOGLE DRIVE]":  "DRIVER:google_drive",
	"[LULUSTREAM]":    "DRIVER:lulustream",
	"[VOE]":           "DRIVER:voe",
	"[DOODSTREAM]":    "DRIVER:doodstream",
	"[STREAMTAPE]":    "DRIVER:streamtape",
	"[MIXDROP]":       "DRIVER:mixdrop",
	"[TERABOX]":       "DRIVER:terabox",
	"[ONEDRIVE]":      "DRIVER:onedrive",
	"[DROPBOX]":       "DRIVER:dropbox",
	"[MEGA]":          "DRIVER:mega",
	"[FTP]":           "DRIVER:ftp",
	"[CLOUDFLARER2]":  "DRIVER:cloudflare_r2",
	"[R2]":            "DRIVER:cloudflare_r2",
	"[CLOUDINARY]":    "DRIVER:cloudinary",
	"[NETSTORAGE]":    "DRIVER:netstorage",
	"[PIKPAK]":        "DRIVER:pikpak",
	"[PROTONDRIVE]":   "DRIVER:protondrive",
	"[PCLOUD]":        "DRIVER:pcloud",
	"[S3]":            "DRIVER:s3",
	"[STORJ]":         "DRIVER:storj",
	"[UPLOADER]":      "UPLOADER",
	"[UPLOAD]":        "UPLOADER",
	"[DOWNLOADER]":    "DOWNLOADER",
	"[DOWNLOAD]":      "DOWNLOADER",
	"[TORRENT]":       "DOWNLOADER",
	"[ENGINE]":        "DOWNLOADER",
	"[SETTINGS]":      "SETTINGS",
	"[CROSSHOSTCOPY]": "COPY",
	"[CONFIG]":        "CONFIG",
	"[HOST]":          "CONFIG",
	"[CACHE]":         "CACHE",
	"[STORAGE]":       "STORAGE",
	"[PERSISTENCE]":   "PERSISTENCE",
	"[FILEMANAGER]":   "FILEMANAGER",
	"[DASHBOARD]":     "DASHBOARD",
	"[AUTH]":          "AUTH",
	"[OAUTH]":         "AUTH",
	"[SCHEDULER]":     "SCHEDULER",
	"[RECOVERY]":      "RECOVERY",
	"[REQUESTS]":      "REQUESTS",
	"[SYSINFO]":       "SYSINFO",
	"[IPC]":           "IPC",
	"[SOCKR]":         "IPC",
	"[API]":           "API",
}

func resolveComponent(msg string, fields map[string]any) (string, string, string) {
	component := ""
	action := ""
	taskID := ""

	if c, ok := fields["component"].(string); ok && c != "" {
		component = c
	}
	if a, ok := fields["action"].(string); ok && a != "" {
		action = a
	}
	if t, ok := fields["task_id"].(string); ok && t != "" {
		taskID = t
	}

	// O(1) prefix bracket tag lookup instead of uppercasing the entire message and scanning 25 tags
	if component == "" && len(msg) > 2 && msg[0] == '[' {
		if end := strings.IndexByte(msg, ']'); end > 1 && end < 24 {
			if comp, ok := tagToComponentMap[strings.ToUpper(msg[:end+1])]; ok {
				component = comp
			}
		}
	}

	// Automatic TaskID detection if omitted
	if taskID == "" {
		if idx := strings.Index(msg, "up_"); idx != -1 {
			end := strings.IndexAny(msg[idx:], " ,)\"]")
			if end == -1 {
				taskID = msg[idx:]
			} else {
				taskID = msg[idx : idx+end]
			}
		} else if idx := strings.Index(msg, "auto_"); idx != -1 {
			end := strings.IndexAny(msg[idx:], " ,)\"]")
			if end == -1 {
				taskID = msg[idx:]
			} else {
				taskID = msg[idx : idx+end]
			}
		}
	}

	return component, action, taskID
}

// dispatchLog processes, masks, persists, and distributes every log entry.
func dispatchLog(entry LogEntry) {
	entry.Message = MaskSensitive(entry.Message)
	if entry.Fields != nil {
		entry.Fields = maskFields(entry.Fields)
	}

	if entry.Component == "" || entry.Action == "" || entry.TaskID == "" {
		c, a, t := resolveComponent(entry.Message, entry.Fields)
		if entry.Component == "" {
			entry.Component = c
		}
		if entry.Action == "" {
			entry.Action = a
		}
		if entry.TaskID == "" {
			entry.TaskID = t
		}
	}

	if entry.Caller == "" {
		entry.Caller = getCaller(4)
	}

	// Always write errors and critical audit events to logs.txt with size rotation
	if strings.ToLower(entry.Level) == "error" || strings.ToLower(entry.Level) == "fatal" || entry.Component != "" {
		logToFileWithCaller(entry.Level, entry.Message, entry.Caller)
	}

	// Append to ring buffer without pinning evicted LogEntry structs/maps in the backing array
	logsMu.Lock()
	recentLogs = append(recentLogs, entry)
	if len(recentLogs) > maxLogs {
		excess := len(recentLogs) - maxLogs
		copy(recentLogs, recentLogs[excess:])
		for i := maxLogs; i < len(recentLogs); i++ {
			recentLogs[i] = LogEntry{}
		}
		recentLogs = recentLogs[:maxLogs]
	}
	logsMu.Unlock()

	// Push non-blocking to persistent SQLite audit channel
	select {
	case auditChan <- entry:
	default:
		// Queue full, drop to prevent blocking real-time operations
	}

	// Broadcast to real-time subscribers (SockR WebSocket) via bounded background dispatcher
	listenersMu.RLock()
	hasListeners := len(listeners) > 0
	listenersMu.RUnlock()

	if hasListeners {
		ensureListenerWorker()
		select {
		case listenerChan <- entry:
		default:
			// Drop under burst to avoid unbounded goroutine pileups
		}
	}
}

func ensureListenerWorker() {
	listenerWorkerOnce.Do(func() {
		go func() {
			for entry := range listenerChan {
				listenersMu.RLock()
				activeListeners := make([]func(LogEntry), len(listeners))
				copy(activeListeners, listeners)
				listenersMu.RUnlock()

				for _, fn := range activeListeners {
					func(cb func(LogEntry)) {
						defer func() {
							_ = recover()
						}()
						cb(entry)
					}(fn)
				}
			}
		}()
	})
}

type systemLogHook struct{}

func (h systemLogHook) Run(e *zerolog.Event, level zerolog.Level, message string) {
	if !atomic.CompareAndSwapUint32(&inHook, 0, 1) {
		return
	}
	defer atomic.StoreUint32(&inHook, 0)

	caller := getCaller(4)
	now := time.Now()
	lvlStr := strings.ToLower(level.String())
	if lvlStr == "" {
		lvlStr = "info"
	}

	seq := atomic.AddUint64(&logSeq, 1)
	entry := LogEntry{
		ID:        fmt.Sprintf("log_%d_%d", now.UnixNano(), seq),
		Timestamp: now,
		Level:     lvlStr,
		Message:   message,
		Caller:    caller,
	}

	dispatchLog(entry)
}

// AddListener registers a callback that receives every logged entry in real-time.
func AddListener(fn func(LogEntry)) {
	if fn == nil {
		return
	}
	listenersMu.Lock()
	listeners = append(listeners, fn)
	listenersMu.Unlock()
	ensureListenerWorker()
}

// SetNotifyHandler registers the callback invoked exclusively by LogAndNotify / Notify* methods.
// Normal Info/Warn/Error/Debug log calls never invoke this handler and do zero string scanning.
func SetNotifyHandler(fn func(LogEntry)) {
	notifyHandlerMu.Lock()
	notifyHandler = fn
	notifyHandlerMu.Unlock()
}

// IsNotification returns true if this log entry was explicitly emitted as a log+notification event.
// O(1) boolean check with zero string scanning overhead.
func (e LogEntry) IsNotification() bool {
	return e.IsNotify
}

func withHookDisabled(fn func()) {
	if !atomic.CompareAndSwapUint32(&inHook, 0, 1) {
		return
	}
	defer atomic.StoreUint32(&inHook, 0)
	fn()
}

func emitConsoleWithoutHook(level, component, action, taskID, msg string) {
	withHookDisabled(func() {
		var ev *zerolog.Event
		switch strings.ToLower(level) {
		case "error", "fatal", "panic":
			ev = Log.Error()
		case "warn", "warning":
			ev = Log.Warn()
		case "debug":
			ev = Log.Debug()
		default:
			ev = Log.Info()
		}
		if component != "" {
			ev = ev.Str("component", component)
		}
		if taskID != "" {
			ev = ev.Str("task_id", taskID)
		}
		if action != "" {
			ev = ev.Str("action", action)
		}
		ev.Msg(msg)
	})
}

func buildNotificationLogEntry(skipFrames int, level, component, action, taskID, msg string, args ...any) LogEntry {
	lvl := strings.ToLower(strings.TrimSpace(level))
	if lvl == "" {
		lvl = "info"
	}
	fields := parseKVArgs(args)
	if component != "" {
		fields["component"] = component
	}
	if action != "" {
		fields["action"] = action
	}
	if taskID != "" {
		fields["task_id"] = taskID
	}
	now := time.Now()
	return LogEntry{
		ID:        fmt.Sprintf("notify_%d_%d", now.UnixNano(), atomic.AddUint64(&logSeq, 1)),
		Timestamp: now,
		Level:     lvl,
		Component: component,
		Action:    action,
		TaskID:    taskID,
		Message:   MaskSensitive(msg),
		Caller:    getCaller(skipFrames),
		Fields:    maskFields(fields),
		IsNotify:  true,
	}
}

// RecordNotificationLog writes a structured log entry marked as a notification (IsNotify=true)
// without triggering the notifyHandler callback (used by internal/notifications.PublishAndLog).
func RecordNotificationLog(level, component, action, taskID, msg string, args ...any) LogEntry {
	entry := buildNotificationLogEntry(3, level, component, action, taskID, msg, args...)
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, entry.Component, entry.Action, entry.TaskID, entry.Message)
	return entry
}

// LogAndNotify atomically records a structured log entry (IsNotify=true) AND dispatches a user-facing
// notification through the registered notifyHandler in a single call with zero string-matching overhead.
func LogAndNotify(level, component, action, taskID, msg string, args ...any) LogEntry {
	entry := buildNotificationLogEntry(3, level, component, action, taskID, msg, args...)
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, entry.Component, entry.Action, entry.TaskID, entry.Message)

	notifyHandlerMu.RLock()
	h := notifyHandler
	notifyHandlerMu.RUnlock()
	if h != nil {
		go h(entry)
	}
	return entry
}

// NotifyInfo logs an info message and emits a user notification.
func NotifyInfo(msg string, args ...any) LogEntry {
	entry := buildNotificationLogEntry(3, "info", "", "", "", msg, args...)
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, entry.Component, entry.Action, entry.TaskID, entry.Message)
	notifyHandlerMu.RLock()
	h := notifyHandler
	notifyHandlerMu.RUnlock()
	if h != nil {
		go h(entry)
	}
	return entry
}

// NotifyInfof logs a formatted info message and emits a user notification.
func NotifyInfof(format string, args ...any) LogEntry {
	msg := fmt.Sprintf(format, args...)
	entry := buildNotificationLogEntry(3, "info", "", "", "", msg)
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, entry.Component, entry.Action, entry.TaskID, entry.Message)
	notifyHandlerMu.RLock()
	h := notifyHandler
	notifyHandlerMu.RUnlock()
	if h != nil {
		go h(entry)
	}
	return entry
}

// NotifyWarn logs a warning message and emits a user notification.
func NotifyWarn(msg string, args ...any) LogEntry {
	entry := buildNotificationLogEntry(3, "warn", "", "", "", msg, args...)
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, entry.Component, entry.Action, entry.TaskID, entry.Message)
	notifyHandlerMu.RLock()
	h := notifyHandler
	notifyHandlerMu.RUnlock()
	if h != nil {
		go h(entry)
	}
	return entry
}

// NotifyWarnf logs a formatted warning message and emits a user notification.
func NotifyWarnf(format string, args ...any) LogEntry {
	msg := fmt.Sprintf(format, args...)
	entry := buildNotificationLogEntry(3, "warn", "", "", "", msg)
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, entry.Component, entry.Action, entry.TaskID, entry.Message)
	notifyHandlerMu.RLock()
	h := notifyHandler
	notifyHandlerMu.RUnlock()
	if h != nil {
		go h(entry)
	}
	return entry
}

// NotifyError logs an error message and emits a user notification.
func NotifyError(msg string, args ...any) LogEntry {
	entry := buildNotificationLogEntry(3, "error", "", "", "", msg, args...)
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, entry.Component, entry.Action, entry.TaskID, entry.Message)
	notifyHandlerMu.RLock()
	h := notifyHandler
	notifyHandlerMu.RUnlock()
	if h != nil {
		go h(entry)
	}
	return entry
}

// NotifyErrorf logs a formatted error message and emits a user notification.
func NotifyErrorf(format string, args ...any) LogEntry {
	msg := fmt.Sprintf(format, args...)
	entry := buildNotificationLogEntry(3, "error", "", "", "", msg)
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, entry.Component, entry.Action, entry.TaskID, entry.Message)
	notifyHandlerMu.RLock()
	h := notifyHandler
	notifyHandlerMu.RUnlock()
	if h != nil {
		go h(entry)
	}
	return entry
}

// GetAuditDB returns the persistent SQLite audit database handle.
func GetAuditDB() *sql.DB {
	auditDBMu.RLock()
	defer auditDBMu.RUnlock()
	return auditDB
}

// InitAuditStoreWithDB attaches a persistent SQLite database handle for audit logging.
func InitAuditStoreWithDB(db *sql.DB) {
	if db == nil {
		return
	}
	auditDBMu.Lock()
	auditDB = db
	auditDBMu.Unlock()

	schema := `
	CREATE TABLE IF NOT EXISTS audit_logs (
		id TEXT PRIMARY KEY,
		timestamp DATETIME NOT NULL,
		level TEXT NOT NULL,
		component TEXT DEFAULT '',
		action TEXT DEFAULT '',
		task_id TEXT DEFAULT '',
		message TEXT NOT NULL,
		caller TEXT DEFAULT '',
		fields_json TEXT DEFAULT '{}'
	);
	CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp);
	CREATE INDEX IF NOT EXISTS idx_audit_logs_component ON audit_logs(component);
	CREATE INDEX IF NOT EXISTS idx_audit_logs_task_id ON audit_logs(task_id);
	CREATE INDEX IF NOT EXISTS idx_audit_logs_level ON audit_logs(level);
	`
	if _, err := db.Exec(schema); err != nil {
		Warnf("[Audit] Failed to create audit_logs table: %v", err)
	}

	hydrateRecentLogsFromDB(db, 500)

	auditWorkerMu.Lock()
	if auditStopCh == nil {
		stopCh := make(chan struct{})
		doneCh := make(chan struct{})
		auditStopCh = stopCh
		auditDoneCh = doneCh

		// Prune logs older than 14 days and enforce max row cap asynchronously
		go func(targetDB *sql.DB) {
			pruneAuditLogsDB(targetDB)
		}(db)

		// Start background audit writer worker
		go auditLogWorker(stopCh, doneCh)
	}
	auditWorkerMu.Unlock()
}

func pruneAuditLogsDB(db *sql.DB) {
	if db == nil {
		return
	}
	if _, err := db.Exec("DELETE FROM audit_logs WHERE timestamp < datetime('now', '-14 days')"); err != nil {
		if !strings.Contains(strings.ToLower(err.Error()), "database is closed") {
			Warnf("[Audit] Failed to prune old audit logs: %v", err)
		}
		return
	}
	if _, err := db.Exec(`
		DELETE FROM audit_logs
		WHERE id NOT IN (
			SELECT id FROM audit_logs ORDER BY timestamp DESC LIMIT ?
		)
	`, maxAuditLogRows); err != nil {
		if !strings.Contains(strings.ToLower(err.Error()), "database is closed") {
			Warnf("[Audit] Failed to enforce audit_logs row cap: %v", err)
		}
	}
}

// hydrateRecentLogsFromDB loads the latest persisted audit_logs from SQLite into the in-memory ring buffer
// so /notifications immediately displays recent activity across restarts.
func hydrateRecentLogsFromDB(db *sql.DB, limit int) {
	if db == nil || limit <= 0 {
		return
	}
	rows, err := db.Query(`
		SELECT id, timestamp, level, component, action, task_id, message, caller, fields_json
		FROM audit_logs
		ORDER BY timestamp DESC
		LIMIT ?
	`, limit)
	if err != nil {
		return
	}
	defer rows.Close()

	var loaded []LogEntry
	for rows.Next() {
		var (
			id, tsStr, lvl, comp, act, taskID, msg, caller, fieldsJSON string
		)
		if err := rows.Scan(&id, &tsStr, &lvl, &comp, &act, &taskID, &msg, &caller, &fieldsJSON); err != nil {
			continue
		}
		ts, err := time.ParseInLocation("2006-01-02 15:04:05.000", tsStr, time.Local)
		if err != nil {
			ts, err = time.Parse(time.RFC3339, tsStr)
			if err != nil {
				ts = time.Now()
			}
		}
		var fields map[string]any
		if fieldsJSON != "" && fieldsJSON != "{}" {
			_ = json.Unmarshal([]byte(fieldsJSON), &fields)
		}
		loaded = append(loaded, LogEntry{
			ID:        id,
			Timestamp: ts,
			Level:     strings.ToLower(lvl),
			Component: comp,
			Action:    act,
			TaskID:    taskID,
			Message:   msg,
			Caller:    caller,
			Fields:    fields,
		})
	}
	if len(loaded) == 0 {
		return
	}

	// Reverse loaded rows so they are oldest -> newest (matching recentLogs append order)
	for i, j := 0, len(loaded)-1; i < j; i, j = i+1, j-1 {
		loaded[i], loaded[j] = loaded[j], loaded[i]
	}

	logsMu.Lock()
	existingIDs := make(map[string]bool, len(recentLogs))
	for _, e := range recentLogs {
		existingIDs[e.ID] = true
	}
	merged := make([]LogEntry, 0, len(loaded)+len(recentLogs))
	for _, e := range loaded {
		if !existingIDs[e.ID] {
			merged = append(merged, e)
		}
	}
	merged = append(merged, recentLogs...)
	if len(merged) > maxLogs {
		excess := len(merged) - maxLogs
		copy(merged, merged[excess:])
		for i := maxLogs; i < len(merged); i++ {
			merged[i] = LogEntry{}
		}
		merged = merged[:maxLogs]
	}
	recentLogs = merged
	logsMu.Unlock()
}

// Shutdown flushes any buffered audit logs to SQLite, stops the background audit worker,
// and detaches the DB handle before exit.
func Shutdown() {
	auditWorkerMu.Lock()
	stopCh := auditStopCh
	doneCh := auditDoneCh
	auditStopCh = nil
	auditDoneCh = nil
	auditWorkerMu.Unlock()

	if stopCh != nil {
		close(stopCh)
		if doneCh != nil {
			select {
			case <-doneCh:
			case <-time.After(2 * time.Second):
			}
		}
	}

	// Detach DB handle after final flush so late shutdown logs never touch a closed SQLite DB.
	auditDBMu.Lock()
	auditDB = nil
	auditDBMu.Unlock()
}

func clearAuditBatch(batch []LogEntry) []LogEntry {
	for i := range batch {
		batch[i] = LogEntry{}
	}
	return batch[:0]
}

func insertAuditEntries(stmt *sql.Stmt, batch []LogEntry) {
	for _, item := range batch {
		fieldsJSON := "{}"
		if len(item.Fields) > 0 {
			if b, err := json.Marshal(item.Fields); err == nil {
				fieldsJSON = string(b)
			}
		}
		_, _ = stmt.Exec(
			item.ID,
			item.Timestamp.Format("2006-01-02 15:04:05.000"),
			item.Level, item.Component, item.Action,
			item.TaskID, item.Message, item.Caller, fieldsJSON,
		)
	}
}

func writeAuditBatchTx(db *sql.DB, batch []LogEntry) int {
	tx, err := db.Begin()
	if err != nil {
		if !strings.Contains(strings.ToLower(err.Error()), "database is closed") {
			fmt.Fprintf(os.Stderr, "[Logger] auditLogWorker: db.Begin failed: %v\n", err)
		}
		return 0
	}
	stmt, err := tx.Prepare(`
		INSERT OR IGNORE INTO audit_logs (id, timestamp, level, component, action, task_id, message, caller, fields_json)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`)
	if err != nil {
		fmt.Fprintf(os.Stderr, "[Logger] auditLogWorker: tx.Prepare failed: %v\n", err)
		_ = tx.Rollback()
		return 0
	}
	insertAuditEntries(stmt, batch)
	_ = stmt.Close()
	_ = tx.Commit()
	return len(batch)
}

func flushAuditBatch(batch []LogEntry, written *int) []LogEntry {
	if len(batch) == 0 {
		return batch
	}
	auditDBMu.RLock()
	db := auditDB
	auditDBMu.RUnlock()
	if db == nil {
		return clearAuditBatch(batch)
	}
	flushed := writeAuditBatchTx(db, batch)
	batch = clearAuditBatch(batch)
	*written += flushed
	if *written >= auditPruneEveryWrite {
		*written = 0
		pruneAuditLogsDB(db)
	}
	return batch
}

func stopAuditTimer(timer *time.Timer, timerCh *<-chan time.Time) {
	if timer == nil {
		return
	}
	if !timer.Stop() {
		select {
		case <-timer.C:
		default:
		}
	}
	*timerCh = nil
}

func resetAuditTimer(timer **time.Timer, timerCh *<-chan time.Time) {
	if *timer == nil {
		*timer = time.NewTimer(300 * time.Millisecond)
	} else {
		(*timer).Reset(300 * time.Millisecond)
	}
	*timerCh = (*timer).C
}

func drainAuditChan(batch []LogEntry, written *int) []LogEntry {
	for {
		select {
		case item, ok := <-auditChan:
			if !ok {
				return batch
			}
			batch = append(batch, item)
			if len(batch) >= 50 {
				batch = flushAuditBatch(batch, written)
			}
		default:
			return batch
		}
	}
}

func appendAuditItem(batch []LogEntry, item LogEntry, written *int, timer **time.Timer, timerCh *<-chan time.Time) []LogEntry {
	batch = append(batch, item)
	if len(batch) >= 50 {
		stopAuditTimer(*timer, timerCh)
		return flushAuditBatch(batch, written)
	}
	if *timerCh == nil {
		resetAuditTimer(timer, timerCh)
	}
	return batch
}

// auditLogWorker drains auditChan and writes batches to SQLite.
// When idle (batch empty), it blocks cleanly with zero timer wakeups.
func auditLogWorker(stopCh <-chan struct{}, doneCh chan<- struct{}) {
	defer close(doneCh)
	batch := make([]LogEntry, 0, 50)
	written := 0
	var timer *time.Timer
	var timerCh <-chan time.Time
	for {
		select {
		case <-stopCh:
			stopAuditTimer(timer, &timerCh)
			flushAuditBatch(drainAuditChan(batch, &written), &written)
			return
		case item, ok := <-auditChan:
			if !ok {
				stopAuditTimer(timer, &timerCh)
				flushAuditBatch(batch, &written)
				return
			}
			batch = appendAuditItem(batch, item, &written, &timer, &timerCh)
		case <-timerCh:
			timerCh = nil
			batch = flushAuditBatch(batch, &written)
		case done := <-auditFlushCh:
			stopAuditTimer(timer, &timerCh)
			batch = flushAuditBatch(drainAuditChan(batch, &written), &written)
			close(done)
		}
	}
}

// Audit logs a high-value structured audit event with component, action, and key-values.
func Audit(component, action, msg string, args ...any) {
	fields := parseKVArgs(args)
	fields["component"] = component
	fields["action"] = action
	caller := getCaller(3)
	entry := LogEntry{
		ID:        fmt.Sprintf("audit_%d_%d", time.Now().UnixNano(), atomic.AddUint64(&logSeq, 1)),
		Timestamp: time.Now(),
		Level:     "info",
		Component: component,
		Action:    action,
		Message:   MaskSensitive(msg),
		Caller:    caller,
		Fields:    maskFields(fields),
	}
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, component, action, "", entry.Message)
}

// AuditTask logs task-specific lifecycle events (queued, started, progress, completed, failed, retry).
func AuditTask(component, taskID, action, msg string, args ...any) {
	fields := parseKVArgs(args)
	fields["component"] = component
	fields["action"] = action
	fields["task_id"] = taskID
	caller := getCaller(3)
	entry := LogEntry{
		ID:        fmt.Sprintf("audit_%d_%d", time.Now().UnixNano(), atomic.AddUint64(&logSeq, 1)),
		Timestamp: time.Now(),
		Level:     "info",
		Component: component,
		Action:    action,
		TaskID:    taskID,
		Message:   MaskSensitive(msg),
		Caller:    caller,
		Fields:    maskFields(fields),
	}
	dispatchLog(entry)
	emitConsoleWithoutHook(entry.Level, component, action, taskID, entry.Message)
}

// AuditAPIError logs failed external API calls with provider, endpoint, status code, raw body snippet, and error.
func AuditAPIError(provider, endpoint string, statusCode int, rawBody []byte, err error) {
	snippet := ""
	if len(rawBody) > 0 {
		snippet = string(rawBody)
		if len(snippet) > 800 {
			snippet = snippet[:800] + "... (truncated)"
		}
		snippet = MaskSensitive(snippet)
	}
	errMsg := "unknown error"
	if err != nil {
		errMsg = err.Error()
	}
	msg := fmt.Sprintf("[%s] API failure: %s (HTTP %d): %s", strings.ToUpper(provider), endpoint, statusCode, errMsg)
	fields := map[string]any{
		"component":   fmt.Sprintf("DRIVER:%s", strings.ToLower(provider)),
		"action":      "api_error",
		"provider":    provider,
		"endpoint":    endpoint,
		"status_code": statusCode,
		"raw_snippet": snippet,
		"error":       errMsg,
	}
	caller := getCaller(3)
	entry := LogEntry{
		ID:        fmt.Sprintf("err_%d_%d", time.Now().UnixNano(), atomic.AddUint64(&logSeq, 1)),
		Timestamp: time.Now(),
		Level:     "error",
		Component: fmt.Sprintf("DRIVER:%s", strings.ToLower(provider)),
		Action:    "api_error",
		Message:   msg,
		Caller:    caller,
		Fields:    fields,
	}
	dispatchLog(entry)
	withHookDisabled(func() {
		Log.Error().
			Str("component", entry.Component).
			Str("endpoint", endpoint).
			Int("status_code", statusCode).
			Str("raw_snippet", snippet).
			Err(err).
			Msg(msg)
	})
}

// GetLogEntries returns paginated and filtered log records from memory.
func GetLogEntries(page, limit int, level, search string, onlyNotifications bool) ([]LogEntry, int, map[string]int) {
	logsMu.RLock()
	defer logsMu.RUnlock()

	levelCounts := map[string]int{
		"all":   0,
		"error": 0,
		"warn":  0,
		"info":  0,
		"debug": 0,
	}

	cleanLevel := strings.ToLower(strings.TrimSpace(level))
	cleanSearch := strings.ToLower(strings.TrimSpace(search))

	var filtered []LogEntry
	for i := len(recentLogs) - 1; i >= 0; i-- {
		item := recentLogs[i]

		if onlyNotifications && !item.IsNotify {
			continue
		}

		levelCounts["all"]++
		switch item.Level {
		case "error", "fatal", "panic":
			levelCounts["error"]++
		case "warn", "warning":
			levelCounts["warn"]++
		case "info":
			levelCounts["info"]++
		case "debug", "trace":
			levelCounts["debug"]++
		}

		if cleanLevel != "" && cleanLevel != "all" {
			switch cleanLevel {
			case "error":
				if item.Level != "error" && item.Level != "fatal" && item.Level != "panic" {
					continue
				}
			case "warn":
				if item.Level != "warn" && item.Level != "warning" {
					continue
				}
			case "info":
				if item.Level != "info" {
					continue
				}
			case "debug":
				if item.Level != "debug" && item.Level != "trace" {
					continue
				}
			default:
				if item.Level != cleanLevel {
					continue
				}
			}
		}

		if cleanSearch != "" {
			msgLower := strings.ToLower(item.Message)
			callerLower := strings.ToLower(item.Caller)
			compLower := strings.ToLower(item.Component)
			taskLower := strings.ToLower(item.TaskID)
			actLower := strings.ToLower(item.Action)
			if !strings.Contains(msgLower, cleanSearch) &&
				!strings.Contains(callerLower, cleanSearch) &&
				!strings.Contains(compLower, cleanSearch) &&
				!strings.Contains(taskLower, cleanSearch) &&
				!strings.Contains(actLower, cleanSearch) {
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
		return []LogEntry{}, total, levelCounts
	}
	end := start + limit
	if end > total {
		end = total
	}

	pageSlice := make([]LogEntry, end-start)
	copy(pageSlice, filtered[start:end])
	return pageSlice, total, levelCounts
}

// ClearLogEntries clears the in-memory log buffer, SQLite audit_logs table, and truncates logs.txt.
func ClearLogEntries() {
	logsMu.Lock()
	recentLogs = nil
	logsMu.Unlock()

	auditDBMu.RLock()
	db := auditDB
	auditDBMu.RUnlock()
	if db != nil {
		_, _ = db.Exec("DELETE FROM audit_logs")
	}

	errorFileMu.Lock()
	defer errorFileMu.Unlock()
	if errorFile != nil {
		_ = errorFile.Close()
		errorFile = nil
	}
	errorFileSize = 0
	_ = os.Truncate(getLogFilePath(), 0)
}

// ExportLogsText returns formatted plain text of all recent in-memory logs.
func ExportLogsText() string {
	logsMu.RLock()
	defer logsMu.RUnlock()

	var sb strings.Builder
	for _, l := range recentLogs {
		sb.WriteString(fmt.Sprintf("[%s] [%s] [%s] [%s] %s\n",
			l.Timestamp.Format("2006-01-02 15:04:05.000"),
			strings.ToUpper(l.Level),
			l.Component,
			l.Caller,
			l.Message,
		))
	}
	return sb.String()
}

// GenerateDiagnosticReport creates an audit bundle of system diagnostics for troubleshooting.
func GenerateDiagnosticReport() map[string]any {
	logsMu.RLock()
	recentCount := len(recentLogs)
	errorCount := 0
	var recentErrors []LogEntry
	for i := len(recentLogs) - 1; i >= 0; i-- {
		if recentLogs[i].Level == "error" || recentLogs[i].Level == "fatal" {
			errorCount++
			if len(recentErrors) < 25 {
				recentErrors = append(recentErrors, recentLogs[i])
			}
		}
	}
	logsMu.RUnlock()

	auditDBMu.RLock()
	dbConnected := auditDB != nil
	auditDBMu.RUnlock()

	var m runtime.MemStats
	runtime.ReadMemStats(&m)

	return map[string]any{
		"timestamp": time.Now().Format(time.RFC3339),
		"system": map[string]any{
			"os":              runtime.GOOS,
			"arch":            runtime.GOARCH,
			"go_version":      runtime.Version(),
			"num_cpu":         runtime.NumCPU(),
			"num_goroutine":   runtime.NumGoroutine(),
			"memory_alloc_mb": float64(m.Alloc) / 1024 / 1024,
			"memory_sys_mb":   float64(m.Sys) / 1024 / 1024,
		},
		"audit": map[string]any{
			"sqlite_persisted": dbConnected,
			"memory_logs":      recentCount,
			"recent_errors":    errorCount,
			"sample_errors":    recentErrors,
		},
	}
}

func init() {
	zerolog.TimeFieldFormat = "2006-01-02 15:04:05.000"
	zerolog.CallerMarshalFunc = func(_ uintptr, file string, line int) string {
		return fmt.Sprintf("%s:%d", formatRelativePath(file), line)
	}

	consoleWriter := zerolog.ConsoleWriter{
		Out:        os.Stdout,
		TimeFormat: "2006-01-02 15:04:05.000",
		FormatCaller: func(i any) string {
			var caller string
			if str, ok := i.(string); ok {
				caller = str
			}
			return fmt.Sprintf("\x1b[36m%s\x1b[0m", caller)
		},
	}

	Log = zerolog.New(consoleWriter).
		With().
		Timestamp().
		CallerWithSkipFrameCount(3).
		Logger().
		Hook(systemLogHook{})
}

func getLogFilePath() string {
	logFilePathOnce.Do(func() {
		if exe, err := os.Executable(); err == nil {
			exeDir := filepath.Dir(exe)
			if !strings.Contains(strings.ToLower(exeDir), "temp") && !strings.Contains(strings.ToLower(exeDir), "go-build") {
				cachedLogFilePath = filepath.Join(exeDir, "logs.txt")
				return
			}
		}
		cachedLogFilePath = "logs.txt"
	})
	return cachedLogFilePath
}

func logToFileWithCaller(level, msg, caller string) {
	errorFileMu.Lock()
	defer errorFileMu.Unlock()

	filePath := getLogFilePath()

	if errorFile == nil {
		f, err := os.OpenFile(filePath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0666)
		if err != nil {
			fmt.Fprintf(os.Stderr, "[Logger] logToFileWithCaller: os.OpenFile(%s) failed: %v\n", filePath, err)
			return
		}
		errorFile = f
		if fi, statErr := f.Stat(); statErr == nil {
			errorFileSize = fi.Size()
		} else {
			errorFileSize = 0
		}
	}

	// Rotate log file if >= 10MB
	if errorFileSize >= maxLogFileSize {
		_ = errorFile.Close()
		errorFile = nil
		backupPath := filePath + ".1"
		_ = os.Remove(backupPath)
		_ = os.Rename(filePath, backupPath)
		errorFileSize = 0

		f, err := os.OpenFile(filePath, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0666)
		if err != nil {
			fmt.Fprintf(os.Stderr, "[Logger] logToFileWithCaller: os.OpenFile(%s) failed: %v\n", filePath, err)
			return
		}
		errorFile = f
	}

	now := time.Now().Format("2006-01-02 15:04:05.000")
	logLine := fmt.Sprintf("[%s] [%s] [%s] %s\n", now, strings.ToUpper(level), caller, msg)
	_, _ = errorFile.WriteString(logLine)
	errorFileSize += int64(len(logLine))
	if strings.EqualFold(level, "error") || strings.EqualFold(level, "fatal") {
		_ = errorFile.Sync()
	}
}

// Info logs an informational message with structured key-value pairs.
func Info(msg string, args ...any) {
	if len(args) > 0 {
		event := Log.Info()
		addKV(event, args)
		event.Msg(msg)
		return
	}
	Log.Info().Msg(msg)
}

// Warn logs a warning message with structured key-value pairs.
func Warn(msg string, args ...any) {
	if len(args) > 0 {
		event := Log.Warn()
		addKV(event, args)
		event.Msg(msg)
		return
	}
	Log.Warn().Msg(msg)
}

func isContextCanceledArgs(args []any) bool {
	for _, a := range args {
		if err, ok := a.(error); ok && errors.Is(err, context.Canceled) {
			return true
		}
	}
	return false
}

func isContextCanceledMessage(msg string) bool {
	return strings.Contains(strings.ToLower(msg), "context canceled")
}

func formatUserCanceledMessage(msg string) string {
	trimmed := strings.TrimSpace(msg)
	if strings.HasPrefix(trimmed, "[") {
		if end := strings.Index(trimmed, "]"); end > 0 && end < 40 {
			return trimmed[:end+1] + " Canceled by user"
		}
	}
	return "Canceled by user"
}

// Error logs an error message with structured key-value pairs.
// User-initiated context cancellations are logged cleanly at Info level instead of Error.
func Error(msg string, args ...any) {
	if isContextCanceledArgs(args) || isContextCanceledMessage(msg) {
		Log.Info().Msg(formatUserCanceledMessage(msg))
		return
	}
	if len(args) > 0 {
		event := Log.Error()
		addKV(event, args)
		event.Msg(msg)
		return
	}
	Log.Error().Msg(msg)
}

// Debug logs a debug-level message with structured key-value pairs.
func Debug(msg string, args ...any) {
	if len(args) > 0 {
		event := Log.Debug()
		addKV(event, args)
		event.Msg(msg)
		return
	}
	Log.Debug().Msg(msg)
}

// Fatal logs a fatal error message and immediately exits the process.
func Fatal(msg string, args ...any) {
	if len(args) > 0 {
		event := Log.Fatal()
		addKV(event, args)
		event.Msg(msg)
		return
	}
	Log.Fatal().Msg(msg)
}

// Infof logs a formatted informational string.
func Infof(format string, args ...any) {
	Log.Info().Msgf(format, args...)
}

// Warnf logs a formatted warning string.
func Warnf(format string, args ...any) {
	Log.Warn().Msgf(format, args...)
}

// Errorf logs a formatted error string.
// User-initiated context cancellations are logged cleanly at Info level instead of Error.
func Errorf(format string, args ...any) {
	if isContextCanceledArgs(args) {
		Log.Info().Msg(formatUserCanceledMessage(format))
		return
	}
	formatted := fmt.Sprintf(format, args...)
	if isContextCanceledMessage(formatted) {
		Log.Info().Msg(formatUserCanceledMessage(formatted))
		return
	}
	Log.Error().Msg(formatted)
}

// Debugf logs a formatted debug string.
func Debugf(format string, args ...any) {
	Log.Debug().Msgf(format, args...)
}

// Fatalf logs a formatted fatal string and terminates execution.
func Fatalf(format string, args ...any) {
	Log.Fatal().Msgf(format, args...)
}

func addKV(event *zerolog.Event, args []any) {
	for i := 0; i < len(args); i += 2 {
		if i+1 < len(args) {
			if key, ok := args[i].(string); ok {
				event.Interface(key, args[i+1])
			}
		}
	}
}
