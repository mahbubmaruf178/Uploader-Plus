package torrent

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/bandwidth"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
	"uploaderplus/pkg/logger"

	g "github.com/anacrolix/generics"
	"github.com/anacrolix/torrent"
	"github.com/anacrolix/torrent/metainfo"
	"github.com/anacrolix/torrent/storage"
)

// Downloader wraps anacrolix/torrent client with SQLite piece completion persistence.
type Downloader struct {
	repo      *persistence.Repository
	eventBus  *events.Bus
	limiter   *bandwidth.Limiter
	clientMu  sync.Mutex
	client    *torrent.Client
	pieceComp storage.PieceCompletion
	closed    bool
	dataDir   string

	mu             sync.Mutex
	active         map[string]context.CancelFunc
	done           map[string]chan struct{}
	torrents       map[string]*torrent.Torrent
	lastRead       map[string]int64
	lastWrite      map[string]int64
	lastSample     map[string]time.Time
	sequential     map[string]bool
	firstLast      map[string]bool
	filePrio       map[string]map[int]string
	completedFiles map[string]map[string]bool
}

// NewDownloader creates a Torrent Downloader engine with lazy client initialization.
// Opening BoltDB, binding sockets, and UPnP/DHT discovery are deferred until the first
// torrent task starts so application cold-start is instant when no torrents are active.
func NewDownloader(dataDir string, repo *persistence.Repository, bus *events.Bus, limiter *bandwidth.Limiter) (*Downloader, error) {
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		logger.Errorf("[Torrent] NewDownloader: os.MkdirAll failed: %v", err)
		return nil, fmt.Errorf("failed to create torrent data dir %s: %w", dataDir, err)
	}

	return &Downloader{
		repo:           repo,
		eventBus:       bus,
		limiter:        limiter,
		dataDir:        dataDir,
		active:         make(map[string]context.CancelFunc),
		done:           make(map[string]chan struct{}),
		torrents:       make(map[string]*torrent.Torrent),
		lastRead:       make(map[string]int64),
		lastWrite:      make(map[string]int64),
		lastSample:     make(map[string]time.Time),
		sequential:     make(map[string]bool),
		firstLast:      make(map[string]bool),
		filePrio:       make(map[string]map[int]string),
		completedFiles: make(map[string]map[string]bool),
	}, nil
}

// ensureClient lazily initializes BoltDB piece storage and the anacrolix/torrent client on first use.
func (d *Downloader) ensureClient() (*torrent.Client, error) {
	d.clientMu.Lock()
	defer d.clientMu.Unlock()

	if d.closed {
		return nil, fmt.Errorf("torrent engine is closed")
	}
	if d.client != nil {
		return d.client, nil
	}

	dataDir := d.getDataDir()
	pieceDir := filepath.Join(dataDir, ".bt_pieces")
	_ = os.MkdirAll(pieceDir, 0755)
	pieceComp, err := storage.NewBoltPieceCompletion(pieceDir)
	if err != nil {
		logger.Warnf("BoltPieceCompletion init failed (%v); using map storage", err)
		pieceComp = storage.NewMapPieceCompletion()
	}

	cfg := BuildClientConfig(dataDir, pieceComp)
	client, err := torrent.NewClient(cfg)
	if err != nil {
		logger.Errorf("[Torrent] ensureClient: torrent.NewClient failed: %v", err)
		_ = pieceComp.Close()
		return nil, fmt.Errorf("failed to initialize torrent client: %w", err)
	}

	d.pieceComp = pieceComp
	d.client = client
	logger.Infof("[Torrent] Lazily initialized BitTorrent client (dataDir=%s)", dataDir)
	return d.client, nil
}

func (d *Downloader) getClient() *torrent.Client {
	d.clientMu.Lock()
	defer d.clientMu.Unlock()
	return d.client
}

// ID returns EngineTypeTorrent identifier.
func (d *Downloader) ID() events.EngineType {
	return events.EngineTypeTorrent
}

// SetDataDir updates the default data directory used for newly resolved torrent destinations.
func (d *Downloader) SetDataDir(dir string) {
	if strings.TrimSpace(dir) == "" {
		return
	}
	d.mu.Lock()
	d.dataDir = dir
	d.mu.Unlock()
}

func (d *Downloader) getDataDir() string {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.dataDir
}

// Close gracefully terminates torrent client and flushes storage handles.
func (d *Downloader) Close() {
	d.mu.Lock()
	for _, cancel := range d.active {
		cancel()
	}
	d.mu.Unlock()

	d.clientMu.Lock()
	d.closed = true
	cli := d.client
	pc := d.pieceComp
	d.client = nil
	d.pieceComp = nil
	d.clientMu.Unlock()

	if cli != nil {
		cli.Close()
	}
	if pc != nil {
		_ = pc.Close()
	}
}

// Start registers and starts a torrent download (magnet or .torrent file).
func (d *Downloader) Start(ctx context.Context, task *events.Task) error {
	d.mu.Lock()
	if _, exists := d.active[task.ID]; exists {
		d.mu.Unlock()
		return fmt.Errorf("torrent task %s already active", task.ID)
	}

	taskCtx, cancel := context.WithCancel(ctx)
	doneCh := make(chan struct{})
	d.active[task.ID] = cancel
	d.done[task.ID] = doneCh
	d.mu.Unlock()

	cleanupActive := func() {
		cancel()
		d.mu.Lock()
		delete(d.active, task.ID)
		if ch, ok := d.done[task.ID]; ok && ch == doneCh {
			delete(d.done, task.ID)
			close(doneCh)
		}
		d.mu.Unlock()
	}

	client, cliErr := d.ensureClient()
	if cliErr != nil {
		cleanupActive()
		d.failTask(task, cliErr)
		return cliErr
	}

	var t *torrent.Torrent
	var err error

	cleanMagnet := sanitizeMagnet(task.Magnet)
	if task.InfoHash != "" {
		// Attempt finding existing torrent by infohash
		for _, existing := range client.Torrents() {
			if strings.EqualFold(existing.InfoHash().HexString(), task.InfoHash) {
				t = existing
				break
			}
		}
	}

	if t == nil && task.URL != "" && strings.HasSuffix(task.URL, ".torrent") {
		if _, statErr := os.Stat(task.URL); statErr == nil {
			t, err = client.AddTorrentFromFile(task.URL)
		}
	}

	if t == nil && cleanMagnet != "" {
		t, err = client.AddMagnet(cleanMagnet)
	}

	if err != nil {
		cleanupActive()
		logger.Errorf("[Torrent] Downloader.Start error: %v", err)
		d.failTask(task, fmt.Errorf("failed to add torrent: %w", err))
		return err
	}

	if t == nil {
		cleanupActive()
		err := fmt.Errorf("missing magnet URI or valid .torrent file")
		d.failTask(task, err)
		return err
	}

	// Gopeed-style public tracker injection for fast magnet metadata & peer discovery
	t.AddTrackers(DefaultTrackers())

	st := t.Stats()
	hash := t.InfoHash().HexString()
	task.InfoHash = hash
	task.Status = events.StatusDownloading
	task.PeersConnected, task.PeersTotal, task.Seeders = extractPeerMetrics(t)
	dataDir := d.getDataDir()
	if tName := t.Name(); tName != "" && (task.Name == "" || task.Name == "Fetching metadata...") {
		task.Name = tName
		task.Destination = filepath.Join(dataDir, tName)
	}

	d.mu.Lock()
	d.torrents[task.ID] = t
	d.lastRead[task.ID] = st.BytesRead.Int64()
	d.lastWrite[task.ID] = st.BytesWritten.Int64()
	d.lastSample[task.ID] = time.Now()
	d.mu.Unlock()

	snap := *task
	_ = d.repo.UpdateTask(&snap)
	d.eventBus.Publish(events.Event{Type: events.EventTaskUpdated, Task: &snap})

	go d.monitorTorrent(taskCtx, task, t, doneCh)
	return nil
}

// Pause suspends data download for torrent.
func (d *Downloader) Pause(ctx context.Context, task *events.Task) error {
	d.mu.Lock()
	cancel, exists := d.active[task.ID]
	t := d.torrents[task.ID]
	doneCh := d.done[task.ID]
	if exists {
		cancel()
		delete(d.active, task.ID)
	}
	d.mu.Unlock()

	if doneCh != nil {
		select {
		case <-doneCh:
		case <-time.After(2 * time.Second):
		}
	}

	if t != nil {
		t.DisallowDataDownload()
		t.DisallowDataUpload()
	}

	task.Status = events.StatusPaused
	task.SpeedDL = 0
	task.SpeedUL = 0
	task.ETA = 0
	snap := *task
	_ = d.repo.UpdateTask(&snap)
	d.eventBus.Publish(events.Event{Type: events.EventTaskPaused, Task: &snap})
	return nil
}

// Resume enables data transfer for torrent task.
func (d *Downloader) Resume(ctx context.Context, task *events.Task) error {
	task.Status = events.StatusResuming
	snap := *task
	_ = d.repo.UpdateTask(&snap)
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{Type: events.EventTaskResumed, Task: &snap})
	}
	return d.Start(ctx, task)
}

// dropTorrentWithTimeout stops data transfer and drops a torrent from the client with a hard
// timeout so a stalled peer or uTP socket can never deadlock completion/cancellation paths.
func dropTorrentWithTimeout(t *torrent.Torrent, timeout time.Duration) {
	if t == nil {
		return
	}
	t.DisallowDataDownload()
	t.DisallowDataUpload()

	done := make(chan struct{})
	go func() {
		defer close(done)
		t.Drop()
		<-t.Closed()
	}()

	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case <-done:
	case <-timer.C:
		logger.Warnf("[Torrent] Timed out after %s waiting for torrent drop (%s); continuing asynchronously", timeout, t.Name())
	}
}

// Cancel stops monitoring and drops the torrent from client memory cleanly.
func (d *Downloader) Cancel(ctx context.Context, task *events.Task) error {
	d.mu.Lock()
	if cancel, exists := d.active[task.ID]; exists {
		cancel()
		delete(d.active, task.ID)
	}
	doneCh := d.done[task.ID]
	t := d.torrents[task.ID]
	delete(d.torrents, task.ID)
	delete(d.lastRead, task.ID)
	delete(d.lastWrite, task.ID)
	delete(d.lastSample, task.ID)
	delete(d.completedFiles, task.ID)
	delete(d.sequential, task.ID)
	delete(d.firstLast, task.ID)
	delete(d.filePrio, task.ID)
	d.mu.Unlock()

	if doneCh != nil {
		select {
		case <-doneCh:
		case <-time.After(2 * time.Second):
		}
	}

	// If t is not in d.torrents, search in client torrents by InfoHash or Name
	if cli := d.getClient(); t == nil && cli != nil {
		for _, existing := range cli.Torrents() {
			if (task.InfoHash != "" && strings.EqualFold(existing.InfoHash().HexString(), task.InfoHash)) ||
				(task.Name != "" && existing.Name() == task.Name) {
				t = existing
				break
			}
		}
	}

	if t != nil {
		dropTorrentWithTimeout(t, 3*time.Second)
	}

	return nil
}

// monitorTorrent handles metadata wait, piece verification, and periodic metrics publishing.
func (d *Downloader) monitorTorrent(ctx context.Context, task *events.Task, t *torrent.Torrent, doneCh chan struct{}) {
	defer d.cleanupTorrentMonitor(task.ID, doneCh)
	defer crashguard.RecoverWithCallback("torrent-download", func(r any, _ string) {
		d.failTask(task, fmt.Errorf("torrent monitor panicked: %v", r))
	})

	dataDir := d.getDataDir()
	task.Status = events.StatusDownloading
	initSnap := *task
	_ = d.repo.UpdateTask(&initSnap)
	d.eventBus.Publish(events.Event{Type: events.EventTaskUpdated, Task: &initSnap})

	if !d.waitForTorrentMetadata(ctx, task, t, dataDir) || ctx.Err() != nil {
		return
	}

	d.initTorrentAfterMetadata(task, t, dataDir)
	if ctx.Err() != nil {
		return
	}

	d.applySavedTorrentPriorities(task.ID, t)
	d.runTorrentProgressLoop(ctx, task, t, dataDir)
}

func (d *Downloader) cleanupTorrentMonitor(taskID string, doneCh chan struct{}) {
	d.mu.Lock()
	delete(d.active, taskID)
	if ch, ok := d.done[taskID]; ok && ch == doneCh {
		delete(d.done, taskID)
		close(doneCh)
	}
	d.mu.Unlock()
}

func (d *Downloader) clearTorrentTrackingLocked(taskID string) {
	delete(d.torrents, taskID)
	delete(d.lastRead, taskID)
	delete(d.lastWrite, taskID)
	delete(d.lastSample, taskID)
	delete(d.completedFiles, taskID)
	delete(d.sequential, taskID)
	delete(d.firstLast, taskID)
	delete(d.filePrio, taskID)
}

func (d *Downloader) waitForTorrentMetadata(ctx context.Context, task *events.Task, t *torrent.Torrent, dataDir string) bool {
	// Wait for metadata with a 10-minute timeout so dead magnets cannot permanently starve scheduler slots.
	metaTicker := time.NewTicker(2 * time.Second)
	metaTimeout := time.NewTimer(10 * time.Minute)
	defer metaTicker.Stop()
	defer metaTimeout.Stop()

	lastMetaDBSave := time.Now()
	for {
		select {
		case <-t.GotInfo():
			return true
		case <-ctx.Done():
			return false
		case <-metaTimeout.C:
			d.mu.Lock()
			d.clearTorrentTrackingLocked(task.ID)
			d.mu.Unlock()
			dropTorrentWithTimeout(t, 3*time.Second)
			d.failTask(task, fmt.Errorf("timed out waiting for torrent metadata (no seeders/peers responded)"))
			return false
		case <-metaTicker.C:
			task.Status = events.StatusDownloading
			task.PeersConnected, task.PeersTotal, task.Seeders = extractPeerMetrics(t)
			if tName := t.Name(); tName != "" && (task.Name == "" || task.Name == "Fetching metadata...") {
				task.Name = tName
				task.Destination = filepath.Join(dataDir, tName)
			}
			snap := *task
			if time.Since(lastMetaDBSave) >= 10*time.Second {
				lastMetaDBSave = time.Now()
				_ = d.repo.UpdateTask(&snap)
			}
			d.eventBus.Publish(events.Event{Type: events.EventTaskProgress, Task: &snap})
		}
	}
}

func (d *Downloader) initTorrentAfterMetadata(task *events.Task, t *torrent.Torrent, dataDir string) {
	if t.Info() == nil {
		return
	}
	if realName := t.Name(); realName != "" {
		task.Name = realName
		task.Destination = filepath.Join(dataDir, realName)
	}
	task.Size = t.Length()
	d.saveMetainfo(t)
	metaSnap := *task
	_ = d.repo.UpdateTask(&metaSnap)
	d.eventBus.Publish(events.Event{Type: events.EventTaskUpdated, Task: &metaSnap})

	// If BoltPieceCompletion remembers stale completed pieces after a file was deleted or force-redownloaded,
	// reset piece completion and trigger verification so the torrent actually re-downloads.
	// Skip files with BytesCompleted() == 0 so untouched files in a multi-file torrent don't trigger a full rehash.
	if t.BytesCompleted() <= 0 || d.pieceComp == nil {
		return
	}
	for _, f := range t.Files() {
		if f.Length() <= 0 || f.BytesCompleted() == 0 {
			continue
		}
		fp := resolveTorrentFilePath(dataDir, task.Destination, t, f)
		if stat, err := os.Stat(fp); err != nil || stat.Size() == 0 {
			logger.Infof("[Torrent] Stale piece completion detected for %s (file missing on disk); resetting piece verification", task.Name)
			ih := t.InfoHash()
			for i := 0; i < t.NumPieces(); i++ {
				_ = d.pieceComp.Set(metainfo.PieceKey{InfoHash: ih, Index: i}, g.Some(false))
			}
			t.VerifyData()
			return
		}
	}
}

func (d *Downloader) applySavedTorrentPriorities(taskID string, t *torrent.Torrent) {
	t.AllowDataDownload()
	t.AllowDataUpload()
	t.DownloadAll()

	// Re-apply any saved per-file priorities (e.g. skipped files) after DownloadAll on resume
	d.mu.Lock()
	savedPrio := d.filePrio[taskID]
	d.mu.Unlock()
	if len(savedPrio) > 0 && t.Info() != nil {
		files := t.Files()
		for idx, p := range savedPrio {
			if idx < 0 || idx >= len(files) {
				continue
			}
			switch p {
			case "skip":
				files[idx].SetPriority(torrent.PiecePriorityNone)
			case "high":
				files[idx].SetPriority(torrent.PiecePriorityHigh)
			}
		}
	}
	prioritizeStreamingPieces(t)
}

func (d *Downloader) runTorrentProgressLoop(ctx context.Context, task *events.Task, t *torrent.Torrent, dataDir string) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	lastDBSave := time.Now()
	// Goroutine-local completion tracker avoids per-file mutex locking on every 2s tick
	localCompletedFiles := make(map[string]bool)

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			now := time.Now()
			curFilePrio := d.sampleTorrentProgress(task, t, now)

			// Check full torrent completion BEFORE individual file events so single-file torrents
			// release OS file handles and stop peer/uTP activity before AutoMotion opens the file.
			if task.Downloaded >= task.Size && task.Size > 0 {
				d.completeTorrentDownload(task, t, dataDir)
				return
			}

			d.emitCompletedTorrentFiles(task, t, dataDir, curFilePrio, localCompletedFiles)

			snap := *task
			if time.Since(lastDBSave) >= 10*time.Second {
				lastDBSave = now
				_ = d.repo.UpdateTask(&snap)
			}
			d.eventBus.Publish(events.Event{Type: events.EventTaskProgress, Task: &snap})
		}
	}
}

func (d *Downloader) sampleTorrentProgress(task *events.Task, t *torrent.Torrent, now time.Time) map[int]string {
	stats := t.Stats()

	d.mu.Lock()
	lastRead := d.lastRead[task.ID]
	lastWrite := d.lastWrite[task.ID]
	lastTime := d.lastSample[task.ID]
	curFilePrio := d.filePrio[task.ID]

	deltaSec := now.Sub(lastTime).Seconds()
	if deltaSec <= 0 {
		deltaSec = 1.0
	}
	readDiff := stats.BytesRead.Int64() - lastRead
	writeDiff := stats.BytesWritten.Int64() - lastWrite

	d.lastRead[task.ID] = stats.BytesRead.Int64()
	d.lastWrite[task.ID] = stats.BytesWritten.Int64()
	d.lastSample[task.ID] = now
	d.mu.Unlock()

	wantedTotal, wantedDone := calcWantedTorrentProgress(t, curFilePrio)
	if wantedTotal > 0 {
		task.Size = wantedTotal
		task.Downloaded = wantedDone
	} else {
		task.Downloaded = t.BytesCompleted()
	}
	task.Uploaded = stats.BytesWritten.Int64()
	task.SpeedDL = int64(float64(readDiff) / deltaSec)
	task.SpeedUL = int64(float64(writeDiff) / deltaSec)
	task.PeersConnected, task.PeersTotal, task.Seeders = extractPeerMetrics(t)

	if task.Size > 0 {
		task.Progress = float64(task.Downloaded) / float64(task.Size)
		if task.Progress > 1.0 {
			task.Progress = 1.0
		}
		if task.SpeedDL > 0 && task.Size > task.Downloaded {
			task.ETA = (task.Size - task.Downloaded) / task.SpeedDL
		} else {
			task.ETA = -1
		}
	}
	return curFilePrio
}

func (d *Downloader) completeTorrentDownload(task *events.Task, t *torrent.Torrent, dataDir string) {
	if t.Info() != nil {
		if realName := t.Name(); realName != "" {
			task.Name = realName
			task.Destination = filepath.Join(dataDir, realName)
		}
	}
	task.Status = events.StatusCompleted
	task.Progress = 1.0
	task.SpeedDL = 0
	task.SpeedUL = 0
	task.ETA = 0

	// Remove from active tracking and drop torrent BEFORE publishing EventTaskCompleted
	// so Windows releases all file handles and stops peer/tracker loops before AutoMotion starts.
	d.mu.Lock()
	delete(d.active, task.ID)
	d.clearTorrentTrackingLocked(task.ID)
	d.mu.Unlock()

	dropTorrentWithTimeout(t, 3*time.Second)

	snap := *task
	_ = d.repo.UpdateTask(&snap)
	d.eventBus.Publish(events.Event{Type: events.EventTaskCompleted, Task: &snap})
	logger.Infof("[Torrent] Download completed & disk handles released for: %s", task.Name)
}

func (d *Downloader) emitCompletedTorrentFiles(
	task *events.Task,
	t *torrent.Torrent,
	dataDir string,
	curFilePrio map[int]string,
	localCompletedFiles map[string]bool,
) {
	// Instant start upload if an individual file completes while other files in a multi-file torrent still download.
	// Defer when DeleteAfterUpload is true so boundary pieces shared with active sibling files aren't deleted mid-torrent.
	if t.Info() == nil || task.DeleteAfterUpload {
		return
	}
	for idx, f := range t.Files() {
		if curFilePrio[idx] == "skip" {
			continue
		}
		fKey := f.Path()
		if localCompletedFiles[fKey] || !isTorrentFileComplete(f) {
			continue
		}
		filePath := resolveTorrentFilePath(dataDir, task.Destination, t, f)
		if stat, err := os.Stat(filePath); err == nil && !stat.IsDir() && stat.Size() > 0 {
			localCompletedFiles[fKey] = true
			logger.Infof("[Torrent] Single file download completed: %s (Size: %d, Path: %s)", f.DisplayPath(), stat.Size(), filePath)
			snap := *task
			d.eventBus.Publish(events.Event{
				Type:     events.EventFileCompleted,
				Task:     &snap,
				FilePath: filePath,
			})
		}
	}
}

// calcWantedTorrentProgress returns total and completed bytes across non-skipped files so skipping a file
// in a multi-file torrent still allows clean completion and handle release.
func calcWantedTorrentProgress(t *torrent.Torrent, prioMap map[int]string) (total int64, done int64) {
	if t == nil || t.Info() == nil || len(prioMap) == 0 {
		return 0, 0
	}
	hasSkip := false
	for _, p := range prioMap {
		if p == "skip" {
			hasSkip = true
			break
		}
	}
	if !hasSkip {
		return 0, 0
	}
	for idx, f := range t.Files() {
		if prioMap[idx] == "skip" {
			continue
		}
		total += f.Length()
		done += f.BytesCompleted()
	}
	return total, done
}

// isTorrentFileComplete checks if all bytes and pieces of an individual file in a torrent are downloaded and verified.
func isTorrentFileComplete(f *torrent.File) bool {
	if f == nil || f.Length() <= 0 {
		return false
	}
	if f.BytesCompleted() < f.Length() {
		return false
	}
	states := f.State()
	if len(states) == 0 {
		return false
	}
	for _, s := range states {
		if !s.Complete {
			return false
		}
	}
	return true
}

// resolveTorrentFilePath finds the actual absolute on-disk path of a torrent file.
func resolveTorrentFilePath(dataDir, taskDest string, t *torrent.Torrent, f *torrent.File) string {
	candidates := []string{}
	if f != nil {
		if p := f.Path(); p != "" {
			candidates = append(candidates, filepath.Join(dataDir, filepath.FromSlash(p)))
			if taskDest != "" {
				candidates = append(candidates, filepath.Join(taskDest, filepath.FromSlash(p)))
			}
		}
		if dp := f.DisplayPath(); dp != "" {
			if taskDest != "" {
				candidates = append(candidates, filepath.Join(taskDest, filepath.FromSlash(dp)))
			}
			if t != nil && t.Name() != "" {
				candidates = append(candidates, filepath.Join(dataDir, t.Name(), filepath.FromSlash(dp)))
			}
			candidates = append(candidates, filepath.Join(dataDir, filepath.FromSlash(dp)))
		}
	}
	for _, c := range candidates {
		if st, err := os.Stat(c); err == nil && !st.IsDir() {
			return c
		}
	}
	if len(candidates) > 0 {
		return candidates[0]
	}
	return ""
}

func (d *Downloader) saveMetainfo(t *torrent.Torrent) {
	if t == nil || t.Info() == nil {
		return
	}
	torrentsDir := filepath.Join(d.dataDir, "session_torrents")
	if err := os.MkdirAll(torrentsDir, 0755); err != nil {
		logger.Errorf("[Torrent] Downloader.saveMetainfo: os.MkdirAll failed: %v", err)
		return
	}
	torrentPath := filepath.Join(torrentsDir, t.InfoHash().HexString()+".torrent")
	if f, err := os.Create(torrentPath); err == nil {
		mi := t.Metainfo()
		_ = mi.Write(f)
		_ = f.Close()
	}
}

func (d *Downloader) failTask(task *events.Task, err error) {
	if errors.Is(err, context.Canceled) {
		logger.Infof("[Download] Torrent download canceled by user: %s", task.Name)
		if task.Status != events.StatusPaused {
			task.Status = events.StatusCancelled
		}
		task.Error = ""
		task.SpeedDL = 0
		task.SpeedUL = 0
		task.ETA = 0
		_ = d.repo.SaveTask(task)
		d.eventBus.Publish(events.Event{Type: events.EventTaskPaused, Task: task})
		return
	}
	logger.Errorf("Torrent task %s failed: %v", task.ID, err)
	task.Status = events.StatusFailed
	task.Error = err.Error()
	task.SpeedDL = 0
	task.SpeedUL = 0
	task.ETA = 0
	_ = d.repo.SaveTask(task)
	d.eventBus.Publish(events.Event{Type: events.EventTaskFailed, Task: task, Error: err.Error()})
}

func sanitizeMagnet(magnetURI string) string {
	m := strings.TrimSpace(magnetURI)
	m = strings.ReplaceAll(m, "\r", "")
	m = strings.ReplaceAll(m, "\n", "")
	m = strings.ReplaceAll(m, "\\u0026", "&")
	m = strings.ReplaceAll(m, "&amp;", "&")
	if strings.HasPrefix(strings.ToLower(m), "magnet:?") {
		rest := strings.TrimSpace(m[8:])
		m = "magnet:?" + rest
	}
	// Strip broken trailing incomplete tracker parameters, e.g. &tr=udp:/ or &tr=
	for strings.HasSuffix(m, "&") || strings.HasSuffix(m, "&tr=") || strings.HasSuffix(m, "&tr=udp:/") || strings.HasSuffix(m, "&tr=udp:") || strings.HasSuffix(m, "&tr=http:/") || strings.HasSuffix(m, "&tr=http:") {
		if idx := strings.LastIndex(m, "&"); idx != -1 {
			m = m[:idx]
		} else {
			break
		}
	}
	return m
}

// PopulateLiveStats enriches a Task with live peer/seeder counts if it is currently tracked by the torrent client.
func (d *Downloader) PopulateLiveStats(task *events.Task) {
	if task == nil || task.Engine != events.EngineTypeTorrent {
		return
	}
	d.mu.Lock()
	t := d.torrents[task.ID]
	d.mu.Unlock()

	if cli := d.getClient(); t == nil && task.InfoHash != "" && cli != nil {
		for _, candidate := range cli.Torrents() {
			if strings.EqualFold(candidate.InfoHash().HexString(), task.InfoHash) {
				t = candidate
				break
			}
		}
	}
	if t != nil {
		pc, pt, sd := extractPeerMetrics(t)
		if pc > 0 || pt > 0 || sd > 0 {
			task.PeersConnected = pc
			task.PeersTotal = pt
			task.Seeders = sd
		}
	}
}

func extractPeerMetrics(t *torrent.Torrent) (peersConnected, peersTotal, seeders int) {
	if t == nil {
		return 0, 0, 0
	}
	st := t.Stats()
	conns := t.PeerConns()

	peersConnected = st.ActivePeers
	if len(conns) > peersConnected {
		peersConnected = len(conns)
	}

	peersTotal = st.TotalPeers
	discovered := peersConnected + st.PendingPeers + st.HalfOpenPeers
	if discovered > peersTotal {
		peersTotal = discovered
	}

	seeders = st.ConnectedSeeders
	if seeders == 0 && len(conns) > 0 {
		numPieces := 0
		if t.Info() != nil {
			numPieces = t.NumPieces()
		}
		for _, pc := range conns {
			if numPieces > 0 && int(pc.PeerPieces().GetCardinality()) >= numPieces {
				seeders++
			}
		}
	}
	return peersConnected, peersTotal, seeders
}

// prioritizeStreamingPieces boosts priority of the first and last pieces of video files
// so MP4/MKV headers (moov atom) download first (Gopeed / streaming torrent optimization).
func prioritizeStreamingPieces(t *torrent.Torrent) {
	if t == nil || t.Info() == nil {
		return
	}
	numPieces := t.NumPieces()
	if numPieces <= 0 {
		return
	}
	headCount := 4
	if numPieces < headCount {
		headCount = numPieces
	}
	for i := 0; i < headCount; i++ {
		t.Piece(i).SetPriority(torrent.PiecePriorityNext)
	}
	if numPieces > 2 {
		t.Piece(numPieces - 1).SetPriority(torrent.PiecePriorityHigh)
	}
}

func (d *Downloader) resolveTorrent(taskID, infoHash string) *torrent.Torrent {
	d.mu.Lock()
	t := d.torrents[taskID]
	d.mu.Unlock()

	if cli := d.getClient(); t == nil && infoHash != "" && cli != nil {
		for _, candidate := range cli.Torrents() {
			if strings.EqualFold(candidate.InfoHash().HexString(), infoHash) {
				t = candidate
				break
			}
		}
	}
	return t
}

// GetTorrentDetails returns files, connected peers, trackers, and piece telemetry for a torrent task.
func (d *Downloader) GetTorrentDetails(taskID, infoHash string) map[string]any {
	t := d.resolveTorrent(taskID, infoHash)

	d.mu.Lock()
	seq := d.sequential[taskID]
	fl, flSet := d.firstLast[taskID]
	if !flSet {
		fl = true // default streaming head/tail priority
	}
	fPrios := make(map[int]string)
	for k, v := range d.filePrio[taskID] {
		fPrios[k] = v
	}
	d.mu.Unlock()

	var filesOut []map[string]any
	var peersOut []map[string]any
	numPieces := 0
	var pieceLength int64 = 0

	if t != nil {
		if info := t.Info(); info != nil {
			numPieces = t.NumPieces()
			pieceLength = info.PieceLength
			for i, f := range t.Files() {
				length := f.Length()
				completed := f.BytesCompleted()
				prog := 0.0
				if length > 0 {
					prog = (float64(completed) / float64(length)) * 100.0
				}
				prio := fPrios[i]
				if prio == "" {
					prio = "normal"
				}
				filesOut = append(filesOut, map[string]any{
					"index":     i,
					"name":      f.DisplayPath(),
					"size":      length,
					"completed": completed,
					"progress":  prog,
					"priority":  prio,
				})
			}
		}

		for _, pc := range t.PeerConns() {
			peerProg := 0.0
			isSeeder := false
			if numPieces > 0 {
				have := int(pc.PeerPieces().GetCardinality())
				peerProg = (float64(have) / float64(numPieces)) * 100.0
				if peerProg > 100 {
					peerProg = 100
				}
				if have >= numPieces {
					isSeeder = true
				}
			}
			clientName := ""
			if s, ok := pc.PeerClientName.Load().(string); ok {
				clientName = strings.TrimSpace(s)
			}
			if clientName == "" {
				clientName = "BitTorrent Peer"
			}
			peersOut = append(peersOut, map[string]any{
				"ip":       pc.RemoteAddr.String(),
				"client":   clientName,
				"progress": peerProg,
				"isSeeder": isSeeder,
			})
		}
	}

	if filesOut == nil {
		filesOut = []map[string]any{}
	}
	if peersOut == nil {
		peersOut = []map[string]any{}
	}

	return map[string]any{
		"files":             filesOut,
		"peers":             peersOut,
		"trackers":          FlatTrackers(),
		"numPieces":         numPieces,
		"pieceLength":       pieceLength,
		"sequential":        seq,
		"firstLastPriority": fl,
	}
}

// SetFilePriority sets per-file download priority ("skip", "normal", "high").
func (d *Downloader) SetFilePriority(taskID, infoHash string, fileIndex int, priority string) error {
	t := d.resolveTorrent(taskID, infoHash)
	if t == nil || t.Info() == nil {
		return fmt.Errorf("torrent metadata not ready yet")
	}

	files := t.Files()
	if fileIndex < 0 || fileIndex >= len(files) {
		return fmt.Errorf("invalid file index %d", fileIndex)
	}

	prioLower := strings.ToLower(strings.TrimSpace(priority))
	var btPrio torrent.PiecePriority
	switch prioLower {
	case "skip", "none", "0":
		btPrio = torrent.PiecePriorityNone
		prioLower = "skip"
	case "high", "max", "2":
		btPrio = torrent.PiecePriorityHigh
		prioLower = "high"
	default:
		btPrio = torrent.PiecePriorityNormal
		prioLower = "normal"
	}

	files[fileIndex].SetPriority(btPrio)

	d.mu.Lock()
	if d.filePrio[taskID] == nil {
		d.filePrio[taskID] = make(map[int]string)
	}
	d.filePrio[taskID][fileIndex] = prioLower
	d.mu.Unlock()

	return nil
}

// PerformAction executes torrent actions: recheck, reannounce, toggle_sequential, toggle_first_last, add_trackers.
func (d *Downloader) PerformAction(taskID, infoHash, action string, trackers []string) error {
	t := d.resolveTorrent(taskID, infoHash)

	switch strings.ToLower(strings.TrimSpace(action)) {
	case "recheck":
		if t == nil || t.Info() == nil {
			return fmt.Errorf("torrent metadata not available to verify")
		}
		t.VerifyData()
		return nil

	case "reannounce":
		if t != nil {
			t.AddTrackers(DefaultTrackers())
		}
		return nil

	case "toggle_sequential":
		d.mu.Lock()
		nextSeq := !d.sequential[taskID]
		d.sequential[taskID] = nextSeq
		d.mu.Unlock()

		if t != nil && t.Info() != nil {
			numPieces := t.NumPieces()
			for i := 0; i < numPieces; i++ {
				if nextSeq && i < 16 {
					t.Piece(i).SetPriority(torrent.PiecePriorityNext)
				} else {
					t.Piece(i).SetPriority(torrent.PiecePriorityNormal)
				}
			}
		}
		return nil

	case "toggle_first_last":
		d.mu.Lock()
		curr, ok := d.firstLast[taskID]
		if !ok {
			curr = true
		}
		nextFL := !curr
		d.firstLast[taskID] = nextFL
		d.mu.Unlock()

		if t != nil && t.Info() != nil {
			if nextFL {
				prioritizeStreamingPieces(t)
			} else {
				for i := 0; i < t.NumPieces(); i++ {
					t.Piece(i).SetPriority(torrent.PiecePriorityNormal)
				}
			}
		}
		return nil

	case "add_trackers":
		var clean []string
		for _, tr := range trackers {
			tr = strings.TrimSpace(tr)
			if tr != "" {
				clean = append(clean, tr)
			}
		}
		if len(clean) > 0 {
			AddCustomTrackers(clean)
			if t != nil {
				t.AddTrackers([][]string{clean})
			}
		}
		return nil

	default:
		return fmt.Errorf("unsupported torrent action: %s", action)
	}
}
