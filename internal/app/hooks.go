package app

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"uploaderplus/internal/automotion"
	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/engine"
	torrentpkg "uploaderplus/internal/engine/torrent"
	"uploaderplus/internal/events"
	"uploaderplus/internal/notifications"
	"uploaderplus/pkg/logger"
)

// registerDownloadHooks wires download lifecycle notifications and AutoMotion post-download triggers.
func registerDownloadHooks() {
	if engine.Instance != nil {
		bus := engine.Instance.EventBus()

		bus.Subscribe(events.EventTaskCreated, func(evt events.Event) {
			if evt.Task != nil && isValidTaskName(evt.Task.Name) {
				notifications.PublishAndLog(notifications.Notification{
					Type:        notifications.EventDownloadStarted,
					Category:    notifications.CategoryDownload,
					Severity:    notifications.SeverityInfo,
					Title:       evt.Task.Name,
					Message:     fmt.Sprintf("Started downloading %s.", evt.Task.Name),
					TaskID:      evt.Task.ID,
					Host:        taskNotificationHost(evt.Task),
					FileName:    evt.Task.Name,
					FileSize:    evt.Task.Size,
					ActionLabel: "Download Manager",
					ActionHref:  "/download",
				})
			}
		})

		bus.Subscribe(events.EventTaskPaused, func(evt events.Event) {
			if evt.Task != nil && evt.Task.Name != "" {
				notifications.PublishAndLog(notifications.Notification{
					Type:        notifications.EventDownloadPaused,
					Category:    notifications.CategoryDownload,
					Severity:    notifications.SeverityWarning,
					Title:       evt.Task.Name,
					Message:     fmt.Sprintf("Download paused for %s.", evt.Task.Name),
					TaskID:      evt.Task.ID,
					Host:        taskNotificationHost(evt.Task),
					FileName:    evt.Task.Name,
					FileSize:    evt.Task.Size,
					ActionLabel: "Download Manager",
					ActionHref:  "/download",
				})
			}
		})

		bus.Subscribe(events.EventTaskResumed, func(evt events.Event) {
			if evt.Task != nil && evt.Task.Name != "" {
				notifications.PublishAndLog(notifications.Notification{
					Type:        notifications.EventDownloadResumed,
					Category:    notifications.CategoryDownload,
					Severity:    notifications.SeverityInfo,
					Title:       evt.Task.Name,
					Message:     fmt.Sprintf("Resumed downloading %s.", evt.Task.Name),
					TaskID:      evt.Task.ID,
					Host:        taskNotificationHost(evt.Task),
					FileName:    evt.Task.Name,
					FileSize:    evt.Task.Size,
					ActionLabel: "Download Manager",
					ActionHref:  "/download",
				})
			}
		})

		bus.Subscribe(events.EventTaskFailed, func(evt events.Event) {
			if evt.Task != nil && evt.Task.Name != "" {
				errMsg := evt.Error
				if errMsg == "" && evt.Task.Error != "" {
					errMsg = evt.Task.Error
				}
				notifications.PublishAndLog(notifications.Notification{
					Type:        notifications.EventDownloadFailed,
					Category:    notifications.CategoryDownload,
					Severity:    notifications.SeverityError,
					Title:       evt.Task.Name,
					Message:     errMsg,
					TaskID:      evt.Task.ID,
					Host:        taskNotificationHost(evt.Task),
					FileName:    evt.Task.Name,
					FileSize:    evt.Task.Size,
					ActionLabel: "Download Manager",
					ActionHref:  "/download",
				})
			}
		})

		bus.Subscribe(events.EventTaskCompleted, func(evt events.Event) {
			if evt.Task == nil {
				return
			}
			target := resolveCompletedTargetPath(evt.Task)
			if isValidTaskName(evt.Task.Name) {
				notifications.PublishAndLog(notifications.Notification{
					Type:        notifications.EventDownloadCompleted,
					Category:    notifications.CategoryDownload,
					Severity:    notifications.SeveritySuccess,
					Title:       evt.Task.Name,
					Message:     fmt.Sprintf("Finished downloading %s. Saved to %s.", evt.Task.Name, filepath.Dir(target)),
					TaskID:      evt.Task.ID,
					Host:        taskNotificationHost(evt.Task),
					FileName:    evt.Task.Name,
					FileSize:    evt.Task.Size,
					SavedPath:   target,
					ActionLabel: "View in Files",
					ActionHref:  "/files",
				})
			}
			if shouldTriggerAutoMotion(evt.Task) {
				triggerAutoMotionAsync(target, "")
			} else {
				logger.Infof("[AutoMotion] Skipping auto-upload for host-to-local download %s (%s)", evt.Task.ID, evt.Task.Name)
			}
		})

		bus.Subscribe(events.EventFileCompleted, func(evt events.Event) {
			if isValidTaskName(evt.FilePath) {
				logger.Debugf("[AutoMotion] Triggering instant upload for completed single torrent file: %s", evt.FilePath)
				triggerAutoMotionAsync(evt.FilePath, "single file")
			}
		})
	}

	torrentpkg.SetOnTorrentComplete(func(targetPath string) {
		triggerAutoMotionAsync(targetPath, "")
	})

	torrentpkg.SetOnTorrentFileComplete(func(filePath string) {
		if isValidTaskName(filePath) {
			logger.Infof("[AutoMotion] Triggering instant upload for completed single torrent file (TorrentManager): %s", filePath)
			triggerAutoMotionAsync(filePath, "single file")
		}
	})
}

func taskNotificationHost(task *events.Task) string {
	if task != nil {
		if cloudHost := strings.TrimSpace(task.Headers["X-Cloud-Host"]); cloudHost != "" {
			return cloudHost
		}
	}
	return "Download Manager"
}

func isValidTaskName(s string) bool {
	return s != "" && !strings.Contains(s, metadataSentinel)
}

// resolveCompletedTargetPath resolves the final on-disk path for a completed download task.
func resolveCompletedTargetPath(task *events.Task) string {
	target := task.Destination
	dlDir := config.GetDownloadDir()

	if !isValidTaskName(target) && isValidTaskName(task.Name) {
		target = filepath.Join(dlDir, task.Name)
	}

	if _, err := os.Stat(target); err != nil && isValidTaskName(task.Name) {
		alt := filepath.Join(dlDir, task.Name)
		if _, err2 := os.Stat(alt); err2 == nil {
			target = alt
		} else {
			legacyAlt := filepath.Join("./downloads", task.Name)
			if _, err3 := os.Stat(legacyAlt); err3 == nil {
				target = legacyAlt
			}
		}
	}

	return target
}

func shouldTriggerAutoMotion(task *events.Task) bool {
	return task != nil && !task.SkipAutoUpload
}

func triggerAutoMotionAsync(targetPath, label string) {
	if !isValidTaskName(targetPath) {
		return
	}
	go func(p string) {
		defer crashguard.Recover("automotion-hook")
		if _, err := automotion.Instance.OnDownloadComplete(p); err != nil {
			if label != "" {
				logger.Errorf("[AutoMotion] Failed post-download processing for %s %s: %v", label, p, err)
			} else {
				logger.Errorf("[AutoMotion] Failed post-download processing for %s: %v", p, err)
			}
		}
	}(targetPath)
}

