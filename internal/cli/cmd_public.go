package cli

import (
	"fmt"
	"net"

	"uploaderplus/internal/app"
	"uploaderplus/internal/config"
	"uploaderplus/internal/desktop"

	"github.com/spf13/cobra"
)

type publicCmdFlags struct {
	port   int
	runNow bool
	server bool
}

func newPublicCmd() *cobra.Command {
	flags := &publicCmdFlags{}
	publicCmd := newPublicRootCmd(flags)
	publicCmd.AddCommand(
		newPublicEnableCmd(flags),
		newPublicDisableCmd(),
		newPublicStatusCmd(),
	)
	return publicCmd
}

func bindPublicFlags(cmd *cobra.Command, flags *publicCmdFlags, runDesc string) {
	cmd.Flags().IntVarP(&flags.port, "port", "p", 0, "Also update ServerPort in config.toml (1-65535)")
	cmd.Flags().BoolVar(&flags.runNow, "run", false, runDesc)
	cmd.Flags().BoolVar(&flags.server, "server", false, "When used with --run, start in headless server mode")
}

func newPublicRootCmd(flags *publicCmdFlags) *cobra.Command {
	cmd := &cobra.Command{
		Use:     "public",
		Aliases: []string{"expose", "lan"},
		Short:   "Bind Uploader Plus to 0.0.0.0 in config.toml so it is accessible over your IP address",
		Long: `Configure ServerHost = "0.0.0.0" in config.toml so Uploader Plus accepts connections from
other devices on your local network or public IP address.

Examples:
  uploaderplus public              # Enable 0.0.0.0 in config.toml on the configured port
  uploaderplus public -p 9090      # Enable 0.0.0.0 and set ServerPort = 9090 in config.toml
  uploaderplus public --run        # Enable 0.0.0.0 and start Uploader Plus immediately
  uploaderplus public disable      # Restrict back to 127.0.0.1 (localhost only)
  uploaderplus public status       # Show current bind address and LAN IP URLs`,
		RunE: func(cmd *cobra.Command, args []string) error {
			return runPublicEnable(cmd, flags)
		},
	}
	bindPublicFlags(cmd, flags, "Start Uploader Plus immediately after enabling public access")
	return cmd
}

func newPublicEnableCmd(flags *publicCmdFlags) *cobra.Command {
	cmd := &cobra.Command{
		Use:     "enable",
		Aliases: []string{"on"},
		Short:   "Enable public IP access (ServerHost = 0.0.0.0 in config.toml)",
		RunE: func(cmd *cobra.Command, args []string) error {
			return runPublicEnable(cmd, flags)
		},
	}
	bindPublicFlags(cmd, flags, "Start Uploader Plus immediately")
	return cmd
}

func newPublicDisableCmd() *cobra.Command {
	return &cobra.Command{
		Use:     "disable",
		Aliases: []string{"off"},
		Short:   "Disable public IP access (set ServerHost = 127.0.0.1 in config.toml)",
		RunE: func(cmd *cobra.Command, args []string) error {
			return runPublicDisable()
		},
	}
}

func newPublicStatusCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "status",
		Short: "Show current ServerHost/ServerPort and reachable IP URLs",
		RunE: func(cmd *cobra.Command, args []string) error {
			return runPublicStatus()
		},
	}
}

func runPublicEnable(cmd *cobra.Command, flags *publicCmdFlags) error {
	settings, err := config.GetAppConfig()
	if err != nil {
		return err
	}
	settings.ServerHost = "0.0.0.0"
	if cmd.Flags().Changed("port") {
		if flags.port <= 0 || flags.port > 65535 {
			return fmt.Errorf("invalid port %d (must be 1-65535)", flags.port)
		}
		settings.ServerPort = flags.port
	}
	config.EnsureAppDefaults(settings)
	if err := config.SaveAppConfig(settings); err != nil {
		return err
	}
	fmt.Printf("Public network access ENABLED in config.toml (ServerHost=0.0.0.0, ServerPort=%d)\n", settings.ServerPort)
	printReachableURLs(settings.ServerHost, settings.ServerPort)
	if flags.runNow {
		return startPublicInstance(settings.ServerHost, settings.ServerPort, flags.server)
	}
	fmt.Println("Restart Uploader Plus (or pass --run) to apply immediately.")
	return nil
}

func startPublicInstance(host string, port int, server bool) error {
	if server {
		return app.RunServer(app.Options{Host: host, Port: port}, func(rt *app.Runtime) {
			fmt.Printf("Uploader Plus v%s listening on %s\n", Version, rt.Addr)
		})
	}
	return desktop.RunDesktop(desktop.Options{Host: host, Port: port, Version: Version})
}

func runPublicDisable() error {
	settings, err := config.GetAppConfig()
	if err != nil {
		return err
	}
	settings.ServerHost = "127.0.0.1"
	config.EnsureAppDefaults(settings)
	if err := config.SaveAppConfig(settings); err != nil {
		return err
	}
	fmt.Printf("Public network access DISABLED in config.toml (ServerHost=127.0.0.1, ServerPort=%d — localhost only)\n", settings.ServerPort)
	fmt.Printf("  Local URL: http://127.0.0.1:%d\n", settings.ServerPort)
	return nil
}

func runPublicStatus() error {
	host, cfgPort := config.GetServerAddr()
	mode := "LOCALHOST ONLY"
	if host == "0.0.0.0" || host == "::" {
		mode = "PUBLIC (0.0.0.0 — accessible over IP)"
	}
	fmt.Printf("  Access Mode: %s\n", mode)
	fmt.Printf("  Bind Addr:   %s:%d\n", host, cfgPort)
	printReachableURLs(host, cfgPort)
	return nil
}

func newPrivateCmd() *cobra.Command {
	return &cobra.Command{
		Use:     "private",
		Aliases: []string{"local"},
		Short:   "Restrict Uploader Plus back to 127.0.0.1 (localhost only) in config.toml",
		RunE: func(cmd *cobra.Command, args []string) error {
			settings, err := config.GetAppConfig()
			if err != nil {
				return err
			}
			settings.ServerHost = "127.0.0.1"
			config.EnsureAppDefaults(settings)
			if err := config.SaveAppConfig(settings); err != nil {
				return err
			}
			fmt.Printf("Uploader Plus restricted to localhost (ServerHost=127.0.0.1, ServerPort=%d)\n", settings.ServerPort)
			return nil
		},
	}
}

func printReachableURLs(host string, port int) {
	fmt.Printf("  Local URL:   http://127.0.0.1:%d\n", port)
	if host == "0.0.0.0" || host == "::" {
		ips := listLocalIPv4s()
		if len(ips) == 0 {
			fmt.Printf("  Network URL: http://<your-ip>:%d\n", port)
		} else {
			for _, ip := range ips {
				fmt.Printf("  Network URL: http://%s:%d\n", ip, port)
			}
		}
	} else if host != "127.0.0.1" && host != "localhost" {
		fmt.Printf("  Network URL: http://%s:%d\n", host, port)
	}
}

func listLocalIPv4s() []string {
	ifaces, err := net.Interfaces()
	if err != nil {
		return nil
	}
	var out []string
	seen := make(map[string]bool)
	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			var ip net.IP
			switch v := addr.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}
			if ip == nil || ip.IsLoopback() || ip.IsLinkLocalUnicast() {
				continue
			}
			v4 := ip.To4()
			if v4 == nil {
				continue
			}
			s := v4.String()
			if !seen[s] {
				seen[s] = true
				out = append(out, s)
			}
		}
	}
	return out
}
