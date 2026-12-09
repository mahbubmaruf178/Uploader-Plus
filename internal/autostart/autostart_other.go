//go:build !windows && !linux && !darwin

package autostart

import (
	"fmt"
	"runtime"
)

func Enable(opts Options) (*Status, error) {
	return nil, fmt.Errorf("autostart is not supported on %s", runtime.GOOS)
}

func Disable() error {
	return fmt.Errorf("autostart is not supported on %s", runtime.GOOS)
}

func GetStatus(isHeadless bool) Status {
	def := DefaultOptions(isHeadless)
	return Status{
		Enabled:   false,
		Supported: false,
		Platform:  runtime.GOOS,
		Method:    "unsupported",
		Mode:      def.Mode,
		Minimized: def.Minimized,
		Host:      def.Host,
		Port:      def.Port,
		Detail:    fmt.Sprintf("Autostart is not supported on %s.", runtime.GOOS),
	}
}
