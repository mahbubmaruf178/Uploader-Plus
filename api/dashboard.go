package api

import (
	"context"
	"io/fs"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"uploaderplus/internal/engine"
	"uploaderplus/internal/events"
	"uploaderplus/internal/sysinfo"

	"uploaderplus/internal/automotion"
	"uploaderplus/internal/config"
	torrentpkg "uploaderplus/internal/engine/torrent"
	"uploaderplus/internal/host_regiester"
	sockr "uploaderplus/pkg/sockr"
)

func handleDashboardStats(c *sockr.Ctx) {
	dlDir := config.GetDownloadDir()
	sys := sysinfo.GetSystemInfo(dlDir)

	downloadsStats, diskFreeBytes, diskTotalBytes := collectDownloadDashboardStats(sys.Disk.FreeBytes, sys.Disk.TotalBytes)
	uploadsStats, upAutoActive := collectUploadDashboardStats()
	automotionStats := collectAutoMotionDashboardStats(upAutoActive)
	hostsStats := collectHostAccountDashboardStats()

	// 5. Local Video Storage Stats (30s TTL cache using WalkDir to avoid repeated filesystem walks)
	localVideoCount, localVideoBytes := getCachedLocalVideoStats(dlDir)

	appCfg, _ := config.GetAppConfig()
	var safeAppCfg *config.AppSettings
	if appCfg != nil {
		s := sanitizeSettingsForUI(*appCfg)
		safeAppCfg = &s
	}

	c.Write(sockr.Msg{
		"status":     "ok",
		"timestamp":  time.Now().Format("2006-01-02 15:04:05"),
		"downloads":  downloadsStats,
		"uploads":    uploadsStats,
		"automotion": automotionStats,
		"hosts":      hostsStats,
		"storage": map[string]any{
			"local_video_count": localVideoCount,
			"local_video_bytes": localVideoBytes,
			"disk_free_bytes":   diskFreeBytes,
			"disk_total_bytes":  diskTotalBytes,
			"disk_used_percent": sys.Disk.UsedPercent,
			"cpu_percent":       sys.CPU.UsedPercent,
			"cpu_count":         sys.CPU.NumCPU,
			"ram_total_bytes":   sys.RAM.TotalBytes,
			"ram_used_bytes":    sys.RAM.UsedBytes,
			"ram_free_bytes":    sys.RAM.FreeBytes,
			"ram_used_percent":  sys.RAM.UsedPercent,
			"download_dir":      dlDir,
			"db_path":           "./data/uploaderplus.db",
		},
		"config": safeAppCfg,
	})
}

type downloadDashboardAccum struct {
	total, downloading, queued, paused, completed, failed int
	httpCount, torrentCount                               int
	dlSpeed, ulTorrentSpeed                               int64
	downloadedBytes, sizeBytes                            int64
	recent                                                []map[string]any
}

func collectDownloadDashboardStats(diskFreeBytes, diskTotalBytes int64) (map[string]any, int64, int64) {
	var acc downloadDashboardAccum
	seenHashes := make(map[string]bool)
	acc.collectEngineTasks(seenHashes)
	diskFreeBytes, diskTotalBytes = acc.collectTorrentStats(seenHashes, diskFreeBytes, diskTotalBytes)
	return acc.toMap(), diskFreeBytes, diskTotalBytes
}

func (a *downloadDashboardAccum) collectEngineTasks(seenHashes map[string]bool) {
	if engine.Instance == nil {
		return
	}
	tasks, err := engine.Instance.GetAllTasks()
	if err != nil {
		return
	}
	for _, t := range tasks {
		a.addEngineTask(t, seenHashes)
	}
}

func (a *downloadDashboardAccum) addEngineTask(t *events.Task, seenHashes map[string]bool) {
	a.total++
	if t.Engine == events.EngineTypeTorrent {
		a.torrentCount++
		if t.InfoHash != "" {
			seenHashes[strings.ToLower(t.InfoHash)] = true
		}
	} else {
		a.httpCount++
	}
	a.recordEngineStatus(t)
	a.downloadedBytes += t.Downloaded
	a.sizeBytes += t.Size
	if len(a.recent) < 8 {
		a.recent = append(a.recent, map[string]any{
			"id": t.ID, "name": t.Name, "engine": string(t.Engine), "status": string(t.Status),
			"size": t.Size, "downloaded": t.Downloaded, "progress": t.Progress * 100,
			"speed_dl": t.SpeedDL, "error": t.Error, "updated_at": t.UpdatedAt,
		})
	}
}

func (a *downloadDashboardAccum) recordEngineStatus(t *events.Task) {
	switch strings.ToUpper(string(t.Status)) {
	case "DOWNLOADING", "STARTING", "RESUMING":
		a.downloading++
		a.dlSpeed += t.SpeedDL
		a.ulTorrentSpeed += t.SpeedUL
	case "QUEUED":
		a.queued++
	case "PAUSED", "PAUSING", "CANCELLED":
		a.paused++
	case "COMPLETED":
		a.completed++
	case "FAILED":
		a.failed++
	default:
		a.queued++
	}
}

func (a *downloadDashboardAccum) collectTorrentStats(seenHashes map[string]bool, diskFreeBytes, diskTotalBytes int64) (int64, int64) {
	if torrentpkg.Manager == nil {
		return diskFreeBytes, diskTotalBytes
	}
	if diskTotalBytes == 0 {
		gStats := torrentpkg.Manager.GetGlobalStats()
		diskFreeBytes, diskTotalBytes = gStats.DiskFree, gStats.DiskTotal
	}
	for _, ts := range torrentpkg.Manager.GetTorrentStats() {
		if !seenHashes[strings.ToLower(ts.Hash)] {
			a.addTorrentStat(ts)
		}
	}
	return diskFreeBytes, diskTotalBytes
}

func (a *downloadDashboardAccum) addTorrentStat(ts torrentpkg.Stats) {
	a.total++
	a.torrentCount++
	completedBytes := int64(float64(ts.Size) * ts.Progress)
	a.downloadedBytes += completedBytes
	a.sizeBytes += ts.Size
	a.recordTorrentStatus(ts)
	if len(a.recent) < 8 {
		a.recent = append(a.recent, map[string]any{
			"id": ts.Hash, "name": ts.Name, "engine": "TORRENT", "status": strings.ToUpper(ts.Status),
			"size": ts.Size, "downloaded": completedBytes, "progress": ts.Progress * 100,
			"speed_dl": ts.DownloadSpeed, "error": "", "updated_at": time.Now(),
		})
	}
}

func (a *downloadDashboardAccum) recordTorrentStatus(ts torrentpkg.Stats) {
	switch strings.ToUpper(ts.Status) {
	case "DOWNLOADING", "METADATA":
		a.downloading++
		a.dlSpeed += ts.DownloadSpeed
		a.ulTorrentSpeed += ts.UploadSpeed
	case "PAUSED", "CANCELLED":
		a.paused++
	case "COMPLETED":
		a.completed++
	case "QUEUED":
		a.queued++
	default:
		a.failed++
	}
}

func (a *downloadDashboardAccum) toMap() map[string]any {
	return map[string]any{
		"total": a.total, "downloading": a.downloading, "queued": a.queued, "paused": a.paused,
		"completed": a.completed, "failed": a.failed, "http_count": a.httpCount, "torrent_count": a.torrentCount,
		"download_speed": a.dlSpeed, "upload_speed": a.ulTorrentSpeed,
		"total_downloaded_bytes": a.downloadedBytes, "total_size_bytes": a.sizeBytes, "recent": a.recent,
	}
}

type unifiedUploadItem struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Host         string    `json:"host"`
	AccountTitle string    `json:"account_title"`
	Source       string    `json:"source"` // "AutoMotion" or "Manual"
	Status       string    `json:"status"`
	Uploaded     int64     `json:"uploaded"`
	Total        int64     `json:"total"`
	Percent      float64   `json:"percent"`
	Speed        float64   `json:"speed"`
	VideoURL     string    `json:"video_url,omitempty"`
	Error        string    `json:"error,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
}

type uploadDashboardSummary struct {
	total         int
	autoTotal     int
	autoActive    int
	manualTotal   int
	uploading     int
	queued        int
	paused        int
	completed     int
	failed        int
	speed         float64
	uploadedBytes int64
	seenIDs       map[string]bool
	allUploads    []unifiedUploadItem
}

func collectUploadDashboardStats() (map[string]any, int) {
	s := &uploadDashboardSummary{seenIDs: make(map[string]bool)}
	s.collectAutoTasks()
	s.collectManualTasks()
	return s.buildResponse()
}

func (s *uploadDashboardSummary) collectAutoTasks() {
	for _, at := range automotion.Instance.GetTasks() {
		s.seenIDs[at.ID] = true
		s.total++
		s.autoTotal++
		st := strings.ToUpper(at.Status)
		s.tallyStatus(st, at.Speed, true)
		if at.Uploaded > 0 {
			s.uploadedBytes += at.Uploaded
		} else if st == "COMPLETED" {
			s.uploadedBytes += at.FileSize
		}
		s.allUploads = append(s.allUploads, autoTaskToUnifiedItem(at, st))
	}
}

func autoTaskToUnifiedItem(at *automotion.AutoUploadTask, st string) unifiedUploadItem {
	totalSz := at.Total
	if totalSz <= 0 {
		totalSz = at.FileSize
	}
	return unifiedUploadItem{
		ID: at.ID, Name: at.FileName, Host: at.Host, AccountTitle: at.AccountTitle,
		Source: "AutoMotion", Status: st, Uploaded: at.Uploaded, Total: totalSz,
		Percent: at.Percent, Speed: at.Speed, VideoURL: at.VideoURL, Error: at.Error, CreatedAt: at.CreatedAt,
	}
}

func (s *uploadDashboardSummary) collectManualTasks() {
	activeUploads.Range(func(_, value any) bool {
		rawTask, ok := value.(*HostUploadTask)
		if ok && rawTask != nil {
			s.addManualTask(rawTask)
		}
		return true
	})
}

func (s *uploadDashboardSummary) addManualTask(rawTask *HostUploadTask) {
	ht := rawTask.SnapshotPtr()
	if ht == nil || s.seenIDs[ht.ID] {
		return
	}
	s.seenIDs[ht.ID] = true
	s.total++
	s.manualTotal++
	st := strings.ToUpper(ht.Status)
	s.tallyStatus(st, ht.Speed, false)
	if ht.Uploaded > 0 {
		s.uploadedBytes += ht.Uploaded
	} else if st == "COMPLETED" {
		s.uploadedBytes += ht.Total
	}
	s.allUploads = append(s.allUploads, unifiedUploadItem{
		ID: ht.ID, Name: ht.Name, Host: ht.Hostname, AccountTitle: ht.AccountTitle,
		Source: "Manual", Status: st, Uploaded: ht.Uploaded, Total: ht.Total,
		Percent: ht.Percent, Speed: ht.Speed, VideoURL: extractResultVideoURL(ht.Result),
		Error: ht.Error, CreatedAt: ht.CreatedAt,
	})
}

func (s *uploadDashboardSummary) tallyStatus(st string, speed float64, isAuto bool) {
	switch st {
	case "UPLOADING":
		s.uploading++
		s.speed += speed
		if isAuto {
			s.autoActive++
		}
	case "QUEUED":
		s.queued++
		if isAuto {
			s.autoActive++
		}
	case "PAUSED", "CANCELLED":
		s.paused++
	case "COMPLETED":
		s.completed++
	case "FAILED":
		s.failed++
	default:
		s.queued++
	}
}

func extractResultVideoURL(res any) string {
	if resMap, ok := res.(map[string]any); ok {
		if u, ok := resMap["url"].(string); ok {
			return u
		}
	}
	return ""
}

func (s *uploadDashboardSummary) buildResponse() (map[string]any, int) {
	sort.Slice(s.allUploads, func(i, j int) bool {
		return s.allUploads[i].CreatedAt.After(s.allUploads[j].CreatedAt)
	})
	recentUploads := s.allUploads
	if len(recentUploads) > 8 {
		recentUploads = recentUploads[:8]
	}
	return map[string]any{
		"total":                s.total,
		"auto_total":           s.autoTotal,
		"manual_total":         s.manualTotal,
		"uploading":            s.uploading,
		"queued":               s.queued,
		"paused":               s.paused,
		"completed":            s.completed,
		"failed":               s.failed,
		"upload_speed":         s.speed,
		"total_uploaded_bytes": s.uploadedBytes,
		"recent":               recentUploads,
	}, s.autoActive
}

func collectAutoMotionDashboardStats(upAutoActive int) map[string]any {
	// 3. AutoMotion Config Stats
	autoConfigCount := 0
	autoActiveConfigCount := 0
	autoDisabledConfigCount := 0
	var autoTargets []automotion.HostTarget
	if autoCfg, err := automotion.LoadConfig(); err == nil && autoCfg != nil {
		autoTargets = autoCfg.GetTargets()
		autoConfigCount = len(autoTargets)
		for _, t := range autoTargets {
			if t.Enabled {
				autoActiveConfigCount++
			} else {
				autoDisabledConfigCount++
			}
		}
	}

	return map[string]any{
		"config_count":   autoConfigCount,
		"active_count":   autoActiveConfigCount,
		"disabled_count": autoDisabledConfigCount,
		"active_uploads": upAutoActive,
		"targets":        autoTargets,
	}
}

func collectHostAccountDashboardStats() map[string]any {
	// 4. Host Manager Stats (driven by central host_regiester.ListDrivers)
	registeredDrivers := host_regiester.ListDrivers()
	hostCounts := make(map[string]int, len(registeredDrivers))
	totalHostAccounts := 0
	var hostAccountSummaries []map[string]string
	if hostsCfg, err := config.GetAllHostConfig(); err == nil && hostsCfg != nil {
		for _, drv := range registeredDrivers {
			if slicePtr, sErr := host_regiester.GetServiceUploadsSlice(hostsCfg, drv.Name); sErr == nil && slicePtr != nil {
				uploads := *slicePtr
				hostCounts[drv.Name] = len(uploads)
				totalHostAccounts += len(uploads)
				for _, u := range uploads {
					hostAccountSummaries = append(hostAccountSummaries, map[string]string{
						"host":  drv.Name,
						"title": u.Title,
					})
				}
			}
		}
	}

	return map[string]any{
		"total_accounts":     totalHostAccounts,
		"doodstream_count":   hostCounts["doodstream"],
		"streamtape_count":   hostCounts["streamtape"],
		"google_drive_count": hostCounts["google_drive"],
		"onedrive_count":     hostCounts["onedrive"],
		"pikpak_share_count": hostCounts["pikpak_share"],
		"terabox_count":      hostCounts["terabox"],
		"mixdrop_count":      hostCounts["mixdrop"],
		"lulustream_count":   hostCounts["lulustream"],
		"ftp_count":          hostCounts["ftp"],
		"counts":             hostCounts,
		"providers_count":    len(registeredDrivers),
		"accounts":           hostAccountSummaries,
	}
}

var (
	localVideoStatsMu      sync.Mutex
	localVideoStatsDir     string
	localVideoStatsCount   int
	localVideoStatsBytes   int64
	localVideoStatsUpdated time.Time
)

const localVideoStatsCacheTTL = 30 * time.Second

func getCachedLocalVideoStats(dlRoot string) (int, int64) {
	localVideoStatsMu.Lock()
	if dlRoot == localVideoStatsDir && time.Since(localVideoStatsUpdated) < localVideoStatsCacheTTL {
		c, b := localVideoStatsCount, localVideoStatsBytes
		localVideoStatsMu.Unlock()
		return c, b
	}
	localVideoStatsMu.Unlock()

	count := 0
	var totalBytes int64
	_ = filepath.WalkDir(dlRoot, func(path string, d fs.DirEntry, err error) error {
		if err != nil || d == nil || d.IsDir() {
			return nil
		}
		switch strings.ToLower(filepath.Ext(d.Name())) {
		case ".mp4", ".mp5", ".mkv", ".avi", ".mov", ".wmv", ".flv", ".webm", ".mp3":
			if info, infoErr := d.Info(); infoErr == nil {
				count++
				totalBytes += info.Size()
			}
		}
		return nil
	})

	localVideoStatsMu.Lock()
	localVideoStatsDir = dlRoot
	localVideoStatsCount = count
	localVideoStatsBytes = totalBytes
	localVideoStatsUpdated = time.Now()
	localVideoStatsMu.Unlock()

	return count, totalBytes
}

// GetSpeedTelemetry aggregates real-time download and upload throughput speeds strictly from memory
// (zero SQLite queries, zero sorting, and zero disk syscalls).
func GetSpeedTelemetry() map[string]any {
	var dlSpeed int64 = 0
	var ulSpeed float64 = 0

	// 1. Active download speeds from DownloadManager in-memory tracker
	if engine.Instance != nil {
		dl, ul := engine.Instance.GetActiveDownloadSpeed()
		dlSpeed += dl
		ulSpeed += float64(ul)
	}
	// Standalone torrent manager speeds (no disk syscall)
	if torrentpkg.Manager != nil {
		tDL, tUL := torrentpkg.Manager.GetGlobalSpeeds()
		dlSpeed += tDL
		ulSpeed += float64(tUL)
	}

	// 2. Upload speeds (AutoMotion in-memory sum + Manual Host uploads)
	if automotion.Instance != nil {
		ulSpeed += automotion.Instance.GetActiveUploadSpeed()
	}
	activeUploads.Range(func(key, value any) bool {
		if task, ok := value.(*HostUploadTask); ok && task != nil {
			if st, spd := task.StatusAndSpeed(); strings.ToUpper(st) == "UPLOADING" {
				ulSpeed += spd
			}
		}
		return true
	})

	return map[string]any{
		"download_speed": dlSpeed,
		"upload_speed":   int64(ulSpeed),
		"timestamp":      time.Now().Unix(),
	}
}

// GetSystemTelemetry aggregates CPU, RAM, and disk space metrics.
func GetSystemTelemetry() map[string]any {
	dlDir := config.GetDownloadDir()
	sys := sysinfo.GetSystemInfo(dlDir)
	diskFree := sys.Disk.FreeBytes
	diskTotal := sys.Disk.TotalBytes
	diskUsedPercent := sys.Disk.UsedPercent

	if diskTotal == 0 && torrentpkg.Manager != nil {
		g := torrentpkg.Manager.GetGlobalStats()
		diskFree = g.DiskFree
		diskTotal = g.DiskTotal
		if diskTotal > 0 && diskFree <= diskTotal {
			diskUsedPercent = float64(diskTotal-diskFree) / float64(diskTotal) * 100.0
		}
	}

	return map[string]any{
		"disk_free_bytes":   diskFree,
		"disk_total_bytes":  diskTotal,
		"disk_used_percent": diskUsedPercent,
		"cpu_percent":       sys.CPU.UsedPercent,
		"ram_total_bytes":   sys.RAM.TotalBytes,
		"ram_used_bytes":    sys.RAM.UsedBytes,
		"ram_free_bytes":    sys.RAM.FreeBytes,
		"ram_used_percent":  sys.RAM.UsedPercent,
		"download_dir":      dlDir,
		"timestamp":         time.Now().Unix(),
	}
}

// GetQuickTelemetry aggregates full initial snapshot of speeds and system metrics.
func GetQuickTelemetry() map[string]any {
	merged := GetSystemTelemetry()
	for k, v := range GetSpeedTelemetry() {
		merged[k] = v
	}
	return merged
}

func handleSystemTelemetry(c *sockr.Ctx) {
	c.Write(sockr.Msg{
		"event":  "system/telemetry",
		"status": "ok",
		"data":   GetQuickTelemetry(),
	})
}

var telemetryOnce sync.Once

// StartTelemetryBroadcast pushes download/upload speeds every 2 seconds and system info every 5 seconds.
func StartTelemetryBroadcast(hub *sockr.Hub) {
	StartTelemetryBroadcastWithContext(context.Background(), hub)
}

// StartTelemetryBroadcastWithContext runs the telemetry broadcaster until ctx is cancelled.
func StartTelemetryBroadcastWithContext(ctx context.Context, hub *sockr.Hub) {
	if hub == nil {
		return
	}
	if ctx == nil {
		ctx = context.Background()
	}
	telemetryOnce.Do(func() {
		go func() {
			speedTicker := time.NewTicker(2 * time.Second)
			sysTicker := time.NewTicker(5 * time.Second)
			defer speedTicker.Stop()
			defer sysTicker.Stop()

			for {
				select {
				case <-ctx.Done():
					return
				case <-speedTicker.C:
					if hub.ClientCount() == 0 {
						continue
					}
					hub.BroadcastEvent("system/telemetry", GetSpeedTelemetry())
				case <-sysTicker.C:
					if hub.ClientCount() == 0 {
						continue
					}
					hub.BroadcastEvent("system/telemetry", GetSystemTelemetry())
				}
			}
		}()
	})
}
