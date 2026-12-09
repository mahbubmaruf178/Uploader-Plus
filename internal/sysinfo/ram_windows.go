//go:build windows

package sysinfo

import (
	"unsafe"

	"golang.org/x/sys/windows"
)

type memoryStatusEx struct {
	cbSize                  uint32
	dwMemoryLoad            uint32
	ullTotalPhys            uint64
	ullAvailPhys            uint64
	ullTotalPageFile        uint64
	ullAvailPageFile        uint64
	ullTotalVirtual         uint64
	ullAvailVirtual         uint64
	ullAvailExtendedVirtual uint64
}

var (
	modKernel32              = windows.NewLazySystemDLL("kernel32.dll")
	procGlobalMemoryStatusEx = modKernel32.NewProc("GlobalMemoryStatusEx")
)

// GetRAMUsage returns physical RAM metrics on Windows.
func GetRAMUsage() (RAMInfo, error) {
	var mem memoryStatusEx
	mem.cbSize = uint32(unsafe.Sizeof(mem))

	r1, _, err := procGlobalMemoryStatusEx.Call(uintptr(unsafe.Pointer(&mem)))
	if r1 == 0 {
		return RAMInfo{}, err
	}

	total := int64(mem.ullTotalPhys)
	free := int64(mem.ullAvailPhys)
	used := total - free
	var percent float64
	if total > 0 {
		percent = float64(used) / float64(total) * 100.0
	}

	return RAMInfo{
		TotalBytes:  total,
		FreeBytes:   free,
		UsedBytes:   used,
		UsedPercent: percent,
	}, nil
}
