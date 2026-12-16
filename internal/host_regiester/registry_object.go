package host_regiester

import (
	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
	"uploaderplus/pkg/driver/cloudinary"
	"uploaderplus/pkg/driver/netstorage"
	"uploaderplus/pkg/driver/s3"
	"uploaderplus/pkg/driver/storj"
)

func registerS3Providers() {
	RegisterDriver(cloudflareR2DriverInfo())
	RegisterDriver(netstorageDriverInfo())
	RegisterDriver(s3DriverInfo())
	RegisterDriver(cloudinaryDriverInfo())
	RegisterDriver(storjDriverInfo())
}

func cloudflareR2DriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "cloudflare_r2",
		DisplayName: "Cloudflare R2",
		OptionLabel: "Cloudflare R2 (S3)",
		ShortLabel:  "R2",
		Category:    "object",
		AccentColor: "orange",
		UploadURL:   "https://r2.cloudflarestorage.com",
		Aliases:     []string{"r2", "s3_r2"},
		Fields: []FieldSpec{
			{Key: "host", Label: "R2 Endpoint URL / Account ID", Placeholder: "https://<account_id>.r2.cloudflarestorage.com", Required: true, Mono: true},
			{Key: "api_key", Label: "R2 Access Key ID", Placeholder: "Enter Access Key ID", Required: true, Mono: true},
			{Key: "pass", Label: "R2 Secret Access Key", Placeholder: "Enter Secret Access Key", Type: "password", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "R2 Bucket Name", Placeholder: "Enter Bucket Name", Required: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return cloudflarer2.NewCloudflareR2Manager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return cloudflarer2.GetCloudflareR2FilesWithCache(&cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return cloudflarer2.GetCloudflareR2FilesPage(&cfg, folderID, pageToken, noCache)
		},
	}
}

func netstorageDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "netstorage",
		DisplayName: "Akamai NetStorage",
		OptionLabel: "Akamai NetStorage",
		ShortLabel:  "NS",
		Category:    "object",
		AccentColor: "teal",
		UploadURL:   "https://akamaihd.net",
		Aliases:     []string{"akamai", "akamai_netstorage"},
		Fields: []FieldSpec{
			{Key: "host", Label: "NetStorage Host", Placeholder: "e.g. xxx-nsu.akamaihd.net", Required: true, Mono: true},
			{Key: "api_key", Label: "Key Name", Placeholder: "Enter NetStorage Key Name", Required: true},
			{Key: "pass", Label: "Key Secret", Placeholder: "Enter Key Secret", Type: "password", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "CP Code / Root Path", Placeholder: "e.g. /123456/path", Required: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return netstorage.NewNetStorageManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return netstorage.GetNetStorageFiles(&cfg, folderID, noCache)
		},
	}
}

func s3DriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "s3",
		DisplayName: "Amazon S3 & Compatible",
		OptionLabel: "Amazon S3 & S3-Compatible (33 Providers)",
		ShortLabel:  "S3",
		Category:    "object",
		AccentColor: "amber",
		UploadURL:   "https://s3.amazonaws.com",
		Aliases:     []string{"aws_s3", "s3_compatible"},
		Description: "Supports 33 S3-compatible providers including Amazon S3, IDrive e2, Cloudflare R2, MinIO, Wasabi, DigitalOcean, GCS S3, Scaleway, Storj, Huawei OBS, Alibaba, Tencent, China Mobile, Qiniu, and more.",
		Fields: []FieldSpec{
			{Key: "api_key", Label: "Access Key ID", Placeholder: "Enter Access Key ID", Required: true, Mono: true},
			{Key: "pass", Label: "Secret Access Key", Placeholder: "Enter Secret Access Key", Type: "password", Required: true, Mono: true},
			{Key: "host", Label: "Endpoint URL", Placeholder: "https://s3.amazonaws.com or provider endpoint", Required: false, Mono: true},
			{Key: "two_fa", Label: "Location Constraint / Region", Placeholder: "e.g. us-east-1 (required for China Mobile & Qiniu)", Required: false, Mono: true},
			{Key: "root_folder_id", Label: "Bucket Name / Prefix (Optional)", Placeholder: "Leave blank to list all buckets, or enter bucket/prefix"},
			{Key: "secure", Label: "Use SSL / TLS (HTTPS)", Type: "checkbox"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return s3.NewS3Manager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return s3.GetS3Files(&cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return s3.GetS3FilesPage(&cfg, folderID, pageToken, noCache)
		},
	}
}

func cloudinaryDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "cloudinary",
		DisplayName: "Cloudinary",
		OptionLabel: "Cloudinary",
		ShortLabel:  "CLD",
		Category:    "object",
		AccentColor: "violet",
		UploadURL:   "https://api.cloudinary.com/v1_1",
		Fields: []FieldSpec{
			{Key: "host", Label: "Cloud Name", Placeholder: "Enter Cloud Name", Required: true},
			{Key: "api_key", Label: "API Key", Placeholder: "Enter API Key", Required: true, Mono: true},
			{Key: "pass", Label: "API Secret", Placeholder: "Enter API Secret", Type: "password", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "Upload Preset / Folder (Optional)", Placeholder: "Leave blank or enter folder/preset"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return cloudinary.NewCloudinaryManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return cloudinary.GetCloudinaryFiles(&cfg, folderID, noCache)
		},
	}
}

func storjDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "storj",
		DisplayName: "Storj DCS",
		OptionLabel: "Storj DCS (S3 Gateway)",
		ShortLabel:  "STJ",
		Category:    "object",
		AccentColor: "blue",
		UploadURL:   "https://gateway.storjshare.io",
		Aliases:     []string{"storj_dcs"},
		Fields: []FieldSpec{
			{Key: "host", Label: "Storj S3 Gateway Endpoint", Placeholder: "https://gateway.storjshare.io", Required: true, Mono: true},
			{Key: "api_key", Label: "Access Key", Placeholder: "Enter Storj Access Key", Required: true, Mono: true},
			{Key: "pass", Label: "Secret Key", Placeholder: "Enter Storj Secret Key", Type: "password", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "Bucket Name", Placeholder: "Enter Bucket Name", Required: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return storj.NewStorjManager(&cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return storj.GetStorjFiles(&cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return storj.GetStorjFilesPage(&cfg, folderID, pageToken, noCache)
		},
	}
}
