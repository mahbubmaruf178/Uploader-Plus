package api

import (
	"net/http"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/engine"
	"uploaderplus/internal/events"
	sockr "uploaderplus/pkg/sockr"
)

var (
	dlStreams   = make(map[string]dlStreamClient)
	dlStreamsMu sync.Mutex
)

type dlStreamClient struct {
	cancel chan struct{}
	ctx    *sockr.Ctx
}

type dlProgressItem struct {
	ID             string  `json:"id"`
	Progress       float64 `json:"progress"`
	Downloaded     int64   `json:"downloaded"`
	Size           int64   `json:"size"`
	SpeedDL        int64   `json:"speedDl"`
	SpeedUL        int64   `json:"speedUl"`
	ETA            int64   `json:"eta"`
	PeersConnected int     `json:"peersConnected,omitempty"`
	PeersTotal     int     `json:"peersTotal,omitempty"`
	Seeders        int     `json:"seeders,omitempty"`
}

var (
	dlProgressThrottleMu sync.Mutex
	dlProgressLastPush   time.Time
	dlProgressScheduled  bool
)

func broadcastDLTaskProgressThrottled(minInterval time.Duration) {
	dlStreamsMu.Lock()
	hasLegacyStreams := len(dlStreams) > 0
	dlStreamsMu.Unlock()
	hasTopicSubscribers := automotionHub != nil && automotionHub.TopicClientCount("downloads") > 0

	if !hasLegacyStreams && !hasTopicSubscribers {
		return
	}

	dlProgressThrottleMu.Lock()
	now := time.Now()
	elapsed := now.Sub(dlProgressLastPush)

	if elapsed >= minInterval {
		dlProgressLastPush = now
		dlProgressThrottleMu.Unlock()
		broadcastDLTaskProgress()
		return
	}

	if dlProgressScheduled {
		dlProgressThrottleMu.Unlock()
		return
	}

	dlProgressScheduled = true
	delay := minInterval - elapsed
	dlProgressThrottleMu.Unlock()

	time.AfterFunc(delay, func() {
		dlProgressThrottleMu.Lock()
		dlProgressLastPush = time.Now()
		dlProgressScheduled = false
		dlProgressThrottleMu.Unlock()

		broadcastDLTaskProgress()
	})
}

func broadcastDLTaskProgress() {
	if engine.Instance == nil {
		return
	}

	dlStreamsMu.Lock()
	hasLegacyStreams := len(dlStreams) > 0
	dlStreamsMu.Unlock()
	hasTopicSubscribers := automotionHub != nil && automotionHub.TopicClientCount("downloads") > 0

	if !hasLegacyStreams && !hasTopicSubscribers {
		return
	}

	activeTasks := engine.Instance.GetActiveTaskSnapshots()
	if len(activeTasks) == 0 {
		return
	}

	progressList := make([]dlProgressItem, 0, len(activeTasks))
	for _, t := range activeTasks {
		progressList = append(progressList, dlProgressItem{
			ID:             t.ID,
			Progress:       t.Progress,
			Downloaded:     t.Downloaded,
			Size:           t.Size,
			SpeedDL:        t.SpeedDL,
			SpeedUL:        t.SpeedUL,
			ETA:            t.ETA,
			PeersConnected: t.PeersConnected,
			PeersTotal:     t.PeersTotal,
			Seeders:        t.Seeders,
		})
	}

	payload := map[string]any{
		"tasks": progressList,
	}

	if automotionHub != nil {
		automotionHub.BroadcastTopic("downloads", "download/task-progress", payload)
		return
	}

	dlStreamsMu.Lock()
	defer dlStreamsMu.Unlock()
	for _, sc := range dlStreams {
		sc.ctx.WriteEvent("download/task-progress", payload)
	}
}

var (
	dlStreamThrottleMu sync.Mutex
	dlStreamLastPush   time.Time
	dlStreamScheduled  bool
)

func broadcastDLStreamUpdateThrottled(minInterval time.Duration) {
	dlStreamsMu.Lock()
	hasLegacyStreams := len(dlStreams) > 0
	dlStreamsMu.Unlock()
	hasTopicSubscribers := automotionHub != nil && automotionHub.TopicClientCount("downloads") > 0

	if !hasLegacyStreams && !hasTopicSubscribers {
		return
	}

	dlStreamThrottleMu.Lock()
	now := time.Now()
	elapsed := now.Sub(dlStreamLastPush)

	if elapsed >= minInterval {
		dlStreamLastPush = now
		dlStreamThrottleMu.Unlock()
		broadcastDLStreamUpdate()
		return
	}

	if dlStreamScheduled {
		dlStreamThrottleMu.Unlock()
		return
	}

	dlStreamScheduled = true
	delay := minInterval - elapsed
	dlStreamThrottleMu.Unlock()

	time.AfterFunc(delay, func() {
		dlStreamThrottleMu.Lock()
		dlStreamLastPush = time.Now()
		dlStreamScheduled = false
		dlStreamThrottleMu.Unlock()

		broadcastDLStreamUpdate()
	})
}

func classifyTaskCategory(t *events.Task) string {
	if t == nil {
		return "General"
	}
	if t.Category != "" && t.Category != "General" {
		return t.Category
	}
	name := strings.ToLower(t.Name)
	for _, ext := range []string{".mp4", ".mkv", ".avi", ".mov", ".wmv", ".flv", ".webm", ".m4v", ".ts", ".mp5", ".mpeg", ".mpg"} {
		if strings.HasSuffix(name, ext) {
			return "Video"
		}
	}
	if strings.Contains(name, "1080p") || strings.Contains(name, "720p") || strings.Contains(name, "480p") || strings.Contains(name, "2160p") {
		return "Video"
	}
	for _, ext := range []string{".zip", ".rar", ".7z", ".tar", ".gz", ".bz2", ".xz", ".iso", ".tgz"} {
		if strings.HasSuffix(name, ext) {
			return "Compressed"
		}
	}
	for _, ext := range []string{".mp3", ".flac", ".wav", ".aac", ".ogg", ".m4a", ".opus", ".wma"} {
		if strings.HasSuffix(name, ext) {
			return "Music"
		}
	}
	for _, ext := range []string{".exe", ".msi", ".dmg", ".pkg", ".deb", ".rpm", ".apk", ".appimage", ".bat", ".sh"} {
		if strings.HasSuffix(name, ext) {
			return "Programs"
		}
	}
	for _, ext := range []string{".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".epub", ".csv", ".md"} {
		if strings.HasSuffix(name, ext) {
			return "Documents"
		}
	}
	if t.Category != "" {
		return t.Category
	}
	return "General"
}

func buildDLStreamPayload() map[string]any {
	if engine.Instance == nil {
		return map[string]any{
			"status":          "ok",
			"tasks":           []*events.Task{},
			"total_count":     0,
			"status_counts":   map[string]int{"ALL": 0, "DOWNLOADING": 0, "QUEUED": 0, "PAUSED": 0, "COMPLETED": 0, "FAILED": 0},
			"category_counts": map[string]int{"ALL": 0, "Video": 0, "Compressed": 0, "Music": 0, "Programs": 0, "Documents": 0, "General": 0},
			"global":          map[string]any{},
		}
	}

	allTasks, err := engine.Instance.GetAllTasks()
	if err != nil || allTasks == nil {
		allTasks = []*events.Task{}
	}

	statusCounts := map[string]int{
		"ALL":         len(allTasks),
		"DOWNLOADING": 0,
		"QUEUED":      0,
		"PAUSED":      0,
		"COMPLETED":   0,
		"FAILED":      0,
	}

	catCounts := map[string]int{
		"ALL":        len(allTasks),
		"Video":      0,
		"Compressed": 0,
		"Music":      0,
		"Programs":   0,
		"Documents":  0,
		"General":    0,
	}

	var activeTasks []*events.Task
	for _, t := range allTasks {
		cat := classifyTaskCategory(t)
		catCounts[cat]++

		switch t.Status {
		case events.StatusDownloading, events.StatusStarting, events.StatusResuming:
			statusCounts["DOWNLOADING"]++
			activeTasks = append(activeTasks, t)
		case events.StatusQueued:
			statusCounts["QUEUED"]++
			activeTasks = append(activeTasks, t)
		case events.StatusPaused, events.StatusPausing:
			statusCounts["PAUSED"]++
		case events.StatusCompleted:
			statusCounts["COMPLETED"]++
		case events.StatusFailed, events.StatusCancelled:
			statusCounts["FAILED"]++
		}
	}

	if activeTasks == nil {
		activeTasks = []*events.Task{}
	}

	global := engine.Instance.GetGlobalStats()

	return map[string]any{
		"status":          "ok",
		"tasks":           activeTasks,
		"total_count":     len(allTasks),
		"status_counts":   statusCounts,
		"category_counts": catCounts,
		"global":          global,
	}
}

func broadcastDLStreamUpdate() {
	if engine.Instance == nil {
		return
	}

	dlStreamsMu.Lock()
	hasLegacyStreams := len(dlStreams) > 0
	dlStreamsMu.Unlock()
	hasTopicSubscribers := automotionHub != nil && automotionHub.TopicClientCount("downloads") > 0

	if !hasLegacyStreams && !hasTopicSubscribers {
		return
	}

	payload := buildDLStreamPayload()

	// Send to subscribers of topic "downloads" (avoid duplicating frames into legacy dlStreams)
	if automotionHub != nil {
		automotionHub.BroadcastTopic("downloads", "download/stats", payload)
		return
	}

	// Fallback for legacy dlStreams when hub is unavailable
	dlStreamsMu.Lock()
	defer dlStreamsMu.Unlock()
	for _, sc := range dlStreams {
		sc.ctx.WriteEvent("download/stats", payload)
	}
}

func handleDLStartStream(c *sockr.Ctx) {
	if c.Hub() != nil {
		c.Hub().Subscribe(c, "downloads")
	}

	dlStreamsMu.Lock()
	if oldClient, exists := dlStreams[c.UserID]; exists {
		close(oldClient.cancel)
		delete(dlStreams, c.UserID)
	}

	cancelChan := make(chan struct{})
	dlStreams[c.UserID] = dlStreamClient{cancel: cancelChan, ctx: c}
	dlStreamsMu.Unlock()

	// Send single initial snapshot upon subscribing
	sendDLStreamUpdate(c)

	go func(cc chan struct{}, uid string, clientCtx *sockr.Ctx) {
		select {
		case <-clientCtx.IsClientClose:
		case <-cc:
		}
		dlStreamsMu.Lock()
		if old, ok := dlStreams[uid]; ok && old.cancel == cc {
			delete(dlStreams, uid)
		}
		dlStreamsMu.Unlock()
	}(cancelChan, c.UserID, c)

	c.JSON(http.StatusOK, map[string]any{"status": "ok", "message": "Subscribed to download events"})
}

func handleDLStopStream(c *sockr.Ctx) {
	if c.Hub() != nil {
		c.Hub().Unsubscribe(c, "downloads")
	}

	dlStreamsMu.Lock()
	defer dlStreamsMu.Unlock()

	if sc, exists := dlStreams[c.UserID]; exists {
		close(sc.cancel)
		delete(dlStreams, c.UserID)
	}

	c.JSON(http.StatusOK, map[string]any{"status": "ok", "message": "Download stats streaming stopped"})
}

func sendDLStreamUpdate(c *sockr.Ctx) {
	if engine.Instance == nil {
		return
	}
	payload := buildDLStreamPayload()
	c.WriteEvent("download/stats", payload)
}
