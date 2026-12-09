package copy

import (
	"context"

	"uploaderplus/internal/host_regiester"
)

// CopyFileRequest describes a file copy or move (cut) operation within the same host/account
// or across two different host drivers/accounts.
type CopyFileRequest struct {
	Mode        string `json:"mode"`         // "copy" or "cut"
	SrcHostname string `json:"src_hostname"` // Source host driver (e.g. "google_drive", "dropbox", "doodstream")
	SrcTitle    string `json:"src_title"`    // Source account title
	FileID      string `json:"file_id"`      // Source file ID / code / path
	FileName    string `json:"file_name"`    // Source file display name
	DownloadURL string `json:"download_url"` // Optional direct or embed URL from file listing
	DstHostname string `json:"dst_hostname"` // Destination host driver
	DstTitle    string `json:"dst_title"`    // Destination account title
	DstFolderID string `json:"dst_folder_id"`
}

type hostDownloadHandler func(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest, dstFilePath string, progressCb host_regiester.HostUploadProgressFunc) error

type hostUploadDispatcher func(ctx context.Context, cfg *host_regiester.UploadConfig, localFilePath, dstFolderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error)

type hostFileDeleter func(cfg *host_regiester.UploadConfig, fileID string) error

type serverSideHandler func(ctx context.Context, req CopyFileRequest, isMove bool) (any, bool, error)
