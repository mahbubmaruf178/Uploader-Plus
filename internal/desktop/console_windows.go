//go:build windows && !headless

package desktop

import (
	"syscall"

	"github.com/inconshreveable/mousetrap"
)

var (
	kernel32DLL      = syscall.NewLazyDLL("kernel32.dll")
	procFreeConsole  = kernel32DLL.NewProc("FreeConsole")
)

// hideExplorerConsole detaches the auto-created console window when the user double-clicks
// uploaderplus.exe from Windows Explorer or when launched minimized on PC boot, while keeping
// console output intact when invoked directly from PowerShell, Windows Terminal, or cmd.exe.
func hideExplorerConsole(startMinimized bool) {
	if startMinimized || mousetrap.StartedByExplorer() {
		_, _, _ = procFreeConsole.Call()
	}
}
