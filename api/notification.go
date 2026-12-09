package api

import (
	"math"
	"sync"
	"time"

	"uploaderplus/internal/notifications"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

var (
	notificationHub   *sockr.Hub
	notificationHubMu sync.RWMutex
	notifListenerOnce sync.Once
)

// SetNotificationHub stores the global SockR hub and attaches the dedicated Notification EventBus listener.
// Logger entries are intentionally NOT subscribed here so developer logs never surface as user notifications.
func SetNotificationHub(hub *sockr.Hub) {
	notificationHubMu.Lock()
	notificationHub = hub
	notificationHubMu.Unlock()

	notifListenerOnce.Do(func() {
		notifications.SubscribeAll(func(n notifications.Notification) {
			notificationHubMu.RLock()
			h := notificationHub
			notificationHubMu.RUnlock()

			if h != nil {
				h.BroadcastEvent("notification/event", notificationToMap(n))
			}
		})
	})
}

func notificationToMap(n notifications.Notification) map[string]any {
	payload := map[string]any{
		"id":           n.ID,
		"timestamp":    n.Timestamp.Format(time.RFC3339),
		"type":         string(n.Type),
		"category":     string(n.Category),
		"severity":     string(n.Severity),
		"title":        n.Title,
		"message":      n.Message,
		"task_id":      n.TaskID,
		"host":         n.Host,
		"file_name":    n.FileName,
		"file_size":    n.FileSize,
		"saved_path":   n.SavedPath,
		"url":          n.URL,
		"action_label": n.ActionLabel,
		"action_href":  n.ActionHref,
	}
	if len(n.Metadata) > 0 {
		payload["metadata"] = n.Metadata
	}
	return payload
}

// InitNotificationRoutes registers WebSocket endpoints for the dedicated Notification EventBus
// and separate developer log streams.
func InitNotificationRoutes(router *sockr.Router) {
	// Dedicated Notification EventBus endpoints
	router.On("notification/list", handleNotificationList)
	router.On("notification/clear", handleNotificationClear)
	router.On("notification/export", handleNotificationExport)

	// Developer Logs & Diagnostics endpoints (strictly separated from notifications)
	router.On("system/logs", handleSystemLogs)
	router.On("system/logs-clear", handleSystemLogsClear)
	router.On("system/logs-export", handleSystemLogsExport)
	router.On("system/diagnostic-report", handleSystemDiagnosticReport)
}

func handleNotificationList(c *sockr.Ctx) {
	page := int(sockr.PayloadInt64(c.Payload, "page"))
	if page <= 0 {
		page = 1
	}

	limit := int(sockr.PayloadInt64(c.Payload, "limit"))
	if limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}

	category := sockr.PayloadAs[string](c.Payload, "category")
	severity := sockr.PayloadAs[string](c.Payload, "severity")
	search := sockr.PayloadAs[string](c.Payload, "search")

	items, total, counts := notifications.List(page, limit, category, severity, search)

	pages := 1
	if total > 0 {
		pages = int(math.Ceil(float64(total) / float64(limit)))
	}

	c.Write(sockr.Msg{
		"status":        "ok",
		"notifications": items,
		"logs":          items,
		"total":         total,
		"page":          page,
		"limit":         limit,
		"pages":         pages,
		"counts":        counts,
		"message":       "Notifications retrieved successfully",
	})
}

func handleNotificationClear(c *sockr.Ctx) {
	notifications.Clear()
	c.Write(sockr.Msg{
		"status":  "ok",
		"message": "Notifications cleared successfully",
	})

	notificationHubMu.RLock()
	h := notificationHub
	notificationHubMu.RUnlock()
	if h != nil {
		h.BroadcastEvent("notification/cleared", map[string]any{
			"status": "ok",
		})
	}
}

func handleNotificationExport(c *sockr.Ctx) {
	text := notifications.ExportText()
	c.Write(sockr.Msg{
		"status":   "ok",
		"content":  text,
		"filename": "uploaderplus-notifications.txt",
		"message":  "Notifications exported successfully",
	})
}

func handleSystemLogs(c *sockr.Ctx) {
	page := int(sockr.PayloadInt64(c.Payload, "page"))
	if page <= 0 {
		page = 1
	}

	limit := int(sockr.PayloadInt64(c.Payload, "limit"))
	if limit <= 0 {
		limit = 20
	}
	if limit > 200 {
		limit = 200
	}

	level := sockr.PayloadAs[string](c.Payload, "level")
	search := sockr.PayloadAs[string](c.Payload, "search")

	onlyNotifications := false
	if val, ok := c.Payload.Data["only_notifications"].(bool); ok {
		onlyNotifications = val
	}

	entries, total, counts := logger.GetLogEntries(page, limit, level, search, onlyNotifications)

	pages := 1
	if total > 0 {
		pages = int(math.Ceil(float64(total) / float64(limit)))
	}

	c.Write(sockr.Msg{
		"status":  "ok",
		"logs":    entries,
		"total":   total,
		"page":    page,
		"limit":   limit,
		"pages":   pages,
		"counts":  counts,
		"message": "Logs retrieved successfully",
	})
}

func handleSystemLogsClear(c *sockr.Ctx) {
	logger.ClearLogEntries()
	c.Write(sockr.Msg{
		"status":  "ok",
		"message": "Log buffer and logs.txt cleared successfully",
	})

	notificationHubMu.RLock()
	h := notificationHub
	notificationHubMu.RUnlock()
	if h != nil {
		h.BroadcastEvent("system/logs-cleared", map[string]any{
			"status": "ok",
		})
	}
}

func handleSystemLogsExport(c *sockr.Ctx) {
	text := logger.ExportLogsText()
	c.Write(sockr.Msg{
		"status":   "ok",
		"content":  text,
		"filename": "uploaderplus-logs.txt",
		"message":  "Logs exported successfully",
	})
}

func handleSystemDiagnosticReport(c *sockr.Ctx) {
	report := logger.GenerateDiagnosticReport()
	c.Write(sockr.Msg{
		"status": "ok",
		"data":   report,
	})
}
