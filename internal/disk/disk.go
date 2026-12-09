package disk

import "uploaderplus/internal/sysinfo"

// GetDiskSpace delegates to sysinfo.GetDiskSpace for backward compatibility.
func GetDiskSpace(path string) (free int64, total int64) {
	return sysinfo.GetDiskSpace(path)
}
