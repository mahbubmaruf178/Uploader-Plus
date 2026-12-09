package pacer

import (
	"context"
	"errors"
	"fmt"
	"io"
	"math/rand"
	"net"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"uploaderplus/pkg/logger"
)

// PacerConfig defines pacing and retry settings modeled after rclone's fs/pacer and backend drivers.
type PacerConfig struct {
	MinSleep    time.Duration
	MaxSleep    time.Duration
	MaxAttempts int
	DecayRate   float64
}

// DefaultPacerConfig returns standard rclone-compatible pacer defaults.
func DefaultPacerConfig() PacerConfig {
	return PacerConfig{
		MinSleep:    50 * time.Millisecond,
		MaxSleep:    16 * time.Second,
		MaxAttempts: 8,
		DecayRate:   2.0,
	}
}

// Pacer regulates API request rates and transparently retries on transient errors with exponential backoff & jitter.
type Pacer struct {
	mu          sync.Mutex
	cfg         PacerConfig
	consecutive int
	lastSleep   time.Duration
}

// NewPacer creates an rclone-style pacer with exponential backoff and jitter.
func NewPacer(cfg PacerConfig) *Pacer {
	if cfg.MaxAttempts <= 0 {
		cfg.MaxAttempts = 8
	}
	if cfg.MinSleep <= 0 {
		cfg.MinSleep = 50 * time.Millisecond
	}
	if cfg.MaxSleep <= 0 {
		cfg.MaxSleep = 16 * time.Second
	}
	if cfg.DecayRate <= 1.0 {
		cfg.DecayRate = 2.0
	}
	return &Pacer{
		cfg:       cfg,
		lastSleep: cfg.MinSleep,
	}
}

var (
	// DefaultGlobalPacer is the shared pacer instance for cloud driver requests.
	DefaultGlobalPacer = NewPacer(DefaultPacerConfig())

	// SharedUploadTransport provides safe dial/TLS/header timeouts for streaming uploads without capping total body transfer duration.
	SharedUploadTransport = &http.Transport{
		Proxy: http.ProxyFromEnvironment,
		DialContext: (&net.Dialer{
			Timeout:   30 * time.Second,
			KeepAlive: 30 * time.Second,
		}).DialContext,
		ForceAttemptHTTP2:     true,
		MaxIdleConns:          100,
		IdleConnTimeout:       90 * time.Second,
		TLSHandshakeTimeout:   15 * time.Second,
		ExpectContinueTimeout: 5 * time.Second,
		ResponseHeaderTimeout: 60 * time.Second,
	}
)

// NewStreamingHTTPClient returns an http.Client with no overall body timeout (for multi-GB uploads)
// backed by SharedUploadTransport so hung sockets and stalled headers still time out cleanly.
func NewStreamingHTTPClient() *http.Client {
	return &http.Client{
		Timeout:   0,
		Transport: SharedUploadTransport,
	}
}

// IsTransientHTTPStatus returns true for temporary rate limiting and server error status codes.
func IsTransientHTTPStatus(code int) bool {
	return code == http.StatusTooManyRequests || // 429
		code == http.StatusInternalServerError || // 500
		code == http.StatusBadGateway || // 502
		code == http.StatusServiceUnavailable || // 503
		code == http.StatusGatewayTimeout // 504
}

// IsTransientError checks if an error represents a temporary network disruption or rate limit.
func IsTransientError(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, context.Canceled) {
		return false
	}
	if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
		return true
	}
	var netErr net.Error
	if errors.As(err, &netErr) && netErr.Timeout() {
		return true
	}
	errStr := strings.ToLower(err.Error())
	transientKeywords := []string{
		"transient",
		"status 429",
		"http 429",
		"status 500",
		"http 500",
		"status 502",
		"http 502",
		"status 503",
		"http 503",
		"status 504",
		"http 504",
		"connection reset",
		"connection refused",
		"broken pipe",
		"timeout",
		"too many requests",
		"rate limit",
		"ratelimit",
		"slow down",
		"slow_down",
		"user_rate_limit",
		"temporary failure",
		"handshake timeout",
		"tls handshake",
		"bad gateway",
		"service unavailable",
		"gateway timeout",
	}
	for _, kw := range transientKeywords {
		if strings.Contains(errStr, kw) {
			return true
		}
	}
	return false
}

// ParseRetryAfterHeader extracts the wait duration from an HTTP Retry-After header.
func ParseRetryAfterHeader(hdr http.Header) time.Duration {
	if hdr == nil {
		return 0
	}
	val := strings.TrimSpace(hdr.Get("Retry-After"))
	if val == "" {
		return 0
	}
	// Try parsing as integer seconds (e.g. "120")
	if sec, err := strconv.Atoi(val); err == nil && sec > 0 {
		return time.Duration(sec) * time.Second
	}
	// Try parsing as HTTP-Date (RFC1123)
	if t, err := http.ParseTime(val); err == nil {
		wait := time.Until(t)
		if wait > 0 {
			return wait
		}
	}
	return 0
}

// CalculateBackoff returns an exponential backoff duration with +/- 20% random jitter (matching rclone fs/pacer).
func (p *Pacer) CalculateBackoff(attempt int, retryAfter time.Duration) time.Duration {
	if retryAfter > 0 {
		// Cap retry-after to reasonable limit (e.g. 60 seconds)
		if retryAfter > 60*time.Second {
			retryAfter = 60 * time.Second
		}
		return retryAfter
	}

	p.mu.Lock()
	defer p.mu.Unlock()

	factor := 1 << attempt
	if factor <= 0 || factor > 64 {
		factor = 64
	}
	delay := p.cfg.MinSleep * time.Duration(factor)
	if delay > p.cfg.MaxSleep {
		delay = p.cfg.MaxSleep
	}

	// Add random jitter between 80% and 120%
	jitter := 0.8 + 0.4*rand.Float64()
	delay = time.Duration(float64(delay) * jitter)
	return delay
}

// ExecuteWithRetry runs an operation up to maxAttempts, backing off exponentially on transient errors.
func (p *Pacer) ExecuteWithRetry(ctx context.Context, opName string, fn func(attempt int) error) error {
	maxAttempts := p.cfg.MaxAttempts
	var lastErr error

	for attempt := 0; attempt < maxAttempts; attempt++ {
		if err := ctx.Err(); err != nil {
			logger.Errorf("[Engine] Pacer.ExecuteWithRetry: ctx.Err failed: %v", err)
			return err
		}

		err := fn(attempt)
		if err == nil {
			return nil
		}

		lastErr = err
		if !IsTransientError(err) {
			// Non-transient errors (e.g. 401 Unauthorized, 404 Not Found) should fail fast
			return err
		}

		if attempt+1 >= maxAttempts {
			break
		}

		backoff := p.CalculateBackoff(attempt, 0)
		logger.Warnf("[Rclone Pacer] %s transient failure on attempt %d/%d (%v); retrying in %v...",
			opName, attempt+1, maxAttempts, err, backoff)

		select {
		case <-time.After(backoff):
		case <-ctx.Done():
			return ctx.Err()
		}
	}

	return fmt.Errorf("%s failed after %d attempts: %w", opName, maxAttempts, lastErr)
}

// RcloneMimeType resolves the MIME type of a file or filename, matching rclone fs/mimetype.
func RcloneMimeType(filePathOrName string) string {
	return RcloneMimeTypeByExtension(filePathOrName)
}

// RcloneMimeTypeByExtension resolves streaming MIME types with comprehensive fallbacks (matching rclone fs/mimetype).
func RcloneMimeTypeByExtension(filename string) string {
	ext := strings.ToLower(filepath.Ext(filename))
	switch ext {
	// Video
	case ".mp4":
		return "video/mp4"
	case ".mkv":
		return "video/x-matroska"
	case ".webm":
		return "video/webm"
	case ".avi":
		return "video/x-msvideo"
	case ".mov":
		return "video/quicktime"
	case ".wmv":
		return "video/x-ms-wmv"
	case ".flv":
		return "video/x-flv"
	case ".ts":
		return "video/mp2t"
	case ".m3u8":
		return "application/x-mpegURL"
	case ".3gp":
		return "video/3gpp"

	// Audio
	case ".mp3":
		return "audio/mpeg"
	case ".aac":
		return "audio/aac"
	case ".wav":
		return "audio/wav"
	case ".flac":
		return "audio/flac"
	case ".ogg":
		return "audio/ogg"
	case ".opus":
		return "audio/opus"
	case ".m4a":
		return "audio/mp4"

	// Subtitles / Docs
	case ".srt":
		return "application/x-subrip"
	case ".vtt":
		return "text/vtt"
	case ".txt":
		return "text/plain; charset=utf-8"
	case ".pdf":
		return "application/pdf"
	case ".json":
		return "application/json"

	// Archives
	case ".zip":
		return "application/zip"
	case ".rar":
		return "application/x-rar-compressed"
	case ".7z":
		return "application/x-7z-compressed"
	case ".tar":
		return "application/x-tar"
	case ".gz":
		return "application/gzip"

	default:
		return "application/octet-stream"
	}
}
