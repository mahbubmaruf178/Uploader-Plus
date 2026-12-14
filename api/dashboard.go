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
	// 1. Download Stats (SQLite DownloadManager + Standalone TorrentManager)
	dlTotal := 0
	dlDownloading := 0
	dlQueued := 0
	dlPaused := 0
	dlCompleted := 0
	dlFailed := 0
	dlHTTPCount := 0
	dlTorrentCount := 0
	var dlSpeed int64 = 0
	var ulTorrentSpeed int64 = 0
	var totalDownloadedBytes int64 = 0
	var totalDownloadSizeBytes int64 = 0

	seenHashes := make(map[string]bool)
	var recentDownloads []map[string]any

	if engine.Instance != nil {
		if tasks, err := engine.Instance.GetAllTasks(); err == nil {
			for _, t := range tasks {
				dlTotal++
				if t.Engine == events.EngineTypeTorrent {
					dlTorrentCount++
					if t.InfoHash != "" {
						seenHashes[strings.ToLower(t.InfoHash)] = true
					}
				} else {
					dlHTTPCount++
				}

				statusUpper := strings.ToUpper(string(t.Status))
				switch statusUpper {
				case "DOWNLOADING", "STARTING", "RESUMING":
					dlDownloading++
					dlSpeed += t.SpeedDL
					ulTorrentSpeed += t.SpeedUL
				case "QUEUED":
					dlQueued++
				case "PAUSED", "PAUSING", "CANCELLED":
					dlPaused++
				case "COMPLETED":
					dlCompleted++
				case "FAILED":
					dlFailed++
				default:
					dlQueued++
				}

				totalDownloadedBytes += t.Downloaded
				totalDownloadSizeBytes += t.Size

				if len(recentDownloads) < 8 {
					recentDownloads = append(recentDownloads, map[string]any{
						"id":         t.ID,
						"name":       t.Name,
						"engine":     string(t.Engine),
						"status":     string(t.Status),
						"size":       t.Size,
						"downloaded": t.Downloaded,
						"progress":   t.Progress * 100,
						"speed_dl":   t.SpeedDL,
						"error":      t.Error,
						"updated_at": t.UpdatedAt,
					})
				}
			}
		}
	}

	dlDir := config.GetDownloadDir()
	sys := sysinfo.GetSystemInfo(dlDir)
	diskFreeBytes := sys.Disk.FreeBytes
	diskTotalBytes := sys.Disk.TotalBytes

	if torrentpkg.Manager != nil {
		gStats := torrentpkg.Manager.GetGlobalStats()
		if diskTotalBytes == 0 {
			diskFreeBytes = gStats.DiskFree
			diskTotalBytes = gStats.DiskTotal
		}

		for _, ts := range torrentpkg.Manager.GetTorrentStats() {
			if seenHashes[strings.ToLower(ts.Hash)] {
				continue
			}
			dlTotal++
			dlTorrentCount++

			stUpper := strings.ToUpper(ts.Status)
			completedBytes := int64(float64(ts.Size) * ts.Progress)
			totalDownloadedBytes += completedBytes
			totalDownloadSizeBytes += ts.Size

			switch stUpper {
			case "DOWNLOADING", "METADATA":
				dlDownloading++
				dlSpeed += ts.DownloadSpeed
				ulTorrentSpeed += ts.UploadSpeed
			case "PAUSED", "CANCELLED":
				dlPaused++
			case "COMPLETED":
				dlCompleted++
			case "QUEUED":
				dlQueued++
			default:
				dlFailed++
			}

			if len(recentDownloads) < 8 {
				recentDownloads = append(recentDownloads, map[string]any{
					"id":         ts.Hash,
					"name":       ts.Name,
					"engine":     "TORRENT",
					"status":     strings.ToUpper(ts.Status),
					"size":       ts.Size,
					"downloaded": completedBytes,
					"progress":   ts.Progress * 100,
					"speed_dl":   ts.DownloadSpeed,
					"error":      "",
					"updated_at": time.Now(),
				})
			}
		}
	}

	// 2. Upload Stats (AutoMotion + Manual Host Uploads persisted in SQLite)
	upTotal := 0
	upAutoTotal := 0
	upAutoActive := 0
	upManualTotal := 0
	upUploading := 0
	upQueued := 0
	upPaused := 0
	upCompleted := 0
	upFailed := 0
	var upSpeed float64 = 0
	var totalUploadedBytes int64 = 0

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
	var allUploads []unifiedUploadItem

	autoTasks := automotion.Instance.GetTasks()
	seenUploadIDs := make(map[string]bool)
	for _, at := range autoTasks {
		seenUploadIDs[at.ID] = true
		upTotal++
		upAutoTotal++
		st := strings.ToUpper(at.Status)
		switch st {
		case "UPLOADING":
			upUploading++
			upAutoActive++
			upSpeed += at.Speed
		case "QUEUED":
			upQueued++
			upAutoActive++
		case "PAUSED", "CANCELLED":
			upPaused++
		case "COMPLETED":
			upCompleted++
		case "FAILED":
			upFailed++
		default:
			upQueued++
		}
		if at.Uploaded > 0 {
			totalUploadedBytes += at.Uploaded
		} else if st == "COMPLETED" {
			totalUploadedBytes += at.FileSize
		}

		totalSz := at.Total
		if totalSz <= 0 {
			totalSz = at.FileSize
		}
		allUploads = append(allUploads, unifiedUploadItem{
			ID:           at.ID,
			Name:         at.FileName,
			Host:         at.Host,
			AccountTitle: at.AccountTitle,
			Source:       "AutoMotion",
			Status:       st,
			Uploaded:     at.Uploaded,
			Total:        totalSz,
			Percent:      at.Percent,
			Speed:        at.Speed,
			VideoURL:     at.VideoURL,
			Error:        at.Error,
			CreatedAt:    at.CreatedAt,
		})
	}

	activeUploads.Range(func(key, value any) bool {
		rawTask, ok := value.(*HostUploadTask)
		if !ok || rawTask == nil {
			return true
		}
		ht := rawTask.SnapshotPtr()
		if ht == nil || seenUploadIDs[ht.ID] {
			return true
		}
		seenUploadIDs[ht.ID] = true
		upTotal++
		upManualTotal++
		st := strings.ToUpper(ht.Status)
		switch st {
		case "UPLOADING":
			upUploading++
			upSpeed += ht.Speed
		case "QUEUED":
			upQueued++
		case "PAUSED", "CANCELLED":
			upPaused++
		case "COMPLETED":
			upCompleted++
		case "FAILED":
			upFailed++
		default:
			upQueued++
		}
		if ht.Uploaded > 0 {
			totalUploadedBytes += ht.Uploaded
		} else if st == "COMPLETED" {
			totalUploadedBytes += ht.Total
		}

		videoURL := ""
		if resMap, ok := ht.Result.(map[string]any); ok {
			if u, ok := resMap["url"].(string); ok {
				videoURL = u
			}
		}

		allUploads = append(allUploads, unifiedUploadItem{
			ID:           ht.ID,
			Name:         ht.Name,
			Host:         ht.Hostname,
			AccountTitle: ht.AccountTitle,
			Source:       "Manual",
			Status:       st,
			Uploaded:     ht.Uploaded,
			Total:        ht.Total,
			Percent:      ht.Percent,
			Speed:        ht.Speed,
			VideoURL:     videoURL,
			Error:        ht.Error,
			CreatedAt:    ht.CreatedAt,
		})
		return true
	})

	sort.Slice(allUploads, func(i, j int) bool {
		return allUploads[i].CreatedAt.After(allUploads[j].CreatedAt)
	})
	recentUploads := allUploads
	if len(recentUploads) > 8 {
		recentUploads = recentUploads[:8]
	}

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

	// 5. Local Video Storage Stats (30s TTL cache using WalkDir to avoid repeated filesystem walks)
	dlRoot := config.GetDownloadDir()
	localVideoCount, localVideoBytes := getCachedLocalVideoStats(dlRoot)

	appCfg, _ := config.GetAppConfig()
	var safeAppCfg *config.AppSettings
	if appCfg != nil {
		s := sanitizeSettingsForUI(*appCfg)
		safeAppCfg = &s
	}

	c.Write(sockr.Msg{
		"status":    "ok",
		"timestamp": time.Now().Format("2006-01-02 15:04:05"),
		"downloads": map[string]any{
			"total":                  dlTotal,
			"downloading":            dlDownloading,
			"queued":                 dlQueued,
			"paused":                 dlPaused,
			"completed":              dlCompleted,
			"failed":                 dlFailed,
			"http_count":             dlHTTPCount,
			"torrent_count":          dlTorrentCount,
			"download_speed":         dlSpeed,
			"upload_speed":           ulTorrentSpeed,
			"total_downloaded_bytes": totalDownloadedBytes,
			"total_size_bytes":       totalDownloadSizeBytes,
			"recent":                 recentDownloads,
		},
		"uploads": map[string]any{
			"total":                upTotal,
			"auto_total":           upAutoTotal,
			"manual_total":         upManualTotal,
			"uploading":            upUploading,
			"queued":               upQueued,
			"paused":               upPaused,
			"completed":            upCompleted,
			"failed":               upFailed,
			"upload_speed":         upSpeed,
			"total_uploaded_bytes": totalUploadedBytes,
			"recent":               recentUploads,
		},
		"automotion": map[string]any{
			"config_count":   autoConfigCount,
			"active_count":   autoActiveConfigCount,
			"disabled_count": autoDisabledConfigCount,
			"active_uploads": upAutoActive,
			"targets":        autoTargets,
		},
		"hosts": map[string]any{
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
		},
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
			"download_dir":      dlRoot,
			"db_path":           "./data/uploaderplus.db",
		},
		"config": safeAppCfg,
	})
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
