package cli

import (
	"context"
	"fmt"
	"time"

	"uploaderplus/internal/daemon"
	"uploaderplus/internal/desktop"
	"uploaderplus/internal/updater"
	"uploaderplus/internal/version"

	"github.com/spf13/cobra"
)

func newUpdateCmd() *cobra.Command {
	var (
		checkOnly bool
		repo      string
		restart   bool
	)

	cmd := &cobra.Command{
		Use:     "update",
		Aliases: []string{"upgrade"},
		Short:   "Check for and install the latest Uploader Plus release from GitHub",
		RunE: func(cmd *cobra.Command, args []string) error {
			isHeadless := desktop.BuildMode == "headless-server"
			fmt.Printf("Checking for updates (current: v%s, repo: %s)...\n", version.Current, func() string {
				if repo != "" {
					return repo
				}
				return updater.Repo()
			}())

			ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
			info, err := updater.Check(ctx, repo, isHeadless)
			cancel()
			if err != nil {
				return err
			}

			if !info.UpdateAvailable {
				fmt.Printf("Uploader Plus is already up to date (v%s).\n", info.CurrentVersion)
				return nil
			}

			fmt.Printf("New version available: v%s -> v%s\n", info.CurrentVersion, info.LatestVersion)
			if info.ReleaseURL != "" {
				fmt.Printf("Release URL: %s\n", info.ReleaseURL)
			}
			if info.AssetName != "" {
				fmt.Printf("Asset:       %s (%.2f MB)\n", info.AssetName, float64(info.AssetSize)/1024/1024)
			}
			if checkOnly {
				return nil
			}

			dlCtx, dlCancel := context.WithTimeout(context.Background(), 15*time.Minute)
			defer dlCancel()

			exePath, err := updater.Apply(dlCtx, info, func(downloaded, total int64, pct float64) {
				if total > 0 {
					fmt.Printf("\rDownloading %s: %.1f%% (%.2f / %.2f MB)", info.AssetName, pct, float64(downloaded)/1024/1024, float64(total)/1024/1024)
				} else {
					fmt.Printf("\rDownloading %s: %.2f MB", info.AssetName, float64(downloaded)/1024/1024)
				}
			})
			fmt.Println()
			if err != nil {
				return err
			}

			fmt.Printf("Successfully updated %s to v%s!\n", exePath, info.LatestVersion)
			if restart {
				if st, err := daemon.ReadState(); err == nil && st != nil {
					fmt.Println("Restarting background daemon...")
					_ = daemon.Stop()
					if newSt, sErr := daemon.Start(st.Host, st.Port); sErr == nil {
						fmt.Printf("Daemon restarted (PID %d at %s)\n", newSt.PID, newSt.URL)
					} else {
						return sErr
					}
				}
			}
			return nil
		},
	}

	cmd.Flags().BoolVar(&checkOnly, "check", false, "Only check if a new version is available without installing")
	cmd.Flags().StringVar(&repo, "repo", "", "Override GitHub owner/repo (default: "+updater.Repo()+")")
	cmd.Flags().BoolVar(&restart, "restart", false, "Restart running background daemon after updating")
	return cmd
}
