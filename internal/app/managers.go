package app

import (
	"fmt"

	"uploaderplus/api"
	"uploaderplus/internal/automotion"
	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/engine"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/progress"
	"uploaderplus/internal/uploadqueue"
	"uploaderplus/pkg/logger"
)

// initManagers initializes the download manager, SQLite persistence, cache, automotion repo, and torrent manager.
func initManagers() {
	downloadDir := config.GetDownloadDir()
	logger.Infof("Using download directory: %s", downloadDir)

	if err := engine.InitGlobalManager(downloadDir, downloadsDBPath); err != nil {
		logger.Errorf("[Startup] Failed to initialize DownloadManager: %v", err)
	} else {
		logger.Info("DownloadManager (SQLite DB) initialized successfully")
		config.RegisterSQLiteStore(persistence.GetHostConfig, persistence.SaveHostConfig)
		if engine.Instance != nil {
			db := engine.Instance.Repo().DB()
			cache.SetDB(db)
			notifications.SetDB(db)
			automotion.Instance.SetRepository(engine.Instance.Repo())
			api.InitAuthStore()
		}
	}

	// Wire explicit logger.LogAndNotify / logger.Notify* calls into the dedicated Notification EventBus.
	// Regular logger.Info/Warn/Error/Debug calls never invoke this hook.
	logger.SetNotifyHandler(func(entry logger.LogEntry) {
		sev := notifications.SeverityInfo
		cat := notifications.CategorySystem
		switch entry.Level {
		case "error", "fatal", "panic":
			sev = notifications.SeverityError
			cat = notifications.CategoryError
		case "warn", "warning":
			sev = notifications.SeverityWarning
		}
		title := entry.Component
		if title == "" {
			title = "System Alert"
		}
		notifications.Publish(notifications.Notification{
			Type:     notifications.EventSystemAlert,
			Category: cat,
			Severity: sev,
			Title:    title,
			Message:  entry.Message,
			TaskID:   entry.TaskID,
			Host:     entry.Component,
		})
	})

	// Notify UI in-app whenever crashguard recovers a background panic without closing the app
	crashguard.SetOnPanicHook(func(component string, recovered any, reportPath string) {
		if component == "supervisor" {
			return
		}
		msg := fmt.Sprintf("Recovered from an unexpected error in %s (%v). The app remains running.", component, recovered)
		if reportPath != "" {
			msg += fmt.Sprintf(" Report: %s", reportPath)
		}
		notifications.Publish(notifications.Notification{
			Type:        notifications.EventSystemAlert,
			Category:    notifications.CategoryError,
			Severity:    notifications.SeverityWarning,
			Title:       fmt.Sprintf("Recovered Error (%s)", component),
			Message:     msg,
			Host:        "CrashGuard",
			ActionLabel: "View Notifications",
			ActionHref:  "/notifications",
		})
	})

	if crashguard.WasRecoveredFromCrash() {
		notifications.PublishAndLog(notifications.Notification{
			Type:        notifications.EventSystemAlert,
			Category:    notifications.CategorySystem,
			Severity:    notifications.SeverityWarning,
			Title:       "App Automatically Recovered",
			Message:     fmt.Sprintf("Uploader Plus automatically recovered from an unexpected crash (recovery #%d). Saved downloads and settings remain intact.", crashguard.CrashRecoveryCount()),
			Host:        "CrashGuard",
			ActionLabel: "Open Diagnostics",
			ActionHref:  "/settings",
		})
	}

	// Legacy standalone torrentpkg.Manager is intentionally lazy-initialized in api/torrent.go
	// only if legacy torrent/* endpoints are invoked, avoiding a duplicate anacrolix/torrent.Client
	// competing with DownloadManager's torrent engine for sockets, DHT/uTP loops, and BoltDB locks.
}

// applyConcurrencyLimits configures active download and upload ceilings from application settings.
func applyConcurrencyLimits() {
	appCfg, err := config.GetAppConfig()
	if err != nil {
		logger.Errorf("[Startup] Failed to load app config for concurrency limits: %v", err)
		return
	}
	if appCfg == nil {
		return
	}

	if engine.Instance != nil {
		if appCfg.MaxActiveDownloads > 0 {
			engine.Instance.SetMaxActiveDownloads(appCfg.MaxActiveDownloads)
		}
		if appCfg.GlobalDownloadLimit > 0 || appCfg.GlobalUploadLimit > 0 {
			engine.Instance.SetGlobalLimits(appCfg.GlobalDownloadLimit, appCfg.GlobalUploadLimit)
		}
	}
	progress.SetGlobalUploadLimit(appCfg.GlobalUploadLimit)
	if appCfg.MaxActiveUploads > 0 {
		automotion.Instance.SetMaxActiveUploads(appCfg.MaxActiveUploads)
		uploadqueue.Global.SetLimit(appCfg.MaxActiveUploads)
	}
	logger.Infof("[Startup] Applied concurrency limits: MaxActiveDownloads=%d, MaxActiveUploads=%d",
		appCfg.MaxActiveDownloads, appCfg.MaxActiveUploads)
}
