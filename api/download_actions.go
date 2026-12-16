package api

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"uploaderplus/internal/config"
	"uploaderplus/internal/engine"
	"uploaderplus/internal/events"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

// handleDLSegments returns live multi-connection HTTP segment progress and work-stealing splits for a task.
func handleDLSegments(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusOK, map[string]any{"status": "ok", "segments": []any{}})
		return
	}

	id := sockr.PayloadAs[string](c.Payload, "id")
	if id == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing task id", "message": "missing task id"})
		return
	}

	segs := engine.Instance.GetTaskSegments(id)
	if segs == nil {
		segs = []events.HTTPSegment{}
	}
	c.JSON(http.StatusOK, map[string]any{
		"status":   "ok",
		"id":       id,
		"segments": segs,
	})
}

func handleDLPause(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}

	id := sockr.PayloadAs[string](c.Payload, "id")
	if id == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing task id", "message": "missing task id"})
		return
	}

	if err := engine.Instance.PauseTask(context.Background(), id); err != nil {
		logger.Errorf("[Download] handleDLPause: engine.Instance.PauseTask failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": err.Error(), "message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, map[string]any{"status": "ok", "id": id, "message": "Download paused"})
	broadcastDLStreamUpdate()
}

func handleDLResume(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}

	id := sockr.PayloadAs[string](c.Payload, "id")
	if id == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing task id", "message": "missing task id"})
		return
	}

	if err := engine.Instance.ResumeTask(context.Background(), id); err != nil {
		logger.Errorf("[Download] handleDLResume: engine.Instance.ResumeTask failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": err.Error(), "message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, map[string]any{"status": "ok", "id": id, "message": "Download resumed"})
	broadcastDLStreamUpdate()
}

func handleDLDelete(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}

	id := sockr.PayloadAs[string](c.Payload, "id")
	deleteFiles := sockr.PayloadAs[bool](c.Payload, "deleteFiles")
	if id == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing task id", "message": "missing task id"})
		return
	}

	if err := engine.Instance.DeleteTask(context.Background(), id, deleteFiles); err != nil {
		logger.Errorf("[Download] handleDLDelete: engine.Instance.DeleteTask failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": err.Error(), "message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, map[string]any{"status": "ok", "id": id, "message": "Download deleted"})
	broadcastDLStreamUpdate()
}

func handleDLPauseAll(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}
	count := engine.Instance.PauseAllTasks(context.Background())
	c.JSON(http.StatusOK, map[string]any{
		"status":  "ok",
		"count":   count,
		"message": fmt.Sprintf("Paused %d active download(s)", count),
	})
	broadcastDLStreamUpdate()
}

func handleDLResumeAll(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}
	count := engine.Instance.ResumeAllTasks(context.Background())
	c.JSON(http.StatusOK, map[string]any{
		"status":  "ok",
		"count":   count,
		"message": fmt.Sprintf("Resumed %d download(s)", count),
	})
	broadcastDLStreamUpdate()
}

func handleDLClearCompleted(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}
	deleteFiles := sockr.PayloadAs[bool](c.Payload, "deleteFiles")
	count := engine.Instance.ClearCompletedTasks(context.Background(), deleteFiles)
	c.JSON(http.StatusOK, map[string]any{
		"status":  "ok",
		"count":   count,
		"message": fmt.Sprintf("Cleared %d completed download(s)", count),
	})
	broadcastDLStreamUpdate()
}

func handleDLUpdateURL(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}
	id := sockr.PayloadAs[string](c.Payload, "id")
	newURL := sockr.PayloadAs[string](c.Payload, "url")
	resume := sockr.PayloadAs[bool](c.Payload, "resume")
	headers := extractHeadersFromPayload(c.Payload)

	if id == "" || newURL == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing id or url parameter", "message": "missing id or url parameter"})
		return
	}

	if err := engine.Instance.UpdateTaskURL(context.Background(), id, newURL, headers); err != nil {
		logger.Errorf("[Download] handleDLUpdateURL: engine.Instance.UpdateTaskURL failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": err.Error(), "message": err.Error()})
		return
	}
	if resume {
		if task, tErr := engine.Instance.GetTask(id); tErr == nil && task != nil &&
			(task.Status == events.StatusPaused || task.Status == events.StatusFailed || task.Status == events.StatusCancelled) {
			if rErr := engine.Instance.ResumeTask(context.Background(), id); rErr != nil {
				logger.Errorf("[Download] handleDLUpdateURL: engine.Instance.ResumeTask failed: %v", rErr)
				msg := fmt.Sprintf("URL updated, but failed to resume: %v", rErr)
				c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": rErr.Error(), "message": msg})
				broadcastDLStreamUpdate()
				return
			}
		}
	}
	c.JSON(http.StatusOK, map[string]any{
		"status":  "ok",
		"id":      id,
		"message": "Download URL updated successfully",
	})
	broadcastDLStreamUpdate()
}

func handleDLTorrentDetails(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}
	id := sockr.PayloadAs[string](c.Payload, "id")
	if id == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing task id", "message": "missing task id"})
		return
	}
	details, err := engine.Instance.GetTorrentDetails(id)
	if err != nil {
		logger.Errorf("[Download] handleDLTorrentDetails: engine.Instance.GetTorrentDetails failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": err.Error(), "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, map[string]any{
		"status":  "ok",
		"id":      id,
		"details": details,
	})
}

func handleDLTorrentFilePriority(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}
	id := sockr.PayloadAs[string](c.Payload, "id")
	fileIndex := int(sockr.PayloadInt64(c.Payload, "fileIndex"))
	priority := sockr.PayloadAs[string](c.Payload, "priority")
	if id == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing task id", "message": "missing task id"})
		return
	}
	if err := engine.Instance.SetTorrentFilePriority(id, fileIndex, priority); err != nil {
		logger.Errorf("[Download] handleDLTorrentFilePriority: engine.Instance.SetTorrentFilePriority failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": err.Error(), "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, map[string]any{
		"status":  "ok",
		"id":      id,
		"message": fmt.Sprintf("File #%d priority set to %s", fileIndex+1, strings.ToUpper(priority)),
	})
}

func handleDLTorrentAction(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}
	id := sockr.PayloadAs[string](c.Payload, "id")
	action := sockr.PayloadAs[string](c.Payload, "action")
	var trackers []string
	if rawList := sockr.PayloadAs[[]any](c.Payload, "trackers"); len(rawList) > 0 {
		for _, item := range rawList {
			if s, ok := item.(string); ok {
				trackers = append(trackers, splitNonEmptyLines(s)...)
			}
		}
	}
	if trStr := sockr.PayloadAs[string](c.Payload, "trackerText"); trStr != "" {
		trackers = append(trackers, splitNonEmptyLines(trStr)...)
	}
	if id == "" || action == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing id or action", "message": "missing id or action"})
		return
	}
	if err := engine.Instance.PerformTorrentAction(id, action, trackers); err != nil {
		logger.Errorf("[Download] handleDLTorrentAction: engine.Instance.PerformTorrentAction failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": err.Error(), "message": err.Error()})
		return
	}
	c.JSON(http.StatusOK, map[string]any{
		"status":  "ok",
		"id":      id,
		"action":  action,
		"message": fmt.Sprintf("Torrent action '%s' applied", action),
	})
	broadcastDLStreamUpdate()
}

func handleDLList(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusOK, map[string]any{
			"status":          "ok",
			"tasks":           []any{},
			"total_count":     0,
			"status_counts":   map[string]int{"ALL": 0, "DOWNLOADING": 0, "QUEUED": 0, "PAUSED": 0, "COMPLETED": 0, "FAILED": 0},
			"category_counts": map[string]int{"ALL": 0, "Video": 0, "Compressed": 0, "Music": 0, "Programs": 0, "Documents": 0, "General": 0},
			"global":          map[string]any{},
		})
		return
	}

	allTasks, err := engine.Instance.GetAllTasks()
	if err != nil {
		logger.Errorf("[Download] handleDLList: engine.Instance.GetAllTasks failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": err.Error(), "message": err.Error()})
		return
	}
	if allTasks == nil {
		allTasks = []*events.Task{}
	}

	statusCounts := map[string]int{
		"ALL":         len(allTasks),
		"DOWNLOADING": 0,
		"QUEUED":      0,
		"PAUSED":      0,
		"COMPLETED":   0,
		"FAILED":      0,
	}

	catCounts := map[string]int{
		"ALL":        len(allTasks),
		"Video":      0,
		"Compressed": 0,
		"Music":      0,
		"Programs":   0,
		"Documents":  0,
		"General":    0,
	}

	for _, t := range allTasks {
		cat := classifyTaskCategory(t)
		catCounts[cat]++

		switch t.Status {
		case events.StatusDownloading, events.StatusStarting, events.StatusResuming:
			statusCounts["DOWNLOADING"]++
		case events.StatusQueued:
			statusCounts["QUEUED"]++
		case events.StatusPaused, events.StatusPausing, events.StatusCancelled:
			statusCounts["PAUSED"]++
		case events.StatusCompleted:
			statusCounts["COMPLETED"]++
		case events.StatusFailed:
			statusCounts["FAILED"]++
		}
	}

	statusFilter := strings.ToUpper(strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "status")))
	if statusFilter == "" {
		statusFilter = "DOWNLOADING"
	}

	var filteredTasks []*events.Task
	if statusFilter == "ALL" {
		filteredTasks = allTasks
	} else {
		for _, t := range allTasks {
			switch statusFilter {
			case "DOWNLOADING":
				if t.Status == events.StatusDownloading || t.Status == events.StatusStarting ||
					t.Status == events.StatusResuming {
					filteredTasks = append(filteredTasks, t)
				}
			case "QUEUED":
				if t.Status == events.StatusQueued {
					filteredTasks = append(filteredTasks, t)
				}
			case "PAUSED":
				if t.Status == events.StatusPaused || t.Status == events.StatusPausing || t.Status == events.StatusCancelled {
					filteredTasks = append(filteredTasks, t)
				}
			case "COMPLETED":
				if t.Status == events.StatusCompleted {
					filteredTasks = append(filteredTasks, t)
				}
			case "FAILED":
				if t.Status == events.StatusFailed {
					filteredTasks = append(filteredTasks, t)
				}
			}
		}
	}
	if filteredTasks == nil {
		filteredTasks = []*events.Task{}
	}

	totalFiltered := len(filteredTasks)
	limit := int(sockr.PayloadInt64(c.Payload, "limit"))
	offset := int(sockr.PayloadInt64(c.Payload, "offset"))
	if limit > 0 {
		if offset < 0 {
			offset = 0
		}
		if offset >= len(filteredTasks) {
			filteredTasks = []*events.Task{}
		} else {
			end := offset + limit
			if end > len(filteredTasks) {
				end = len(filteredTasks)
			}
			filteredTasks = filteredTasks[offset:end]
		}
	}

	global := engine.Instance.GetGlobalStats()
	c.JSON(http.StatusOK, map[string]any{
		"status":          "ok",
		"tasks":           filteredTasks,
		"total_count":     totalFiltered,
		"status_counts":   statusCounts,
		"category_counts": catCounts,
		"global":          global,
	})
}

func handleDLSetLimits(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}

	dlLimit := sockr.PayloadInt64(c.Payload, "downloadLimit")
	ulLimit := sockr.PayloadInt64(c.Payload, "uploadLimit")

	engine.Instance.SetGlobalLimits(dlLimit, ulLimit)
	if ulLimit >= 0 {
		progress.SetGlobalUploadLimit(ulLimit)
	}

	if appCfg, err := config.GetAppConfig(); err == nil && appCfg != nil {
		if dlLimit >= 0 {
			appCfg.GlobalDownloadLimit = dlLimit
		}
		if ulLimit >= 0 {
			appCfg.GlobalUploadLimit = ulLimit
		}
		if maxActiveDL := int(sockr.PayloadInt64(c.Payload, "maxActiveDownloads")); maxActiveDL > 0 {
			if maxActiveDL > 50 {
				maxActiveDL = 50
			}
			engine.Instance.SetMaxActiveDownloads(maxActiveDL)
			appCfg.MaxActiveDownloads = maxActiveDL
		}
		_ = config.SaveAppConfig(appCfg)
	} else if maxActiveDL := int(sockr.PayloadInt64(c.Payload, "maxActiveDownloads")); maxActiveDL > 0 {
		if maxActiveDL > 50 {
			maxActiveDL = 50
		}
		engine.Instance.SetMaxActiveDownloads(maxActiveDL)
	}

	c.JSON(http.StatusOK, map[string]any{"status": "ok", "message": "Global bandwidth limits updated"})
}
