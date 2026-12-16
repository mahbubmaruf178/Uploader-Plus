//go:build windows

package updater

import (
	"os/exec"
	"syscall"
	"time"
)

func configureDetachedRelaunch(cmd *exec.Cmd) {
	if cmd == nil {
		return
	}
	const createNewProcessGroup = 0x00000200
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CreationFlags: createNewProcessGroup,
	}
}

func waitForPIDExit(pid int, timeout time.Duration) {
	const synchronize = 0x00100000
	h, err := syscall.OpenProcess(synchronize, false, uint32(pid))
	if err != nil {
		return
	}
	defer syscall.CloseHandle(h)
	ms := uint32(timeout.Milliseconds())
	_, _ = syscall.WaitForSingleObject(h, ms)
}
