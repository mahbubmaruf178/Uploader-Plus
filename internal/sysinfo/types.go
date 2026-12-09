package sysinfo

// DiskInfo represents storage capacity metrics.
type DiskInfo struct {
	FreeBytes   int64   `json:"free_bytes"`
	TotalBytes  int64   `json:"total_bytes"`
	UsedPercent float64 `json:"used_percent"`
}

// RAMInfo represents physical memory usage metrics.
type RAMInfo struct {
	TotalBytes  int64   `json:"total_bytes"`
	FreeBytes   int64   `json:"free_bytes"`
	UsedBytes   int64   `json:"used_bytes"`
	UsedPercent float64 `json:"used_percent"`
}

// CPUInfo represents processor utilization and topology metrics.
type CPUInfo struct {
	UsedPercent float64 `json:"used_percent"`
	NumCPU      int     `json:"num_cpu"`
}

// SystemInfo encapsulates comprehensive machine telemetry.
type SystemInfo struct {
	CPU  CPUInfo  `json:"cpu"`
	RAM  RAMInfo  `json:"ram"`
	Disk DiskInfo `json:"disk"`
}
