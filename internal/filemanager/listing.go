package filemanager

import (
	"fmt"
	"os"
	"path/filepath"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"
)

// ListDirectory reads and formats file system entries for a given target path.
func (s *Service) ListDirectory(requestPath string) (string, []config.FileItem, error) {
	targetPath, err := s.resolveAndValidateJail(requestPath)
	if err != nil {
		logger.Errorf("[FileManager] Service.ListDirectory: s.resolveAndValidateJail failed: %v", err)
		return "", nil, err
	}

	entries, err := os.ReadDir(targetPath)
	if err != nil {
		logger.Errorf("[FileManager] Service.ListDirectory: os.ReadDir failed: %v", err)
		return "", nil, fmt.Errorf("failed to read directory %s: %w", targetPath, err)
	}

	items := make([]config.FileItem, 0, len(entries))
	for _, entry := range entries {
		item, ok := formatFileItem(entry, targetPath)
		if ok {
			items = append(items, item)
		}
	}

	return targetPath, items, nil
}

// formatFileItem constructs a config.FileItem from an os.DirEntry.
func formatFileItem(entry os.DirEntry, targetPath string) (config.FileItem, bool) {
	info, err := entry.Info()
	if err != nil {
		logger.Errorf("[FileManager] formatFileItem: entry.Info failed: %v", err)
		// Skip items with unreadable stats (e.g. permission issues)
		return config.FileItem{}, false
	}

	itemType := "file"
	itemCount := 0
	if entry.IsDir() {
		itemType = "folder"
		if subEntries, err := os.ReadDir(filepath.Join(targetPath, entry.Name())); err == nil {
			itemCount = len(subEntries)
		}
	}

	item := config.FileItem{
		Name:      entry.Name(),
		Type:      itemType,
		Date:      info.ModTime().Format("2006-01-02 15:04:05"),
		ItemCount: itemCount,
	}

	if !entry.IsDir() {
		item.Size = info.Size()
	}

	return item, true
}
