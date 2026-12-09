package copy

import (
	"context"

	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/logger"
)

func uploadTempFileToDestination(ctx context.Context, dstHostname, dstTitle, localFilePath, dstFolderID string, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	driver, _, err := host_regiester.ResolveHostDriver(dstHostname, dstTitle)
	if err != nil {
		logger.Errorf("[CrossHostCopy] uploadTempFileToDestination: host_regiester.ResolveHostDriver failed: %v", err)
		return nil, err
	}
	return driver.UploadFileFromFileWithContext(ctx, localFilePath, dstFolderID, progressCb)
}

func deleteSourceFileAfterMove(srcHostname, srcTitle, fileID string) error {
	driver, _, err := host_regiester.ResolveHostDriver(srcHostname, srcTitle)
	if err != nil {
		logger.Errorf("[CrossHostCopy] deleteSourceFileAfterMove: host_regiester.ResolveHostDriver failed: %v", err)
		return err
	}
	return driver.DeleteFile(fileID)
}
