package crashguard

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"uploaderplus/pkg/logger"
)

const (
	defaultCrashDir = "./data/crashes"
	maxCrashReports = 20

	// ExitCodeRestart instructs the crash-recovery supervisor to intentionally restart the process.
	ExitCodeRestart = 42
)

var (
	crashDirMu sync.RWMutex
	crashDir   = defaultCrashDir

	onPanicMu       sync.RWMutex
	onPanicHook     func(component string, recovered any, reportPath string)
	plannedExitCode atomic.Int32
)

// SetPlannedExitCode overrides the process exit code returned by main when shutting down cleanly
// (e.g., ExitCodeRestart when restarting from the UI under the supervisor).
func SetPlannedExitCode(code int) {
	plannedExitCode.Store(int32(code))
}

// PlannedExitCode returns the configured planned exit code (0 by default).
func PlannedExitCode() int {
	return int(plannedExitCode.Load())
}

// SetOnPanicHook registers a callback invoked whenever WriteCrashReport records a recovered panic.
func SetOnPanicHook(fn func(component string, recovered any, reportPath string)) {
	onPanicMu.Lock()
	onPanicHook = fn
	onPanicMu.Unlock()
}

// SetCrashDir overrides the directory where crash reports are written (useful for tests).
func SetCrashDir(dir string) {
	crashDirMu.Lock()
	defer crashDirMu.Unlock()
	if strings.TrimSpace(dir) == "" {
		crashDir = defaultCrashDir
		return
	}
	crashDir = dir
}

// CrashDir returns the current crash report directory path.
func CrashDir() string {
	crashDirMu.RLock()
	defer crashDirMu.RUnlock()
	return crashDir
}

// Recover catches any panic in the calling goroutine, logs it, and writes a crash report to data/crashes/.
// Usage: defer crashguard.Recover("component-name")
func Recover(component string) {
	if r := recover(); r != nil {
		stack := debug.Stack()
		WriteCrashReport(component, r, stack)
	}
}

// RecoverWithCallback catches any panic, writes a crash report, and invokes onPanic if non-nil.
func RecoverWithCallback(component string, onPanic func(recovered any, reportPath string)) {
	if r := recover(); r != nil {
		stack := debug.Stack()
		reportPath := WriteCrashReport(component, r, stack)
		if onPanic != nil {
			func() {
				defer func() { _ = recover() }()
				onPanic(r, reportPath)
			}()
		}
	}
}

// Go launches fn in a new goroutine protected by panic recovery.
func Go(component string, fn func()) {
	if fn == nil {
		return
	}
	go func() {
		defer Recover(component)
		fn()
	}()
}

// WriteCrashReport logs a panic with stack trace, writes a timestamped report under data/crashes/,
// prunes older reports beyond maxCrashReports, and returns the saved file path (if written).
func WriteCrashReport(component string, recovered any, stack []byte) string {
	if component == "" {
		component = "unknown"
	}
	if len(stack) == 0 {
		stack = debug.Stack()
	}

	now := time.Now()
	report := fmt.Sprintf(
		"=== UPLOADER PLUS CRASH REPORT ===\n"+
			"Timestamp:  %s\n"+
			"Component:  %s\n"+
			"Platform:   %s/%s\n"+
			"Go Version: %s\n"+
			"Panic:      %v\n\n"+
			"Stack Trace:\n%s\n",
		now.Format(time.RFC3339),
		component,
		runtime.GOOS,
		runtime.GOARCH,
		runtime.Version(),
		recovered,
		string(stack),
	)

	reportPath := saveReportFile(now, component, report)

	if reportPath != "" {
		logger.Errorf("[PANIC RECOVERED] [%s] %v (crash report saved: %s)\n%s", component, recovered, reportPath, string(stack))
		fmt.Fprintf(os.Stderr, "[Uploader Plus] Panic recovered in %s: %v (saved to %s)\n", component, recovered, reportPath)
	} else {
		logger.Errorf("[PANIC RECOVERED] [%s] %v\n%s", component, recovered, string(stack))
		fmt.Fprintf(os.Stderr, "[Uploader Plus] Panic recovered in %s: %v\n", component, recovered)
	}

	onPanicMu.RLock()
	hook := onPanicHook
	onPanicMu.RUnlock()
	if hook != nil {
		func() {
			defer func() { _ = recover() }()
			hook(component, recovered, reportPath)
		}()
	}

	return reportPath
}

func saveReportFile(ts time.Time, component, content string) string {
	dir := CrashDir()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return ""
	}

	safeComp := strings.Map(func(r rune) rune {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' || r == '_' {
			return r
		}
		return '_'
	}, component)
	if safeComp == "" {
		safeComp = "app"
	}

	filename := fmt.Sprintf("crash-%s-%s.log", ts.Format("20060102-150405.000"), safeComp)
	fullPath := filepath.Join(dir, filename)
	if err := os.WriteFile(fullPath, []byte(content), 0o644); err != nil {
		return ""
	}

	pruneOldReports(dir)
	return fullPath
}

func pruneOldReports(dir string) {
	entries, err := os.ReadDir(dir)
	if err != nil || len(entries) <= maxCrashReports {
		return
	}
	var files []os.DirEntry
	for _, e := range entries {
		if !e.IsDir() && strings.HasPrefix(e.Name(), "crash-") && strings.HasSuffix(e.Name(), ".log") {
			files = append(files, e)
		}
	}
	if len(files) <= maxCrashReports {
		return
	}
	sort.Slice(files, func(i, j int) bool {
		return files[i].Name() < files[j].Name()
	})
	for i := 0; i < len(files)-maxCrashReports; i++ {
		_ = os.Remove(filepath.Join(dir, files[i].Name()))
	}
}

// HTTPMiddleware recovers from panics inside any HTTP handler, writes a crash report,
// and responds with HTTP 500 instead of terminating the connection or process.
func HTTPMiddleware(next http.Handler) http.Handler {
	if next == nil {
		return http.NotFoundHandler()
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				// Re-panic http.ErrAbortHandler as required by net/http semantics.
				if rec == http.ErrAbortHandler {
					panic(rec)
				}
				WriteCrashReport("http:"+r.URL.Path, rec, debug.Stack())
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusInternalServerError)
				_, _ = w.Write([]byte(`{"status":"error","message":"internal server error (panic recovered)"}`))
			}
		}()
		next.ServeHTTP(w, r)
	})
}
