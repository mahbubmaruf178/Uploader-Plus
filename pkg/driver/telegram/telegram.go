package telegram

import (
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gotd/td/telegram/uploader"
	"github.com/gotd/td/tg"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"
)

const (
	telegramUploadPartSize     = 512 * 1024 // 512 KiB (Telegram MTProto maximum part size)
	telegramUploadThreads      = 4
	telegramDownloadThreads    = 4
	telegramHistoryBatchSize   = 100
	telegramMaxBatchesPerPage  = 5
	telegramMaxFolderScanBatch = 30 // up to 3,000 messages scanned for folder rename/delete
	telegramMaxFileSizePremium = 4 * 1024 * 1024 * 1024
)

// TelegramFolder represents a virtual folder inside a Telegram chat/channel.
type TelegramFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

// TelegramFile represents a file stored as a Telegram media message.
type TelegramFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Linkid      string `json:"linkid"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	MimeType    string `json:"mime_type"`
	DownloadURL string `json:"download_url"`
	SingleImg   string `json:"single_img"`
	Uploaded    string `json:"uploaded"`
	FldID       string `json:"fld_id"`
	MessageID   int    `json:"message_id"`
}

// TelegramListResult holds the folders and files returned for a single directory listing.
type TelegramListResult struct {
	Folders []TelegramFolder `json:"folders"`
	Files   []TelegramFile   `json:"files"`
}

// TelegramListResponse is the structured listing response matching Uploader Plus's driver contract.
type TelegramListResponse struct {
	Msg        string                `json:"msg"`
	Status     int                   `json:"status"`
	Pagination config.PaginationMeta `json:"pagination"`
	Result     TelegramListResult    `json:"result"`
}

// TelegramManager implements config.HostDriver backed by Telegram MTProto user storage.
type TelegramManager struct {
	Config config.UploadConfig
}

var _ config.HostDriver = (*TelegramManager)(nil)

// NewTelegramManager creates a new Telegram MTProto storage driver instance.
func NewTelegramManager(cfg config.UploadConfig) *TelegramManager {
	return &TelegramManager{Config: cfg}
}

func (m *TelegramManager) invalidateCache() {
	cache.InvalidateHostConfigCache("telegram", &m.Config)
}

// NormalizeFolderPath cleans a virtual folder path (e.g. "/Movies/Action/" -> "Movies/Action").
// Root folder identifiers ("", "/", "0", "root") normalize to "".
func NormalizeFolderPath(folderID string) string {
	s := strings.TrimSpace(strings.ReplaceAll(folderID, "\\", "/"))
	s = strings.Trim(s, "/")
	if s == "" || s == "0" || strings.EqualFold(s, "root") {
		return ""
	}
	parts := strings.Split(s, "/")
	cleaned := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p == "" || p == "." || p == ".." {
			continue
		}
		cleaned = append(cleaned, p)
	}
	return strings.Join(cleaned, "/")
}

// ParseMessageMeta extracts Uploader Plus virtual folder/name metadata tags from a Telegram caption.
// Supported tags:
//   - [Folder: Movies/Action]
//   - [Name: CustomFile.mp4]
//   - [FolderDir: Movies/Action] (empty folder marker message)
func ParseMessageMeta(caption string) (folder string, customName string, folderDir string) {
	if caption == "" {
		return "", "", ""
	}
	lines := strings.Split(caption, "\n")
	for _, rawLine := range lines {
		line := strings.TrimSpace(rawLine)
		if strings.HasPrefix(line, "[Folder:") && strings.HasSuffix(line, "]") {
			val := strings.TrimSuffix(strings.TrimPrefix(line, "[Folder:"), "]")
			folder = NormalizeFolderPath(val)
		} else if strings.HasPrefix(line, "[Name:") && strings.HasSuffix(line, "]") {
			val := strings.TrimSuffix(strings.TrimPrefix(line, "[Name:"), "]")
			customName = strings.TrimSpace(val)
		} else if strings.HasPrefix(line, "[FolderDir:") && strings.HasSuffix(line, "]") {
			val := strings.TrimSuffix(strings.TrimPrefix(line, "[FolderDir:"), "]")
			folderDir = NormalizeFolderPath(val)
		}
	}
	return folder, customName, folderDir
}

// BuildCaption constructs a clean Telegram message caption carrying virtual folder & custom name tags.
func BuildCaption(folder, customName string) string {
	folder = NormalizeFolderPath(folder)
	customName = strings.TrimSpace(customName)
	var lines []string
	if folder != "" {
		lines = append(lines, fmt.Sprintf("[Folder: %s]", folder))
	}
	if customName != "" {
		lines = append(lines, fmt.Sprintf("[Name: %s]", customName))
	}
	return strings.Join(lines, "\n")
}

const telegramMaxCaptionRunes = 900

func truncateCaptionText(s string, maxRunes int) string {
	if maxRunes <= 0 {
		return ""
	}
	runes := []rune(s)
	if len(runes) <= maxRunes {
		return s
	}
	return string(runes[:maxRunes])
}

// BuildUploadCaption constructs a Telegram media caption displaying the video name along with folder metadata.
func BuildUploadCaption(folder, fileName string) string {
	metaCaption := BuildCaption(folder, "")
	if !isVideoFile(fileName) {
		return metaCaption
	}
	cleanName := strings.TrimSpace(strings.ReplaceAll(strings.ReplaceAll(fileName, "\r", " "), "\n", " "))
	cleanName = strings.TrimSpace(strings.TrimSuffix(cleanName, filepath.Ext(cleanName)))
	cleanName = truncateCaptionText(cleanName, telegramMaxCaptionRunes)
	if cleanName == "" {
		return metaCaption
	}
	if metaCaption == "" {
		return cleanName
	}
	return cleanName + "\n" + metaCaption
}

// ParseMessageID parses a Telegram fileID string into a numeric Telegram message ID.
func ParseMessageID(fileID string) (int, error) {
	s := strings.TrimSpace(fileID)
	s = strings.TrimPrefix(s, "msg:")
	if s == "" {
		return 0, fmt.Errorf("empty Telegram message/file ID")
	}
	id, err := strconv.Atoi(s)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("invalid Telegram message ID %q", fileID)
	}
	return id, nil
}

// directChildFolder returns the immediate child folder path & display name under currentFolder
// if itemFolder is strictly nested inside currentFolder.
func directChildFolder(currentFolder, itemFolder string) (childPath, childName string, ok bool) {
	cur := NormalizeFolderPath(currentFolder)
	item := NormalizeFolderPath(itemFolder)
	if item == "" || item == cur {
		return "", "", false
	}
	if cur == "" {
		parts := strings.SplitN(item, "/", 2)
		return parts[0], parts[0], true
	}
	prefix := cur + "/"
	if !strings.HasPrefix(item, prefix) {
		return "", "", false
	}
	rest := strings.TrimPrefix(item, prefix)
	if rest == "" {
		return "", "", false
	}
	first := strings.SplitN(rest, "/", 2)[0]
	return cur + "/" + first, first, true
}

func extractMessagesSlice(res tg.MessagesMessagesClass) []tg.MessageClass {
	switch m := res.(type) {
	case *tg.MessagesMessages:
		return m.Messages
	case *tg.MessagesMessagesSlice:
		return m.Messages
	case *tg.MessagesChannelMessages:
		return m.Messages
	default:
		return nil
	}
}

func extractFileFromMessage(msg *tg.Message, folder, customName string) (TelegramFile, bool) {
	if msg == nil || msg.Media == nil {
		return TelegramFile{}, false
	}
	uploadedStr := time.Unix(int64(msg.Date), 0).UTC().Format("2006-01-02 15:04:05")
	idStr := strconv.Itoa(msg.ID)

	switch med := msg.Media.(type) {
	case *tg.MessageMediaDocument:
		doc, ok := med.Document.(*tg.Document)
		if !ok || doc == nil {
			return TelegramFile{}, false
		}
		fileName := ""
		for _, attr := range doc.Attributes {
			if fn, ok := attr.(*tg.DocumentAttributeFilename); ok && strings.TrimSpace(fn.FileName) != "" {
				fileName = strings.TrimSpace(fn.FileName)
				break
			}
		}
		if customName != "" {
			fileName = customName
		}
		if fileName == "" {
			ext := ".bin"
			if exts, err := mime.ExtensionsByType(doc.MimeType); err == nil && len(exts) > 0 {
				ext = exts[0]
			}
			fileName = fmt.Sprintf("telegram_%d%s", msg.ID, ext)
		}
		return TelegramFile{
			ID:        idStr,
			FileCode:  idStr,
			Linkid:    idStr,
			Name:      fileName,
			Title:     fileName,
			Size:      doc.Size,
			MimeType:  doc.MimeType,
			Uploaded:  uploadedStr,
			FldID:     folder,
			MessageID: msg.ID,
		}, true

	case *tg.MessageMediaPhoto:
		photo, ok := med.Photo.(*tg.Photo)
		if !ok || photo == nil {
			return TelegramFile{}, false
		}
		var bestSize int64
		for _, sz := range photo.Sizes {
			switch s := sz.(type) {
			case *tg.PhotoSize:
				if int64(s.Size) > bestSize {
					bestSize = int64(s.Size)
				}
			case *tg.PhotoSizeProgressive:
				for _, b := range s.Sizes {
					if int64(b) > bestSize {
						bestSize = int64(b)
					}
				}
			}
		}
		fileName := customName
		if fileName == "" {
			fileName = fmt.Sprintf("photo_%d.jpg", msg.ID)
		}
		return TelegramFile{
			ID:        idStr,
			FileCode:  idStr,
			Linkid:    idStr,
			Name:      fileName,
			Title:     fileName,
			Size:      bestSize,
			MimeType:  "image/jpeg",
			Uploaded:  uploadedStr,
			FldID:     folder,
			MessageID: msg.ID,
		}, true
	}

	return TelegramFile{}, false
}

// GetTelegramFiles returns the first page of files and folders from the Telegram storage chat.
func GetTelegramFiles(cfg config.UploadConfig, folderID string, noCache ...bool) (*TelegramListResponse, error) {
	return GetTelegramFilesPage(cfg, folderID, "", noCache...)
}

func parseTelegramPageOffset(pageToken string) int {
	if trimmed := strings.TrimSpace(pageToken); trimmed != "" {
		if parsed, err := strconv.Atoi(trimmed); err == nil && parsed > 0 {
			return parsed
		}
	}
	return 0
}

func processTelegramMessage(msg *tg.Message, targetFolder string, folderMap map[string]TelegramFolder, files []TelegramFile) []TelegramFile {
	msgFolder, customName, folderDir := ParseMessageMeta(msg.Message)
	if folderDir != "" {
		if childPath, childName, isChild := directChildFolder(targetFolder, folderDir); isChild {
			folderMap[childPath] = TelegramFolder{ID: childPath, FldID: childPath, Name: childName, Code: childPath}
		}
		return files
	}
	if msg.Media == nil {
		return files
	}
	if childPath, childName, isChild := directChildFolder(targetFolder, msgFolder); isChild {
		folderMap[childPath] = TelegramFolder{ID: childPath, FldID: childPath, Name: childName, Code: childPath}
		return files
	}
	if msgFolder == targetFolder {
		if tf, ok := extractFileFromMessage(msg, targetFolder, customName); ok {
			files = append(files, tf)
		}
	}
	return files
}

func processTelegramRawMessages(rawMsgs []tg.MessageClass, targetFolder string, folderMap map[string]TelegramFolder, files []TelegramFile) ([]TelegramFile, int) {
	minID := 0
	for _, raw := range rawMsgs {
		msg, ok := raw.(*tg.Message)
		if !ok || msg == nil {
			continue
		}
		if minID == 0 || msg.ID < minID {
			minID = msg.ID
		}
		files = processTelegramMessage(msg, targetFolder, folderMap, files)
	}
	return files, minID
}

func sortTelegramFolders(folderMap map[string]TelegramFolder) []TelegramFolder {
	folders := make([]TelegramFolder, 0, len(folderMap))
	for _, f := range folderMap {
		folders = append(folders, f)
	}
	sort.Slice(folders, func(i, j int) bool {
		return strings.ToLower(folders[i].Name) < strings.ToLower(folders[j].Name)
	})
	return folders
}

func buildTelegramListResponse(folders []TelegramFolder, files []TelegramFile, nextToken string, hasMore bool) *TelegramListResponse {
	return &TelegramListResponse{
		Msg: "OK", Status: 200,
		Pagination: config.PaginationMeta{NextToken: nextToken, HasMore: hasMore, Total: len(folders) + len(files)},
		Result:     TelegramListResult{Folders: folders, Files: files},
	}
}

func scanTelegramHistory(ctx context.Context, pc *pooledClient, peer tg.InputPeerClass, targetFolder string, offsetID int) (*TelegramListResponse, error) {
	folderMap := make(map[string]TelegramFolder)
	files := make([]TelegramFile, 0, 64)
	nextToken, hasMore := "", false
	for batch := 0; batch < telegramMaxBatchesPerPage; batch++ {
		res, err := pc.client.API().MessagesGetHistory(ctx, &tg.MessagesGetHistoryRequest{
			Peer: peer, OffsetID: offsetID, Limit: telegramHistoryBatchSize,
		})
		if err != nil {
			logger.Errorf("[Telegram] GetTelegramFilesPage: MessagesGetHistory failed: %v", err)
			return nil, fmt.Errorf("failed to read Telegram message history: %w", err)
		}
		rawMsgs := extractMessagesSlice(res)
		var minID int
		files, minID = processTelegramRawMessages(rawMsgs, targetFolder, folderMap, files)
		if len(rawMsgs) < telegramHistoryBatchSize || minID <= 1 {
			hasMore, nextToken = false, ""
			break
		}
		offsetID, hasMore, nextToken = minID, true, strconv.Itoa(minID)
		if len(files) >= telegramHistoryBatchSize {
			break
		}
	}
	return buildTelegramListResponse(sortTelegramFolders(folderMap), files, nextToken, hasMore), nil
}

func fetchTelegramFilesPageUncached(cfg config.UploadConfig, targetFolder, pageToken string) (*TelegramListResponse, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	pc, err := acquireClient(ctx, cfg)
	if err != nil {
		return nil, err
	}
	pc.touch()
	peer, err := resolveTargetPeer(ctx, pc, cfg.RootFolderID)
	if err != nil {
		return nil, err
	}
	return scanTelegramHistory(ctx, pc, peer, targetFolder, parseTelegramPageOffset(pageToken))
}

// GetTelegramFilesPage fetches a cursor-paginated listing of virtual folders and media files from Telegram history.
func GetTelegramFilesPage(cfg config.UploadConfig, folderID string, pageToken string, noCache ...bool) (*TelegramListResponse, error) {
	targetFolder := NormalizeFolderPath(folderID)
	cacheFolderKey := targetFolder
	if pageToken != "" {
		cacheFolderKey = targetFolder + "::page:" + pageToken
	}
	return cache.CachedHostList[*TelegramListResponse]("telegram", &cfg, cacheFolderKey, noCache, func() (*TelegramListResponse, error) {
		return fetchTelegramFilesPageUncached(cfg, targetFolder, pageToken)
	})
}

// GetFiles implements config.HostFileManager.
func (m *TelegramManager) GetFiles(folderID string) (any, error) {
	return GetTelegramFilesPage(m.Config, folderID, "", false)
}

// GetFolders implements config.HostFileManager.
func (m *TelegramManager) GetFolders(folderID string) (any, error) {
	resp, err := GetTelegramFilesPage(m.Config, folderID, "", false)
	if err != nil {
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

// CreateFolder implements config.HostFileManager by posting a silent [FolderDir: <path>] marker message.
func (m *TelegramManager) CreateFolder(parentID string, name string) error {
	name = strings.TrimSpace(strings.ReplaceAll(name, "/", "-"))
	name = strings.ReplaceAll(name, "\\", "-")
	if name == "" {
		return fmt.Errorf("folder name is required")
	}

	parent := NormalizeFolderPath(parentID)
	fullPath := name
	if parent != "" {
		fullPath = parent + "/" + name
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pc, err := acquireClient(ctx, m.Config)
	if err != nil {
		return err
	}
	pc.touch()

	peer, err := resolveTargetPeer(ctx, pc, m.Config.RootFolderID)
	if err != nil {
		return err
	}

	_, err = pc.client.API().MessagesSendMessage(ctx, &tg.MessagesSendMessageRequest{
		Silent:   true,
		Peer:     peer,
		Message:  fmt.Sprintf("[FolderDir: %s]", fullPath),
		RandomID: randomInt64(),
	})
	if err != nil {
		logger.Errorf("[Telegram] CreateFolder: MessagesSendMessage failed: %v", err)
		return fmt.Errorf("failed to create Telegram virtual folder %q: %w", fullPath, err)
	}

	m.invalidateCache()
	return nil
}

func deletePeerMessages(ctx context.Context, api *tg.Client, peer tg.InputPeerClass, ids []int) error {
	if len(ids) == 0 {
		return nil
	}
	for i := 0; i < len(ids); i += 100 {
		end := i + 100
		if end > len(ids) {
			end = len(ids)
		}
		chunk := ids[i:end]
		if chPeer, ok := peer.(*tg.InputPeerChannel); ok {
			_, err := api.ChannelsDeleteMessages(ctx, &tg.ChannelsDeleteMessagesRequest{
				Channel: &tg.InputChannel{
					ChannelID:  chPeer.ChannelID,
					AccessHash: chPeer.AccessHash,
				},
				ID: chunk,
			})
			if err != nil {
				return err
			}
		} else {
			_, err := api.MessagesDeleteMessages(ctx, &tg.MessagesDeleteMessagesRequest{
				Revoke: true,
				ID:     chunk,
			})
			if err != nil {
				return err
			}
		}
	}
	return nil
}

// DeleteFile implements config.HostFileManager by deleting the underlying Telegram message.
func (m *TelegramManager) DeleteFile(fileID string) error {
	msgID, err := ParseMessageID(fileID)
	if err != nil {
		return err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pc, err := acquireClient(ctx, m.Config)
	if err != nil {
		return err
	}
	pc.touch()

	peer, err := resolveTargetPeer(ctx, pc, m.Config.RootFolderID)
	if err != nil {
		return err
	}

	if err := deletePeerMessages(ctx, pc.client.API(), peer, []int{msgID}); err != nil {
		logger.Errorf("[Telegram] DeleteFile(%d): failed: %v", msgID, err)
		return fmt.Errorf("failed to delete Telegram message %d: %w", msgID, err)
	}

	m.invalidateCache()
	return nil
}

// DeleteFolder implements config.HostFileManager by deleting all messages and folder markers inside folderID.
func (m *TelegramManager) DeleteFolder(folderID string) error {
	target := NormalizeFolderPath(folderID)
	if target == "" {
		return fmt.Errorf("cannot delete root Telegram folder")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pc, err := acquireClient(ctx, m.Config)
	if err != nil {
		return err
	}
	pc.touch()

	peer, err := resolveTargetPeer(ctx, pc, m.Config.RootFolderID)
	if err != nil {
		return err
	}

	prefix := target + "/"
	var toDelete []int
	offsetID := 0

	for batch := 0; batch < telegramMaxFolderScanBatch; batch++ {
		res, err := pc.client.API().MessagesGetHistory(ctx, &tg.MessagesGetHistoryRequest{
			Peer:     peer,
			OffsetID: offsetID,
			Limit:    telegramHistoryBatchSize,
		})
		if err != nil {
			return fmt.Errorf("failed to scan Telegram folder %q: %w", target, err)
		}
		rawMsgs := extractMessagesSlice(res)
		if len(rawMsgs) == 0 {
			break
		}
		minID := 0
		for _, raw := range rawMsgs {
			msg, ok := raw.(*tg.Message)
			if !ok || msg == nil {
				continue
			}
			if minID == 0 || msg.ID < minID {
				minID = msg.ID
			}
			msgFolder, _, folderDir := ParseMessageMeta(msg.Message)
			if folderDir == target || strings.HasPrefix(folderDir, prefix) ||
				msgFolder == target || strings.HasPrefix(msgFolder, prefix) {
				toDelete = append(toDelete, msg.ID)
			}
		}
		if len(rawMsgs) < telegramHistoryBatchSize || minID <= 1 {
			break
		}
		offsetID = minID
	}

	if err := deletePeerMessages(ctx, pc.client.API(), peer, toDelete); err != nil {
		return fmt.Errorf("failed to delete Telegram folder %q: %w", target, err)
	}

	m.invalidateCache()
	return nil
}

func fetchSingleMessage(ctx context.Context, api *tg.Client, peer tg.InputPeerClass, msgID int) (*tg.Message, error) {
	inputIDs := []tg.InputMessageClass{&tg.InputMessageID{ID: msgID}}
	var res tg.MessagesMessagesClass
	var err error
	if chPeer, ok := peer.(*tg.InputPeerChannel); ok {
		res, err = api.ChannelsGetMessages(ctx, &tg.ChannelsGetMessagesRequest{
			Channel: &tg.InputChannel{
				ChannelID:  chPeer.ChannelID,
				AccessHash: chPeer.AccessHash,
			},
			ID: inputIDs,
		})
	} else {
		res, err = api.MessagesGetMessages(ctx, inputIDs)
	}
	if err != nil {
		return nil, err
	}
	for _, raw := range extractMessagesSlice(res) {
		if msg, ok := raw.(*tg.Message); ok && msg != nil && msg.ID == msgID {
			return msg, nil
		}
	}
	return nil, fmt.Errorf("Telegram message %d not found", msgID)
}

// RenameFile implements config.HostFileManager by updating the [Name: ...] tag on the message caption.
func (m *TelegramManager) RenameFile(fileID string, newName string) error {
	msgID, err := ParseMessageID(fileID)
	if err != nil {
		return err
	}
	newName = strings.TrimSpace(newName)
	if newName == "" {
		return fmt.Errorf("new file name is required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pc, err := acquireClient(ctx, m.Config)
	if err != nil {
		return err
	}
	pc.touch()

	peer, err := resolveTargetPeer(ctx, pc, m.Config.RootFolderID)
	if err != nil {
		return err
	}

	msg, err := fetchSingleMessage(ctx, pc.client.API(), peer, msgID)
	if err != nil {
		return err
	}

	folder, _, _ := ParseMessageMeta(msg.Message)
	newCaption := BuildCaption(folder, newName)

	req := &tg.MessagesEditMessageRequest{
		Peer: peer,
		ID:   msgID,
	}
	req.SetMessage(newCaption)
	if _, err := pc.client.API().MessagesEditMessage(ctx, req); err != nil {
		return fmt.Errorf("failed to rename Telegram file (message %d): %w", msgID, err)
	}

	m.invalidateCache()
	return nil
}

// RenameFolder implements config.HostFileManager by updating folder tags across messages in that virtual folder.
func (m *TelegramManager) RenameFolder(folderID string, newName string) error {
	oldPath := NormalizeFolderPath(folderID)
	newName = strings.TrimSpace(strings.ReplaceAll(newName, "/", "-"))
	if oldPath == "" || newName == "" {
		return fmt.Errorf("valid folder path and new name are required")
	}

	parent := ""
	if idx := strings.LastIndex(oldPath, "/"); idx >= 0 {
		parent = oldPath[:idx]
	}
	newPath := newName
	if parent != "" {
		newPath = parent + "/" + newName
	}
	if newPath == oldPath {
		return nil
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pc, err := acquireClient(ctx, m.Config)
	if err != nil {
		return err
	}
	pc.touch()

	peer, err := resolveTargetPeer(ctx, pc, m.Config.RootFolderID)
	if err != nil {
		return err
	}

	oldPrefix := oldPath + "/"
	offsetID := 0

	for batch := 0; batch < telegramMaxFolderScanBatch; batch++ {
		res, err := pc.client.API().MessagesGetHistory(ctx, &tg.MessagesGetHistoryRequest{
			Peer:     peer,
			OffsetID: offsetID,
			Limit:    telegramHistoryBatchSize,
		})
		if err != nil {
			return fmt.Errorf("failed to scan Telegram folder %q for rename: %w", oldPath, err)
		}
		rawMsgs := extractMessagesSlice(res)
		if len(rawMsgs) == 0 {
			break
		}
		minID := 0
		for _, raw := range rawMsgs {
			msg, ok := raw.(*tg.Message)
			if !ok || msg == nil {
				continue
			}
			if minID == 0 || msg.ID < minID {
				minID = msg.ID
			}
			msgFolder, customName, folderDir := ParseMessageMeta(msg.Message)
			var updatedCaption string
			if folderDir == oldPath {
				updatedCaption = fmt.Sprintf("[FolderDir: %s]", newPath)
			} else if strings.HasPrefix(folderDir, oldPrefix) {
				updatedCaption = fmt.Sprintf("[FolderDir: %s]", newPath+strings.TrimPrefix(folderDir, oldPath))
			} else if msgFolder == oldPath {
				updatedCaption = BuildCaption(newPath, customName)
			} else if strings.HasPrefix(msgFolder, oldPrefix) {
				updatedCaption = BuildCaption(newPath+strings.TrimPrefix(msgFolder, oldPath), customName)
			}
			if updatedCaption != "" {
				editReq := &tg.MessagesEditMessageRequest{
					Peer: peer,
					ID:   msg.ID,
				}
				editReq.SetMessage(updatedCaption)
				if _, editErr := pc.client.API().MessagesEditMessage(ctx, editReq); editErr != nil {
					logger.Warnf("[Telegram] RenameFolder: failed editing message %d: %v", msg.ID, editErr)
				}
			}
		}
		if len(rawMsgs) < telegramHistoryBatchSize || minID <= 1 {
			break
		}
		offsetID = minID
	}

	m.invalidateCache()
	return nil
}

type tgUploadProgress struct {
	mu         sync.Mutex
	startTime  time.Time
	lastReport time.Time
	totalSize  int64
	fn         config.HostUploadProgressFunc
}

func (p *tgUploadProgress) Chunk(_ context.Context, state uploader.ProgressState) error {
	if p == nil || p.fn == nil {
		return nil
	}
	p.mu.Lock()
	defer p.mu.Unlock()

	now := time.Now()
	total := p.totalSize
	if state.Total > 0 {
		total = state.Total
	}
	done := state.Uploaded
	if total > 0 && done > total {
		done = total
	}
	if total > 0 && done < total && now.Sub(p.lastReport) < 150*time.Millisecond {
		return nil
	}
	p.lastReport = now

	elapsed := now.Sub(p.startTime).Seconds()
	speed := 0.0
	if elapsed > 0 {
		speed = float64(done) / elapsed
	}
	pct := 0.0
	if total > 0 {
		pct = (float64(done) / float64(total)) * 100.0
		if pct > 100 {
			pct = 100
		}
	}
	p.fn(done, total, speed, pct)
	return nil
}

func buildVideoAttribute(meta *videoMetadata) *tg.DocumentAttributeVideo {
	attr := &tg.DocumentAttributeVideo{
		SupportsStreaming: true,
	}
	if meta != nil {
		attr.Duration = meta.Duration
		attr.W = meta.Width
		attr.H = meta.Height
	}
	return attr
}

func buildDocumentAttributes(fileName string, meta *videoMetadata) ([]tg.DocumentAttributeClass, string) {
	ext := strings.ToLower(filepath.Ext(fileName))
	mimeType := mime.TypeByExtension(ext)
	if mimeType == "" {
		mimeType = "application/octet-stream"
	}
	attrs := []tg.DocumentAttributeClass{&tg.DocumentAttributeFilename{FileName: fileName}}
	if isVideoFile(fileName) {
		attrs = append(attrs, buildVideoAttribute(meta))
		mimeType = videoMimeType(fileName)
		return attrs, mimeType
	}
	switch ext {
	case ".mp3", ".m4a", ".flac", ".ogg", ".wav", ".aac", ".opus":
		attrs = append(attrs, &tg.DocumentAttributeAudio{
			Title: strings.TrimSuffix(fileName, filepath.Ext(fileName)),
		})
	}
	return attrs, mimeType
}

func extractSentMessageID(updates tg.UpdatesClass) int {
	switch u := updates.(type) {
	case *tg.UpdateShortSentMessage:
		return u.ID
	case *tg.Updates:
		for _, upd := range u.Updates {
			switch inner := upd.(type) {
			case *tg.UpdateMessageID:
				return inner.ID
			case *tg.UpdateNewMessage:
				if msg, ok := inner.Message.(*tg.Message); ok {
					return msg.ID
				}
			case *tg.UpdateNewChannelMessage:
				if msg, ok := inner.Message.(*tg.Message); ok {
					return msg.ID
				}
			}
		}
	case *tg.UpdatesCombined:
		for _, upd := range u.Updates {
			switch inner := upd.(type) {
			case *tg.UpdateMessageID:
				return inner.ID
			case *tg.UpdateNewMessage:
				if msg, ok := inner.Message.(*tg.Message); ok {
					return msg.ID
				}
			case *tg.UpdateNewChannelMessage:
				if msg, ok := inner.Message.(*tg.Message); ok {
					return msg.ID
				}
			}
		}
	}
	return 0
}

func uploadThumbBytes(ctx context.Context, pc *pooledClient, thumbBytes []byte) tg.InputFileClass {
	if len(thumbBytes) == 0 || pc == nil || pc.client == nil {
		return nil
	}
	thumbFile, err := pc.client.Uploader().FromBytes(ctx, "thumb.jpg", thumbBytes)
	if err != nil {
		logger.Warnf("[Telegram] uploadThumbBytes: failed uploading thumbnail: %v", err)
		return nil
	}
	return thumbFile
}

func buildUploadResultMap(fileName string, fileSize int64, targetFolder, chat string, msgID int) map[string]any {
	idStr := strconv.Itoa(msgID)
	return map[string]any{
		"status":     200,
		"msg":        "OK",
		"id":         idStr,
		"file_code":  idStr,
		"message_id": msgID,
		"name":       fileName,
		"size":       fileSize,
		"folder_id":  targetFolder,
		"chat":       chat,
	}
}

func (m *TelegramManager) sendUploadedDocument(
	ctx context.Context, pc *pooledClient, inputFile tg.InputFileClass,
	fileName string, fileSize int64, folderID string, meta *videoMetadata,
) (map[string]any, error) {
	peer, err := resolveTargetPeer(ctx, pc, m.Config.RootFolderID)
	if err != nil {
		return nil, err
	}
	attrs, mimeType := buildDocumentAttributes(fileName, meta)
	targetFolder := NormalizeFolderPath(folderID)
	media := &tg.InputMediaUploadedDocument{
		File: inputFile, MimeType: mimeType, Attributes: attrs, ForceFile: false,
	}
	if meta != nil && len(meta.ThumbBytes) > 0 {
		if thumbFile := uploadThumbBytes(ctx, pc, meta.ThumbBytes); thumbFile != nil {
			media.SetThumb(thumbFile)
		}
	}
	updates, err := pc.client.API().MessagesSendMedia(ctx, &tg.MessagesSendMediaRequest{
		Silent: true, Peer: peer, Media: media, Message: BuildUploadCaption(targetFolder, fileName), RandomID: randomInt64(),
	})
	if err != nil {
		logger.Errorf("[Telegram] sendUploadedDocument(%s): MessagesSendMedia failed: %v", fileName, err)
		return nil, fmt.Errorf("failed to finalize Telegram upload for %q: %w", fileName, err)
	}
	m.invalidateCache()
	return buildUploadResultMap(fileName, fileSize, targetFolder, ParsePeerSelector(m.Config.RootFolderID), extractSentMessageID(updates)), nil
}

// UploadFile implements config.HostFileManager for in-memory byte uploads.
func (m *TelegramManager) UploadFile(filename string, file []byte) (any, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	pc, err := acquireClient(ctx, m.Config)
	if err != nil {
		return nil, err
	}
	pc.touch()

	up := pc.client.Uploader().
		WithPartSize(telegramUploadPartSize).
		WithThreads(telegramUploadThreads)

	inputFile, err := up.FromBytes(ctx, filename, file)
	if err != nil {
		return nil, fmt.Errorf("Telegram upload failed for %q: %w", filename, err)
	}
	return m.sendUploadedDocument(ctx, pc, inputFile, filename, int64(len(file)), "", nil)
}

// UploadFileFromFile implements config.HostFileManager.
func (m *TelegramManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return m.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

func validateLocalUploadFile(filePath string) (os.FileInfo, error) {
	info, err := os.Stat(filePath)
	if err != nil {
		return nil, fmt.Errorf("failed to stat local file %q: %w", filePath, err)
	}
	if info.Size() <= 0 {
		return nil, fmt.Errorf("Telegram does not allow uploading 0-byte empty files (%q)", filepath.Base(filePath))
	}
	if info.Size() > telegramMaxFileSizePremium {
		return nil, fmt.Errorf("file %q (%d bytes) exceeds Telegram's 4 GB maximum per-file limit", filepath.Base(filePath), info.Size())
	}
	return info, nil
}

func reportFinalUploadProgress(total int64, start time.Time, fn config.HostUploadProgressFunc) {
	if fn == nil || total <= 0 {
		return
	}
	elapsed := time.Since(start).Seconds()
	speed := 0.0
	if elapsed > 0 {
		speed = float64(total) / elapsed
	}
	fn(total, total, speed, 100.0)
}

func newTrackedUploader(pc *pooledClient, totalSize int64, fn config.HostUploadProgressFunc) (*uploader.Uploader, time.Time) {
	start := time.Now()
	prog := &tgUploadProgress{startTime: start, totalSize: totalSize, fn: fn}
	up := pc.client.Uploader().WithPartSize(telegramUploadPartSize).WithThreads(telegramUploadThreads).WithProgress(prog)
	return up, start
}

func isInternalCancel(ctx context.Context, err error) bool {
	return err != nil && ctx.Err() == nil && errors.Is(err, context.Canceled)
}

func handleTelegramTransferError(ctx context.Context, cfg config.UploadConfig, op string, err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(ctx.Err(), context.Canceled) {
		logger.Infof("[Telegram] %s canceled by user", op)
		return context.Canceled
	}
	if isInternalCancel(ctx, err) {
		InvalidateClient(cfg)
		logger.Errorf("[Telegram] %s interrupted: MTProto connection closed unexpectedly (not canceled by user)", op)
		return fmt.Errorf("Telegram connection interrupted during %s (not canceled by user); please retry", op)
	}
	logger.Errorf("[Telegram] %s failed: %v", op, err)
	return fmt.Errorf("Telegram MTProto %s failed: %w", op, err)
}

func (m *TelegramManager) uploadLocalFileAttempt(
	ctx context.Context, filePath, folderID string, size int64, meta *videoMetadata, progressFn config.HostUploadProgressFunc,
) (any, error) {
	pc, release, err := acquireClientLease(ctx, m.Config)
	if err != nil {
		return nil, err
	}
	defer release()
	up, start := newTrackedUploader(pc, size, progressFn)
	inputFile, err := up.FromPath(ctx, filePath)
	if err != nil {
		return nil, err
	}
	res, err := m.sendUploadedDocument(ctx, pc, inputFile, filepath.Base(filePath), size, folderID, meta)
	if err != nil {
		return nil, err
	}
	reportFinalUploadProgress(size, start, progressFn)
	return res, nil
}

// UploadFileFromFileWithContext implements config.HostUploader using parallel MTProto chunk uploads.
func (m *TelegramManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	info, err := validateLocalUploadFile(filePath)
	if err != nil {
		return nil, err
	}
	meta := extractVideoMetadata(ctx, filePath)
	res, err := m.uploadLocalFileAttempt(ctx, filePath, folderID, info.Size(), meta, progressFn)
	if isInternalCancel(ctx, err) {
		InvalidateClient(m.Config)
		logger.Warnf("[Telegram] Upload connection interrupted for %s; retrying once on fresh session...", filepath.Base(filePath))
		res, err = m.uploadLocalFileAttempt(ctx, filePath, folderID, info.Size(), meta, progressFn)
	}
	if err != nil {
		return nil, handleTelegramTransferError(ctx, m.Config, "upload", err)
	}
	return res, nil
}

func uploadStreamInputFile(ctx context.Context, up *uploader.Uploader, r io.Reader, fileName string, fileSize int64) (tg.InputFileClass, error) {
	if fileSize > 0 {
		return up.Upload(ctx, uploader.NewUpload(fileName, r, fileSize))
	}
	return up.FromReader(ctx, fileName, r)
}

// UploadStreamWithContext streams bytes directly into Telegram MTProto without local disk buffering.
func (m *TelegramManager) UploadStreamWithContext(ctx context.Context, r io.Reader, fileName string, fileSize int64, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	if fileSize > telegramMaxFileSizePremium {
		return nil, fmt.Errorf("stream %q (%d bytes) exceeds Telegram's 4 GB maximum per-file limit", fileName, fileSize)
	}
	pc, release, err := acquireClientLease(ctx, m.Config)
	if err != nil {
		return nil, err
	}
	defer release()
	up, start := newTrackedUploader(pc, fileSize, progressFn)
	inputFile, err := uploadStreamInputFile(ctx, up, r, fileName, fileSize)
	if err != nil {
		return nil, handleTelegramTransferError(ctx, m.Config, "stream upload", err)
	}
	res, err := m.sendUploadedDocument(ctx, pc, inputFile, fileName, fileSize, folderID, nil)
	if err != nil {
		return nil, handleTelegramTransferError(ctx, m.Config, "stream upload", err)
	}
	reportFinalUploadProgress(fileSize, start, progressFn)
	return res, nil
}

func resolveMessageDownloadTarget(ctx context.Context, pc *pooledClient, targetChat string, fileID string) (tg.InputFileLocationClass, int64, string, error) {
	msgID, err := ParseMessageID(fileID)
	if err != nil {
		return nil, 0, "", err
	}
	peer, err := resolveTargetPeer(ctx, pc, targetChat)
	if err != nil {
		return nil, 0, "", err
	}
	msg, err := fetchSingleMessage(ctx, pc.client.API(), peer, msgID)
	if err != nil {
		return nil, 0, "", err
	}
	if msg.Media == nil {
		return nil, 0, "", fmt.Errorf("Telegram message %d has no downloadable media", msgID)
	}

	_, customName, _ := ParseMessageMeta(msg.Message)

	switch med := msg.Media.(type) {
	case *tg.MessageMediaDocument:
		doc, ok := med.Document.(*tg.Document)
		if !ok || doc == nil {
			return nil, 0, "", fmt.Errorf("Telegram message %d document is empty", msgID)
		}
		fileName := customName
		if fileName == "" {
			for _, attr := range doc.Attributes {
				if fn, ok := attr.(*tg.DocumentAttributeFilename); ok && strings.TrimSpace(fn.FileName) != "" {
					fileName = strings.TrimSpace(fn.FileName)
					break
				}
			}
		}
		if fileName == "" {
			fileName = fmt.Sprintf("telegram_%d.bin", msgID)
		}
		loc := &tg.InputDocumentFileLocation{
			ID:            doc.ID,
			AccessHash:    doc.AccessHash,
			FileReference: doc.FileReference,
		}
		return loc, doc.Size, fileName, nil

	case *tg.MessageMediaPhoto:
		photo, ok := med.Photo.(*tg.Photo)
		if !ok || photo == nil {
			return nil, 0, "", fmt.Errorf("Telegram message %d photo is empty", msgID)
		}
		bestType := ""
		var bestSize int64
		for _, sz := range photo.Sizes {
			switch s := sz.(type) {
			case *tg.PhotoSize:
				if int64(s.Size) >= bestSize {
					bestSize = int64(s.Size)
					bestType = s.Type
				}
			case *tg.PhotoSizeProgressive:
				for _, b := range s.Sizes {
					if int64(b) >= bestSize {
						bestSize = int64(b)
						bestType = s.Type
					}
				}
			}
		}
		if bestType == "" {
			return nil, 0, "", fmt.Errorf("Telegram message %d has no downloadable photo size", msgID)
		}
		fileName := customName
		if fileName == "" {
			fileName = fmt.Sprintf("photo_%d.jpg", msgID)
		}
		loc := &tg.InputPhotoFileLocation{
			ID:            photo.ID,
			AccessHash:    photo.AccessHash,
			FileReference: photo.FileReference,
			ThumbSize:     bestType,
		}
		return loc, bestSize, fileName, nil
	}

	return nil, 0, "", fmt.Errorf("Telegram message %d contains unsupported media type", msgID)
}

func buildDownloadProgressCb(totalSize int64, startTime time.Time, fn config.HostUploadProgressFunc) func(done, total int64) {
	lastReport := time.Now()
	return func(done, total int64) {
		now := time.Now()
		t := total
		if t <= 0 {
			t = totalSize
		}
		if t > 0 && done < t && now.Sub(lastReport) < 150*time.Millisecond {
			return
		}
		lastReport = now
		speed := 0.0
		if elapsed := now.Sub(startTime).Seconds(); elapsed > 0 {
			speed = float64(done) / elapsed
		}
		pct := 0.0
		if t > 0 {
			pct = (float64(done) / float64(t)) * 100.0
			if pct > 100 {
				pct = 100
			}
		}
		fn(done, t, speed, pct)
	}
}

// DownloadFileToPath downloads a Telegram media message to dstPath with parallel MTProto chunks.
func (m *TelegramManager) DownloadFileToPath(ctx context.Context, fileID string, dstPath string, progressFn config.HostUploadProgressFunc) error {
	pc, release, err := acquireClientLease(ctx, m.Config)
	if err != nil {
		return err
	}
	defer release()
	loc, totalSize, _, err := resolveMessageDownloadTarget(ctx, pc, m.Config.RootFolderID, fileID)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(dstPath), 0o755); err != nil {
		return err
	}
	f, err := os.Create(dstPath)
	if err != nil {
		return err
	}
	startTime := time.Now()
	builder := pc.client.Download(loc).WithThreads(telegramDownloadThreads)
	if totalSize > 0 {
		builder = builder.WithSize(totalSize)
	}
	if progressFn != nil {
		builder = builder.WithProgress(buildDownloadProgressCb(totalSize, startTime, progressFn))
	}
	_, dlErr := builder.Parallel(ctx, f)
	closeErr := f.Close()
	if dlErr != nil {
		_ = os.Remove(dstPath)
		return handleTelegramTransferError(ctx, m.Config, "download", dlErr)
	}
	if closeErr != nil {
		_ = os.Remove(dstPath)
		return closeErr
	}
	reportFinalUploadProgress(totalSize, startTime, progressFn)
	return nil
}

// OpenDownloadStream opens a streaming io.ReadCloser for a Telegram media message (zero-disk cross-cloud bridge).
func (m *TelegramManager) OpenDownloadStream(ctx context.Context, fileID string) (io.ReadCloser, int64, error) {
	pc, release, err := acquireClientLease(ctx, m.Config)
	if err != nil {
		return nil, -1, err
	}
	loc, totalSize, _, err := resolveMessageDownloadTarget(ctx, pc, m.Config.RootFolderID, fileID)
	if err != nil {
		release()
		return nil, -1, err
	}
	pr, pw := io.Pipe()
	go func() {
		defer release()
		builder := pc.client.Download(loc).WithThreads(telegramDownloadThreads)
		if totalSize > 0 {
			builder = builder.WithSize(totalSize)
		}
		if _, dlErr := builder.Stream(ctx, pw); dlErr != nil {
			_ = pw.CloseWithError(handleTelegramTransferError(ctx, m.Config, "stream download", dlErr))
			return
		}
		_ = pw.Close()
	}()
	return pr, totalSize, nil
}
