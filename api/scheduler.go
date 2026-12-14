package api

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"

	"uploaderplus/internal/config"
	"uploaderplus/internal/engine"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/scheduler"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

const bandwidthScheduleSettingKey = "bandwidth_schedule"

var (
	windowSchedulerMu sync.RWMutex
	windowScheduler   *scheduler.WindowScheduler
)

// InitSchedulerRoutes registers WebSocket endpoints for Bandwidth & Queue Scheduler rules.
func InitSchedulerRoutes(router *sockr.Router) {
	router.On("scheduler/get", handleSchedulerGet)
	router.On("scheduler/save", handleSchedulerSave)
	router.On("scheduler/status", handleSchedulerStatus)
	router.On("scheduler/apply", handleSchedulerApply)
}

func getOrInitWindowScheduler() *scheduler.WindowScheduler {
	windowSchedulerMu.Lock()
	defer windowSchedulerMu.Unlock()
	if windowScheduler != nil {
		return windowScheduler
	}

	ws := scheduler.NewWindowScheduler(scheduler.WindowCallbacks{
		GetDefaults: func() (int64, int64, int) {
			appCfg, err := config.GetAppConfig()
			if err != nil || appCfg == nil {
				return 0, 0, 5
			}
			maxDL := appCfg.MaxActiveDownloads
			if maxDL <= 0 {
				maxDL = 5
			}
			return appCfg.GlobalDownloadLimit, appCfg.GlobalUploadLimit, maxDL
		},
		ApplyLimits: func(dlBps int64, ulBps int64, maxActiveDL int) {
			if engine.Instance == nil {
				return
			}
			engine.Instance.SetGlobalLimits(dlBps, ulBps)
			if maxActiveDL > 0 {
				engine.Instance.SetMaxActiveDownloads(maxActiveDL)
			}
		},
		PauseAll: func(ctx context.Context) int {
			if engine.Instance == nil {
				return 0
			}
			return engine.Instance.PauseAllTasks(ctx)
		},
		ResumeAll: func(ctx context.Context) int {
			if engine.Instance == nil {
				return 0
			}
			return engine.Instance.ResumeAllTasks(ctx)
		},
		OnStatusChange: func(status scheduler.ScheduleStatus) {
			settingsHubMu.RLock()
			h := settingsHub
			settingsHubMu.RUnlock()
			if h != nil {
				h.BroadcastEvent("scheduler/status", map[string]any{
					"status":     "ok",
					"evaluation": status,
				})
			}
		},
	})

	// Load saved config from SQLite settings table if present
	if raw, err := persistence.GetGlobalSetting(bandwidthScheduleSettingKey); err == nil && raw != "" {
		var cfg scheduler.ScheduleConfig
		if uErr := json.Unmarshal([]byte(raw), &cfg); uErr == nil {
			ws.UpdateConfig(context.Background(), cfg)
		}
	}

	windowScheduler = ws
	return windowScheduler
}

// StartBandwidthScheduler starts the background schedule window evaluator loop.
func StartBandwidthScheduler(ctx context.Context) {
	ws := getOrInitWindowScheduler()
	go ws.Start(ctx)
}

func handleSchedulerGet(c *sockr.Ctx) {
	ws := getOrInitWindowScheduler()
	c.Write(sockr.Msg{
		"status":     "ok",
		"config":     ws.GetConfig(),
		"evaluation": ws.GetStatus(),
	})
}

func handleSchedulerStatus(c *sockr.Ctx) {
	ws := getOrInitWindowScheduler()
	c.Write(sockr.Msg{
		"status":     "ok",
		"evaluation": ws.GetStatus(),
	})
}

func handleSchedulerApply(c *sockr.Ctx) {
	ws := getOrInitWindowScheduler()
	st := ws.UpdateConfig(context.Background(), ws.GetConfig())
	c.Write(sockr.Msg{
		"status":     "ok",
		"message":    "Schedule evaluated and applied",
		"evaluation": st,
	})
}

func handleSchedulerSave(c *sockr.Ctx) {
	rawBytes, err := json.Marshal(c.Payload.Data)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("invalid schedule payload: %v", err)})
		return
	}

	var cfg scheduler.ScheduleConfig
	if err := json.Unmarshal(rawBytes, &cfg); err != nil {
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("failed to parse schedule config: %v", err)})
		return
	}
	cfg = scheduler.NormalizeScheduleConfig(cfg)

	encoded, err := json.Marshal(cfg)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("failed to encode schedule config: %v", err)})
		return
	}
	if persistence.GetSharedDB() != nil {
		if err := persistence.SaveGlobalSetting(bandwidthScheduleSettingKey, string(encoded)); err != nil {
			logger.Errorf("[Scheduler] handleSchedulerSave: SaveGlobalSetting failed: %v", err)
			c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("failed to persist schedule: %v", err)})
			return
		}
	}

	ws := getOrInitWindowScheduler()
	prevCfg := ws.GetConfig()
	st := ws.UpdateConfig(context.Background(), cfg)

	action := "edit"
	title := "Bandwidth Schedule Updated"
	severity := notifications.SeverityInfo
	if len(cfg.Rules) > len(prevCfg.Rules) {
		action = "add"
		title = "Schedule Rule Added"
		severity = notifications.SeveritySuccess
	} else if len(cfg.Rules) < len(prevCfg.Rules) {
		action = "delete"
		title = "Schedule Rule Deleted"
		severity = notifications.SeverityWarning
	}
	stateLabel := "disabled"
	if cfg.Enabled {
		stateLabel = "enabled"
	}
	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    severity,
		Title:       title,
		Message:     fmt.Sprintf("Bandwidth & queue scheduler saved (%s, %d rule(s)).", stateLabel, len(cfg.Rules)),
		ActionLabel: "Open Settings",
		ActionHref:  "/settings",
		Metadata: map[string]any{
			"resource": "scheduler",
			"action":   action,
			"enabled":  cfg.Enabled,
			"rules":    len(cfg.Rules),
		},
	})

	c.Write(sockr.Msg{
		"status":     "ok",
		"message":    "Bandwidth & queue schedule saved",
		"config":     ws.GetConfig(),
		"evaluation": st,
	})

	settingsHubMu.RLock()
	h := settingsHub
	settingsHubMu.RUnlock()
	if h != nil {
		h.BroadcastEvent("scheduler/updated", map[string]any{
			"status":     "ok",
			"config":     ws.GetConfig(),
			"evaluation": st,
		})
	}
}
