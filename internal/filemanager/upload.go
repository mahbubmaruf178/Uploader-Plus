package filemanager

import (
	"fmt"
	"io"
	"mime/multipart"
	"os"
	"path/filepath"
	"uploaderplus/pkg/logger"
)

// SaveUploadedFile copies a multipart upload file stream into the target directory.
func (s *Service) SaveUploadedFile(targetDir string, header *multipart.FileHeader, file multipart.File) error {
	jailedDir, err := s.resolveAndValidateJail(targetDir)
	if err != nil {
		logger.Errorf("[FileManager] Service.SaveUploadedFile: s.resolveAndValidateJail failed: %v", err)
		return err
	}

	if err := os.MkdirAll(jailedDir, 0755); err != nil {
		logger.Errorf("[FileManager] Service.SaveUploadedFile: os.MkdirAll failed: %v", err)
		return fmt.Errorf("failed to create directory %s: %w", jailedDir, err)
	}

	outPath := filepath.Join(jailedDir, filepath.Base(header.Filename))
	outFile, err := os.OpenFile(outPath, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0644)
	if err != nil {
		logger.Errorf("[FileManager] Service.SaveUploadedFile: os.OpenFile failed: %v", err)
		return fmt.Errorf("failed to create file %s: %w", outPath, err)
	}
	defer outFile.Close()

	if _, err := io.Copy(outFile, file); err != nil {
		logger.Errorf("[FileManager] Service.SaveUploadedFile: io.Copy failed: %v", err)
		return fmt.Errorf("failed to write uploaded file content: %w", err)
	}

	return nil
}
