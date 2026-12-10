package cli

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"

	"uploaderplus/internal/config"
	"uploaderplus/internal/daemon"
	"uploaderplus/internal/desktop"
	"uploaderplus/internal/version"

	"github.com/spf13/cobra"
)

func newOpenCmd() *cobra.Command {
	var (
		host string
		port int
	)

	cmd := &cobra.Command{
		Use:     "open",
		Aliases: []string{"ui"},
		Short:   "Open the running Uploader Plus Web Console in the default browser",
		RunE: func(cmd *cobra.Command, args []string) error {
			targetURL := ""
			if !cmd.Flags().Changed("port") && !cmd.Flags().Changed("host") {
				if st, err := daemon.ReadState(); err == nil && st != nil && st.URL != "" {
					targetURL = st.URL
				}
			}
			if targetURL == "" {
				cfgHost, cfgPort := config.GetServerAddr()
				h := cfgHost
				p := cfgPort
				if cmd.Flags().Changed("host") && strings.TrimSpace(host) != "" {
					h = strings.TrimSpace(host)
				}
				if cmd.Flags().Changed("port") && port > 0 {
					p = port
				}
				if h == "" || h == "0.0.0.0" || h == "::" {
					h = "127.0.0.1"
				}
				targetURL = fmt.Sprintf("http://%s:%d", h, p)
			}
			fmt.Printf("Opening %s ...\n", targetURL)
			return desktop.OpenInBrowser(targetURL)
		},
	}

	cmd.Flags().StringVar(&host, "host", "", "Target host (defaults to config.toml ServerHost)")
	cmd.Flags().IntVarP(&port, "port", "p", 0, "Target port (defaults to config.toml ServerPort)")
	return cmd
}

func newConfigCmd() *cobra.Command {
	cfgCmd := &cobra.Command{
		Use:   "config",
		Short: "Inspect or update Uploader Plus configuration (config.toml)",
	}

	showCmd := &cobra.Command{
		Use:   "show",
		Short: "Print active runtime settings from config.toml",
		RunE: func(cmd *cobra.Command, args []string) error {
			settings, err := config.GetAppConfig()
			if err != nil {
				return err
			}
			raw, err := json.MarshalIndent(settings, "", "  ")
			if err != nil {
				return err
			}
			fmt.Println(string(raw))
			return nil
		},
	}

	pathCmd := &cobra.Command{
		Use:   "path",
		Short: "Display resolved config, SQLite DB, and download paths",
		RunE: func(cmd *cobra.Command, args []string) error {
			absCfg, _ := filepath.Abs(config.DefaultAppConfigPath)
			absDB, _ := filepath.Abs("./data/uploaderplus.db")
			fmt.Printf("Config File:   %s\n", absCfg)
			fmt.Printf("SQLite DB:     %s\n", absDB)
			fmt.Printf("Download Dir:  %s\n", config.GetDownloadDir())
			fmt.Printf("Daemon Logs:   %s\n", daemon.LogPath())
			return nil
		},
	}

	setDirCmd := &cobra.Command{
		Use:   "set-download-dir <path>",
		Short: "Set the default download directory in config.toml",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			target := strings.TrimSpace(args[0])
			if target == "" {
				return fmt.Errorf("download path cannot be empty")
			}
			settings, err := config.GetAppConfig()
			if err != nil {
				return err
			}
			settings.DownloadPath = target
			if err := config.SaveAppConfig(settings); err != nil {
				return err
			}
			fmt.Printf("Updated DownloadPath to %q (resolved: %s)\n", target, config.GetDownloadDir())
			return nil
		},
	}

	setPortCmd := &cobra.Command{
		Use:   "set-port <port>",
		Short: "Set the default server port (ServerPort) in config.toml",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			p, err := strconv.Atoi(strings.TrimSpace(args[0]))
			if err != nil || p <= 0 || p > 65535 {
				return fmt.Errorf("invalid port %q (must be 1-65535)", args[0])
			}
			settings, err := config.GetAppConfig()
			if err != nil {
				return err
			}
			settings.ServerPort = p
			config.EnsureAppDefaults(settings)
			if err := config.SaveAppConfig(settings); err != nil {
				return err
			}
			fmt.Printf("Updated ServerPort to %d in config.toml (bind: %s:%d)\n", p, settings.ServerHost, settings.ServerPort)
			return nil
		},
	}

	cfgCmd.AddCommand(showCmd, pathCmd, setDirCmd, setPortCmd)
	return cfgCmd
}

func newVersionCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "version",
		Short: "Show version, build mode, and runtime environment details",
		Run: func(cmd *cobra.Command, args []string) {
			wvOK, wvReason := desktop.CanRunWebView()
			wvStatus := "supported"
			if desktop.BuildMode == "headless-server" {
				wvStatus = "disabled (headless build)"
			} else if !wvOK {
				wvStatus = fmt.Sprintf("unavailable (%s — will auto-fallback to server)", wvReason)
			}
			fmt.Printf("Uploader Plus v%s\n", version.Current)
			fmt.Printf("  Build Mode: %s\n", desktop.BuildMode)
			fmt.Printf("  WebView:    %s\n", wvStatus)
			fmt.Printf("  Platform:   %s/%s\n", runtime.GOOS, runtime.GOARCH)
			fmt.Printf("  Go Version: %s\n", runtime.Version())
		},
	}
}
