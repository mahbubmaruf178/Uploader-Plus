package torrent

import (
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
	"uploaderplus/pkg/logger"
)

// Curated high-availability public BitTorrent trackers (inspired by Gopeed's bt/config.go & trackerslist).
var defaultPublicTrackers = []string{
	"udp://tracker.opentrackr.org:1337/announce",
	"udp://open.stealth.si:80/announce",
	"udp://tracker.torrent.eu.org:451/announce",
	"udp://exodus.desync.com:6969/announce",
	"udp://tracker.moeking.me:6969/announce",
	"udp://explodie.org:6969/announce",
	"udp://open.demonii.com:1337/announce",
	"udp://tracker.openbittorrent.com:6969/announce",
	"udp://p4p.arenabg.com:1337/announce",
	"udp://tracker.tiny-vps.com:6969/announce",
	"udp://tracker.dler.org:6969/announce",
	"udp://opentracker.io:6969/announce",
	"http://tracker.opentrackr.org:1337/announce",
	"https://tracker.tamersunion.org:443/announce",
	"https://tracker.gbitt.info:443/announce",
	"https://tracker.loligirl.cn:443/announce",
}

var (
	trackersMu     sync.RWMutex
	customTrackers []string
)

// DefaultTrackers returns the merged list of built-in and custom/fetched public trackers
// formatted as a 2D slice for anacrolix/torrent AddTrackers().
func DefaultTrackers() [][]string {
	trackersMu.RLock()
	defer trackersMu.RUnlock()

	seen := make(map[string]bool)
	var tiers [][]string

	for _, tr := range defaultPublicTrackers {
		tr = strings.TrimSpace(tr)
		if tr != "" && !seen[tr] {
			seen[tr] = true
			tiers = append(tiers, []string{tr})
		}
	}
	for _, tr := range customTrackers {
		tr = strings.TrimSpace(tr)
		if tr != "" && !seen[tr] {
			seen[tr] = true
			tiers = append(tiers, []string{tr})
		}
	}
	return tiers
}

// FlatTrackers returns all active trackers as a flat string slice.
func FlatTrackers() []string {
	tiers := DefaultTrackers()
	out := make([]string, 0, len(tiers))
	for _, t := range tiers {
		if len(t) > 0 {
			out = append(out, t[0])
		}
	}
	return out
}

// SetCustomTrackers replaces the user-supplied custom tracker list in memory.
func SetCustomTrackers(list []string) int {
	trackersMu.Lock()
	customTrackers = nil
	trackersMu.Unlock()
	if len(list) == 0 {
		return 0
	}
	return AddCustomTrackers(list)
}

// AddCustomTrackers appends user-supplied tracker URLs.
func AddCustomTrackers(list []string) int {
	trackersMu.Lock()
	defer trackersMu.Unlock()

	seen := make(map[string]bool)
	for _, t := range defaultPublicTrackers {
		seen[t] = true
	}
	for _, t := range customTrackers {
		seen[t] = true
	}

	added := 0
	for _, raw := range list {
		for _, line := range strings.Split(raw, "\n") {
			tr := strings.TrimSpace(line)
			if tr != "" && (strings.HasPrefix(tr, "udp://") || strings.HasPrefix(tr, "http://") || strings.HasPrefix(tr, "https://") || strings.HasPrefix(tr, "ws://") || strings.HasPrefix(tr, "wss://")) {
				if !seen[tr] {
					seen[tr] = true
					customTrackers = append(customTrackers, tr)
					added++
				}
			}
		}
	}
	return added
}

// RefreshPublicTrackers fetches the latest best trackers from ngosang/trackerslist (like Gopeed's daily tracker sync).
func RefreshPublicTrackers() (int, error) {
	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Get("https://raw.githubusercontent.com/ngosang/trackerslist/master/trackers_best.txt")
	if err != nil {
		logger.Errorf("[Torrent] RefreshPublicTrackers: client.Get failed: %v", err)
		return 0, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		logger.Errorf("[Torrent] RefreshPublicTrackers: io.ReadAll failed: %v", err)
		return 0, err
	}

	added := AddCustomTrackers([]string{string(body)})
	return added, nil
}
