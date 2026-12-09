package api

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"uploaderplus/internal/config"
	copy2 "uploaderplus/internal/copy"
	"uploaderplus/internal/engine"
	"uploaderplus/internal/events"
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
