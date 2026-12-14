package api

import (
	"fmt"
	"sync"

	"uploaderplus/internal/autostart"
	"uploaderplus/internal/notifications"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

var (
	autostartMu         sync.RWMutex
	autostartHeadless   bool
	autostartChangeHook func(enabled bool)
)

// SetAutostartBuildHeadless informs the autostart API whether this binary is a headless build.
func SetAutostartBuildHeadless(headless bool) {
	autostartMu.Lock()
	autostartHeadless = headless
	autostartMu.Unlock()
}

// SetAutostartChangeHook registers an optional UI/tray callback invoked whenever autostart changes via API.
func SetAutostartChangeHook(fn func(enabled bool)) {
	autostartMu.Lock()
	autostartChangeHook = fn
	autostartMu.Unlock()
}

// BroadcastAutostartStatus pushes the latest autostart status to all connected WebSocket clients.
func BroadcastAutostartStatus(st autostart.Status) {
	if automotionHub != nil {
		automotionHub.BroadcastEvent("system/autostart-updated", map[string]any{
			"status":    "ok",
			"autostart": st,
		})
	}
}

// InitAutostartRoutes registers SockR WebSocket RPC endpoints for managing PC boot/login autorun.
func InitAutostartRoutes(r *sockr.Router) {
	r.On("system/autostart-status", handleAutostartStatus)
	r.On("system/autostart-set", handleAutostartSet)
}

func isAutostartHeadless() bool {
	autostartMu.RLock()
	h := autostartHeadless
	autostartMu.RUnlock()
	return h
}

func handleAutostartStatus(c *sockr.Ctx) {
	st := autostart.GetStatus(isAutostartHeadless())
	c.Write(sockr.Msg{
		"status":    "ok",
		"autostart": st,
	})
}

func handleAutostartSet(c *sockr.Ctx) {
	enabled, hasEnabled := c.Payload.Data["enabled"].(bool)
	if !hasEnabled {
		c.Write(sockr.Msg{
			"status":  "error",
			"message": "missing boolean 'enabled' field",
		})
		return
	}

	headless := isAutostartHeadless()
	var (
		resStatus autostart.Status
		err       error
	)

	if enabled {
		mode := autostart.Mode(sockr.PayloadAs[string](c.Payload, "mode"))
		minimized := true
		if rawMin, ok := c.Payload.Data["minimized"].(bool); ok {
			minimized = rawMin
		}
		host := sockr.PayloadAs[string](c.Payload, "host")
		port := int(sockr.PayloadInt64(c.Payload, "port"))

		var st *autostart.Status
		st, err = autostart.Enable(autostart.Options{
			Mode:      mode,
			Minimized: minimized,
			Host:      host,
			Port:      port,
		})
		if err != nil {
			logger.Warnf("[Autostart] Failed to enable autorun: %v", err)
			c.Write(sockr.Msg{
				"status":  "error",
				"message": fmt.Sprintf("Failed to enable autorun: %v", err),
			})
			return
		}
		resStatus = *st
		logger.Infof("[Autostart] Enabled PC startup autorun (method=%s, mode=%s, minimized=%v)", resStatus.Method, resStatus.Mode, resStatus.Minimized)
	} else {
		if err = autostart.Disable(); err != nil {
			logger.Warnf("[Autostart] Failed to disable autorun: %v", err)
			c.Write(sockr.Msg{
				"status":  "error",
				"message": fmt.Sprintf("Failed to disable autorun: %v", err),
			})
			return
		}
		resStatus = autostart.GetStatus(headless)
		logger.Info("[Autostart] Disabled PC startup autorun")
	}

	autostartMu.RLock()
	hook := autostartChangeHook
	autostartMu.RUnlock()
	if hook != nil {
		hook(resStatus.Enabled)
	}

	msg := "Autorun on PC boot disabled."
	if resStatus.Enabled {
		msg = fmt.Sprintf("Autorun on PC boot enabled (%s mode).", resStatus.Mode)
	}

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeverityInfo,
		Title:       "PC Startup Setting Updated",
		Message:     msg,
		ActionLabel: "Open Settings",
		ActionHref:  "/settings",
		Metadata: map[string]any{
			"resource": "autostart",
			"action":   "edit",
			"enabled":  resStatus.Enabled,
			"mode":     string(resStatus.Mode),
		},
	})

	c.Write(sockr.Msg{
		"status":    "ok",
		"message":   msg,
		"autostart": resStatus,
	})

	BroadcastAutostartStatus(resStatus)
}
