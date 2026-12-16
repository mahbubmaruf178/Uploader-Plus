package engine

import (
	"fmt"

	torrentengine "uploaderplus/internal/engine/torrent"
	"uploaderplus/internal/events"
	"uploaderplus/pkg/logger"
)

// getTorrentEngine retrieves the active Torrent Downloader engine.
func (m *DownloadManager) getTorrentEngine() (*torrentengine.Downloader, error) {
	if !m.IsBitTorrentEnabled() {
		return nil, fmt.Errorf("BitTorrent engine is disabled. Enable it in Settings -> BitTorrent Engine and restart the app.")
	}
	eng, err := m.registry.Get(events.EngineTypeTorrent)
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.getTorrentEngine: m.registry.Get failed: %v", err)
		return nil, err
	}
	tEng, ok := eng.(*torrentengine.Downloader)
	if !ok {
		return nil, fmt.Errorf("torrent engine unavailable")
	}
	return tEng, nil
}

// GetTorrentDetails returns files, peers, trackers, and piece info for a torrent task.
func (m *DownloadManager) GetTorrentDetails(id string) (map[string]any, error) {
	task, err := m.repo.GetTask(id)
	if err != nil || task == nil {
		return nil, fmt.Errorf("task %s not found", id)
	}

	tEng, err := m.getTorrentEngine()
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.GetTorrentDetails: m.getTorrentEngine failed: %v", err)
		return nil, err
	}
	return tEng.GetTorrentDetails(task.ID, task.InfoHash), nil
}

// SetTorrentFilePriority sets per-file priority ("skip", "normal", "high").
func (m *DownloadManager) SetTorrentFilePriority(id string, fileIndex int, priority string) error {
	task, err := m.repo.GetTask(id)
	if err != nil || task == nil {
		return fmt.Errorf("task %s not found", id)
	}

	tEng, err := m.getTorrentEngine()
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.SetTorrentFilePriority: m.getTorrentEngine failed: %v", err)
		return err
	}
	return tEng.SetFilePriority(task.ID, task.InfoHash, fileIndex, priority)
}

// PerformTorrentAction executes torrent actions: recheck, reannounce, toggle_sequential, toggle_first_last, add_trackers.
func (m *DownloadManager) PerformTorrentAction(id, action string, trackers []string) error {
	task, err := m.repo.GetTask(id)
	if err != nil || task == nil {
		return fmt.Errorf("task %s not found", id)
	}

	tEng, err := m.getTorrentEngine()
	if err != nil {
		logger.Errorf("[Engine] DownloadManager.PerformTorrentAction: m.getTorrentEngine failed: %v", err)
		return err
	}
	return tEng.PerformAction(task.ID, task.InfoHash, action, trackers)
}
