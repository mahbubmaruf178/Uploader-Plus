package host_regiester

import (
	"fmt"
	"strings"

	"uploaderplus/pkg/driver/doodstream"
	"uploaderplus/pkg/driver/lulustream"
	"uploaderplus/pkg/driver/mixdrop"
	"uploaderplus/pkg/driver/streamtape"
	"uploaderplus/pkg/driver/voe"
)

func registerVideoHosts() {
	RegisterDriver(doodstreamDriverInfo())
	RegisterDriver(streamtapeDriverInfo())
	RegisterDriver(mixdropDriverInfo())
	RegisterDriver(lulustreamDriverInfo())
	RegisterDriver(voeDriverInfo())
}

func doodstreamDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "doodstream",
		DisplayName: "Doodstream",
		OptionLabel: "Doodstream",
		ShortLabel:  "DOOD",
		Category:    "video",
		AccentColor: "purple",
		UploadURL:   "https://doodapi.co/api",
		Aliases:     []string{"dood"},
		Fields: []FieldSpec{
			{Key: "api_key", Label: "API Key", Placeholder: "Enter Doodstream API Key", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return doodstream.NewDoodstreamManager(cfg.APIKey)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			if strings.TrimSpace(cfg.APIKey) == "" {
				return nil, fmt.Errorf("No Doodstream API key configured in host.json")
			}
			return doodstream.GetDoodstreamFiles(cfg.APIKey, folderID, noCache)
		},
	}
}

func streamtapeDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "streamtape",
		DisplayName: "Streamtape",
		OptionLabel: "Streamtape",
		ShortLabel:  "ST",
		Category:    "video",
		AccentColor: "cyan",
		UploadURL:   "https://streamtape.com/upload",
		Fields: []FieldSpec{
			{Key: "username", Label: "Login ID", Placeholder: "Enter Streamtape Login ID", Required: true},
			{Key: "api_key", Label: "API Key", Placeholder: "Enter Streamtape API Key", Type: "password", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			apiKey := cfg.APIKey
			if apiKey == "" {
				apiKey = cfg.Pass
			}
			return streamtape.NewStreamtapeManager(cfg.Username, apiKey)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			apiKey := strings.TrimSpace(cfg.Pass)
			if apiKey == "" {
				apiKey = strings.TrimSpace(cfg.APIKey)
			}
			return streamtape.GetStreamtapeFiles(cfg.Username, apiKey, folderID, noCache)
		},
	}
}

func mixdropDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "mixdrop",
		DisplayName: "MixDrop",
		OptionLabel: "MixDrop",
		ShortLabel:  "MD",
		Category:    "video",
		AccentColor: "blue",
		UploadURL:   "https://ul.mixdrop.ag/api",
		Aliases:     []string{"mixdrop_ag", "mixdrop_co"},
		Fields: []FieldSpec{
			{Key: "email", Label: "MixDrop Email / Username", Placeholder: "Enter MixDrop Email", Required: true},
			{Key: "api_key", Label: "MixDrop API Key", Placeholder: "Enter MixDrop API Key", Type: "password", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return mixdrop.NewMixdropManagerFromConfig(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			email := strings.TrimSpace(cfg.Email)
			if email == "" {
				email = strings.TrimSpace(cfg.Username)
			}
			return mixdrop.GetMixdropFiles(email, cfg.APIKey, folderID, noCache)
		},
	}
}

func lulustreamDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "lulustream",
		DisplayName: "LuluStream",
		OptionLabel: "LuluStream",
		ShortLabel:  "LULU",
		Category:    "video",
		AccentColor: "pink",
		UploadURL:   "https://api.lulustream.com/api",
		Aliases:     []string{"lulu_stream", "lulu"},
		Fields: []FieldSpec{
			{Key: "api_key", Label: "LuluStream API Key", Placeholder: "Enter LuluStream API Key", Type: "password", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return lulustream.NewLulustreamManagerFromConfig(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			apiKey := strings.TrimSpace(cfg.APIKey)
			if apiKey == "" {
				apiKey = strings.TrimSpace(cfg.Pass)
			}
			return lulustream.GetLulustreamFiles(apiKey, folderID, noCache)
		},
	}
}

func voeDriverInfo() DriverInfo {
	return DriverInfo{
		Name:        "voe",
		DisplayName: "VOE",
		OptionLabel: "VOE (voe.sx)",
		ShortLabel:  "VOE",
		Category:    "video",
		AccentColor: "amber",
		UploadURL:   "https://voe.sx/api",
		Aliases:     []string{"voe_sx", "voesx"},
		Fields: []FieldSpec{
			{Key: "api_key", Label: "VOE API Key", Placeholder: "Enter VOE.sx API Key", Type: "password", Required: true, Mono: true},
		},
		NewDriver: func(cfg UploadConfig) HostDriver {
			return voe.NewVOEManagerFromConfig(cfg)
		},
		ListFiles: func(cfg UploadConfig, folderID string, noCache bool) (any, error) {
			apiKey := strings.TrimSpace(cfg.APIKey)
			if apiKey == "" {
				apiKey = strings.TrimSpace(cfg.Pass)
			}
			return voe.GetVOEFiles(apiKey, folderID, noCache)
		},
	}
}
