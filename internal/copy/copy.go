package copy

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/logger"
)

// CopyMoveWarningResult wraps a successful destination upload when a move/cut
// operation could not delete the original source file.
type CopyMoveWarningResult struct {
	Result              any    `json:"result,omitempty"`
	SourceDeleteWarning string `json:"source_delete_warning"`
}

func normalizeCopyRequest(req *CopyFileRequest) error {
	req.Mode = strings.ToLower(strings.TrimSpace(req.Mode))
	if req.Mode != "cut" && req.Mode != "move" {
		req.Mode = "copy"
	}
	req.SrcHostname = strings.ToLower(strings.TrimSpace(req.SrcHostname))
	req.DstHostname = strings.ToLower(strings.TrimSpace(req.DstHostname))
	req.SrcTitle = strings.TrimSpace(req.SrcTitle)
	req.DstTitle = strings.TrimSpace(req.DstTitle)
	req.FileID = strings.TrimSpace(req.FileID)
	req.FileName = strings.TrimSpace(req.FileName)
	req.DstFolderID = strings.TrimSpace(req.DstFolderID)

	if req.DstHostname == "" {
		req.DstHostname = req.SrcHostname
	}
	if req.DstTitle == "" && req.DstHostname == req.SrcHostname {
		req.DstTitle = req.SrcTitle
	}
	if req.SrcHostname == "" {
		return ErrSourceHostnameRequired
	}
	if req.FileID == "" {
		return ErrSourceFileIDRequired
	}
	if req.FileName == "" {
		req.FileName = filepath.Base(req.FileID)
		if req.FileName == "" || req.FileName == "." || req.FileName == "/" {
			req.FileName = "copied_file.mp4"
		}
	}
	return nil
}

func sanitizeTempFileName(name string) string {
	base := filepath.Base(strings.TrimSpace(name))
	replacer := strings.NewReplacer(
		"/", "_", "\\", "_", ":", "_", "*", "_",
		"?", "_", "\"", "_", "<", "_", ">", "_", "|", "_",
	)
	clean := strings.TrimSpace(replacer.Replace(base))
	if clean == "" || clean == "." || clean == ".." {
		return "copied_file.mp4"
	}
	return clean
}

func makeDownloadProgressMapper(progressCb host_regiester.HostUploadProgressFunc) host_regiester.HostUploadProgressFunc {
	return func(downloaded, total int64, speedBps, pct float64) {
		if progressCb != nil {
			progressCb(downloaded/2, total, speedBps, pct*0.5)
		}
	}
}

func makeUploadProgressMapper(progressCb host_regiester.HostUploadProgressFunc) host_regiester.HostUploadProgressFunc {
	return func(uploaded, total int64, speedBps, pct float64) {
		if progressCb != nil {
			combinedPct := 50.0 + (pct * 0.5)
			if combinedPct > 100 {
				combinedPct = 100
			}
			progressCb(total/2+uploaded/2, total, speedBps, combinedPct)
		}
	}
}

// CopyOrMoveFileBetweenHosts copies or moves a file from (SrcHostname, SrcTitle) to (DstHostname, DstTitle, DstFolderID).
//
// Strategy:
//  1. Fast Path (Server-Side Copy/Clone/Move):
//     - When source and destination are the same host & account (or both are Doodstream accounts which support cross-account file_code cloning),
//     attempt a native zero-bandwidth server-side API call first.
//  2. Universal Cross-Host Bridge:
//     - Stream-download the file from the source host driver into a temporary directory using the original filename
//     (reporting 0% -> 50% progress), then stream-upload it to the destination host driver (reporting 50% -> 100% progress).
//     - If Mode == "cut" / "move", delete the source file after the destination upload succeeds.
func CopyOrMoveFileBetweenHosts(ctx context.Context, req CopyFileRequest, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	if err := normalizeCopyRequest(&req); err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: normalizeCopyRequest failed: %v", err)
		return nil, err
	}

	// 0. Direct Local File -> Host File Upload to any folder
	if strings.EqualFold(req.SrcHostname, "local") {
		localPath := req.FileID
		if !filepath.IsAbs(localPath) {
			localPath = filepath.Join(config.GetDownloadDir(), req.FileID)
		}
		fi, err := os.Stat(localPath)
		if err != nil {
			logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: os.Stat failed: %v", err)
			altPath := filepath.Join(config.GetDownloadDir(), filepath.Base(localPath))
			if altFi, altErr := os.Stat(altPath); altErr == nil {
				localPath = altPath
				fi = altFi
			} else {
				logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: os.Stat failed: %v", altErr)
				return nil, fmt.Errorf("local file not found: %s", req.FileID)
			}
		}
		if fi.IsDir() {
			return nil, fmt.Errorf("cannot copy folder directly: %s", req.FileID)
		}

		logger.Infof("[LocalToHostCopy] Transferring local file %q (%d bytes) to %s:%s (folder=%q)",
			localPath, fi.Size(), req.DstHostname, req.DstTitle, req.DstFolderID)

		uploadRes, err := uploadTempFileToDestination(ctx, req.DstHostname, req.DstTitle, localPath, req.DstFolderID, progressCb)
		if err != nil {
			logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: uploadTempFileToDestination failed: %v", err)
			return nil, fmt.Errorf("failed to upload local file to %s: %w", req.DstHostname, err)
		}

		if req.Mode == "cut" || req.Mode == "move" {
			if err := os.Remove(localPath); err != nil {
				logger.Warnf("[LocalToHostCopy] File uploaded to %s, but deleting local file %s failed: %v", req.DstHostname, localPath, err)
				uploadRes = &CopyMoveWarningResult{
					Result:              uploadRes,
					SourceDeleteWarning: err.Error(),
				}
			}
		}
		cache.InvalidateHostAccountCache(req.DstHostname, req.DstTitle)
		if progressCb != nil {
			progressCb(fi.Size(), fi.Size(), 0, 100)
		}
		return uploadRes, nil
	}

	sameAccount := req.SrcHostname == req.DstHostname && strings.EqualFold(req.SrcTitle, req.DstTitle)

	// 1. Try native server-side copy/move when supported
	if sameAccount || (req.SrcHostname == "doodstream" && req.DstHostname == "doodstream") {
		if res, handled, err := tryServerSideCopyOrMove(ctx, req, sameAccount); handled {
			if err == nil {
				cache.InvalidateHostAccountCache(req.DstHostname, req.DstTitle)
				if req.Mode == "cut" || req.Mode == "move" {
					cache.InvalidateHostAccountCache(req.SrcHostname, req.SrcTitle)
				}
				if progressCb != nil {
					progressCb(100, 100, 0, 100)
				}
			}
			return res, err
		}
	}

	// 1.5 Fail fast if the source host does not allow direct file download/copy
	if err := checkSourceDownloadSupported(req.SrcHostname); err != nil {
		return nil, err
	}

	// 2. Direct Streaming Cloud-to-Cloud Copy (zero disk writes via io.Pipe)
	// Only attempt when both source and destination support direct HTTP/pipe streaming
	// (avoids opening a wasted source download stream and false error logs for hosts like MEGA).
	if SupportsZeroDiskStreamUpload(req.DstHostname) && !strings.EqualFold(req.SrcHostname, "mega") {
		if res, err := StreamCrossHostCopy(ctx, req, progressCb); err == nil {
			if progressCb != nil {
				progressCb(100, 100, 0, 100)
			}
			return res, nil
		} else {
			if errors.Is(err, ErrHostDownloadNotSupported) || errors.Is(err, ErrHTMLOrErrorPayload) {
				return nil, err
			}
			logger.Infof("[CrossHostCopy] Direct streaming bridge skipped or failed (%v); falling back to disk-buffered transfer", err)
		}
	}

	// 3. Fallback Disk-Buffered Bridge: Download from Source Host -> Temp File -> Upload to Destination Host
	logger.Infof("[CrossHostCopy] Bridging %s (%s:%s) file=%q (%s) -> %s:%s (folder=%q) via disk buffer",
		strings.ToUpper(req.Mode), req.SrcHostname, req.SrcTitle, req.FileName, req.FileID, req.DstHostname, req.DstTitle, req.DstFolderID)

	tmpDir, err := os.MkdirTemp("", "uploaderplus-hostcopy-*")
	if err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: os.MkdirTemp failed: %v", err)
		return nil, fmt.Errorf("%w: %v", ErrFailedCreateTempDir, err)
	}
	defer os.RemoveAll(tmpDir)

	safeName := sanitizeTempFileName(req.FileName)
	tmpFilePath := filepath.Join(tmpDir, safeName)

	// Phase 1: Download from source host (0..50% overall transfer progress)
	if err := DownloadHostFileToPath(ctx, req, tmpFilePath, makeDownloadProgressMapper(progressCb)); err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: DownloadHostFileToPath failed: %v", err)
		return nil, fmt.Errorf("failed to download source file from %s: %w", req.SrcHostname, err)
	}

	fi, statErr := os.Stat(tmpFilePath)
	if statErr != nil || fi.Size() == 0 {
		return nil, fmt.Errorf("%w from %s", ErrDownloadedFileEmpty, req.SrcHostname)
	}

	// Phase 2: Upload to destination host (50..100% overall transfer progress)
	uploadRes, err := uploadTempFileToDestination(ctx, req.DstHostname, req.DstTitle, tmpFilePath, req.DstFolderID, makeUploadProgressMapper(progressCb))
	if err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: uploadTempFileToDestination failed: %v", err)
		return nil, fmt.Errorf("failed to upload file to %s: %w", req.DstHostname, err)
	}

	// Phase 3: If mode is "cut" / "move", delete the source file from the source host
	if req.Mode == "cut" || req.Mode == "move" {
		if delErr := deleteSourceFileAfterMove(req.SrcHostname, req.SrcTitle, req.FileID); delErr != nil {
			logger.Warnf("[CrossHostCopy] File uploaded to %s, but deleting source file %s on %s failed: %v",
				req.DstHostname, req.FileID, req.SrcHostname, delErr)
			uploadRes = &CopyMoveWarningResult{
				Result:              uploadRes,
				SourceDeleteWarning: delErr.Error(),
			}
		}
		cache.InvalidateHostAccountCache(req.SrcHostname, req.SrcTitle)
	}
	cache.InvalidateHostAccountCache(req.DstHostname, req.DstTitle)

	if progressCb != nil {
		progressCb(fi.Size(), fi.Size(), 0, 100)
	}
	return uploadRes, nil
}
