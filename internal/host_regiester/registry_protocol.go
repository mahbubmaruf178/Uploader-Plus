package host_regiester

import (
	"uploaderplus/pkg/driver/ftp"
	"uploaderplus/pkg/driver/telegram"
)

func registerFTPAndMisc() {
	RegisterDriver(ftpDriverInfo())
	RegisterDriver(telegramDriverInfo())
}

func ftpDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "ftp",
		DisplayName: "FTP / FTPS",
		OptionLabel: "FTP / FTPS (Universal FTP Driver)",
		ShortLabel:  "FTP",
		Category:    "protocol",
		AccentColor: "indigo",
		UploadURL:   "ftp://ftp.lulustream.com",
		Aliases:     []string{"ftps"},
		Fields: []FieldSpec{
			{Key: "host", Label: "FTP Host / Server", Placeholder: "e.g. ftp.example.com", Required: true, Mono: true, Col: "host"},
			{Key: "port", Label: "Port", Placeholder: "21", Type: "number", Required: true, Mono: true, Col: "port"},
			{Key: "username", Label: "FTP Username", Placeholder: "Enter FTP username", Required: true},
			{Key: "pass", Label: "FTP Password", Placeholder: "Enter FTP password", Type: "password", Required: true},
			{Key: "root_folder_id", Label: "Remote Directory / Path (Optional)", Placeholder: "/ (leave blank for root)", Mono: true},
			{Key: "secure", Label: "Explicit FTPS (TLS / SSL Encryption)", Type: "checkbox"},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return ftp.NewFTPManagerFromConfig(cfg)
		},
		ListFiles: listFTPFiles,
	}
}

func listFTPFiles(cfg UploadConfig, folderID string, _ bool) (any, error) {
	mgr := ftp.NewFTPManagerFromConfig(cfg)
	rawFiles, err := mgr.GetFiles(folderID)
	if err != nil {
		return nil, err
	}
	rawFolders, _ := mgr.GetFolders(folderID)
	var filesList any = rawFiles
	if p, ok := rawFiles.(*PaginatedList); ok {
		filesList = p.List
	}
	var foldersList any = rawFolders
	if p, ok := rawFolders.(*PaginatedList); ok {
		foldersList = p.List
	}
	return map[string]any{
		"status": 200,
		"result": map[string]any{
			"files":   filesList,
			"folders": foldersList,
		},
		"files":   filesList,
		"folders": foldersList,
	}, nil
}

func telegramDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "telegram",
		DisplayName: "Telegram",
		OptionLabel: "Telegram (MTProto Cloud)",
		ShortLabel:  "TG",
		Category:    "cloud",
		AccentColor: "sky",
		UploadURL:   "mtproto://telegram",
		Aliases:     []string{"tg", "telegram_mtproto"},
		Description: "Use Telegram Saved Messages or a private channel as unlimited cloud storage (up to 2 GB per file, 4 GB with Telegram Premium).",
		Fields: []FieldSpec{
			{Key: "client_id", Label: "API ID (from my.telegram.org)", Placeholder: "e.g. 12345678", Required: true, Mono: true},
			{Key: "client_secret", Label: "API Hash (from my.telegram.org)", Placeholder: "32-character hex API Hash", Type: "password", Required: true, Mono: true},
			{Key: "username", Label: "Phone Number (International Format)", Placeholder: "e.g. +14155552671", Required: true, Mono: true},
			{Key: "root_folder_id", Label: "Target Chat / Channel (Optional)", Placeholder: "me (Saved Messages) or -1001234567890 / @channel", Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return telegram.NewTelegramManager(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			return telegram.GetTelegramFiles(cfg, folderID, noCache)
		},
		ListFilesPage: func(cfg UploadConfig, folderID, pageToken string, noCache bool) (any, error) {
			return telegram.GetTelegramFilesPage(cfg, folderID, pageToken, noCache)
		},
	}
}
