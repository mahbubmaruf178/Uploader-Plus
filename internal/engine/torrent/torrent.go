package torrent

// SessionItem represents a torrent entry saved to disk to allow session resumption.
type SessionItem struct {
	Magnet    string `json:"magnet"`
	FilePath  string `json:"filePath"`
	Paused    bool   `json:"paused"`
	InfoHash  string `json:"infoHash"`
	Completed bool   `json:"completed,omitempty"`
	Name      string `json:"name,omitempty"`
	Size      int64  `json:"size,omitempty"`
}

// TorrentStats defines real-time download and peer progress metrics for a torrent.
type Stats struct {
	Hash           string  `json:"hash"`
	Name           string  `json:"name"`
	Size           int64   `json:"size"`
	Progress       float64 `json:"progress"`
	Status         string  `json:"status"`
	DownloadSpeed  int64   `json:"downloadSpeed"`
	UploadSpeed    int64   `json:"uploadSpeed"`
	ETA            int64   `json:"eta"`
	PeersConnected int     `json:"peersConnected"`
	PeersTotal     int     `json:"peersTotal"`
	Seeders        int     `json:"seeders"`
	Ratio          float64 `json:"ratio"`
	SavePath       string  `json:"savePath"`
}

// FileStats describes individual file progress within a multi-file torrent.
type FileStats struct {
	Name     string  `json:"name"`
	Size     int64   `json:"size"`
	Progress float64 `json:"progress"`
}

// PeerStats describes connection and transfer stats for a BitTorrent peer.
type PeerStats struct {
	IP            string `json:"ip"`
	Client        string `json:"client"`
	DownloadSpeed int64  `json:"downloadSpeed"`
	UploadSpeed   int64  `json:"uploadSpeed"`
}

// GlobalStats provides overall transfer rate and disk space telemetry.
type GlobalStats struct {
	DownloadSpeed int64 `json:"downloadSpeed"`
	UploadSpeed   int64 `json:"uploadSpeed"`
	DiskFree      int64 `json:"diskFree"`
	DiskTotal     int64 `json:"diskTotal,omitempty"`
}
