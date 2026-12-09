//go:build !headless

package desktop

import (
	"context"
	"fmt"
	"os"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/updater"
	"uploaderplus/pkg/logger"
)

func (s *desktopShell) promptCloseAction() {
	if !s.closePromptOpen.CompareAndSwap(false, true) {
		return
	}

	go func() {
		defer crashguard.Recover("desktop-close-dialog")
		defer s.closePromptOpen.Store(false)

		dlg := s.wailsApp.Dialog.Question().
			AttachToWindow(s.mainWin).
			SetIcon(s.iconBytes).
			SetTitle("Close Uploader Plus").
			SetMessage("Do you want to minimize Uploader Plus to the system tray or exit completely?\n\nActive downloads and uploads continue running while minimized to the tray.")

		minimizeBtn := dlg.AddButton("Minimize to Tray")
		minimizeBtn.OnClick(func() {
			s.mainWin.Hide()
		})

		exitBtn := dlg.AddButton("Exit App")
		exitBtn.OnClick(func() {
			s.quitApp()
		})

		cancelBtn := dlg.AddButton("Cancel")
		cancelBtn.OnClick(func() {})

		dlg.SetDefaultButton(minimizeBtn)
		dlg.SetCancelButton(cancelBtn)
		dlg.Show()
	}()
}

func (s *desktopShell) showAboutDialog() {
	go func() {
		defer crashguard.Recover("desktop-about-dialog")
		s.wailsApp.Dialog.Info().
			AttachToWindow(s.mainWin).
			SetIcon(s.iconBytes).
			SetTitle("About Uploader Plus").
			SetMessage(fmt.Sprintf(
				"Uploader Plus v%s\nMode: Native Desktop (Wails v3)\nControl Plane: %s\nDownloads Folder: %s",
				s.versionStr, s.rt.URL, config.GetDownloadDir(),
			)).
			Show()
	}()
}

func (s *desktopShell) checkAndPromptUpdate() {
	go func() {
		defer crashguard.Recover("desktop-update-check")

		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		info, err := updater.Check(ctx, "", false)
		cancel()

		if err != nil {
			logger.Warnf("[Updater] Update check failed: %v", err)
			s.wailsApp.Dialog.Error().
				AttachToWindow(s.mainWin).
				SetIcon(s.iconBytes).
				SetTitle("Update Check Failed").
				SetMessage(fmt.Sprintf("Could not check for updates:\n%v", err)).
				Show()
			return
		}

		if !info.UpdateAvailable {
			s.wailsApp.Dialog.Info().
				AttachToWindow(s.mainWin).
				SetIcon(s.iconBytes).
				SetTitle("Uploader Plus is Up to Date").
				SetMessage(fmt.Sprintf("You are running the latest version (v%s).", info.CurrentVersion)).
				Show()
			return
		}

		notes := info.ReleaseNotes
		if len(notes) > 420 {
			notes = strings.TrimSpace(notes[:420]) + "..."
		}
		msg := fmt.Sprintf("A new version of Uploader Plus is available!\n\nCurrent: v%s  →  Latest: v%s", info.CurrentVersion, info.LatestVersion)
		if notes != "" {
			msg += "\n\nWhat's new:\n" + notes
		}

		dlg := s.wailsApp.Dialog.Question().
			AttachToWindow(s.mainWin).
			SetIcon(s.iconBytes).
			SetTitle(fmt.Sprintf("Update Available — v%s", info.LatestVersion)).
			SetMessage(msg)

		if info.AssetURL != "" {
			updateBtn := dlg.AddButton("Update & Restart")
			updateBtn.OnClick(func() {
				go func() {
					defer crashguard.Recover("desktop-update-apply")
					dlCtx, dlCancel := context.WithTimeout(context.Background(), 15*time.Minute)
					defer dlCancel()

					if _, applyErr := updater.Apply(dlCtx, info, nil); applyErr != nil {
						s.wailsApp.Dialog.Error().
							AttachToWindow(s.mainWin).
							SetIcon(s.iconBytes).
							SetTitle("Update Failed").
							SetMessage(fmt.Sprintf("Failed to install v%s:\n%v", info.LatestVersion, applyErr)).
							Show()
						return
					}
					if rErr := updater.RestartSelf(os.Args[1:]); rErr != nil {
						s.wailsApp.Dialog.Info().
							AttachToWindow(s.mainWin).
							SetIcon(s.iconBytes).
							SetTitle("Update Installed").
							SetMessage(fmt.Sprintf("Uploader Plus v%s has been installed. Please restart the app.", info.LatestVersion)).
							Show()
						return
					}
					s.quitApp()
				}()
			})
			dlg.SetDefaultButton(updateBtn)
		}

		if info.ReleaseURL != "" {
			notesBtn := dlg.AddButton("Release Notes")
			notesBtn.OnClick(func() {
				_ = s.wailsApp.Browser.OpenURL(info.ReleaseURL)
			})
		}

		laterBtn := dlg.AddButton("Later")
		dlg.SetCancelButton(laterBtn)
		dlg.Show()
	}()
}
