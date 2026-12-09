package api

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/host_regiester"
	sockr "uploaderplus/pkg/sockr"
)

// LinkHealthResult describes the reachability/availability check of an uploaded link.
type LinkHealthResult struct {
	TaskID     string `json:"task_id,omitempty"`
	URL        string `json:"url"`
	Status     string `json:"status"` // "alive" | "dead" | "unknown"
	HTTPStatus int    `json:"http_status"`
	Reason     string `json:"reason,omitempty"`
	CheckedAt  string `json:"checked_at"`
}

var (
	quotaCacheMu     sync.RWMutex
	quotaCacheItems  []host_regiester.AccountQuota
	quotaCacheExpiry time.Time
)

var deadLinkMarkers = []string{
	"file not found",
	"video not found",
	"video was deleted",
	"file was deleted",
	"has been removed",
	"file does not exist",
	"no longer available",
	"this video has been removed",
	"404 not found",
	"page not found",
	"oops! video not found",
}

// CheckLinkHealth probes an uploaded URL using a lightweight bounded HTTP GET
// and classifies it as "alive", "dead", or "unknown".
func CheckLinkHealth(ctx context.Context, taskID, rawURL string) LinkHealthResult {
	res := LinkHealthResult{
		TaskID:    taskID,
		URL:       strings.TrimSpace(rawURL),
		Status:    "unknown",
		CheckedAt: time.Now().Format(time.RFC3339),
	}
	if !strings.HasPrefix(res.URL, "http://") && !strings.HasPrefix(res.URL, "https://") {
		res.Reason = "invalid URL"
		return res
	}

	reqCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, res.URL, nil)
	if err != nil {
		res.Reason = err.Error()
		return res
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) UploaderPlus/2.0")
	req.Header.Set("Range", "bytes=0-4095")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		res.Reason = err.Error()
		return res
	}
	defer resp.Body.Close()

	res.HTTPStatus = resp.StatusCode
	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone || resp.StatusCode == http.StatusUnavailableForLegalReasons {
		res.Status = "dead"
		res.Reason = fmt.Sprintf("HTTP %d", resp.StatusCode)
		return res
	}

	if resp.StatusCode >= 200 && resp.StatusCode < 400 {
		ct := strings.ToLower(resp.Header.Get("Content-Type"))
		if strings.Contains(ct, "text/html") || strings.Contains(ct, "text/plain") || ct == "" {
			snippet, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
			lower := strings.ToLower(string(snippet))
			for _, marker := range deadLinkMarkers {
				if strings.Contains(lower, marker) {
					res.Status = "dead"
					res.Reason = "detected removed/missing file page"
					return res
				}
			}
		}
		res.Status = "alive"
		return res
	}

	res.Status = "unknown"
	res.Reason = fmt.Sprintf("HTTP %d", resp.StatusCode)
	return res
}

func handleHostQuota(c *sockr.Ctx) {
	hostname := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "hostname"))
	title := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))
	force := sockr.PayloadAs[bool](c.Payload, "force")

	if hostname != "" {
		q := host_regiester.GetAccountQuota(context.Background(), hostname, title)
		c.Write(sockr.Msg{
			"status": "ok",
			"quota":  q,
			"quotas": []host_regiester.AccountQuota{q},
		})
		return
	}

	if !force {
		quotaCacheMu.RLock()
		if time.Now().Before(quotaCacheExpiry) && quotaCacheItems != nil {
			cached := append([]host_regiester.AccountQuota(nil), quotaCacheItems...)
			quotaCacheMu.RUnlock()
			c.Write(sockr.Msg{
				"status": "ok",
				"quotas": cached,
				"cached": true,
			})
			return
		}
		quotaCacheMu.RUnlock()
	}

	quotas := host_regiester.GetAllAccountsQuota(context.Background())
	quotaCacheMu.Lock()
	quotaCacheItems = append([]host_regiester.AccountQuota(nil), quotas...)
	quotaCacheExpiry = time.Now().Add(60 * time.Second)
	quotaCacheMu.Unlock()

	c.Write(sockr.Msg{
		"status": "ok",
		"quotas": quotas,
		"cached": false,
	})
}

func handleUploadCheckLink(c *sockr.Ctx) {
	urlStr := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "url"))
	taskID := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "task_id"))
	if urlStr == "" {
		c.Write(sockr.Msg{"status": "error", "message": "url is required"})
		return
	}
	result := CheckLinkHealth(context.Background(), taskID, urlStr)
	c.Write(sockr.Msg{
		"status": "ok",
		"result": result,
	})
}

func handleUploadCheckLinksBatch(c *sockr.Ctx) {
	rawItems, _ := c.Payload.Data["items"].([]any)
	if len(rawItems) == 0 {
		c.Write(sockr.Msg{"status": "ok", "results": []LinkHealthResult{}})
		return
	}
	if len(rawItems) > 30 {
		rawItems = rawItems[:30]
	}

	type checkReq struct {
		taskID string
		url    string
	}
	reqs := make([]checkReq, 0, len(rawItems))
	for _, entry := range rawItems {
		m, ok := entry.(map[string]any)
		if !ok {
			continue
		}
		u, _ := m["url"].(string)
		tid, _ := m["task_id"].(string)
		if strings.TrimSpace(u) != "" {
			reqs = append(reqs, checkReq{taskID: strings.TrimSpace(tid), url: strings.TrimSpace(u)})
		}
	}

	results := make([]LinkHealthResult, len(reqs))
	sem := make(chan struct{}, 5)
	var wg sync.WaitGroup
	for i, r := range reqs {
		wg.Add(1)
		go func(idx int, item checkReq) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			results[idx] = CheckLinkHealth(context.Background(), item.taskID, item.url)
		}(i, r)
	}
	wg.Wait()

	c.Write(sockr.Msg{
		"status":  "ok",
		"results": results,
	})
}
