//go:build windows

package sysinfo

import (
	"runtime"
	"sync"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	procGetSystemTimes = modKernel32.NewProc("GetSystemTimes")

	cpuMu          sync.Mutex
	lastSampleTime time.Time
	lastIdle       uint64
	lastKernel     uint64
	lastUser       uint64
	cachedPercent  float64
)

func filetimeToUint64(ft windows.Filetime) uint64 {
	return (uint64(ft.HighDateTime) << 32) | uint64(ft.LowDateTime)
}

// GetCPUUsage returns current CPU percentage usage on Windows.
func GetCPUUsage() (CPUInfo, error) {
	numCPU := runtime.NumCPU()

	cpuMu.Lock()
	defer cpuMu.Unlock()

	now := time.Now()
	// Return cached percent within 500ms to calculate sensible delta without high-frequency spin
	if !lastSampleTime.IsZero() && now.Sub(lastSampleTime) < 500*time.Millisecond {
		return CPUInfo{
			UsedPercent: cachedPercent,
			NumCPU:      numCPU,
		}, nil
	}

	var idleTime, kernelTime, userTime windows.Filetime
	r1, _, err := procGetSystemTimes.Call(
		uintptr(unsafe.Pointer(&idleTime)),
		uintptr(unsafe.Pointer(&kernelTime)),
		uintptr(unsafe.Pointer(&userTime)),
	)
	if r1 == 0 {
		return CPUInfo{NumCPU: numCPU}, err
	}

	idle := filetimeToUint64(idleTime)
	kernel := filetimeToUint64(kernelTime)
	user := filetimeToUint64(userTime)

	if !lastSampleTime.IsZero() {
		idleDelta := idle - lastIdle
		kernelDelta := kernel - lastKernel
		userDelta := user - lastUser

		// kernelTime includes idleTime
		totalSys := kernelDelta + userDelta
		if totalSys > 0 && totalSys >= idleDelta {
			busy := totalSys - idleDelta
			cachedPercent = float64(busy) / float64(totalSys) * 100.0
		}
	}

	lastIdle = idle
	lastKernel = kernel
	lastUser = user
	lastSampleTime = now

	return CPUInfo{
		UsedPercent: cachedPercent,
		NumCPU:      numCPU,
	}, nil
}
