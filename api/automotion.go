package api

import (
	"fmt"
	"strings"
	"time"

	"uploaderplus/internal/automotion"
	"uploaderplus/internal/config"
	"uploaderplus/internal/filemanager"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/notifications"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

var automotionHub *sockr.Hub

// SetHub stores the global SockR hub for event broadcasting.
func SetHub(hub *sockr.Hub) {
	automotionHub = hub
}

// InitAutoMotionRoutes registers AutoMotion WebSocket endpoints.
func InitAutoMotionRoutes(router *sockr.Router) {
	// Wire automotion manager broadcast strictly to subscribers of "uploads" and "automotion" topics
	automotion.Instance.SetBroadcaster(func(event string, payload any) {
		if automotionHub != nil {
			var msg map[string]any
			if m, ok := payload.(map[string]any); ok {
				msg = m
			} else {
				msg = map[string]any{
					"event": event,
					"data":  payload,
				}
			}
			automotionHub.BroadcastTopic("uploads", event, msg)
			automotionHub.BroadcastTopic("automotion", event, msg)
			if event == automotion.EventDuplicateUpload {
				automotionHub.BroadcastEvent(event, msg)
			}

			if event == automotion.EventTaskProgress {
				broadcastUploadTaskProgressThrottled(1000 * time.Millisecond)
			} else if event == automotion.EventTaskCompleted || event == automotion.EventTaskFailed || event == automotion.EventTaskStarted || event == automotion.EventTaskQueued {
				broadcastUploadTaskProgressThrottled(0)
			}
		}
	})

	router.On("automotion/get-config", handleAutoMotionGetConfig)
	router.On("automotion/save-config", handleAutoMotionSaveConfig)
	router.On("automotion/history", handleAutoMotionHistory)
	router.On("automotion/clear-history", handleAutoMotionClearHistory)
	router.On("automotion/trigger", handleAutoMotionTrigger)
	router.On("automotion/delete-task", handleAutoMotionDeleteTask)
	router.On("automotion/task-delete", handleAutoMotionDeleteTask)
	router.On("automotion/pause-task", handleAutoMotionPauseTask)
	router.On("automotion/task-pause", handleAutoMotionPauseTask)
	router.On("automotion/task-cancel", handleAutoMotionPauseTask)
	router.On("automotion/update-task", handleAutoMotionUpdateTask)
	router.On("automotion/task-retry", handleAutoMotionRetryTask)
	router.On("automotion/add-task", handleAutoMotionAddTask)
	router.On("automotion/pending-duplicates", handleAutoMotionPendingDuplicates)
	router.On("automotion/duplicate-action", handleAutoMotionDuplicateAction)
}

func handleAutoMotionPendingDuplicates(c *sockr.Ctx) {
	c.Write(sockr.Msg{
		"status":  "ok",
		"prompts": automotion.Instance.GetPendingDuplicatePrompts(),
	})
}

func handleAutoMotionDuplicateAction(c *sockr.Ctx) {
	promptID := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "prompt_id"))
	action := strings.ToLower(strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "action")))
	if promptID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "prompt_id is required"})
		return
	}
	allowUpload := action == "upload" || action == "force" || action == "retry"
	task, err := automotion.Instance.ResolveDuplicatePrompt(promptID, allowUpload)
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	msg := "Duplicate upload skipped"
	if allowUpload {
		msg = "Duplicate upload queued"
	}
	c.Write(sockr.Msg{"status": "ok", "action": action, "message": msg, "task": task})
}

func handleAutoMotionGetConfig(c *sockr.Ctx) {
	cfg, err := automotion.LoadConfig()
	if err != nil {
		logger.Errorf("[AutoMotion] handleAutoMotionGetConfig: automotion.LoadConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("failed to load config: %v", err)})
		return
	}

	// Fetch available accounts from host.json using the centralized driver registry
	hostsCfg, _ := config.GetAllHostConfig()
	var accounts []map[string]string
	if hostsCfg != nil {
		for _, drv := range host_regiester.ListDrivers() {
			if slicePtr, err := host_regiester.GetServiceUploadsSlice(hostsCfg, drv.Name); err == nil && slicePtr != nil {
				for _, u := range *slicePtr {
					accounts = append(accounts, map[string]string{
						"host":  drv.Name,
						"title": u.Title,
					})
				}
			}
		}
	}

	c.Write(sockr.Msg{
		"status":   "ok",
		"config":   cfg,
		"accounts": accounts,
	})
}

func extractStringSlice(raw any) []string {
	var out []string
	switch v := raw.(type) {
	case []any:
		for _, item := range v {
			if s, ok := item.(string); ok && strings.TrimSpace(s) != "" {
				out = append(out, strings.TrimSpace(s))
			}
		}
	case []string:
		for _, s := range v {
			if strings.TrimSpace(s) != "" {
				out = append(out, strings.TrimSpace(s))
			}
		}
	case string:
		for _, p := range strings.Split(v, ",") {
			if strings.TrimSpace(p) != "" {
				out = append(out, strings.TrimSpace(p))
			}
		}
	}
	return out
}

func parseTargetsFromData(data map[string]any) []automotion.HostTarget {
	if data == nil {
		return nil
	}
	fallbackExts := extractStringSlice(data["extensions"])
	if len(fallbackExts) == 0 {
		fallbackExts = automotion.DefaultExtensions()
	}

	var targets []automotion.HostTarget
	if rawTargets, ok := data["targets"].([]any); ok {
		for _, item := range rawTargets {
			if m, ok := item.(map[string]any); ok {
				h, _ := m["host"].(string)
				acc, _ := m["account_title"].(string)
				fid, _ := m["folder_id"].(string)
				tEnabled := true
				if rawEnabled, exists := m["enabled"]; exists {
					if b, ok := rawEnabled.(bool); ok {
						tEnabled = b
					}
				}
				tExts := extractStringSlice(m["extensions"])
				if len(tExts) == 0 {
					tExts = append([]string(nil), fallbackExts...)
				}
				rotateAcc, _ := m["rotate_accounts"].(bool)
				fbHost, _ := m["fallback_host"].(string)
				fbAcc, _ := m["fallback_account_title"].(string)
				fbFld, _ := m["fallback_folder_id"].(string)
				h = strings.ToLower(strings.TrimSpace(h))
				if h != "" {
					targets = append(targets, automotion.HostTarget{
						Enabled:              tEnabled,
						Host:                 h,
						AccountTitle:         strings.TrimSpace(acc),
						FolderID:             strings.TrimSpace(fid),
						Extensions:           tExts,
						RotateAccounts:       rotateAcc,
						FallbackHost:         strings.ToLower(strings.TrimSpace(fbHost)),
						FallbackAccountTitle: strings.TrimSpace(fbAcc),
						FallbackFolderID:     strings.TrimSpace(fbFld),
					})
				}
			} else if s, ok := item.(string); ok && strings.TrimSpace(s) != "" {
				targets = append(targets, automotion.HostTarget{
					Enabled:    true,
					Host:       strings.ToLower(strings.TrimSpace(s)),
					Extensions: append([]string(nil), fallbackExts...),
				})
			}
		}
	}
	if len(targets) == 0 {
		if rawHosts, ok := data["hosts"].([]any); ok {
			for _, item := range rawHosts {
				if s, ok := item.(string); ok && strings.TrimSpace(s) != "" {
					targets = append(targets, automotion.HostTarget{
						Enabled:    true,
						Host:       strings.ToLower(strings.TrimSpace(s)),
						Extensions: append([]string(nil), fallbackExts...),
					})
				}
			}
		}
	}
	return targets
}

func handleAutoMotionSaveConfig(c *sockr.Ctx) {
	hasTopEnabled := false
	enabled := false
	if c.Payload != nil && c.Payload.Data != nil {
		if _, exists := c.Payload.Data["enabled"]; exists {
			hasTopEnabled = true
			enabled = sockr.PayloadAs[bool](c.Payload, "enabled")
		}
	}
	hostName := sockr.PayloadAs[string](c.Payload, "host")
	accountTitle := sockr.PayloadAs[string](c.Payload, "account_title")
	folderID := sockr.PayloadAs[string](c.Payload, "folder_id")

	var exts []string
	var targets []automotion.HostTarget
	if c.Payload != nil && c.Payload.Data != nil {
		targets = parseTargetsFromData(c.Payload.Data)
		exts = extractStringSlice(c.Payload.Data["extensions"])
	}

	if !hasTopEnabled {
		if len(targets) > 0 {
			for _, t := range targets {
				if t.Enabled {
					enabled = true
					break
				}
			}
		} else {
			enabled = true
		}
	}

	if len(exts) == 0 {
		if len(targets) > 0 && len(targets[0].Extensions) > 0 {
			exts = append([]string(nil), targets[0].Extensions...)
		} else {
			exts = automotion.DefaultExtensions()
		}
	}

	prevCfg, _ := automotion.LoadConfig()
	prevCount := 0
	if prevCfg != nil {
		prevCount = len(prevCfg.Targets)
	}

	cfg := &automotion.Config{
		Enabled:      enabled,
		Targets:      targets,
		Host:         strings.ToLower(strings.TrimSpace(hostName)),
		AccountTitle: strings.TrimSpace(accountTitle),
		Extensions:   exts,
		FolderID:     strings.TrimSpace(folderID),
	}

	if err := automotion.SaveConfig(cfg); err != nil {
		logger.Errorf("[AutoMotion] handleAutoMotionSaveConfig: automotion.SaveConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("failed to save config: %v", err)})
		return
	}

	logger.Debugf("[AutoMotion] Configuration updated: Targets=%+v", cfg.Targets)

	enabledTargets := 0
	for _, t := range cfg.Targets {
		if t.Enabled {
			enabledTargets++
		}
	}
	amAction := "edit"
	amTitle := "AutoMotion Rules Updated"
	amSeverity := notifications.SeverityInfo
	if len(cfg.Targets) > prevCount {
		amAction = "add"
		amTitle = "AutoMotion Rule Added"
		amSeverity = notifications.SeveritySuccess
	} else if len(cfg.Targets) < prevCount {
		amAction = "delete"
		amTitle = "AutoMotion Rule Deleted"
		amSeverity = notifications.SeverityWarning
	}
	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    amSeverity,
		Title:       amTitle,
		Message:     fmt.Sprintf("AutoMotion pipeline saved (%d/%d target rule(s) enabled).", enabledTargets, len(cfg.Targets)),
		ActionLabel: "Open AutoMotion",
		ActionHref:  "/automotion",
		Metadata: map[string]any{
			"resource":        "automotion",
			"action":          amAction,
			"total_targets":   len(cfg.Targets),
			"enabled_targets": enabledTargets,
		},
	})

	c.Write(sockr.Msg{
		"status":  "ok",
		"message": "AutoMotion configuration saved successfully",
		"config":  cfg,
	})
}

func handleAutoMotionHistory(c *sockr.Ctx) {
	tasks := automotion.Instance.GetTasks()
	totalCount := len(tasks)
	limit := int(sockr.PayloadInt64(c.Payload, "limit"))
	offset := int(sockr.PayloadInt64(c.Payload, "offset"))
	if limit > 0 {
		if offset < 0 {
			offset = 0
		}
		if offset >= len(tasks) {
			tasks = []*automotion.AutoUploadTask{}
		} else {
			end := offset + limit
			if end > len(tasks) {
				end = len(tasks)
			}
			tasks = tasks[offset:end]
		}
	}
	c.Write(sockr.Msg{
		"status":      "ok",
		"tasks":       tasks,
		"total_count": totalCount,
	})
}

func handleAutoMotionClearHistory(c *sockr.Ctx) {
	automotion.Instance.ClearHistory()
	c.Write(sockr.Msg{
		"status":  "ok",
		"message": "AutoMotion history cleared",
	})
}

func handleAutoMotionTrigger(c *sockr.Ctx) {
	filePath := sockr.PayloadAs[string](c.Payload, "file_path")
	if filePath == "" {
		c.Write(sockr.Msg{"status": "error", "message": "file_path is required"})
		return
	}

	// File Sandbox Guard: strictly reject paths outside download sandbox
	safePath, sErr := filemanager.ValidateSafePath(config.GetDownloadDir(), filePath)
	if sErr != nil {
		logger.Warnf("[AutoMotion] handleAutoMotionTrigger blocked out-of-sandbox path %q: %v", filePath, sErr)
		c.Write(sockr.Msg{"status": "error", "message": sErr.Error()})
		return
	}
	filePath = safePath

	var customTargets []automotion.HostTarget
	if c.Payload != nil && c.Payload.Data != nil {
		customTargets = parseTargetsFromData(c.Payload.Data)
	}

	var (
		tasks []*automotion.AutoUploadTask
		err   error
	)
	if len(customTargets) > 0 {
		cfg, cfgErr := automotion.LoadConfig()
		if cfgErr != nil {
			logger.Errorf("[AutoMotion] handleAutoMotionTrigger: automotion.LoadConfig failed: %v", cfgErr)
			c.Write(sockr.Msg{"status": "error", "message": cfgErr.Error()})
			return
		}
		cfg.Targets = customTargets
		tasks, err = automotion.Instance.ScanAndQueue(filePath, cfg)
	} else {
		tasks, err = automotion.Instance.OnDownloadComplete(filePath)
	}
	if err != nil {
		logger.Errorf("[AutoMotion] handleAutoMotionTrigger error: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	c.Write(sockr.Msg{
		"status":       "ok",
		"queued_count": len(tasks),
		"tasks":        tasks,
	})
}

func handleAutoMotionDeleteTask(c *sockr.Ctx) {
	id := sockr.PayloadAs[string](c.Payload, "id")
	if id == "" {
		c.Write(sockr.Msg{"status": "error", "message": "task id is required"})
		return
	}
	if !automotion.Instance.DeleteTask(id) {
		c.Write(sockr.Msg{"status": "error", "message": "task not found"})
		return
	}
	c.Write(sockr.Msg{
		"status":  "ok",
		"id":      id,
		"message": "Task deleted",
		"tasks":   automotion.Instance.GetTasks(),
	})
}

func handleAutoMotionRetryTask(c *sockr.Ctx) {
	id := sockr.PayloadAs[string](c.Payload, "id")
	filePath := sockr.PayloadAs[string](c.Payload, "file_path")
	hostName := sockr.PayloadAs[string](c.Payload, "host")
	accountTitle := sockr.PayloadAs[string](c.Payload, "account_title")
	folderID := sockr.PayloadAs[string](c.Payload, "folder_id")

	if id == "" {
		c.Write(sockr.Msg{"status": "error", "message": "task id is required"})
		return
	}
	if strings.TrimSpace(filePath) != "" {
		safePath, sErr := filemanager.ValidateSafePath(config.GetDownloadDir(), filePath)
		if sErr != nil {
			c.Write(sockr.Msg{"status": "error", "message": sErr.Error()})
			return
		}
		filePath = safePath
	}
	task, err := automotion.Instance.UpdateTask(id, filePath, hostName, accountTitle, folderID, true)
	if err != nil {
		logger.Errorf("[AutoMotion] handleAutoMotionRetryTask: automotion.Instance.UpdateTask failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status":  "ok",
		"message": "Task re-queued",
		"task":    task,
		"tasks":   automotion.Instance.GetTasks(),
	})
}

func handleAutoMotionUpdateTask(c *sockr.Ctx) {
	id := sockr.PayloadAs[string](c.Payload, "id")
	filePath := sockr.PayloadAs[string](c.Payload, "file_path")
	hostName := sockr.PayloadAs[string](c.Payload, "host")
	accountTitle := sockr.PayloadAs[string](c.Payload, "account_title")
	folderID := sockr.PayloadAs[string](c.Payload, "folder_id")
	restart := sockr.PayloadAs[bool](c.Payload, "restart")

	if id == "" {
		c.Write(sockr.Msg{"status": "error", "message": "task id is required"})
		return
	}
	if strings.TrimSpace(filePath) != "" {
		safePath, sErr := filemanager.ValidateSafePath(config.GetDownloadDir(), filePath)
		if sErr != nil {
			c.Write(sockr.Msg{"status": "error", "message": sErr.Error()})
			return
		}
		filePath = safePath
	}
	task, err := automotion.Instance.UpdateTask(id, filePath, hostName, accountTitle, folderID, restart)
	if err != nil {
		logger.Errorf("[AutoMotion] handleAutoMotionUpdateTask: automotion.Instance.UpdateTask failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status":  "ok",
		"message": "Task updated",
		"task":    task,
		"tasks":   automotion.Instance.GetTasks(),
	})
}

func handleAutoMotionAddTask(c *sockr.Ctx) {
	filePath := sockr.PayloadAs[string](c.Payload, "file_path")
	hostName := sockr.PayloadAs[string](c.Payload, "host")
	accountTitle := sockr.PayloadAs[string](c.Payload, "account_title")
	folderID := sockr.PayloadAs[string](c.Payload, "folder_id")

	if strings.TrimSpace(filePath) == "" {
		c.Write(sockr.Msg{"status": "error", "message": "file_path is required"})
		return
	}
	safePath, sErr := filemanager.ValidateSafePath(config.GetDownloadDir(), filePath)
	if sErr != nil {
		logger.Warnf("[AutoMotion] handleAutoMotionAddTask blocked out-of-sandbox path %q: %v", filePath, sErr)
		c.Write(sockr.Msg{"status": "error", "message": sErr.Error()})
		return
	}
	filePath = safePath

	task, err := automotion.Instance.AddTask(filePath, automotion.HostTarget{
		Host:         hostName,
		AccountTitle: accountTitle,
		FolderID:     folderID,
	})
	if err != nil {
		logger.Errorf("[AutoMotion] handleAutoMotionAddTask: automotion.Instance.AddTask failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status":  "ok",
		"message": "Task added and queued",
		"task":    task,
		"tasks":   automotion.Instance.GetTasks(),
	})
}

func handleAutoMotionPauseTask(c *sockr.Ctx) {
	id := sockr.PayloadAs[string](c.Payload, "id")
	if id == "" {
		c.Write(sockr.Msg{"status": "error", "message": "task id is required"})
		return
	}
	task, err := automotion.Instance.PauseTask(id)
	if err != nil {
		logger.Errorf("[AutoMotion] handleAutoMotionPauseTask: automotion.Instance.PauseTask failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status":  "ok",
		"message": "Task paused",
		"task":    task,
		"tasks":   automotion.Instance.GetTasks(),
	})
}
