package sysinfo

// GetSystemInfo retrieves combined CPU, RAM, and Disk metrics.
func GetSystemInfo(diskPath string) SystemInfo {
	freeDisk, totalDisk := GetDiskSpace(diskPath)
	var diskUsedPercent float64
	if totalDisk > 0 && freeDisk <= totalDisk {
		diskUsedPercent = float64(totalDisk-freeDisk) / float64(totalDisk) * 100.0
	}

	ram, _ := GetRAMUsage()
	cpu, _ := GetCPUUsage()

	return SystemInfo{
		CPU: cpu,
		RAM: ram,
		Disk: DiskInfo{
			FreeBytes:   freeDisk,
			TotalBytes:  totalDisk,
			UsedPercent: diskUsedPercent,
		},
	}
}
