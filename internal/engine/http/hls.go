package http

import (
	"bufio"
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"uploaderplus/internal/events"
	"uploaderplus/internal/storage"
	"uploaderplus/pkg/logger"
)

// hlsSegmentItem represents a single media segment in an HLS (.m3u8) playlist.
type hlsSegmentItem struct {
	Index      int
	URL        string
	Duration   float64
	KeyMethod  string
	KeyURI     string
	KeyIV      []byte
	ByteOffset int64
	ByteLength int64
}

// hlsMediaPlaylist holds a resolved media playlist ready for segment downloading.
type hlsMediaPlaylist struct {
	PlaylistURL   string
	InitMapURL    string
	InitByteStart int64
	InitByteLen   int64
	MediaSequence int
	Segments      []hlsSegmentItem
	TotalDuration float64
}

var (
	reHLSBandwidth  = regexp.MustCompile(`BANDWIDTH=(\d+)`)
	reHLSResolution = regexp.MustCompile(`RESOLUTION=(\d+)x(\d+)`)
	reHLSAttrList   = regexp.MustCompile(`([A-Z0-9-]+)=("[^"]*"|[^,]*)`)
)

// isHLSURLOrContentType checks if a URL or Content-Type indicates an HLS (.m3u8) playlist.
func isHLSURLOrContentType(urlStr, contentType string) bool {
	uLower := strings.ToLower(urlStr)
	if strings.Contains(uLower, ".m3u8") {
		return true
	}
	ctLower := strings.ToLower(contentType)
	if strings.Contains(ctLower, "mpegurl") || strings.Contains(ctLower, "vnd.apple.mpegurl") || strings.Contains(ctLower, "x-mpegurl") {
		return true
	}
	return false
}

// resolveHLSPlaylist fetches an .m3u8 URL, follows the highest-quality variant if it is a Master Playlist,
// and parses all media segments, initialization segments (#EXT-X-MAP), and AES-128 encryption keys (#EXT-X-KEY).
func (d *Downloader) resolveHLSPlaylist(ctx context.Context, playlistURL string, headers map[string]string, depth int) (*hlsMediaPlaylist, error) {
	if depth > 4 {
		return nil, fmt.Errorf("maximum HLS playlist recursion depth exceeded")
	}

	body, finalURL, err := d.fetchHLSBytes(ctx, playlistURL, headers, 0, 0)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.resolveHLSPlaylist: d.fetchHLSBytes failed: %v", err)
		return nil, fmt.Errorf("failed to fetch HLS playlist: %w", err)
	}

	content := string(body)
	if !strings.Contains(content, "#EXTM3U") {
		return nil, fmt.Errorf("invalid HLS playlist (missing #EXTM3U header)")
	}

	baseURL, err := url.Parse(finalURL)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.resolveHLSPlaylist: url.Parse failed: %v", err)
		baseURL, _ = url.Parse(playlistURL)
	}

	// Check if this is a Master Playlist containing #EXT-X-STREAM-INF
	if strings.Contains(content, "#EXT-X-STREAM-INF:") {
		bestVariantURL := selectBestHLSVariant(content, baseURL)
		if bestVariantURL == "" {
			return nil, fmt.Errorf("no playable variant stream found in HLS master playlist")
		}
		logger.Infof("[HLS] Selected highest quality variant playlist: %s", bestVariantURL)
		return d.resolveHLSPlaylist(ctx, bestVariantURL, headers, depth+1)
	}

	return parseHLSMediaPlaylist(content, baseURL)
}

// selectBestHLSVariant picks the highest resolution / bandwidth variant stream from an HLS Master Playlist.
func selectBestHLSVariant(content string, baseURL *url.URL) string {
	scanner := bufio.NewScanner(strings.NewReader(content))
	bestScore := -1
	bestURI := ""

	var pendingScore int
	waitingForURI := false

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		if strings.HasPrefix(line, "#EXT-X-STREAM-INF:") {
			score := 0
			if m := reHLSBandwidth.FindStringSubmatch(line); len(m) > 1 {
				bw, _ := strconv.Atoi(m[1])
				score += bw
			}
			if m := reHLSResolution.FindStringSubmatch(line); len(m) > 2 {
				h, _ := strconv.Atoi(m[2])
				score += h * 1_000_000
			}
			pendingScore = score
			waitingForURI = true
			continue
		}
		if strings.HasPrefix(line, "#") {
			continue
		}
		if waitingForURI {
			waitingForURI = false
			resolved := resolveRelativeHLSURL(baseURL, line)
			if pendingScore > bestScore || bestURI == "" {
				bestScore = pendingScore
				bestURI = resolved
			}
		}
	}
	return bestURI
}

type hlsPlaylistParserState struct {
	pl                 *hlsMediaPlaylist
	baseURL            *url.URL
	curKeyMethod       string
	curKeyURI          string
	curKeyIV           []byte
	curDuration        float64
	curByteOffset      int64
	curByteLen         int64
	nextAutoByteOffset int64
}

func (s *hlsPlaylistParserState) processLine(line string) {
	switch {
	case strings.HasPrefix(line, "#EXT-X-MEDIA-SEQUENCE:"):
		s.applyMediaSequence(line)
	case strings.HasPrefix(line, "#EXT-X-MAP:"):
		s.applyMapTag(line)
	case strings.HasPrefix(line, "#EXT-X-KEY:"):
		s.applyKeyTag(line)
	case strings.HasPrefix(line, "#EXTINF:"):
		s.applyExtInf(line)
	case strings.HasPrefix(line, "#EXT-X-BYTERANGE:"):
		s.applyByteRange(line)
	case strings.HasPrefix(line, "#"):
		return
	default:
		s.appendSegment(line)
	}
}

func (s *hlsPlaylistParserState) applyMediaSequence(line string) {
	val := strings.TrimSpace(strings.TrimPrefix(line, "#EXT-X-MEDIA-SEQUENCE:"))
	if seq, err := strconv.Atoi(val); err == nil && seq >= 0 {
		s.pl.MediaSequence = seq
	}
}

func (s *hlsPlaylistParserState) applyMapTag(line string) {
	attrs := parseHLSAttributes(strings.TrimPrefix(line, "#EXT-X-MAP:"))
	if uri, ok := attrs["URI"]; ok && uri != "" {
		s.pl.InitMapURL = resolveRelativeHLSURL(s.baseURL, uri)
	}
	if br, ok := attrs["BYTERANGE"]; ok && br != "" {
		s.pl.InitByteLen, s.pl.InitByteStart = parseHLSByteRange(br, 0)
	}
}

func (s *hlsPlaylistParserState) applyKeyTag(line string) {
	attrs := parseHLSAttributes(strings.TrimPrefix(line, "#EXT-X-KEY:"))
	s.curKeyMethod = attrs["METHOD"]
	if s.curKeyMethod == "NONE" || s.curKeyMethod == "" {
		s.curKeyMethod = ""
		s.curKeyURI = ""
		s.curKeyIV = nil
		return
	}
	if uri, ok := attrs["URI"]; ok {
		s.curKeyURI = resolveRelativeHLSURL(s.baseURL, uri)
	}
	s.curKeyIV = nil
	if ivStr, ok := attrs["IV"]; ok {
		ivStr = strings.TrimPrefix(strings.TrimPrefix(ivStr, "0x"), "0X")
		if decoded, err := hex.DecodeString(ivStr); err == nil && len(decoded) == aes.BlockSize {
			s.curKeyIV = decoded
		}
	}
}

func (s *hlsPlaylistParserState) applyExtInf(line string) {
	val := strings.TrimPrefix(line, "#EXTINF:")
	if comma := strings.IndexByte(val, ','); comma != -1 {
		val = val[:comma]
	}
	s.curDuration, _ = strconv.ParseFloat(strings.TrimSpace(val), 64)
}

func (s *hlsPlaylistParserState) applyByteRange(line string) {
	val := strings.TrimSpace(strings.TrimPrefix(line, "#EXT-X-BYTERANGE:"))
	s.curByteLen, s.curByteOffset = parseHLSByteRange(val, s.nextAutoByteOffset)
	s.nextAutoByteOffset = s.curByteOffset + s.curByteLen
}

func (s *hlsPlaylistParserState) appendSegment(line string) {
	seg := hlsSegmentItem{
		Index:      len(s.pl.Segments),
		URL:        resolveRelativeHLSURL(s.baseURL, line),
		Duration:   s.curDuration,
		KeyMethod:  s.curKeyMethod,
		KeyURI:     s.curKeyURI,
		KeyIV:      s.curKeyIV,
		ByteOffset: s.curByteOffset,
		ByteLength: s.curByteLen,
	}
	s.pl.Segments = append(s.pl.Segments, seg)
	s.pl.TotalDuration += s.curDuration
	s.curDuration = 0
	s.curByteOffset = 0
	s.curByteLen = 0
}

// parseHLSMediaPlaylist parses a media playlist into ordered segment items.
func parseHLSMediaPlaylist(content string, baseURL *url.URL) (*hlsMediaPlaylist, error) {
	state := &hlsPlaylistParserState{
		pl:      &hlsMediaPlaylist{},
		baseURL: baseURL,
	}
	if baseURL != nil {
		state.pl.PlaylistURL = baseURL.String()
	}
	scanner := bufio.NewScanner(strings.NewReader(content))
	for scanner.Scan() {
		if line := strings.TrimSpace(scanner.Text()); line != "" {
			state.processLine(line)
		}
	}
	if len(state.pl.Segments) == 0 {
		return nil, fmt.Errorf("HLS playlist contains 0 media segments")
	}
	return state.pl, nil
}

func parseHLSAttributes(attrLine string) map[string]string {
	out := make(map[string]string)
	matches := reHLSAttrList.FindAllStringSubmatch(attrLine, -1)
	for _, m := range matches {
		k := strings.TrimSpace(m[1])
		v := strings.Trim(strings.TrimSpace(m[2]), `"`)
		out[k] = v
	}
	return out
}

func parseHLSByteRange(spec string, defaultOffset int64) (length int64, offset int64) {
	parts := strings.SplitN(spec, "@", 2)
	length, _ = strconv.ParseInt(strings.TrimSpace(parts[0]), 10, 64)
	if len(parts) == 2 {
		offset, _ = strconv.ParseInt(strings.TrimSpace(parts[1]), 10, 64)
	} else {
		offset = defaultOffset
	}
	return length, offset
}

func resolveRelativeHLSURL(baseURL *url.URL, ref string) string {
	ref = strings.TrimSpace(ref)
	if strings.HasPrefix(ref, "http://") || strings.HasPrefix(ref, "https://") {
		return ref
	}
	if baseURL == nil {
		return ref
	}
	parsedRef, err := url.Parse(ref)
	if err != nil {
		logger.Errorf("[Downloader] resolveRelativeHLSURL: url.Parse failed: %v", err)
		return ref
	}
	return baseURL.ResolveReference(parsedRef).String()
}

// fetchHLSBytes downloads a playlist, encryption key, or media segment with retries.
func (d *Downloader) fetchHLSBytes(ctx context.Context, targetURL string, headers map[string]string, byteOffset, byteLen int64) ([]byte, string, error) {
	resp, err := d.doWithRetry(ctx, func() (*http.Response, error) {
		req, reqErr := http.NewRequestWithContext(ctx, http.MethodGet, targetURL, nil)
		if reqErr != nil {
			logger.Errorf("[Downloader] Downloader.fetchHLSBytes: http.NewRequestWithContext failed: %v", reqErr)
			return nil, reqErr
		}
		applyRequestHeaders(req, headers)
		if byteLen > 0 {
			req.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", byteOffset, byteOffset+byteLen-1))
		}
		return d.httpClient.Do(req)
	})
	if err != nil {
		logger.Errorf("[Downloader] Downloader.fetchHLSBytes: d.doWithRetry failed: %v", err)
		return nil, targetURL, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
		return nil, targetURL, fmt.Errorf("HTTP %d fetching %s", resp.StatusCode, targetURL)
	}

	finalURL := targetURL
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}

	const maxHLSReadBytes = 64 * 1024 * 1024
	if resp.ContentLength > maxHLSReadBytes {
		return nil, finalURL, fmt.Errorf("HLS response size (%d bytes) exceeds maximum allowed (%d bytes)", resp.ContentLength, maxHLSReadBytes)
	}

	var buf bytes.Buffer
	const maxHLSPrealloc = 32 * 1024 * 1024
	if resp.ContentLength > 0 {
		prealloc := resp.ContentLength
		if prealloc > maxHLSPrealloc {
			prealloc = maxHLSPrealloc
		}
		buf.Grow(int(prealloc))
	}
	bufPtr := chunkBufPool.Get().(*[]byte)
	defer chunkBufPool.Put(bufPtr)
	tmp := *bufPtr
	limitedReader := io.LimitReader(resp.Body, maxHLSReadBytes+1)
	for {
		select {
		case <-ctx.Done():
			return nil, finalURL, ctx.Err()
		default:
		}
		n, rErr := limitedReader.Read(tmp)
		if n > 0 {
			if int64(buf.Len())+int64(n) > maxHLSReadBytes {
				return nil, finalURL, fmt.Errorf("HLS response exceeded maximum allowed size (%d bytes)", maxHLSReadBytes)
			}
			buf.Write(tmp[:n])
		}
		if rErr != nil {
			if rErr == io.EOF {
				break
			}
			logger.Errorf("[Downloader] Downloader.fetchHLSBytes error: %v", rErr)
			return nil, finalURL, rErr
		}
	}

	return buf.Bytes(), finalURL, nil
}

// decryptAES128Segment decrypts an AES-128-CBC encrypted HLS media segment.
func decryptAES128Segment(cipherBytes, key, iv []byte, seqIndex int) ([]byte, error) {
	if len(key) != aes.BlockSize {
		return nil, fmt.Errorf("invalid AES-128 key length %d", len(key))
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		logger.Errorf("[Downloader] decryptAES128Segment: aes.NewCipher failed: %v", err)
		return nil, err
	}
	if len(iv) != aes.BlockSize {
		iv = make([]byte, aes.BlockSize)
		binary.BigEndian.PutUint64(iv[8:], uint64(seqIndex))
	}
	if len(cipherBytes) == 0 || len(cipherBytes)%aes.BlockSize != 0 {
		return nil, fmt.Errorf("invalid AES-128 ciphertext length %d (not multiple of %d)", len(cipherBytes), aes.BlockSize)
	}
	mode := cipher.NewCBCDecrypter(block, iv)
	mode.CryptBlocks(cipherBytes, cipherBytes)
	plain := cipherBytes

	// Strip PKCS#7 padding
	if len(plain) > 0 {
		padLen := int(plain[len(plain)-1])
		if padLen > 0 && padLen <= aes.BlockSize && padLen <= len(plain) {
			validPad := true
			for i := len(plain) - padLen; i < len(plain); i++ {
				if int(plain[i]) != padLen {
					validPad = false
					break
				}
			}
			if validPad {
				plain = plain[:len(plain)-padLen]
			}
		}
	}
	return plain, nil
}

const (
	maxHLSPendingBytes int64 = 32 * 1024 * 1024
	maxHLSWorkers            = 16
)

type hlsSegResult struct {
	index int
	data  []byte
	err   error
}

type hlsKeyCache struct {
	mu    sync.Mutex
	items map[string][]byte
}

func newHLSKeyCache() *hlsKeyCache {
	return &hlsKeyCache{items: make(map[string][]byte)}
}

func (c *hlsKeyCache) get(ctx context.Context, d *Downloader, headers map[string]string, keyURI string) ([]byte, error) {
	c.mu.Lock()
	if k, ok := c.items[keyURI]; ok {
		c.mu.Unlock()
		return k, nil
	}
	c.mu.Unlock()

	kBytes, _, kErr := d.fetchHLSBytes(ctx, keyURI, headers, 0, 0)
	if kErr != nil {
		logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.fetchHLSBytes failed: %v", kErr)
		return nil, kErr
	}
	c.mu.Lock()
	c.items[keyURI] = kBytes
	c.mu.Unlock()
	return kBytes, nil
}

// downloadHLSStream resolves an HLS (.m3u8) stream and downloads all segments in parallel workers,
// writing them in exact sequence to task.Destination.
func (d *Downloader) downloadHLSStream(ctx context.Context, task *events.Task) {
	playlist, err := d.resolveHLSPlaylist(ctx, task.URL, task.Headers, 0)
	if err != nil {
		if ctx.Err() != nil {
			return
		}
		logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.resolveHLSPlaylist failed: %v", err)
		d.failTask(task, fmt.Errorf("HLS playlist error: %w", err))
		return
	}

	totalSegs := len(playlist.Segments)
	logger.Infof("[HLS] Downloading %d segments for task %s (%s)", totalSegs, task.ID, task.Name)

	partPath, outFile, err := d.prepareHLSOutputFile(task)
	if err != nil {
		d.failTask(task, err)
		return
	}
	defer outFile.Close()

	if err := d.writeHLSInitMap(ctx, task, playlist, outFile); err != nil {
		if ctx.Err() == nil {
			d.failTask(task, err)
		}
		return
	}

	nextWriteIdx, firstErr := d.runHLSSegmentPipeline(ctx, task, playlist, outFile)
	_ = outFile.Sync()
	_ = outFile.Close()

	if ctx.Err() != nil {
		return
	}
	if firstErr != nil {
		logger.Errorf("[Downloader] Downloader.downloadHLSStream error: %v", firstErr)
		d.failTask(task, firstErr)
		return
	}
	if nextWriteIdx < totalSegs {
		d.failTask(task, fmt.Errorf("HLS download incomplete (%d/%d segments)", nextWriteIdx, totalSegs))
		return
	}
	d.finalizeHLSFile(task, partPath)
}

func (d *Downloader) prepareHLSOutputFile(task *events.Task) (string, *os.File, error) {
	// Ensure destination has .mp4 extension instead of .m3u8 and update tracked writer + DB immediately
	if strings.EqualFold(filepath.Ext(task.Name), ".m3u8") || filepath.Ext(task.Name) == "" {
		baseName := strings.TrimSuffix(task.Name, filepath.Ext(task.Name))
		if baseName == "" {
			baseName = "video"
		}
		task.Name = baseName + ".mp4"
		task.Destination = filepath.Join(filepath.Dir(task.Destination), task.Name)
		d.mu.Lock()
		d.writers[task.ID] = storage.NewFileWriter(task.Destination)
		d.mu.Unlock()
		if d.repo != nil {
			snap := *task
			_ = d.repo.UpdateTask(&snap)
		}
	}

	if err := os.MkdirAll(filepath.Dir(task.Destination), 0755); err != nil {
		logger.Errorf("[Downloader] Downloader.downloadHLSStream: os.MkdirAll failed: %v", err)
		return "", nil, fmt.Errorf("failed to create destination directory: %w", err)
	}

	partPath := task.Destination + ".part"
	outFile, err := os.OpenFile(partPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0644)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.downloadHLSStream: os.OpenFile failed: %v", err)
		return "", nil, fmt.Errorf("failed to create output file: %w", err)
	}

	// Truncating partPath starts from segment 0, so reset Downloaded counter to avoid double-counting on resume
	atomic.StoreInt64(&task.Downloaded, 0)
	return partPath, outFile, nil
}

func (d *Downloader) writeHLSInitMap(ctx context.Context, task *events.Task, playlist *hlsMediaPlaylist, outFile *os.File) error {
	if playlist.InitMapURL == "" {
		return nil
	}
	initBytes, _, initErr := d.fetchHLSBytes(ctx, playlist.InitMapURL, task.Headers, playlist.InitByteStart, playlist.InitByteLen)
	if initErr != nil {
		if ctx.Err() == nil {
			logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.fetchHLSBytes failed: %v", initErr)
		}
		return fmt.Errorf("failed to download HLS init segment: %w", initErr)
	}
	if _, wErr := outFile.Write(initBytes); wErr != nil {
		logger.Errorf("[Downloader] Downloader.downloadHLSStream: outFile.Write failed: %v", wErr)
		return fmt.Errorf("failed to write HLS init segment: %w", wErr)
	}
	atomic.AddInt64(&task.Downloaded, int64(len(initBytes)))
	return nil
}

func hlsWorkerCount(requested, totalSegs int) int {
	workers := requested
	if workers <= 0 {
		workers = DefaultSegmentsPerDownload
	}
	if workers > maxHLSWorkers {
		workers = maxHLSWorkers
	}
	if workers > totalSegs {
		workers = totalSegs
	}
	return workers
}

func (d *Downloader) runHLSSegmentPipeline(ctx context.Context, task *events.Task, playlist *hlsMediaPlaylist, outFile *os.File) (int, error) {
	workers := hlsWorkerCount(task.Connections, len(playlist.Segments))
	maxWindow := workers * 2
	if maxWindow < 4 {
		maxWindow = 4
	}

	jobCh := make(chan hlsSegmentItem, maxWindow)
	resCh := make(chan hlsSegResult, maxWindow)
	ctxDownload, cancelDownload := context.WithCancel(ctx)
	defer cancelDownload()

	var nextWriteAtomic, pendingBytes, completedSegs atomic.Int64
	windowWake := make(chan struct{}, 1)
	notifyWindow := func() {
		select {
		case windowWake <- struct{}{}:
		default:
		}
	}

	var wg sync.WaitGroup
	d.startHLSWorkers(ctxDownload, task, playlist, workers, newHLSKeyCache(), jobCh, resCh, &wg)
	go feedHLSSegments(ctxDownload, playlist.Segments, maxWindow, &nextWriteAtomic, &pendingBytes, windowWake, jobCh)
	go func() {
		wg.Wait()
		close(resCh)
	}()

	doneTicker := make(chan struct{})
	var tickerWG sync.WaitGroup
	tickerWG.Add(1)
	go func() {
		defer tickerWG.Done()
		d.runHLSProgressTicker(ctxDownload, task, len(playlist.Segments), &completedSegs, doneTicker)
	}()

	nextWriteIdx, firstErr := consumeHLSResults(outFile, task, resCh, &nextWriteAtomic, &pendingBytes, &completedSegs, notifyWindow, cancelDownload)
	cancelDownload()
	wg.Wait()
	close(doneTicker)
	tickerWG.Wait()
	return nextWriteIdx, firstErr
}

func (d *Downloader) startHLSWorkers(
	ctx context.Context,
	task *events.Task,
	playlist *hlsMediaPlaylist,
	workers int,
	keys *hlsKeyCache,
	jobCh <-chan hlsSegmentItem,
	resCh chan<- hlsSegResult,
	wg *sync.WaitGroup,
) {
	sendResult := func(r hlsSegResult) bool {
		select {
		case resCh <- r:
			return true
		case <-ctx.Done():
			return false
		}
	}

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for seg := range jobCh {
				if ctx.Err() != nil {
					return
				}
				data, err := d.fetchAndDecryptHLSSegment(ctx, task, playlist.MediaSequence, seg, keys)
				if err != nil {
					sendResult(hlsSegResult{index: seg.Index, err: err})
					return
				}
				if !sendResult(hlsSegResult{index: seg.Index, data: data}) {
					return
				}
			}
		}()
	}
}

func (d *Downloader) fetchAndDecryptHLSSegment(
	ctx context.Context,
	task *events.Task,
	mediaSeq int,
	seg hlsSegmentItem,
	keys *hlsKeyCache,
) ([]byte, error) {
	rawBytes, _, fErr := d.fetchHLSBytes(ctx, seg.URL, task.Headers, seg.ByteOffset, seg.ByteLength)
	if fErr != nil {
		if ctx.Err() == nil {
			logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.fetchHLSBytes failed: %v", fErr)
		}
		return nil, fErr
	}

	if d.limiter != nil && len(rawBytes) > 0 {
		if limErr := d.limiter.WaitDownload(ctx, task.ID, len(rawBytes)); limErr != nil {
			if ctx.Err() == nil {
				logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.limiter.WaitDownload failed: %v", limErr)
			}
			return nil, limErr
		}
	}

	if strings.EqualFold(seg.KeyMethod, "AES-128") && seg.KeyURI != "" {
		keyBytes, kErr := keys.get(ctx, d, task.Headers, seg.KeyURI)
		if kErr != nil {
			logger.Errorf("[Downloader] Downloader.downloadHLSStream: getKey failed: %v", kErr)
			return nil, fmt.Errorf("HLS key fetch failed: %w", kErr)
		}
		decBytes, dErr := decryptAES128Segment(rawBytes, keyBytes, seg.KeyIV, mediaSeq+seg.Index)
		if dErr != nil {
			logger.Errorf("[Downloader] Downloader.downloadHLSStream: decryptAES128Segment failed: %v", dErr)
			return nil, fmt.Errorf("HLS segment decrypt failed: %w", dErr)
		}
		rawBytes = decBytes
	}
	return rawBytes, nil
}

func feedHLSSegments(
	ctx context.Context,
	segments []hlsSegmentItem,
	maxWindow int,
	nextWriteAtomic *atomic.Int64,
	pendingBytes *atomic.Int64,
	windowWake <-chan struct{},
	jobCh chan<- hlsSegmentItem,
) {
	defer close(jobCh)
	for _, seg := range segments {
		for {
			nw := int(nextWriteAtomic.Load())
			if seg.Index < nw+maxWindow && (seg.Index == nw || pendingBytes.Load() < maxHLSPendingBytes) {
				break
			}
			select {
			case <-ctx.Done():
				return
			case <-windowWake:
			}
		}
		select {
		case <-ctx.Done():
			return
		case jobCh <- seg:
		}
	}
}

func (d *Downloader) runHLSProgressTicker(
	ctx context.Context,
	task *events.Task,
	totalSegs int,
	completedSegs *atomic.Int64,
	doneTicker <-chan struct{},
) {
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	var lastDL int64
	var smoothSpeed float64
	lastDBSave := time.Now()
	for {
		select {
		case <-doneTicker:
			return
		case <-ctx.Done():
			return
		case <-ticker.C:
			lastDL, smoothSpeed, lastDBSave = d.publishHLSProgressTick(task, totalSegs, completedSegs.Load(), lastDL, smoothSpeed, lastDBSave)
		}
	}
}

func (d *Downloader) publishHLSProgressTick(
	task *events.Task,
	totalSegs int,
	doneCount int64,
	lastDL int64,
	smoothSpeed float64,
	lastDBSave time.Time,
) (int64, float64, time.Time) {
	curDL := atomic.LoadInt64(&task.Downloaded)
	inst := curDL - lastDL
	if inst < 0 {
		inst = 0
	}
	if smoothSpeed == 0 {
		smoothSpeed = float64(inst)
	} else {
		smoothSpeed = 0.65*float64(inst) + 0.35*smoothSpeed
	}
	task.SpeedDL = int64(smoothSpeed)
	if totalSegs > 0 && doneCount > 0 {
		task.Progress = float64(doneCount) / float64(totalSegs)
		// Estimate total byte size from average segment size, ensuring Size >= Downloaded
		estSize := (curDL / doneCount) * int64(totalSegs)
		if estSize < curDL {
			estSize = curDL
		}
		atomic.StoreInt64(&task.Size, estSize)
		if task.SpeedDL > 0 && estSize > curDL {
			task.ETA = (estSize - curDL) / task.SpeedDL
		} else {
			task.ETA = -1
		}
	} else {
		task.ETA = -1
	}

	snap := *task
	snap.Downloaded = curDL
	snap.Size = atomic.LoadInt64(&task.Size)
	if d.repo != nil && time.Since(lastDBSave) >= 5*time.Second {
		lastDBSave = time.Now()
		_ = d.repo.UpdateTask(&snap)
	}
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{Type: events.EventTaskProgress, Task: &snap})
	}
	return curDL, smoothSpeed, lastDBSave
}

func consumeHLSResults(
	outFile *os.File,
	task *events.Task,
	resCh <-chan hlsSegResult,
	nextWriteAtomic *atomic.Int64,
	pendingBytes *atomic.Int64,
	completedSegs *atomic.Int64,
	notifyWindow func(),
	cancelDownload context.CancelFunc,
) (int, error) {
	pending := make(map[int][]byte)
	nextWriteIdx := 0
	var firstErr error

	for res := range resCh {
		if res.err != nil {
			firstErr = res.err
			cancelDownload()
			break
		}
		pending[res.index] = res.data
		pendingBytes.Add(int64(len(res.data)))

		advanced := false
		for {
			chunk, ok := pending[nextWriteIdx]
			if !ok {
				break
			}
			delete(pending, nextWriteIdx)
			pendingBytes.Add(-int64(len(chunk)))
			if _, wErr := outFile.Write(chunk); wErr != nil {
				logger.Errorf("[Downloader] Downloader.downloadHLSStream: outFile.Write failed: %v", wErr)
				firstErr = fmt.Errorf("failed writing HLS segment %d: %w", nextWriteIdx, wErr)
				cancelDownload()
				break
			}
			atomic.AddInt64(&task.Downloaded, int64(len(chunk)))
			completedSegs.Add(1)
			nextWriteIdx++
			nextWriteAtomic.Store(int64(nextWriteIdx))
			advanced = true
		}
		if advanced {
			notifyWindow()
		}
		if firstErr != nil {
			logger.Errorf("[Downloader] Downloader.downloadHLSStream error: %v", firstErr)
			break
		}
	}
	return nextWriteIdx, firstErr
}

func (d *Downloader) finalizeHLSFile(task *events.Task, partPath string) {
	var renameErr error
	for i := 0; i < 5; i++ {
		if i > 0 {
			time.Sleep(time.Duration(i*35) * time.Millisecond)
		}
		_ = os.Remove(task.Destination)
		if err := os.Rename(partPath, task.Destination); err == nil {
			renameErr = nil
			break
		} else {
			renameErr = err
		}
	}
	if renameErr != nil {
		logger.Errorf("[Downloader] Downloader.downloadHLSStream: os.Rename failed: %v", renameErr)
		d.failTask(task, fmt.Errorf("failed to finalize HLS file: %w", renameErr))
		return
	}

	finalBytes := atomic.LoadInt64(&task.Downloaded)
	atomic.StoreInt64(&task.Size, finalBytes)
	task.Progress = 1.0
	task.SpeedDL = 0
	task.SpeedUL = 0
	task.ETA = 0
	task.Status = events.StatusCompleted
	doneSnap := *task
	doneSnap.Downloaded = finalBytes
	doneSnap.Size = finalBytes
	if d.repo != nil {
		_ = d.repo.UpdateTask(&doneSnap)
	}
	if d.eventBus != nil {
		d.eventBus.Publish(events.Event{Type: events.EventTaskCompleted, Task: &doneSnap})
	}
}
