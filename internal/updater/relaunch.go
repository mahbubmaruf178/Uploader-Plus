package updater

import (
	"os"
	"strconv"
	"strings"
	"time"
)

const envRestartWaitPID = "UP_RESTART_WAIT_PID"

// WaitForParentExitIfNeeded blocks briefly when spawned by RestartSelf so the previous process
// releases its TCP port, SQLite handle, and SingleInstance desktop lock before this instance boots.
func WaitForParentExitIfNeeded() {
	raw := strings.TrimSpace(os.Getenv(envRestartWaitPID))
	if raw == "" {
		return
	}
	_ = os.Unsetenv(envRestartWaitPID)

	pid, err := strconv.Atoi(raw)
	if err != nil || pid <= 0 || pid == os.Getpid() {
		return
	}

	waitForPIDExit(pid, 10*time.Second)
	time.Sleep(200 * time.Millisecond)
}

func buildRestartEnv(base []string, parentPID int) []string {
	prefix := envRestartWaitPID + "="
	out := make([]string, 0, len(base)+1)
	for _, kv := range base {
		if strings.HasPrefix(kv, prefix) {
			continue
		}
		out = append(out, kv)
	}
	out = append(out, prefix+strconv.Itoa(parentPID))
	return out
}
