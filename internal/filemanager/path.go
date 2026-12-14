package filemanager

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"uploaderplus/pkg/logger"
)

// resolveDeepestSymlinks resolves symlinks on path or, if path does not yet exist,
// resolves symlinks on its deepest existing ancestor and rejoins the remaining tail.
func resolveDeepestSymlinks(absPath string) string {
	if resolved, err := filepath.EvalSymlinks(absPath); err == nil {
		return resolved
	}
	cur := absPath
	var tail []string
	for {
		parent := filepath.Dir(cur)
		if parent == cur {
			return absPath
		}
		tail = append([]string{filepath.Base(cur)}, tail...)
		cur = parent
		if resolved, err := filepath.EvalSymlinks(cur); err == nil {
			parts := append([]string{resolved}, tail...)
			return filepath.Join(parts...)
		}
		if _, err := os.Lstat(cur); err == nil {
			return absPath
		}
	}
}

// ValidateSafePath validates that requestedPath is safely located within baseDir,
// preventing directory traversal (..), null bytes, or symlink jailbreak attacks.
// Returns the resolved, clean absolute path or an error if unsafe.
func ValidateSafePath(baseDir, requestedPath string) (string, error) {
	if strings.ContainsRune(requestedPath, 0) || strings.ContainsRune(baseDir, 0) {
		return "", fmt.Errorf("invalid path: contains null byte")
	}

	absBase, err := filepath.Abs(filepath.Clean(baseDir))
	if err != nil {
		logger.Errorf("[FileManager] ValidateSafePath: filepath.Abs failed: %v", err)
		return "", fmt.Errorf("invalid base directory %q: %w", baseDir, err)
	}

	trimmed := strings.TrimSpace(requestedPath)
	var target string
	if trimmed == "" || trimmed == "." || trimmed == "/" || trimmed == `\` {
		target = absBase
	} else if filepath.IsAbs(trimmed) {
		target = filepath.Clean(trimmed)
	} else {
		target = filepath.Clean(filepath.Join(absBase, trimmed))
	}

	absTarget, err := filepath.Abs(target)
	if err != nil {
		logger.Errorf("[FileManager] ValidateSafePath: filepath.Abs failed: %v", err)
		return "", fmt.Errorf("invalid target path %q: %w", requestedPath, err)
	}

	rel, err := filepath.Rel(absBase, absTarget)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("access denied: path %q is outside sandbox root %q", requestedPath, absBase)
	}

	// Verify symlink-resolved paths remain inside symlink-resolved root
	realBase := resolveDeepestSymlinks(absBase)
	realTarget := resolveDeepestSymlinks(absTarget)
	realRel, err := filepath.Rel(realBase, realTarget)
	if err != nil || realRel == ".." || strings.HasPrefix(realRel, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("access denied: symlink path %q escapes sandbox root %q", requestedPath, absBase)
	}

	return absTarget, nil
}

// resolveAndValidateJail converts an input path into an absolute clean path
// and strictly verifies that it resides within the root jail directory.
func (s *Service) resolveAndValidateJail(requestPath string) (string, error) {
	return ValidateSafePath(s.GetRoot(), requestPath)
}

// CleanPath cleans and normalizes a given file system path within the root jail.
func (s *Service) CleanPath(requestPath string) (string, error) {
	return s.resolveAndValidateJail(requestPath)
}

// RelativePath converts an absolute path inside the jail into a clean slash-separated
// path relative to the download root ("" at root, "Sub/Child" inside subfolders).
func (s *Service) RelativePath(absPath string) string {
	root := s.absRoot()
	cleanTarget := filepath.Clean(absPath)
	rel, err := filepath.Rel(root, cleanTarget)
	if err != nil || rel == "." || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return ""
	}
	return filepath.ToSlash(rel)
}
