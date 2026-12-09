//go:build !windows

package sysinfo

import (
	"bufio"
	"os"
	"runtime"
	"strconv"
	"strings"
	"uploaderplus/pkg/logger"
)

// GetRAMUsage returns physical RAM metrics on POSIX systems.
func GetRAMUsage() (RAMInfo, error) {
	file, err := os.Open("/proc/meminfo")
	if err != nil {
		logger.Errorf("[SysInfo] GetRAMUsage: os.Open failed: %v", err)
		// Fallback for macOS/BSD using runtime
		var m runtime.MemStats
		runtime.ReadMemStats(&m)
		alloc := int64(m.Sys)
		return RAMInfo{
			TotalBytes:  alloc,
			UsedBytes:   int64(m.Alloc),
			FreeBytes:   alloc - int64(m.Alloc),
			UsedPercent: 0,
		}, nil
	}
	defer file.Close()

	var memTotal, memAvailable int64
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := scanner.Text()
		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		key := strings.TrimSuffix(fields[0], ":")
		val, _ := strconv.ParseInt(fields[1], 10, 64)
		valBytes := val * 1024

		switch key {
		case "MemTotal":
			memTotal = valBytes
		case "MemAvailable":
			memAvailable = valBytes
		}
	}

	used := memTotal - memAvailable
	var percent float64
	if memTotal > 0 {
		percent = float64(used) / float64(memTotal) * 100.0
	}

	return RAMInfo{
		TotalBytes:  memTotal,
		FreeBytes:   memAvailable,
		UsedBytes:   used,
		UsedPercent: percent,
	}, nil
}
