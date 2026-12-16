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
	if strings.EqualFold(req.SrcHostname, "local") {
		return copyLocalFileToHost(ctx, req, progressCb)
	}
	sameAccount := req.SrcHostname == req.DstHostname && strings.EqualFold(req.SrcTitle, req.DstTitle)
	if sameAccount || (req.SrcHostname == "doodstream" && req.DstHostname == "doodstream") {
		if res, handled, err := handleServerSideCopyOrMove(ctx, req, sameAccount, progressCb); handled {
			return res, err
		}
	}
	if err := checkSourceDownloadSupported(req.SrcHostname); err != nil {
		return nil, err
	}
	if SupportsZeroDiskStreamUpload(req.DstHostname) && !strings.EqualFold(req.SrcHostname, "mega") {
		if res, handled, err := handleStreamCrossHostCopy(ctx, req, progressCb); handled {
			return res, err
		}
	}
	return copyViaDiskBuffer(ctx, req, progressCb)
}

func resolveLocalSourceFile(fileID string) (string, os.FileInfo, error) {
	localPath := fileID
	if !filepath.IsAbs(localPath) {
		localPath = filepath.Join(config.GetDownloadDir(), fileID)
	}
	fi, err := os.Stat(localPath)
	if err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: os.Stat failed: %v", err)
		altPath := filepath.Join(config.GetDownloadDir(), filepath.Base(localPath))
		altFi, altErr := os.Stat(altPath)
		if altErr != nil {
			logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: os.Stat failed: %v", altErr)
			return "", nil, fmt.Errorf("local file not found: %s", fileID)
		}
		localPath, fi = altPath, altFi
	}
	if fi.IsDir() {
		return "", nil, fmt.Errorf("cannot copy folder directly: %s", fileID)
	}
	return localPath, fi, nil
}

func copyLocalFileToHost(ctx context.Context, req CopyFileRequest, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	localPath, fi, err := resolveLocalSourceFile(req.FileID)
	if err != nil {
		return nil, err
	}
	logger.Infof("[LocalToHostCopy] Transferring local file %q (%d bytes) to %s:%s (folder=%q)",
		localPath, fi.Size(), req.DstHostname, req.DstTitle, req.DstFolderID)

	uploadRes, err := uploadTempFileToDestination(ctx, req.DstHostname, req.DstTitle, localPath, req.DstFolderID, progressCb)
	if err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: uploadTempFileToDestination failed: %v", err)
		return nil, fmt.Errorf("failed to upload local file to %s: %w", req.DstHostname, err)
	}
	if req.Mode == "cut" || req.Mode == "move" {
		if rmErr := os.Remove(localPath); rmErr != nil {
			logger.Warnf("[LocalToHostCopy] File uploaded to %s, but deleting local file %s failed: %v", req.DstHostname, localPath, rmErr)
			uploadRes = &CopyMoveWarningResult{Result: uploadRes, SourceDeleteWarning: rmErr.Error()}
		}
	}
	cache.InvalidateHostAccountCache(req.DstHostname, req.DstTitle)
	if progressCb != nil {
		progressCb(fi.Size(), fi.Size(), 0, 100)
	}
	return uploadRes, nil
}

func handleServerSideCopyOrMove(ctx context.Context, req CopyFileRequest, sameAccount bool, progressCb host_regiester.HostUploadProgressFunc) (any, bool, error) {
	res, handled, err := tryServerSideCopyOrMove(ctx, req, sameAccount)
	if !handled {
		return nil, false, nil
	}
	if err == nil {
		cache.InvalidateHostAccountCache(req.DstHostname, req.DstTitle)
		if req.Mode == "cut" || req.Mode == "move" {
			cache.InvalidateHostAccountCache(req.SrcHostname, req.SrcTitle)
		}
		if progressCb != nil {
			progressCb(100, 100, 0, 100)
		}
	}
	return res, true, err
}

func handleStreamCrossHostCopy(ctx context.Context, req CopyFileRequest, progressCb host_regiester.HostUploadProgressFunc) (any, bool, error) {
	res, err := StreamCrossHostCopy(ctx, req, progressCb)
	if err == nil {
		if progressCb != nil {
			progressCb(100, 100, 0, 100)
		}
		return res, true, nil
	}
	if errors.Is(err, ErrHostDownloadNotSupported) || errors.Is(err, ErrHTMLOrErrorPayload) {
		return nil, true, err
	}
	logger.Infof("[CrossHostCopy] Direct streaming bridge skipped or failed (%v); falling back to disk-buffered transfer", err)
	return nil, false, nil
}

func copyViaDiskBuffer(ctx context.Context, req CopyFileRequest, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	logger.Infof("[CrossHostCopy] Bridging %s (%s:%s) file=%q (%s) -> %s:%s (folder=%q) via disk buffer",
		strings.ToUpper(req.Mode), req.SrcHostname, req.SrcTitle, req.FileName, req.FileID, req.DstHostname, req.DstTitle, req.DstFolderID)

	tmpDir, err := os.MkdirTemp("", "uploaderplus-hostcopy-*")
	if err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: os.MkdirTemp failed: %v", err)
		return nil, fmt.Errorf("%w: %v", ErrFailedCreateTempDir, err)
	}
	defer os.RemoveAll(tmpDir)

	tmpFilePath := filepath.Join(tmpDir, sanitizeTempFileName(req.FileName))
	if err := DownloadHostFileToPath(ctx, req, tmpFilePath, makeDownloadProgressMapper(progressCb)); err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: DownloadHostFileToPath failed: %v", err)
		return nil, fmt.Errorf("failed to download source file from %s: %w", req.SrcHostname, err)
	}
	fi, statErr := os.Stat(tmpFilePath)
	if statErr != nil || fi.Size() == 0 {
		return nil, fmt.Errorf("%w from %s", ErrDownloadedFileEmpty, req.SrcHostname)
	}
	uploadRes, err := uploadTempFileToDestination(ctx, req.DstHostname, req.DstTitle, tmpFilePath, req.DstFolderID, makeUploadProgressMapper(progressCb))
	if err != nil {
		logger.Errorf("[CrossHostCopy] CopyOrMoveFileBetweenHosts: uploadTempFileToDestination failed: %v", err)
		return nil, fmt.Errorf("failed to upload file to %s: %w", req.DstHostname, err)
	}
	return finalizeDiskBufferedCopy(req, uploadRes, fi.Size(), progressCb), nil
}

func finalizeDiskBufferedCopy(req CopyFileRequest, uploadRes any, fileSize int64, progressCb host_regiester.HostUploadProgressFunc) any {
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
		progressCb(fileSize, fileSize, 0, 100)
	}
	return uploadRes
}
