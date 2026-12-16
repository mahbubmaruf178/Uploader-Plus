package api

import (
	"context"
	"encoding/base64"
	"fmt"
	"net/http"
	"sync"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/engine"
	torrentpkg "uploaderplus/internal/engine/torrent"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

const maxTorrentPayloadBytes = 10 * 1024 * 1024 // 10 MiB max .torrent payload size

var (
	torrentStreamMu      sync.Mutex
	torrentStreamCancel  context.CancelFunc
	torrentStreamRunning bool

	apiLifecycleCtxMu sync.RWMutex
	apiLifecycleCtx   = context.Background()
)

func setAPILifecycleContext(ctx context.Context) {
	if ctx == nil {
		return
	}
	apiLifecycleCtxMu.Lock()
	apiLifecycleCtx = ctx
	apiLifecycleCtxMu.Unlock()
}

func getAPILifecycleContext() context.Context {
	apiLifecycleCtxMu.RLock()
	ctx := apiLifecycleCtx
	apiLifecycleCtxMu.RUnlock()
	if ctx == nil {
		return context.Background()
	}
	return ctx
}

// decodeTorrentBase64 enforces the 10 MiB .torrent payload limit BEFORE decoding base64.
func decodeTorrentBase64(b64 string) ([]byte, error) {
	if base64.StdEncoding.DecodedLen(len(b64)) > maxTorrentPayloadBytes {
		return nil, fmt.Errorf("torrent file exceeds maximum allowed size of %d MiB", maxTorrentPayloadBytes/(1024*1024))
	}
	data, err := base64.StdEncoding.DecodeString(b64)
	if err != nil {
		return nil, err
	}
	if len(data) > maxTorrentPayloadBytes {
		return nil, fmt.Errorf("torrent file exceeds maximum allowed size of %d MiB", maxTorrentPayloadBytes/(1024*1024))
	}
	return data, nil
}

// InitTorrentRoutes registers torrent management WebSocket routes.
func InitTorrentRoutes(router *sockr.Router) {
	router.On("torrent/add", handleAdd)
	router.On("torrent/pause", handlePause)
	router.On("torrent/resume", handleResume)
	router.On("torrent/delete", handleDelete)
	router.On("torrent/details", handleDetails)
	router.On("torrent/stats", handleStats)
	router.On("torrent/trackers", handleTrackers)
	router.On("torrent/refresh_trackers", handleRefreshTrackers)
	router.On("torrent/start_stream", handleStartStream)
	router.On("torrent/stop_stream", handleStopStream)
}

func buildTorrentStreamPayload() map[string]any {
	if torrentpkg.Manager == nil {
		return nil
	}
	return map[string]any{
		"status":   "ok",
		"torrents": torrentpkg.Manager.GetTorrentStats(),
		"global":   torrentpkg.Manager.GetGlobalStats(),
	}
}

func startSharedTorrentStreamBroadcaster(hub *sockr.Hub) {
	if hub == nil {
		return
	}
	torrentStreamMu.Lock()
	if torrentStreamRunning {
		torrentStreamMu.Unlock()
		return
	}
	ctx, cancel := context.WithCancel(getAPILifecycleContext())
	torrentStreamCancel = cancel
	torrentStreamRunning = true
	torrentStreamMu.Unlock()

	go func() {
		defer crashguard.Recover("torrent-stream-broadcaster")
		defer func() {
			cancel()
			torrentStreamMu.Lock()
			if torrentStreamRunning {
				torrentStreamRunning = false
				torrentStreamCancel = nil
			}
			torrentStreamMu.Unlock()
		}()

		ticker := time.NewTicker(2 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if hub.TopicClientCount("torrents") == 0 {
					continue
				}
				if payload := buildTorrentStreamPayload(); payload != nil {
					hub.BroadcastTopic("torrents", "torrent/stats", payload)
				}
			}
		}
	}()
}

func stopSharedTorrentStreamBroadcaster() {
	torrentStreamMu.Lock()
	cancel := torrentStreamCancel
	torrentStreamCancel = nil
	torrentStreamRunning = false
	torrentStreamMu.Unlock()
	if cancel != nil {
		cancel()
	}
}

func broadcastStreamUpdate() {
	if automotionHub == nil || automotionHub.TopicClientCount("torrents") == 0 {
		return
	}
	if payload := buildTorrentStreamPayload(); payload != nil {
		automotionHub.BroadcastTopic("torrents", "torrent/stats", payload)
	}
}

func ensureTorrentManager(c *sockr.Ctx) bool {
	if !config.IsBitTorrentEnabled() || (engine.Instance != nil && !engine.Instance.IsBitTorrentEnabled()) {
		c.JSON(http.StatusServiceUnavailable, map[string]any{
			"status":  "error",
			"error":   "BitTorrent engine is disabled. Enable it in Settings -> BitTorrent Engine and restart the app.",
			"message": "BitTorrent engine is disabled. Enable it in Settings -> BitTorrent Engine and restart the app.",
		})
		return false
	}
	if torrentpkg.Manager == nil {
		if err := torrentpkg.InitManager(); err != nil {
			logger.Errorf("[Torrent] Lazy InitManager failed: %v", err)
		} else if torrentpkg.Manager != nil && engine.Instance != nil {
			torrentpkg.Manager.SetDB(engine.Instance.Repo().DB())
		}
	}
	if torrentpkg.Manager == nil {
		c.JSON(http.StatusServiceUnavailable, map[string]any{
			"status":  "error",
			"error":   "Torrent manager is not initialized or failed to start",
			"message": "Torrent manager is not initialized or failed to start",
		})
		return false
	}
	return true
}

func handleAdd(c *sockr.Ctx) {
	if !ensureTorrentManager(c) {
		return
	}
	magnet := sockr.PayloadAs[string](c.Payload, "magnet")
	filename := sockr.PayloadAs[string](c.Payload, "filename")
	fileDataB64 := sockr.PayloadAs[string](c.Payload, "fileData")

	if magnet != "" {
		lines := splitNonEmptyLines(magnet)
		added := 0
		var lastErr error
		for _, m := range lines {
			if err := torrentpkg.Manager.AddMagnet(m); err != nil {
				logger.Errorf("[Torrent] handleAdd: torrentpkg.Manager.AddMagnet failed: %v", err)
				lastErr = err
			} else {
				added++
			}
		}
		if added == 0 && lastErr != nil {
			logger.Errorf("[Torrent] handleAdd error: %v", lastErr)
			c.JSON(http.StatusInternalServerError, map[string]any{"error": fmt.Sprintf("failed to add magnet: %v", lastErr)})
			return
		}
		c.JSON(http.StatusOK, map[string]any{"status": "ok", "count": added, "message": fmt.Sprintf("Added %d magnet link(s) successfully", added)})
		broadcastStreamUpdate()
		return
	}

	if rawFiles := sockr.PayloadAs[[]any](c.Payload, "files"); len(rawFiles) > 0 {
		added := 0
		var lastErr error
		for _, item := range rawFiles {
			if fm, ok := item.(map[string]any); ok {
				fName, _ := fm["name"].(string)
				fData, _ := fm["fileData"].(string)
				if fName != "" && fData != "" {
					data, err := decodeTorrentBase64(fData)
					if err != nil {
						logger.Errorf("[Torrent] handleAdd: decodeTorrentBase64 failed: %v", err)
						lastErr = err
						continue
					}
					if err := torrentpkg.Manager.AddTorrentFile(data, fName); err != nil {
						logger.Errorf("[Torrent] handleAdd: torrentpkg.Manager.AddTorrentFile failed: %v", err)
						lastErr = err
						continue
					}
					added++
				}
			}
		}
		if added == 0 && lastErr != nil {
			logger.Errorf("[Torrent] handleAdd error: %v", lastErr)
			c.JSON(http.StatusInternalServerError, map[string]any{"error": fmt.Sprintf("failed to add torrent files: %v", lastErr)})
			return
		}
		c.JSON(http.StatusOK, map[string]any{"status": "ok", "count": added, "message": fmt.Sprintf("Added %d torrent file(s) successfully", added)})
		broadcastStreamUpdate()
		return
	}

	if fileDataB64 != "" && filename != "" {
		data, err := decodeTorrentBase64(fileDataB64)
		if err != nil {
			logger.Errorf("[Torrent] handleAdd: decodeTorrentBase64 failed: %v", err)
			c.JSON(http.StatusBadRequest, map[string]any{"error": fmt.Sprintf("invalid torrent payload: %v", err)})
			return
		}

		if err := torrentpkg.Manager.AddTorrentFile(data, filename); err != nil {
			logger.Errorf("[Torrent] handleAdd: torrentpkg.Manager.AddTorrentFile failed: %v", err)
			c.JSON(http.StatusInternalServerError, map[string]any{"error": fmt.Sprintf("failed to add torrent file: %v", err)})
			return
		}
		c.JSON(http.StatusOK, map[string]any{"status": "ok", "message": "Torrent file added successfully"})
		broadcastStreamUpdate()
		return
	}

	c.JSON(http.StatusBadRequest, map[string]any{"error": "either magnet link or file payload must be provided"})
}

func handlePause(c *sockr.Ctx) {
	if !ensureTorrentManager(c) {
		return
	}
	hash := sockr.PayloadAs[string](c.Payload, "hash")
	if hash == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"error": "missing hash parameter"})
		return
	}

	if err := torrentpkg.Manager.PauseTorrent(hash); err != nil {
		logger.Errorf("[Torrent] handlePause: torrentpkg.Manager.PauseTorrent failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, map[string]any{"status": "ok", "hash": hash, "message": "Torrent paused"})
	broadcastStreamUpdate()
}

func handleResume(c *sockr.Ctx) {
	if !ensureTorrentManager(c) {
		return
	}
	hash := sockr.PayloadAs[string](c.Payload, "hash")
	if hash == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"error": "missing hash parameter"})
		return
	}

	if err := torrentpkg.Manager.ResumeTorrent(hash); err != nil {
		logger.Errorf("[Torrent] handleResume: torrentpkg.Manager.ResumeTorrent failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, map[string]any{"status": "ok", "hash": hash, "message": "Torrent resumed"})
	broadcastStreamUpdate()
}

func handleDelete(c *sockr.Ctx) {
	if !ensureTorrentManager(c) {
		return
	}
	hash := sockr.PayloadAs[string](c.Payload, "hash")
	deleteData := sockr.PayloadAs[bool](c.Payload, "deleteData")

	if hash == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"error": "missing hash parameter"})
		return
	}

	if err := torrentpkg.Manager.DeleteTorrent(hash, deleteData); err != nil {
		logger.Errorf("[Torrent] handleDelete: torrentpkg.Manager.DeleteTorrent failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, map[string]any{"status": "ok", "hash": hash, "message": "Torrent deleted"})
	broadcastStreamUpdate()
}

func handleDetails(c *sockr.Ctx) {
	if !ensureTorrentManager(c) {
		return
	}
	hash := sockr.PayloadAs[string](c.Payload, "hash")
	if hash == "" {
		c.JSON(http.StatusBadRequest, map[string]any{"error": "missing hash parameter"})
		return
	}

	files, err := torrentpkg.Manager.GetTorrentFiles(hash)
	if err != nil {
		logger.Errorf("[Torrent] handleDetails: torrentpkg.Manager.GetTorrentFiles failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}

	peers, err := torrentpkg.Manager.GetTorrentPeers(hash)
	if err != nil {
		logger.Errorf("[Torrent] handleDetails: torrentpkg.Manager.GetTorrentPeers failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, map[string]any{
		"status": "ok",
		"hash":   hash,
		"files":  files,
		"peers":  peers,
	})
}

func handleStats(c *sockr.Ctx) {
	if torrentpkg.Manager == nil {
		c.JSON(http.StatusOK, map[string]any{
			"status":   "ok",
			"torrents": []any{},
			"global":   map[string]any{"downloadSpeed": 0, "uploadSpeed": 0, "diskFree": 0},
		})
		return
	}
	stats := torrentpkg.Manager.GetTorrentStats()
	global := torrentpkg.Manager.GetGlobalStats()

	c.JSON(http.StatusOK, map[string]any{
		"status":   "ok",
		"torrents": stats,
		"global":   global,
	})
}

func handleStartStream(c *sockr.Ctx) {
	if hub := c.Hub(); hub != nil {
		hub.Subscribe(c, "torrents")
		startSharedTorrentStreamBroadcaster(hub)
	}

	if payload := buildTorrentStreamPayload(); payload != nil {
		c.WriteEvent("torrent/stats", payload)
	}

	c.JSON(http.StatusOK, map[string]any{"status": "ok", "message": "Live stats streaming started"})
}

func handleStopStream(c *sockr.Ctx) {
	if hub := c.Hub(); hub != nil {
		hub.Unsubscribe(c, "torrents")
	}

	c.JSON(http.StatusOK, map[string]any{"status": "ok", "message": "Live stats streaming stopped"})
}

func handleTrackers(c *sockr.Ctx) {
	if rawList := sockr.PayloadAs[[]any](c.Payload, "add"); len(rawList) > 0 {
		var custom []string
		for _, item := range rawList {
			if s, ok := item.(string); ok && s != "" {
				custom = append(custom, s)
			}
		}
		torrentpkg.AddCustomTrackers(custom)
	}
	trackers := torrentpkg.FlatTrackers()
	c.JSON(http.StatusOK, map[string]any{
		"status":   "ok",
		"trackers": trackers,
		"count":    len(trackers),
	})
}

func handleRefreshTrackers(c *sockr.Ctx) {
	count, err := torrentpkg.RefreshPublicTrackers()
	if err != nil {
		logger.Errorf("[Torrent] handleRefreshTrackers: torrentpkg.RefreshPublicTrackers failed: %v", err)
		c.JSON(http.StatusInternalServerError, map[string]any{
			"error":    err.Error(),
			"trackers": torrentpkg.FlatTrackers(),
			"count":    count,
		})
		return
	}
	c.JSON(http.StatusOK, map[string]any{
		"status":   "ok",
		"trackers": torrentpkg.FlatTrackers(),
		"count":    count,
		"message":  fmt.Sprintf("Synced public BitTorrent trackers (%d total active)", count),
	})
}
