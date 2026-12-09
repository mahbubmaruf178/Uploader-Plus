//go:build windows

package sysinfo

import (
	"golang.org/x/sys/windows"
	"uploaderplus/pkg/logger"
)

// GetDiskSpace queries free drive storage and total volume capacity on Windows.
func GetDiskSpace(path string) (free int64, total int64) {
	var freeBytesAvailable uint64
	var totalNumberOfBytes uint64
	var totalNumberOfFreeBytes uint64

	pathPtr, err := windows.UTF16PtrFromString(path)
	if err != nil {
		logger.Errorf("[SysInfo] GetDiskSpace: windows.UTF16PtrFromString failed: %v", err)
		return 0, 0
	}

	err = windows.GetDiskFreeSpaceEx(pathPtr, &freeBytesAvailable, &totalNumberOfBytes, &totalNumberOfFreeBytes)
	if err != nil {
		logger.Errorf("[SysInfo] GetDiskSpace: windows.GetDiskFreeSpaceEx failed: %v", err)
		return 0, 0
	}
	return int64(freeBytesAvailable), int64(totalNumberOfBytes)
}
