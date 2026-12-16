package cli

import (
	"fmt"
	"os"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/daemon"

	"github.com/spf13/cobra"
)

func newDaemonCmd(resolveBind func(*cobra.Command, string, int, bool) (string, int)) *cobra.Command {
	daemonCmd := &cobra.Command{
		Use:     "daemon",
		Aliases: []string{"bg", "service"},
		Short:   "Manage Uploader Plus as a background daemon (start, stop, restart, status, logs)",
	}
	daemonCmd.AddCommand(
		newDaemonStartCmd(resolveBind),
		newDaemonStopCmd(),
		newDaemonRestartCmd(resolveBind),
		newDaemonStatusCmd(),
		newDaemonLogsCmd(),
	)
	return daemonCmd
}

func bindDaemonBindFlags(cmd *cobra.Command, host *string, port *int, bindAll *bool, hostDesc, portDesc, allDesc string) {
	cmd.Flags().StringVar(host, "host", "", hostDesc)
	cmd.Flags().IntVarP(port, "port", "p", 0, portDesc)
	cmd.Flags().BoolVar(bindAll, "all", false, allDesc)
}

func newDaemonStartCmd(resolveBind func(*cobra.Command, string, int, bool) (string, int)) *cobra.Command {
	var host string
	var port int
	var bindAll bool
	cmd := &cobra.Command{
		Use:   "start",
		Short: "Start Uploader Plus in the background",
		RunE: func(cmd *cobra.Command, args []string) error {
			h, p := resolveBind(cmd, host, port, bindAll)
			st, err := daemon.Start(h, p)
			if err != nil {
				return err
			}
			fmt.Printf("Uploader Plus daemon started\n  PID:  %d\n  URL:  %s\n  Logs: %s\n", st.PID, st.URL, st.LogFile)
			if h == "0.0.0.0" || h == "::" {
				printReachableURLs(h, st.Port)
			}
			return nil
		},
	}
	bindDaemonBindFlags(cmd, &host, &port, &bindAll,
		"Host/IP to bind (defaults to config.toml ServerHost)",
		"Server port (defaults to config.toml ServerPort)",
		"Bind to 0.0.0.0 for LAN/VPS access")
	return cmd
}

func newDaemonStopCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "stop",
		Short: "Stop the running background daemon",
		RunE: func(cmd *cobra.Command, args []string) error {
			if err := daemon.Stop(); err != nil {
				return err
			}
			fmt.Println("Uploader Plus daemon stopped.")
			return nil
		},
	}
}

func newDaemonRestartCmd(resolveBind func(*cobra.Command, string, int, bool) (string, int)) *cobra.Command {
	var rHost string
	var rPort int
	var rBindAll bool
	cmd := &cobra.Command{
		Use:   "restart",
		Short: "Restart the background daemon",
		RunE: func(cmd *cobra.Command, args []string) error {
			h, p := resolveDaemonRestartBind(cmd, resolveBind, rHost, rPort, rBindAll)
			_ = daemon.Stop()
			st, err := daemon.Start(h, p)
			if err != nil {
				return err
			}
			fmt.Printf("Uploader Plus daemon restarted\n  PID:  %d\n  URL:  %s\n  Logs: %s\n", st.PID, st.URL, st.LogFile)
			return nil
		},
	}
	bindDaemonBindFlags(cmd, &rHost, &rPort, &rBindAll,
		"Host/IP to bind (defaults to previous or config.toml)",
		"Server port (defaults to previous or config.toml)",
		"Bind to 0.0.0.0")
	return cmd
}

func resolveDaemonRestartBind(cmd *cobra.Command, resolveBind func(*cobra.Command, string, int, bool) (string, int), rHost string, rPort int, rBindAll bool) (string, int) {
	h, p := resolveBind(cmd, rHost, rPort, rBindAll)
	prev, _ := daemon.ReadState()
	if prev != nil {
		if !cmd.Flags().Changed("host") && !rBindAll && prev.Host != "" {
			h = prev.Host
		}
		if !cmd.Flags().Changed("port") && prev.Port > 0 {
			p = prev.Port
		}
	}
	return h, p
}

func newDaemonStatusCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "status",
		Short: "Show background daemon status and health",
		RunE: func(cmd *cobra.Command, args []string) error {
			cfgHost, cfgPort := config.GetServerAddr()
			printStatusReport(daemon.Status(cfgHost, cfgPort))
			return nil
		},
	}
}

func newDaemonLogsCmd() *cobra.Command {
	var tailLines int
	cmd := &cobra.Command{
		Use:   "logs",
		Short: "Print recent lines from the background daemon log",
		RunE: func(cmd *cobra.Command, args []string) error {
			raw, err := os.ReadFile(daemon.LogPath())
			if err != nil {
				return fmt.Errorf("failed to read %s: %w", daemon.LogPath(), err)
			}
			lines := strings.Split(strings.TrimRight(string(raw), "\r\n"), "\n")
			if tailLines > 0 && len(lines) > tailLines {
				lines = lines[len(lines)-tailLines:]
			}
			fmt.Println(strings.Join(lines, "\n"))
			return nil
		},
	}
	cmd.Flags().IntVarP(&tailLines, "lines", "n", 50, "Number of recent log lines to print")
	return cmd
}

func newStatusCmd() *cobra.Command {
	var (
		host string
		port int
	)

	cmd := &cobra.Command{
		Use:   "status",
		Short: "Check whether Uploader Plus is running and reachable",
		RunE: func(cmd *cobra.Command, args []string) error {
			cfgHost, cfgPort := config.GetServerAddr()
			h, p := cfgHost, cfgPort
			if cmd.Flags().Changed("host") && strings.TrimSpace(host) != "" {
				h = strings.TrimSpace(host)
			}
			if cmd.Flags().Changed("port") && port > 0 {
				p = port
			}
			printStatusReport(daemon.Status(h, p))
			return nil
		},
	}

	cmd.Flags().StringVar(&host, "host", "", "Host to probe (defaults to config.toml ServerHost)")
	cmd.Flags().IntVarP(&port, "port", "p", 0, "Port to probe (defaults to config.toml ServerPort)")
	return cmd
}

func printStatusReport(rep daemon.HealthReport) {
	stateLabel := "STOPPED"
	if rep.Reachable {
		stateLabel = "RUNNING (HTTP OK)"
	} else if rep.Running {
		stateLabel = "STARTING (PID alive, HTTP not yet responding)"
	}
	fmt.Printf("Status:   %s\n", stateLabel)
	fmt.Printf("URL:      %s\n", rep.URL)
	if rep.PID > 0 {
		fmt.Printf("PID:      %d\n", rep.PID)
	}
	if !rep.StartedAt.IsZero() && rep.Running {
		fmt.Printf("Uptime:   %s\n", time.Since(rep.StartedAt).Round(time.Second))
	}
	if rep.Reachable {
		fmt.Printf("Auth:     required=%t\n", rep.AuthRequired)
	}
	fmt.Printf("Log File: %s\n", rep.LogFile)
}
