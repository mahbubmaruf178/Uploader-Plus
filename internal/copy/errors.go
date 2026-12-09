package copy

import "errors"

var (
	ErrSourceHostnameRequired   = errors.New("source hostname is required")
	ErrSourceFileIDRequired     = errors.New("source file_id is required")
	ErrDownloadedFileEmpty      = errors.New("downloaded file is empty or unreadable")
	ErrFailedCreateTempDir      = errors.New("failed to create temp dir for cross-host copy")
	ErrHostDownloadNotSupported = errors.New("host does not allow direct file download/copy")
	ErrHTMLOrErrorPayload       = errors.New("remote host returned an HTML/error page instead of the file")
)
