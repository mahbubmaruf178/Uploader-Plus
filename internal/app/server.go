package app

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/pprof"
	"os"

	"uploaderplus/api"
	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/engine"
	sockr "uploaderplus/pkg/sockr"
)

// initWebSocketHub registers SockR WebSocket API routes, wires hubs, and starts live telemetry broadcasts.
func initWebSocketHub(ctx context.Context) *sockr.Hub {
	router := sockr.NewRouter(
		api.InitHostRoutes,
		api.InitFileManagerRoutes,
		api.InitTorrentRoutes,
		api.InitDownloadRoutes,
		api.InitAutoMotionRoutes,
		api.InitNotificationRoutes,
		api.InitSettingsRoutes,
		api.InitSchedulerRoutes,
		api.InitSyncRunnerRoutes,
		api.InitUpdateRoutes,
		api.InitAutostartRoutes,
		api.InitClientErrorRoutes,
	)

	hub := sockr.NewHub(router)
	hub.SetTokenValidator(api.ValidateSessionToken)

	api.SetHub(hub)
	api.SetNotificationHub(hub)
	api.SetSettingsHub(hub)
	api.StartSessionCleanup(ctx)
	api.StartTelemetryBroadcastWithContext(ctx, hub)
	api.StartBandwidthScheduler(ctx)
	api.StartSyncRunner(ctx)

	return hub
}

// buildHTTPHandler registers static SPA asset serving, WebSocket upgrade, and REST API endpoints.
func buildHTTPHandler(hub *sockr.Hub) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("/", newSPAHandler())
	mux.Handle("/ws", hub)
	mux.HandleFunc("/api/auth/login", api.HandleLogin)
	mux.HandleFunc("/api/auth/logout", api.HandleLogout)
	mux.HandleFunc("/api/auth/status", api.HandleAuthStatus)
	mux.HandleFunc("/api/auth/credentials", api.RequireAuth(api.HandleChangeCredentials))
	mux.HandleFunc("/api/upload", api.RequireAuth(api.HandleUpload))
	mux.HandleFunc("/api/files/download", api.RequireAuth(api.HandleFileDownload))
	mux.HandleFunc("/api/files/stream", api.RequireAuth(api.HandleFileStream))
	mux.HandleFunc("/api/tools/obscure", api.RequireAuth(api.HandleObscureTool))
	mux.HandleFunc("/api/client-errors", api.HandleClientErrors)
	mux.HandleFunc("/api/health", func(w http.ResponseWriter, r *http.Request) {
		btEnabled := config.IsBitTorrentEnabled()
		if engine.Instance != nil {
			btEnabled = engine.Instance.IsBitTorrentEnabled()
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":               "ok",
			"pid":                  os.Getpid(),
			"bittorrent_enabled":   btEnabled,
			"crash_guard":          crashguard.IsSupervised(),
			"recovered_from_crash": crashguard.WasRecoveredFromCrash(),
		})
	})

	// Localhost-only pprof profiling endpoints for live CPU/goroutine diagnostics
	mux.HandleFunc("/debug/pprof/", requireLoopback(pprof.Index))
	mux.HandleFunc("/debug/pprof/cmdline", requireLoopback(pprof.Cmdline))
	mux.HandleFunc("/debug/pprof/profile", requireLoopback(pprof.Profile))
	mux.HandleFunc("/debug/pprof/symbol", requireLoopback(pprof.Symbol))
	mux.HandleFunc("/debug/pprof/trace", requireLoopback(pprof.Trace))

	return crashguard.HTTPMiddleware(mux)
}

func requireLoopback(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil {
			host = r.RemoteAddr
		}
		ip := net.ParseIP(host)
		if ip == nil || !ip.IsLoopback() {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		next(w, r)
	}
}
