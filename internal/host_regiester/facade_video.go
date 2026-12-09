package host_regiester

import (
	"uploaderplus/pkg/driver/doodstream"
	"uploaderplus/pkg/driver/lulustream"
	"uploaderplus/pkg/driver/mixdrop"
	"uploaderplus/pkg/driver/streamtape"
	"uploaderplus/pkg/driver/voe"
)

// --- Streamtape ---
type StreamtapeFolder = streamtape.StreamtapeFolder
type StreamtapeFile = streamtape.StreamtapeFile
type StreamtapeFolderResponse = streamtape.StreamtapeFolderResponse
type StreamtapeManager = streamtape.StreamtapeManager

func NewStreamtapeManager(login, apiKey string) *streamtape.StreamtapeManager {
	return streamtape.NewStreamtapeManager(login, apiKey)
}

func GetStreamtapeFiles(login, apiKey, folderID string, noCache ...bool) (*streamtape.StreamtapeFolderResponse, error) {
	return streamtape.GetStreamtapeFiles(login, apiKey, folderID, noCache...)
}

// --- Doodstream ---
type DoodstreamFolder = doodstream.DoodstreamFolder
type DoodstreamFile = doodstream.DoodstreamFile
type DoodstreamListResponse = doodstream.DoodstreamListResponse
type DoodstreamManager = doodstream.DoodstreamManager

func NewDoodstreamManager(apiKey string) *doodstream.DoodstreamManager {
	return doodstream.NewDoodstreamManager(apiKey)
}

func GetDoodstreamFiles(apiKey, folderID string, noCache ...bool) (*doodstream.DoodstreamListResponse, error) {
	return doodstream.GetDoodstreamFiles(apiKey, folderID, noCache...)
}

// --- Mixdrop ---
type MixdropManager = mixdrop.MixdropManager
type MixdropFolder = mixdrop.MixdropFolder
type MixdropFile = mixdrop.MixdropFile
type MixdropListResponse = mixdrop.MixdropListResponse

func NewMixdropManagerFromConfig(cfg UploadConfig) *mixdrop.MixdropManager {
	return mixdrop.NewMixdropManagerFromConfig(cfg)
}

func GetMixdropFiles(email, apiKey, folderID string, noCache ...bool) (*mixdrop.MixdropListResponse, error) {
	return mixdrop.GetMixdropFiles(email, apiKey, folderID, noCache...)
}

// --- LuluStream ---
type LulustreamManager = lulustream.LulustreamManager
type LulustreamFolder = lulustream.LulustreamFolder
type LulustreamFile = lulustream.LulustreamFile
type LulustreamListResponse = lulustream.LulustreamListResponse

func NewLulustreamManagerFromConfig(cfg UploadConfig) *lulustream.LulustreamManager {
	return lulustream.NewLulustreamManagerFromConfig(cfg)
}

func GetLulustreamFiles(apiKey, folderID string, noCache ...bool) (*lulustream.LulustreamListResponse, error) {
	return lulustream.GetLulustreamFiles(apiKey, folderID, noCache...)
}

// --- VOE ---
type VOEManager = voe.VOEManager
type VOEFolder = voe.VOEFolder
type VOEFile = voe.VOEFile
type VOEListResponse = voe.VOEListResponse

func NewVOEManager(apiKey string) *voe.VOEManager {
	return voe.NewVOEManager(apiKey)
}

func NewVOEManagerFromConfig(cfg UploadConfig) *voe.VOEManager {
	return voe.NewVOEManagerFromConfig(cfg)
}

func GetVOEFiles(apiKey, folderID string, noCache ...bool) (*voe.VOEListResponse, error) {
	return voe.GetVOEFiles(apiKey, folderID, noCache...)
}
