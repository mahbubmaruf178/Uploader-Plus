package api

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/internal/notifications"
	"uploaderplus/pkg/driver/pikpak"
	"uploaderplus/pkg/driver/protondrive"
	"uploaderplus/pkg/driver/telegram"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

// InitHostRoutes registers host control and API WebSocket routes.
func InitHostRoutes(router *sockr.Router) {
	loadPersistedHostUploads()

	router.On("test", handleTest)
	router.On("dashboard/stats", handleDashboardStats)
	router.On("system/telemetry", handleSystemTelemetry)
	router.On("host/providers", handleListProviders)
	router.On("host/quota", handleHostQuota)
	router.On("host/read", handleReadHost)
	router.On("host/get-all-config", handleReadHost)
	router.On("host/export-config", handleExportHostConfig)
	router.On("host/import-config", handleImportHostConfig)
	router.On("host/add", handleAddHost)
	router.On("host/update", handleUpdateHost)
	router.On("host/delete", handleDeleteHost)

	// Dynamically register file browser and CRUD routes for every registered host driver.
	for _, drv := range host_regiester.ListDrivers() {
		id := drv.Name
		router.On("host/"+id+"-files", func(c *sockr.Ctx) { execListFiles(c, id) })
		router.On("host/"+id+"-createfolder", func(c *sockr.Ctx) { execCreateFolder(c, id) })
		router.On("host/"+id+"-deletefile", func(c *sockr.Ctx) { execDeleteFile(c, id) })
		router.On("host/"+id+"-deletefolder", func(c *sockr.Ctx) { execDeleteFolder(c, id) })
	}

	// OAuth 2.0 browser-callback flows for OAuth-enabled cloud drives.
	router.On("host/google_drive-oauth-start", handleGoogleDriveOAuthStart)
	router.On("host/google_drive-oauth-status", handleGoogleDriveOAuthStatus)
	router.On("host/google_drive-oauth-exchange", handleGoogleDriveOAuthExchange)
	router.On("host/google_drive-oauth-stop", handleGoogleDriveOAuthStop)
	router.On("host/onedrive-oauth-start", handleOneDriveOAuthStart)
	router.On("host/onedrive-oauth-status", handleOneDriveOAuthStatus)
	router.On("host/onedrive-oauth-exchange", handleOneDriveOAuthExchange)
	router.On("host/onedrive-oauth-stop", handleOneDriveOAuthStop)
	router.On("host/dropbox-oauth-start", handleDropboxOAuthStart)
	router.On("host/dropbox-oauth-status", handleDropboxOAuthStatus)
	router.On("host/dropbox-oauth-exchange", handleDropboxOAuthExchange)
	router.On("host/dropbox-oauth-stop", handleDropboxOAuthStop)
	router.On("host/pcloud-oauth-start", handlePCloudOAuthStart)
	router.On("host/pcloud-oauth-status", handlePCloudOAuthStatus)
	router.On("host/pcloud-oauth-exchange", handlePCloudOAuthExchange)
	router.On("host/pcloud-oauth-stop", handlePCloudOAuthStop)

	// Telegram MTProto interactive authentication & chat picker routes.
	router.On("host/telegram-send-code", handleTelegramSendCode)
	router.On("host/telegram-verify-code", handleTelegramVerifyCode)
	router.On("host/telegram-verify-2fa", handleTelegramVerify2FA)
	router.On("host/telegram-cancel-auth", handleTelegramCancelAuth)
	router.On("host/telegram-auth-status", handleTelegramAuthStatus)
	router.On("host/telegram-list-chats", handleTelegramListChats)
	router.On("host/telegram-logout", handleTelegramLogout)

	router.On("host/createfolder", handleHostCreateFolder)
	router.On("host/deletefile", handleHostDeleteFile)
	router.On("host/deletefolder", handleHostDeleteFolder)
	router.On("host/renamefile", handleHostRenameFile)
	router.On("host/renamefolder", handleHostRenameFolder)
	router.On("host/copyfile", handleHostCopyFile)
	router.On("host/copyfolder", handleHostCopyFolder)
	router.On("host/copyfolder-cancel", handleHostCopyFolderCancel)
	router.On("host/download-to-local", handleHostDownloadToLocal)

	router.On("host/local-files", handleLocalFiles)
	router.On("host/upload", handleHostUpload)
	router.On("host/url-upload", handleHostURLUpload)
	router.On("host/upload-cancel", handleHostUploadCancel)
	router.On("host/upload-delete", handleHostUploadDelete)
	router.On("host/upload-clear", handleHostUploadClear)
	router.On("host/upload-list", handleHostUploadList)
	router.On("upload/list", handleUnifiedUploadList)
	router.On("upload/set-limits", handleUploadSetLimits)
	router.On("upload/check-link", handleUploadCheckLink)
	router.On("upload/check-links-batch", handleUploadCheckLinksBatch)
}

func handleTest(c *sockr.Ctx) {
	time.Sleep(100 * time.Millisecond)

	settings, err := config.GetAppConfig()
	var configData any
	if err != nil {
		logger.Errorf("[Host] handleTest error: %v", err)
		configData = map[string]string{"error": err.Error()}
	} else if settings != nil {
		configData = sanitizeSettingsForUI(*settings)
	}

	c.Write(sockr.Msg{
		"status":    "ok",
		"message":   "Host environment test passed successfully",
		"timestamp": time.Now().Format("2006-01-02 15:04:05.000"),
		"config":    configData,
	})
}

func handleReadHost(c *sockr.Ctx) {
	hosts, err := config.GetAllHostConfig()
	if err != nil {
		logger.Errorf("[Host] handleReadHost: config.GetAllHostConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status":  "ok",
		"host":    hosts,
		"hosts":   hosts,
		"message": "Host read successfully",
	})
}

func parseUploadConfigFromPayload(c *sockr.Ctx) host_regiester.UploadConfig {
	return host_regiester.UploadConfig{
		Title:        sockr.PayloadAs[string](c.Payload, "title"),
		APIKey:       sockr.PayloadAs[string](c.Payload, "api_key"),
		Username:     sockr.PayloadAs[string](c.Payload, "username"),
		Pass:         sockr.PayloadAs[string](c.Payload, "pass"),
		RefreshToken: sockr.PayloadAs[string](c.Payload, "refresh_token"),
		ClientID:     sockr.PayloadAs[string](c.Payload, "client_id"),
		ClientSecret: sockr.PayloadAs[string](c.Payload, "client_secret"),
		RootFolderID: sockr.PayloadAs[string](c.Payload, "root_folder_id"),
		Cookie:       sockr.PayloadAs[string](c.Payload, "cookie"),
		ShareID:      sockr.PayloadAs[string](c.Payload, "share_id"),
		SharePwd:     sockr.PayloadAs[string](c.Payload, "share_pwd"),
		DeviceID:     sockr.PayloadAs[string](c.Payload, "device_id"),
		TwoFA:        sockr.PayloadAs[string](c.Payload, "two_fa"),
		Email:        sockr.PayloadAs[string](c.Payload, "email"),
		Host:         sockr.PayloadAs[string](c.Payload, "host"),
		Port:         int(sockr.PayloadInt64(c.Payload, "port")),
		Secure:       sockr.PayloadAs[bool](c.Payload, "secure"),
	}
}

func handleAddHost(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	uploadConfig := parseUploadConfigFromPayload(c)

	if hostname == "" || uploadConfig.Title == "" {
		c.Write(sockr.Msg{"status": "error", "message": "hostname and title are required"})
		return
	}

	if err := host_regiester.AddHostConfig(hostname, uploadConfig); err != nil {
		logger.Errorf("[Host] handleAddHost: host_regiester.AddHostConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if strings.EqualFold(hostname, "pikpak") || strings.EqualFold(hostname, "pikpak_share") {
		pikpak.InvalidateSessionCache()
	}
	if strings.EqualFold(hostname, "telegram") || strings.EqualFold(hostname, "tg") {
		telegram.InvalidateAllClients()
	}
	if strings.EqualFold(hostname, "protondrive") || strings.EqualFold(hostname, "proton") || strings.EqualFold(hostname, "proton_drive") {
		protondrive.InvalidateClientCache(true)
	}

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeveritySuccess,
		Title:       "Host Account Added",
		Message:     fmt.Sprintf("Added %s account %q.", hostname, uploadConfig.Title),
		Host:        hostname,
		ActionLabel: "Open Host Manager",
		ActionHref:  "/host",
		Metadata: map[string]any{
			"resource": "host",
			"action":   "add",
			"hostname": hostname,
			"title":    uploadConfig.Title,
		},
	})

	c.Write(sockr.Msg{"status": "ok", "message": "Host configuration added successfully"})
}

func handleUpdateHost(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	oldTitle := sockr.PayloadAs[string](c.Payload, "oldTitle")
	uploadConfig := parseUploadConfigFromPayload(c)

	if hostname == "" || oldTitle == "" || uploadConfig.Title == "" {
		c.Write(sockr.Msg{"status": "error", "message": "hostname, oldTitle, and title are required"})
		return
	}

	if err := host_regiester.UpdateHostConfig(hostname, oldTitle, uploadConfig); err != nil {
		logger.Errorf("[Host] handleUpdateHost: host_regiester.UpdateHostConfig failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if strings.EqualFold(hostname, "pikpak") || strings.EqualFold(hostname, "pikpak_share") {
		pikpak.InvalidateSessionCache()
	}
	if strings.EqualFold(hostname, "telegram") || strings.EqualFold(hostname, "tg") {
		telegram.InvalidateAllClients()
	}
	if strings.EqualFold(hostname, "protondrive") || strings.EqualFold(hostname, "proton") || strings.EqualFold(hostname, "proton_drive") {
		protondrive.InvalidateClientCache(true)
	}

	msg := fmt.Sprintf("Updated %s account %q.", hostname, uploadConfig.Title)
	if oldTitle != uploadConfig.Title {
		msg = fmt.Sprintf("Updated %s account %q → %q.", hostname, oldTitle, uploadConfig.Title)
	}
	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeverityInfo,
		Title:       "Host Account Updated",
		Message:     msg,
		Host:        hostname,
		ActionLabel: "Open Host Manager",
		ActionHref:  "/host",
		Metadata: map[string]any{
			"resource":  "host",
			"action":    "edit",
			"hostname":  hostname,
			"old_title": oldTitle,
			"title":     uploadConfig.Title,
		},
	})

	c.Write(sockr.Msg{"status": "ok", "message": "Host configuration updated successfully"})
}

func handleDeleteHost(c *sockr.Ctx) {
	hostname := sockr.PayloadAs[string](c.Payload, "hostname")
	title := sockr.PayloadAs[string](c.Payload, "title")

	if hostname == "" || title == "" {
		c.Write(sockr.Msg{"status": "error", "message": "hostname and title are required"})
		return
	}

	if err := host_regiester.DeleteHostConfig(hostname, title); err != nil {
		logger.Audit("CONFIG", "delete_host_failed", fmt.Sprintf("Failed to delete host config: hostname=%s, title=%s, error=%v", hostname, title, err))
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	if strings.EqualFold(hostname, "pikpak") || strings.EqualFold(hostname, "pikpak_share") {
		pikpak.InvalidateSessionCache()
	}
	if strings.EqualFold(hostname, "telegram") || strings.EqualFold(hostname, "tg") {
		telegram.InvalidateAllClients()
	}
	if strings.EqualFold(hostname, "protondrive") || strings.EqualFold(hostname, "proton") || strings.EqualFold(hostname, "proton_drive") {
		protondrive.InvalidateClientCache(true)
	}

	logger.Audit("CONFIG", "delete_host_success", fmt.Sprintf("Deleted host account: hostname=%s, title=%s", hostname, title))
	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeverityWarning,
		Title:       "Host Account Deleted",
		Message:     fmt.Sprintf("Deleted %s account %q.", hostname, title),
		Host:        hostname,
		ActionLabel: "Open Host Manager",
		ActionHref:  "/host",
		Metadata: map[string]any{
			"resource": "host",
			"action":   "delete",
			"hostname": hostname,
			"title":    title,
		},
	})
	c.Write(sockr.Msg{"status": "ok", "message": "Host configuration deleted successfully"})
}

func handleLocalFiles(c *sockr.Ctx) {
	primaryDir := config.GetDownloadDir()
	searchDirs := []string{primaryDir}
	if absLegacy, err := filepath.Abs("./downloads"); err == nil && !strings.EqualFold(filepath.Clean(absLegacy), filepath.Clean(primaryDir)) {
		searchDirs = append(searchDirs, "./downloads")
	}

	var filesList []map[string]any
	seen := make(map[string]bool)

	for _, dir := range searchDirs {
		_ = filepath.Walk(dir, func(path string, info os.FileInfo, err error) error {
			if err != nil || info == nil || info.IsDir() {
				return nil
			}
			ext := strings.ToLower(filepath.Ext(path))
			if ext == ".mp4" || ext == ".mkv" || ext == ".avi" || ext == ".mov" || ext == ".wmv" || ext == ".flv" || ext == ".webm" {
				cleanPath := filepath.ToSlash(path)
				key := strings.ToLower(cleanPath)
				if seen[key] {
					return nil
				}
				seen[key] = true
				filesList = append(filesList, map[string]any{
					"name": info.Name(),
					"path": cleanPath,
					"size": info.Size(),
				})
			}
			return nil
		})
	}

	c.Write(sockr.Msg{
		"status": "ok",
		"files":  filesList,
	})
}
