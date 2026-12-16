package crashguard

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime/debug"
	"strconv"
	"strings"
	"sync/atomic"
	"syscall"
	"time"
)

const (
	envSupervisorChild   = "UP_CRASH_GUARD_CHILD"
	envCrashGuardDisable = "UP_CRASH_GUARD"
	envCrashCount        = "UP_CRASH_RECOVERY_COUNT"
	envRecoveredCrash    = "UP_RECOVERED_FROM_CRASH"

	maxCrashRestartsInWindow = 5
	crashLoopWindow          = 2 * time.Minute
)

// IsSupervised reports whether the current process is running under the crash-recovery supervisor.
func IsSupervised() bool {
	return os.Getenv(envSupervisorChild) == "1"
}

// WasRecoveredFromCrash reports whether this process was automatically relaunched after a previous crash.
func WasRecoveredFromCrash() bool {
	return os.Getenv(envRecoveredCrash) == "1"
}

// CrashRecoveryCount returns how many crash recoveries have occurred in the current supervisor session.
func CrashRecoveryCount() int {
	n, _ := strconv.Atoi(strings.TrimSpace(os.Getenv(envCrashCount)))
	if n < 0 {
		return 0
	}
	return n
}

func shouldSupervise(args []string) bool {
	if os.Getenv(envSupervisorChild) == "1" || os.Getenv(envCrashGuardDisable) == "0" {
		return false
	}

	subcommand := ""
	skipNextValue := false
	for _, a := range args {
		if skipNextValue {
			skipNextValue = false
			continue
		}
		if a == "--no-crash-guard" || a == "-h" || a == "--help" || a == "-v" || a == "--version" {
			return false
		}
		if a == "--host" || a == "-p" || a == "--port" {
			skipNextValue = true
			continue
		}
		if strings.HasPrefix(a, "-") {
			continue
		}
		if subcommand == "" {
			subcommand = strings.ToLower(strings.TrimSpace(a))
		}
	}

	switch subcommand {
	case "", "desktop", "serve", "server", "start":
		return true
	default:
		return false
	}
}

// RunSupervisorIfNeeded wraps long-running app launches (`desktop`, `serve`, or default GUI) in a lightweight
// parent watchdog process that automatically relaunches Uploader Plus on any unrecovered crash or panic,
// as well as intentional restarts (ExitCodeRestart = 42).
func RunSupervisorIfNeeded(args []string) (handled bool, exitCode int) {
	if !shouldSupervise(args) {
		return false, 0
	}

	exePath, err := os.Executable()
	if err != nil {
		return false, 0
	}
	if resolved, rErr := filepath.EvalSymlinks(exePath); rErr == nil && resolved != "" {
		exePath = resolved
	}

	sigCh := make(chan os.Signal, 2)
	signal.Notify(sigCh, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(sigCh)

	var shuttingDown atomic.Bool
	var crashTimes []time.Time
	recoveryCount := 0
	recoveredLast := false

	for {
		if shuttingDown.Load() {
			return true, 0
		}

		cmd := exec.Command(exePath, args...)
		cmd.Stdin = os.Stdin
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
		cmd.Env = buildChildEnv(os.Environ(), recoveryCount, recoveredLast)

		if startErr := cmd.Start(); startErr != nil {
			fmt.Fprintf(os.Stderr, "[CrashGuard] Failed to launch child process: %v\n", startErr)
			return false, 0
		}

		stopForward := make(chan struct{})
		go func(p *os.Process) {
			for {
				select {
				case sig := <-sigCh:
					shuttingDown.Store(true)
					forwardSignalToChild(p, sig)
				case <-stopForward:
					return
				}
			}
		}(cmd.Process)

		waitErr := cmd.Wait()
		close(stopForward)

		code := exitCodeFromError(waitErr)
		if shuttingDown.Load() || code == 0 {
			return true, 0
		}

		if code == ExitCodeRestart {
			// Intentional restart (e.g., Settings -> Restart App or Self-Update): keep clean history
			crashTimes = nil
			recoveredLast = false
			time.Sleep(250 * time.Millisecond)
			continue
		}

		// Unexpected termination / unrecovered crash: record report and relaunch unless tight crash loop
		now := time.Now()
		WriteCrashReport("supervisor", fmt.Sprintf("child process exited unexpectedly with code %d (err=%v)", code, waitErr), debug.Stack())

		pruned := crashTimes[:0]
		for _, ts := range crashTimes {
			if now.Sub(ts) <= crashLoopWindow {
				pruned = append(pruned, ts)
			}
		}
		crashTimes = append(pruned, now)

		if len(crashTimes) > maxCrashRestartsInWindow {
			fmt.Fprintf(os.Stderr, "[CrashGuard] Too many crashes (%d within %s); stopping auto-recovery.\n", len(crashTimes), crashLoopWindow)
			return true, code
		}

		recoveryCount++
		recoveredLast = true

		backoff := time.Duration(len(crashTimes)) * 500 * time.Millisecond
		if backoff > 3*time.Second {
			backoff = 3 * time.Second
		}
		fmt.Fprintf(os.Stderr, "[CrashGuard] Recovering from crash (exit=%d), relaunching in %s (attempt %d/%d)...\n",
			code, backoff, len(crashTimes), maxCrashRestartsInWindow)

		select {
		case <-sigCh:
			return true, 0
		case <-time.After(backoff):
		}
	}
}

func buildChildEnv(base []string, recoveryCount int, recovered bool) []string {
	out := make([]string, 0, len(base)+4)
	for _, kv := range base {
		if strings.HasPrefix(kv, envSupervisorChild+"=") ||
			strings.HasPrefix(kv, envCrashCount+"=") ||
			strings.HasPrefix(kv, envRecoveredCrash+"=") ||
			strings.HasPrefix(kv, "UP_RESTART_WAIT_PID=") {
			continue
		}
		out = append(out, kv)
	}
	out = append(out, envSupervisorChild+"=1")
	if recoveryCount > 0 {
		out = append(out, fmt.Sprintf("%s=%d", envCrashCount, recoveryCount))
	}
	if recovered {
		out = append(out, envRecoveredCrash+"=1")
	} else {
		out = append(out, envRecoveredCrash+"=0")
	}
	return out
}

func exitCodeFromError(err error) int {
	if err == nil {
		return 0
	}
	var exitErr *exec.ExitError
	if errors.As(err, &exitErr) {
		return exitErr.ExitCode()
	}
	return 1
}
