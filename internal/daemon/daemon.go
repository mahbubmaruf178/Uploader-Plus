package daemon

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	pidFilePath   = "./data/uploaderplus.pid"
	stateFilePath = "./data/uploaderplus.state.json"
	logFilePath   = "./data/daemon.log"
)

// State stores metadata about the background daemon instance.
type State struct {
	PID       int       `json:"pid"`
	Host      string    `json:"host"`
	Port      int       `json:"port"`
	URL       string    `json:"url"`
	StartedAt time.Time `json:"started_at"`
	LogFile   string    `json:"log_file"`
}

// HealthReport describes whether Uploader Plus is running and reachable.
type HealthReport struct {
	Running       bool
	Reachable     bool
	PID           int
	URL           string
	StartedAt     time.Time
	AuthRequired  bool
	Authenticated bool
	LogFile       string
}

// Start spawns Uploader Plus as a detached background server process and waits for it to become healthy.
func Start(host string, port int) (*State, error) {
	if host == "" {
		host = "127.0.0.1"
	}
	if port <= 0 {
		port = 8080
	}

	if existing, err := ReadState(); err == nil && existing != nil && isProcessAlive(existing.PID) {
		return existing, fmt.Errorf("daemon is already running (PID %d at %s)", existing.PID, existing.URL)
	}

	exePath, err := os.Executable()
	if err != nil {
		return nil, fmt.Errorf("failed to resolve executable path: %w", err)
	}

	if err := os.MkdirAll(filepath.Dir(pidFilePath), 0o755); err != nil {
		return nil, fmt.Errorf("failed to create data directory: %w", err)
	}

	logFile, err := os.OpenFile(logFilePath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return nil, fmt.Errorf("failed to open daemon log file: %w", err)
	}

	args := []string{
		"serve",
		"--host", host,
		"--port", strconv.Itoa(port),
	}
	cmd := exec.Command(exePath, args...)
	cmd.Stdout = logFile
	cmd.Stderr = logFile
	cmd.Stdin = nil
	configureDetachedProcess(cmd)

	if err := cmd.Start(); err != nil {
		_ = logFile.Close()
		return nil, fmt.Errorf("failed to start background daemon: %w", err)
	}
	_ = logFile.Close()

	browserHost := host
	if browserHost == "0.0.0.0" || browserHost == "::" {
		browserHost = "127.0.0.1"
	}
	url := fmt.Sprintf("http://%s:%d", browserHost, port)

	st := &State{
		PID:       cmd.Process.Pid,
		Host:      host,
		Port:      port,
		URL:       url,
		StartedAt: time.Now(),
		LogFile:   logFilePath,
	}

	if err := writeState(st); err != nil {
		return st, fmt.Errorf("daemon started (PID %d) but failed to save PID state: %w", st.PID, err)
	}

	// Release handle so child continues running after CLI exits
	_ = cmd.Process.Release()

	// Wait briefly to verify HTTP endpoint came up cleanly
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		if probeHealth(url) != nil {
			return st, nil
		}
		if !isProcessAlive(st.PID) {
			_ = clearState()
			return nil, fmt.Errorf("daemon exited prematurely — inspect %s for details", logFilePath)
		}
		time.Sleep(200 * time.Millisecond)
	}

	return st, nil
}

// Stop terminates the running background daemon and cleans up its PID/state files.
func Stop() error {
	st, err := ReadState()
	if err != nil || st == nil || st.PID <= 0 {
		_ = clearState()
		return fmt.Errorf("no running daemon found")
	}

	if !isProcessAlive(st.PID) {
		_ = clearState()
		return fmt.Errorf("stale PID %d (process already exited); cleaned up PID file", st.PID)
	}

	if err := terminateProcess(st.PID); err != nil {
		return fmt.Errorf("failed to stop daemon PID %d: %w", st.PID, err)
	}

	deadline := time.Now().Add(6 * time.Second)
	for time.Now().Before(deadline) {
		if !isProcessAlive(st.PID) {
			_ = clearState()
			return nil
		}
		time.Sleep(150 * time.Millisecond)
	}

	_ = forceKillProcess(st.PID)
	_ = clearState()
	return nil
}

// Status checks both the saved daemon PID and the live HTTP server health endpoint.
func Status(fallbackHost string, fallbackPort int) HealthReport {
	report := HealthReport{
		LogFile: logFilePath,
	}

	st, _ := ReadState()
	if st != nil && st.PID > 0 {
		report.PID = st.PID
		report.URL = st.URL
		report.StartedAt = st.StartedAt
		report.Running = isProcessAlive(st.PID)
	}

	if report.URL == "" {
		if fallbackHost == "" || fallbackHost == "0.0.0.0" {
			fallbackHost = "127.0.0.1"
		}
		if fallbackPort <= 0 {
			fallbackPort = 8080
		}
		report.URL = fmt.Sprintf("http://%s:%d", fallbackHost, fallbackPort)
	}

	if info := probeHealth(report.URL); info != nil {
		report.Reachable = true
		report.AuthRequired = info.AuthRequired
		report.Authenticated = info.Authenticated
	}

	return report
}

// ReadState reads the persisted daemon state or falls back to the raw PID file.
func ReadState() (*State, error) {
	if raw, err := os.ReadFile(stateFilePath); err == nil {
		var st State
		if json.Unmarshal(raw, &st) == nil && st.PID > 0 {
			return &st, nil
		}
	}
	if raw, err := os.ReadFile(pidFilePath); err == nil {
		pid, convErr := strconv.Atoi(strings.TrimSpace(string(raw)))
		if convErr == nil && pid > 0 {
			return &State{PID: pid, Host: "127.0.0.1", Port: 8080, URL: "http://127.0.0.1:8080", LogFile: logFilePath}, nil
		}
	}
	return nil, os.ErrNotExist
}

// LogPath returns the path to the background daemon log file.
func LogPath() string {
	return logFilePath
}

func writeState(st *State) error {
	if err := os.MkdirAll(filepath.Dir(pidFilePath), 0o755); err != nil {
		return err
	}
	if err := os.WriteFile(pidFilePath, []byte(strconv.Itoa(st.PID)+"\n"), 0o644); err != nil {
		return err
	}
	raw, err := json.MarshalIndent(st, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(stateFilePath, raw, 0o644)
}

func clearState() error {
	_ = os.Remove(pidFilePath)
	_ = os.Remove(stateFilePath)
	return nil
}

type authStatusResp struct {
	AuthRequired  bool `json:"auth_required"`
	Authenticated bool `json:"authenticated"`
}

func probeHealth(baseURL string) *authStatusResp {
	client := &http.Client{Timeout: 1200 * time.Millisecond}
	resp, err := client.Get(strings.TrimRight(baseURL, "/") + "/api/auth/status")
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil
	}
	var out authStatusResp
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return &authStatusResp{}
	}
	return &out
}
