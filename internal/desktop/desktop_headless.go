//go:build headless

package desktop

import (
	"fmt"

	"uploaderplus/api"
	"uploaderplus/internal/app"
	"uploaderplus/pkg/logger"
)

// BuildMode identifies this binary as a pure-Go headless server build (zero WebView/CGO dependencies).
const BuildMode = "headless-server"

// RunDesktop in headless builds automatically runs the Uploader Plus HTTP/WebSocket app server.
func RunDesktop(opts Options) error {
	api.SetUpdateBuildHeadless(true)
	api.SetAutostartBuildHeadless(true)
	logger.Info("[Desktop] Headless build active (WebView not bundled) — starting HTTP/WebSocket server.")
	return app.RunServer(app.Options{
		Host: opts.Host,
		Port: opts.Port,
	}, func(rt *app.Runtime) {
		fmt.Printf("[Uploader Plus] Running in server mode at %s\n", rt.URL)
		if opts.OpenBrowser {
			_ = OpenInBrowser(rt.URL)
		}
	})
}
