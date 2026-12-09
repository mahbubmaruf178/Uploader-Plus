package sysinfo

import (
	"os"
	"testing"
)

func TestGetSystemInfo(t *testing.T) {
	wd, err := os.Getwd()
	if err != nil {
		t.Fatalf("failed to get working dir: %v", err)
	}

	info := GetSystemInfo(wd)

	if info.CPU.NumCPU <= 0 {
		t.Errorf("expected NumCPU > 0, got %d", info.CPU.NumCPU)
	}

	if info.RAM.TotalBytes <= 0 {
		t.Errorf("expected TotalBytes > 0, got %d", info.RAM.TotalBytes)
	}

	if info.Disk.TotalBytes <= 0 {
		t.Errorf("expected Disk TotalBytes > 0, got %d", info.Disk.TotalBytes)
	}
}
