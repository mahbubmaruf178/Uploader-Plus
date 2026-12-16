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
	serverOpts := app.Options{
		Host: opts.Host,
		Port: opts.Port,
	}

	if opts.ForceServer {
		return app.RunServer(serverOpts, func(rt *app.Runtime) {
			if opts.OpenBrowser {
				_ = OpenInBrowser(rt.URL)
			}
		})
	}

	if ok, reason := CanRunWebView(); !ok {
		logger.Warnf("[Desktop] Native WebView unavailable (%s) — falling back to HTTP/WebSocket server mode.", reason)
		fmt.Printf("[Uploader Plus] Native WebView unavailable (%s). Running in server mode...\n", reason)
		return app.RunServer(serverOpts, func(rt *app.Runtime) {
			fmt.Printf("[Uploader Plus] Web Console available at %s\n", rt.URL)
			if opts.OpenBrowser {
				_ = OpenInBrowser(rt.URL)
			}
		})
	}

	rt, err := app.StartBackend(serverOpts)
	if err != nil {
		return err
	}
	defer rt.Shutdown()

	versionStr := opts.Version
	if versionStr == "" {
		versionStr = version.Current
	}
	api.SetUpdateBuildHeadless(false)
	api.SetAutostartBuildHeadless(false)

	webviewDataPath := ""
	if absData, err := filepath.Abs(filepath.Join("data", "webview2")); err == nil {
		if mkErr := os.MkdirAll(absData, 0o755); mkErr == nil {
			webviewDataPath = absData
		}
	}

	shell := &desktopShell{
		rt:         rt,
		opts:       opts,
		versionStr: versionStr,
		iconBytes:  AppIconPNG(),
	}

	shell.wailsApp = application.New(application.Options{
		Name:        "Uploader Plus",
		Description: fmt.Sprintf("Multi-Protocol Download Engine & Cloud Automation Control Plane (v%s)", versionStr),
		Icon:        shell.iconBytes,
		Windows: application.WindowsOptions{
			WebviewUserDataPath: webviewDataPath,
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "com.uploaderplus.desktop.v3",
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				logger.Infof("[Desktop] Second instance launched (args=%v) — focusing existing window.", data.Args)
				shell.showMainWindow()
			},
		},
		OnShutdown: func() {
			// Ensure WebView window and tray are already closed before Wails finishes teardown;
			// backend shutdown runs cleanly via defer rt.Shutdown() immediately after wailsApp.Run() returns.
			if shell.tray != nil {
				shell.tray.Destroy()
				shell.tray = nil
			}
		},
		PanicHandler: func(details *application.PanicDetails) {
			var errVal any = "unknown desktop panic"
			var stack []byte
			if details != nil {
				if details.Error != nil {
					errVal = details.Error
				}
				if details.FullStackTrace != "" {
					stack = []byte(details.FullStackTrace)
				} else if details.StackTrace != "" {
					stack = []byte(details.StackTrace)
				}
			}
			reportPath := crashguard.WriteCrashReport("wails-desktop", errVal, stack)
			crashguard.SetPlannedExitCode(1)
			rt.Shutdown()
			if !crashguard.IsSupervised() {
				_ = updater.RestartSelf(os.Args[1:])
			}
			if reportPath != "" {
				fmt.Fprintf(os.Stderr, "[Uploader Plus] Desktop panic captured — recovering automatically. Report: %s\n", reportPath)
			}
			shell.quitApp()
		},
	})

	api.SetUpdateRestartHook(shell.quitApp)

	shell.mainWin = shell.wailsApp.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:               "main",
		Title:              "Uploader Plus",
		Width:              1360,
		Height:             860,
		MinWidth:           960,
		MinHeight:          640,
		URL:                rt.URL,
		BackgroundColour:   application.NewRGB(11, 15, 25),
		DevToolsEnabled:    opts.DevTools,
		UseApplicationMenu: false,
		Hidden:             opts.StartMinimized,
		KeyBindings: map[string]func(window application.Window){
			"F12": func(w application.Window) {
				if wv, ok := w.(*application.WebviewWindow); ok {
					wv.OpenDevTools()
				}
			},
		},
		Windows: application.WindowsWindow{
			Theme:       application.Dark,
			DisableMenu: true,
		},
		Linux: application.LinuxWindow{
			Icon: shell.iconBytes,
		},
	})

	shell.mainWin.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if shell.allowQuit.Load() {
			return
		}
		e.Cancel()
		shell.promptCloseAction()
	})

	shell.setupSystemTray()

	// Wire OS termination signals & unexpected HTTP server exit into Wails shutdown
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	go func() {
		defer signal.Stop(sigChan)
		select {
		case <-sigChan:
			shell.quitApp()
		case srvErr, ok := <-rt.ServeErr:
			if ok && srvErr != nil {
				logger.Errorf("[Desktop] Backend server stopped unexpectedly: %v", srvErr)
				shell.quitApp()
			}
		}
	}()

	if opts.OpenBrowser {
		_ = OpenInBrowser(rt.URL)
	}

	hideExplorerConsole(opts.StartMinimized)
	logger.Infof("[Desktop] Launching Wails v3 native desktop window for %s", rt.URL)
	runErr := func() (err error) {
		defer crashguard.RecoverWithCallback("wails-run", func(r any, reportPath string) {
			err = fmt.Errorf("wails runtime panicked: %v (report: %s)", r, reportPath)
		})
		return shell.wailsApp.Run()
	}()
	if runErr != nil {
		if !shell.allowQuit.Load() && crashguard.IsSupervised() {
			logger.Errorf("[Desktop] Wails v3 exited unexpectedly (%v) — triggering supervisor crash recovery.", runErr)
			crashguard.SetPlannedExitCode(1)
			return runErr
		}
		logger.Errorf("[Desktop] Wails v3 failed (%v) — falling back to HTTP/WebSocket server mode.", runErr)
		fmt.Printf("[Uploader Plus] WebView exited with error (%v). Continuing in server mode at %s...\n", runErr, rt.URL)
		<-sigChan
	}

	return nil
}
