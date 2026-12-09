package automotion

import (
	"context"
	"strings"

	"uploaderplus/internal/config"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/logger"
)

type autoUploadHandler func(ctx context.Context, m *Manager, task *AutoUploadTask, hostsCfg *config.HostsConfig, progressCb host_regiester.HostUploadProgressFunc) (any, error)

func handleGenericHostUpload(ctx context.Context, _ *Manager, task *AutoUploadTask, _ *config.HostsConfig, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	driver, _, err := host_regiester.ResolveHostDriver(task.Host, task.AccountTitle)
	if err != nil {
		logger.Errorf("[AutoMotion] handleGenericHostUpload: host_regiester.ResolveHostDriver failed: %v", err)
		return nil, err
	}
	return driver.UploadFileFromFileWithContext(ctx, task.FilePath, task.FolderID, progressCb)
}

func getAutoUploadHandler(host string) (autoUploadHandler, bool) {
	cleanHost := strings.ToLower(strings.TrimSpace(host))
	if _, ok := host_regiester.GetDriverInfo(cleanHost); ok {
		return handleGenericHostUpload, true
	}
	return nil, false
}
