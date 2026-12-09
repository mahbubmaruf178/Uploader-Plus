//go:build !windows

package sysinfo

import (
	"bufio"
	"os"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
	"uploaderplus/pkg/logger"
)

var (
	cpuMu          sync.Mutex
	lastSampleTime time.Time
	lastIdle       uint64
	lastTotal      uint64
	cachedPercent  float64
)

// GetCPUUsage returns current CPU percentage usage on POSIX systems.
func GetCPUUsage() (CPUInfo, error) {
	numCPU := runtime.NumCPU()

	cpuMu.Lock()
	defer cpuMu.Unlock()

	now := time.Now()
	if !lastSampleTime.IsZero() && now.Sub(lastSampleTime) < 500*time.Millisecond {
		return CPUInfo{
			UsedPercent: cachedPercent,
			NumCPU:      numCPU,
		}, nil
	}

	file, err := os.Open("/proc/stat")
	if err != nil {
		logger.Errorf("[SysInfo] GetCPUUsage: os.Open failed: %v", err)
		return CPUInfo{UsedPercent: 0, NumCPU: numCPU}, nil
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := scanner.Text()
		if strings.HasPrefix(line, "cpu ") {
			fields := strings.Fields(line)[1:]
			var total uint64
			var idle uint64
			for i, field := range fields {
				val, _ := strconv.ParseUint(field, 10, 64)
				total += val
				if i == 3 || i == 4 { // idle + iowait
					idle += val
				}
			}

			if !lastSampleTime.IsZero() {
				totalDelta := total - lastTotal
				idleDelta := idle - lastIdle
				if totalDelta > 0 && totalDelta >= idleDelta {
					cachedPercent = float64(totalDelta-idleDelta) / float64(totalDelta) * 100.0
				}
			}

			lastIdle = idle
			lastTotal = total
			lastSampleTime = now
			break
		}
	}

	return CPUInfo{
		UsedPercent: cachedPercent,
		NumCPU:      numCPU,
	}, nil
}
