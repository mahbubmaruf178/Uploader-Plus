package main

import (
	"os"

	"uploaderplus/internal/cli"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/updater"
	"uploaderplus/pkg/logger"
)

func main() {
	updater.WaitForParentExitIfNeeded()

	if handled, code := crashguard.RunSupervisorIfNeeded(os.Args[1:]); handled {
		os.Exit(code)
	}

	defer crashguard.RecoverWithCallback("main", func(_ any, _ string) {
		if !crashguard.IsSupervised() {
			_ = updater.RestartSelf(os.Args[1:])
		}
		logger.Shutdown()
		os.Exit(1)
	})
	cli.Execute()
	if code := crashguard.PlannedExitCode(); code != 0 {
		os.Exit(code)
	}
}
