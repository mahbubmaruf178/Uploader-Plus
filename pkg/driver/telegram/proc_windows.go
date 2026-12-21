//go:build windows

package telegram

import (
	"os/exec"
	"syscall"
)

const createNoWindowFlag = 0x08000000

func hideCmdWindow(cmd *exec.Cmd) {
	if cmd == nil {
		return
	}
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CreationFlags: createNoWindowFlag,
		HideWindow:    true,
	}
}
