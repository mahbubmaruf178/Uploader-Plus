//go:build !windows

package telegram

import "os/exec"

func hideCmdWindow(_ *exec.Cmd) {}
