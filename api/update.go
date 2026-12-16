package api

import (
	"context"
	"fmt"
	"os"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/updater"
	"uploaderplus/internal/version"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

var (
	updateCacheMu       sync.RWMutex
	cachedUpdateInfo    *updater.ReleaseInfo
	cachedUpdateAt      time.Time
	updateBuildHeadless bool

	updateRestartMu   sync.RWMutex
	updateRestartHook func()
)

const updateCheckCacheTTL = 10 * time.Minute

// SetUpdateBuildHeadless tells the update API whether to prefer headless assets when checking GitHub Releases.
func SetUpdateBuildHeadless(headless bool) {
	updateCacheMu.Lock()
	updateBuildHeadless = headless
	updateCacheMu.Unlock()
}

// SetUpdateRestartHook registers the shutdown callback invoked after an update installs and spawns the new binary.
func SetUpdateRestartHook(fn func()) {
	updateRestartMu.Lock()
	updateRestartHook = fn
	updateRestartMu.Unlock()
}

// InitUpdateRoutes registers SockR WebSocket RPC endpoints for checking, applying updates, and restarting the app.
func InitUpdateRoutes(r *sockr.Router) {
	r.On("system/update-check", handleUpdateCheck)
	r.On("system/update-apply", handleUpdateApply)
	r.On("system/restart", handleSystemRestart)
}

func triggerAppRestart() error {
	if crashguard.IsSupervised() {
		crashguard.SetPlannedExitCode(crashguard.ExitCodeRestart)
		updateRestartMu.RLock()
		hook := updateRestartHook
		updateRestartMu.RUnlock()
		if hook != nil {
			hook()
			return nil
		}
		logger.Shutdown()
		os.Exit(crashguard.ExitCodeRestart)
		return nil
	}

	if err := updater.RestartSelf(os.Args[1:]); err != nil {
		return err
	}
	updateRestartMu.RLock()
	hook := updateRestartHook
	updateRestartMu.RUnlock()
	if hook != nil {
		hook()
		return nil
	}
	logger.Shutdown()
	os.Exit(0)
	return nil
}

func handleSystemRestart(c *sockr.Ctx) {
	reason := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "reason"))
	if reason == "" {
		reason = "User requested application restart from UI"
	}

	logger.Infof("[System] Application restart requested (%s)", reason)
	notifications.PublishAndLog(notifications.Notification{
		Type:     notifications.EventSystemAlert,
		Category: notifications.CategorySystem,
		Severity: notifications.SeverityInfo,
		Title:    "Restarting Uploader Plus",
		Message:  reason,
		Host:     "System",
	})

	pid := os.Getpid()
	c.Write(sockr.Msg{
		"status":     "ok",
		"restarting": true,
		"pid":        pid,
		"message":    "Restarting Uploader Plus...",
	})

	payload := map[string]any{
		"restarting": true,
		"pid":        pid,
		"reason":     reason,
	}
	if automotionHub != nil {
		automotionHub.BroadcastEvent("system/restarting", payload)
	}
	settingsHubMu.RLock()
	sh := settingsHub
	settingsHubMu.RUnlock()
	if sh != nil && sh != automotionHub {
		sh.BroadcastEvent("system/restarting", payload)
	}

	crashguard.Go("system-restart", func() {
		time.Sleep(450 * time.Millisecond)
		if err := triggerAppRestart(); err != nil {
			logger.Errorf("[System] triggerAppRestart failed: %v", err)
		}
	})
}

func handleUpdateCheck(c *sockr.Ctx) {
	force := sockr.PayloadAs[bool](c.Payload, "force")
	repo := sockr.PayloadAs[string](c.Payload, "repo")

	updateCacheMu.RLock()
	headless := updateBuildHeadless
	if !force && repo == "" && cachedUpdateInfo != nil && time.Since(cachedUpdateAt) < updateCheckCacheTTL {
		info := *cachedUpdateInfo
		updateCacheMu.RUnlock()
		c.Write(sockr.Msg{
			"status":           "ok",
			"current_version":  info.CurrentVersion,
			"latest_version":   info.LatestVersion,
			"update_available": info.UpdateAvailable,
			"release_url":      info.ReleaseURL,
			"release_notes":    info.ReleaseNotes,
			"published_at":     info.PublishedAt,
			"asset_name":       info.AssetName,
			"asset_size":       info.AssetSize,
			"can_auto_update":  info.AssetURL != "",
			"repo":             info.Repo,
		})
		return
	}
	updateCacheMu.RUnlock()

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	info, err := updater.Check(ctx, repo, headless)
	if err != nil {
		logger.Warnf("[Updater] Check failed: %v", err)
		c.Write(sockr.Msg{
			"status":          "error",
			"current_version": version.Current,
			"message":         err.Error(),
		})
		return
	}

	if repo == "" {
		updateCacheMu.Lock()
		copied := *info
		cachedUpdateInfo = &copied
		cachedUpdateAt = time.Now()
		updateCacheMu.Unlock()
	}

	c.Write(sockr.Msg{
		"status":           "ok",
		"current_version":  info.CurrentVersion,
		"latest_version":   info.LatestVersion,
		"update_available": info.UpdateAvailable,
		"release_url":      info.ReleaseURL,
		"release_notes":    info.ReleaseNotes,
		"published_at":     info.PublishedAt,
		"asset_name":       info.AssetName,
		"asset_size":       info.AssetSize,
		"can_auto_update":  info.AssetURL != "",
		"repo":             info.Repo,
	})
}

func handleUpdateApply(c *sockr.Ctx) {
	restart := true
	if raw, ok := c.Payload.Data["restart"].(bool); ok {
		restart = raw
	}
	repo := sockr.PayloadAs[string](c.Payload, "repo")

	updateCacheMu.RLock()
	headless := updateBuildHeadless
	updateCacheMu.RUnlock()

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	info, err := updater.Check(ctx, repo, headless)
	cancel()
	if err != nil {
		c.Write(sockr.Msg{"status": "error", "message": fmt.Sprintf("Update check failed: %v", err)})
		return
	}
	if !info.UpdateAvailable {
		c.Write(sockr.Msg{"status": "ok", "message": fmt.Sprintf("Already up to date (v%s)", info.CurrentVersion), "updated": false})
		return
	}
	if info.AssetURL == "" {
		c.Write(sockr.Msg{
			"status":      "error",
			"message":     fmt.Sprintf("Release v%s does not include a matching binary for this platform; download manually from GitHub.", info.LatestVersion),
			"release_url": info.ReleaseURL,
		})
		return
	}

	c.Write(sockr.Msg{
		"status":         "ok",
		"message":        fmt.Sprintf("Downloading Uploader Plus v%s...", info.LatestVersion),
		"latest_version": info.LatestVersion,
		"asset_name":     info.AssetName,
	})

	go func() {
		defer crashguard.Recover("updater-apply")

		broadcast := func(stage string, pct float64, downloaded, total int64, msg string) {
			if automotionHub != nil {
				automotionHub.BroadcastEvent("system/update-progress", map[string]any{
					"stage":          stage,
					"percent":        pct,
					"downloaded":     downloaded,
					"total":          total,
					"latest_version": info.LatestVersion,
					"message":        msg,
				})
			}
		}

		broadcast("downloading", 0, 0, info.AssetSize, fmt.Sprintf("Downloading v%s...", info.LatestVersion))
		dlCtx, dlCancel := context.WithTimeout(context.Background(), 15*time.Minute)
		defer dlCancel()

		_, applyErr := updater.Apply(dlCtx, info, func(downloaded, total int64, pct float64) {
			broadcast("downloading", pct, downloaded, total, fmt.Sprintf("Downloading v%s (%.1f%%)", info.LatestVersion, pct))
		})
		if applyErr != nil {
			logger.Errorf("[Updater] Apply failed: %v", applyErr)
			broadcast("error", 0, 0, 0, applyErr.Error())
			notifications.PublishAndLog(notifications.Notification{
				Type:     notifications.EventSystemAlert,
				Category: notifications.CategoryError,
				Severity: notifications.SeverityError,
				Title:    "Update Failed",
				Message:  applyErr.Error(),
				Host:     "Updater",
			})
			return
		}

		notifications.PublishAndLog(notifications.Notification{
			Type:     notifications.EventSystemAlert,
			Category: notifications.CategorySystem,
			Severity: notifications.SeveritySuccess,
			Title:    fmt.Sprintf("Updated to v%s", info.LatestVersion),
			Message:  fmt.Sprintf("Uploader Plus v%s installed successfully.", info.LatestVersion),
			Host:     "Updater",
		})

		if !restart {
			broadcast("completed", 100, info.AssetSize, info.AssetSize, fmt.Sprintf("Installed v%s. Restart Uploader Plus to apply.", info.LatestVersion))
			return
		}

		broadcast("restarting", 100, info.AssetSize, info.AssetSize, fmt.Sprintf("Installed v%s — restarting...", info.LatestVersion))
		time.Sleep(600 * time.Millisecond)

		if err := triggerAppRestart(); err != nil {
			logger.Errorf("[Updater] triggerAppRestart failed: %v", err)
			broadcast("completed", 100, info.AssetSize, info.AssetSize, fmt.Sprintf("Installed v%s. Please restart manually (%v).", info.LatestVersion, err))
			return
		}
	}()
}
