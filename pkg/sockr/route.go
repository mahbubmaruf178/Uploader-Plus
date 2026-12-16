package sockr

import (
	"fmt"
	"net/http"
	"runtime/debug"
	"strings"
	"sync"

	"uploaderplus/pkg/logger"
)

// EventHandler defines the function signature for handling client WebSocket requests.
type EventHandler func(client *Ctx)

// Router maps event paths to their registered event handlers.
type Router struct {
	prefix string
	routes map[string]EventHandler
	mu     *sync.RWMutex
}

// NewRouter initializes a Router and runs provided route definition functions.
func NewRouter(registerFns ...func(*Router)) *Router {
	r := &Router{
		prefix: "",
		routes: make(map[string]EventHandler),
		mu:     &sync.RWMutex{},
	}
	for _, fn := range registerFns {
		if fn != nil {
			fn(r)
		}
	}
	return r
}

// normalizePath standardizes route format with a single leading slash and trimmed trailing slashes.
func normalizePath(path string) string {
	path = strings.Trim(path, "/")
	if path == "" {
		return "/"
	}
	return "/" + path
}

// joinPaths safely combines route prefixes with path segments.
func joinPaths(prefix, path string) string {
	full := strings.TrimSuffix(prefix, "/") + "/" + strings.TrimPrefix(path, "/")
	return normalizePath(full)
}

// Group returns a sub-router with a shared prefix referencing the same route map and mutex.
func (r *Router) Group(prefix string) *Router {
	if r.mu == nil {
		r.mu = &sync.RWMutex{}
	}
	return &Router{
		prefix: joinPaths(r.prefix, prefix),
		routes: r.routes,
		mu:     r.mu,
	}
}

// On registers an event handler function for a specified path.
func (r *Router) On(path string, handler EventHandler) {
	if r.mu != nil {
		r.mu.Lock()
		defer r.mu.Unlock()
	}

	fullPath := joinPaths(r.prefix, path)
	r.routes[fullPath] = handler
}

func (r *Router) lookupHandler(normPath string) (EventHandler, bool) {
	if r.mu != nil {
		r.mu.RLock()
		defer r.mu.RUnlock()
	}
	handler, exists := r.routes[normPath]
	return handler, exists
}

func dispatchWithRecover(client *Ctx, handler EventHandler, normPath, rawPath string) {
	defer func() {
		if rec := recover(); rec != nil {
			logger.Errorf("[SockR] Recovered panic in handler %q: %v\n%s", normPath, rec, string(debug.Stack()))
			if client != nil {
				client.JSON(http.StatusInternalServerError, map[string]any{
					"status":  "error",
					"error":   fmt.Sprintf("internal server error handling %s", rawPath),
					"message": fmt.Sprintf("internal server error handling %s", rawPath),
				})
			}
		}
	}()
	handler(client)
}

// Dispatch routes an incoming client request path to its registered handler function with panic recovery.
func (r *Router) Dispatch(client *Ctx, path string) {
	if path == "" {
		return
	}
	normPath := normalizePath(path)
	handler, exists := r.lookupHandler(normPath)
	if exists && handler != nil {
		dispatchWithRecover(client, handler, normPath, path)
		return
	}
	if client != nil && client.reqID() != "" {
		client.JSON(http.StatusNotFound, map[string]any{
			"status":  "error",
			"message": fmt.Sprintf("endpoint %s is not available (restart or rebuild app)", path),
		})
	}
}
