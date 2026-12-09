package main

import (
	"os"

	"uploaderplus/internal/cli"
	"uploaderplus/internal/crashguard"
	"uploaderplus/pkg/logger"
)

func main() {
	defer crashguard.RecoverWithCallback("main", func(_ any, _ string) {
		logger.Shutdown()
		os.Exit(1)
	})
	cli.Execute()
}
