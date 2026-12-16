package api

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/filemanager"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

var (
	fileManagerService = filemanager.NewService()
)

// SetSessionAuthToken is kept as a no-op for compatibility; HTTP endpoints are protected by RequireAuth.
func SetSessionAuthToken(_ string) {}

// InitFileManagerRoutes registers file system WebSocket endpoints with the SockR Router.
func InitFileManagerRoutes(router *sockr.Router) {
	router.On("filemanager/list", handleFileManagerList)
	router.On("filemanager/rename", handleFileManagerRename)
	router.On("filemanager/delete", handleFileManagerDelete)
	router.On("filemanager/batch-delete", handleFileManagerBatchDelete)
	router.On("filemanager/mkdir", handleFileManagerMkdir)
	router.On("filemanager/read", handleFileManagerRead)
	router.On("filemanager/copy", handleFileManagerCopy)
}

// handleFileManagerList handles WebSocket directory listing requests.
func handleFileManagerList(c *sockr.Ctx) {
	requestPath := sockr.PayloadAs[string](c.Payload, "path")

	resolvedPath, items, err := fileManagerService.ListDirectory(requestPath)
	if err != nil {
		logger.Errorf("[FileManager] handleFileManagerList: fileManagerService.ListDirectory failed: %v", err)
		c.JSONMap(http.StatusBadRequest, "status", "error", "message", err.Error())
		return
	}

	relPath := fileManagerService.RelativePath(resolvedPath)
	c.JSONMap(http.StatusOK, "status", "ok", "path", relPath, "abs_path", resolvedPath, "files", items)
}

// handleFileManagerRename handles file/directory rename operations.
func handleFileManagerRename(c *sockr.Ctx) {
	basePath := sockr.PayloadAs[string](c.Payload, "path")
	oldName := sockr.PayloadAs[string](c.Payload, "oldName")
	newName := sockr.PayloadAs[string](c.Payload, "newName")

	if err := fileManagerService.Rename(basePath, oldName, newName); err != nil {
		logger.Errorf("[FileManager] handleFileManagerRename: fileManagerService.Rename failed: %v", err)
		c.JSONMap(http.StatusBadRequest, "status", "error", "message", err.Error())
		return
	}

	c.JSONMap(http.StatusOK, "status", "ok")
}

// handleFileManagerDelete deletes a file or directory recursively.
func handleFileManagerDelete(c *sockr.Ctx) {
	basePath := sockr.PayloadAs[string](c.Payload, "path")
	name := sockr.PayloadAs[string](c.Payload, "name")

	if err := fileManagerService.Delete(basePath, name); err != nil {
		logger.Errorf("[FileManager] handleFileManagerDelete: fileManagerService.Delete failed: %v", err)
		c.JSONMap(http.StatusBadRequest, "status", "error", "message", err.Error())
		return
	}

	c.JSONMap(http.StatusOK, "status", "ok")
}

// handleFileManagerBatchDelete deletes multiple files or directories recursively.
func handleFileManagerBatchDelete(c *sockr.Ctx) {
	basePath := sockr.PayloadAs[string](c.Payload, "path")
	var names []string
	if c.Payload != nil && c.Payload.Data != nil {
		names = extractStringSlice(c.Payload.Data["names"])
	}

	if len(names) == 0 {
		c.JSONMap(http.StatusBadRequest, "status", "error", "message", "no files specified for deletion")
		return
	}

	count, errs, err := fileManagerService.BatchDeleteDetailed(basePath, names)
	if err != nil && count == 0 {
		logger.Errorf("[FileManager] handleFileManagerBatchDelete: fileManagerService.BatchDeleteDetailed failed: %v", err)
		c.JSONMap(http.StatusBadRequest, "status", "error", "message", err.Error(), "deleted", 0, "failed", len(names), "errors", errs)
		return
	}

	if len(errs) > 0 {
		c.JSONMap(http.StatusOK,
			"status", "partial",
			"deleted", count,
			"failed", len(errs),
			"errors", errs,
			"message", fmt.Sprintf("Deleted %d item(s), %d failed", count, len(errs)),
		)
		return
	}

	c.JSONMap(http.StatusOK, "status", "ok", "deleted", count, "failed", 0)
}

// handleFileManagerMkdir creates a new directory.
func handleFileManagerMkdir(c *sockr.Ctx) {
	basePath := sockr.PayloadAs[string](c.Payload, "path")
	name := sockr.PayloadAs[string](c.Payload, "name")

	if err := fileManagerService.Mkdir(basePath, name); err != nil {
		logger.Errorf("[FileManager] handleFileManagerMkdir: fileManagerService.Mkdir failed: %v", err)
		c.JSONMap(http.StatusBadRequest, "status", "error", "message", err.Error())
		return
	}

	c.JSONMap(http.StatusOK, "status", "ok")
}

// handleFileManagerRead reads the raw text content of a file.
func handleFileManagerRead(c *sockr.Ctx) {
	path := sockr.PayloadAs[string](c.Payload, "path")

	content, err := fileManagerService.ReadFile(path)
	if err != nil {
		logger.Errorf("[FileManager] handleFileManagerRead: fileManagerService.ReadFile failed: %v", err)
		c.JSONMap(http.StatusBadRequest, "status", "error", "message", err.Error())
		return
	}

	c.JSONMap(http.StatusOK, "status", "ok", "content", content)
}

// handleFileManagerCopy copies or moves a local file or folder between directories.
func handleFileManagerCopy(c *sockr.Ctx) {
	srcPath := sockr.PayloadAs[string](c.Payload, "src_path")
	dstPath := sockr.PayloadAs[string](c.Payload, "dst_path")
	name := sockr.PayloadAs[string](c.Payload, "name")
	move := sockr.PayloadAs[bool](c.Payload, "move")
	skipExisting := sockr.PayloadAs[bool](c.Payload, "skip_existing")
	trackInUploader := sockr.PayloadAs[bool](c.Payload, "track_in_uploader")
	srcFolderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "src_folder_name"))
	dstFolderName := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "dst_folder_name"))

	var mirrorTask *HostUploadTask
	if trackInUploader {
		srcDisplay := srcFolderName
		if srcDisplay == "" {
			srcDisplay = filepath.Base(strings.TrimSpace(srcPath))
		}
		if srcDisplay == "" || srcDisplay == "." {
			srcDisplay = "Root"
		}
		dstDisplay := dstFolderName
		if dstDisplay == "" {
			dstDisplay = filepath.Base(strings.TrimSpace(dstPath))
		}
		if dstDisplay == "" || dstDisplay == "." {
			dstDisplay = "Root"
		}
		actionWord := "Copy"
		if move {
			actionWord = "Move"
		}
		virtualPath := fmt.Sprintf("[%s] Local / %s ➔ Local / %s", actionWord, srcDisplay, dstDisplay)
		taskID := fmt.Sprintf("copy_local_%d_%s", time.Now().UnixNano(), filepath.Base(name))
		now := time.Now()
		var initTotal int64
		if resolvedSrc, rErr := fileManagerService.CleanPath(filepath.Join(srcPath, name)); rErr == nil {
			if st, sErr := os.Stat(resolvedSrc); sErr == nil && !st.IsDir() {
				initTotal = st.Size()
			}
		}
		mirrorTask = &HostUploadTask{
			ID:            taskID,
			Hostname:      "local",
			Name:          name,
			FilePath:      virtualPath,
			FolderName:    dstDisplay,
			SrcHostname:   "local",
			SrcFolderName: srcDisplay,
			Status:        "UPLOADING",
			Total:         initTotal,
			CreatedAt:     now,
			UpdatedAt:     now,
		}
		activeUploads.Store(taskID, mirrorTask)
		broadcastHostEvent("host/upload-progress", sockr.Msg{
			"event":           "host/upload-progress",
			"upload_id":       taskID,
			"hostname":        "local",
			"folder_name":     dstDisplay,
			"src_hostname":    "local",
			"src_folder_name": srcDisplay,
			"filePath":        virtualPath,
			"file_name":       name,
			"uploaded":        int64(0),
			"total":           initTotal,
			"speed":           float64(0),
			"percent":         float64(0),
			"status":          "UPLOADING",
			"createdAt":       now.Format(time.RFC3339),
		})
		broadcastUploadTaskProgressThrottled(0)
	}

	skipped, err := fileManagerService.CopyOrMove(srcPath, name, dstPath, move, skipExisting)
	if err != nil {
		logger.Errorf("[FileManager] handleFileManagerCopy failed: %v", err)
		if mirrorTask != nil {
			mirrorTask.MarkFailed(err.Error())
			saveHostUploadTask(mirrorTask)
			pruneFinishedHostUploads()
			broadcastHostEvent("host/upload-error", sockr.Msg{
				"event":     "host/upload-error",
				"upload_id": mirrorTask.ID,
				"hostname":  "local",
				"filePath":  mirrorTask.FilePath,
				"message":   err.Error(),
			})
			broadcastUploadTaskProgressThrottled(0)
		}
		c.JSONMap(http.StatusBadRequest, "status", "error", "message", err.Error())
		return
	}
	if mirrorTask != nil {
		if skipped {
			activeUploads.Delete(mirrorTask.ID)
			broadcastUploadTaskProgressThrottled(0)
		} else {
			sz := mirrorTask.Total
			if resolvedDst, rErr := fileManagerService.CleanPath(filepath.Join(dstPath, name)); rErr == nil {
				if st, sErr := os.Stat(resolvedDst); sErr == nil && !st.IsDir() {
					sz = st.Size()
				}
			}
			mirrorTask.UpdateProgress(sz, sz, 0, 100)
			mirrorTask.MarkCompleted(nil)
			saveHostUploadTask(mirrorTask)
			pruneFinishedHostUploads()
			broadcastHostEvent("host/upload-complete", sockr.Msg{
				"event":     "host/upload-complete",
				"upload_id": mirrorTask.ID,
				"hostname":  "local",
				"filePath":  mirrorTask.FilePath,
			})
			broadcastUploadTaskProgressThrottled(0)
		}
	}
	c.JSONMap(http.StatusOK, "status", "ok", "skipped", skipped)
}

// HandleUpload handles HTTP POST multipart file uploads to server storage.
// Protected by api.RequireAuth in server routing.
func HandleUpload(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Cap upload body size at 10 GiB and always remove temporary multipart files after return
	r.Body = http.MaxBytesReader(w, r.Body, 10<<30)
	if err := r.ParseMultipartForm(32 << 20); err != nil {
		logger.Errorf("[FileManager] HandleUpload: r.ParseMultipartForm failed: %v", err)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(fmt.Sprintf(`{"status":"error","message":%q}`, err.Error())))
		return
	}
	defer func() {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	}()

	targetPath := r.FormValue("path")
	file, header, err := r.FormFile("file")
	if err != nil {
		logger.Errorf("[FileManager] HandleUpload: r.FormFile failed: %v", err)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(`{"status":"error","message":"file is required"}`))
		return
	}
	defer file.Close()

	if err := fileManagerService.SaveUploadedFile(targetPath, header, file); err != nil {
		logger.Errorf("[FileManager] HandleUpload: fileManagerService.SaveUploadedFile failed: %v", err)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte(fmt.Sprintf(`{"status":"error","message":%q}`, err.Error())))
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`{"status":"ok"}`))
}

// HandleFileDownload handles direct browser file downloads with Content-Disposition attachment.
// Protected by api.RequireAuth in server routing.
func HandleFileDownload(w http.ResponseWriter, r *http.Request) {
	requestPath := r.URL.Query().Get("path")
	if requestPath == "" {
		http.Error(w, "File path is required", http.StatusBadRequest)
		return
	}

	targetPath, err := fileManagerService.CleanPath(requestPath)
	if err != nil {
		logger.Errorf("[FileManager] HandleFileDownload: fileManagerService.CleanPath failed: %v", err)
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}

	info, err := os.Stat(targetPath)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	fileName := filepath.Base(targetPath)
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename=%q`, fileName))
	w.Header().Set("Content-Type", "application/octet-stream")
	http.ServeFile(w, r, targetPath)
}

// HandleFileStream handles media streaming and preview (supports byte ranges for audio/video).
// Protected by api.RequireAuth in server routing.
func HandleFileStream(w http.ResponseWriter, r *http.Request) {
	requestPath := r.URL.Query().Get("path")
	if requestPath == "" {
		http.Error(w, "File path is required", http.StatusBadRequest)
		return
	}

	targetPath, err := fileManagerService.CleanPath(requestPath)
	if err != nil {
		logger.Errorf("[FileManager] HandleFileStream: fileManagerService.CleanPath failed: %v", err)
		http.Error(w, err.Error(), http.StatusForbidden)
		return
	}

	info, err := os.Stat(targetPath)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	// Prevent stored XSS if an uploaded/downloaded .html or .svg file is opened directly
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "sandbox")

	// http.ServeFile automatically manages byte ranges, ETag, ModTime and Content-Type
	http.ServeFile(w, r, targetPath)
}
