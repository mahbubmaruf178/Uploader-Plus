package filemanager

import (
	"path/filepath"
	"strings"

	"uploaderplus/internal/config"
)

// Service provides jail-confined file system operations for local storage.
type Service struct {
	root string
}

// NewService instantiates a new file manager service dynamically tracking config.GetDownloadDir().
func NewService() *Service {
	return &Service{}
}

// NewServiceWithRoot instantiates a new file manager service with an explicit root jail directory.
func NewServiceWithRoot(root string) *Service {
	return &Service{
		root: root,
	}
}

// GetRoot returns the root jail directory path (dynamically following DownloadPath unless explicitly pinned).
func (s *Service) GetRoot() string {
	if strings.TrimSpace(s.root) != "" {
		return filepath.Clean(s.root)
	}
	return filepath.Clean(config.GetDownloadDir())
}
