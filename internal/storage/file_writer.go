package storage

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
	"uploaderplus/pkg/logger"
)

// FileWriter provides thread-safe random access file operations and atomic renames.
type FileWriter struct {
	mu           sync.RWMutex
	partPath     string
	finalPath    string
	file         *os.File
	isPrealloced bool
}

// NewFileWriter creates a FileWriter instance for managing temporary .part and target files.
func NewFileWriter(destination string) *FileWriter {
	partPath := destination + ".part"
	return &FileWriter{
		partPath:  partPath,
		finalPath: destination,
	}
}

// Open initializes the underlying .part file for reading and writing.
func (fw *FileWriter) Open() error {
	fw.mu.Lock()
	defer fw.mu.Unlock()

	if fw.file != nil {
		return nil
	}

	dir := filepath.Dir(fw.partPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Errorf("[Storage] FileWriter.Open: os.MkdirAll failed: %v", err)
		return fmt.Errorf("failed to create directory %s: %w", dir, err)
	}

	f, err := os.OpenFile(fw.partPath, os.O_RDWR|os.O_CREATE, 0644)
	if err != nil {
		logger.Errorf("[Storage] FileWriter.Open: os.OpenFile failed: %v", err)
		return fmt.Errorf("failed to open part file %s: %w", fw.partPath, err)
	}

	fw.file = f
	return nil
}

// Preallocate pre-allocates file size on disk if size is known and valid.
func (fw *FileWriter) Preallocate(size int64) error {
	fw.mu.Lock()
	defer fw.mu.Unlock()

	if size <= 0 || fw.file == nil {
		return nil
	}

	if err := fw.file.Truncate(size); err != nil {
		logger.Errorf("[Storage] FileWriter.Preallocate: fw.file.Truncate failed: %v", err)
		return fmt.Errorf("failed to truncate/preallocate size %d: %w", size, err)
	}
	fw.isPrealloced = true
	return nil
}

// WriteAt writes data buffer p at specified byte offset.
// Uses RLock so concurrent segment workers writing to disjoint offsets execute in parallel
// while remaining safely synchronized against Close/Finalize.
func (fw *FileWriter) WriteAt(p []byte, off int64) (int, error) {
	fw.mu.RLock()
	defer fw.mu.RUnlock()

	if fw.file == nil {
		return 0, fmt.Errorf("file writer is not open")
	}

	return fw.file.WriteAt(p, off)
}

// Sync flushes file buffers to durable disk storage.
func (fw *FileWriter) Sync() error {
	fw.mu.Lock()
	defer fw.mu.Unlock()

	if fw.file != nil {
		return fw.file.Sync()
	}
	return nil
}

// Close closes the file handle.
func (fw *FileWriter) Close() error {
	fw.mu.Lock()
	defer fw.mu.Unlock()

	if fw.file != nil {
		err := fw.file.Close()
		fw.file = nil
		return err
	}
	return nil
}

// Finalize flushes, closes the part file, and atomically renames .part to the final target path
// with retries for transient Windows antivirus/indexer file locks.
func (fw *FileWriter) Finalize() error {
	fw.mu.Lock()
	defer fw.mu.Unlock()

	if fw.file != nil {
		if err := fw.file.Sync(); err != nil {
			logger.Warnf("[Storage] FileWriter.Finalize: fw.file.Sync warning: %v", err)
		}
		if err := fw.file.Close(); err != nil {
			fw.file = nil
			logger.Errorf("[Storage] FileWriter.Finalize: fw.file.Close failed: %v", err)
			return fmt.Errorf("failed to close file before rename: %w", err)
		}
		fw.file = nil
	}

	if _, err := os.Stat(fw.partPath); err != nil {
		return fmt.Errorf("part file missing before finalize (%s): %w", fw.partPath, err)
	}

	dir := filepath.Dir(fw.finalPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		logger.Errorf("[Storage] FileWriter.Finalize: os.MkdirAll failed: %v", err)
		return fmt.Errorf("failed to create directory for final file: %w", err)
	}

	var renameErr error
	for i := 0; i < 6; i++ {
		if i > 0 {
			time.Sleep(time.Duration(i*35) * time.Millisecond)
		}
		// Remove target if it already exists before rename (Windows os.Rename fails if target exists)
		_ = os.Remove(fw.finalPath)
		if err := os.Rename(fw.partPath, fw.finalPath); err == nil {
			return nil
		} else {
			renameErr = err
		}
	}

	logger.Errorf("[Storage] FileWriter.Finalize: os.Rename failed: %v", renameErr)
	return fmt.Errorf("failed to rename %s to %s: %w", fw.partPath, fw.finalPath, renameErr)
}

// CleanupPart closes the handle and removes ONLY the temporary .part file, preserving any completed finalPath.
func (fw *FileWriter) CleanupPart() {
	_ = fw.Close()
	for i := 0; i < 5; i++ {
		_ = os.Remove(fw.partPath)
		if _, errP := os.Stat(fw.partPath); os.IsNotExist(errP) {
			break
		}
		time.Sleep(25 * time.Millisecond)
	}
}

// Cleanup removes both the .part file and final file, retrying to ensure Windows file locks are released.
func (fw *FileWriter) Cleanup() {
	_ = fw.Close()
	for i := 0; i < 5; i++ {
		_ = os.Remove(fw.partPath)
		_ = os.Remove(fw.finalPath)
		if _, errP := os.Stat(fw.partPath); os.IsNotExist(errP) {
			if _, errF := os.Stat(fw.finalPath); os.IsNotExist(errF) {
				break
			}
		}
		time.Sleep(25 * time.Millisecond)
	}
}

// PartSize returns current byte size of the .part file on disk.
func (fw *FileWriter) PartSize() int64 {
	fw.mu.Lock()
	defer fw.mu.Unlock()

	info, err := os.Stat(fw.partPath)
	if err != nil {
		logger.Errorf("[Storage] FileWriter.PartSize: os.Stat failed: %v", err)
		return 0
	}
	return info.Size()
}
