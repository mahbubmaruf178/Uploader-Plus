//go:build !windows

package sysinfo

import (
	"golang.org/x/sys/unix"
	"uploaderplus/pkg/logger"
)

// GetDiskSpace queries free drive storage and total volume capacity on POSIX platforms.
func GetDiskSpace(path string) (free int64, total int64) {
	var stat unix.Statfs_t
	if err := unix.Statfs(path, &stat); err != nil {
		logger.Errorf("[SysInfo] GetDiskSpace: unix.Statfs failed: %v", err)
		return 0, 0
	}
	free = int64(uint64(stat.Bavail) * uint64(stat.Bsize))
	total = int64(uint64(stat.Blocks) * uint64(stat.Bsize))
	return free, total
}
