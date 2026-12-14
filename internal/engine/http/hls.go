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

// parseHLSMediaPlaylist parses a media playlist into ordered segment items.
func parseHLSMediaPlaylist(content string, baseURL *url.URL) (*hlsMediaPlaylist, error) {
	pl := &hlsMediaPlaylist{}
	if baseURL != nil {
		pl.PlaylistURL = baseURL.String()
	}

	scanner := bufio.NewScanner(strings.NewReader(content))

	var curKeyMethod string
	var curKeyURI string
	var curKeyIV []byte
	var curDuration float64
	var curByteOffset int64
	var curByteLen int64
	var nextAutoByteOffset int64

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}

		if strings.HasPrefix(line, "#EXT-X-MEDIA-SEQUENCE:") {
			val := strings.TrimSpace(strings.TrimPrefix(line, "#EXT-X-MEDIA-SEQUENCE:"))
			if seq, err := strconv.Atoi(val); err == nil && seq >= 0 {
				pl.MediaSequence = seq
			}
			continue
		}

		if strings.HasPrefix(line, "#EXT-X-MAP:") {
			attrs := parseHLSAttributes(strings.TrimPrefix(line, "#EXT-X-MAP:"))
			if uri, ok := attrs["URI"]; ok && uri != "" {
				pl.InitMapURL = resolveRelativeHLSURL(baseURL, uri)
			}
			if br, ok := attrs["BYTERANGE"]; ok && br != "" {
				length, offset := parseHLSByteRange(br, 0)
				pl.InitByteLen = length
				pl.InitByteStart = offset
			}
			continue
		}

		if strings.HasPrefix(line, "#EXT-X-KEY:") {
			attrs := parseHLSAttributes(strings.TrimPrefix(line, "#EXT-X-KEY:"))
			curKeyMethod = attrs["METHOD"]
			if curKeyMethod == "NONE" || curKeyMethod == "" {
				curKeyMethod = ""
				curKeyURI = ""
				curKeyIV = nil
			} else {
				if uri, ok := attrs["URI"]; ok {
					curKeyURI = resolveRelativeHLSURL(baseURL, uri)
				}
				if ivStr, ok := attrs["IV"]; ok {
					ivStr = strings.TrimPrefix(strings.TrimPrefix(ivStr, "0x"), "0X")
					if decoded, err := hex.DecodeString(ivStr); err == nil && len(decoded) == aes.BlockSize {
						curKeyIV = decoded
					}
				} else {
					curKeyIV = nil
				}
			}
			continue
		}

		if strings.HasPrefix(line, "#EXTINF:") {
			val := strings.TrimPrefix(line, "#EXTINF:")
			if comma := strings.IndexByte(val, ','); comma != -1 {
				val = val[:comma]
			}
			curDuration, _ = strconv.ParseFloat(strings.TrimSpace(val), 64)
			continue
		}

		if strings.HasPrefix(line, "#EXT-X-BYTERANGE:") {
			val := strings.TrimSpace(strings.TrimPrefix(line, "#EXT-X-BYTERANGE:"))
			curByteLen, curByteOffset = parseHLSByteRange(val, nextAutoByteOffset)
			nextAutoByteOffset = curByteOffset + curByteLen
			continue
		}

		if strings.HasPrefix(line, "#") {
			continue
		}

		segURL := resolveRelativeHLSURL(baseURL, line)
		idx := len(pl.Segments)
		seg := hlsSegmentItem{
			Index:      idx,
			URL:        segURL,
			Duration:   curDuration,
			KeyMethod:  curKeyMethod,
			KeyURI:     curKeyURI,
			KeyIV:      curKeyIV,
			ByteOffset: curByteOffset,
			ByteLength: curByteLen,
		}
		pl.Segments = append(pl.Segments, seg)
		pl.TotalDuration += curDuration

		curDuration = 0
		curByteOffset = 0
		curByteLen = 0
	}

	if len(pl.Segments) == 0 {
		return nil, fmt.Errorf("HLS playlist contains 0 media segments")
	}

	return pl, nil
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
	for {
		select {
		case <-ctx.Done():
			return nil, finalURL, ctx.Err()
		default:
		}
		n, rErr := resp.Body.Read(tmp)
		if n > 0 {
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
		d.failTask(task, fmt.Errorf("failed to create destination directory: %w", err))
		return
	}

	partPath := task.Destination + ".part"
	outFile, err := os.OpenFile(partPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0644)
	if err != nil {
		logger.Errorf("[Downloader] Downloader.downloadHLSStream: os.OpenFile failed: %v", err)
		d.failTask(task, fmt.Errorf("failed to create output file: %w", err))
		return
	}
	defer outFile.Close()

	// Truncating partPath starts from segment 0, so reset Downloaded counter to avoid double-counting on resume
	atomic.StoreInt64(&task.Downloaded, 0)

	// Write #EXT-X-MAP initialization segment first if present (fMP4 init header)
	if playlist.InitMapURL != "" {
		initBytes, _, initErr := d.fetchHLSBytes(ctx, playlist.InitMapURL, task.Headers, playlist.InitByteStart, playlist.InitByteLen)
		if initErr != nil {
			if ctx.Err() != nil {
				return
			}
			logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.fetchHLSBytes failed: %v", initErr)
			d.failTask(task, fmt.Errorf("failed to download HLS init segment: %w", initErr))
			return
		}
		if _, wErr := outFile.Write(initBytes); wErr != nil {
			logger.Errorf("[Downloader] Downloader.downloadHLSStream: outFile.Write failed: %v", wErr)
			d.failTask(task, fmt.Errorf("failed to write HLS init segment: %w", wErr))
			return
		}
		atomic.AddInt64(&task.Downloaded, int64(len(initBytes)))
	}

	workers := task.Connections
	if workers <= 0 {
		workers = DefaultSegmentsPerDownload
	}
	if workers > 16 {
		workers = 16
	}
	if workers > totalSegs {
		workers = totalSegs
	}

	var keyMu sync.Mutex
	keyCache := make(map[string][]byte)
	getKey := func(keyURI string) ([]byte, error) {
		keyMu.Lock()
		if k, ok := keyCache[keyURI]; ok {
			keyMu.Unlock()
			return k, nil
		}
		keyMu.Unlock()

		kBytes, _, kErr := d.fetchHLSBytes(ctx, keyURI, task.Headers, 0, 0)
		if kErr != nil {
			logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.fetchHLSBytes failed: %v", kErr)
			return nil, kErr
		}
		keyMu.Lock()
		keyCache[keyURI] = kBytes
		keyMu.Unlock()
		return kBytes, nil
	}

	// Sliding window buffer so segments are written in exact sequential order without holding all segments in RAM
	type segResult struct {
		index int
		data  []byte
		err   error
	}

	maxWindow := workers * 2
	if maxWindow < 4 {
		maxWindow = 4
	}
	const maxHLSPendingBytes int64 = 32 * 1024 * 1024

	jobCh := make(chan hlsSegmentItem, maxWindow)
	resCh := make(chan segResult, maxWindow)

	ctxDownload, cancelDownload := context.WithCancel(ctx)
	defer cancelDownload()

	var nextWriteAtomic atomic.Int64
	var pendingBytes atomic.Int64
	windowWake := make(chan struct{}, 1)
	notifyWindow := func() {
		select {
		case windowWake <- struct{}{}:
		default:
		}
	}

	sendResult := func(r segResult) bool {
		select {
		case resCh <- r:
			return true
		case <-ctxDownload.Done():
			return false
		}
	}

	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for seg := range jobCh {
				select {
				case <-ctxDownload.Done():
					return
				default:
				}

				rawBytes, _, fErr := d.fetchHLSBytes(ctxDownload, seg.URL, task.Headers, seg.ByteOffset, seg.ByteLength)
				if fErr != nil {
					if ctxDownload.Err() == nil {
						logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.fetchHLSBytes failed: %v", fErr)
					}
					sendResult(segResult{index: seg.Index, err: fErr})
					return
				}

				if d.limiter != nil && len(rawBytes) > 0 {
					if limErr := d.limiter.WaitDownload(ctxDownload, task.ID, len(rawBytes)); limErr != nil {
						if ctxDownload.Err() == nil {
							logger.Errorf("[Downloader] Downloader.downloadHLSStream: d.limiter.WaitDownload failed: %v", limErr)
						}
						sendResult(segResult{index: seg.Index, err: limErr})
						return
					}
				}

				if strings.EqualFold(seg.KeyMethod, "AES-128") && seg.KeyURI != "" {
					keyBytes, kErr := getKey(seg.KeyURI)
					if kErr != nil {
						logger.Errorf("[Downloader] Downloader.downloadHLSStream: getKey failed: %v", kErr)
						sendResult(segResult{index: seg.Index, err: fmt.Errorf("HLS key fetch failed: %w", kErr)})
						return
					}
					decBytes, dErr := decryptAES128Segment(rawBytes, keyBytes, seg.KeyIV, playlist.MediaSequence+seg.Index)
					if dErr != nil {
						logger.Errorf("[Downloader] Downloader.downloadHLSStream: decryptAES128Segment failed: %v", dErr)
						sendResult(segResult{index: seg.Index, err: fmt.Errorf("HLS segment decrypt failed: %w", dErr)})
						return
					}
					rawBytes = decBytes
				}

				if !sendResult(segResult{index: seg.Index, data: rawBytes}) {
					return
				}
			}
		}()
	}

	// Producer goroutine feeds segments with bounded lookahead so memory stays bounded
	go func() {
		defer close(jobCh)
		for _, seg := range playlist.Segments {
			for {
				nw := int(nextWriteAtomic.Load())
				if seg.Index < nw+maxWindow && (seg.Index == nw || pendingBytes.Load() < maxHLSPendingBytes) {
					break
				}
				select {
				case <-ctxDownload.Done():
					return
				case <-windowWake:
				}
			}
			select {
			case <-ctxDownload.Done():
				return
			case jobCh <- seg:
			}
		}
	}()

	go func() {
		wg.Wait()
		close(resCh)
	}()

	var completedSegs int64
	doneTicker := make(chan struct{})
	var tickerWG sync.WaitGroup
	tickerWG.Add(1)
	go func() {
		defer tickerWG.Done()
		ticker := time.NewTicker(1 * time.Second)
		defer ticker.Stop()
		var lastDL int64
		var smoothSpeed float64
		lastDBSave := time.Now()
		for {
			select {
			case <-doneTicker:
				return
			case <-ctxDownload.Done():
				return
			case <-ticker.C:
				curDL := atomic.LoadInt64(&task.Downloaded)
				doneCount := atomic.LoadInt64(&completedSegs)
				inst := curDL - lastDL
				if inst < 0 {
					inst = 0
				}
				lastDL = curDL
				if smoothSpeed == 0 {
					smoothSpeed = float64(inst)
				} else {
					smoothSpeed = 0.65*float64(inst) + 0.35*smoothSpeed
				}
				task.SpeedDL = int64(smoothSpeed)
				if totalSegs > 0 && doneCount > 0 {
					task.Progress = float64(doneCount) / float64(totalSegs)
					// Estimate total byte size from average segment size, ensuring Size >= Downloaded
					avgSeg := curDL / doneCount
					estSize := avgSeg * int64(totalSegs)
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
			}
		}
	}()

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
			atomic.AddInt64(&completedSegs, 1)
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
	pending = nil

	cancelDownload()
	wg.Wait()
	close(doneTicker)
	tickerWG.Wait()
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
