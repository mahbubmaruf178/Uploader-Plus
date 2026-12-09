package cli

import (
	"fmt"

	"uploaderplus/internal/autostart"
	"uploaderplus/internal/desktop"

	"github.com/spf13/cobra"
)

func newAutostartCmd(resolveBind func(*cobra.Command, string, int, bool) (string, int)) *cobra.Command {
	isHeadless := desktop.BuildMode == "headless-server"

	asCmd := &cobra.Command{
		Use:     "autostart",
		Aliases: []string{"autorun", "startup", "boot"},
		Short:   "Configure Uploader Plus to launch automatically on PC start/boot",
	}

	var (
		mode      string
		minimized bool
		host      string
		port      int
		bindAll   bool
	)

	defaultMode := string(autostart.ModeDesktop)
	if isHeadless {
		defaultMode = string(autostart.ModeServer)
	}

	enableCmd := &cobra.Command{
		Use:   "enable",
		Short: "Enable automatic startup when the PC boots / you sign in",
		RunE: func(cmd *cobra.Command, args []string) error {
			h, p := resolveBind(cmd, host, port, bindAll)
			st, err := autostart.Enable(autostart.Options{
				Mode:      autostart.Mode(mode),
				Minimized: minimized,
				Host:      h,
				Port:      p,
			})
			if err != nil {
				return err
			}
			fmt.Println("Uploader Plus autorun enabled:")
			printAutostartStatus(*st)
			return nil
		},
	}
	enableCmd.Flags().StringVar(&mode, "mode", defaultMode, "Launch mode on boot: 'desktop' (tray app) or 'server' (background server)")
	enableCmd.Flags().BoolVar(&minimized, "minimized", true, "Start desktop app hidden in the system tray (only used in desktop mode)")
	enableCmd.Flags().StringVar(&host, "host", "", "Host/IP to bind on startup (defaults to config.toml ServerHost)")
	enableCmd.Flags().IntVarP(&port, "port", "p", 0, "Server port on startup (defaults to config.toml ServerPort)")
	enableCmd.Flags().BoolVar(&bindAll, "all", false, "Bind to 0.0.0.0 on startup for LAN/remote access")

	disableCmd := &cobra.Command{
		Use:   "disable",
		Short: "Disable automatic startup on PC boot",
		RunE: func(cmd *cobra.Command, args []string) error {
			if err := autostart.Disable(); err != nil {
				return err
			}
			fmt.Println("Uploader Plus autorun disabled.")
			return nil
		},
	}

	statusCmd := &cobra.Command{
		Use:   "status",
		Short: "Show current PC startup / autorun configuration",
		RunE: func(cmd *cobra.Command, args []string) error {
			st := autostart.GetStatus(isHeadless)
			printAutostartStatus(st)
			return nil
		},
	}

	asCmd.AddCommand(enableCmd, disableCmd, statusCmd)
	return asCmd
}

func printAutostartStatus(st autostart.Status) {
	state := "DISABLED"
	if st.Enabled {
		state = "ENABLED"
	}
	fmt.Printf("  Status:   %s\n", state)
	fmt.Printf("  Platform: %s (%s)\n", st.Platform, st.Method)
	if st.Enabled {
		fmt.Printf("  Mode:     %s\n", st.Mode)
		if st.Mode == autostart.ModeDesktop {
			fmt.Printf("  Tray:     minimized=%t\n", st.Minimized)
		}
		fmt.Printf("  Bind:     %s:%d\n", st.Host, st.Port)
		if st.Command != "" {
			fmt.Printf("  Command:  %s\n", st.Command)
		}
	}
	if st.Location != "" {
		fmt.Printf("  Location: %s\n", st.Location)
	}
	if st.Detail != "" {
		fmt.Printf("  Note:     %s\n", st.Detail)
	}
}
