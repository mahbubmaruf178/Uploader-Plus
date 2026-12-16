package crashguard

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestRecoverWritesCrashReport(t *testing.T) {
	tmp := t.TempDir()
	prev := CrashDir()
	SetCrashDir(tmp)
	defer SetCrashDir(prev)

	var capturedPath string
	var capturedVal any

	func() {
		defer RecoverWithCallback("unit-test", func(r any, reportPath string) {
			capturedVal = r
			capturedPath = reportPath
		})
		panic("simulated crash")
	}()

	if capturedVal != "simulated crash" {
		t.Fatalf("expected recovered panic 'simulated crash', got %v", capturedVal)
	}
	if capturedPath == "" {
		t.Fatal("expected crash report file path to be created")
	}

	raw, err := os.ReadFile(capturedPath)
	if err != nil {
		t.Fatalf("failed reading crash report: %v", err)
	}
	text := string(raw)
	if !strings.Contains(text, "simulated crash") || !strings.Contains(text, "unit-test") {
		t.Fatalf("crash report missing expected details:\n%s", text)
	}
}

func TestHTTPMiddlewareRecoversPanic(t *testing.T) {
	tmp := t.TempDir()
	prev := CrashDir()
	SetCrashDir(tmp)
	defer SetCrashDir(prev)

	panicking := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		panic("boom in handler")
	})

	req := httptest.NewRequest(http.MethodGet, "/api/test", nil)
	rec := httptest.NewRecorder()
	HTTPMiddleware(panicking).ServeHTTP(rec, req)

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("expected HTTP 500, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "panic recovered") {
		t.Fatalf("unexpected response body: %s", rec.Body.String())
	}
}

func TestShouldSuperviseAndOnPanicHook(t *testing.T) {
	t.Setenv(envSupervisorChild, "")
	t.Setenv(envCrashGuardDisable, "")

	cases := []struct {
		args []string
		want bool
	}{
		{nil, true},
		{[]string{}, true},
		{[]string{"--minimized"}, true},
		{[]string{"desktop", "--port", "9090"}, true},
		{[]string{"serve", "--all", "-p", "8080"}, true},
		{[]string{"--host", "0.0.0.0", "start"}, true},
		{[]string{"--no-crash-guard"}, false},
		{[]string{"serve", "--no-crash-guard"}, false},
		{[]string{"--help"}, false},
		{[]string{"version"}, false},
		{[]string{"status"}, false},
		{[]string{"daemon", "stop"}, false},
		{[]string{"update"}, false},
	}

	for _, tc := range cases {
		if got := shouldSupervise(tc.args); got != tc.want {
			t.Errorf("shouldSupervise(%v) = %v, want %v", tc.args, got, tc.want)
		}
	}

	t.Setenv(envSupervisorChild, "1")
	if shouldSupervise([]string{"serve"}) {
		t.Fatal("shouldSupervise must return false inside supervised child process")
	}
	t.Setenv(envSupervisorChild, "")

	tmp := t.TempDir()
	prev := CrashDir()
	SetCrashDir(tmp)
	defer SetCrashDir(prev)

	var hookedComp string
	SetOnPanicHook(func(component string, recovered any, reportPath string) {
		hookedComp = component
	})
	defer SetOnPanicHook(nil)

	func() {
		defer Recover("hook-test")
		panic("boom")
	}()
	if hookedComp != "hook-test" {
		t.Fatalf("expected OnPanicHook component 'hook-test', got %q", hookedComp)
	}
}
