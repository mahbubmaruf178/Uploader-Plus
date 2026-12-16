package http

import (
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"uploaderplus/internal/bandwidth"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/events"
	"uploaderplus/internal/persistence"
	"uploaderplus/internal/storage"
	"uploaderplus/pkg/logger"
)

const (
	DefaultSegmentsPerDownload = 8
	MaxSegmentsPerDownload     = 32
	MinSegmentSize             = 512 * 1024  // 512 KB initial segment threshold
	MinSplitSize               = 1024 * 1024 // 1 MB minimum remaining size for Gopeed-style dynamic chunk split
	ChunkBufferSize            = 64 * 1024   // 64 KB high-throughput read buffer
	DefaultUserAgent           = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
	MaxRetries                 = 5
	InitialBackoff             = 1 * time.Second
	MaxBackoff                 = 30 * time.Second
)

var chunkBufPool = sync.Pool{
	New: func() any {
		b := make([]byte, ChunkBufferSize)
		return &b
	},
}

// ResolveResult holds Gopeed-style pre-download HTTP resource inspection metadata
// and optional yt-dlp style adult video extractor metadata.
type ResolveResult struct {
	Name          string            `json:"name"`
	Size          int64             `json:"size"`
	SupportsRange bool              `json:"supportsRange"`
	ContentType   string            `json:"contentType"`
	FinalURL      string            `json:"finalUrl"`
	Extractor     string            `json:"extractor,omitempty"`
	Title         string            `json:"title,omitempty"`
	Thumbnail     string            `json:"thumbnail,omitempty"`
	Duration      int               `json:"duration,omitempty"`
	Formats       []ExtractedFormat `json:"formats,omitempty"`
	PlaylistURLs  []string          `json:"playlistUrls,omitempty"`
	Headers       map[string]string `json:"headers,omitempty"`
	IsHLS         bool              `json:"isHls,omitempty"`
}

// Downloader implements Gopeed-inspired HTTP/HTTPS multi-connection segmented downloads
// with dynamic work-stealing chunk splitting ("help split"), RFC 6266 Content-Disposition
// filename detection, custom headers, and durable SQLite range resume.
type Downloader struct {
	repo       *persistence.Repository
	eventBus   *events.Bus
	limiter    *bandwidth.Limiter
	httpClient *http.Client

	mu       sync.Mutex
	active   map[string]context.CancelFunc
	writers  map[string]*storage.FileWriter
	taskSegs map[string][]*events.HTTPSegment
	done     map[string]chan struct{}
}

// NewDownloader creates an HTTP Downloader engine instance.
func NewDownloader(repo *persistence.Repository, bus *events.Bus, limiter *bandwidth.Limiter) *Downloader {
	transport := &http.Transport{
		MaxIdleConns:          200,
		MaxIdleConnsPerHost:   32,
		IdleConnTimeout:       90 * time.Second,
		TLSHandshakeTimeout:   15 * time.Second,
		ExpectContinueTimeout: 2 * time.Second,
		WriteBufferSize:       64 * 1024,
		ReadBufferSize:        64 * 1024,
	}

	return &Downloader{
		repo:     repo,
		eventBus: bus,
		limiter:  limiter,
		httpClient: &http.Client{
			Transport: transport,
			Timeout:   0, // Long-lived streaming responses
		},
		active:   make(map[string]context.CancelFunc),
		writers:  make(map[string]*storage.FileWriter),
		taskSegs: make(map[string][]*events.HTTPSegment),
		done:     make(map[string]chan struct{}),
	}
}

// ID returns EngineTypeHTTP identifier.
func (d *Downloader) ID() events.EngineType {
	return events.EngineTypeHTTP
}

// GetActiveSegments returns a snapshot of segments for a task (live in-memory or from SQLite).
func (d *Downloader) GetActiveSegments(taskID string) []events.HTTPSegment {
	d.mu.Lock()
	ptrs, ok := d.taskSegs[taskID]
	if ok && len(ptrs) > 0 {
		out := make([]events.HTTPSegment, len(ptrs))
		for i, p := range ptrs {
			out[i] = events.HTTPSegment{
				ID:            p.ID,
				TaskID:        p.TaskID,
				Index:         p.Index,
				StartOffset:   p.StartOffset,
				EndOffset:     atomic.LoadInt64(&p.EndOffset),
				CurrentOffset: atomic.LoadInt64(&p.CurrentOffset),
				Completed:     p.Completed,
				RetryCount:    p.RetryCount,
			}
		}
		d.mu.Unlock()
		return out
	}
	d.mu.Unlock()

	if d.repo != nil {
		if segs, err := d.repo.GetSegments(taskID); err == nil {
			return segs
		}
	}
	return nil
}

// Resolve inspects an HTTP URL and returns resolved filename, size, range capability, and MIME type.
// If the URL belongs to Pornhub or another supported adult video site, it runs the native yt-dlp
// style extractor to resolve direct MP4/HLS streams, video title, thumbnail, and quality options.
func (d *Downloader) Resolve(ctx context.Context, urlStr string, headers map[string]string) (*ResolveResult, error) {
	probeCtx, cancel := context.WithTimeout(ctx, 35*time.Second)
	defer cancel()

	if IsSupportedVideoSiteURL(urlStr) {
		res, err := d.resolveVideoSiteURL(probeCtx, urlStr, headers)
		if err == nil && res != nil {
			return res, nil
		}
		logger.Warnf("[Extractor] Direct video site extraction failed for %s: %v", urlStr, err)
	}

	meta, err := d.probeHTTPMeta(probeCtx, urlStr, headers)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.Resolve: d.probeHTTPMeta failed: %v", err)
		return nil, err
	}

	// If server returned text/html for an unrecognized video page, attempt generic video extraction
	if strings.Contains(strings.ToLower(meta.ContentType), "text/html") {
		if res, exErr := d.resolveVideoSiteURL(probeCtx, urlStr, headers); exErr == nil && res != nil {
			return res, nil
		}
	}

	if isHLSURLOrContentType(meta.FinalURL, meta.ContentType) {
		meta.IsHLS = true
		meta.ContentType = "application/vnd.apple.mpegurl"
		if strings.EqualFold(filepath.Ext(meta.Name), ".m3u8") || filepath.Ext(meta.Name) == "" {
			base := strings.TrimSuffix(meta.Name, filepath.Ext(meta.Name))
			if base == "" {
				base = "video"
			}
			meta.Name = base + ".mp4"
		}
	}

	return meta, nil
}

func (d *Downloader) resolveVideoSiteURL(ctx context.Context, urlStr string, headers map[string]string) (*ResolveResult, error) {
	extracted, err := ExtractVideoInfo(ctx, urlStr, headers)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.resolveVideoSiteURL: ExtractVideoInfo failed: %v", err)
		return nil, err
	}

	if len(extracted.PlaylistURLs) > 0 && extracted.BestFormat.URL == "" {
		return &ResolveResult{
			Name:         extracted.Title,
			Extractor:    extracted.Extractor,
			Title:        extracted.Title,
			PlaylistURLs: extracted.PlaylistURLs,
			FinalURL:     urlStr,
		}, nil
	}

	if extracted.BestFormat.URL == "" {
		return nil, fmt.Errorf("no playable video formats extracted")
	}

	best := extracted.BestFormat
	mergedHeaders := make(map[string]string)
	for k, v := range headers {
		mergedHeaders[k] = v
	}
	for k, v := range best.Headers {
		mergedHeaders[k] = v
	}

	isHLS := best.Protocol == "m3u8_native" || isHLSURLOrContentType(best.URL, "")
	var size int64
	var supportsRange bool
	contentType := "video/mp4"

	if !isHLS {
		if streamMeta, pErr := d.probeHTTPMeta(ctx, best.URL, mergedHeaders); pErr == nil && streamMeta != nil {
			size = streamMeta.Size
			supportsRange = streamMeta.SupportsRange
			if streamMeta.ContentType != "" {
				contentType = streamMeta.ContentType
			}
		}
	} else {
		contentType = "application/vnd.apple.mpegurl"
	}

	return &ResolveResult{
		Name:          extracted.Filename,
		Size:          size,
		SupportsRange: supportsRange,
		ContentType:   contentType,
		FinalURL:      best.URL,
		Extractor:     extracted.Extractor,
		Title:         extracted.Title,
		Thumbnail:     extracted.Thumbnail,
		Duration:      extracted.Duration,
		Formats:       extracted.Formats,
		Headers:       mergedHeaders,
		IsHLS:         isHLS,
	}, nil
}

// Start initiates or resumes a segmented HTTP download.
func (d *Downloader) Start(ctx context.Context, task *events.Task) error {
	d.mu.Lock()
	if _, exists := d.active[task.ID]; exists {
		d.mu.Unlock()
		return fmt.Errorf("http task %s is already active", task.ID)
	}

	taskCtx, cancel := context.WithCancel(ctx)
	d.active[task.ID] = cancel
	writer := storage.NewFileWriter(task.Destination)
	d.writers[task.ID] = writer
	doneCh := make(chan struct{})
	d.done[task.ID] = doneCh
	d.mu.Unlock()

	go func() {
		defer crashguard.RecoverWithCallback("http-download", func(r any, reportPath string) {
			d.failTask(task, fmt.Errorf("download worker panicked: %v", r))
		})
		d.runDownload(taskCtx, task, writer, doneCh)
	}()
	return nil
}

// Pause suspends active segment workers and saves current durable progress to database.
func (d *Downloader) Pause(ctx context.Context, task *events.Task) error {
	d.mu.Lock()
	cancel, exists := d.active[task.ID]
	if exists {
		cancel()
		delete(d.active, task.ID)
	}
	writer := d.writers[task.ID]
	delete(d.writers, task.ID)
	segs := d.snapshotSegmentsLocked(task.ID)
	doneCh := d.done[task.ID]
	d.mu.Unlock()

	if doneCh != nil {
		select {
		case <-doneCh:
		case <-time.After(2 * time.Second):
		}
	}

	if len(segs) > 0 && d.repo != nil {
		_ = d.repo.SaveSegments(segs)
	}

	if writer != nil {
		_ = writer.Sync()
		_ = writer.Close()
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

// Resume continues download execution for paused task.
func (d *Downloader) Resume(ctx context.Context, task *events.Task) error {
	task.Status = events.StatusResuming
	snap := *task
	_ = d.repo.UpdateTask(&snap)
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{Type: events.EventTaskResumed, Task: &snap})
	}
	return d.Start(ctx, task)
}

// Cancel stops active workers and removes ONLY temporary .part storage, preserving any completed final file.
func (d *Downloader) Cancel(ctx context.Context, task *events.Task) error {
	d.mu.Lock()
	cancel, exists := d.active[task.ID]
	if exists {
		cancel()
		delete(d.active, task.ID)
	}
	writer := d.writers[task.ID]
	delete(d.writers, task.ID)
	delete(d.taskSegs, task.ID)
	doneCh := d.done[task.ID]
	d.mu.Unlock()

	if doneCh != nil {
		select {
		case <-doneCh:
		case <-time.After(2 * time.Second):
		}
	}

	if writer != nil {
		writer.CleanupPart()
	} else if task.Destination != "" {
		storage.NewFileWriter(task.Destination).CleanupPart()
	}

	return nil
}

// Close gracefully cancels all active HTTP downloads and waits briefly for writers to close cleanly.
func (d *Downloader) Close() {
	d.mu.Lock()
	cancels := make([]context.CancelFunc, 0, len(d.active))
	for id, c := range d.active {
		cancels = append(cancels, c)
		delete(d.active, id)
	}
	doneChans := make([]chan struct{}, 0, len(d.done))
	for _, ch := range d.done {
		doneChans = append(doneChans, ch)
	}
	d.mu.Unlock()

	for _, c := range cancels {
		c()
	}
	deadline := time.NewTimer(2 * time.Second)
	defer deadline.Stop()
	for _, ch := range doneChans {
		select {
		case <-ch:
		case <-deadline.C:
			return
		}
	}
}

func (d *Downloader) snapshotSegmentsLocked(taskID string) []events.HTTPSegment {
	ptrs := d.taskSegs[taskID]
	if len(ptrs) == 0 {
		return nil
	}
	out := make([]events.HTTPSegment, len(ptrs))
	for i, p := range ptrs {
		out[i] = events.HTTPSegment{
			ID:            p.ID,
			TaskID:        p.TaskID,
			Index:         p.Index,
			StartOffset:   p.StartOffset,
			EndOffset:     atomic.LoadInt64(&p.EndOffset),
			CurrentOffset: atomic.LoadInt64(&p.CurrentOffset),
			Completed:     p.Completed,
			RetryCount:    p.RetryCount,
		}
	}
	return out
}

// runDownload executes metadata inspection, segment calculation, parallel range downloads,
// and Gopeed-style dynamic work-stealing chunk splitting.
func (d *Downloader) runDownload(ctx context.Context, task *events.Task, writer *storage.FileWriter, doneCh chan struct{}) {
	defer func() {
		d.cleanupDownloadState(task.ID, writer, doneCh)
	}()

	task.Status = events.StatusDownloading
	startSnap := *task
	_ = d.repo.UpdateTask(&startSnap)
	d.eventBus.Publish(events.Event{Type: events.EventTaskUpdated, Task: &startSnap})

	meta, handled := d.resolveDownloadTarget(ctx, task, &writer)
	if handled {
		return
	}

	segPtrs, err := d.prepareDownloadStorage(task, meta, &writer)
	if err != nil {
		d.failTask(task, err)
		return
	}

	if err := d.runSegmentWorkers(ctx, task, segPtrs, writer, meta.SupportsRange); err != nil {
		if ctx.Err() != nil {
			return
		}
		d.failTask(task, err)
		return
	}
	if ctx.Err() != nil {
		return
	}

	d.finalizeDownloadTask(task, writer)
}

func (d *Downloader) cleanupDownloadState(taskID string, writer *storage.FileWriter, doneCh chan struct{}) {
	d.mu.Lock()
	if ch, ok := d.done[taskID]; !ok || ch == doneCh {
		delete(d.active, taskID)
		delete(d.writers, taskID)
		delete(d.done, taskID)
		delete(d.taskSegs, taskID)
	}
	d.mu.Unlock()

	if doneCh != nil {
		select {
		case <-doneCh:
		default:
			close(doneCh)
		}
	}
	if writer != nil {
		_ = writer.Close()
	}
}

func (d *Downloader) resolveDownloadTarget(ctx context.Context, task *events.Task, writerPtr **storage.FileWriter) (*ResolveResult, bool) {
	if IsSupportedVideoSiteURL(task.URL) {
		extracted, exErr := ExtractVideoInfo(ctx, task.URL, task.Headers)
		if exErr != nil {
			if ctx.Err() == nil {
				logger.Errorf("[Downloader] Downloader.runDownload: ExtractVideoInfo failed: %v", exErr)
				d.failTask(task, fmt.Errorf("video extractor failed: %w", exErr))
			}
			return nil, true
		}
		if extracted == nil || extracted.BestFormat.URL == "" {
			d.failTask(task, fmt.Errorf("video extractor found no playable stream for %s", task.URL))
			return nil, true
		}
		d.applyExtractedVideoToTask(task, extracted, writerPtr)
	}

	if isHLSURLOrContentType(task.URL, "") {
		d.downloadHLSStream(ctx, task)
		return nil, true
	}

	meta, err := d.probeHTTPMeta(ctx, task.URL, task.Headers)
	if err != nil {
		if ctx.Err() == nil {
			logger.Errorf("[Downloader] Downloader.runDownload: d.probeHTTPMeta failed: %v", err)
			d.failTask(task, fmt.Errorf("failed to probe HTTP headers: %w", err))
		}
		return nil, true
	}

	if strings.Contains(strings.ToLower(meta.ContentType), "text/html") {
		if extracted, exErr := ExtractVideoInfo(ctx, task.URL, task.Headers); exErr == nil && extracted != nil && extracted.BestFormat.URL != "" {
			d.applyExtractedVideoToTask(task, extracted, writerPtr)
			if isHLSURLOrContentType(task.URL, "") {
				d.downloadHLSStream(ctx, task)
				return nil, true
			}
			if newMeta, mErr := d.probeHTTPMeta(ctx, task.URL, task.Headers); mErr == nil {
				meta = newMeta
			}
		}
	}

	if isHLSURLOrContentType(task.URL, meta.ContentType) || isHLSURLOrContentType(meta.FinalURL, meta.ContentType) {
		d.downloadHLSStream(ctx, task)
		return nil, true
	}
	return meta, false
}

func (d *Downloader) prepareDownloadStorage(task *events.Task, meta *ResolveResult, writerPtr **storage.FileWriter) ([]*events.HTTPSegment, error) {
	if meta.Size > 0 {
		atomic.StoreInt64(&task.Size, meta.Size)
	}
	task.AcceptRange = meta.SupportsRange

	d.maybeUpdateTaskDestination(task, meta.Name, writerPtr)

	// Check whether a valid .part file exists BEFORE opening/preallocating so missing/mismatched
	// .part files never resume from stale SQLite segment offsets into a zero-filled file.
	partPath := task.Destination + ".part"
	partStat, partStatErr := os.Stat(partPath)
	partValidForResume := partStatErr == nil && !partStat.IsDir() && partStat.Size() > 0 &&
		(task.Size <= 0 || partStat.Size() == task.Size)

	writer := *writerPtr
	if err := writer.Open(); err != nil {
		logger.Errorf("[Downloader] Downloader.runDownload: writer.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open storage: %w", err)
	}
	if task.Size > 0 {
		_ = writer.Preallocate(task.Size)
	}

	dbSegments := d.loadOrInitSegments(task, meta.SupportsRange, partValidForResume)
	segPtrs := make([]*events.HTTPSegment, len(dbSegments))
	var totalDownloadedBytes int64
	for i := range dbSegments {
		s := dbSegments[i]
		segPtrs[i] = &s
		if s.CurrentOffset > s.StartOffset {
			totalDownloadedBytes += (s.CurrentOffset - s.StartOffset)
		}
	}

	d.mu.Lock()
	d.taskSegs[task.ID] = segPtrs
	d.mu.Unlock()
	atomic.StoreInt64(&task.Downloaded, totalDownloadedBytes)
	return segPtrs, nil
}

func (d *Downloader) maybeUpdateTaskDestination(task *events.Task, metaName string, writerPtr **storage.FileWriter) {
	ext := filepath.Ext(task.Name)
	needsRename := metaName != "" && (strings.HasPrefix(task.Name, "download_") || ext == "" || strings.EqualFold(ext, ".php") || strings.EqualFold(ext, ".html"))
	if !needsRename {
		return
	}
	oldDestDir := filepath.Dir(task.Destination)
	task.Name = metaName
	task.Destination = filepath.Join(oldDestDir, metaName)
	newWriter := storage.NewFileWriter(task.Destination)
	*writerPtr = newWriter
	d.mu.Lock()
	d.writers[task.ID] = newWriter
	d.mu.Unlock()
	renameSnap := *task
	_ = d.repo.UpdateTask(&renameSnap)
}

func (d *Downloader) loadOrInitSegments(task *events.Task, supportsRange, partValidForResume bool) []events.HTTPSegment {
	var dbSegments []events.HTTPSegment
	var err error
	if partValidForResume {
		dbSegments, err = d.repo.GetSegments(task.ID)
	} else {
		_ = d.repo.DeleteSegments(task.ID)
	}
	if err == nil && len(dbSegments) > 0 {
		return dbSegments
	}

	numConns := task.Connections
	if numConns <= 0 {
		numConns = DefaultSegmentsPerDownload
	}
	if numConns > MaxSegmentsPerDownload {
		numConns = MaxSegmentsPerDownload
	}
	task.Connections = numConns
	dbSegments = d.createSegments(task.ID, task.Size, supportsRange, numConns)
	_ = d.repo.SaveSegments(dbSegments)
	return dbSegments
}

func (d *Downloader) runSegmentWorkers(ctx context.Context, task *events.Task, segPtrs []*events.HTTPSegment, writer *storage.FileWriter, supportsRange bool) error {
	var wg sync.WaitGroup
	errChan := make(chan error, MaxSegmentsPerDownload*2)

	for i, segPtr := range segPtrs {
		if segPtr.Completed {
			continue
		}
		wg.Add(1)
		go func(workerIdx int, initialSeg *events.HTTPSegment) {
			defer wg.Done()
			// Slow-start stagger (Gopeed-style connection ramp-up) to avoid CDN rate-limit bursts
			if workerIdx > 0 {
				select {
				case <-ctx.Done():
					return
				case <-time.After(time.Duration(workerIdx*75) * time.Millisecond):
				}
			}

			currSeg := initialSeg
			for currSeg != nil {
				if err := d.downloadSegment(ctx, task, currSeg, writer, supportsRange); err != nil {
					logger.Errorf("[Downloader] Downloader.runDownload: d.downloadSegment failed: %v", err)
					errChan <- err
					return
				}
				if supportsRange {
					currSeg = d.trySplitSlowestSegment(task.ID)
				} else {
					currSeg = nil
				}
			}
		}(i, segPtr)
	}

	done := make(chan struct{})
	go d.progressTicker(ctx, task, done)
	wg.Wait()
	close(done)

	select {
	case err := <-errChan:
		return err
	default:
		return nil
	}
}

func (d *Downloader) finalizeDownloadTask(task *events.Task, writer *storage.FileWriter) {
	d.mu.Lock()
	finalSegs := d.taskSegs[task.ID]
	allCompleted := true
	for _, s := range finalSegs {
		if !s.Completed {
			allCompleted = false
			break
		}
	}
	segsSnapshot := d.snapshotSegmentsLocked(task.ID)
	d.mu.Unlock()

	if len(segsSnapshot) > 0 {
		_ = d.repo.SaveSegments(segsSnapshot)
	}
	if !allCompleted {
		d.failTask(task, fmt.Errorf("download ended before all segments completed"))
		return
	}

	if err := writer.Finalize(); err != nil {
		logger.Errorf("[Downloader] Downloader.runDownload: writer.Finalize failed: %v", err)
		d.failTask(task, fmt.Errorf("failed to finalize destination file: %w", err))
		return
	}

	task.Status = events.StatusCompleted
	task.Progress = 1.0
	finalSize := atomic.LoadInt64(&task.Size)
	if finalSize > 0 {
		atomic.StoreInt64(&task.Downloaded, finalSize)
	}
	task.SpeedDL = 0
	task.SpeedUL = 0
	task.ETA = 0
	doneSnap := *task
	doneSnap.Downloaded = atomic.LoadInt64(&task.Downloaded)
	doneSnap.Size = finalSize
	_ = d.repo.UpdateTask(&doneSnap)
	_ = d.repo.DeleteSegments(task.ID)
	d.mu.Lock()
	delete(d.taskSegs, task.ID)
	d.mu.Unlock()
	d.eventBus.Publish(events.Event{Type: events.EventTaskCompleted, Task: &doneSnap})
}

// trySplitSlowestSegment implements Gopeed's dynamic chunk work-stealing ("helpOther").
// It finds the active segment with the largest remaining byte range (>= MinSplitSize * 2),
// splits its remaining range in half atomically, and returns the new second-half segment.
func (d *Downloader) trySplitSlowestSegment(taskID string) *events.HTTPSegment {
	d.mu.Lock()

	segs := d.taskSegs[taskID]
	if len(segs) == 0 || len(segs) >= MaxSegmentsPerDownload*2 {
		d.mu.Unlock()
		return nil
	}

	var candidate *events.HTTPSegment
	var maxRemaining int64 = 0

	for _, s := range segs {
		if s.Completed {
			continue
		}
		cur := atomic.LoadInt64(&s.CurrentOffset)
		end := atomic.LoadInt64(&s.EndOffset)
		rem := end - cur
		if rem > maxRemaining {
			maxRemaining = rem
			candidate = s
		}
	}

	// Only split if the remaining range is at least 2 * MinSplitSize so both halves are >= MinSplitSize
	if candidate == nil || maxRemaining < MinSplitSize*2 {
		d.mu.Unlock()
		return nil
	}

	cur := atomic.LoadInt64(&candidate.CurrentOffset)
	oldEnd := atomic.LoadInt64(&candidate.EndOffset)
	if oldEnd-cur < MinSplitSize*2 {
		d.mu.Unlock()
		return nil
	}

	mid := cur + (oldEnd-cur)/2
	atomic.StoreInt64(&candidate.EndOffset, mid)

	newIdx := len(segs)
	newSeg := &events.HTTPSegment{
		ID:            fmt.Sprintf("%s-seg-%d", taskID, newIdx),
		TaskID:        taskID,
		Index:         newIdx,
		StartOffset:   mid,
		EndOffset:     oldEnd,
		CurrentOffset: mid,
		Completed:     false,
	}

	d.taskSegs[taskID] = append(segs, newSeg)
	snapshot := d.snapshotSegmentsLocked(taskID)
	d.mu.Unlock()

	if d.repo != nil && len(snapshot) > 0 {
		_ = d.repo.SaveSegments(snapshot)
	}

	logger.Debugf("[HTTP Work-Steal] Split segment %s at offset %d -> new segment %s [%d..%d]",
		candidate.ID, mid, newSeg.ID, mid, oldEnd)
	return newSeg
}

// applyRequestHeaders attaches default browser headers and any custom task headers.
func applyRequestHeaders(req *http.Request, custom map[string]string) {
	req.Header.Set("User-Agent", DefaultUserAgent)
	req.Header.Set("Accept", "*/*")
	req.Header.Set("Connection", "keep-alive")
	for k, v := range custom {
		k = strings.TrimSpace(k)
		v = strings.TrimSpace(v)
		if k != "" && v != "" {
			req.Header.Set(k, v)
		}
	}
}

// extractFilenameFromHeaders parses RFC 6266 Content-Disposition or falls back to final URL path.
func extractFilenameFromHeaders(resp *http.Response, fallbackURL string) string {
	if resp != nil {
		if cd := resp.Header.Get("Content-Disposition"); cd != "" {
			if _, params, err := mime.ParseMediaType(cd); err == nil {
				if fn, ok := params["filename*"]; ok && fn != "" {
					if idx := strings.Index(fn, "''"); idx != -1 {
						fn = fn[idx+2:]
					}
					if unescaped, err := url.QueryUnescape(fn); err == nil && unescaped != "" {
						return filepath.Base(unescaped)
					}
				}
				if fn, ok := params["filename"]; ok && fn != "" {
					if unescaped, err := url.QueryUnescape(fn); err == nil && unescaped != "" {
						return filepath.Base(unescaped)
					}
					return filepath.Base(fn)
				}
			}
		}
		if resp.Request != nil && resp.Request.URL != nil {
			base := filepath.Base(resp.Request.URL.Path)
			if base != "" && base != "/" && base != "." {
				if unescaped, err := url.QueryUnescape(base); err == nil && unescaped != "" {
					return unescaped
				}
				return base
			}
		}
	}

	if parsed, err := url.Parse(fallbackURL); err == nil {
		base := filepath.Base(parsed.Path)
		if base != "" && base != "/" && base != "." {
			return base
		}
	}
	return ""
}

// isTransientHTTPStatus returns true for temporary rate limiting or gateway error codes.
func isTransientHTTPStatus(code int) bool {
	return code == http.StatusTooManyRequests ||
		code == http.StatusBadGateway ||
		code == http.StatusServiceUnavailable ||
		code == http.StatusGatewayTimeout
}

// parseRetryAfter attempts to parse a Retry-After header (seconds or HTTP-date).
func parseRetryAfter(headerVal string) time.Duration {
	if headerVal == "" {
		return 0
	}
	if secs, err := strconv.Atoi(headerVal); err == nil && secs > 0 {
		return time.Duration(secs) * time.Second
	}
	if t, err := http.ParseTime(headerVal); err == nil {
		d := time.Until(t)
		if d > 0 {
			return d
		}
	}
	return 0
}

// doWithRetry executes HTTP requests with exponential backoff and Retry-After handling.
func (d *Downloader) doWithRetry(ctx context.Context, reqFunc func() (*http.Response, error)) (*http.Response, error) {
	backoff := InitialBackoff

	for attempt := 0; attempt <= MaxRetries; attempt++ {
		resp, err := reqFunc()
		if err == nil {
			if !isTransientHTTPStatus(resp.StatusCode) {
				return resp, nil
			}

			retryAfter := parseRetryAfter(resp.Header.Get("Retry-After"))
			statusCode := resp.StatusCode
			resp.Body.Close()

			if attempt == MaxRetries {
				return nil, fmt.Errorf("HTTP status %d after %d retries", statusCode, MaxRetries)
			}

			waitTime := backoff
			if retryAfter > 0 {
				waitTime = retryAfter
			}

			logger.Warnf("HTTP request returned status %d, retrying in %v (attempt %d/%d)", statusCode, waitTime, attempt+1, MaxRetries)

			select {
			case <-ctx.Done():
				return nil, ctx.Err()
			case <-time.After(waitTime):
			}

			backoff *= 2
			if backoff > MaxBackoff {
				backoff = MaxBackoff
			}
			continue
		}

		if attempt == MaxRetries {
			return nil, err
		}

		logger.Warnf("HTTP request failed: %v, retrying in %v (attempt %d/%d)", err, backoff, attempt+1, MaxRetries)

		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(backoff):
		}

		backoff *= 2
		if backoff > MaxBackoff {
			backoff = MaxBackoff
		}
	}

	return nil, fmt.Errorf("HTTP request failed after maximum retries")
}

// probeHTTPMeta checks HTTP server capabilities for Range requests, Content-Length, and Content-Disposition.
func (d *Downloader) probeHTTPMeta(ctx context.Context, urlStr string, customHeaders map[string]string) (*ResolveResult, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodHead, urlStr, nil)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.probeHTTPMeta: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	applyRequestHeaders(req, customHeaders)

	resp, err := d.doWithRetry(ctx, func() (*http.Response, error) {
		reqCopy := req.Clone(ctx)
		return d.httpClient.Do(reqCopy)
	})
	if err != nil {
		logger.Errorf("[Downloader] Downloader.probeHTTPMeta: d.doWithRetry failed: %v", err)
		return d.probeHTTPGetMeta(ctx, urlStr, customHeaders)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
		return d.probeHTTPGetMeta(ctx, urlStr, customHeaders)
	}

	contentLength := resp.ContentLength
	acceptRanges := strings.EqualFold(resp.Header.Get("Accept-Ranges"), "bytes")
	// If HEAD didn't advertise Accept-Ranges, double-check via Range GET bytes=0-0 (many CDNs omit Accept-Ranges on HEAD)
	if !acceptRanges && contentLength > MinSegmentSize {
		if getMeta, gErr := d.probeHTTPGetMeta(ctx, urlStr, customHeaders); gErr == nil && getMeta.SupportsRange {
			return getMeta, nil
		}
	}

	finalURL := urlStr
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}

	return &ResolveResult{
		Name:          extractFilenameFromHeaders(resp, urlStr),
		Size:          contentLength,
		SupportsRange: acceptRanges,
		ContentType:   resp.Header.Get("Content-Type"),
		FinalURL:      finalURL,
	}, nil
}

func (d *Downloader) probeHTTPGetMeta(ctx context.Context, urlStr string, customHeaders map[string]string) (*ResolveResult, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, urlStr, nil)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.probeHTTPGetMeta: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	applyRequestHeaders(req, customHeaders)
	req.Header.Set("Range", "bytes=0-0")

	resp, err := d.doWithRetry(ctx, func() (*http.Response, error) {
		reqCopy := req.Clone(ctx)
		return d.httpClient.Do(reqCopy)
	})
	if err != nil {
		logger.Errorf("[Downloader] Downloader.probeHTTPGetMeta: d.doWithRetry failed: %v", err)
		return nil, err
	}
	defer resp.Body.Close()

	finalURL := urlStr
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}

	if resp.StatusCode == http.StatusPartialContent {
		contentRange := resp.Header.Get("Content-Range")
		var totalSize int64 = 0
		if contentRange != "" {
			if idx := strings.LastIndex(contentRange, "/"); idx != -1 {
				totalSize, _ = strconv.ParseInt(strings.TrimSpace(contentRange[idx+1:]), 10, 64)
			}
		}
		return &ResolveResult{
			Name:          extractFilenameFromHeaders(resp, urlStr),
			Size:          totalSize,
			SupportsRange: true,
			ContentType:   resp.Header.Get("Content-Type"),
			FinalURL:      finalURL,
		}, nil
	}

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
		return nil, fmt.Errorf("unexpected HTTP status %d (%s)", resp.StatusCode, resp.Status)
	}

	return &ResolveResult{
		Name:          extractFilenameFromHeaders(resp, urlStr),
		Size:          resp.ContentLength,
		SupportsRange: false,
		ContentType:   resp.Header.Get("Content-Type"),
		FinalURL:      finalURL,
	}, nil
}

// createSegments divides the file range into uniform chunk segments.
func (d *Downloader) createSegments(taskID string, totalSize int64, supportsRange bool, numSegments int) []events.HTTPSegment {
	if !supportsRange || totalSize <= MinSegmentSize || numSegments <= 1 {
		return []events.HTTPSegment{
			{
				ID:            fmt.Sprintf("%s-seg-0", taskID),
				TaskID:        taskID,
				Index:         0,
				StartOffset:   0,
				EndOffset:     totalSize,
				CurrentOffset: 0,
				Completed:     false,
			},
		}
	}

	if totalSize/int64(numSegments) < MinSegmentSize {
		numSegments = int(totalSize / MinSegmentSize)
		if numSegments < 1 {
			numSegments = 1
		}
	}

	segmentSize := totalSize / int64(numSegments)

	segments := make([]events.HTTPSegment, numSegments)
	for i := 0; i < numSegments; i++ {
		start := int64(i) * segmentSize
		end := start + segmentSize
		if i == numSegments-1 {
			end = totalSize // Final segment captures remainder bytes
		}

		segments[i] = events.HTTPSegment{
			ID:            fmt.Sprintf("%s-seg-%d", taskID, i),
			TaskID:        taskID,
			Index:         i,
			StartOffset:   start,
			EndOffset:     end,
			CurrentOffset: start,
			Completed:     false,
		}
	}
	return segments
}

// downloadSegment handles downloading a single byte range segment (whose EndOffset may be
// dynamically shortened if another worker steals its second half).
func (d *Downloader) downloadSegment(ctx context.Context, task *events.Task, seg *events.HTTPSegment, writer *storage.FileWriter, supportsRange bool) error {
	bufPtr := chunkBufPool.Get().(*[]byte)
	defer chunkBufPool.Put(bufPtr)
	buf := *bufPtr

	backoff := InitialBackoff
	for attempt := 0; attempt <= MaxRetries; attempt++ {
		resp, done, err := d.openSegmentResponse(ctx, task, seg, supportsRange, attempt, &backoff)
		if err != nil {
			return err
		}
		if done {
			return nil
		}
		if resp == nil {
			continue
		}

		if err := handleSegmentFullOKResponse(task, seg, resp); err != nil {
			resp.Body.Close()
			return err
		}

		readErr := d.streamSegmentBody(ctx, task, seg, resp, writer, buf)
		resp.Body.Close()
		if ctx.Err() != nil {
			return ctx.Err()
		}

		completed, err := d.completeOrRetrySegment(ctx, task, seg, readErr, attempt, &backoff)
		if err != nil {
			return err
		}
		if completed {
			return nil
		}
	}

	return fmt.Errorf("download segment %s failed after maximum retries", seg.ID)
}

func (d *Downloader) openSegmentResponse(
	ctx context.Context,
	task *events.Task,
	seg *events.HTTPSegment,
	supportsRange bool,
	attempt int,
	backoff *time.Duration,
) (*http.Response, bool, error) {
	curOffset := atomic.LoadInt64(&seg.CurrentOffset)
	endOffset := atomic.LoadInt64(&seg.EndOffset)
	if curOffset >= endOffset && endOffset > 0 {
		d.mu.Lock()
		seg.Completed = true
		d.mu.Unlock()
		return nil, true, nil
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, task.URL, nil)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.downloadSegment: http.NewRequestWithContext failed: %v", err)
		return nil, false, err
	}
	applyRequestHeaders(req, task.Headers)
	if supportsRange && endOffset > 0 {
		req.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", curOffset, endOffset-1))
	}

	resp, err := d.httpClient.Do(req)
	if err != nil {
		if attempt == MaxRetries {
			return nil, false, err
		}
		logger.Warnf("Segment %s request failed: %v (attempt %d/%d)", seg.ID, err, attempt+1, MaxRetries)
		if waitErr := sleepSegmentBackoff(ctx, *backoff); waitErr != nil {
			return nil, false, waitErr
		}
		*backoff = nextSegmentBackoff(*backoff)
		return nil, false, nil
	}

	if isTransientHTTPStatus(resp.StatusCode) {
		retryAfter := parseRetryAfter(resp.Header.Get("Retry-After"))
		status, statusCode := resp.Status, resp.StatusCode
		resp.Body.Close()
		if attempt == MaxRetries {
			return nil, false, fmt.Errorf("unexpected http status: %s", status)
		}
		waitTime := *backoff
		if retryAfter > 0 {
			waitTime = retryAfter
		}
		logger.Warnf("Segment %s received http status %d, retrying in %v (attempt %d/%d)", seg.ID, statusCode, waitTime, attempt+1, MaxRetries)
		if waitErr := sleepSegmentBackoff(ctx, waitTime); waitErr != nil {
			return nil, false, waitErr
		}
		*backoff = nextSegmentBackoff(*backoff)
		return nil, false, nil
	}

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
		resp.Body.Close()
		return nil, false, fmt.Errorf("unexpected http status: %s", resp.Status)
	}
	return resp, false, nil
}

func handleSegmentFullOKResponse(task *events.Task, seg *events.HTTPSegment, resp *http.Response) error {
	if resp.StatusCode != http.StatusOK {
		return nil
	}
	if seg.StartOffset > 0 {
		return fmt.Errorf("server returned 200 OK instead of 206 Partial Content for range segment %s (start=%d)", seg.ID, seg.StartOffset)
	}
	cur := atomic.LoadInt64(&seg.CurrentOffset)
	if cur > seg.StartOffset {
		logger.Warnf("Server returned 200 OK (range resume unsupported). Resetting segment %s offset to %d", seg.ID, seg.StartOffset)
		atomic.AddInt64(&task.Downloaded, -(cur - seg.StartOffset))
		atomic.StoreInt64(&seg.CurrentOffset, seg.StartOffset)
	}
	if resp.ContentLength > 0 && atomic.LoadInt64(&task.Size) <= 0 {
		atomic.StoreInt64(&task.Size, resp.ContentLength)
		atomic.StoreInt64(&seg.EndOffset, resp.ContentLength)
	}
	return nil
}

func (d *Downloader) streamSegmentBody(
	ctx context.Context,
	task *events.Task,
	seg *events.HTTPSegment,
	resp *http.Response,
	writer *storage.FileWriter,
	buf []byte,
) error {
	for {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		cur := atomic.LoadInt64(&seg.CurrentOffset)
		dynEnd := atomic.LoadInt64(&seg.EndOffset)
		if dynEnd > 0 && cur >= dynEnd {
			return nil
		}

		n, err := resp.Body.Read(buf)
		if n > 0 {
			// Clamp n if dynamic work-stealing shortened seg.EndOffset
			dynEnd = atomic.LoadInt64(&seg.EndOffset)
			if dynEnd > 0 && cur+int64(n) > dynEnd {
				n = int(dynEnd - cur)
			}
			if n > 0 {
				if limErr := d.limiter.WaitDownload(ctx, task.ID, n); limErr != nil {
					logger.Errorf("[Downloader] Downloader.downloadSegment: d.limiter.WaitDownload failed: %v", limErr)
					return limErr
				}
				if _, writeErr := writer.WriteAt(buf[:n], cur); writeErr != nil {
					logger.Errorf("[Downloader] Downloader.downloadSegment: writer.WriteAt failed: %v", writeErr)
					return fmt.Errorf("file write error at offset %d: %w", cur, writeErr)
				}
				atomic.AddInt64(&seg.CurrentOffset, int64(n))
				atomic.AddInt64(&task.Downloaded, int64(n))
			}
		}

		if err != nil {
			if err != io.EOF {
				logger.Errorf("[Downloader] Downloader.downloadSegment error: %v", err)
			}
			return err
		}
		if dynEnd > 0 && atomic.LoadInt64(&seg.CurrentOffset) >= dynEnd {
			return nil
		}
	}
}

func (d *Downloader) completeOrRetrySegment(
	ctx context.Context,
	task *events.Task,
	seg *events.HTTPSegment,
	readErr error,
	attempt int,
	backoff *time.Duration,
) (bool, error) {
	if errors.Is(readErr, context.Canceled) || errors.Is(readErr, context.DeadlineExceeded) {
		return false, readErr
	}

	curAfter := atomic.LoadInt64(&seg.CurrentOffset)
	endAfter := atomic.LoadInt64(&seg.EndOffset)
	reachedExpectedEnd := endAfter > 0 && curAfter >= endAfter
	// Only treat io.EOF as complete when total length is unknown (endAfter <= 0) or all expected bytes arrived.
	if reachedExpectedEnd || (endAfter <= 0 && (readErr == nil || readErr == io.EOF)) {
		d.mu.Lock()
		seg.Completed = true
		d.mu.Unlock()
		if atomic.LoadInt64(&task.Size) <= 0 {
			atomic.StoreInt64(&task.Size, curAfter)
		}
		return true, nil
	}
	if readErr == nil || readErr == io.EOF {
		readErr = io.ErrUnexpectedEOF
	}

	d.mu.Lock()
	seg.RetryCount++
	d.mu.Unlock()
	logger.Warnf("Segment %s body read error at offset %d/%d: %v (attempt %d/%d)", seg.ID, curAfter, endAfter, readErr, attempt+1, MaxRetries)
	if waitErr := sleepSegmentBackoff(ctx, *backoff); waitErr != nil {
		return false, waitErr
	}
	*backoff = nextSegmentBackoff(*backoff)
	return false, nil
}

func sleepSegmentBackoff(ctx context.Context, d time.Duration) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(d):
		return nil
	}
}

func nextSegmentBackoff(backoff time.Duration) time.Duration {
	backoff *= 2
	if backoff > MaxBackoff {
		return MaxBackoff
	}
	return backoff
}

// progressTicker periodically calculates smoothed speed and updates progress telemetry.
func (d *Downloader) progressTicker(ctx context.Context, task *events.Task, done <-chan struct{}) {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()

	var lastDownloaded int64 = atomic.LoadInt64(&task.Downloaded)
	var smoothedSpeed float64 = 0
	lastTime := time.Now()
	lastDBSave := time.Now()

	for {
		select {
		case <-done:
			return
		case <-ctx.Done():
			return
		case <-ticker.C:
			now := time.Now()
			deltaSec := now.Sub(lastTime).Seconds()
			if deltaSec <= 0 {
				deltaSec = 1.0
			}
			lastTime = now

			currentDL := atomic.LoadInt64(&task.Downloaded)
			instBytes := currentDL - lastDownloaded
			if instBytes < 0 {
				instBytes = 0
			}
			lastDownloaded = currentDL

			instSpeed := float64(instBytes) / deltaSec

			// Exponential moving average (Gopeed-style smooth speed meter)
			if smoothedSpeed == 0 {
				smoothedSpeed = instSpeed
			} else {
				smoothedSpeed = 0.65*instSpeed + 0.35*smoothedSpeed
			}
			speed := int64(smoothedSpeed)
			task.SpeedDL = speed

			taskSize := atomic.LoadInt64(&task.Size)
			if taskSize > 0 {
				task.Progress = float64(currentDL) / float64(taskSize)
				if task.Progress > 1.0 {
					task.Progress = 1.0
				}
				if speed > 0 && taskSize > currentDL {
					task.ETA = (taskSize - currentDL) / speed
				} else {
					task.ETA = -1
				}
			} else {
				task.ETA = -1
			}

			// Throttle SQLite checkpoints to every 10s (matching torrent engine) to cut write amplification
			if now.Sub(lastDBSave) >= 10*time.Second {
				lastDBSave = now
				snap := *task
				snap.Downloaded = currentDL
				snap.Size = taskSize
				_ = d.repo.UpdateTask(&snap)

				d.mu.Lock()
				segs := d.snapshotSegmentsLocked(task.ID)
				d.mu.Unlock()
				if len(segs) > 0 {
					_ = d.repo.SaveSegments(segs)
				}
			}

			snap := *task
			snap.Downloaded = currentDL
			snap.Size = taskSize
			d.eventBus.Publish(events.Event{Type: events.EventTaskProgress, Task: &snap})
		}
	}
}

// failTask marks task status as FAILED and publishes failure event.
// User-initiated context cancellations are recorded cleanly as paused/canceled without an error.
func (d *Downloader) failTask(task *events.Task, err error) {
	if errors.Is(err, context.Canceled) {
		logger.Infof("[Download] Download canceled by user: %s", task.Name)
		d.mu.Lock()
		delete(d.taskSegs, task.ID)
		d.mu.Unlock()
		if task.Status != events.StatusPaused {
			task.Status = events.StatusCancelled
		}
		task.Error = ""
		task.SpeedDL = 0
		task.SpeedUL = 0
		task.ETA = 0
		snap := *task
		if d.repo != nil {
			_ = d.repo.UpdateTask(&snap)
		}
		if d.eventBus != nil {
			d.eventBus.Publish(events.Event{Type: events.EventTaskPaused, Task: &snap})
		}
		return
	}
	logger.Errorf("HTTP download task %s failed: %v", task.ID, err)
	d.mu.Lock()
	delete(d.taskSegs, task.ID)
	d.mu.Unlock()
	task.Status = events.StatusFailed
	task.Error = err.Error()
	task.SpeedDL = 0
	task.SpeedUL = 0
	task.ETA = 0
	snap := *task
	if d.repo != nil {
		_ = d.repo.UpdateTask(&snap)
	}
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{Type: events.EventTaskFailed, Task: &snap, Error: err.Error()})
	}
}

// applyExtractedVideoToTask updates task URL, headers, filename, destination, and category
// from a resolved VideoExtractResult.
func (d *Downloader) applyExtractedVideoToTask(task *events.Task, extracted *VideoExtractResult, writerPtr **storage.FileWriter) {
	if extracted == nil || extracted.BestFormat.URL == "" {
		return
	}
	task.URL = extracted.BestFormat.URL
	if task.Headers == nil {
		task.Headers = make(map[string]string)
	}
	for k, v := range extracted.BestFormat.Headers {
		if _, exists := task.Headers[k]; !exists {
			task.Headers[k] = v
		}
	}
	task.Category = "Video"

	ext := strings.ToLower(filepath.Ext(task.Name))
	isGenericName := strings.HasPrefix(task.Name, "download_") ||
		strings.HasPrefix(task.Name, "view_video") ||
		ext == "" || ext == ".php" || ext == ".html" || ext == ".htm"
	if extracted.Filename != "" && isGenericName {
		oldDestDir := filepath.Dir(task.Destination)
		task.Name = extracted.Filename
		task.Destination = filepath.Join(oldDestDir, extracted.Filename)
		if writerPtr != nil {
			newWriter := storage.NewFileWriter(task.Destination)
			*writerPtr = newWriter
			d.mu.Lock()
			d.writers[task.ID] = newWriter
			d.mu.Unlock()
		}
	}
	_ = d.repo.SaveTask(task)
	d.eventBus.Publish(events.Event{Type: events.EventTaskUpdated, Task: task})
}
