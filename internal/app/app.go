package app

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"uploaderplus/api"
	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	"uploaderplus/internal/crashguard"
	"uploaderplus/internal/engine"
	torrentpkg "uploaderplus/internal/engine/torrent"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/updater"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

const (
	defaultServerHost = "127.0.0.1"
	defaultServerPort = 8080
	defaultServerAddr = "127.0.0.1:8080"
	downloadsDBPath   = "./data/uploaderplus.db"
	assetsDir         = "./assets/dist"
	metadataSentinel  = "Fetching metadata..."
)

// Options controls how the Uploader Plus backend HTTP/WebSocket runtime starts.
type Options struct {
	Host string
	Port int
}

// DefaultOptions returns the configured ServerHost and ServerPort from config.toml (falling back to 127.0.0.1:8080).
func DefaultOptions() Options {
	host := defaultServerHost
	port := defaultServerPort
	if cfg, err := config.GetAppConfig(); err == nil && cfg != nil {
		if cfg.ServerHost != "" {
			host = cfg.ServerHost
		}
		if cfg.ServerPort > 0 && cfg.ServerPort <= 65535 {
			port = cfg.ServerPort
		}
	}
	return Options{
		Host: host,
		Port: port,
	}
}

// ListenAddr formats the TCP listen address from Host and Port.
func (o Options) ListenAddr() string {
	host := o.Host
	if host == "" {
		host = defaultServerHost
	}
	port := o.Port
	if port < 0 {
		port = defaultServerPort
	}
	return net.JoinHostPort(host, fmt.Sprintf("%d", port))
}

// Runtime holds a live Uploader Plus backend server and all initialized subsystems.
type Runtime struct {
	Addr     string
	URL      string
	Port     int
	Server   *http.Server
	Hub      *sockr.Hub
	Cancel   context.CancelFunc
	ServeErr chan error

	shutdownOnce sync.Once
}

// StartBackend bootstraps all managers, binds the TCP listener synchronously, and serves HTTP/WS in the background.
// When StartBackend returns without error, rt.URL is already accepting connections.
func StartBackend(opts Options) (*Runtime, error) {
	updater.CleanupOldBinary()

	if opts.Host == "" {
		opts.Host = defaultServerHost
	}

	addr := opts.ListenAddr()
	var (
		ln  net.Listener
		err error
	)
	for attempt := 0; attempt < 12; attempt++ {
		ln, err = net.Listen("tcp", addr)
		if err == nil {
			break
		}
		if attempt < 11 {
			time.Sleep(250 * time.Millisecond)
		}
	}
	if err != nil {
		return nil, fmt.Errorf("failed to listen on %s: %w", addr, err)
	}

	actualAddr := ln.Addr().String()
	actualPort := opts.Port
	if tcpAddr, ok := ln.Addr().(*net.TCPAddr); ok {
		actualPort = tcpAddr.Port
	}

	browserHost := opts.Host
	if browserHost == "" || browserHost == "0.0.0.0" || browserHost == "::" {
		browserHost = "127.0.0.1"
	}
	displayURL := fmt.Sprintf("http://%s:%d", browserHost, actualPort)

	appCtx, appCancel := context.WithCancel(context.Background())

	initManagers()
	applyConcurrencyLimits()
	registerDownloadHooks()

	hub := initWebSocketHub(appCtx)
	handler := buildHTTPHandler(hub)

	server := &http.Server{
		Addr:              actualAddr,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	serveErr := make(chan error, 1)
	go func() {
		defer close(serveErr)
		defer crashguard.RecoverWithCallback("http-server", func(r any, _ string) {
			serveErr <- fmt.Errorf("http server panic recovered: %v", r)
		})
		logger.Infof("HTTP Server listening at %s (bound %s)", displayURL, actualAddr)
		if err := server.Serve(ln); err != nil && err != http.ErrServerClosed {
			serveErr <- err
		}
	}()

	return &Runtime{
		Addr:     actualAddr,
		URL:      displayURL,
		Port:     actualPort,
		Server:   server,
		Hub:      hub,
		Cancel:   appCancel,
		ServeErr: serveErr,
	}, nil
}

// Shutdown gracefully stops all background loops, active tasks, WebSocket clients, HTTP server,
// download engines, flushes audit logs/DB writers, and closes SQLite last. Safe to call multiple times.
func (rt *Runtime) Shutdown() {
	if rt == nil {
		return
	}
	rt.shutdownOnce.Do(func() {
		logger.Info("Shutting down application... closing active tasks, sessions, and storage handles.")
		// 1. Stop all background schedulers, telemetry, session cleanup, and sync runner loops
		if rt.Cancel != nil {
			rt.Cancel()
		}
		// 2. Cancel all running Task Runner jobs and active host uploads/copies
		api.StopAllActiveTasks()
		// 3. Disconnect all WebSocket clients
		if rt.Hub != nil {
			rt.Hub.CloseAll()
		}
		// 4. Gracefully drain and stop HTTP server
		if rt.Server != nil {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := rt.Server.Shutdown(ctx); err != nil {
				logger.Errorf("[Shutdown] server.Shutdown failed: %v", err)
			}
		}
		// 5. Stop HTTP & BitTorrent download engines while SQLite is still open so state persists cleanly
		if engine.Instance != nil {
			engine.Instance.StopEngines()
		}
		if torrentpkg.Manager != nil {
			torrentpkg.Manager.SaveSession()
			torrentpkg.Manager.Close()
		}
		// 6. Flush buffered audit logs and detach all secondary SQLite handles BEFORE closing SQLite
		logger.Shutdown()
		notifications.SetDB(nil)
		cache.SetDB(nil)
		// 7. Close SQLite repository last so no writer ever encounters "sql: database is closed"
		if engine.Instance != nil {
			engine.Instance.CloseDB()
		}
	})
}

// RunServer starts the Uploader Plus backend in headless/server mode and blocks until SIGINT/SIGTERM or fatal error.
func RunServer(opts Options, onReady func(rt *Runtime)) error {
	rt, err := StartBackend(opts)
	if err != nil {
		return err
	}
	defer rt.Shutdown()

	if onReady != nil {
		onReady(rt)
	}

	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(sigChan)

	stopCh := make(chan struct{}, 1)
	api.SetUpdateRestartHook(func() {
		select {
		case stopCh <- struct{}{}:
		default:
		}
	})

	select {
	case <-sigChan:
		return nil
	case <-stopCh:
		return nil
	case srvErr, ok := <-rt.ServeErr:
		if ok && srvErr != nil {
			return srvErr
		}
		return nil
	}
}

// Run bootstraps all application subsystems and starts the HTTP/WebSocket control plane on the default address.
func Run() {
	if err := RunServer(DefaultOptions(), nil); err != nil {
		logger.Fatalf("Uploader Plus server error: %v", err)
	}
}
