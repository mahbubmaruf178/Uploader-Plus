package torrent

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"uploaderplus/internal/disk"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"

	"github.com/anacrolix/torrent"
	"github.com/anacrolix/torrent/storage"
	_ "modernc.org/sqlite"
)

// SpeedTracker tracks transfer metrics over 1-second ticks to calculate instantaneous speed.
type SpeedTracker struct {
	lastBytesRead    int64
	lastBytesWritten int64
	lastTime         time.Time
	downloadSpeed    int64
	uploadSpeed      int64
}

const maxCompletedTorrents = 200

// TorrentManager wraps anacrolix/torrent client with thread-safe persistence and speed monitoring.
type TorrentManager struct {
	client              *torrent.Client
	pieceComp           storage.PieceCompletion
	torrentsMu          sync.RWMutex
	torrents            map[string]*torrent.Torrent
	paused              map[string]bool
	monitoring          map[string]bool
	filepaths           map[string]string
	magnets             map[string]string
	speeds              map[string]*SpeedTracker
	completedFiles      map[string]map[string]bool
	completedStats      map[string]Stats
	completedFilesStats map[string][]FileStats
	completedOrder      []string
	sessionPath         string
	dataDir             string
	db                  *sql.DB
	dbMu                sync.RWMutex

	ctx    context.Context
	cancel context.CancelFunc
	wg     sync.WaitGroup
}

var (
	Manager  *TorrentManager
	initOnce sync.Once

	onTorrentCompleteMu sync.RWMutex
	onTorrentComplete   func(targetPath string)

	onTorrentFileCompleteMu sync.RWMutex
	onTorrentFileComplete   func(filePath string)
)

// SetOnTorrentComplete registers a hook triggered whenever a torrent finishes downloading.
func SetOnTorrentComplete(fn func(targetPath string)) {
	onTorrentCompleteMu.Lock()
	defer onTorrentCompleteMu.Unlock()
	onTorrentComplete = fn
}

func notifyTorrentComplete(targetPath string) {
	onTorrentCompleteMu.RLock()
	fn := onTorrentComplete
	onTorrentCompleteMu.RUnlock()
	if fn != nil {
		go fn(targetPath)
	}
}

// SetOnTorrentFileComplete registers a hook triggered whenever an individual torrent file finishes downloading.
func SetOnTorrentFileComplete(fn func(filePath string)) {
	onTorrentFileCompleteMu.Lock()
	defer onTorrentFileCompleteMu.Unlock()
	onTorrentFileComplete = fn
}

func notifyTorrentFileComplete(filePath string) {
	onTorrentFileCompleteMu.RLock()
	fn := onTorrentFileComplete
	onTorrentFileCompleteMu.RUnlock()
	if fn != nil {
		go fn(filePath)
	}
}

// isTorrentComplete returns true if all pieces have been downloaded and verified.
func isTorrentComplete(t *torrent.Torrent) bool {
	if t == nil || t.Info() == nil {
		return false
	}
	return t.BytesCompleted() == t.Length() && t.Length() > 0
}

// InitManager initializes the global torrent manager instance once.
func InitManager() error {
	var initErr error
	initOnce.Do(func() {
		downloadDir := config.GetDownloadDir()
		m, err := NewTorrentManager(downloadDir, "./data/uploaderplus.db")
		if err != nil {
			logger.Errorf("[Torrent] InitManager: NewTorrentManager failed: %v", err)
			initErr = err
			return
		}
		Manager = m
	})
	return initErr
}

// NewTorrentManager instantiates TorrentManager, initializing storage and background tickers.
func NewTorrentManager(dataDir, sessionPath string) (*TorrentManager, error) {
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		logger.Errorf("[Torrent] NewTorrentManager: os.MkdirAll failed: %v", err)
		return nil, fmt.Errorf("failed to create data directory %s: %w", dataDir, err)
	}

	pieceComp, err := storage.NewBoltPieceCompletion(dataDir)
	if err != nil {
		logger.Warnf("BoltPieceCompletion initialization failed (%v); falling back to memory piece storage", err)
		pieceComp = storage.NewMapPieceCompletion()
	}

	cfg := BuildClientConfig(dataDir, pieceComp)

	client, err := torrent.NewClient(cfg)
	if err != nil {
		logger.Errorf("[Torrent] NewTorrentManager: torrent.NewClient failed: %v", err)
		pieceComp.Close()
		return nil, fmt.Errorf("failed to initialize torrent client: %w", err)
	}

	ctx, cancel := context.WithCancel(context.Background())

	m := &TorrentManager{
		client:              client,
		pieceComp:           pieceComp,
		torrents:            make(map[string]*torrent.Torrent),
		paused:              make(map[string]bool),
		monitoring:          make(map[string]bool),
		filepaths:           make(map[string]string),
		magnets:             make(map[string]string),
		speeds:              make(map[string]*SpeedTracker),
		completedFiles:      make(map[string]map[string]bool),
		completedStats:      make(map[string]Stats),
		completedFilesStats: make(map[string][]FileStats),
		sessionPath:         sessionPath,
		dataDir:             dataDir,
		ctx:                 ctx,
		cancel:              cancel,
	}

	m.LoadSession()

	m.wg.Add(1)
	go m.speedCalculatorLoop()

	return m, nil
}

// Close gracefully closes the client, persists session state, and cancels background loops.
func (m *TorrentManager) Close() {
	m.cancel()
	m.SaveSession()

	m.client.Close()
	if m.pieceComp != nil {
		m.pieceComp.Close()
	}

	m.wg.Wait()
}

// AddMagnet registers a new magnet URI download.
func (m *TorrentManager) AddMagnet(magnetURI string) error {
	cleanMagnet := sanitizeMagnet(magnetURI)

	t, err := m.client.AddMagnet(cleanMagnet)
	if err != nil {
		logger.Errorf("[Torrent] TorrentManager.AddMagnet: m.client.AddMagnet failed: %v", err)
		return fmt.Errorf("failed to add magnet: %w", err)
	}
	t.AddTrackers(DefaultTrackers())

	hash := t.InfoHash().HexString()

	m.torrentsMu.Lock()
	m.torrents[hash] = t
	m.paused[hash] = false
	m.magnets[hash] = cleanMagnet
	m.torrentsMu.Unlock()

	m.startDownloadWhenReady(hash, t)

	go func() {
		select {
		case <-t.GotInfo():
			m.saveTorrentMetainfoFile(hash, t)
			m.SaveSession()
		case <-t.Closed():
			return
		case <-m.ctx.Done():
			return
		}
	}()

	return nil
}

// saveTorrentMetainfoFile writes torrent metadata to disk for quick resume.
func (m *TorrentManager) saveTorrentMetainfoFile(hash string, t *torrent.Torrent) {
	if t == nil || t.Info() == nil {
		return
	}
	torrentsDir := filepath.Join(m.dataDir, "session_torrents")
	if err := os.MkdirAll(torrentsDir, 0755); err != nil {
		logger.Errorf("[Torrent] TorrentManager.saveTorrentMetainfoFile: os.MkdirAll failed: %v", err)
		return
	}

	torrentPath := filepath.Join(torrentsDir, hash+".torrent")
	mi := t.Metainfo()
	if f, err := os.Create(torrentPath); err == nil {
		_ = mi.Write(f)
		_ = f.Close()

		m.torrentsMu.Lock()
		m.filepaths[hash] = torrentPath
		m.torrentsMu.Unlock()
	}
}

// startDownloadWhenReady waits for metadata and triggers data downloads.
func (m *TorrentManager) startDownloadWhenReady(hash string, t *torrent.Torrent) {
	go func() {
		logger.Debugf("[%s] Waiting for metadata...", hash)

		select {
		case <-t.GotInfo():
		case <-t.Closed():
			return
		case <-m.ctx.Done():
			return
		}

		logger.Debugf("[%s] Metadata received.", hash)

		m.torrentsMu.RLock()
		paused := m.paused[hash]
		m.torrentsMu.RUnlock()

		if paused {
			logger.Infof("[%s] Restored paused torrent, skipping download", hash)
			t.DisallowDataDownload()
			t.DisallowDataUpload()
			return
		}

		if isTorrentComplete(t) {
			logger.Infof("[%s] Torrent already complete", hash)
			targetPath := filepath.Join(m.dataDir, t.Name())
			m.markTorrentCompleted(hash, t)
			notifyTorrentComplete(targetPath)
			return
		}

		logger.Infof("[%s] Starting DownloadAll()", hash)
		t.AllowDataDownload()
		t.AllowDataUpload()
		t.DownloadAll()

		go m.monitorTorrentProgress(hash, t)
	}()
}

// monitorTorrentProgress logs progress and periodically updates session state.
func (m *TorrentManager) monitorTorrentProgress(hash string, t *torrent.Torrent) {
	m.torrentsMu.Lock()
	if m.monitoring[hash] {
		m.torrentsMu.Unlock()
		return
	}
	m.monitoring[hash] = true
	m.torrentsMu.Unlock()

	cleanedUp := false
	defer func() {
		if cleanedUp {
			return
		}
		m.torrentsMu.Lock()
		delete(m.monitoring, hash)
		m.torrentsMu.Unlock()
	}()

	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()

	var lastSessionSave time.Time
	localCompletedFiles := make(map[string]bool)
	for {
		select {
		case <-m.ctx.Done():
			return
		case <-t.Closed():
			return
		case <-ticker.C:
			m.torrentsMu.RLock()
			_, exists := m.torrents[hash]
			isPaused := m.paused[hash]
			m.torrentsMu.RUnlock()

			if !exists || isPaused {
				m.torrentsMu.Lock()
				_, existsNow := m.torrents[hash]
				isPausedNow := m.paused[hash]
				if !existsNow || isPausedNow {
					delete(m.monitoring, hash)
					cleanedUp = true
					m.torrentsMu.Unlock()
					return
				}
				m.torrentsMu.Unlock()
			}

			if t.BytesCompleted() > 0 && time.Since(lastSessionSave) >= 15*time.Second {
				lastSessionSave = time.Now()
				m.SaveSession()
			}

			if isTorrentComplete(t) {
				logger.Infof("[%s] Torrent download completed! Target: %s", hash, t.Name())
				targetPath := filepath.Join(m.dataDir, t.Name())
				m.markTorrentCompleted(hash, t)
				notifyTorrentComplete(targetPath)
				return
			}

			// Check for single file completion within a multi-file torrent (goroutine-local map avoids per-file mutex churn)
			if t.Info() != nil {
				for _, f := range t.Files() {
					fKey := f.Path()
					if localCompletedFiles[fKey] {
						continue
					}

					if isTorrentFileComplete(f) {
						targetDest := filepath.Join(m.dataDir, t.Name())
						filePath := resolveTorrentFilePath(m.dataDir, targetDest, t, f)
						if stat, err := os.Stat(filePath); err == nil && !stat.IsDir() && stat.Size() > 0 {
							localCompletedFiles[fKey] = true
							logger.Infof("[TorrentManager] Single file download completed: %s (Size: %d, Path: %s)", f.DisplayPath(), stat.Size(), filePath)
							notifyTorrentFileComplete(filePath)
						}
					}
				}
			}
		}
	}
}

func (m *TorrentManager) removeCompletedOrderLocked(hash string) {
	for i, h := range m.completedOrder {
		if h == hash {
			copy(m.completedOrder[i:], m.completedOrder[i+1:])
			m.completedOrder[len(m.completedOrder)-1] = ""
			m.completedOrder = m.completedOrder[:len(m.completedOrder)-1]
			return
		}
	}
}

func (m *TorrentManager) recordCompletedLocked(hash string, st Stats, fileStatsList []FileStats) {
	if m.completedStats == nil {
		m.completedStats = make(map[string]Stats)
	}
	if _, exists := m.completedStats[hash]; exists {
		m.removeCompletedOrderLocked(hash)
	}
	m.completedStats[hash] = st
	if fileStatsList != nil {
		if m.completedFilesStats == nil {
			m.completedFilesStats = make(map[string][]FileStats)
		}
		m.completedFilesStats[hash] = fileStatsList
	}
	m.completedOrder = append(m.completedOrder, hash)

	for len(m.completedOrder) > maxCompletedTorrents {
		oldest := m.completedOrder[0]
		copy(m.completedOrder, m.completedOrder[1:])
		m.completedOrder[len(m.completedOrder)-1] = ""
		m.completedOrder = m.completedOrder[:len(m.completedOrder)-1]

		delete(m.completedStats, oldest)
		delete(m.completedFilesStats, oldest)
		delete(m.completedFiles, oldest)
		if _, active := m.torrents[oldest]; !active {
			delete(m.magnets, oldest)
			delete(m.filepaths, oldest)
		}
	}
}

// markTorrentCompleted snapshots completed torrent metrics and drops it from the client
// to immediately release all OS file descriptors on Windows.
func (m *TorrentManager) markTorrentCompleted(hash string, t *torrent.Torrent) {
	name := t.Name()
	if name == "" {
		name = hash
	}
	size := t.Length()

	st := Stats{
		Hash:           hash,
		Name:           name,
		Size:           size,
		Progress:       1.0,
		Status:         "Completed",
		DownloadSpeed:  0,
		UploadSpeed:    0,
		ETA:            0,
		Ratio:          0.0,
		PeersConnected: 0,
		PeersTotal:     0,
		Seeders:        0,
		SavePath:       m.dataDir,
	}

	var fileStatsList []FileStats
	if t.Info() != nil {
		files := t.Files()
		fileStatsList = make([]FileStats, len(files))
		for i, f := range files {
			fileStatsList[i] = FileStats{
				Name:     f.DisplayPath(),
				Size:     f.Length(),
				Progress: 1.0,
			}
		}
	}

	m.torrentsMu.Lock()
	m.recordCompletedLocked(hash, st, fileStatsList)
	delete(m.torrents, hash)
	delete(m.paused, hash)
	delete(m.speeds, hash)
	m.torrentsMu.Unlock()

	// Drop torrent outside m.torrentsMu so readers are never blocked while handles close.
	dropTorrentWithTimeout(t, 3*time.Second)

	go m.SaveSession()
}

// AddTorrentFile imports a local torrent file payload into the client.
func (m *TorrentManager) AddTorrentFile(fileData []byte, filename string) error {
	torrentsDir := filepath.Join(m.dataDir, "session_torrents")
	if err := os.MkdirAll(torrentsDir, 0755); err != nil {
		logger.Errorf("[Torrent] TorrentManager.AddTorrentFile: os.MkdirAll failed: %v", err)
		return fmt.Errorf("failed to create session directory: %w", err)
	}

	savedPath := filepath.Join(torrentsDir, filepath.Base(filename))
	if err := os.WriteFile(savedPath, fileData, 0644); err != nil {
		logger.Errorf("[Torrent] TorrentManager.AddTorrentFile: os.WriteFile failed: %v", err)
		return fmt.Errorf("failed to write torrent file: %w", err)
	}

	t, err := m.client.AddTorrentFromFile(savedPath)
	if err != nil {
		logger.Errorf("[Torrent] TorrentManager.AddTorrentFile: m.client.AddTorrentFromFile failed: %v", err)
		return fmt.Errorf("failed to parse torrent file: %w", err)
	}
	t.AddTrackers(DefaultTrackers())

	hash := t.InfoHash().HexString()

	m.torrentsMu.Lock()
	m.torrents[hash] = t
	m.paused[hash] = false
	m.filepaths[hash] = savedPath
	m.torrentsMu.Unlock()

	m.startDownloadWhenReady(hash, t)
	go m.SaveSession()

	return nil
}

// PauseTorrent suspends downloads for a specified torrent hash.
func (m *TorrentManager) PauseTorrent(hash string) error {
	m.torrentsMu.Lock()
	defer m.torrentsMu.Unlock()

	if _, isComp := m.completedStats[hash]; isComp {
		return nil
	}

	t, ok := m.torrents[hash]
	if !ok {
		return fmt.Errorf("torrent %s not found", hash)
	}

	m.paused[hash] = true
	t.DisallowDataDownload()
	t.DisallowDataUpload()

	if t.Info() != nil {
		for _, f := range t.Files() {
			f.SetPriority(torrent.PiecePriorityNone)
		}
	}

	go m.SaveSession()
	return nil
}

// ResumeTorrent enables data download for a specified torrent hash.
func (m *TorrentManager) ResumeTorrent(hash string) error {
	m.torrentsMu.Lock()
	defer m.torrentsMu.Unlock()

	if _, isComp := m.completedStats[hash]; isComp {
		return nil
	}

	t, ok := m.torrents[hash]
	if !ok {
		return fmt.Errorf("torrent %s not found", hash)
	}

	m.paused[hash] = false
	t.AllowDataDownload()
	t.AllowDataUpload()

	if t.Info() != nil {
		for _, f := range t.Files() {
			f.SetPriority(torrent.PiecePriorityNormal)
		}
	}

	m.startDownloadWhenReady(hash, t)
	go m.SaveSession()

	return nil
}

func safeRemoveAll(path string) error {
	if path == "" {
		return nil
	}
	var err error
	for i := 0; i < 5; i++ {
		err = os.RemoveAll(path)
		if err == nil || os.IsNotExist(err) {
			return nil
		}
		time.Sleep(50 * time.Millisecond)
	}
	return err
}

// DeleteTorrent removes metadata tracking and optionally deletes downloaded data files.
func (m *TorrentManager) DeleteTorrent(hash string, deleteData bool) error {
	m.torrentsMu.Lock()
	t, ok := m.torrents[hash]
	compStat, compOk := m.completedStats[hash]
	if !ok && !compOk {
		m.torrentsMu.Unlock()
		return fmt.Errorf("torrent %s not found", hash)
	}

	var torrentName string
	var tToDrop *torrent.Torrent
	if ok {
		torrentName = t.Name()
		tToDrop = t
		delete(m.torrents, hash)
	} else {
		torrentName = compStat.Name
		delete(m.completedStats, hash)
		delete(m.completedFilesStats, hash)
		m.removeCompletedOrderLocked(hash)
	}

	delete(m.paused, hash)
	delete(m.magnets, hash)

	if filePath, exists := m.filepaths[hash]; exists {
		_ = os.Remove(filePath)
		delete(m.filepaths, hash)
	}
	delete(m.speeds, hash)
	delete(m.completedFiles, hash)
	m.torrentsMu.Unlock()

	if tToDrop != nil {
		dropTorrentWithTimeout(tToDrop, 3*time.Second)
	}

	if deleteData && torrentName != "" {
		dataPath := filepath.Join(m.dataDir, torrentName)
		_ = safeRemoveAll(dataPath)
	}

	go m.SaveSession()
	return nil
}

// GetTorrentStats queries current status telemetry for all active torrents.
func (m *TorrentManager) GetTorrentStats() []Stats {
	m.torrentsMu.RLock()
	defer m.torrentsMu.RUnlock()

	statsList := make([]Stats, 0, len(m.torrents)+len(m.completedStats))

	for _, cs := range m.completedStats {
		statsList = append(statsList, cs)
	}

	for hash, t := range m.torrents {
		name := t.Name()
		if name == "" {
			name = "Fetching metadata..."
		}

		size := t.Length()
		completed := t.BytesCompleted()
		progress := 0.0
		if size > 0 {
			progress = float64(completed) / float64(size)
		}

		isPaused := m.paused[hash]
		status := "Downloading"
		if isPaused {
			status = "Paused"
		} else if completed == size && size > 0 {
			status = "Completed"
		} else if t.Info() == nil {
			status = "Metadata"
		}

		speedDL := int64(0)
		speedUL := int64(0)
		if tracker, ok := m.speeds[hash]; ok && !isPaused {
			speedDL = tracker.downloadSpeed
			speedUL = tracker.uploadSpeed
		}

		eta := int64(-1)
		if speedDL > 0 && size > completed {
			eta = (size - completed) / speedDL
		}

		clientStats := t.Stats()
		ratio := 0.0
		if completed > 0 {
			ratio = float64(clientStats.BytesWritten.Int64()) / float64(completed)
		}

		peersConnected := clientStats.ActivePeers
		if conns := len(t.PeerConns()); conns > peersConnected {
			peersConnected = conns
		}
		peersTotal := clientStats.TotalPeers
		if disc := peersConnected + clientStats.PendingPeers + clientStats.HalfOpenPeers; disc > peersTotal {
			peersTotal = disc
		}
		seeders := clientStats.ConnectedSeeders

		statsList = append(statsList, Stats{
			Hash:           hash,
			Name:           name,
			Size:           size,
			Progress:       progress,
			Status:         status,
			DownloadSpeed:  speedDL,
			UploadSpeed:    speedUL,
			ETA:            eta,
			PeersConnected: peersConnected,
			PeersTotal:     peersTotal,
			Seeders:        seeders,
			Ratio:          ratio,
			SavePath:       m.dataDir,
		})
	}

	return statsList
}

// GetTorrentFiles returns individual file details for a torrent.
func (m *TorrentManager) GetTorrentFiles(hash string) ([]FileStats, error) {
	m.torrentsMu.RLock()
	defer m.torrentsMu.RUnlock()

	if cFiles, ok := m.completedFilesStats[hash]; ok {
		return cFiles, nil
	}

	t, ok := m.torrents[hash]
	if !ok {
		return nil, fmt.Errorf("torrent %s not found", hash)
	}

	if t.Info() == nil {
		return []FileStats{}, nil
	}

	files := t.Files()
	fileStatsList := make([]FileStats, len(files))

	for i, f := range files {
		bytesCompleted := f.BytesCompleted()
		progress := 0.0
		if f.Length() > 0 {
			progress = float64(bytesCompleted) / float64(f.Length())
		}

		fileStatsList[i] = FileStats{
			Name:     f.DisplayPath(),
			Size:     f.Length(),
			Progress: progress,
		}
	}

	return fileStatsList, nil
}

// GetTorrentPeers returns peer connection telemetry for a torrent.
func (m *TorrentManager) GetTorrentPeers(hash string) ([]PeerStats, error) {
	m.torrentsMu.RLock()
	defer m.torrentsMu.RUnlock()

	t, ok := m.torrents[hash]
	if !ok {
		return nil, fmt.Errorf("torrent %s not found", hash)
	}

	peerConns := t.PeerConns()
	peerStatsList := make([]PeerStats, len(peerConns))

	for i, p := range peerConns {
		peerStatsList[i] = PeerStats{
			IP:            p.RemoteAddr.String(),
			Client:        "Unknown Client",
			DownloadSpeed: 0,
			UploadSpeed:   0,
		}
	}

	return peerStatsList, nil
}

// GetGlobalSpeeds returns cumulative download and upload speeds (bytes/sec) without performing disk syscalls.
func (m *TorrentManager) GetGlobalSpeeds() (dl int64, ul int64) {
	m.torrentsMu.RLock()
	defer m.torrentsMu.RUnlock()

	for hash, tracker := range m.speeds {
		if !m.paused[hash] {
			dl += tracker.downloadSpeed
			ul += tracker.uploadSpeed
		}
	}
	return dl, ul
}

// GetGlobalStats calculates cumulative throughput speeds and available disk storage.
func (m *TorrentManager) GetGlobalStats() GlobalStats {
	m.torrentsMu.RLock()
	totalDL := int64(0)
	totalUL := int64(0)

	for hash, tracker := range m.speeds {
		if !m.paused[hash] {
			totalDL += tracker.downloadSpeed
			totalUL += tracker.uploadSpeed
		}
	}
	targetDir := m.dataDir
	m.torrentsMu.RUnlock()

	// Perform OS disk space syscall outside m.torrentsMu to avoid blocking torrent mutations
	freeDisk := int64(0)
	totalDisk := int64(0)
	if targetDir == "" {
		if wd, err := os.Getwd(); err == nil {
			targetDir = wd
		}
	}
	if targetDir != "" {
		freeDisk, totalDisk = disk.GetDiskSpace(targetDir)
	}

	return GlobalStats{
		DownloadSpeed: totalDL,
		UploadSpeed:   totalUL,
		DiskFree:      freeDisk,
		DiskTotal:     totalDisk,
	}
}

// speedCalculatorLoop periodically samples byte counters to estimate transfer speeds per second.
func (m *TorrentManager) speedCalculatorLoop() {
	defer m.wg.Done()

	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-m.ctx.Done():
			return
		case <-ticker.C:
			m.torrentsMu.Lock()
			if len(m.torrents) == 0 {
				m.torrentsMu.Unlock()
				continue
			}
			now := time.Now()
			for hash, t := range m.torrents {
				stats := t.Stats()
				tracker, ok := m.speeds[hash]
				if !ok {
					m.speeds[hash] = &SpeedTracker{
						lastBytesRead:    stats.BytesRead.Int64(),
						lastBytesWritten: stats.BytesWritten.Int64(),
						lastTime:         now,
					}
					continue
				}

				deltaTime := now.Sub(tracker.lastTime).Seconds()
				if deltaTime <= 0 {
					deltaTime = 1.0
				}

				readDiff := stats.BytesRead.Int64() - tracker.lastBytesRead
				writeDiff := stats.BytesWritten.Int64() - tracker.lastBytesWritten

				tracker.downloadSpeed = int64(float64(readDiff) / deltaTime)
				tracker.uploadSpeed = int64(float64(writeDiff) / deltaTime)

				tracker.lastBytesRead = stats.BytesRead.Int64()
				tracker.lastBytesWritten = stats.BytesWritten.Int64()
				tracker.lastTime = now
			}
			m.torrentsMu.Unlock()
		}
	}
}

// SetDB injects a shared SQLite database connection handle for session storage.
func (m *TorrentManager) SetDB(db *sql.DB) {
	m.dbMu.Lock()
	defer m.dbMu.Unlock()
	m.db = db
}

// SaveSession writes current active session item metadata atomically to SQLite database.
func (m *TorrentManager) SaveSession() {
	m.torrentsMu.RLock()
	items := make(map[string]SessionItem)
	for hash, t := range m.torrents {
		magnetURI := sanitizeMagnet(m.magnets[hash])
		if magnetURI == "" && t.Info() != nil {
			infoHash := t.InfoHash()
			magnetURI = sanitizeMagnet(t.Metainfo().Magnet(&infoHash, t.Info()).String())
		}

		items[hash] = SessionItem{
			Magnet:   magnetURI,
			FilePath: m.filepaths[hash],
			Paused:   m.paused[hash],
			InfoHash: hash,
		}
	}
	for hash, cs := range m.completedStats {
		magnetURI := sanitizeMagnet(m.magnets[hash])
		items[hash] = SessionItem{
			Magnet:    magnetURI,
			FilePath:  m.filepaths[hash],
			Paused:    false,
			InfoHash:  hash,
			Completed: true,
			Name:      cs.Name,
			Size:      cs.Size,
		}
	}
	m.torrentsMu.RUnlock()

	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	if err := enc.Encode(items); err != nil {
		logger.Errorf("Error marshaling torrent session: %v", err)
		return
	}

	if strings.HasSuffix(m.sessionPath, ".json") {
		dir := filepath.Dir(m.sessionPath)
		if err := os.MkdirAll(dir, 0755); err != nil {
			logger.Errorf("Error creating session directory: %v", err)
			return
		}
		tmpFile, err := os.CreateTemp(dir, "torrents_*.tmp")
		if err != nil {
			logger.Errorf("Error creating temporary session file: %v", err)
			return
		}
		tmpName := tmpFile.Name()
		defer func() {
			_ = tmpFile.Close()
			_ = os.Remove(tmpName)
		}()
		if _, err := tmpFile.Write(buf.Bytes()); err != nil {
			logger.Errorf("Error writing temporary session file: %v", err)
			return
		}
		if err := tmpFile.Close(); err != nil {
			logger.Errorf("Error closing temporary session file: %v", err)
			return
		}
		if err := os.Rename(tmpName, m.sessionPath); err != nil {
			logger.Errorf("Error updating torrent session file: %v", err)
		}
		return
	}

	m.dbMu.RLock()
	db := m.db
	m.dbMu.RUnlock()

	var shouldClose bool
	if db == nil {
		dir := filepath.Dir(m.sessionPath)
		if err := os.MkdirAll(dir, 0755); err != nil {
			logger.Errorf("Error creating session database directory: %v", err)
			return
		}
		opened, err := sql.Open("sqlite", m.sessionPath)
		if err != nil {
			logger.Errorf("Error opening session database: %v", err)
			return
		}
		_, _ = opened.Exec(`PRAGMA busy_timeout = 5000;`)
		db = opened
		shouldClose = true
	}
	if shouldClose {
		defer db.Close()
	}

	if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`); err != nil {
		logger.Errorf("Error initializing settings table for session: %v", err)
		return
	}

	_, err := db.Exec(`INSERT INTO settings (key, value) VALUES ('torrent_session', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`, buf.String())
	if err != nil {
		logger.Errorf("Error updating torrent session in SQLite: %v", err)
	}
}

func (m *TorrentManager) readSessionDBConn() (*sql.DB, bool) {
	m.dbMu.RLock()
	db := m.db
	m.dbMu.RUnlock()
	if db != nil {
		return db, false
	}
	opened, err := sql.Open("sqlite", m.sessionPath)
	if err != nil {
		return nil, false
	}
	_, _ = opened.Exec(`PRAGMA busy_timeout = 5000;`)
	return opened, true
}

func (m *TorrentManager) loadSessionBytesFromSQLite() []byte {
	db, shouldClose := m.readSessionDBConn()
	if shouldClose && db != nil {
		defer db.Close()
	}
	var data []byte
	if db != nil {
		if _, err := db.Exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`); err == nil {
			var jsonStr string
			if err := db.QueryRow(`SELECT value FROM settings WHERE key = 'torrent_session'`).Scan(&jsonStr); err == nil {
				data = []byte(jsonStr)
			}
		}
	}
	if len(data) == 0 {
		if legacyData, legacyErr := os.ReadFile("./torrents.json"); legacyErr == nil {
			data = legacyData
			if db != nil {
				_, _ = db.Exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`)
				_, _ = db.Exec(`INSERT INTO settings (key, value) VALUES ('torrent_session', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`, string(legacyData))
				_ = os.Remove("./torrents.json")
			}
		}
	}
	return data
}

func (m *TorrentManager) loadSessionBytes() []byte {
	if strings.HasSuffix(m.sessionPath, ".json") {
		b, err := os.ReadFile(m.sessionPath)
		if err != nil {
			logger.Errorf("[Torrent] TorrentManager.LoadSession: os.ReadFile failed: %v", err)
			return nil
		}
		return b
	}
	return m.loadSessionBytesFromSQLite()
}

func (m *TorrentManager) restoreCompletedSessionItemLocked(hash string, item SessionItem, cleanMagnet string) {
	st := Stats{
		Hash:          hash,
		Name:          item.Name,
		Size:          item.Size,
		Progress:      1.0,
		Status:        "Completed",
		DownloadSpeed: 0,
		UploadSpeed:   0,
		ETA:           0,
		SavePath:      m.dataDir,
	}
	m.filepaths[hash] = item.FilePath
	m.magnets[hash] = cleanMagnet
	m.recordCompletedLocked(hash, st, nil)
}

func (m *TorrentManager) restoreActiveSessionItemLocked(hash string, item SessionItem, cleanMagnet string) {
	var t *torrent.Torrent
	var addErr error
	if item.FilePath != "" {
		if _, err := os.Stat(item.FilePath); err == nil {
			t, addErr = m.client.AddTorrentFromFile(item.FilePath)
		}
	}
	if t == nil && cleanMagnet != "" {
		t, addErr = m.client.AddMagnet(cleanMagnet)
	}
	if addErr != nil {
		logger.Errorf("Error restoring torrent %s: %v", hash, addErr)
		return
	}
	if t != nil {
		h := t.InfoHash().HexString()
		m.torrents[h] = t
		m.paused[h] = item.Paused
		m.filepaths[h] = item.FilePath
		m.magnets[h] = cleanMagnet
		m.startDownloadWhenReady(h, t)
	}
}

// LoadSession restores active torrent state from SQLite database.
func (m *TorrentManager) LoadSession() {
	data := m.loadSessionBytes()
	if len(data) == 0 {
		return
	}
	var items map[string]SessionItem
	if err := json.Unmarshal(data, &items); err != nil {
		logger.Errorf("Error unmarshaling session: %v", err)
		return
	}
	m.torrentsMu.Lock()
	defer m.torrentsMu.Unlock()

	for hash, item := range items {
		cleanMagnet := sanitizeMagnet(item.Magnet)
		if item.Completed {
			m.restoreCompletedSessionItemLocked(hash, item, cleanMagnet)
			continue
		}
		m.restoreActiveSessionItemLocked(hash, item, cleanMagnet)
	}
}
