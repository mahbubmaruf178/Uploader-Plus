package ftp

import (
	"bytes"
	"context"
	"crypto/tls"
	"fmt"
	"io"
	"net"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"

	"github.com/jlaffaye/ftp"
)

// FTPManager implements domain.HostFileManager for any standard FTP / FTPS server.
// Modeled after github.com/rclone/rclone/backend/ftp.
type FTPManager struct {
	Host         string
	Port         int
	Username     string
	Password     string
	RootFolderID string
	Secure       bool // Explicit FTPS (TLS)
	Title        string
}

// NewFTPManagerFromConfig instantiates an FTPManager from domain.UploadConfig.
func NewFTPManagerFromConfig(cfg config.UploadConfig) *FTPManager {
	mgr := &FTPManager{
		Host:         strings.TrimSpace(cfg.Host),
		Port:         cfg.Port,
		Username:     strings.TrimSpace(cfg.Username),
		Password:     strings.TrimSpace(cfg.Pass),
		RootFolderID: strings.TrimSpace(cfg.RootFolderID),
		Secure:       cfg.Secure,
		Title:        strings.TrimSpace(cfg.Title),
	}

	// If Host is empty but APIKey or UploadURL contains a Session Link or host URL, parse it
	candidate := mgr.Host
	if candidate == "" {
		candidate = strings.TrimSpace(cfg.APIKey)
	}
	if candidate == "" {
		candidate = strings.TrimSpace(cfg.Email)
	}

	mgr.parseConnectionURL(candidate)

	if mgr.Port <= 0 {
		mgr.Port = 21
	}

	if mgr.RootFolderID == "" {
		mgr.RootFolderID = "/"
	}

	return mgr
}

// parseConnectionURL extracts host, port, username, and password from session link / FTP URL.
func (f *FTPManager) parseConnectionURL(raw string) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return
	}

	// Check for ftp:// or ftps:// scheme
	if strings.HasPrefix(strings.ToLower(raw), "ftps://") {
		f.Secure = true
	}

	if strings.Contains(raw, "://") {
		u, err := url.Parse(raw)
		if err == nil {
			if u.Hostname() != "" {
				f.Host = u.Hostname()
			}
			if p := u.Port(); p != "" {
				if portNum, pErr := strconv.Atoi(p); pErr == nil && portNum > 0 {
					f.Port = portNum
				}
			}
			if u.User != nil {
				if f.Username == "" && u.User.Username() != "" {
					f.Username = u.User.Username()
				}
				if pwd, ok := u.User.Password(); ok && f.Password == "" {
					f.Password = pwd
				}
			}
			if u.Path != "" && u.Path != "/" && f.RootFolderID == "" {
				f.RootFolderID = u.Path
			}
			return
		}
	}

	// Plain host or host:port
	if strings.Contains(raw, ":") && !strings.Contains(raw, "/") {
		h, p, err := net.SplitHostPort(raw)
		if err == nil {
			f.Host = h
			if portNum, pErr := strconv.Atoi(p); pErr == nil && portNum > 0 {
				f.Port = portNum
			}
			return
		}
	}

	if f.Host == "" {
		clean := strings.TrimPrefix(strings.TrimPrefix(raw, "ftp://"), "ftps://")
		clean = strings.TrimRight(clean, "/")
		f.Host = clean
	}
}

// Dial creates a connected and authenticated ftp.ServerConn with exponential retry.
func (f *FTPManager) connect(ctx context.Context) (*ftp.ServerConn, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	hostClean := strings.TrimSpace(f.Host)
	if hostClean == "" {
		return nil, fmt.Errorf("FTP host is required (empty host in account configuration)")
	}
	// Strip any remaining URL schemes or trailing slashes
	hostClean = strings.TrimPrefix(strings.TrimPrefix(hostClean, "ftp://"), "ftps://")
	hostClean = strings.TrimRight(hostClean, "/")
	if idx := strings.Index(hostClean, "/"); idx != -1 {
		hostClean = hostClean[:idx]
	}

	port := f.Port
	if port <= 0 {
		port = 21
	}

	serverAddr := net.JoinHostPort(hostClean, strconv.Itoa(port))

	var dialOpts []ftp.DialOption
	dialOpts = append(dialOpts, ftp.DialWithTimeout(30*time.Second))
	if ctx != nil {
		dialOpts = append(dialOpts, ftp.DialWithContext(ctx))
	}

	if f.Secure {
		dialOpts = append(dialOpts, ftp.DialWithTLS(&tls.Config{
			InsecureSkipVerify: false,
			ServerName:         hostClean,
		}))
	}

	var conn *ftp.ServerConn
	var lastErr error

	// Retry connection up to 3 times with backoff
	for attempt := 1; attempt <= 3; attempt++ {
		if ctx != nil && ctx.Err() != nil {
			return nil, ctx.Err()
		}

		conn, lastErr = ftp.Dial(serverAddr, dialOpts...)
		if lastErr == nil {
			break
		}
		logger.Warnf("[FTP] Dial %s failed (attempt %d/3): %v", serverAddr, attempt, lastErr)
		select {
		case <-time.After(time.Duration(attempt) * 750 * time.Millisecond):
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}

	if lastErr != nil {
		logger.Errorf("[FTP] FTPManager.connect error: %v", lastErr)
		return nil, fmt.Errorf("failed to connect to FTP server %s: %w", serverAddr, lastErr)
	}

	// Authenticate
	user := f.Username
	pass := f.Password
	if user == "" {
		user = "anonymous"
		pass = "anonymous"
	}

	if err := conn.Login(user, pass); err != nil {
		logger.Errorf("[FTP] FTPManager.connect: conn.Login failed: %v", err)
		_ = conn.Quit()
		return nil, fmt.Errorf("FTP login failed for user %q on %s: %w", user, serverAddr, err)
	}

	return conn, nil
}

// cleanRemotePath normalizes path relative to root directory.
func (f *FTPManager) cleanRemotePath(remotePath string) string {
	cleaned := strings.TrimSpace(remotePath)
	if cleaned == "" || cleaned == "0" || cleaned == "root" {
		cleaned = f.RootFolderID
	}
	if cleaned == "" {
		cleaned = "/"
	}
	return path.Clean("/" + strings.TrimPrefix(cleaned, "/"))
}

// FTPFolder represents a remote directory entry.
type FTPFolder struct {
	Name     string `json:"name"`
	Code     string `json:"code"`
	FldID    string `json:"fld_id"`
	ParentID string `json:"parent_id,omitempty"`
}

// FTPFile represents a remote file entry.
type FTPFile struct {
	FileCode    string `json:"file_code"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	Link        string `json:"link"`
	DownloadURL string `json:"download_url"`
	Length      string `json:"length"`
	Uploaded    string `json:"uploaded"`
	FldID       string `json:"fld_id"`
}

// GetFiles lists files inside the specified remote folder.
func (f *FTPManager) GetFiles(folderID string) (any, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.GetFiles: f.connect failed: %v", err)
		return nil, err
	}
	defer conn.Quit()

	targetDir := f.cleanRemotePath(folderID)
	entries, err := conn.List(targetDir)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.GetFiles: conn.List failed: %v", err)
		return nil, fmt.Errorf("failed to list FTP directory %s: %w", targetDir, err)
	}

	files := make([]FTPFile, 0)
	for _, entry := range entries {
		if entry.Type == ftp.EntryTypeFile {
			filePath := path.Join(targetDir, entry.Name)
			files = append(files, FTPFile{
				FileCode:    filePath,
				Title:       entry.Name,
				Size:        int64(entry.Size),
				Link:        fmt.Sprintf("ftp://%s:%d%s", f.Host, f.Port, filePath),
				DownloadURL: fmt.Sprintf("ftp://%s:%d%s", f.Host, f.Port, filePath),
				Length:      strconv.FormatUint(entry.Size, 10),
				Uploaded:    entry.Time.Format("2006-01-02 15:04:05"),
				FldID:       targetDir,
			})
		}
	}

	return config.NewPaginatedList(files, len(files), "", false), nil
}

// GetFolders lists subfolders inside the specified remote folder.
func (f *FTPManager) GetFolders(folderID string) (any, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.GetFolders: f.connect failed: %v", err)
		return nil, err
	}
	defer conn.Quit()

	targetDir := f.cleanRemotePath(folderID)
	entries, err := conn.List(targetDir)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.GetFolders: conn.List failed: %v", err)
		return nil, fmt.Errorf("failed to list FTP folders in %s: %w", targetDir, err)
	}

	folders := make([]FTPFolder, 0)
	for _, entry := range entries {
		if entry.Type == ftp.EntryTypeFolder && entry.Name != "." && entry.Name != ".." {
			folderPath := path.Join(targetDir, entry.Name)
			folders = append(folders, FTPFolder{
				Name:     entry.Name,
				Code:     folderPath,
				FldID:    folderPath,
				ParentID: targetDir,
			})
		}
	}

	return config.NewPaginatedList(folders, len(folders), "", false), nil
}

// CreateFolder creates a directory path on the FTP server.
func (f *FTPManager) CreateFolder(parentID string, name string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.CreateFolder: f.connect failed: %v", err)
		return err
	}
	defer conn.Quit()

	targetDir := f.cleanRemotePath(parentID)
	newDir := path.Join(targetDir, name)

	// Attempt MakeDir
	if err := conn.MakeDir(newDir); err != nil {
		logger.Errorf("[FTP] FTPManager.CreateFolder: conn.MakeDir failed: %v", err)
		// Try making parent directories if needed
		parts := strings.Split(strings.Trim(newDir, "/"), "/")
		curr := ""
		for _, part := range parts {
			curr = curr + "/" + part
			_ = conn.MakeDir(curr)
		}
	}

	return nil
}

// DeleteFile deletes a file on the FTP server.
func (f *FTPManager) DeleteFile(fileID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.DeleteFile: f.connect failed: %v", err)
		return err
	}
	defer conn.Quit()

	filePath := f.cleanRemotePath(fileID)
	return conn.Delete(filePath)
}

// DeleteFolder removes a directory on the FTP server.
func (f *FTPManager) DeleteFolder(folderID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.DeleteFolder: f.connect failed: %v", err)
		return err
	}
	defer conn.Quit()

	dirPath := f.cleanRemotePath(folderID)
	if err := conn.RemoveDirRecur(dirPath); err != nil {
		logger.Errorf("[FTP] FTPManager.DeleteFolder: conn.RemoveDirRecur failed: %v", err)
		return conn.RemoveDir(dirPath)
	}
	return nil
}

// RenameFile renames a file on the FTP server.
func (f *FTPManager) RenameFile(fileID string, newName string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.RenameFile: f.connect failed: %v", err)
		return err
	}
	defer conn.Quit()

	oldPath := f.cleanRemotePath(fileID)
	newPath := path.Join(path.Dir(oldPath), newName)
	return conn.Rename(oldPath, newPath)
}

// RenameFolder renames a directory on the FTP server.
func (f *FTPManager) RenameFolder(folderID string, newName string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.RenameFolder: f.connect failed: %v", err)
		return err
	}
	defer conn.Quit()

	oldPath := f.cleanRemotePath(folderID)
	newPath := path.Join(path.Dir(oldPath), newName)
	return conn.Rename(oldPath, newPath)
}

// UploadFile uploads a byte slice as a file to the FTP root.
func (f *FTPManager) UploadFile(filename string, fileData []byte) (any, error) {
	return f.UploadFileWithContext(context.Background(), filename, fileData, "")
}

// UploadFileWithContext uploads byte data to a specific folder on the FTP server.
func (f *FTPManager) UploadFileWithContext(ctx context.Context, filename string, fileData []byte, folderID string) (any, error) {
	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.UploadFileWithContext: f.connect failed: %v", err)
		return nil, err
	}
	defer conn.Quit()

	targetDir := f.cleanRemotePath(folderID)
	remotePath := path.Join(targetDir, filepath.Base(filename))

	reader := bytes.NewReader(fileData)
	if err := conn.Stor(remotePath, reader); err != nil {
		logger.Errorf("[FTP] FTPManager.UploadFileWithContext: conn.Stor failed: %v", err)
		return nil, fmt.Errorf("FTP upload failed for %s: %w", remotePath, err)
	}

	return map[string]any{
		"status":      "ok",
		"file_code":   remotePath,
		"filename":    filepath.Base(filename),
		"remote_path": remotePath,
		"size":        len(fileData),
		"url":         fmt.Sprintf("ftp://%s:%d%s", f.Host, f.Port, remotePath),
	}, nil
}

// UploadFileFromFile streams a local file to the FTP server without context.
func (f *FTPManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return f.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext streams a local file to the FTP server with progress reporting and context cancellation.
func (f *FTPManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open local file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[FTP] FTPManager.UploadFileFromFileWithContext: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	filename := filepath.Base(filePath)

	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.UploadFileFromFileWithContext: f.connect failed: %v", err)
		return nil, err
	}
	defer conn.Quit()

	targetDir := f.cleanRemotePath(folderID)
	remotePath := path.Join(targetDir, filename)

	if ctx == nil {
		ctx = context.Background()
	}
	progress := &progress.HostProgressReader{
		HostName:    "FTP",
		Reader:      &ctxAbortReader{ctx: ctx, r: file},
		Total:       fileSize,
		StartTime:   time.Now(),
		LastReport:  time.Now(),
		LastLogTime: time.Now(),
		ProgressFn:  progressFn,
	}

	logger.Infof("[FTP] Starting streaming upload for %s (%.2f MB) to %s@%s:%d%s...",
		filename, float64(fileSize)/1024/1024, f.Username, f.Host, f.Port, remotePath)

	if err := conn.Stor(remotePath, progress); err != nil {
		logger.Errorf("[FTP] FTPManager.UploadFileFromFileWithContext: conn.Stor failed: %v", err)
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, fmt.Errorf("FTP file upload failed for %s: %w", remotePath, err)
	}

	logger.Infof("[FTP] Successfully uploaded %s (%.2f MB) to %s", filename, float64(fileSize)/1024/1024, remotePath)

	return map[string]any{
		"status":      "ok",
		"file_code":   remotePath,
		"filename":    filename,
		"remote_path": remotePath,
		"size":        fileSize,
		"url":         fmt.Sprintf("ftp://%s:%d%s", f.Host, f.Port, remotePath),
	}, nil
}

// DownloadFileToPath streams a remote file from the FTP server to a local file path.
func (f *FTPManager) DownloadFileToPath(ctx context.Context, remotePath string, localPath string, progressFn config.HostUploadProgressFunc) error {
	conn, err := f.connect(ctx)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.DownloadFileToPath: f.connect failed: %v", err)
		return err
	}
	defer conn.Quit()

	cleanRemote := f.cleanRemotePath(remotePath)
	resp, err := conn.Retr(cleanRemote)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.DownloadFileToPath: conn.Retr failed: %v", err)
		return fmt.Errorf("FTP RETR failed for %s: %w", cleanRemote, err)
	}
	defer resp.Close()

	if err := os.MkdirAll(filepath.Dir(localPath), 0755); err != nil {
		logger.Errorf("[FTP] FTPManager.DownloadFileToPath: os.MkdirAll failed: %v", err)
		return err
	}

	outFile, err := os.Create(localPath)
	if err != nil {
		logger.Errorf("[FTP] FTPManager.DownloadFileToPath: os.Create failed: %v", err)
		return fmt.Errorf("failed to create local file %s: %w", localPath, err)
	}
	defer outFile.Close()

	buf := make([]byte, 256*1024)
	var downloaded int64
	startTime := time.Now()
	lastReport := time.Now()

	for {
		if ctx.Err() != nil {
			return ctx.Err()
		}

		n, rErr := resp.Read(buf)
		if n > 0 {
			if _, wErr := outFile.Write(buf[:n]); wErr != nil {
				logger.Errorf("[FTP] FTPManager.DownloadFileToPath: outFile.Write failed: %v", wErr)
				return wErr
			}
			downloaded += int64(n)

			if progressFn != nil {
				now := time.Now()
				if now.Sub(lastReport) >= 300*time.Millisecond {
					speed := float64(downloaded) / now.Sub(startTime).Seconds()
					progressFn(downloaded, 0, speed, 0)
					lastReport = now
				}
			}
		}

		if rErr == io.EOF {
			break
		}
		if rErr != nil {
			logger.Errorf("[FTP] FTPManager.DownloadFileToPath error: %v", rErr)
			return rErr
		}
	}

	return nil
}

type ctxAbortReader struct {
	ctx context.Context
	r   io.Reader
}

func (c *ctxAbortReader) Read(p []byte) (int, error) {
	if err := c.ctx.Err(); err != nil {
		return 0, err
	}
	return c.r.Read(p)
}
