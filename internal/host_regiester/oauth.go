package host_regiester

import (
	"context"

	"uploaderplus/pkg/driver/dropbox"
	googledrive "uploaderplus/pkg/driver/google_drive"
	"uploaderplus/pkg/driver/onedrive"
	"uploaderplus/pkg/driver/pcloud"
)

// --- Google Drive OAuth ---
type GDriveOAuthSession = googledrive.GDriveOAuthSession

const (
	GDriveOAuthListenAddr  = googledrive.GDriveOAuthListenAddr
	GDriveOAuthRedirectURI = googledrive.GDriveOAuthRedirectURI
)

func ExchangeGoogleDriveAuthCode(ctx context.Context, authCodeOrRedirectURL, clientID, clientSecret string, redirectURI ...string) (*googledrive.GDriveOAuthSession, error) {
	return googledrive.ExchangeGoogleDriveAuthCode(ctx, authCodeOrRedirectURL, clientID, clientSecret, redirectURI...)
}

func GetGoogleDriveOAuthStatus() googledrive.GDriveOAuthSession {
	return googledrive.GetGoogleDriveOAuthStatus()
}

func StopGoogleDriveOAuthServer() {
	googledrive.StopGoogleDriveOAuthServer()
}

func StartGoogleDriveOAuthFlow(clientID, clientSecret, targetTitle string, onComplete func(done googledrive.GDriveOAuthSession), redirectURI ...string) (*googledrive.GDriveOAuthSession, error) {
	return googledrive.StartGoogleDriveOAuthFlow(clientID, clientSecret, targetTitle, onComplete, redirectURI...)
}

// --- OneDrive OAuth ---
type OneDriveFolder = onedrive.OneDriveFolder
type OneDriveFile = onedrive.OneDriveFile
type OneDriveListResult = onedrive.OneDriveListResult
type OneDriveListResponse = onedrive.OneDriveListResponse
type OneDriveOAuthSession = onedrive.OneDriveOAuthSession

const (
	OneDriveOAuthListenAddr  = onedrive.OneDriveOAuthListenAddr
	OneDriveOAuthRedirectURI = onedrive.OneDriveOAuthRedirectURI
)

func ExchangeOneDriveAuthCode(ctx context.Context, authCodeOrRedirectURL, clientID, clientSecret string) (*onedrive.OneDriveOAuthSession, error) {
	return onedrive.ExchangeOneDriveAuthCode(ctx, authCodeOrRedirectURL, clientID, clientSecret)
}

func GetOneDriveOAuthStatus() onedrive.OneDriveOAuthSession {
	return onedrive.GetOneDriveOAuthStatus()
}

func StopOneDriveOAuthServer() {
	onedrive.StopOneDriveOAuthServer()
}

func StartOneDriveOAuthFlow(clientID, clientSecret, targetTitle string, onComplete func(done onedrive.OneDriveOAuthSession)) (*onedrive.OneDriveOAuthSession, error) {
	return onedrive.StartOneDriveOAuthFlow(clientID, clientSecret, targetTitle, onComplete)
}

// --- Dropbox OAuth ---
type DropboxOAuthSession = dropbox.DropboxOAuthSession

const (
	DropboxOAuthListenAddr  = dropbox.DropboxOAuthListenAddr
	DropboxOAuthRedirectURI = dropbox.DropboxOAuthRedirectURI
)

func ExchangeDropboxAuthCode(ctx context.Context, authCodeOrRedirectURL, clientID, clientSecret string) (*dropbox.DropboxOAuthSession, error) {
	return dropbox.ExchangeDropboxAuthCode(ctx, authCodeOrRedirectURL, clientID, clientSecret)
}

func GetDropboxOAuthStatus() dropbox.DropboxOAuthSession {
	return dropbox.GetDropboxOAuthStatus()
}

func StopDropboxOAuthServer() {
	dropbox.StopDropboxOAuthServer()
}

func StartDropboxOAuthFlow(clientID, clientSecret, targetTitle string, onComplete func(done dropbox.DropboxOAuthSession)) (*dropbox.DropboxOAuthSession, error) {
	return dropbox.StartDropboxOAuthFlow(clientID, clientSecret, targetTitle, onComplete)
}

// --- pCloud OAuth ---
type PCloudOAuthSession = pcloud.PCloudOAuthSession

const PCloudOAuthRedirectURI = pcloud.PCloudOAuthRedirectURI

func ExchangePCloudAuthCode(ctx context.Context, authCodeOrRedirectURL, clientID, clientSecret, hostname string) (*pcloud.PCloudOAuthSession, error) {
	return pcloud.ExchangePCloudAuthCode(ctx, authCodeOrRedirectURL, clientID, clientSecret, hostname)
}

func StartPCloudOAuthListener(clientID, clientSecret, targetTitle string, onComplete func(done pcloud.PCloudOAuthSession)) (*pcloud.PCloudOAuthSession, error) {
	return pcloud.StartPCloudOAuthListener(clientID, clientSecret, targetTitle, onComplete)
}

func StopPCloudOAuthListener() {
	pcloud.StopPCloudOAuthListener()
}

func GetPCloudOAuthStatus() pcloud.PCloudOAuthSession {
	return pcloud.GetPCloudOAuthStatus()
}
