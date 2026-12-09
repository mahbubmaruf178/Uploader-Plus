package api

import (
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/persistence"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

// ClientErrorPayload represents a frontend UI / ErrorBoundary error submitted to the backend.
type ClientErrorPayload struct {
	Boundary       string `json:"boundary"`
	Route          string `json:"route"`
	Message        string `json:"message"`
	Stack          string `json:"stack"`
	ComponentStack string `json:"component_stack"`
	UserAgent      string `json:"user_agent"`
	Metadata       any    `json:"metadata,omitempty"`
}

// InitClientErrorRoutes registers SockR WebSocket RPC endpoints for frontend error storage and inspection.
func InitClientErrorRoutes(r *sockr.Router) {
	r.On("system/client-error-report", handleWSClientErrorReport)
	r.On("system/client-errors-list", handleWSClientErrorsList)
	r.On("system/client-errors-clear", handleWSClientErrorsClear)
}

func isLoopbackRemote(remoteAddr string) bool {
	host, _, err := net.SplitHostPort(remoteAddr)
	if err != nil {
		host = remoteAddr
	}
	ip := net.ParseIP(strings.TrimSpace(host))
	return ip != nil && ip.IsLoopback()
}

func storeClientError(payload ClientErrorPayload, fallbackUA string) (int64, string, error) {
	boundary := strings.TrimSpace(payload.Boundary)
	if boundary == "" {
		boundary = "frontend"
	}
	message := strings.TrimSpace(payload.Message)
	if message == "" {
		message = "Unknown frontend error"
	}
	ua := strings.TrimSpace(payload.UserAgent)
	if ua == "" {
		ua = fallbackUA
	}

	metaJSON := ""
	if payload.Metadata != nil {
		if b, err := json.Marshal(payload.Metadata); err == nil {
			metaJSON = string(b)
		}
	}

	rec := persistence.ClientErrorRecord{
		Boundary:       boundary,
		Route:          strings.TrimSpace(payload.Route),
		Message:        message,
		Stack:          payload.Stack,
		ComponentStack: payload.ComponentStack,
		UserAgent:      ua,
		Metadata:       metaJSON,
		CreatedAt:      time.Now().UTC().Format(time.RFC3339),
	}

	var (
		savedID int64
		saveErr error
	)
	if persistence.GetSharedDB() != nil {
		savedID, saveErr = persistence.SaveClientError(rec)
	}

	// Also persist a timestamped crash report file under data/crashes/ and structured log
	stackBody := strings.Builder{}
	if rec.Route != "" {
		stackBody.WriteString("Route: " + rec.Route + "\n")
	}
	if rec.UserAgent != "" {
		stackBody.WriteString("User-Agent: " + rec.UserAgent + "\n")
	}
	if rec.Stack != "" {
		stackBody.WriteString("\nJS Stack:\n" + rec.Stack + "\n")
	}
	if rec.ComponentStack != "" {
		stackBody.WriteString("\nComponent Stack:\n" + rec.ComponentStack + "\n")
	}
	if metaJSON != "" {
		stackBody.WriteString("\nMetadata:\n" + metaJSON + "\n")
	}

	reportPath := crashguard.WriteCrashReport("ui-"+boundary, message, []byte(stackBody.String()))

	logger.Errorf("[UI Error] boundary=%q route=%q id=%d msg=%s", boundary, rec.Route, savedID, message)

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategoryError,
		Severity:    notifications.SeverityError,
		Title:       fmt.Sprintf("UI Error Caught (%s)", boundary),
		Message:     message,
		Host:        "Frontend",
		ActionLabel: "Diagnostics",
		ActionHref:  "/settings",
	})

	if automotionHub != nil {
		rec.ID = savedID
		automotionHub.BroadcastEvent("system/client-error-logged", map[string]any{
			"status":      "ok",
			"error":       rec,
			"report_path": reportPath,
		})
	}

	return savedID, reportPath, saveErr
}

// HandleClientErrors handles HTTP POST (report error), GET (list errors), and DELETE (clear errors) at /api/client-errors.
func HandleClientErrors(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	switch r.Method {
	case http.MethodPost:
		// Allow authenticated clients OR local loopback (so pre-login desktop errors are still captured).
		if !ValidateSessionToken(ExtractToken(r)) && !isLoopbackRemote(r.RemoteAddr) {
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Unauthorized"})
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, 32<<10)
		var payload ClientErrorPayload
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Invalid error report payload"})
			return
		}

		id, reportPath, err := storeClientError(payload, r.UserAgent())
		if err != nil {
			logger.Warnf("[UI Error] SQLite save failed (crash file=%s): %v", reportPath, err)
		}

		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":      "ok",
			"id":          id,
			"report_path": reportPath,
		})

	case http.MethodGet:
		if !ValidateSessionToken(ExtractToken(r)) {
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Unauthorized"})
			return
		}
		limit := 50
		if q := r.URL.Query().Get("limit"); q != "" {
			if n, err := strconv.Atoi(q); err == nil && n > 0 {
				limit = n
			}
		}
		items, err := persistence.ListClientErrors(limit)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": err.Error()})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status": "ok",
			"errors": items,
		})

	case http.MethodDelete:
		if !ValidateSessionToken(ExtractToken(r)) {
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Unauthorized"})
			return
		}
		if err := persistence.ClearClientErrors(); err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": err.Error()})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "ok"})

	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Method not allowed"})
	}
}

func handleWSClientErrorReport(c *sockr.Ctx) {
	payload := ClientErrorPayload{
		Boundary:       sockr.PayloadAs[string](c.Payload, "boundary"),
		Route:          sockr.PayloadAs[string](c.Payload, "route"),
		Message:        sockr.PayloadAs[string](c.Payload, "message"),
		Stack:          sockr.PayloadAs[string](c.Payload, "stack"),
		ComponentStack: sockr.PayloadAs[string](c.Payload, "component_stack"),
		UserAgent:      sockr.PayloadAs[string](c.Payload, "user_agent"),
	}
	if c.Payload != nil && c.Payload.Data != nil {
		payload.Metadata = c.Payload.Data["metadata"]
	}

	id, reportPath, err := storeClientError(payload, "")
	if err != nil {
		logger.Warnf("[UI Error] WS save failed: %v", err)
	}
	c.Write(sockr.Msg{
		"status":      "ok",
		"id":          id,
		"report_path": reportPath,
	})
}

func handleWSClientErrorsList(c *sockr.Ctx) {
	limit := int(sockr.PayloadInt64(c.Payload, "limit"))
	if limit <= 0 {
		limit = 50
	}
	items, err := persistence.ListClientErrors(limit)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status": "ok",
		"errors": items,
	})
}

func handleWSClientErrorsClear(c *sockr.Ctx) {
	if err := persistence.ClearClientErrors(); err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{"status": "ok"})
}
