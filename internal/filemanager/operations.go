package filemanager

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"uploaderplus/pkg/logger"
)

const maxReadFileBytes = 5 * 1024 * 1024 // 5 MiB cap for WebSocket text preview

// validateEntryName strictly rejects empty names, ".", "..", null bytes, or path separators
// so filepath.Base("..") can never escape into or delete parent directories.
func validateEntryName(name string) (string, error) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" || trimmed == "." || trimmed == ".." {
		return "", fmt.Errorf("invalid entry name %q", name)
	}
	if strings.ContainsRune(trimmed, 0) || strings.ContainsAny(trimmed, `/\`) {
		return "", fmt.Errorf("invalid entry name %q: must not contain path separators", name)
	}
	return trimmed, nil
}

func (s *Service) absRoot() string {
	root := s.GetRoot()
	if abs, err := filepath.Abs(root); err == nil {
		return abs
	}
	return root
}

// Rename renames or moves a file or folder within a base directory.
func (s *Service) Rename(basePath, oldName, newName string) error {
	safeOld, err := validateEntryName(oldName)
	if err != nil {
		return fmt.Errorf("invalid oldName: %w", err)
	}
	safeNew, err := validateEntryName(newName)
	if err != nil {
		return fmt.Errorf("invalid newName: %w", err)
	}

	jailedBase, err := s.resolveAndValidateJail(basePath)
	if err != nil {
		logger.Errorf("[FileManager] Service.Rename: s.resolveAndValidateJail failed: %v", err)
		return err
	}

	from, err := s.resolveAndValidateJail(filepath.Join(jailedBase, safeOld))
	if err != nil {
		return err
	}
	to, err := s.resolveAndValidateJail(filepath.Join(jailedBase, safeNew))
	if err != nil {
		return err
	}
	absRoot := s.absRoot()
	if strings.EqualFold(from, absRoot) || strings.EqualFold(to, absRoot) {
		return fmt.Errorf("cannot rename root download directory")
	}

	if err := os.Rename(from, to); err != nil {
		logger.Errorf("[FileManager] Service.Rename: os.Rename failed: %v", err)
		return fmt.Errorf("failed to rename %s to %s: %w", from, to, err)
	}

	return nil
}

// Delete removes a file or directory recursively.
func (s *Service) Delete(basePath, name string) error {
	safeName, err := validateEntryName(name)
	if err != nil {
		return err
	}

	jailedBase, err := s.resolveAndValidateJail(basePath)
	if err != nil {
		logger.Errorf("[FileManager] Service.Delete: s.resolveAndValidateJail failed: %v", err)
		return err
	}

	target, err := s.resolveAndValidateJail(filepath.Join(jailedBase, safeName))
	if err != nil {
		return err
	}

	// Prevent deletion of the root directory itself
	if strings.EqualFold(target, s.absRoot()) {
		return fmt.Errorf("cannot delete root download directory")
	}

	if err := os.RemoveAll(target); err != nil {
		logger.Errorf("[FileManager] Service.Delete: os.RemoveAll failed: %v", err)
		return fmt.Errorf("failed to remove %s: %w", target, err)
	}

	return nil
}

// BatchDelete removes multiple files or directories recursively.
func (s *Service) BatchDelete(basePath string, names []string) (int, error) {
	deletedCount, _, err := s.BatchDeleteDetailed(basePath, names)
	return deletedCount, err
}

// BatchDeleteDetailed removes multiple files or directories recursively and returns
// both the deleted count and per-item failure details.
func (s *Service) BatchDeleteDetailed(basePath string, names []string) (int, []string, error) {
	jailedBase, err := s.resolveAndValidateJail(basePath)
	if err != nil {
		logger.Errorf("[FileManager] Service.BatchDeleteDetailed: s.resolveAndValidateJail failed: %v", err)
		return 0, []string{err.Error()}, err
	}

	absRoot := s.absRoot()
	deletedCount := 0
	var errs []string
	var lastErr error
	for _, name := range names {
		safeName, nErr := validateEntryName(name)
		if nErr != nil {
			lastErr = nErr
			errs = append(errs, fmt.Sprintf("%s: %v", name, nErr))
			continue
		}
		target, tErr := s.resolveAndValidateJail(filepath.Join(jailedBase, safeName))
		if tErr != nil {
			lastErr = tErr
			errs = append(errs, fmt.Sprintf("%s: %v", name, tErr))
			continue
		}
		if strings.EqualFold(target, absRoot) {
			rootErr := fmt.Errorf("cannot delete root download directory")
			lastErr = rootErr
			errs = append(errs, fmt.Sprintf("%s: %v", name, rootErr))
			continue
		}
		if err := os.RemoveAll(target); err != nil {
			logger.Errorf("[FileManager] Service.BatchDeleteDetailed: os.RemoveAll failed: %v", err)
			lastErr = err
			errs = append(errs, fmt.Sprintf("%s: %v", name, err))
		} else {
			deletedCount++
		}
	}

	return deletedCount, errs, lastErr
}

// Mkdir creates a directory and any required parent directories with 0755 permissions.
func (s *Service) Mkdir(basePath, name string) error {
	safeName, err := validateEntryName(name)
	if err != nil {
		return fmt.Errorf("invalid folder name: %w", err)
	}

	jailedBase, err := s.resolveAndValidateJail(basePath)
	if err != nil {
		logger.Errorf("[FileManager] Service.Mkdir: s.resolveAndValidateJail failed: %v", err)
		return err
	}

	target, err := s.resolveAndValidateJail(filepath.Join(jailedBase, safeName))
	if err != nil {
		return err
	}
	if err := os.MkdirAll(target, 0755); err != nil {
		logger.Errorf("[FileManager] Service.Mkdir: os.MkdirAll failed: %v", err)
		return fmt.Errorf("failed to create directory %s: %w", target, err)
	}

	return nil
}

// ReadFile reads the text content of a specified file (capped at 5 MiB to prevent OOM).
func (s *Service) ReadFile(path string) (string, error) {
	if strings.TrimSpace(path) == "" {
		return "", fmt.Errorf("path is required")
	}

	jailedPath, err := s.resolveAndValidateJail(path)
	if err != nil {
		logger.Errorf("[FileManager] Service.ReadFile: s.resolveAndValidateJail failed: %v", err)
		return "", err
	}

	info, err := os.Stat(jailedPath)
	if err != nil {
		return "", fmt.Errorf("failed to stat file %s: %w", jailedPath, err)
	}
	if info.IsDir() {
		return "", fmt.Errorf("cannot read directory %s as a file", jailedPath)
	}
	if info.Size() > maxReadFileBytes {
		return "", fmt.Errorf("file is too large to preview (%d bytes, max %d bytes)", info.Size(), maxReadFileBytes)
	}

	f, err := os.Open(jailedPath)
	if err != nil {
		logger.Errorf("[FileManager] Service.ReadFile: os.Open failed: %v", err)
		return "", fmt.Errorf("failed to open file %s: %w", jailedPath, err)
	}
	defer f.Close()

	data, err := io.ReadAll(io.LimitReader(f, maxReadFileBytes+1))
	if err != nil {
		logger.Errorf("[FileManager] Service.ReadFile: io.ReadAll failed: %v", err)
		return "", fmt.Errorf("failed to read file %s: %w", jailedPath, err)
	}
	if len(data) > maxReadFileBytes {
		return "", fmt.Errorf("file exceeds maximum preview size (%d bytes)", maxReadFileBytes)
	}

	return string(data), nil
}

// CopyOrMove copies or moves a file or folder between two jailed directories.
// When skipIfExists is true and the target file already exists, it returns (true, nil).
func (s *Service) CopyOrMove(srcDir, name, dstDir string, move, skipIfExists bool) (bool, error) {
	safeName, err := validateEntryName(name)
	if err != nil {
		return false, fmt.Errorf("invalid entry name: %w", err)
	}

	jailedSrcDir, err := s.resolveAndValidateJail(srcDir)
	if err != nil {
		return false, err
	}
	jailedDstDir, err := s.resolveAndValidateJail(dstDir)
	if err != nil {
		return false, err
	}

	srcPath, err := s.resolveAndValidateJail(filepath.Join(jailedSrcDir, safeName))
	if err != nil {
		return false, err
	}
	dstPath, err := s.resolveAndValidateJail(filepath.Join(jailedDstDir, safeName))
	if err != nil {
		return false, err
	}

	if strings.EqualFold(srcPath, dstPath) {
		return true, nil
	}
	srcInfo, err := os.Stat(srcPath)
	if err != nil {
		return false, fmt.Errorf("source not found: %w", err)
	}
	if srcInfo.IsDir() {
		rel, relErr := filepath.Rel(srcPath, dstPath)
		if relErr == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
			return false, fmt.Errorf("cannot copy or move a folder into itself")
		}
	}

	if err := os.MkdirAll(jailedDstDir, 0755); err != nil {
		return false, fmt.Errorf("failed to create destination folder: %w", err)
	}

	if !srcInfo.IsDir() {
		if _, statErr := os.Stat(dstPath); statErr == nil && skipIfExists {
			return true, nil
		}
		if move {
			if err := os.Rename(srcPath, dstPath); err == nil {
				return false, nil
			}
		}
		if err := copySingleFile(srcPath, dstPath, srcInfo.Mode()); err != nil {
			return false, err
		}
		if move {
			_ = os.Remove(srcPath)
		}
		return false, nil
	}

	// Recursive directory copy/move
	if move && !skipIfExists {
		if _, statErr := os.Stat(dstPath); os.IsNotExist(statErr) {
			if err := os.Rename(srcPath, dstPath); err == nil {
				return false, nil
			}
		}
	}
	if err := copyDirRecursive(srcPath, dstPath, skipIfExists); err != nil {
		return false, err
	}
	if move {
		if err := os.RemoveAll(srcPath); err != nil {
			return false, fmt.Errorf("copied folder but failed to remove source: %w", err)
		}
	}
	return false, nil
}

func copySingleFile(src, dst string, mode os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return fmt.Errorf("failed to open source file: %w", err)
	}
	defer in.Close()

	out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode.Perm())
	if err != nil {
		return fmt.Errorf("failed to create destination file: %w", err)
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return fmt.Errorf("failed to copy file data: %w", err)
	}
	if err := out.Close(); err != nil {
		return fmt.Errorf("failed to finalize destination file: %w", err)
	}
	return nil
}

func copyDirRecursive(srcDir, dstDir string, skipIfExists bool) error {
	return filepath.Walk(srcDir, func(curPath string, info os.FileInfo, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		rel, err := filepath.Rel(srcDir, curPath)
		if err != nil {
			return err
		}
		target := filepath.Join(dstDir, rel)
		if info.IsDir() {
			return os.MkdirAll(target, 0755)
		}
		if skipIfExists {
			if _, statErr := os.Stat(target); statErr == nil {
				return nil
			}
		}
		return copySingleFile(curPath, target, info.Mode())
	})
}
