package progress

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"uploaderplus/internal/bandwidth"
	"uploaderplus/internal/config"

	"uploaderplus/pkg/logger"
)

var globalUploadLimiter = bandwidth.NewLimiter()

// SetGlobalUploadLimit sets the global upload speed ceiling in bytes/sec (0 = unlimited).
func SetGlobalUploadLimit(bytesPerSec int64) {
	globalUploadLimiter.SetGlobalLimits(0, bytesPerSec)
}

// HostProgressReader tracks and periodically reports upload or download stream progress.
type HostProgressReader struct {
	HostName        string
	Reader          io.Reader
	Total           int64
	Uploaded        int64
	Current         int64
	LastBytes       int64
	SmoothedSpeed   float64
	StartTime       time.Time
	LastReport      time.Time
	LastLogTime     time.Time
	ProgressFn      config.HostUploadProgressFunc
	Mu              sync.Mutex
	readsSinceCheck int
	isDownloadOnce  sync.Once
	isDownload      bool
}

func computeIsDownload(hostName string) bool {
	return strings.HasSuffix(strings.ToLower(hostName), "download")
}

func (p *HostProgressReader) checkIsDownload() bool {
	p.isDownloadOnce.Do(func() {
		p.isDownload = computeIsDownload(p.HostName)
	})
	return p.isDownload
}

// New creates and initializes a new HostProgressReader.
func New(hostName string, r io.Reader, total int64, fn config.HostUploadProgressFunc) *HostProgressReader {
	now := time.Now()
	p := &HostProgressReader{
		HostName:    hostName,
		Reader:      r,
		Total:       total,
		StartTime:   now,
		LastReport:  now,
		LastLogTime: now,
		ProgressFn:  fn,
		isDownload:  computeIsDownload(hostName),
	}
	p.isDownloadOnce.Do(func() {})
	return p
}

func (p *HostProgressReader) Read(b []byte) (int, error) {
	n, err := p.Reader.Read(b)
	if n > 0 {
		if !p.checkIsDownload() {
			_ = globalUploadLimiter.WaitUpload(context.Background(), "", n)
		}
		var (
			shouldReport bool
			cb           config.HostUploadProgressFunc
			uploaded     int64
			total        int64
			speed        float64
			percent      float64
		)

		p.Mu.Lock()
		p.Uploaded += int64(n)
		p.Current = p.Uploaded
		p.readsSinceCheck++
		atEnd := p.Total > 0 && p.Uploaded >= p.Total
		// Skip time.Now() syscall on tiny intermediate chunks until 64 KiB delta, 8 reads, or EOF
		if p.ProgressFn != nil && (atEnd || p.Uploaded-p.LastBytes >= 64*1024 || p.readsSinceCheck >= 8) {
			p.readsSinceCheck = 0
			now := time.Now()
			deltaSec := now.Sub(p.LastReport).Seconds()
			if deltaSec >= 0.25 || atEnd {
				deltaBytes := p.Uploaded - p.LastBytes
				p.LastBytes = p.Uploaded

				if deltaSec >= 0.20 && deltaBytes > 0 {
					instSpeed := float64(deltaBytes) / deltaSec
					if p.SmoothedSpeed <= 0 {
						p.SmoothedSpeed = instSpeed
					} else {
						p.SmoothedSpeed = 0.6*instSpeed + 0.4*p.SmoothedSpeed
					}
				}
				speed = p.SmoothedSpeed
				if speed <= 0 {
					elapsed := now.Sub(p.StartTime).Seconds()
					if elapsed > 0 {
						speed = float64(p.Uploaded) / elapsed
					}
				}

				if p.Total > 0 {
					percent = float64(p.Uploaded) * 100 / float64(p.Total)
				}

				p.LastReport = now
				if p.ProgressFn != nil {
					shouldReport = true
					cb = p.ProgressFn
					uploaded = p.Uploaded
					total = p.Total
				}
			}
		}
		p.Mu.Unlock()

		// Invoke callback outside p.Mu to prevent lock contention and callback deadlocks
		if shouldReport && cb != nil {
			cb(uploaded, total, speed, percent)
		}
	}
	return n, err
}

// Close closes the underlying Reader if it implements io.Closer.
func (p *HostProgressReader) Close() error {
	if p == nil || p.Reader == nil {
		return nil
	}
	if closer, ok := p.Reader.(io.Closer); ok {
		return closer.Close()
	}
	return nil
}

// SaveResponseToFile streams an HTTP response body to dstFilePath while reporting progress.
func SaveResponseToFile(ctx context.Context, resp *http.Response, dstFilePath, hostLabel string, progressCb config.HostUploadProgressFunc) error {
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		bodySample, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return fmt.Errorf("%s download failed with HTTP %d: %s", hostLabel, resp.StatusCode, string(bodySample))
	}

	if err := os.MkdirAll(filepath.Dir(dstFilePath), 0755); err != nil {
		logger.Errorf("[Uploader] SaveResponseToFile: os.MkdirAll failed: %v", err)
		return fmt.Errorf("failed creating download directory: %w", err)
	}

	tmpFile := dstFilePath + ".part"
	outFile, err := os.Create(tmpFile)
	if err != nil {
		logger.Errorf("[Uploader] SaveResponseToFile: os.Create failed: %v", err)
		return fmt.Errorf("failed creating file %s: %w", tmpFile, err)
	}

	pr := New(hostLabel, resp.Body, resp.ContentLength, progressCb)

	buf := make([]byte, 256*1024) // 256 KiB buffer
	_, copyErr := io.CopyBuffer(outFile, pr, buf)
	closeErr := outFile.Close()

	if copyErr != nil {
		logger.Errorf("[Uploader] SaveResponseToFile error: %v", copyErr)
		_ = os.Remove(tmpFile)
		return fmt.Errorf("stream interrupted: %w", copyErr)
	}
	if closeErr != nil {
		logger.Errorf("[Uploader] SaveResponseToFile error: %v", closeErr)
		_ = os.Remove(tmpFile)
		return fmt.Errorf("failed closing file: %w", closeErr)
	}

	_ = os.Remove(dstFilePath)
	if err := os.Rename(tmpFile, dstFilePath); err != nil {
		logger.Errorf("[Uploader] SaveResponseToFile: os.Rename failed: %v", err)
		return fmt.Errorf("failed to finalize %s: %w", dstFilePath, err)
	}

	logger.Infof("[%s] Saved stream successfully to %s", hostLabel, dstFilePath)
	return nil
}
