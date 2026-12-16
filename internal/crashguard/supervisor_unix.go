//go:build !windows

package crashguard

import "os"

func forwardSignalToChild(p *os.Process, sig os.Signal) {
	if p == nil {
		return
	}
	_ = p.Signal(sig)
}
