//go:build windows

package crashguard

import (
	"os"
	"os/exec"
	"strconv"
)

func forwardSignalToChild(p *os.Process, _ os.Signal) {
	if p == nil || p.Pid <= 0 {
		return
	}
	// Request graceful shutdown of child process tree on Windows
	_ = exec.Command("taskkill", "/PID", strconv.Itoa(p.Pid), "/T").Run()
}
