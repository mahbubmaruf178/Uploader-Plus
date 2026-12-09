//go:build windows

package cli

import (
	"os"
	"strings"
	"syscall"
)

const (
	attachParentProcess = ^uintptr(0) // (DWORD)-1
	fileTypeUnknown     = 0x0000
	stdInputHandle      = ^uintptr(10) + 1 // (DWORD)-10
	stdOutputHandle     = ^uintptr(11) + 1 // (DWORD)-11
	stdErrorHandle      = ^uintptr(12) + 1 // (DWORD)-12
)

var (
	kernel32CLI       = syscall.NewLazyDLL("kernel32.dll")
	procAttachConsole = kernel32CLI.NewProc("AttachConsole")
	procGetFileType   = kernel32CLI.NewProc("GetFileType")
	procSetStdHandle  = kernel32CLI.NewProc("SetStdHandle")
)

// attachParentConsole attaches a -H=windowsgui Windows binary to its parent terminal
// (PowerShell, Windows Terminal, cmd.exe) when invoked with CLI arguments so commands
// like `uploaderplus version`, `--help`, `serve`, `daemon`, `autostart`, and `update`
// print normally while double-clicking uploaderplus.exe in Explorer never opens a console.
func attachParentConsole() {
	// Double-click from Explorer passes no arguments — never touch console handles.
	if len(os.Args) <= 1 {
		return
	}

	// Skip attaching for silent tray launch (e.g. Windows Startup registry entry).
	if strings.EqualFold(os.Args[1], "desktop") {
		for _, arg := range os.Args[2:] {
			if arg == "--minimized" {
				return
			}
		}
	}

	// If stdout/stderr are already redirected to pipes or files, keep them intact.
	stdoutNeedsConsole := isInvalidStdHandle(os.Stdout)
	stderrNeedsConsole := isInvalidStdHandle(os.Stderr)
	stdinNeedsConsole := isInvalidStdHandle(os.Stdin)
	if !stdoutNeedsConsole && !stderrNeedsConsole {
		return
	}

	r, _, _ := procAttachConsole.Call(attachParentProcess)
	if r == 0 {
		// Parent has no console (e.g. launched from Explorer shortcut or Startup registry).
		return
	}

	if stdoutNeedsConsole || stderrNeedsConsole {
		if conOut, err := os.OpenFile("CONOUT$", os.O_RDWR, 0); err == nil {
			if stdoutNeedsConsole {
				os.Stdout = conOut
				_, _, _ = procSetStdHandle.Call(stdOutputHandle, conOut.Fd())
			}
			if stderrNeedsConsole {
				os.Stderr = conOut
				_, _, _ = procSetStdHandle.Call(stdErrorHandle, conOut.Fd())
			}
		}
	}

	if stdinNeedsConsole {
		if conIn, err := os.OpenFile("CONIN$", os.O_RDONLY, 0); err == nil {
			os.Stdin = conIn
			_, _, _ = procSetStdHandle.Call(stdInputHandle, conIn.Fd())
		}
	}
}

func isInvalidStdHandle(f *os.File) bool {
	if f == nil {
		return true
	}
	fd := f.Fd()
	if fd == 0 || fd == ^uintptr(0) {
		return true
	}
	ft, _, _ := procGetFileType.Call(fd)
	return ft == fileTypeUnknown
}
