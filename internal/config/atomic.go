package config

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"uploaderplus/pkg/logger"
)

// writeAtomic writes payload data to a temporary file and renames it atomically to targetPath to prevent file corruption.
func writeAtomic(targetPath string, data []byte) error {
	dir := filepath.Dir(targetPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Errorf("[Config] writeAtomic: os.MkdirAll failed: %v", err)
		return fmt.Errorf("failed to create directory for %s: %w", targetPath, err)
	}

	tmpFile, err := os.CreateTemp(dir, "cfg_*.tmp")
	if err != nil {
		logger.Errorf("[Config] writeAtomic: os.CreateTemp failed: %v", err)
		return fmt.Errorf("failed to create temporary file: %w", err)
	}
	tmpName := tmpFile.Name()

	defer func() {
		_ = tmpFile.Close()
		_ = os.Remove(tmpName)
	}()

	if _, err := tmpFile.Write(data); err != nil {
		logger.Errorf("[Config] writeAtomic: tmpFile.Write failed: %v", err)
		return fmt.Errorf("failed to write to temporary config file: %w", err)
	}

	if err := tmpFile.Close(); err != nil {
		logger.Errorf("[Config] writeAtomic: tmpFile.Close failed: %v", err)
		return fmt.Errorf("failed to close temporary config file: %w", err)
	}

	if err := os.Rename(tmpName, targetPath); err != nil {
		logger.Errorf("[Config] writeAtomic: os.Rename failed: %v", err)
		return fmt.Errorf("failed to replace config file %s: %w", targetPath, err)
	}

	return nil
}

// GetDownloadDir returns the user's download directory (e.g. C:\Users\<user>\Downloads\UploaderPlus),
// ensuring the folder exists on disk.
func GetDownloadDir() string {
	subDir := DefaultDownloadSubDir
	if appCfg, err := GetAppConfig(); err == nil && appCfg != nil {
		if trimmed := strings.TrimSpace(appCfg.DownloadPath); trimmed != "" {
			subDir = trimmed
		}
	}

	var downloadDir string
	if filepath.IsAbs(subDir) {
		downloadDir = filepath.Clean(subDir)
	} else if userHome, err := os.UserHomeDir(); err == nil && userHome != "" {
		downloadDir = filepath.Join(userHome, "Downloads", subDir)
	} else {
		downloadDir = filepath.Join("./downloads", subDir)
	}

	_ = os.MkdirAll(downloadDir, 0755)
	return downloadDir
}
