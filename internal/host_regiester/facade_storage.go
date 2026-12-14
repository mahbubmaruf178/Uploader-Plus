package host_regiester

import (
	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
	"uploaderplus/pkg/driver/cloudinary"
	"uploaderplus/pkg/driver/dropbox"
	"uploaderplus/pkg/driver/ftp"
	googledrive "uploaderplus/pkg/driver/google_drive"
	"uploaderplus/pkg/driver/mega"
	"uploaderplus/pkg/driver/netstorage"
	"uploaderplus/pkg/driver/onedrive"
	"uploaderplus/pkg/driver/pcloud"
	"uploaderplus/pkg/driver/pikpak"
	"uploaderplus/pkg/driver/protondrive"
	"uploaderplus/pkg/driver/s3"
	"uploaderplus/pkg/driver/storj"
	"uploaderplus/pkg/driver/telegram"
	"uploaderplus/pkg/driver/terabox"
)

// --- Google Drive ---
type GoogleDriveFolder = googledrive.GoogleDriveFolder
type GoogleDriveFile = googledrive.GoogleDriveFile
type GoogleDriveListResponse = googledrive.GoogleDriveListResponse
type GoogleDriveManager = googledrive.GoogleDriveManager

func NewGoogleDriveManager(cfg UploadConfig) *googledrive.GoogleDriveManager {
	return googledrive.NewGoogleDriveManager(cfg)
}

func GetGoogleDriveFiles(cfg UploadConfig, folderID string, noCache ...bool) (*googledrive.GoogleDriveListResponse, error) {
	return googledrive.GetGoogleDriveFiles(cfg, folderID, noCache...)
}

// --- OneDrive ---
type OneDriveManager = onedrive.OneDriveManager

func NewOneDriveManager(cfg UploadConfig) *onedrive.OneDriveManager {
	return onedrive.NewOneDriveManager(cfg)
}

func GetOneDriveFiles(cfg UploadConfig, folderID string, noCache ...bool) (*onedrive.OneDriveListResponse, error) {
	return onedrive.GetOneDriveFiles(cfg, folderID, noCache...)
}

// --- Dropbox ---
type DropboxManager = dropbox.DropboxManager

func NewDropboxManager(cfg *UploadConfig) *dropbox.DropboxManager {
	return dropbox.NewDropboxManager(cfg)
}

func GetDropboxFilesWithCache(cfg *UploadConfig, folderID string, noCache ...bool) (any, error) {
	return dropbox.GetDropboxFilesWithCache(cfg, folderID, noCache...)
}

// --- Cloudflare R2 ---
type CloudflareR2Manager = cloudflarer2.CloudflareR2Manager

func NewCloudflareR2Manager(cfg *UploadConfig) *cloudflarer2.CloudflareR2Manager {
	return cloudflarer2.NewCloudflareR2Manager(cfg)
}

func GetCloudflareR2FilesWithCache(cfg *UploadConfig, folderID string, noCache ...bool) (any, error) {
	return cloudflarer2.GetCloudflareR2FilesWithCache(cfg, folderID, noCache...)
}

// --- S3 ---
type S3Manager = s3.S3Manager

func NewS3Manager(cfg *UploadConfig) *s3.S3Manager {
	return s3.NewS3Manager(cfg)
}

func GetS3Files(cfg *UploadConfig, folderID string, noCache ...bool) (any, error) {
	return s3.GetS3Files(cfg, folderID, noCache...)
}

// --- Storj ---
type StorjManager = storj.StorjManager

func NewStorjManager(cfg *UploadConfig) *storj.StorjManager {
	return storj.NewStorjManager(cfg)
}

func GetStorjFiles(cfg *UploadConfig, folderID string, noCache ...bool) (any, error) {
	return storj.GetStorjFiles(cfg, folderID, noCache...)
}

// --- NetStorage ---
type NetStorageManager = netstorage.NetStorageManager
type NetStorageFolder = netstorage.NetStorageFolder
type NetStorageFile = netstorage.NetStorageFile
type NetStorageListResponse = netstorage.NetStorageListResponse

func NewNetStorageManager(cfg *UploadConfig) *netstorage.NetStorageManager {
	return netstorage.NewNetStorageManager(cfg)
}

func GetNetStorageFiles(cfg *UploadConfig, folderID string, noCache ...bool) (*netstorage.NetStorageListResponse, error) {
	return netstorage.GetNetStorageFiles(cfg, folderID, noCache...)
}

// --- Cloudinary ---
type CloudinaryManager = cloudinary.CloudinaryManager
type CloudinaryFolder = cloudinary.CloudinaryFolder
type CloudinaryFile = cloudinary.CloudinaryFile
type CloudinaryListResponse = cloudinary.CloudinaryListResponse

func NewCloudinaryManager(cfg *UploadConfig) *cloudinary.CloudinaryManager {
	return cloudinary.NewCloudinaryManager(cfg)
}

func GetCloudinaryFiles(cfg *UploadConfig, folderID string, noCache ...bool) (*cloudinary.CloudinaryListResponse, error) {
	return cloudinary.GetCloudinaryFiles(cfg, folderID, noCache...)
}

// --- pCloud ---
type PCloudManager = pcloud.PCloudManager
type PCloudFolder = pcloud.PCloudFolder
type PCloudFile = pcloud.PCloudFile
type PCloudListResponse = pcloud.PCloudListResponse

func NewPCloudManager(cfg *UploadConfig) *pcloud.PCloudManager {
	return pcloud.NewPCloudManager(cfg)
}

func GetPCloudFiles(cfg *UploadConfig, folderID string, noCache ...bool) (*pcloud.PCloudListResponse, error) {
	return pcloud.GetPCloudFiles(cfg, folderID, noCache...)
}

// --- Proton Drive ---
type ProtonDriveFolder = protondrive.ProtonDriveFolder
type ProtonDriveFile = protondrive.ProtonDriveFile
type ProtonDriveListResponse = protondrive.ProtonDriveListResponse
type ProtonDriveManager = protondrive.ProtonDriveManager

func NewProtonDriveManager(cfg *UploadConfig) *protondrive.ProtonDriveManager {
	return protondrive.NewProtonDriveManager(cfg)
}

func GetProtonDriveFiles(cfg *UploadConfig, folderID string, noCache ...bool) (*protondrive.ProtonDriveListResponse, error) {
	return protondrive.GetProtonDriveFiles(cfg, folderID, noCache...)
}

// --- PikPak ---
type PikPakFolder = pikpak.PikPakFolder
type PikPakFile = pikpak.PikPakFile
type PikPakListResponse = pikpak.PikPakListResponse
type PikPakManager = pikpak.PikPakManager

func NewPikPakManager(cfg UploadConfig) *pikpak.PikPakManager {
	return pikpak.NewPikPakManager(cfg)
}

func GetPikPakFiles(cfg UploadConfig, folderID string, noCache ...bool) (*pikpak.PikPakListResponse, error) {
	return pikpak.GetPikPakFiles(cfg, folderID, noCache...)
}

// --- PikPak Share ---
type PikPakShareManager = pikpak.PikPakShareManager

func NewPikPakShareManager(cfg UploadConfig) *pikpak.PikPakShareManager {
	return pikpak.NewPikPakShareManager(cfg)
}

func GetPikPakShareFiles(cfg UploadConfig, folderID string, noCache ...bool) (*pikpak.PikPakListResponse, error) {
	return pikpak.GetPikPakShareFiles(cfg, folderID, noCache...)
}

// --- MEGA ---
type MegaFolder = mega.MegaFolder
type MegaFile = mega.MegaFile
type MegaListResponse = mega.MegaListResponse
type MegaManager = mega.MegaManager

func NewMegaManager(cfg UploadConfig) *mega.MegaManager {
	return mega.NewMegaManager(cfg)
}

func GetMegaFiles(cfg UploadConfig, folderID string, noCache ...bool) (*mega.MegaListResponse, error) {
	return mega.GetMegaFiles(cfg, folderID, noCache...)
}

// --- Terabox ---
type TeraboxFolder = terabox.TeraboxFolder
type TeraboxFile = terabox.TeraboxFile
type TeraboxListResponse = terabox.TeraboxListResponse
type TeraboxManager = terabox.TeraboxManager

func NewTeraboxManager(cfg UploadConfig) *terabox.TeraboxManager {
	return terabox.NewTeraboxManager(cfg)
}

func GetTeraboxFiles(cfg UploadConfig, folderID string, noCache ...bool) (*terabox.TeraboxListResponse, error) {
	return terabox.GetTeraboxFiles(cfg, folderID, noCache...)
}

// --- FTP ---
type FTPManager = ftp.FTPManager
type FTPFolder = ftp.FTPFolder
type FTPFile = ftp.FTPFile

func NewFTPManagerFromConfig(cfg UploadConfig) *ftp.FTPManager {
	return ftp.NewFTPManagerFromConfig(cfg)
}

// --- Telegram ---
type TelegramFolder = telegram.TelegramFolder
type TelegramFile = telegram.TelegramFile
type TelegramListResponse = telegram.TelegramListResponse
type TelegramManager = telegram.TelegramManager

func NewTelegramManager(cfg UploadConfig) *telegram.TelegramManager {
	return telegram.NewTelegramManager(cfg)
}

func GetTelegramFiles(cfg UploadConfig, folderID string, noCache ...bool) (*telegram.TelegramListResponse, error) {
	return telegram.GetTelegramFiles(cfg, folderID, noCache...)
}

func GetTelegramFilesPage(cfg UploadConfig, folderID string, pageToken string, noCache ...bool) (*telegram.TelegramListResponse, error) {
	return telegram.GetTelegramFilesPage(cfg, folderID, pageToken, noCache...)
}
