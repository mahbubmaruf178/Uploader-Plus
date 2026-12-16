//go:build !headless

package desktop

import (
	"fmt"
	"os"
	"os/signal"
	"path/filepath"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"uploaderplus/api"
	"uploaderplus/internal/app"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/updater"
	"uploaderplus/internal/version"
	"uploaderplus/pkg/logger"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// BuildMode identifies whether this binary includes the Wails v3 native WebView runtime.
const BuildMode = "desktop-wails-v3"

// desktopShell bundles shared Wails v3 handles used across window hooks, tray menus, and dialogs.
type desktopShell struct {
	wailsApp        *application.App
	mainWin         *application.WebviewWindow
	tray            *application.SystemTray
	rt              *app.Runtime
	opts            Options
	versionStr      string
	iconBytes       []byte
	allowQuit       atomic.Bool
	quitOnce        sync.Once
	closePromptOpen atomic.Bool
	alwaysOnTop     atomic.Bool
}

func (s *desktopShell) showMainWindow() {
	if s.mainWin == nil {
		return
	}
	if s.mainWin.IsMinimised() {
		s.mainWin.Restore()
	}
	s.mainWin.Show()
	s.mainWin.Focus()
}

func (s *desktopShell) quitApp() {
	s.quitOnce.Do(func() {
		s.allowQuit.Store(true)
		// Close WebView2 window and destroy tray FIRST while the Win32 message loop is still active
		// so Chrome_WidgetWin_0 unregisters cleanly (prevents Windows Error 1412 on exit).
		if s.tray != nil {
			s.tray.Destroy()
			s.tray = nil
		}
		if s.mainWin != nil {
			s.mainWin.Close()
		}
		go func() {
			time.Sleep(150 * time.Millisecond)
			if s.wailsApp != nil {
				s.wailsApp.Quit()
			}
		}()
	})
}

// RunDesktop starts the Uploader Plus backend server and launches the Wails v3 native desktop window
// with System Tray, close confirmation dialog (Minimize to Tray vs Exit), and Single Instance.
// On Linux (or any environment) where WebView/display is unavailable, it seamlessly falls back to app.RunServer.
func RunDesktop(opts Options) error {
	serverOpts := app.Options{Host: opts.Host, Port: opts.Port}
	if handled, err := runDesktopServerFallback(serverOpts, opts); handled {
		return err
	}

	rt, err := app.StartBackend(serverOpts)
	if err != nil {
		return err
	}
	defer rt.Shutdown()

	shell := newDesktopShell(rt, opts)
	api.SetUpdateRestartHook(shell.quitApp)
	shell.setupMainWindow()
	shell.setupSystemTray()
	sigChan := shell.watchShutdownSignals()

	if opts.OpenBrowser {
		_ = OpenInBrowser(rt.URL)
	}
	hideExplorerConsole(opts.StartMinimized)
	logger.Infof("[Desktop] Launching Wails v3 native desktop window for %s", rt.URL)
	return shell.runWailsLoop(sigChan)
}

func runDesktopServerFallback(serverOpts app.Options, opts Options) (bool, error) {
	if opts.ForceServer {
		return true, app.RunServer(serverOpts, func(rt *app.Runtime) {
			if opts.OpenBrowser {
				_ = OpenInBrowser(rt.URL)
			}
		})
	}
	if ok, reason := CanRunWebView(); !ok {
		logger.Warnf("[Desktop] Native WebView unavailable (%s) — falling back to HTTP/WebSocket server mode.", reason)
		fmt.Printf("[Uploader Plus] Native WebView unavailable (%s). Running in server mode...\n", reason)
		return true, app.RunServer(serverOpts, func(rt *app.Runtime) {
			fmt.Printf("[Uploader Plus] Web Console available at %s\n", rt.URL)
			if opts.OpenBrowser {
				_ = OpenInBrowser(rt.URL)
			}
		})
	}
	return false, nil
}

func newDesktopShell(rt *app.Runtime, opts Options) *desktopShell {
	versionStr := opts.Version
	if versionStr == "" {
		versionStr = version.Current
	}
	api.SetUpdateBuildHeadless(false)
	api.SetAutostartBuildHeadless(false)

	shell := &desktopShell{
		rt:         rt,
		opts:       opts,
		versionStr: versionStr,
		iconBytes:  AppIconPNG(),
	}
	shell.wailsApp = application.New(shell.appOptions())
	return shell
}

func resolveDesktopWebViewDataPath() string {
	absData, err := filepath.Abs(filepath.Join("data", "webview2"))
	if err != nil {
		return ""
	}
	if mkErr := os.MkdirAll(absData, 0o755); mkErr != nil {
		return ""
	}
	return absData
}

func (s *desktopShell) appOptions() application.Options {
	return application.Options{
		Name:        "Uploader Plus",
		Description: fmt.Sprintf("Multi-Protocol Download Engine & Cloud Automation Control Plane (v%s)", s.versionStr),
		Icon:        s.iconBytes,
		Windows:     application.WindowsOptions{WebviewUserDataPath: resolveDesktopWebViewDataPath()},
		Mac:         application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: false},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "com.uploaderplus.desktop.v3",
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				logger.Infof("[Desktop] Second instance launched (args=%v) — focusing existing window.", data.Args)
				s.showMainWindow()
			},
		},
		OnShutdown:   s.onShutdown,
		PanicHandler: s.handlePanic,
	}
}

func (s *desktopShell) onShutdown() {
	// Ensure WebView window and tray are already closed before Wails finishes teardown;
	// backend shutdown runs cleanly via defer rt.Shutdown() immediately after wailsApp.Run() returns.
	if s.tray != nil {
		s.tray.Destroy()
		s.tray = nil
	}
}

func (s *desktopShell) handlePanic(details *application.PanicDetails) {
	errVal, stack := extractPanicInfo(details)
	reportPath := crashguard.WriteCrashReport("wails-desktop", errVal, stack)
	crashguard.SetPlannedExitCode(1)
	s.rt.Shutdown()
	if !crashguard.IsSupervised() {
		_ = updater.RestartSelf(os.Args[1:])
	}
	if reportPath != "" {
		fmt.Fprintf(os.Stderr, "[Uploader Plus] Desktop panic captured — recovering automatically. Report: %s\n", reportPath)
	}
	s.quitApp()
}

func extractPanicInfo(details *application.PanicDetails) (any, []byte) {
	var errVal any = "unknown desktop panic"
	var stack []byte
	if details == nil {
		return errVal, stack
	}
	if details.Error != nil {
		errVal = details.Error
	}
	if details.FullStackTrace != "" {
		stack = []byte(details.FullStackTrace)
	} else if details.StackTrace != "" {
		stack = []byte(details.StackTrace)
	}
	return errVal, stack
}

func (s *desktopShell) setupMainWindow() {
	s.mainWin = s.wailsApp.Window.NewWithOptions(s.mainWindowOptions())
	s.mainWin.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if s.allowQuit.Load() {
			return
		}
		e.Cancel()
		s.promptCloseAction()
	})
}

func (s *desktopShell) mainWindowOptions() application.WebviewWindowOptions {
	return application.WebviewWindowOptions{
		Name:               "main",
		Title:              "Uploader Plus",
		Width:              1360,
		Height:             860,
		MinWidth:           960,
		MinHeight:          640,
		URL:                s.rt.URL,
		BackgroundColour:   application.NewRGB(11, 15, 25),
		DevToolsEnabled:    s.opts.DevTools,
		UseApplicationMenu: false,
		Hidden:             s.opts.StartMinimized,
		KeyBindings:        desktopKeyBindings(),
		Windows:            application.WindowsWindow{Theme: application.Dark, DisableMenu: true},
		Linux:              application.LinuxWindow{Icon: s.iconBytes},
	}
}

func desktopKeyBindings() map[string]func(application.Window) {
	return map[string]func(window application.Window){
		"F12": func(w application.Window) {
			if wv, ok := w.(*application.WebviewWindow); ok {
				wv.OpenDevTools()
			}
		},
	}
}

func (s *desktopShell) watchShutdownSignals() chan os.Signal {
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	go s.handleShutdownSignals(sigChan)
	return sigChan
}

func (s *desktopShell) handleShutdownSignals(sigChan chan os.Signal) {
	defer signal.Stop(sigChan)
	select {
	case <-sigChan:
		s.quitApp()
	case srvErr, ok := <-s.rt.ServeErr:
		if ok && srvErr != nil {
			logger.Errorf("[Desktop] Backend server stopped unexpectedly: %v", srvErr)
			s.quitApp()
		}
	}
}

func (s *desktopShell) runWailsLoop(sigChan <-chan os.Signal) error {
	runErr := s.runWailsWithRecovery()
	if runErr == nil {
		return nil
	}
	if !s.allowQuit.Load() && crashguard.IsSupervised() {
		logger.Errorf("[Desktop] Wails v3 exited unexpectedly (%v) — triggering supervisor crash recovery.", runErr)
		crashguard.SetPlannedExitCode(1)
		return runErr
	}
	logger.Errorf("[Desktop] Wails v3 failed (%v) — falling back to HTTP/WebSocket server mode.", runErr)
	fmt.Printf("[Uploader Plus] WebView exited with error (%v). Continuing in server mode at %s...\n", runErr, s.rt.URL)
	<-sigChan
	return nil
}

func (s *desktopShell) runWailsWithRecovery() (err error) {
	defer crashguard.RecoverWithCallback("wails-run", func(r any, reportPath string) {
		err = fmt.Errorf("wails runtime panicked: %v (report: %s)", r, reportPath)
	})
	return s.wailsApp.Run()
}
