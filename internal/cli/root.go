package cli

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"uploaderplus/internal/app"
	"uploaderplus/internal/config"
	"uploaderplus/internal/desktop"
	"uploaderplus/internal/version"

	"github.com/spf13/cobra"
)

// Version mirrors version.Current for compatibility.
var Version = version.Current

// Execute builds the Cobra command tree and executes it.
func Execute() {
	attachParentConsole()
	// Allow double-clicking uploaderplus.exe in Windows Explorer to launch the native Wails v3 desktop app
	// instead of Cobra's default "This is a command line tool" mousetrap screen.
	cobra.MousetrapHelpText = ""
	if err := NewRootCmd().Execute(); err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
}

// NewRootCmd creates the root Cobra command and registers all subcommands.
func NewRootCmd() *cobra.Command {
	var (
		host           string
		port           int
		bindAll        bool
		startMinimized bool
		forceServer    bool
		devTools       bool
		openBrowser    bool
	)

	resolveBind := func(cmd *cobra.Command, flagHost string, flagPort int, all bool) (string, int) {
		cfgHost, cfgPort := config.GetServerAddr()
		h := cfgHost
		p := cfgPort
		if all {
			h = "0.0.0.0"
		} else if cmd != nil && cmd.Flags().Changed("host") && strings.TrimSpace(flagHost) != "" {
			h = strings.TrimSpace(flagHost)
		}
		if cmd != nil && cmd.Flags().Changed("port") {
			p = flagPort
		}
		return h, p
	}

	rootCmd := &cobra.Command{
		Use:   "uploaderplus",
		Short: "Uploader Plus — Multi-Protocol Download Engine & Cloud Automation Control Plane",
		Long: `Uploader Plus unifies multi-segment HTTP/HLS downloading, BitTorrent, AutoMotion cloud routing
across 20+ hosts, and a dark-mode Web Console inside a single Go binary.

By default, running 'uploaderplus' launches the native Wails v3 desktop application with a System Tray.
On Linux systems without a graphical display or WebKitGTK support, it automatically falls back to
running the HTTP/WebSocket app server.`,
		SilenceUsage:  true,
		SilenceErrors: true,
		PersistentPreRun: func(cmd *cobra.Command, args []string) {
			ensureAppWorkingDir()
		},
		RunE: func(cmd *cobra.Command, args []string) error {
			h, p := resolveBind(cmd, host, port, bindAll)
			return desktop.RunDesktop(desktop.Options{
				Host:           h,
				Port:           p,
				StartMinimized: startMinimized,
				ForceServer:    forceServer,
				DevTools:       devTools,
				OpenBrowser:    openBrowser,
				Version:        Version,
			})
		},
	}

	rootCmd.Flags().StringVar(&host, "host", "", "Host/IP address to bind (defaults to ServerHost in config.toml)")
	rootCmd.Flags().IntVarP(&port, "port", "p", 0, "Port to bind (defaults to ServerPort in config.toml; 0 = auto free port when passed)")
	rootCmd.Flags().BoolVar(&bindAll, "all", false, "Bind to 0.0.0.0 (listen on all network interfaces)")
	rootCmd.Flags().BoolVar(&startMinimized, "minimized", false, "Start desktop app hidden in the system tray")
	rootCmd.Flags().BoolVar(&forceServer, "server", false, "Run in headless HTTP/WebSocket server mode (no native window)")
	rootCmd.Flags().BoolVar(&forceServer, "headless", false, "Alias for --server")
	rootCmd.Flags().BoolVar(&devTools, "devtools", false, "Enable WebView DevTools in desktop mode")
	rootCmd.Flags().BoolVar(&openBrowser, "open", false, "Automatically open the Web Console in the default browser")
	var noCrashGuard bool
	rootCmd.PersistentFlags().BoolVar(&noCrashGuard, "no-crash-guard", false, "Disable automatic crash-recovery supervisor watchdog")

	rootCmd.AddCommand(
		newDesktopCmd(resolveBind),
		newServeCmd(resolveBind),
		newDaemonCmd(resolveBind),
		newPublicCmd(),
		newPrivateCmd(),
		newOpenCmd(),
		newStatusCmd(),
		newConfigCmd(),
		newAutostartCmd(resolveBind),
		newUpdateCmd(),
		newVersionCmd(),
	)

	return rootCmd
}

func newDesktopCmd(resolveBind func(*cobra.Command, string, int, bool) (string, int)) *cobra.Command {
	var (
		host           string
		port           int
		bindAll        bool
		startMinimized bool
		devTools       bool
	)

	cmd := &cobra.Command{
		Use:   "desktop",
		Short: "Launch the native Wails v3 desktop app (falls back to server if WebView is unsupported)",
		RunE: func(cmd *cobra.Command, args []string) error {
			h, p := resolveBind(cmd, host, port, bindAll)
			return desktop.RunDesktop(desktop.Options{
				Host:           h,
				Port:           p,
				StartMinimized: startMinimized,
				DevTools:       devTools,
				Version:        Version,
			})
		},
	}

	cmd.Flags().StringVar(&host, "host", "", "Host/IP to bind (defaults to config.toml ServerHost)")
	cmd.Flags().IntVarP(&port, "port", "p", 0, "Server port (defaults to config.toml ServerPort)")
	cmd.Flags().BoolVar(&bindAll, "all", false, "Bind to 0.0.0.0 for LAN/remote access")
	cmd.Flags().BoolVar(&startMinimized, "minimized", false, "Start minimized in system tray")
	cmd.Flags().BoolVar(&devTools, "devtools", false, "Enable WebView DevTools")
	return cmd
}

func newServeCmd(resolveBind func(*cobra.Command, string, int, bool) (string, int)) *cobra.Command {
	var (
		host        string
		port        int
		bindAll     bool
		openBrowser bool
	)

	cmd := &cobra.Command{
		Use:     "serve",
		Aliases: []string{"server", "start"},
		Short:   "Run Uploader Plus in headless HTTP/WebSocket server mode",
		RunE: func(cmd *cobra.Command, args []string) error {
			h, p := resolveBind(cmd, host, port, bindAll)
			return app.RunServer(app.Options{
				Host: h,
				Port: p,
			}, func(rt *app.Runtime) {
				fmt.Printf("Uploader Plus v%s listening at %s (bound %s)\n", Version, rt.URL, rt.Addr)
				if h == "0.0.0.0" || h == "::" {
					printReachableURLs(h, rt.Port)
				}
				if openBrowser {
					_ = desktop.OpenInBrowser(rt.URL)
				}
			})
		},
	}

	cmd.Flags().StringVar(&host, "host", "", "Host/IP to bind (defaults to config.toml ServerHost)")
	cmd.Flags().IntVarP(&port, "port", "p", 0, "Server port (defaults to config.toml ServerPort)")
	cmd.Flags().BoolVar(&bindAll, "all", false, "Bind to 0.0.0.0 for LAN/VPS access")
	cmd.Flags().BoolVar(&openBrowser, "open", false, "Open the Web Console in the default browser on startup")
	return cmd
}

// ensureAppWorkingDir switches CWD to the executable directory when launched from another directory
// (for example via OS Autostart on login, desktop shortcuts, or systemd) so ./assets, ./data, and ./config.toml resolve reliably.
func ensureAppWorkingDir() {
	if _, err := os.Stat(filepath.Join("assets", "dist", "index.html")); err == nil {
		return
	}
	if _, err := os.Stat("config.toml"); err == nil {
		return
	}
	exe, err := os.Executable()
	if err != nil {
		return
	}
	if resolved, err := filepath.EvalSymlinks(exe); err == nil && resolved != "" {
		exe = resolved
	}
	exeDir := filepath.Dir(exe)
	if _, err := os.Stat(filepath.Join(exeDir, "assets", "dist", "index.html")); err == nil {
		_ = os.Chdir(exeDir)
		return
	}
	if _, err := os.Stat(filepath.Join(exeDir, "config.toml")); err == nil {
		_ = os.Chdir(exeDir)
		return
	}
	// When launched by Windows Startup (e.g. CWD = C:\Windows\System32), always move into exeDir so ./data is writable.
	if cwd, err := os.Getwd(); err == nil {
		if strings.Contains(strings.ToLower(cwd), `\windows\system32`) || cwd == "/" {
			_ = os.Chdir(exeDir)
		}
	}
}
