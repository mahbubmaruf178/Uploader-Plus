package host_regiester

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/config"
)

// AccountQuota represents storage quota telemetry for a cloud host account.
type AccountQuota struct {
	Provider    string  `json:"provider"`
	Title       string  `json:"title"`
	Supported   bool    `json:"supported"`
	UsedBytes   int64   `json:"used_bytes"`
	TotalBytes  int64   `json:"total_bytes"`
	FreeBytes   int64   `json:"free_bytes"`
	UsedPercent float64 `json:"used_percent"`
	Error       string  `json:"error,omitempty"`
}

// SupportsAccountQuota reports whether a provider exposes a storage quota API.
func SupportsAccountQuota(hostname string) bool {
	switch CanonicalHostID(hostname) {
	case "google_drive", "onedrive", "dropbox", "pcloud", "protondrive":
		return true
	default:
		return false
	}
}

func finalizeQuota(q AccountQuota) AccountQuota {
	if q.TotalBytes > 0 {
		if q.FreeBytes == 0 && q.TotalBytes >= q.UsedBytes {
			q.FreeBytes = q.TotalBytes - q.UsedBytes
		}
		q.UsedPercent = (float64(q.UsedBytes) / float64(q.TotalBytes)) * 100.0
		if q.UsedPercent > 100 {
			q.UsedPercent = 100
		}
	}
	return q
}

// GetAccountQuota fetches real-time storage quota for a single configured cloud account.
func GetAccountQuota(ctx context.Context, hostname, title string) AccountQuota {
	prov := CanonicalHostID(hostname)
	res := AccountQuota{
		Provider:  prov,
		Title:     strings.TrimSpace(title),
		Supported: SupportsAccountQuota(prov),
	}
	if !res.Supported {
		return res
	}

	cfg, err := GetAccountConfig(prov, title)
	if err != nil {
		res.Error = err.Error()
		return res
	}

	qCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()

	switch prov {
	case "google_drive":
		return fetchGoogleDriveQuota(qCtx, *cfg, res)
	case "onedrive":
		return fetchOneDriveQuota(qCtx, *cfg, res)
	case "dropbox":
		return fetchDropboxQuota(qCtx, cfg, res)
	case "pcloud":
		return fetchPCloudQuota(qCtx, cfg, res)
	case "protondrive":
		mgr := NewProtonDriveManager(cfg)
		used, total, err := mgr.GetStorageQuota(qCtx)
		if err != nil {
			res.Error = err.Error()
			return res
		}
		res.UsedBytes = used
		res.TotalBytes = total
		return finalizeQuota(res)
	default:
		res.Supported = false
		return res
	}
}

func fetchGoogleDriveQuota(ctx context.Context, cfg UploadConfig, out AccountQuota) AccountQuota {
	mgr := NewGoogleDriveManager(cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		out.Error = err.Error()
		return out
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://www.googleapis.com/drive/v3/about?fields=storageQuota", nil)
	if err != nil {
		out.Error = err.Error()
		return out
	}
	req.Header.Set("Authorization", "Bearer "+tok)

	resp, err := (&http.Client{Timeout: 8 * time.Second}).Do(req)
	if err != nil {
		out.Error = err.Error()
		return out
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 32*1024))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		out.Error = fmt.Sprintf("HTTP %d", resp.StatusCode)
		return out
	}

	var parsed struct {
		StorageQuota struct {
			Limit string `json:"limit"`
			Usage string `json:"usage"`
		} `json:"storageQuota"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		out.Error = err.Error()
		return out
	}

	out.UsedBytes, _ = strconv.ParseInt(parsed.StorageQuota.Usage, 10, 64)
	out.TotalBytes, _ = strconv.ParseInt(parsed.StorageQuota.Limit, 10, 64)
	return finalizeQuota(out)
}

func fetchOneDriveQuota(ctx context.Context, cfg UploadConfig, out AccountQuota) AccountQuota {
	mgr := NewOneDriveManager(cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		out.Error = err.Error()
		return out
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, mgr.DriveBaseURL(), nil)
	if err != nil {
		out.Error = err.Error()
		return out
	}
	req.Header.Set("Authorization", "Bearer "+tok)

	resp, err := (&http.Client{Timeout: 8 * time.Second}).Do(req)
	if err != nil {
		out.Error = err.Error()
		return out
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 32*1024))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		out.Error = fmt.Sprintf("HTTP %d", resp.StatusCode)
		return out
	}

	var parsed struct {
		Quota struct {
			Total     int64 `json:"total"`
			Used      int64 `json:"used"`
			Remaining int64 `json:"remaining"`
		} `json:"quota"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		out.Error = err.Error()
		return out
	}

	out.UsedBytes = parsed.Quota.Used
	out.TotalBytes = parsed.Quota.Total
	out.FreeBytes = parsed.Quota.Remaining
	return finalizeQuota(out)
}

func fetchDropboxQuota(ctx context.Context, cfg *UploadConfig, out AccountQuota) AccountQuota {
	mgr := NewDropboxManager(cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		out.Error = err.Error()
		return out
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.dropboxapi.com/2/users/get_space_usage", bytes.NewReader([]byte("null")))
	if err != nil {
		out.Error = err.Error()
		return out
	}
	req.Header.Set("Authorization", "Bearer "+tok)
	req.Header.Set("Content-Type", "application/json")

	resp, err := (&http.Client{Timeout: 8 * time.Second}).Do(req)
	if err != nil {
		out.Error = err.Error()
		return out
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 32*1024))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		out.Error = fmt.Sprintf("HTTP %d", resp.StatusCode)
		return out
	}

	var parsed struct {
		Used       int64 `json:"used"`
		Allocation struct {
			Allocated int64 `json:"allocated"`
		} `json:"allocation"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		out.Error = err.Error()
		return out
	}

	out.UsedBytes = parsed.Used
	out.TotalBytes = parsed.Allocation.Allocated
	return finalizeQuota(out)
}

func fetchPCloudQuota(ctx context.Context, cfg *UploadConfig, out AccountQuota) AccountQuota {
	mgr := NewPCloudManager(cfg)
	authQ, err := mgr.ResolveAuthQuery(ctx)
	if err != nil {
		out.Error = err.Error()
		return out
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("https://%s/userinfo?%s", mgr.Hostname, authQ.Encode()), nil)
	if err != nil {
		out.Error = err.Error()
		return out
	}
	resp, err := (&http.Client{Timeout: 8 * time.Second}).Do(req)
	if err != nil {
		out.Error = err.Error()
		return out
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 32*1024))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		out.Error = fmt.Sprintf("HTTP %d", resp.StatusCode)
		return out
	}

	var parsed struct {
		Result    int    `json:"result"`
		Error     string `json:"error"`
		Quota     int64  `json:"quota"`
		UsedQuota int64  `json:"usedquota"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		out.Error = err.Error()
		return out
	}
	if parsed.Result != 0 {
		out.Error = parsed.Error
		return out
	}

	out.UsedBytes = parsed.UsedQuota
	out.TotalBytes = parsed.Quota
	return finalizeQuota(out)
}

// GetAllAccountsQuota queries storage quota concurrently across all configured accounts.
func GetAllAccountsQuota(ctx context.Context) []AccountQuota {
	hostsCfg, err := config.GetAllHostConfig()
	if err != nil || hostsCfg == nil {
		return nil
	}

	type workItem struct {
		provider string
		title    string
	}
	var items []workItem
	for _, drv := range ListDrivers() {
		if !SupportsAccountQuota(drv.Name) {
			continue
		}
		if slicePtr, err := GetServiceUploadsSlice(hostsCfg, drv.Name); err == nil && slicePtr != nil {
			for _, u := range *slicePtr {
				items = append(items, workItem{provider: drv.Name, title: u.Title})
			}
		}
	}

	results := make([]AccountQuota, len(items))
	sem := make(chan struct{}, 5)
	var wg sync.WaitGroup
	for i, item := range items {
		wg.Add(1)
		go func(idx int, w workItem) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			results[idx] = GetAccountQuota(ctx, w.provider, w.title)
		}(i, item)
	}
	wg.Wait()
	return results
}
