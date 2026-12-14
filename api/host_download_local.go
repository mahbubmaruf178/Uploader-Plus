package api

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"uploaderplus/internal/config"
	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/engine"
	"uploaderplus/internal/events"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/notifications"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

func handleHostDownloadToLocal(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.Write(sockr.Msg{"status": "error", "message": "Download Manager engine is not initialized"})
		return
	}

	req := copy2.CopyFileRequest{
		SrcHostname: strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "hostname")),
		SrcTitle:    strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title")),
		FileID:      strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "file_id")),
		FileName:    strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "file_name")),
		DownloadURL: strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "download_url")),
	}
	if req.SrcHostname == "" || req.FileID == "" {
		c.Write(sockr.Msg{"status": "error", "message": "hostname and file_id are required"})
		return
	}

	forceRedownload := sockr.PayloadAs[bool](c.Payload, "force")
	destDir := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dest_dir"))
	if destDir == "" {
		destDir = config.GetDownloadDir()
	}

	// Telegram (MTProto) and Proton Drive (OpenPGP E2EE) stream directly via their native drivers.
	canonHost := host_regiester.CanonicalHostID(req.SrcHostname)
	if strings.EqualFold(canonHost, "telegram") || strings.EqualFold(canonHost, "protondrive") {
		cfg, err := host_regiester.GetAccountConfig(canonHost, req.SrcTitle)
		if err != nil {
			c.Write(sockr.Msg{"status": "error", "message": err.Error()})
			return
		}
		fileName := strings.TrimSpace(req.FileName)
		if fileName == "" {
			fileName = canonHost + "_" + req.FileID
		}
		fileName = filepath.Base(fileName)
		dstPath := filepath.Join(destDir, fileName)
		if !forceRedownload {
			if _, statErr := os.Stat(dstPath); statErr == nil {
				c.Write(sockr.Msg{
					"status":  "exists",
					"message": fmt.Sprintf("File %q already exists in %s", fileName, destDir),
				})
				return
			}
		}

		label := "Telegram"
		proto := "MTProto"
		if canonHost == "protondrive" {
			label = "Proton Drive"
			proto = "E2EE"
		}

		go func() {
			var dlErr error
			if canonHost == "telegram" {
				dlErr = host_regiester.NewTelegramManager(*cfg).DownloadFileToPath(getAPILifecycleContext(), req.FileID, dstPath, nil)
			} else {
				dlErr = host_regiester.NewProtonDriveManager(cfg).DownloadFileToPath(getAPILifecycleContext(), req.FileID, dstPath, nil)
			}
			if dlErr != nil {
				logger.Errorf("[Host] %s download to local failed (%s): %v", label, fileName, dlErr)
				notifications.PublishAndLog(notifications.Notification{
					Type:     notifications.EventSystemAlert,
					Category: notifications.CategoryDownload,
					Severity: notifications.SeverityError,
					Title:    label + " Download Failed",
					Message:  fmt.Sprintf("Failed to download %q from %s: %v", fileName, label, dlErr),
					Host:     canonHost,
				})
				return
			}
			notifications.PublishAndLog(notifications.Notification{
				Type:        notifications.EventSystemAlert,
				Category:    notifications.CategoryDownload,
				Severity:    notifications.SeveritySuccess,
				Title:       label + " Download Complete",
				Message:     fmt.Sprintf("Saved %q to %s", fileName, destDir),
				Host:        canonHost,
				ActionLabel: "Open Local Files",
				ActionHref:  "/files",
			})
		}()
		c.Write(sockr.Msg{
			"status":  "ok",
			"message": fmt.Sprintf("Downloading %q from %s (%s) to %s", fileName, label, proto, destDir),
		})
		return
	}

	spec, err := copy2.ResolveAuthenticatedDownloadSpec(context.Background(), req)
	if err != nil {
		logger.Errorf("[Host] handleHostDownloadToLocal: resolve failed (%s/%s): %v", req.SrcHostname, req.FileID, err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	connections := 8
	if appCfg, cfgErr := config.GetAppConfig(); cfgErr == nil && appCfg != nil && appCfg.DefaultConnections > 0 {
		connections = appCfg.DefaultConnections
	}

	task, err := engine.Instance.CreateTaskWithOptions(
		context.Background(),
		spec.FileName,
		spec.URL,
		"",
		destDir,
		events.EngineTypeHTTP,
		connections,
		spec.Headers,
		false,
		forceRedownload,
	)
	if err != nil {
		var existsErr *engine.ErrFileAlreadyExists
		if errors.As(err, &existsErr) {
			c.Write(sockr.Msg{
				"status":   "exists",
				"message":  existsErr.Error(),
				"existing": existsErr,
			})
			return
		}
		logger.Errorf("[Host] handleHostDownloadToLocal: CreateTaskWithOptions failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	c.Write(sockr.Msg{
		"status":  "ok",
		"task":    task,
		"message": fmt.Sprintf("Queued %q in Download Manager (%d segments)", task.Name, connections),
	})
}
