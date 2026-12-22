package api

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
	torrentpkg "uploaderplus/internal/disk"
	"uploaderplus/internal/engine"
	torrentengine "uploaderplus/internal/engine/torrent"

	"uploaderplus/internal/automotion"
	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/progress"
	"uploaderplus/internal/uploadqueue"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

var (
	settingsHub   *sockr.Hub
	settingsHubMu sync.RWMutex

	bootSettingsOnce sync.Once
	bootSettingsSnap config.AppSettings
)

func captureBootSettingsSnapshot() {
	bootSettingsOnce.Do(func() {
		if cfg, err := config.GetAppConfig(); err == nil && cfg != nil {
			bootSettingsSnap = *cfg
		} else {
			bootSettingsSnap = config.GetDefaultAppConfig()
		}
	})
}

func isRestartRequired(cfg *config.AppSettings) bool {
	if cfg == nil {
		return false
	}
	captureBootSettingsSnapshot()
	return cfg.EnableBitTorrent != bootSettingsSnap.EnableBitTorrent ||
		cfg.TorrentPort != bootSettingsSnap.TorrentPort ||
		cfg.EnableDHT != bootSettingsSnap.EnableDHT ||
		cfg.EnableUTP != bootSettingsSnap.EnableUTP ||
		cfg.EnablePEX != bootSettingsSnap.EnablePEX ||
		cfg.EnableUPnP != bootSettingsSnap.EnableUPnP ||
		cfg.MaxPeersPerTorrent != bootSettingsSnap.MaxPeersPerTorrent ||
		cfg.AllowSeeding != bootSettingsSnap.AllowSeeding ||
		cfg.CustomTrackers != bootSettingsSnap.CustomTrackers ||
		cfg.ServerHost != bootSettingsSnap.ServerHost ||
		cfg.ServerPort != bootSettingsSnap.ServerPort
}

func buildSettingsRuntimeInfo(cfg *config.AppSettings) map[string]any {
	runtimeBT := config.IsBitTorrentEnabled()
	if engine.Instance != nil {
		runtimeBT = engine.Instance.IsBitTorrentEnabled()
	}
	return map[string]any{
		"bittorrent_enabled":   runtimeBT,
		"restart_required":     isRestartRequired(cfg),
		"crash_guard_active":   crashguard.IsSupervised(),
		"recovered_from_crash": crashguard.WasRecoveredFromCrash(),
		"crash_recovery_count": crashguard.CrashRecoveryCount(),
		"pid":                  os.Getpid(),
	}
}

// SetSettingsHub registers the SockR hub for broadcasting settings changes.
func SetSettingsHub(hub *sockr.Hub) {
	settingsHubMu.Lock()
	settingsHub = hub
	settingsHubMu.Unlock()
}

// InitSettingsRoutes registers WebSocket endpoints for full system and engine configuration.
func InitSettingsRoutes(router *sockr.Router) {
	captureBootSettingsSnapshot()
	router.On("settings/get", handleSettingsGet)
	router.On("settings/save", handleSettingsSave)
	router.On("settings/reset", handleSettingsReset)
	router.On("settings/test", handleSettingsTest)
	router.On("settings/browse-dirs", handleSettingsBrowseDirs)
	router.On("settings/browse-mkdir", handleSettingsBrowseMkdir)
	router.On("settings/browse-complete", handleSettingsBrowseComplete)
}

// sanitizeSettingsForUI strips AuthPassword and resolves the active username before sending settings to the UI.
func sanitizeSettingsForUI(cfg config.AppSettings) config.AppSettings {
	user, _, _ := resolveCredentials()
	cfg.AuthUsername = user
	cfg.AuthPassword = ""
	return cfg
}

func handleSettingsGet(c *sockr.Ctx) {
	appCfg, err := config.GetAppConfig()
	if err != nil {
		logger.Errorf("[Settings] handleSettingsGet: config.GetAppConfig failed: %v", err)
		c.Write(sockr.Msg{
			"status":  "error",
			"message": fmt.Sprintf("failed to load settings: %v", err),
		})
		return
	}

	dlDir := config.GetDownloadDir()
	freeBytes, totalBytes := torrentpkg.GetDiskSpace(dlDir)

	c.Write(sockr.Msg{
		"status":                "ok",
		"settings":              sanitizeSettingsForUI(*appCfg),
		"resolved_download_dir": dlDir,
		"runtime":               buildSettingsRuntimeInfo(appCfg),
		"disk": map[string]any{
			"free_bytes":  freeBytes,
			"total_bytes": totalBytes,
		},
		"system": map[string]any{
			"os":         runtime.GOOS,
			"arch":       runtime.GOARCH,
			"cpus":       runtime.NumCPU(),
			"goroutines": runtime.NumGoroutine(),
		},
	})
}

func broadcastSettingsHubEvent(event string, payload map[string]any) {
	settingsHubMu.RLock()
	h := settingsHub
	settingsHubMu.RUnlock()
	if h != nil {
		h.BroadcastEvent(event, payload)
	}
}

func handleSettingsSave(c *sockr.Ctx) {
	currentCfg, _ := config.GetAppConfig()
	updated := config.GetDefaultAppConfig()
	if currentCfg != nil {
		updated = *currentCfg
	}
	prevCfg := updated

	applyGeneralAndNetworkSettings(c, &updated)
	applyConcurrencyAndHTTPSettings(c, &updated)
	applyBitTorrentSettings(c, &updated)
	config.EnsureAppDefaults(&updated)

	// Save atomically to config.toml
	if err := config.SaveAppConfig(&updated); err != nil {
		logger.Errorf("[Settings] handleSettingsSave: config.SaveAppConfig failed: %v", err)
		c.Write(sockr.Msg{
			"status":  "error",
			"message": fmt.Sprintf("failed to save configuration: %v", err),
		})
		return
	}

	dlDir := config.GetDownloadDir()
	applyLiveEngineSettings(updated, dlDir)
	notifySettingsSaved(updated)

	runtimeInfo := buildSettingsRuntimeInfo(&updated)
	restartNeeded, _ := runtimeInfo["restart_required"].(bool)
	saveMsg := "Configuration saved and applied successfully"
	if hasTorrentSettingsChanged(prevCfg, updated) || restartNeeded {
		saveMsg = "Configuration saved. BitTorrent or server changes take effect after restarting the app."
	}

	safeUpdated := sanitizeSettingsForUI(updated)
	c.Write(sockr.Msg{
		"status":                "ok",
		"message":               saveMsg,
		"restart_required":      restartNeeded,
		"runtime":               runtimeInfo,
		"settings":              safeUpdated,
		"resolved_download_dir": dlDir,
	})

	// Broadcast live configuration update event to all connected UI clients
	broadcastSettingsHubEvent("settings/updated", map[string]any{
		"status":                "ok",
		"settings":              safeUpdated,
		"runtime":               runtimeInfo,
		"resolved_download_dir": dlDir,
	})
}

func applyStorageSettings(c *sockr.Ctx, updated *config.AppSettings) {
	if val := sockr.PayloadAs[string](c.Payload, "DownloadPath"); val != "" {
		updated.DownloadPath = strings.TrimSpace(val)
	}
	if val, ok := c.Payload.Data["AutoCreateFolder"].(bool); ok {
		updated.AutoCreateFolder = val
	}
	if val, ok := c.Payload.Data["DeleteAfterUpload"].(bool); ok {
		updated.DeleteAfterUpload = val
	}
	if val := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "DuplicateUploadAction")); val != "" {
		updated.DuplicateUploadAction = config.NormalizeDuplicateUploadAction(val)
	}
	if persistence.GetSharedDB() != nil {
		updated.AuthUsername = ""
		updated.AuthPassword = ""
	}
}

func applyNetworkSettings(c *sockr.Ctx, updated *config.AppSettings) {
	if sh := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "ServerHost")); sh != "" {
		updated.ServerHost = sh
	}
	if sp := int(sockr.PayloadInt64(c.Payload, "ServerPort")); sp > 0 && sp <= 65535 {
		updated.ServerPort = sp
	}
	if t := int(sockr.PayloadInt64(c.Payload, "Timeout")); t > 0 {
		updated.Timeout = t
	}
	if cs := int(sockr.PayloadInt64(c.Payload, "ChunkSize")); cs > 0 {
		updated.ChunkSize = cs
	}
	if r := int(sockr.PayloadInt64(c.Payload, "Retry")); r > 0 {
		updated.Retry = r
	}
	if idl := int(sockr.PayloadInt64(c.Payload, "IdleConnTimeout")); idl > 0 {
		updated.IdleConnTimeout = idl
	}
	if rht := int(sockr.PayloadInt64(c.Payload, "ResponseHeaderTimeout")); rht > 0 {
		updated.ResponseHeaderTimeout = rht
	}
}

func applyGeneralAndNetworkSettings(c *sockr.Ctx, updated *config.AppSettings) {
	applyStorageSettings(c, updated)
	applyNetworkSettings(c, updated)
}

func applyConcurrencyAndHTTPSettings(c *sockr.Ctx, updated *config.AppSettings) {
	// 3. Concurrency & Bandwidth Limits
	if mad := int(sockr.PayloadInt64(c.Payload, "MaxActiveDownloads")); mad > 0 {
		if mad > 50 {
			mad = 50
		}
		updated.MaxActiveDownloads = mad
	}
	if mau := int(sockr.PayloadInt64(c.Payload, "MaxActiveUploads")); mau > 0 {
		if mau > 50 {
			mau = 50
		}
		updated.MaxActiveUploads = mau
	}
	if _, hasKey := c.Payload.Data["GlobalDownloadLimit"]; hasKey {
		if dlLim := sockr.PayloadInt64(c.Payload, "GlobalDownloadLimit"); dlLim >= 0 {
			updated.GlobalDownloadLimit = dlLim
		}
	}
	if _, hasKey := c.Payload.Data["GlobalUploadLimit"]; hasKey {
		if ulLim := sockr.PayloadInt64(c.Payload, "GlobalUploadLimit"); ulLim >= 0 {
			updated.GlobalUploadLimit = ulLim
		}
	}

	// 4. HTTP Engine Settings
	if conns := int(sockr.PayloadInt64(c.Payload, "DefaultConnections")); conns > 0 {
		if conns > 64 {
			conns = 64
		}
		updated.DefaultConnections = conns
	}
	if maxSegs := int(sockr.PayloadInt64(c.Payload, "MaxSegments")); maxSegs > 0 {
		if maxSegs > 64 {
			maxSegs = 64
		}
		updated.MaxSegments = maxSegs
	}
	if val, ok := c.Payload.Data["EnableDynamicSplitting"].(bool); ok {
		updated.EnableDynamicSplitting = val
	}
	if minMB := int(sockr.PayloadInt64(c.Payload, "MinSplitSizeMB")); minMB > 0 {
		updated.MinSplitSizeMB = minMB
	}
	if bufKB := int(sockr.PayloadInt64(c.Payload, "ChunkBufferSizeKB")); bufKB > 0 {
		updated.ChunkBufferSizeKB = bufKB
	}
	if ua := sockr.PayloadAs[string](c.Payload, "UserAgent"); strings.TrimSpace(ua) != "" {
		updated.UserAgent = strings.TrimSpace(ua)
	}
}

func applyBitTorrentSettings(c *sockr.Ctx, updated *config.AppSettings) {
	// 5. BitTorrent Engine Settings
	if val, ok := c.Payload.Data["EnableBitTorrent"].(bool); ok {
		updated.EnableBitTorrent = val
	}
	if _, hasKey := c.Payload.Data["TorrentPort"]; hasKey {
		if port := int(sockr.PayloadInt64(c.Payload, "TorrentPort")); port >= 0 && port <= 65535 {
			updated.TorrentPort = port
		}
	}
	if val, ok := c.Payload.Data["EnableDHT"].(bool); ok {
		updated.EnableDHT = val
	}
	if val, ok := c.Payload.Data["EnableUTP"].(bool); ok {
		updated.EnableUTP = val
	}
	if val, ok := c.Payload.Data["EnablePEX"].(bool); ok {
		updated.EnablePEX = val
	}
	if val, ok := c.Payload.Data["EnableUPnP"].(bool); ok {
		updated.EnableUPnP = val
	}
	if peers := int(sockr.PayloadInt64(c.Payload, "MaxPeersPerTorrent")); peers > 0 {
		if peers > 500 {
			peers = 500
		}
		updated.MaxPeersPerTorrent = peers
	}
	if val, ok := c.Payload.Data["AllowSeeding"].(bool); ok {
		updated.AllowSeeding = val
	}
	if val, ok := c.Payload.Data["CustomTrackers"].(string); ok {
		updated.CustomTrackers = strings.TrimSpace(val)
	}
}

func applyLiveEngineSettings(updated config.AppSettings, dlDir string) {
	// Apply live settings to active download manager, upload queue, and engines
	if engine.Instance != nil {
		engine.Instance.SetGlobalLimits(updated.GlobalDownloadLimit, updated.GlobalUploadLimit)
		engine.Instance.SetMaxActiveDownloads(updated.MaxActiveDownloads)
		engine.Instance.SetDataDir(dlDir)
	}
	progress.SetGlobalUploadLimit(updated.GlobalUploadLimit)
	if automotion.Instance != nil {
		automotion.Instance.SetMaxActiveUploads(updated.MaxActiveUploads)
	}
	uploadqueue.Global.SetLimit(updated.MaxActiveUploads)
	if strings.TrimSpace(updated.CustomTrackers) != "" {
		torrentengine.SetCustomTrackers([]string{updated.CustomTrackers})
	} else {
		torrentengine.SetCustomTrackers(nil)
	}
}

func notifySettingsSaved(updated config.AppSettings) {
	logger.Infof("[Settings] Configuration updated successfully: DownloadPath=%q, MaxActiveDownloads=%d, MaxActiveUploads=%d, DefaultConns=%d, Limits=(DL:%d, UL:%d)",
		updated.DownloadPath, updated.MaxActiveDownloads, updated.MaxActiveUploads, updated.DefaultConnections, updated.GlobalDownloadLimit, updated.GlobalUploadLimit)

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeverityInfo,
		Title:       "Settings Updated",
		Message:     fmt.Sprintf("Saved global settings (Download Path: %s, Max DL: %d, Max UL: %d).", updated.DownloadPath, updated.MaxActiveDownloads, updated.MaxActiveUploads),
		ActionLabel: "Open Settings",
		ActionHref:  "/settings",
		Metadata: map[string]any{
			"resource":             "settings",
			"action":               "edit",
			"download_path":        updated.DownloadPath,
			"max_active_downloads": updated.MaxActiveDownloads,
			"max_active_uploads":   updated.MaxActiveUploads,
		},
	})
}

func hasTorrentSettingsChanged(prevCfg, updated config.AppSettings) bool {
	return updated.EnableBitTorrent != prevCfg.EnableBitTorrent ||
		updated.TorrentPort != prevCfg.TorrentPort ||
		updated.EnableDHT != prevCfg.EnableDHT ||
		updated.EnableUTP != prevCfg.EnableUTP ||
		updated.EnablePEX != prevCfg.EnablePEX ||
		updated.EnableUPnP != prevCfg.EnableUPnP ||
		updated.MaxPeersPerTorrent != prevCfg.MaxPeersPerTorrent ||
		updated.AllowSeeding != prevCfg.AllowSeeding ||
		updated.CustomTrackers != prevCfg.CustomTrackers
}

func handleSettingsReset(c *sockr.Ctx) {
	currentCfg, _ := config.GetAppConfig()
	def := config.GetDefaultAppConfig()
	// Preserve legacy config credentials only when SQLite auth store is not active
	if persistence.GetSharedDB() == nil && currentCfg != nil {
		if strings.TrimSpace(currentCfg.AuthUsername) != "" {
			def.AuthUsername = currentCfg.AuthUsername
		}
		if strings.TrimSpace(currentCfg.AuthPassword) != "" {
			def.AuthPassword = currentCfg.AuthPassword
		}
	}
	if err := config.SaveAppConfig(&def); err != nil {
		logger.Errorf("[Settings] handleSettingsReset: config.SaveAppConfig failed: %v", err)
		c.Write(sockr.Msg{
			"status":  "error",
			"message": fmt.Sprintf("failed to reset configuration: %v", err),
		})
		return
	}

	dlDir := config.GetDownloadDir()
	if engine.Instance != nil {
		engine.Instance.SetGlobalLimits(def.GlobalDownloadLimit, def.GlobalUploadLimit)
		engine.Instance.SetMaxActiveDownloads(def.MaxActiveDownloads)
		engine.Instance.SetDataDir(dlDir)
	}
	progress.SetGlobalUploadLimit(def.GlobalUploadLimit)
	if automotion.Instance != nil {
		automotion.Instance.SetMaxActiveUploads(def.MaxActiveUploads)
	}
	uploadqueue.Global.SetLimit(def.MaxActiveUploads)

	logger.Infof("[Settings] System configuration reset to factory defaults")

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeverityWarning,
		Title:       "Settings Reset to Defaults",
		Message:     "System settings were restored to factory defaults.",
		ActionLabel: "Open Settings",
		ActionHref:  "/settings",
		Metadata: map[string]any{
			"resource": "settings",
			"action":   "reset",
		},
	})

	runtimeInfo := buildSettingsRuntimeInfo(&def)
	safeDef := sanitizeSettingsForUI(def)
	c.Write(sockr.Msg{
		"status":                "ok",
		"message":               "Settings restored to factory defaults",
		"restart_required":      runtimeInfo["restart_required"],
		"runtime":               runtimeInfo,
		"settings":              safeDef,
		"resolved_download_dir": dlDir,
	})

	settingsHubMu.RLock()
	h := settingsHub
	settingsHubMu.RUnlock()
	if h != nil {
		h.BroadcastEvent("settings/updated", map[string]any{
			"status":                "ok",
			"settings":              safeDef,
			"runtime":               runtimeInfo,
			"resolved_download_dir": dlDir,
		})
	}
}

func handleSettingsTest(c *sockr.Ctx) {
	appCfg, _ := config.GetAppConfig()
	var safeCfg *config.AppSettings
	if appCfg != nil {
		sanitized := sanitizeSettingsForUI(*appCfg)
		safeCfg = &sanitized
	}
	dlDir := config.GetDownloadDir()
	freeBytes, totalBytes := torrentpkg.GetDiskSpace(dlDir)

	c.Write(sockr.Msg{
		"status":                "ok",
		"message":               "System and engines operational",
		"timestamp":             time.Now().Format("2006-01-02 15:04:05.000"),
		"config":                safeCfg,
		"resolved_download_dir": dlDir,
		"disk": map[string]any{
			"free_bytes":  freeBytes,
			"total_bytes": totalBytes,
			"path":        filepath.Clean(dlDir),
		},
		"system": map[string]any{
			"os":         runtime.GOOS,
			"arch":       runtime.GOARCH,
			"cpus":       runtime.NumCPU(),
			"goroutines": runtime.NumGoroutine(),
		},
	})
}
