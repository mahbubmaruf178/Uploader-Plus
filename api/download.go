package api

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/engine"
	httpEngine "uploaderplus/internal/engine/http"
	"uploaderplus/internal/events"
	"uploaderplus/internal/filemanager"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

// InitDownloadRoutes registers unified DownloadManager WebSocket endpoints.
func InitDownloadRoutes(router *sockr.Router) {
	router.On("download/add", handleDLAdd)
	router.On("download/add_batch", handleDLAdd)
	router.On("download/resolve", handleDLResolve)
	router.On("download/segments", handleDLSegments)
	router.On("download/pause", handleDLPause)
	router.On("download/resume", handleDLResume)
	router.On("download/delete", handleDLDelete)
	router.On("download/pause_all", handleDLPauseAll)
	router.On("download/resume_all", handleDLResumeAll)
	router.On("download/clear_completed", handleDLClearCompleted)
	router.On("download/update_url", handleDLUpdateURL)
	router.On("download/torrent_details", handleDLTorrentDetails)
	router.On("download/torrent_file_priority", handleDLTorrentFilePriority)
	router.On("download/torrent_action", handleDLTorrentAction)
	router.On("download/list", handleDLList)
	router.On("download/start_stream", handleDLStartStream)
	router.On("download/stop_stream", handleDLStopStream)
	router.On("download/set_limits", handleDLSetLimits)

	// Subscribe to event bus for immediate stream push notifications
	if engine.Instance != nil {
		bus := engine.Instance.EventBus()
		notifyHandler := func(evt events.Event) {
			broadcastDLStreamUpdate()
			// If a task ends, pauses, or fails, ensure any trailing bandwidth metrics settle to 0
			if evt.Type == events.EventTaskCompleted || evt.Type == events.EventTaskPaused || evt.Type == events.EventTaskFailed {
				time.AfterFunc(500*time.Millisecond, func() {
					broadcastDLStreamUpdate()
				})
			}
		}
		bus.Subscribe(events.EventTaskCreated, notifyHandler)
		bus.Subscribe(events.EventTaskProgress, func(evt events.Event) {
			broadcastDLTaskProgressThrottled(1000 * time.Millisecond)
		})
		bus.Subscribe(events.EventTaskCompleted, notifyHandler)
		bus.Subscribe(events.EventTaskFailed, notifyHandler)
		bus.Subscribe(events.EventTaskPaused, notifyHandler)
		bus.Subscribe(events.EventTaskResumed, notifyHandler)
		bus.Subscribe(events.EventTaskDeleted, notifyHandler)
	}
}

type batchAddItem struct {
	Name        string
	URL         string
	Magnet      string
	Destination string
	Engine      events.EngineType
	FileDataB64 string
	Headers     map[string]string
}

func splitNonEmptyLines(raw string) []string {
	var rawLines []string
	for _, line := range strings.Split(strings.ReplaceAll(raw, "\r\n", "\n"), "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed != "" {
			rawLines = append(rawLines, trimmed)
		}
	}

	var out []string
	for _, line := range rawLines {
		if len(out) > 0 && strings.HasPrefix(strings.ToLower(out[len(out)-1]), "magnet:?") &&
			!strings.HasPrefix(strings.ToLower(line), "magnet:") &&
			!strings.HasPrefix(strings.ToLower(line), "http://") &&
			!strings.HasPrefix(strings.ToLower(line), "https://") {
			// Continuation of a line-wrapped magnet link
			out[len(out)-1] += line
		} else {
			out = append(out, line)
		}
	}
	return out
}

func classifyLinkOrMagnet(entry string, defaultEngine events.EngineType) (urlOut string, magnetOut string, eng events.EngineType) {
	trimmed := strings.TrimSpace(entry)
	lower := strings.ToLower(trimmed)
	if strings.HasPrefix(lower, "magnet:") {
		// Clean internal newlines and spaces that can arise from copy-pasting
		cleaned := strings.ReplaceAll(trimmed, "\r", "")
		cleaned = strings.ReplaceAll(cleaned, "\n", "")
		cleaned = strings.ReplaceAll(cleaned, "\\u0026", "&")
		cleaned = strings.ReplaceAll(cleaned, "&amp;", "&")
		if strings.HasPrefix(strings.ToLower(cleaned), "magnet:?") {
			cleaned = "magnet:?" + strings.TrimSpace(cleaned[8:])
		}
		// Strip any trailing broken/incomplete tracker parameter like "&tr=udp:/" or trailing "&"
		for strings.HasSuffix(cleaned, "&") || strings.HasSuffix(cleaned, "&tr=") || strings.HasSuffix(cleaned, "&tr=udp:/") || strings.HasSuffix(cleaned, "&tr=udp:") || strings.HasSuffix(cleaned, "&tr=http:/") || strings.HasSuffix(cleaned, "&tr=http:") {
			if idx := strings.LastIndex(cleaned, "&"); idx != -1 {
				cleaned = cleaned[:idx]
			} else {
				break
			}
		}
		return "", cleaned, events.EngineTypeTorrent
	}
	if strings.HasSuffix(lower, ".torrent") || defaultEngine == events.EngineTypeTorrent {
		return trimmed, "", events.EngineTypeTorrent
	}
	return trimmed, "", events.EngineTypeHTTP
}

func handleDLAdd(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}

	name := sockr.PayloadAs[string](c.Payload, "name")
	dest := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "destination"))
	if dest != "" && dest != "./downloads" && dest != "downloads" && dest != `.\downloads` {
		safeDest, dErr := filemanager.ValidateSafePath(config.GetDownloadDir(), dest)
		if dErr != nil {
			c.JSON(http.StatusForbidden, map[string]any{"status": "error", "error": dErr.Error(), "message": dErr.Error()})
			return
		}
		dest = safeDest
	}
	engineStr := sockr.PayloadAs[string](c.Payload, "engine")
	connections := int(sockr.PayloadInt64(c.Payload, "connections"))
	headers := extractHeadersFromPayload(c.Payload)
	deleteAfterUpload := sockr.PayloadAs[bool](c.Payload, "deleteAfterUpload") || sockr.PayloadAs[bool](c.Payload, "delete_after_upload")
	forceRedownload := sockr.PayloadAs[bool](c.Payload, "forceRedownload") || sockr.PayloadAs[bool](c.Payload, "force_redownload")

	defaultEng := events.EngineTypeHTTP
	if strings.EqualFold(engineStr, "TORRENT") {
		defaultEng = events.EngineTypeTorrent
	}

	items := collectBatchAddItems(c, dest, name, defaultEng)
	if len(items) == 0 {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "no valid download URLs, magnet links, or .torrent files provided", "message": "no valid download URLs, magnet links, or .torrent files provided"})
		return
	}

	createdTasks, existingFiles, itemErrors := enqueueBatchAddItems(items, headers, connections, deleteAfterUpload, forceRedownload)

	if len(existingFiles) > 0 {
		if len(createdTasks) > 0 {
			broadcastDLStreamUpdate()
		}
		msg := fmt.Sprintf("%q already exists on disk. Do you want to re-download it?", existingFiles[0].Name)
		if len(existingFiles) > 1 {
			msg = fmt.Sprintf("%d files already exist on disk. Do you want to re-download them?", len(existingFiles))
		}
		c.JSON(http.StatusConflict, map[string]any{
			"status":       "exists",
			"existing":     existingFiles,
			"tasks":        createdTasks,
			"createdCount": len(createdTasks),
			"errors":       itemErrors,
			"message":      msg,
		})
		return
	}

	if len(createdTasks) == 0 {
		errMsg := "failed to create download tasks"
		if len(itemErrors) > 0 {
			errMsg = strings.Join(itemErrors, "; ")
		}
		logger.Errorf("[Download] All tasks in batch failed creation: %s", errMsg)
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": errMsg, "message": errMsg, "errors": itemErrors})
		return
	}

	msg := "Download task created successfully"
	if len(createdTasks) > 1 {
		msg = fmt.Sprintf("Added %d download tasks to queue!", len(createdTasks))
	}

	c.JSON(http.StatusOK, map[string]any{
		"status":  "ok",
		"task":    createdTasks[0],
		"tasks":   createdTasks,
		"count":   len(createdTasks),
		"errors":  itemErrors,
		"message": msg,
	})
	broadcastDLStreamUpdate()
}

func collectBatchAddItems(c *sockr.Ctx, dest, name string, defaultEng events.EngineType) []batchAddItem {
	items := collectExplicitBatchItems(c, dest, defaultEng)
	if len(items) == 0 {
		items = collectFallbackBatchItems(c, dest, name, defaultEng)
	}
	items = deduplicateBatchAddItems(items)
	if len(items) == 1 && items[0].Name == "" && name != "" {
		items[0].Name = name
	}
	return items
}

func collectExplicitBatchItems(c *sockr.Ctx, dest string, defaultEng events.EngineType) []batchAddItem {
	var items []batchAddItem
	if rawItems := sockr.PayloadAs[[]any](c.Payload, "items"); len(rawItems) > 0 {
		items = append(items, collectItemsFromRawItems(rawItems, dest, defaultEng)...)
	} else if rawURLs := sockr.PayloadAs[[]any](c.Payload, "urls"); len(rawURLs) > 0 {
		items = append(items, collectItemsFromRawLines(rawURLs, dest, defaultEng, false)...)
	}
	if rawMagnets := sockr.PayloadAs[[]any](c.Payload, "magnets"); len(rawMagnets) > 0 {
		items = append(items, collectItemsFromRawLines(rawMagnets, dest, events.EngineTypeTorrent, true)...)
	}
	if rawFiles := sockr.PayloadAs[[]any](c.Payload, "files"); len(rawFiles) > 0 {
		items = append(items, collectItemsFromRawFiles(rawFiles, dest)...)
	}
	return items
}

func collectItemsFromRawItems(rawItems []any, dest string, defaultEng events.EngineType) []batchAddItem {
	var items []batchAddItem
	for _, raw := range rawItems {
		im, ok := raw.(map[string]any)
		if !ok {
			continue
		}
		iURL, _ := im["url"].(string)
		iName, _ := im["name"].(string)
		if iURL == "" {
			continue
		}
		u, m, eng := classifyLinkOrMagnet(iURL, defaultEng)
		items = append(items, batchAddItem{
			Name:        iName,
			URL:         u,
			Magnet:      m,
			Destination: dest,
			Engine:      eng,
			Headers:     extractBatchItemHeaders(im),
		})
	}
	return items
}

func extractBatchItemHeaders(im map[string]any) map[string]string {
	hm, ok := im["headers"].(map[string]any)
	if !ok || len(hm) == 0 {
		return nil
	}
	itemHeaders := make(map[string]string)
	for hk, hv := range hm {
		if hs, ok := hv.(string); ok && hs != "" {
			itemHeaders[hk] = hs
		}
	}
	return itemHeaders
}

func collectItemsFromRawLines(rawList []any, dest string, defaultEng events.EngineType, forceMagnet bool) []batchAddItem {
	var items []batchAddItem
	for _, raw := range rawList {
		s, ok := raw.(string)
		if !ok {
			continue
		}
		for _, line := range splitNonEmptyLines(s) {
			u, m, eng := classifyLinkOrMagnet(line, defaultEng)
			if forceMagnet && m == "" && u != "" {
				m, u = u, ""
			}
			items = append(items, batchAddItem{URL: u, Magnet: m, Destination: dest, Engine: eng})
		}
	}
	return items
}

func collectItemsFromRawFiles(rawFiles []any, dest string) []batchAddItem {
	var items []batchAddItem
	for _, raw := range rawFiles {
		fm, ok := raw.(map[string]any)
		if !ok {
			continue
		}
		fName, _ := fm["name"].(string)
		fData, _ := fm["fileData"].(string)
		if fName != "" && fData != "" {
			items = append(items, batchAddItem{
				Name: fName, Destination: dest, Engine: events.EngineTypeTorrent, FileDataB64: fData,
			})
		}
	}
	return items
}

func collectFallbackBatchItems(c *sockr.Ctx, dest, name string, defaultEng events.EngineType) []batchAddItem {
	fileDataB64 := sockr.PayloadAs[string](c.Payload, "fileData")
	if fileDataB64 != "" && name != "" {
		return []batchAddItem{{
			Name: name, Destination: dest, Engine: events.EngineTypeTorrent, FileDataB64: fileDataB64,
		}}
	}
	var items []batchAddItem
	if urlStr := sockr.PayloadAs[string](c.Payload, "url"); urlStr != "" {
		items = append(items, collectItemsFromRawLines([]any{urlStr}, dest, defaultEng, false)...)
	}
	if magnet := sockr.PayloadAs[string](c.Payload, "magnet"); magnet != "" {
		items = append(items, collectItemsFromRawLines([]any{magnet}, dest, events.EngineTypeTorrent, true)...)
	}
	return items
}

func deduplicateBatchAddItems(items []batchAddItem) []batchAddItem {
	if len(items) <= 1 {
		return items
	}
	var uniqueItems []batchAddItem
	seen := make(map[string]bool)
	for _, it := range items {
		key := batchAddItemDedupKey(it)
		if key != "" {
			lowerKey := strings.ToLower(key)
			if seen[lowerKey] {
				continue
			}
			seen[lowerKey] = true
		}
		uniqueItems = append(uniqueItems, it)
	}
	return uniqueItems
}

func batchAddItemDedupKey(it batchAddItem) string {
	if key := strings.TrimSpace(it.URL); key != "" {
		return key
	}
	if key := strings.TrimSpace(it.Magnet); key != "" {
		return key
	}
	if it.FileDataB64 != "" {
		return "file:" + strings.TrimSpace(it.Name)
	}
	return ""
}

func enqueueBatchAddItems(
	items []batchAddItem,
	headers map[string]string,
	connections int,
	deleteAfterUpload, forceRedownload bool,
) ([]*events.Task, []*engine.ErrFileAlreadyExists, []string) {
	var createdTasks []*events.Task
	var existingFiles []*engine.ErrFileAlreadyExists
	var itemErrors []string

	for _, item := range items {
		targetURL := item.URL
		if item.FileDataB64 != "" && item.Name != "" {
			data, err := decodeTorrentBase64(item.FileDataB64)
			if err != nil {
				logger.Errorf("[Download] handleDLAdd: decodeTorrentBase64 failed: %v", err)
				itemErrors = append(itemErrors, fmt.Sprintf("%s: invalid torrent file data: %v", item.Name, err))
				continue
			}
			tmpPath := filepath.Join(config.GetDownloadDir(), filepath.Base(item.Name))
			if err := sockrWriteFile(tmpPath, data); err != nil {
				logger.Errorf("[Download] handleDLAdd: sockrWriteFile failed: %v", err)
				itemErrors = append(itemErrors, fmt.Sprintf("%s: failed saving torrent file: %v", item.Name, err))
				continue
			}
			targetURL = tmpPath
		}

		mergedHeaders := headers
		if len(item.Headers) > 0 {
			mergedHeaders = make(map[string]string)
			for k, v := range headers {
				mergedHeaders[k] = v
			}
			for k, v := range item.Headers {
				mergedHeaders[k] = v
			}
		}

		task, err := engine.Instance.CreateTaskWithOptions(
			context.Background(),
			item.Name,
			targetURL,
			item.Magnet,
			item.Destination,
			item.Engine,
			connections,
			mergedHeaders,
			deleteAfterUpload,
			forceRedownload,
		)
		if err != nil {
			var existsErr *engine.ErrFileAlreadyExists
			if errors.As(err, &existsErr) {
				existingFiles = append(existingFiles, existsErr)
				continue
			}
			logger.Errorf("[Download] Failed to create download task for %s: %v", item.Name, err)
			itemErrors = append(itemErrors, err.Error())
			continue
		}
		createdTasks = append(createdTasks, task)
	}

	return createdTasks, existingFiles, itemErrors
}

func extractHeadersFromPayload(payload *sockr.Message) map[string]string {
	headers := make(map[string]string)
	if hMap := sockr.PayloadAs[map[string]any](payload, "headers"); hMap != nil {
		for k, v := range hMap {
			if s, ok := v.(string); ok && s != "" {
				headers[k] = s
			}
		}
	}
	if ua := sockr.PayloadAs[string](payload, "userAgent"); ua != "" {
		headers["User-Agent"] = ua
	}
	if ref := sockr.PayloadAs[string](payload, "referer"); ref != "" {
		headers["Referer"] = ref
	}
	if cookie := sockr.PayloadAs[string](payload, "cookie"); cookie != "" {
		headers["Cookie"] = cookie
	}
	if auth := sockr.PayloadAs[string](payload, "authorization"); auth != "" {
		headers["Authorization"] = auth
	}
	if len(headers) == 0 {
		return nil
	}
	return headers
}

const (
	maxDLResolveBatchSize   = 50
	maxDLResolveConcurrency = 8
)

type dlResolveEntry struct {
	URL           string                       `json:"url"`
	Name          string                       `json:"name"`
	Size          int64                        `json:"size"`
	SupportsRange bool                         `json:"supportsRange"`
	ContentType   string                       `json:"contentType"`
	FinalURL      string                       `json:"finalUrl"`
	Extractor     string                       `json:"extractor,omitempty"`
	Title         string                       `json:"title,omitempty"`
	Thumbnail     string                       `json:"thumbnail,omitempty"`
	Duration      int                          `json:"duration,omitempty"`
	Formats       []httpEngine.ExtractedFormat `json:"formats,omitempty"`
	PlaylistURLs  []string                     `json:"playlistUrls,omitempty"`
	Headers       map[string]string            `json:"headers,omitempty"`
	IsHLS         bool                         `json:"isHls,omitempty"`
	Error         string                       `json:"error,omitempty"`
}

func parseDLResolveURLs(payload *sockr.Message) []string {
	var urls []string
	if rawList := sockr.PayloadAs[[]any](payload, "urls"); len(rawList) > 0 {
		for _, item := range rawList {
			if s, ok := item.(string); ok {
				urls = append(urls, splitNonEmptyLines(s)...)
			}
		}
	}
	if urlStr := sockr.PayloadAs[string](payload, "url"); urlStr != "" && len(urls) == 0 {
		urls = append(urls, splitNonEmptyLines(urlStr)...)
	}
	var httpURLs []string
	for _, u := range urls {
		lower := strings.ToLower(u)
		if strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") {
			httpURLs = append(httpURLs, u)
		}
	}
	return httpURLs
}

func resolveSingleHTTPEntry(ctx context.Context, u string, headers map[string]string) dlResolveEntry {
	if err := ctx.Err(); err != nil {
		return dlResolveEntry{URL: u, Name: filepath.Base(u), Error: err.Error()}
	}
	res, err := engine.Instance.ResolveHTTP(ctx, u, headers)
	if err != nil {
		logger.Errorf("[Download] handleDLResolve: engine.Instance.ResolveHTTP failed: %v", err)
		return dlResolveEntry{URL: u, Name: filepath.Base(u), Error: err.Error()}
	}
	return dlResolveEntry{
		URL:           u,
		Name:          res.Name,
		Size:          res.Size,
		SupportsRange: res.SupportsRange,
		ContentType:   res.ContentType,
		FinalURL:      res.FinalURL,
		Extractor:     res.Extractor,
		Title:         res.Title,
		Thumbnail:     res.Thumbnail,
		Duration:      res.Duration,
		Formats:       res.Formats,
		PlaylistURLs:  res.PlaylistURLs,
		Headers:       res.Headers,
		IsHLS:         res.IsHLS,
	}
}

func resolveHTTPBatch(ctx context.Context, httpURLs []string, headers map[string]string) []dlResolveEntry {
	results := make([]dlResolveEntry, len(httpURLs))
	numWorkers := len(httpURLs)
	if numWorkers > maxDLResolveConcurrency {
		numWorkers = maxDLResolveConcurrency
	}
	jobs := make(chan int, len(httpURLs))
	for i := range httpURLs {
		jobs <- i
	}
	close(jobs)

	var wg sync.WaitGroup
	for w := 0; w < numWorkers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for idx := range jobs {
				results[idx] = resolveSingleHTTPEntry(ctx, httpURLs[idx], headers)
			}
		}()
	}
	wg.Wait()
	return results
}

// handleDLResolve probes one or multiple HTTP URLs using Gopeed-style resource resolution
// (RFC 6266 Content-Disposition filename, Content-Length, Accept-Ranges, MIME type).
func handleDLResolve(c *sockr.Ctx) {
	if engine.Instance == nil {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": "DownloadManager not initialized", "message": "DownloadManager not initialized"})
		return
	}
	httpURLs := parseDLResolveURLs(c.Payload)
	if len(httpURLs) == 0 {
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": "missing valid HTTP/HTTPS url parameter", "message": "missing valid HTTP/HTTPS url parameter"})
		return
	}
	if len(httpURLs) > maxDLResolveBatchSize {
		msg := fmt.Sprintf("too many URLs in resolve batch (got %d, max %d)", len(httpURLs), maxDLResolveBatchSize)
		c.JSON(http.StatusBadRequest, map[string]any{"status": "error", "error": msg, "message": msg})
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
	defer cancel()

	results := resolveHTTPBatch(ctx, httpURLs, extractHeadersFromPayload(c.Payload))
	if len(results) == 1 && results[0].Error != "" {
		c.JSON(http.StatusInternalServerError, map[string]any{"status": "error", "error": results[0].Error, "message": results[0].Error})
		return
	}
	c.JSON(http.StatusOK, map[string]any{"status": "ok", "resource": results[0], "resources": results})
}

func sockrWriteFile(path string, data []byte) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Errorf("[Download] sockrWriteFile: os.MkdirAll failed: %v", err)
		return err
	}
	return os.WriteFile(path, data, 0644)
}
