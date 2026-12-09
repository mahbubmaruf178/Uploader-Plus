package torrent

import (
	"runtime"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"

	anacrolixlog "github.com/anacrolix/log"
	"github.com/anacrolix/torrent"
	"github.com/anacrolix/torrent/storage"
	"golang.org/x/time/rate"
)

const (
	defaultEstablishedConns = 100
	minHalfOpenConns        = 40
	minTotalHalfOpenConns   = 160
	defaultPeersHighWater   = 1000
	defaultPeersLowWater    = 100
	defaultUnverifiedBytes  = 128 << 20 // 128 MiB
	minRateLimiterBurst     = 64 << 10  // 64 KiB (>= 16 KiB chunk size)
)

// BuildClientConfig constructs a high-throughput anacrolix/torrent ClientConfig from app settings.
func BuildClientConfig(dataDir string, pieceComp storage.PieceCompletion) *torrent.ClientConfig {
	cfg := torrent.NewDefaultClientConfig()
	// Suppress noisy UPnP DeletePortMapping warnings on router disconnect/shutdown while keeping real errors.
	cfg.Logger = anacrolixlog.Default.FilterLevel(anacrolixlog.Error)
	cfg.DataDir = dataDir
	cfg.DefaultStorage = storage.NewFileWithCompletion(dataDir, pieceComp)

	// Keep IPv6 enabled so dual-stack seedboxes and IPv6 peers/DHT nodes are reachable.
	cfg.DisableIPv6 = false
	// Disable WebTorrent (Pion WebRTC/ICE) overhead since all configured trackers are UDP/HTTP(S).
	cfg.DisableWebtorrent = true

	// Never set NoUpload=true during active downloads: BitTorrent peers rely on Tit-for-Tat
	// reciprocation and choke pure leechers. anacrolix/torrent already caps upload per peer to
	// downloaded+100 KiB and stops seeding after completion when cfg.Seed is false.
	cfg.NoUpload = false

	// Speed up swarm peer discovery and prevent dead peers from hogging half-open slots.
	cfg.DialRateLimiter = rate.NewLimiter(60, 60)
	cfg.NominalDialTimeout = 8 * time.Second
	cfg.MinDialTimeout = 2 * time.Second
	cfg.HandshakesTimeout = 4 * time.Second
	cfg.TorrentPeersHighWater = defaultPeersHighWater
	cfg.TorrentPeersLowWater = defaultPeersLowWater

	// Scale SHA-1 piece verification pipeline to avoid backpressuring fast connections.
	hashers := runtime.NumCPU()
	if hashers < 4 {
		hashers = 4
	}
	if hashers > 8 {
		hashers = 8
	}
	cfg.PieceHashersPerTorrent = hashers
	cfg.MaxUnverifiedBytes = defaultUnverifiedBytes

	appCfg, err := config.GetAppConfig()
	if err == nil && appCfg != nil {
		cfg.NoDHT = !appCfg.EnableDHT
		cfg.DisableUTP = !appCfg.EnableUTP
		cfg.DisablePEX = !appCfg.EnablePEX
		cfg.NoDefaultPortForwarding = !appCfg.EnableUPnP
		cfg.ListenPort = appCfg.TorrentPort

		established := appCfg.MaxPeersPerTorrent
		if established <= 0 {
			established = defaultEstablishedConns
		}
		halfOpen := established / 2
		if halfOpen < minHalfOpenConns {
			halfOpen = minHalfOpenConns
		}
		cfg.EstablishedConnsPerTorrent = established
		cfg.HalfOpenConnsPerTorrent = halfOpen
		cfg.TotalHalfOpenConns = max(minTotalHalfOpenConns, halfOpen*2)

		cfg.Seed = appCfg.AllowSeeding

		if appCfg.GlobalDownloadLimit > 0 {
			burst := int(appCfg.GlobalDownloadLimit)
			if burst < minRateLimiterBurst {
				burst = minRateLimiterBurst
			}
			cfg.DownloadRateLimiter = rate.NewLimiter(rate.Limit(appCfg.GlobalDownloadLimit), burst)
		}
		if appCfg.GlobalUploadLimit > 0 {
			burst := int(appCfg.GlobalUploadLimit)
			if burst < minRateLimiterBurst {
				burst = minRateLimiterBurst
			}
			cfg.UploadRateLimiter = rate.NewLimiter(rate.Limit(appCfg.GlobalUploadLimit), burst)
		}

		if strings.TrimSpace(appCfg.CustomTrackers) != "" {
			AddCustomTrackers([]string{appCfg.CustomTrackers})
		}
	} else {
		if err != nil {
			logger.Errorf("[Torrent] BuildClientConfig: config.GetAppConfig failed (using fast defaults): %v", err)
		}
		cfg.NoDHT = true
		cfg.DisableUTP = true
		cfg.DisablePEX = false
		cfg.NoDefaultPortForwarding = false
		cfg.ListenPort = 0
		cfg.EstablishedConnsPerTorrent = defaultEstablishedConns
		cfg.HalfOpenConnsPerTorrent = defaultEstablishedConns / 2
		cfg.TotalHalfOpenConns = minTotalHalfOpenConns
		cfg.Seed = false
	}

	return cfg
}
