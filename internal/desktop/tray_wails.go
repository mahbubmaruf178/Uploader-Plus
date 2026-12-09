//go:build !headless

package desktop

import (
	"context"
	"fmt"

	"uploaderplus/api"
	"uploaderplus/internal/autostart"
	"uploaderplus/internal/config"
	"uploaderplus/internal/engine"
	"uploaderplus/pkg/logger"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func (s *desktopShell) setupSystemTray() {
	tray := s.wailsApp.SystemTray.New()
	s.tray = tray
	tray.SetIcon(s.iconBytes)
	tray.SetTooltip(fmt.Sprintf("Uploader Plus — %s", s.rt.URL))

	tray.OnClick(func() {
		if s.mainWin.IsVisible() && !s.mainWin.IsMinimised() {
			s.mainWin.Focus()
		} else {
			s.showMainWindow()
		}
	})
	tray.OnDoubleClick(func() {
		s.showMainWindow()
	})

	trayMenu := s.wailsApp.NewMenu()
	trayMenu.Add("Show Uploader Plus").OnClick(func(_ *application.Context) {
		s.showMainWindow()
	})
	trayMenu.Add("Hide to Tray").OnClick(func(_ *application.Context) {
		s.mainWin.Hide()
	})
	trayMenu.AddSeparator()
	trayMenu.Add(fmt.Sprintf("Open in Browser (%s)", s.rt.URL)).OnClick(func(_ *application.Context) {
		_ = s.wailsApp.Browser.OpenURL(s.rt.URL)
	})
	trayMenu.Add("Open Downloads Folder").OnClick(func(_ *application.Context) {
		_ = OpenPathInExplorer(config.GetDownloadDir())
	})
	trayMenu.AddSeparator()
	trayMenu.Add("Pause All Downloads").OnClick(func(_ *application.Context) {
		if engine.Instance != nil {
			_ = engine.Instance.PauseAllTasks(context.Background())
		}
	})
	trayMenu.Add("Resume All Downloads").OnClick(func(_ *application.Context) {
		if engine.Instance != nil {
			_ = engine.Instance.ResumeAllTasks(context.Background())
		}
	})
	trayMenu.AddSeparator()

	// Cross-platform Autostart on PC boot/login toggle (starts silently minimized in tray)
	asStatus := autostart.GetStatus(false)
	autostartItem := trayMenu.AddCheckbox("Start on PC Boot (Minimized)", asStatus.Enabled)
	api.SetAutostartChangeHook(func(enabled bool) {
		autostartItem.SetChecked(enabled)
	})
	autostartItem.OnClick(func(_ *application.Context) {
		if autostartItem.Checked() {
			st, err := autostart.Enable(autostart.Options{
				Mode:      autostart.ModeDesktop,
				Minimized: true,
				Host:      s.opts.Host,
				Port:      s.opts.Port,
			})
			if err != nil {
				logger.Warnf("[Desktop] Failed to enable autostart: %v", err)
				autostartItem.SetChecked(false)
				return
			}
			api.BroadcastAutostartStatus(*st)
		} else {
			if err := autostart.Disable(); err != nil {
				logger.Warnf("[Desktop] Failed to disable autostart: %v", err)
				autostartItem.SetChecked(true)
				return
			}
			api.BroadcastAutostartStatus(autostart.GetStatus(false))
		}
	})

	pinItem := trayMenu.AddCheckbox("Always on Top", false)
	pinItem.OnClick(func(_ *application.Context) {
		next := !s.alwaysOnTop.Load()
		s.alwaysOnTop.Store(next)
		pinItem.SetChecked(next)
		s.mainWin.SetAlwaysOnTop(next)
	})

	trayMenu.AddSeparator()
	trayMenu.Add("Check for Updates...").OnClick(func(_ *application.Context) {
		s.checkAndPromptUpdate()
	})
	trayMenu.Add("About Uploader Plus").OnClick(func(_ *application.Context) {
		s.showAboutDialog()
	})
	trayMenu.Add("Quit Uploader Plus").OnClick(func(_ *application.Context) {
		s.quitApp()
	})
	tray.SetMenu(trayMenu)
}
