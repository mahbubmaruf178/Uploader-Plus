package copy

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"path"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/logger"
)

const (
	// Sync modes (matching rclone copy / sync / move)
	SyncModeCopy = "copy"
	SyncModeSync = "sync"
	SyncModeMove = "move"

	// Comparison strategies (matching rclone default / --size-only / --ignore-existing / --update)
	CompareSizeMtime      = "size_mtime"
	CompareSizeOnly       = "size_only"
	CompareIgnoreExisting = "ignore_existing"
	CompareUpdateNewer    = "update_newer"

	// Destination deletion timing (matching rclone --delete-after / --delete-during / --delete-before)
	DeleteModeNever  = "never"
	DeleteModeAfter  = "after"
	DeleteModeDuring = "during"
	DeleteModeBefore = "before"
)

// CopyFolderRequest specifies an rclone-style recursive folder copy, sync, or move operation.
type CopyFolderRequest struct {
	Mode          string `json:"mode"` // "copy" | "sync" | "move"
	SrcHostname   string `json:"src_hostname"`
	SrcTitle      string `json:"src_title"`
	SrcFolderID   string `json:"src_folder_id"`
	SrcFolderName string `json:"src_folder_name"`
	DstHostname   string `json:"dst_hostname"`
	DstTitle      string `json:"dst_title"`
	DstFolderID   string `json:"dst_folder_id"`

	// Legacy compatibility: when true on copy mode without explicit CompareMode, skips existing files.
	SkipExisting bool `json:"skip_existing,omitempty"`

	// rclone-style engine options
	CompareMode  string   `json:"compare_mode,omitempty"`      // size_mtime | size_only | ignore_existing | update_newer
	DeleteMode   string   `json:"delete_mode,omitempty"`       // never | after | during | before
	MaxDelete    int      `json:"max_delete,omitempty"`        // abort deletions if extra files exceed MaxDelete (0 = unlimited)
	Transfers      int      `json:"transfers,omitempty"`         // concurrent file transfers (default 4, max 16)
	Checkers       int      `json:"checkers,omitempty"`          // concurrent directory checkers (default 4, max 16)
	MaxRetries     int      `json:"max_retries,omitempty"`       // transient error retry attempts (default 3)
	DisableRetries bool     `json:"disable_retries,omitempty"`   // when true, explicitly allow MaxRetries=0
	DryRun         bool     `json:"dry_run,omitempty"`           // compute diff plan without modifying destination
	IncludeGlobs []string `json:"include_globs,omitempty"`     // glob patterns to include (e.g. "*.mp4", "*.mkv")
	ExcludeGlobs []string `json:"exclude_globs,omitempty"`     // glob patterns to exclude (e.g. "*.tmp", ".DS_Store")
	MinSize      int64    `json:"min_size,omitempty"`          // minimum file size in bytes (0 = no min)
	MaxSize      int64    `json:"max_size,omitempty"`          // maximum file size in bytes (0 = no max)
	CreateEmpty  bool     `json:"create_empty_dirs,omitempty"` // mirror empty subdirectories
}

// NormalizeCopyFolderRequest applies rclone-consistent defaults and bounds.
func NormalizeCopyFolderRequest(req CopyFolderRequest) CopyFolderRequest {
	req.Mode = strings.ToLower(strings.TrimSpace(req.Mode))
	switch req.Mode {
	case SyncModeCopy, SyncModeSync, SyncModeMove:
	default:
		req.Mode = SyncModeCopy
	}

	req.SrcHostname = strings.ToLower(strings.TrimSpace(req.SrcHostname))
	req.DstHostname = strings.ToLower(strings.TrimSpace(req.DstHostname))

	req.CompareMode = strings.ToLower(strings.TrimSpace(req.CompareMode))
	switch req.CompareMode {
	case CompareSizeMtime, CompareSizeOnly, CompareIgnoreExisting, CompareUpdateNewer:
	default:
		if req.SkipExisting && req.Mode == SyncModeCopy {
			req.CompareMode = CompareSizeOnly
		} else {
			req.CompareMode = CompareSizeMtime
		}
	}

	req.DeleteMode = strings.ToLower(strings.TrimSpace(req.DeleteMode))
	switch req.DeleteMode {
	case DeleteModeNever, DeleteModeAfter, DeleteModeDuring, DeleteModeBefore:
	default:
		if req.Mode == SyncModeSync {
			req.DeleteMode = DeleteModeAfter // rclone default: never delete until transfers succeed cleanly
		} else {
			req.DeleteMode = DeleteModeNever
		}
	}
	// Never delete destination files in copy/move modes unless explicitly set to a delete mode
	if req.Mode != SyncModeSync && req.DeleteMode == "" {
		req.DeleteMode = DeleteModeNever
	}

	if req.Transfers <= 0 {
		req.Transfers = 4
	}
	if req.Transfers > 16 {
		req.Transfers = 16
	}
	if req.Checkers <= 0 {
		req.Checkers = 4
	}
	if req.Checkers > 16 {
		req.Checkers = 16
	}
	if req.MaxRetries < 0 {
		req.MaxRetries = 0
		req.DisableRetries = true
	}
	if req.MaxRetries == 0 && !req.DisableRetries {
		req.MaxRetries = 3
	}
	if req.MaxRetries > 8 {
		req.MaxRetries = 8
	}
	return req
}

// SyncPlanAction represents a single planned action returned in dry-run previews and summaries.
type SyncPlanAction struct {
	Action  string `json:"action"` // "copy" | "update" | "skip" | "delete" | "mkdir" | "rmdir"
	RelPath string `json:"rel_path"`
	Size    int64  `json:"size,omitempty"`
	Reason  string `json:"reason,omitempty"`
}

// FolderSyncProgress reports real-time rclone-style sync progress.
type FolderSyncProgress struct {
	Phase            string   `json:"phase"` // "scanning" | "deleting" | "transferring" | "completed" | "failed" | "canceled"
	CurrentFolder    string   `json:"current_folder"`
	CurrentFile      string   `json:"current_file"`
	ActiveTransfers  []string `json:"active_transfers,omitempty"`
	CheckedFiles     int      `json:"checked_files"`
	TotalFiles       int      `json:"total_files"`
	CompletedFiles   int      `json:"completed_files"`
	UpdatedFiles     int      `json:"updated_files"`
	SkippedFiles     int      `json:"skipped_files"`
	DeletedFiles     int      `json:"deleted_files"`
	FailedFiles      int      `json:"failed_files"`
	BytesTransferred int64    `json:"bytes_transferred"`
	TotalBytes       int64    `json:"total_bytes"`
	SpeedBps         float64  `json:"speed_bps"`
	Percent          float64  `json:"percent"`
}

// FolderSyncSummary summarizes the completed or dry-run folder sync operation.
type FolderSyncSummary struct {
	Mode                string           `json:"mode"`
	CompareMode         string           `json:"compare_mode"`
	DeleteMode          string           `json:"delete_mode"`
	DryRun              bool             `json:"dry_run"`
	CheckedFiles        int              `json:"checked_files"`
	TotalFiles          int              `json:"total_files"`
	ToCopyCount         int              `json:"to_copy_count"`
	ToUpdateCount       int              `json:"to_update_count"`
	ToDeleteCount       int              `json:"to_delete_count"`
	CompletedFiles      int              `json:"completed_files"`
	UpdatedFiles        int              `json:"updated_files"`
	SkippedFiles        int              `json:"skipped_files"`
	DeletedFiles        int              `json:"deleted_files"`
	DeletedFolders      int              `json:"deleted_folders"`
	FailedFiles         int              `json:"failed_files"`
	FoldersCreated      int              `json:"folders_created"`
	BytesTransferred    int64            `json:"bytes_transferred"`
	TotalBytes          int64            `json:"total_bytes"`
	DurationMs          int64            `json:"duration_ms"`
	DeleteSkippedReason string           `json:"delete_skipped_reason,omitempty"`
	PlannedActions      []SyncPlanAction `json:"planned_actions,omitempty"`
	Errors              []string         `json:"errors,omitempty"`
}

// FolderSyncProgressFunc receives recursive folder progress updates.
type FolderSyncProgressFunc func(p FolderSyncProgress)

type remoteEntry struct {
	ID          string
	Name        string
	Size        int64
	ModTime     time.Time
	DownloadURL string
	IsFolder    bool
}

type folderListingFunc func(hostname, title, folderID, pageToken string, noCache bool) (any, error)

// syncBackend decouples the rclone-style sync engine from live cloud drivers for clean testing.
type syncBackend interface {
	List(ctx context.Context, hostname, title, folderID string) ([]remoteEntry, []remoteEntry, error)
	CreateFolder(ctx context.Context, hostname, title, parentID, name string) (string, error)
	CopyFile(ctx context.Context, req CopyFileRequest, progressCb host_regiester.HostUploadProgressFunc) (any, error)
	DeleteFile(ctx context.Context, hostname, title, fileID string) error
	DeleteFolder(ctx context.Context, hostname, title, folderID string) error
	InvalidateCache(hostname, title string)
}

// extractListingEntries normalizes any driver listing payload into folders, files, and nextToken.
func extractListingEntries(raw any) ([]remoteEntry, []remoteEntry, string) {
	if raw == nil {
		return nil, nil, ""
	}
	b, err := json.Marshal(raw)
	if err != nil {
		return nil, nil, ""
	}
	var doc map[string]any
	if err := json.Unmarshal(b, &doc); err != nil {
		return nil, nil, ""
	}

	nextToken := ""
	if pg, ok := doc["pagination"].(map[string]any); ok {
		if tok, ok := pg["next_token"].(string); ok {
			nextToken = strings.TrimSpace(tok)
		}
	}

	var folders []remoteEntry
	var files []remoteEntry

	parseMap := func(m map[string]any, forcedFolder bool, hasForce bool) remoteEntry {
		isFld := forcedFolder
		if !hasForce {
			if t, ok := m["type"].(string); ok && strings.EqualFold(t, "folder") {
				isFld = true
			}
			if mt := firstStringField(m, "mime_type", "mimeType"); mt == "application/vnd.google-apps.folder" {
				isFld = true
			}
		}
		var id string
		if isFld {
			id = firstStringField(m, "fld_id", "id", "code", "path")
		} else {
			// Files often carry fld_id for their parent folder; always resolve the file's own ID first.
			id = firstStringField(m, "file_code", "filecode", "id", "code", "path")
		}
		name := firstStringField(m, "name", "title", "file_name", "filename")
		if name == "" && id != "" {
			name = path.Base(strings.TrimSuffix(id, "/"))
		}
		size := firstInt64Field(m, "size", "length", "bytes")
		modTime := parseEntryModTime(m)
		dlURL := firstStringField(m, "download_url", "link", "url", "embed_url")
		return remoteEntry{
			ID:          id,
			Name:        name,
			Size:        size,
			ModTime:     modTime,
			DownloadURL: dlURL,
			IsFolder:    isFld,
		}
	}

	if flat, ok := doc["list"].([]any); ok {
		for _, item := range flat {
			if m, ok := item.(map[string]any); ok {
				e := parseMap(m, false, false)
				if e.ID == "" && e.Name == "" {
					continue
				}
				if e.IsFolder {
					folders = append(folders, e)
				} else {
					files = append(files, e)
				}
			}
		}
		return folders, files, nextToken
	}

	container := doc
	if resMap, ok := doc["result"].(map[string]any); ok {
		container = resMap
	}
	if rawFolders, ok := container["folders"].([]any); ok {
		for _, item := range rawFolders {
			if m, ok := item.(map[string]any); ok {
				e := parseMap(m, true, true)
				if e.ID != "" || e.Name != "" {
					folders = append(folders, e)
				}
			}
		}
	}
	if rawFiles, ok := container["files"].([]any); ok {
		for _, item := range rawFiles {
			if m, ok := item.(map[string]any); ok {
				e := parseMap(m, false, true)
				if e.ID != "" || e.Name != "" {
					files = append(files, e)
				}
			}
		}
	}

	return folders, files, nextToken
}

func parseEntryModTime(m map[string]any) time.Time {
	for _, key := range []string{"modified_time", "modifiedTime", "mod_time", "updated_at", "uploaded", "created_at", "date"} {
		v, ok := m[key]
		if !ok || v == nil {
			continue
		}
		switch tv := v.(type) {
		case string:
			s := strings.TrimSpace(tv)
			if s == "" {
				continue
			}
			for _, layout := range []string{
				time.RFC3339Nano,
				time.RFC3339,
				"2006-01-02 15:04:05",
				"2006-01-02T15:04:05",
			} {
				if parsed, err := time.Parse(layout, s); err == nil {
					return parsed.UTC()
				}
			}
		case float64:
			if tv > 1e12 {
				return time.UnixMilli(int64(tv)).UTC()
			}
			if tv > 1e8 {
				return time.Unix(int64(tv), 0).UTC()
			}
		}
	}
	return time.Time{}
}

func firstStringField(m map[string]any, keys ...string) string {
	for _, k := range keys {
		v, ok := m[k]
		if !ok || v == nil {
			continue
		}
		switch tv := v.(type) {
		case string:
			if s := strings.TrimSpace(tv); s != "" {
				return s
			}
		case float64:
			if tv != 0 {
				return strconv.FormatInt(int64(tv), 10)
			}
		}
	}
	return ""
}

func firstInt64Field(m map[string]any, keys ...string) int64 {
	for _, k := range keys {
		v, ok := m[k]
		if !ok || v == nil {
			continue
		}
		switch tv := v.(type) {
		case float64:
			if tv > 0 {
				return int64(tv)
			}
		case string:
			if n, err := strconv.ParseInt(strings.TrimSpace(tv), 10, 64); err == nil && n > 0 {
				return n
			}
		}
	}
	return 0
}

func listAllEntriesWith(listFn folderListingFunc, hostname, title, folderID string) ([]remoteEntry, []remoteEntry, error) {
	var allFolders, allFiles []remoteEntry
	seenTokens := make(map[string]bool)
	token := ""

	for page := 0; page < 100; page++ {
		raw, err := listFn(hostname, title, folderID, token, true)
		if err != nil {
			return allFolders, allFiles, err
		}
		flds, fls, nextTok := extractListingEntries(raw)
		allFolders = append(allFolders, flds...)
		allFiles = append(allFiles, fls...)
		if nextTok == "" || seenTokens[nextTok] {
			break
		}
		seenTokens[nextTok] = true
		token = nextTok
	}
	return allFolders, allFiles, nil
}

// existingFileMatches checks skip-if-exists deduplication by case-insensitive filename
// (and exact size when both sides report non-zero sizes).
func existingFileMatches(dstFiles []remoteEntry, name string, size int64) bool {
	target := strings.ToLower(strings.TrimSpace(name))
	if target == "" {
		return false
	}
	for _, f := range dstFiles {
		if strings.ToLower(strings.TrimSpace(f.Name)) == target {
			if size > 0 && f.Size > 0 {
				return f.Size == size
			}
			return true
		}
	}
	return false
}

// matchesSyncFilters implements rclone-style --include / --exclude / --min-size / --max-size filtering.
func matchesSyncFilters(entry remoteEntry, relPath string, req CopyFolderRequest) bool {
	if req.MinSize > 0 && entry.Size > 0 && entry.Size < req.MinSize {
		return false
	}
	if req.MaxSize > 0 && entry.Size > 0 && entry.Size > req.MaxSize {
		return false
	}

	nameLower := strings.ToLower(strings.TrimSpace(entry.Name))
	relLower := strings.ToLower(strings.TrimSpace(relPath))

	for _, pat := range req.ExcludeGlobs {
		p := strings.ToLower(strings.TrimSpace(pat))
		if p == "" {
			continue
		}
		if matchGlob(p, nameLower) || matchGlob(p, relLower) {
			return false
		}
	}

	if len(req.IncludeGlobs) > 0 {
		matchedAny := false
		for _, pat := range req.IncludeGlobs {
			p := strings.ToLower(strings.TrimSpace(pat))
			if p == "" {
				continue
			}
			if matchGlob(p, nameLower) || matchGlob(p, relLower) {
				matchedAny = true
				break
			}
		}
		if !matchedAny {
			return false
		}
	}

	return true
}

func matchGlob(pattern, candidate string) bool {
	if ok, err := path.Match(pattern, candidate); err == nil && ok {
		return true
	}
	// Support simple substring/suffix fallback for patterns like "*.mp4" against nested paths
	if strings.HasPrefix(pattern, "*.") {
		return strings.HasSuffix(candidate, pattern[1:])
	}
	return false
}

// compareSyncEntries implements rclone's object comparison policy between source and destination.
// Returns (needsTransfer bool, reason string).
func compareSyncEntries(src, dst remoteEntry, compareMode string) (bool, string) {
	switch compareMode {
	case CompareIgnoreExisting:
		return false, "exists on destination (ignore-existing)"

	case CompareSizeOnly:
		if src.Size > 0 && dst.Size > 0 && src.Size != dst.Size {
			return true, fmt.Sprintf("size differs (src=%d dst=%d)", src.Size, dst.Size)
		}
		return false, "matching size"

	case CompareUpdateNewer:
		if !src.ModTime.IsZero() && !dst.ModTime.IsZero() {
			if dst.ModTime.After(src.ModTime.Add(2 * time.Second)) {
				return false, "destination is newer (update)"
			}
			if src.ModTime.After(dst.ModTime.Add(2 * time.Second)) {
				return true, "source is newer"
			}
		}
		if src.Size > 0 && dst.Size > 0 && src.Size != dst.Size {
			return true, fmt.Sprintf("size differs (src=%d dst=%d)", src.Size, dst.Size)
		}
		return false, "up to date"

	default: // CompareSizeMtime (rclone default)
		if src.Size > 0 && dst.Size > 0 && src.Size != dst.Size {
			return true, fmt.Sprintf("size differs (src=%d dst=%d)", src.Size, dst.Size)
		}
		if !src.ModTime.IsZero() && !dst.ModTime.IsZero() {
			diff := src.ModTime.Sub(dst.ModTime)
			if diff < 0 {
				diff = -diff
			}
			if diff > 2*time.Second {
				return true, "modification time differs"
			}
		}
		return false, "unchanged (size & modtime match)"
	}
}

// liveSyncBackend bridges syncBackend onto real registered Uploader Plus cloud drivers.
type liveSyncBackend struct{}

func (b *liveSyncBackend) List(ctx context.Context, hostname, title, folderID string) ([]remoteEntry, []remoteEntry, error) {
	if ctx.Err() != nil {
		return nil, nil, ctx.Err()
	}
	return listAllEntriesWith(host_regiester.ListHostFilesPage, hostname, title, folderID)
}

func (b *liveSyncBackend) CreateFolder(ctx context.Context, hostname, title, parentID, name string) (string, error) {
	if ctx.Err() != nil {
		return parentID, ctx.Err()
	}
	fid, _, err := ensureRemoteSubfolder(hostname, title, parentID, name)
	return fid, err
}

func (b *liveSyncBackend) CopyFile(ctx context.Context, req CopyFileRequest, progressCb host_regiester.HostUploadProgressFunc) (any, error) {
	return CopyOrMoveFileBetweenHosts(ctx, req, progressCb)
}

func (b *liveSyncBackend) DeleteFile(ctx context.Context, hostname, title, fileID string) error {
	if ctx.Err() != nil {
		return ctx.Err()
	}
	drv, _, err := host_regiester.ResolveHostDriver(hostname, title)
	if err != nil {
		return err
	}
	return drv.DeleteFile(fileID)
}

func (b *liveSyncBackend) DeleteFolder(ctx context.Context, hostname, title, folderID string) error {
	if ctx.Err() != nil {
		return ctx.Err()
	}
	drv, _, err := host_regiester.ResolveHostDriver(hostname, title)
	if err != nil {
		return err
	}
	return drv.DeleteFolder(folderID)
}

func (b *liveSyncBackend) InvalidateCache(hostname, title string) {
	cache.InvalidateHostAccountCache(hostname, title)
}

func ensureRemoteSubfolder(dstHostname, dstTitle, parentID, folderName string) (string, bool, error) {
	folderName = strings.TrimSpace(folderName)
	if folderName == "" {
		return parentID, false, nil
	}

	// Check if folder already exists inside parentID
	existingFolders, _, err := listAllEntriesWith(host_regiester.ListHostFilesPage, dstHostname, dstTitle, parentID)
	if err == nil {
		for _, f := range existingFolders {
			if strings.EqualFold(strings.TrimSpace(f.Name), folderName) && f.ID != "" {
				return f.ID, false, nil
			}
		}
	}

	// Create folder via destination driver
	dstDriver, _, err := host_regiester.ResolveHostDriver(dstHostname, dstTitle)
	if err != nil {
		return parentID, false, err
	}
	if err := dstDriver.CreateFolder(parentID, folderName); err != nil {
		return parentID, false, fmt.Errorf("failed to create folder %q on %s: %w", folderName, dstHostname, err)
	}
	cache.InvalidateHostAccountCache(dstHostname, dstTitle)

	// Re-list parent to locate the newly created folder's ID
	afterFolders, _, err := listAllEntriesWith(host_regiester.ListHostFilesPage, dstHostname, dstTitle, parentID)
	if err == nil {
		for _, f := range afterFolders {
			if strings.EqualFold(strings.TrimSpace(f.Name), folderName) && f.ID != "" {
				return f.ID, true, nil
			}
		}
	}

	// Path-based hosts (S3/R2/Storj/Dropbox/FTP/WebDAV) can construct child path directly
	normDst := strings.ToLower(strings.TrimSpace(dstHostname))
	switch normDst {
	case "cloudflare_r2", "s3", "storj", "dropbox", "ftp", "netstorage":
		cleanParent := strings.TrimSuffix(strings.TrimSpace(parentID), "/")
		if cleanParent == "" {
			return folderName, true, nil
		}
		return cleanParent + "/" + folderName, true, nil
	}

	return parentID, true, nil
}

// --- Lockstep Dual-Tree March & Execution Engine (rclone fs/march + fs/sync pattern) ---

type plannedFolderCreate struct {
	ParentRelPath string
	RelPath       string
	Name          string
	Depth         int
}

type plannedTransfer struct {
	Src           remoteEntry
	DstExistingID string // non-empty when Action == "update"
	Action        string // "copy" | "update"
	FolderRelPath string
	RelPath       string
	Reason        string
}

type plannedDelete struct {
	Entry    remoteEntry
	RelPath  string
	IsFolder bool
	Depth    int
}

type marchJob struct {
	SrcFolderID string
	DstFolderID string
	DstExists   bool
	RelPath     string
	Depth       int
}

type syncPlan struct {
	mu              sync.Mutex
	RootDstFolderID string
	RootDstExists   bool
	DstFolderIDs    map[string]string // relPath -> dstFolderID
	FoldersToCreate []plannedFolderCreate
	Transfers       []plannedTransfer
	DeleteFiles     []plannedDelete
	DeleteFolders   []plannedDelete
	CheckedFiles    int
	SkippedFiles    int
	TotalBytes      int64
	ListingErrors   []string
	Actions         []SyncPlanAction
}

func (p *syncPlan) addAction(a SyncPlanAction) {
	if len(p.Actions) < 200 {
		p.Actions = append(p.Actions, a)
	}
}

func isRetryableSyncError(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
		return false
	}
	if errors.Is(err, ErrHostDownloadNotSupported) || errors.Is(err, ErrHTMLOrErrorPayload) {
		return false
	}
	msg := strings.ToLower(err.Error())
	if strings.Contains(msg, "403") && strings.Contains(msg, "filenotdownloadable") {
		return false
	}
	return true
}

func retryWithBackoff(ctx context.Context, maxRetries int, baseDelay time.Duration, fn func() error) error {
	var lastErr error
	attempts := maxRetries + 1
	if attempts < 1 {
		attempts = 1
	}
	for attempt := 0; attempt < attempts; attempt++ {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		err := fn()
		if err == nil {
			return nil
		}
		lastErr = err
		if !isRetryableSyncError(err) || attempt == attempts-1 {
			return err
		}
		delay := baseDelay * time.Duration(1<<uint(attempt))
		if delay > 8*time.Second {
			delay = 8 * time.Second
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(delay):
		}
	}
	return lastErr
}

// CopyOrSyncFolderBetweenHosts runs an rclone-style dual-tree folder copy, sync, or move
// with concurrent checkers/transfers, dry-run planning, filtering, retries, and delete-after safety.
func CopyOrSyncFolderBetweenHosts(ctx context.Context, req CopyFolderRequest, progressCb FolderSyncProgressFunc) (*FolderSyncSummary, error) {
	req = NormalizeCopyFolderRequest(req)
	if req.SrcHostname == "" || req.DstHostname == "" {
		return nil, fmt.Errorf("src_hostname and dst_hostname are required")
	}
	if err := checkSourceDownloadSupported(req.SrcHostname); err != nil {
		return nil, err
	}
	summary, err := runFolderSync(ctx, req, &liveSyncBackend{}, 400*time.Millisecond, progressCb)
	if err == nil && !req.DryRun && summary != nil && (summary.FailedFiles > 0 || len(summary.Errors) > 0) {
		return summary, fmt.Errorf("folder sync completed with %d failed file(s) / %d error(s): %s",
			summary.FailedFiles, len(summary.Errors), strings.Join(summary.Errors, "; "))
	}
	return summary, err
}

type folderSyncSession struct {
	ctx            context.Context
	req            CopyFolderRequest
	backend        syncBackend
	retryBaseDelay time.Duration
	progressCb     FolderSyncProgressFunc
	startedAt      time.Time

	summary *FolderSyncSummary
	plan    *syncPlan

	progMu        sync.Mutex
	activeSet     map[string]bool
	inFlightBytes map[string]int64
	inFlightSpeed map[string]float64
}

func newFolderSyncSession(
	ctx context.Context,
	req CopyFolderRequest,
	backend syncBackend,
	retryBaseDelay time.Duration,
	progressCb FolderSyncProgressFunc,
) *folderSyncSession {
	req = NormalizeCopyFolderRequest(req)
	return &folderSyncSession{
		ctx:            ctx,
		req:            req,
		backend:        backend,
		retryBaseDelay: retryBaseDelay,
		progressCb:     progressCb,
		startedAt:      time.Now(),
		summary: &FolderSyncSummary{
			Mode:        req.Mode,
			CompareMode: req.CompareMode,
			DeleteMode:  req.DeleteMode,
			DryRun:      req.DryRun,
		},
		plan: &syncPlan{
			DstFolderIDs: make(map[string]string),
		},
		activeSet:     make(map[string]bool),
		inFlightBytes: make(map[string]int64),
		inFlightSpeed: make(map[string]float64),
	}
}

func runFolderSync(
	ctx context.Context,
	req CopyFolderRequest,
	backend syncBackend,
	retryBaseDelay time.Duration,
	progressCb FolderSyncProgressFunc,
) (*FolderSyncSummary, error) {
	s := newFolderSyncSession(ctx, req, backend, retryBaseDelay, progressCb)

	s.emitProgress("scanning", s.req.SrcFolderName, "Scanning source & destination trees...")

	rootName := s.resolveDestination()
	s.scanTrees()
	s.populatePlanSummary()

	// Step 3: Dry-Run short-circuit (returns full plan without modifying destination)
	if s.req.DryRun {
		s.progMu.Lock()
		s.summary.DurationMs = time.Since(s.startedAt).Milliseconds()
		s.progMu.Unlock()
		s.emitProgress("completed", rootName, "Dry-run plan ready")
		return s.summary, nil
	}

	// Step 4: delete-before (free space before uploading)
	if s.req.DeleteMode == DeleteModeBefore {
		s.executeDeletes(rootName, true)
	}

	// Step 5: Create missing destination folders top-down
	s.createMissingFolders()

	// Step 6: Concurrent Transfer Pipeline
	s.startTransferWorkers()

	// Step 7: Safe destination deletion (delete-after / delete-during)
	if s.ctx.Err() == nil && (s.req.DeleteMode == DeleteModeAfter || s.req.DeleteMode == DeleteModeDuring) {
		s.executeDeletes(rootName, true)
	}

	return s.finalizeSummary(rootName)
}

func (s *folderSyncSession) emitProgress(phase, curFolder, curFile string) {
	if s.progressCb == nil {
		return
	}
	s.progMu.Lock()
	activeList := make([]string, 0, len(s.activeSet))
	for k := range s.activeSet {
		activeList = append(activeList, k)
	}
	sort.Strings(activeList)

	var extraBytes int64
	var liveSpeed float64
	for _, v := range s.inFlightBytes {
		extraBytes += v
	}
	for _, v := range s.inFlightSpeed {
		liveSpeed += v
	}
	transferredBytes := s.summary.BytesTransferred + extraBytes
	if s.summary.TotalBytes > 0 && transferredBytes > s.summary.TotalBytes {
		transferredBytes = s.summary.TotalBytes
	}

	processed := s.summary.CompletedFiles + s.summary.UpdatedFiles + s.summary.SkippedFiles + s.summary.FailedFiles
	pct := 0.0
	if phase == "completed" {
		pct = 100.0
	} else if s.summary.TotalBytes > 0 && transferredBytes > 0 {
		pct = (float64(transferredBytes) / float64(s.summary.TotalBytes)) * 100.0
		if pct > 99.9 {
			pct = 99.9
		}
	} else if s.summary.TotalFiles > 0 {
		pct = (float64(processed) / float64(s.summary.TotalFiles)) * 100.0
		if pct > 99.9 {
			pct = 99.9
		}
	}
	speed := liveSpeed
	if speed <= 0 {
		elapsed := time.Since(s.startedAt).Seconds()
		if elapsed > 0.1 && transferredBytes > 0 {
			speed = float64(transferredBytes) / elapsed
		}
	}
	p := FolderSyncProgress{
		Phase:            phase,
		CurrentFolder:    curFolder,
		CurrentFile:      curFile,
		ActiveTransfers:  activeList,
		CheckedFiles:     s.summary.CheckedFiles,
		TotalFiles:       s.summary.TotalFiles,
		CompletedFiles:   s.summary.CompletedFiles,
		UpdatedFiles:     s.summary.UpdatedFiles,
		SkippedFiles:     s.summary.SkippedFiles,
		DeletedFiles:     s.summary.DeletedFiles,
		FailedFiles:      s.summary.FailedFiles,
		BytesTransferred: transferredBytes,
		TotalBytes:       s.summary.TotalBytes,
		SpeedBps:         speed,
		Percent:          pct,
	}
	s.progMu.Unlock()
	s.progressCb(p)
}

// resolveDestination resolves the root destination folder (checking if DstFolderID/<SrcFolderName> already exists).
func (s *folderSyncSession) resolveDestination() string {
	rootName := strings.TrimSpace(s.req.SrcFolderName)
	rootDstID := s.req.DstFolderID
	rootDstExists := true
	if rootName != "" {
		existingRootFolders, _, err := s.backend.List(s.ctx, s.req.DstHostname, s.req.DstTitle, s.req.DstFolderID)
		foundID := ""
		if err == nil {
			for _, f := range existingRootFolders {
				if strings.EqualFold(strings.TrimSpace(f.Name), rootName) && f.ID != "" {
					foundID = f.ID
					break
				}
			}
		}
		if foundID != "" {
			rootDstID = foundID
			rootDstExists = true
		} else {
			rootDstID = ""
			rootDstExists = false
			s.plan.FoldersToCreate = append(s.plan.FoldersToCreate, plannedFolderCreate{
				ParentRelPath: "__parent__",
				RelPath:       "",
				Name:          rootName,
				Depth:         0,
			})
			s.plan.addAction(SyncPlanAction{Action: "mkdir", RelPath: rootName, Reason: "root target folder"})
		}
	}
	s.plan.RootDstFolderID = rootDstID
	s.plan.RootDstExists = rootDstExists
	s.plan.DstFolderIDs["__parent__"] = s.req.DstFolderID
	if rootDstExists {
		s.plan.DstFolderIDs[""] = rootDstID
	}
	return rootName
}

// scanTrees performs a parallel lockstep dual-tree march (rclone fs/march pattern with Checkers workers).
func (s *folderSyncSession) scanTrees() {
	var marchWG sync.WaitGroup
	jobCh := make(chan marchJob, 256)
	var queueMu sync.Mutex
	pendingJobs := make([]marchJob, 0, 32)
	pumpStopped := false
	jobNotify := make(chan struct{}, 1)
	notifyPump := func() {
		select {
		case jobNotify <- struct{}{}:
		default:
		}
	}

	enqueueMarch := func(j marchJob) {
		if s.ctx.Err() != nil {
			return
		}
		marchWG.Add(1)
		select {
		case jobCh <- j:
		default:
			queueMu.Lock()
			if pumpStopped || s.ctx.Err() != nil {
				queueMu.Unlock()
				marchWG.Done()
				return
			}
			pendingJobs = append(pendingJobs, j)
			queueMu.Unlock()
			notifyPump()
		}
	}

	// Pump overflow queue via event-driven wakeups without deadlocking fixed-size channel
	stopPump := make(chan struct{})
	pumpDone := make(chan struct{})
	go func() {
		defer close(pumpDone)
		for {
			select {
			case <-stopPump:
				return
			case <-s.ctx.Done():
				queueMu.Lock()
				pumpStopped = true
				for range pendingJobs {
					marchWG.Done()
				}
				pendingJobs = nil
				queueMu.Unlock()
				return
			case <-jobNotify:
				queueMu.Lock()
				full := false
				for len(pendingJobs) > 0 && !full {
					select {
					case jobCh <- pendingJobs[0]:
						pendingJobs = pendingJobs[1:]
					default:
						full = true
					}
				}
				if len(pendingJobs) == 0 {
					pendingJobs = nil
				}
				queueMu.Unlock()
			}
		}
	}()

	var workersWG sync.WaitGroup
	for i := 0; i < s.req.Checkers; i++ {
		workersWG.Add(1)
		go func() {
			defer workersWG.Done()
			for job := range jobCh {
				notifyPump()
				s.marchFolder(job, enqueueMarch, &marchWG)
			}
		}()
	}

	enqueueMarch(marchJob{
		SrcFolderID: s.req.SrcFolderID,
		DstFolderID: s.plan.RootDstFolderID,
		DstExists:   s.plan.RootDstExists,
		RelPath:     "",
		Depth:       0,
	})

	marchWG.Wait()
	notifyPump()
	close(stopPump)
	<-pumpDone
	close(jobCh)
	workersWG.Wait()
}

func (s *folderSyncSession) marchFolder(j marchJob, enqueueMarch func(marchJob), marchWG *sync.WaitGroup) {
	defer marchWG.Done()
	if s.ctx.Err() != nil || j.Depth > 16 {
		return
	}

	srcFolders, srcFiles, dstFolders, dstFiles, ok := s.listMarchPair(j)
	if !ok {
		return
	}

	dstFileByName := indexEntriesByName(dstFiles)
	dstFolderByName := indexEntriesByName(dstFolders)

	seenSrcFiles, checkedDelta, skippedDelta := s.diffMarchFiles(j, srcFiles, dstFileByName)
	if s.req.DeleteMode != DeleteModeNever && j.DstExists {
		s.collectExtraDstFiles(j, dstFileByName, seenSrcFiles)
	}

	seenSrcFolders := s.diffMarchFolders(j, srcFolders, dstFolderByName, enqueueMarch)
	if s.req.DeleteMode != DeleteModeNever && j.DstExists {
		s.collectExtraDstFolders(j, dstFolderByName, seenSrcFolders)
	}

	s.recordMarchProgress(j.RelPath, checkedDelta, skippedDelta)
}

func (s *folderSyncSession) listMarchPair(j marchJob) (srcFolders, srcFiles, dstFolders, dstFiles []remoteEntry, ok bool) {
	var srcErr, dstErr error
	var listWG sync.WaitGroup

	listWG.Add(1)
	go func() {
		defer listWG.Done()
		srcErr = retryWithBackoff(s.ctx, s.req.MaxRetries, s.retryBaseDelay, func() error {
			var e error
			srcFolders, srcFiles, e = s.backend.List(s.ctx, s.req.SrcHostname, s.req.SrcTitle, j.SrcFolderID)
			return e
		})
	}()

	if j.DstExists {
		listWG.Add(1)
		go func() {
			defer listWG.Done()
			dstErr = retryWithBackoff(s.ctx, s.req.MaxRetries, s.retryBaseDelay, func() error {
				var e error
				dstFolders, dstFiles, e = s.backend.List(s.ctx, s.req.DstHostname, s.req.DstTitle, j.DstFolderID)
				return e
			})
		}()
	}
	listWG.Wait()

	if srcErr != nil {
		s.recordListingError(fmt.Sprintf("list source %q: %v", j.RelPath, srcErr))
		return nil, nil, nil, nil, false
	}
	if dstErr != nil {
		s.recordListingError(fmt.Sprintf("list destination %q: %v", j.RelPath, dstErr))
		return nil, nil, nil, nil, false
	}
	return srcFolders, srcFiles, dstFolders, dstFiles, true
}

func (s *folderSyncSession) recordListingError(msg string) {
	s.plan.mu.Lock()
	s.plan.ListingErrors = append(s.plan.ListingErrors, msg)
	s.plan.mu.Unlock()
}

func indexEntriesByName(entries []remoteEntry) map[string]remoteEntry {
	byName := make(map[string]remoteEntry, len(entries))
	for _, entry := range entries {
		byName[strings.ToLower(strings.TrimSpace(entry.Name))] = entry
	}
	return byName
}

func joinSyncRelPath(base, name string) string {
	if base == "" {
		return name
	}
	return base + "/" + name
}

func (s *folderSyncSession) diffMarchFiles(j marchJob, srcFiles []remoteEntry, dstFileByName map[string]remoteEntry) (map[string]bool, int, int) {
	seenSrcFiles := make(map[string]bool, len(srcFiles))
	checkedDelta := 0
	skippedDelta := 0

	for _, sf := range srcFiles {
		key := strings.ToLower(strings.TrimSpace(sf.Name))
		relFile := joinSyncRelPath(j.RelPath, sf.Name)
		if !matchesSyncFilters(sf, relFile, s.req) {
			continue
		}
		seenSrcFiles[key] = true

		s.plan.mu.Lock()
		s.plan.CheckedFiles++
		checkedDelta++
		if df, exists := dstFileByName[key]; exists {
			needsTransfer, reason := compareSyncEntries(sf, df, s.req.CompareMode)
			if !needsTransfer {
				s.plan.SkippedFiles++
				skippedDelta++
				s.plan.addAction(SyncPlanAction{Action: "skip", RelPath: relFile, Size: sf.Size, Reason: reason})
			} else {
				s.plan.Transfers = append(s.plan.Transfers, plannedTransfer{
					Src:           sf,
					DstExistingID: df.ID,
					Action:        "update",
					FolderRelPath: j.RelPath,
					RelPath:       relFile,
					Reason:        reason,
				})
				s.plan.TotalBytes += sf.Size
				s.plan.addAction(SyncPlanAction{Action: "update", RelPath: relFile, Size: sf.Size, Reason: reason})
			}
		} else {
			s.plan.Transfers = append(s.plan.Transfers, plannedTransfer{
				Src:           sf,
				Action:        "copy",
				FolderRelPath: j.RelPath,
				RelPath:       relFile,
				Reason:        "new file",
			})
			s.plan.TotalBytes += sf.Size
			s.plan.addAction(SyncPlanAction{Action: "copy", RelPath: relFile, Size: sf.Size, Reason: "new file"})
		}
		s.plan.mu.Unlock()
	}

	return seenSrcFiles, checkedDelta, skippedDelta
}

func (s *folderSyncSession) collectExtraDstFiles(j marchJob, dstFileByName map[string]remoteEntry, seenSrcFiles map[string]bool) {
	for key, df := range dstFileByName {
		if seenSrcFiles[key] {
			continue
		}
		relFile := joinSyncRelPath(j.RelPath, df.Name)
		if !matchesSyncFilters(df, relFile, s.req) {
			continue
		}
		s.plan.mu.Lock()
		s.plan.DeleteFiles = append(s.plan.DeleteFiles, plannedDelete{
			Entry:    df,
			RelPath:  relFile,
			IsFolder: false,
			Depth:    j.Depth,
		})
		s.plan.addAction(SyncPlanAction{Action: "delete", RelPath: relFile, Size: df.Size, Reason: "not in source"})
		s.plan.mu.Unlock()
	}
}

func (s *folderSyncSession) diffMarchFolders(j marchJob, srcFolders []remoteEntry, dstFolderByName map[string]remoteEntry, enqueueMarch func(marchJob)) map[string]bool {
	seenSrcFolders := make(map[string]bool, len(srcFolders))

	for _, sd := range srcFolders {
		key := strings.ToLower(strings.TrimSpace(sd.Name))
		seenSrcFolders[key] = true
		subRel := joinSyncRelPath(j.RelPath, sd.Name)

		if dd, exists := dstFolderByName[key]; exists && dd.ID != "" {
			s.plan.mu.Lock()
			s.plan.DstFolderIDs[subRel] = dd.ID
			s.plan.mu.Unlock()
			enqueueMarch(marchJob{
				SrcFolderID: sd.ID,
				DstFolderID: dd.ID,
				DstExists:   true,
				RelPath:     subRel,
				Depth:       j.Depth + 1,
			})
			continue
		}

		s.plan.mu.Lock()
		s.plan.FoldersToCreate = append(s.plan.FoldersToCreate, plannedFolderCreate{
			ParentRelPath: j.RelPath,
			RelPath:       subRel,
			Name:          sd.Name,
			Depth:         j.Depth + 1,
		})
		s.plan.addAction(SyncPlanAction{Action: "mkdir", RelPath: subRel, Reason: "new subfolder"})
		s.plan.mu.Unlock()
		enqueueMarch(marchJob{
			SrcFolderID: sd.ID,
			DstFolderID: "",
			DstExists:   false,
			RelPath:     subRel,
			Depth:       j.Depth + 1,
		})
	}

	return seenSrcFolders
}

func (s *folderSyncSession) collectExtraDstFolders(j marchJob, dstFolderByName map[string]remoteEntry, seenSrcFolders map[string]bool) {
	for key, dd := range dstFolderByName {
		if seenSrcFolders[key] {
			continue
		}
		subRel := joinSyncRelPath(j.RelPath, dd.Name)
		s.plan.mu.Lock()
		s.plan.DeleteFolders = append(s.plan.DeleteFolders, plannedDelete{
			Entry:    dd,
			RelPath:  subRel,
			IsFolder: true,
			Depth:    j.Depth + 1,
		})
		s.plan.addAction(SyncPlanAction{Action: "rmdir", RelPath: subRel, Reason: "folder removed from source"})
		s.plan.mu.Unlock()
	}
}

func (s *folderSyncSession) recordMarchProgress(relPath string, checkedDelta, skippedDelta int) {
	s.progMu.Lock()
	s.summary.CheckedFiles += checkedDelta
	s.summary.SkippedFiles += skippedDelta
	checkedTotal := s.summary.CheckedFiles
	s.progMu.Unlock()

	s.emitProgress("scanning", relPath, fmt.Sprintf("Checked %d file(s)", checkedTotal))
}

func (s *folderSyncSession) populatePlanSummary() {
	s.progMu.Lock()
	defer s.progMu.Unlock()

	s.summary.CheckedFiles = s.plan.CheckedFiles
	s.summary.SkippedFiles = s.plan.SkippedFiles
	s.summary.TotalBytes = s.plan.TotalBytes
	s.summary.ToDeleteCount = len(s.plan.DeleteFiles) + len(s.plan.DeleteFolders)
	for _, tr := range s.plan.Transfers {
		if tr.Action == "update" {
			s.summary.ToUpdateCount++
		} else {
			s.summary.ToCopyCount++
		}
	}
	s.summary.TotalFiles = len(s.plan.Transfers) + s.plan.SkippedFiles
	s.summary.PlannedActions = s.plan.Actions
	if len(s.plan.ListingErrors) > 0 {
		s.summary.Errors = append(s.summary.Errors, s.plan.ListingErrors...)
	}
}

// executeDeletes removes extra destination files and folders safely (enforcing rclone MaxDelete + IOError guards).
func (s *folderSyncSession) executeDeletes(rootName string, enforceNoIOErrors bool) {
	totalPlannedDeletes := len(s.plan.DeleteFiles) + len(s.plan.DeleteFolders)
	if totalPlannedDeletes == 0 {
		return
	}

	s.progMu.Lock()
	failedFiles := s.summary.FailedFiles
	s.progMu.Unlock()

	if enforceNoIOErrors && (failedFiles > 0 || len(s.plan.ListingErrors) > 0) {
		reason := "skipped destination deletions because transfer/listing errors occurred (safety guard)"
		s.progMu.Lock()
		s.summary.DeleteSkippedReason = reason
		s.progMu.Unlock()
		logger.Warnf("[FolderSync] %s", reason)
		return
	}
	if s.req.MaxDelete > 0 && totalPlannedDeletes > s.req.MaxDelete {
		reason := fmt.Sprintf("skipped destination deletions: %d extra items exceeds max_delete=%d", totalPlannedDeletes, s.req.MaxDelete)
		s.progMu.Lock()
		s.summary.DeleteSkippedReason = reason
		s.progMu.Unlock()
		logger.Warnf("[FolderSync] %s", reason)
		return
	}

	s.emitProgress("deleting", rootName, fmt.Sprintf("Removing %d extra destination item(s)...", totalPlannedDeletes))

	// Delete extra files first
	for _, df := range s.plan.DeleteFiles {
		if s.ctx.Err() != nil {
			return
		}
		delErr := retryWithBackoff(s.ctx, s.req.MaxRetries, s.retryBaseDelay, func() error {
			return s.backend.DeleteFile(s.ctx, s.req.DstHostname, s.req.DstTitle, df.Entry.ID)
		})
		s.progMu.Lock()
		if delErr != nil {
			s.summary.Errors = append(s.summary.Errors, fmt.Sprintf("delete file %s: %v", df.RelPath, delErr))
		} else {
			s.summary.DeletedFiles++
		}
		s.progMu.Unlock()
	}

	// Delete extra folders deepest-first
	sort.Slice(s.plan.DeleteFolders, func(i, j int) bool {
		return s.plan.DeleteFolders[i].Depth > s.plan.DeleteFolders[j].Depth
	})
	for _, dd := range s.plan.DeleteFolders {
		if s.ctx.Err() != nil {
			return
		}
		delErr := retryWithBackoff(s.ctx, s.req.MaxRetries, s.retryBaseDelay, func() error {
			return s.backend.DeleteFolder(s.ctx, s.req.DstHostname, s.req.DstTitle, dd.Entry.ID)
		})
		s.progMu.Lock()
		if delErr != nil {
			s.summary.Errors = append(s.summary.Errors, fmt.Sprintf("delete folder %s: %v", dd.RelPath, delErr))
		} else {
			s.summary.DeletedFolders++
		}
		s.progMu.Unlock()
	}
}

func (s *folderSyncSession) createMissingFolders() {
	sort.Slice(s.plan.FoldersToCreate, func(i, j int) bool {
		if s.plan.FoldersToCreate[i].Depth != s.plan.FoldersToCreate[j].Depth {
			return s.plan.FoldersToCreate[i].Depth < s.plan.FoldersToCreate[j].Depth
		}
		return s.plan.FoldersToCreate[i].RelPath < s.plan.FoldersToCreate[j].RelPath
	})

	// Only create directories that either hold transfers or when CreateEmpty is true (root always created if transfers > 0)
	neededDirs := make(map[string]bool)
	for _, tr := range s.plan.Transfers {
		cur := tr.FolderRelPath
		neededDirs[""] = true
		for cur != "" {
			neededDirs[cur] = true
			idx := strings.LastIndex(cur, "/")
			if idx < 0 {
				break
			}
			cur = cur[:idx]
		}
	}

	for _, fc := range s.plan.FoldersToCreate {
		if s.ctx.Err() != nil {
			break
		}
		if !s.req.CreateEmpty && len(s.plan.Transfers) > 0 && !neededDirs[fc.RelPath] {
			continue
		}
		parentID, ok := s.plan.DstFolderIDs[fc.ParentRelPath]
		if !ok {
			parentID = s.req.DstFolderID
		}
		var newID string
		mkdirErr := retryWithBackoff(s.ctx, s.req.MaxRetries, s.retryBaseDelay, func() error {
			var e error
			newID, e = s.backend.CreateFolder(s.ctx, s.req.DstHostname, s.req.DstTitle, parentID, fc.Name)
			return e
		})
		if mkdirErr != nil {
			s.progMu.Lock()
			s.summary.Errors = append(s.summary.Errors, fmt.Sprintf("mkdir %s: %v", fc.RelPath, mkdirErr))
			s.progMu.Unlock()
			s.plan.DstFolderIDs[fc.RelPath] = parentID
		} else {
			s.plan.DstFolderIDs[fc.RelPath] = newID
			s.progMu.Lock()
			s.summary.FoldersCreated++
			s.progMu.Unlock()
		}
	}
}

func (s *folderSyncSession) startTransferWorkers() {
	if len(s.plan.Transfers) == 0 || s.ctx.Err() != nil {
		return
	}

	trCh := make(chan plannedTransfer, len(s.plan.Transfers))
	for _, tr := range s.plan.Transfers {
		trCh <- tr
	}
	close(trCh)

	var trWG sync.WaitGroup
	workerCount := s.req.Transfers
	if workerCount > len(s.plan.Transfers) {
		workerCount = len(s.plan.Transfers)
	}

	for i := 0; i < workerCount; i++ {
		trWG.Add(1)
		go func() {
			defer trWG.Done()
			for tr := range trCh {
				if s.ctx.Err() != nil {
					return
				}
				s.transferFile(tr)
			}
		}()
	}
	trWG.Wait()
}

func (s *folderSyncSession) transferFile(tr plannedTransfer) {
	s.progMu.Lock()
	s.activeSet[tr.RelPath] = true
	s.progMu.Unlock()
	s.emitProgress("transferring", tr.FolderRelPath, tr.Src.Name)

	dstFolderID := s.plan.DstFolderIDs[tr.FolderRelPath]
	fileReq := CopyFileRequest{
		Mode:        "copy",
		SrcHostname: s.req.SrcHostname,
		SrcTitle:    s.req.SrcTitle,
		FileID:      tr.Src.ID,
		FileName:    tr.Src.Name,
		DownloadURL: tr.Src.DownloadURL,
		DstHostname: s.req.DstHostname,
		DstTitle:    s.req.DstTitle,
		DstFolderID: dstFolderID,
	}

	fileProgressCb := func(transferred, total int64, speedBps, pct float64) {
		s.progMu.Lock()
		if transferred >= 0 {
			if tr.Src.Size > 0 && transferred > tr.Src.Size {
				s.inFlightBytes[tr.RelPath] = tr.Src.Size
			} else {
				s.inFlightBytes[tr.RelPath] = transferred
			}
		}
		if speedBps >= 0 {
			s.inFlightSpeed[tr.RelPath] = speedBps
		}
		s.progMu.Unlock()
		s.emitProgress("transferring", tr.FolderRelPath, tr.Src.Name)
	}

	copyErr := retryWithBackoff(s.ctx, s.req.MaxRetries, s.retryBaseDelay, func() error {
		_, e := s.backend.CopyFile(s.ctx, fileReq, fileProgressCb)
		return e
	})

	// For updates on ID-based clouds (e.g. Google Drive) where uploading creates a new sibling file ID,
	// remove the stale destination file ONLY AFTER the replacement upload succeeds (atomic safety!).
	if copyErr == nil && tr.Action == "update" && tr.DstExistingID != "" && isDuplicateNameCloud(s.req.DstHostname) {
		_ = s.backend.DeleteFile(s.ctx, s.req.DstHostname, s.req.DstTitle, tr.DstExistingID)
	}

	// In move mode, delete source file only after confirmed successful transfer
	if copyErr == nil && s.req.Mode == SyncModeMove {
		if delSrcErr := s.backend.DeleteFile(s.ctx, s.req.SrcHostname, s.req.SrcTitle, tr.Src.ID); delSrcErr != nil {
			s.progMu.Lock()
			s.summary.Errors = append(s.summary.Errors, fmt.Sprintf("delete source %s: %v", tr.RelPath, delSrcErr))
			s.progMu.Unlock()
		}
	}

	s.progMu.Lock()
	delete(s.activeSet, tr.RelPath)
	delete(s.inFlightBytes, tr.RelPath)
	delete(s.inFlightSpeed, tr.RelPath)
	if copyErr != nil {
		s.summary.FailedFiles++
		s.summary.Errors = append(s.summary.Errors, fmt.Sprintf("%s: %v", tr.RelPath, copyErr))
		logger.Errorf("[FolderSync] Failed transferring %q: %v", tr.RelPath, copyErr)
	} else {
		if tr.Action == "update" {
			s.summary.UpdatedFiles++
		} else {
			s.summary.CompletedFiles++
		}
		s.summary.BytesTransferred += tr.Src.Size
	}
	s.progMu.Unlock()
	s.emitProgress("transferring", tr.FolderRelPath, tr.Src.Name)
}

func (s *folderSyncSession) finalizeSummary(rootName string) (*FolderSyncSummary, error) {
	s.backend.InvalidateCache(s.req.DstHostname, s.req.DstTitle)
	if s.req.Mode == SyncModeMove {
		s.backend.InvalidateCache(s.req.SrcHostname, s.req.SrcTitle)
	}

	s.progMu.Lock()
	s.summary.DurationMs = time.Since(s.startedAt).Milliseconds()
	failedFiles := s.summary.FailedFiles
	completedFiles := s.summary.CompletedFiles
	updatedFiles := s.summary.UpdatedFiles
	errsCopy := append([]string(nil), s.summary.Errors...)
	s.progMu.Unlock()

	if s.ctx.Err() != nil {
		s.emitProgress("canceled", rootName, "Sync canceled")
		return s.summary, s.ctx.Err()
	}
	if len(s.plan.ListingErrors) > 0 {
		s.emitProgress("failed", rootName, "Sync listing failed")
		return s.summary, fmt.Errorf("folder sync listing failed (%d error(s)): %s", len(s.plan.ListingErrors), strings.Join(s.plan.ListingErrors, "; "))
	}
	if failedFiles > 0 && completedFiles == 0 && updatedFiles == 0 {
		s.emitProgress("failed", rootName, "Sync failed")
		return s.summary, fmt.Errorf("folder sync failed (%d error(s)): %s", failedFiles, strings.Join(errsCopy, "; "))
	}

	s.emitProgress("completed", rootName, "Done")
	return s.summary, nil
}

// isDuplicateNameCloud reports providers where uploading a file with an existing filename
// creates a second file with a distinct ID instead of overwriting in place.
func isDuplicateNameCloud(hostname string) bool {
	switch strings.ToLower(strings.TrimSpace(hostname)) {
	case "google_drive", "pikpak", "doodstream", "streamtape", "voe", "lulustream", "mixdrop":
		return true
	default:
		return false
	}
}
