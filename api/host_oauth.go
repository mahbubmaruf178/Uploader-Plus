package api

import (
	"context"
	"strings"
	"time"

	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

// --- Google Drive OAuth ---

func handleGoogleDriveOAuthStart(c *sockr.Ctx) {
	clientID := sockr.PayloadAs[string](c.Payload, "client_id")
	clientSecret := sockr.PayloadAs[string](c.Payload, "client_secret")
	targetTitle := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))
	customRedirectURI := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "redirect_uri"))

	// If refreshing an existing account, inherit its custom client_id/client_secret when not explicitly passed
	if targetTitle != "" && (clientID == "" || clientSecret == "") {
		if existing, err := host_regiester.GetAccountConfig("google_drive", targetTitle); err == nil && existing != nil {
			if clientID == "" {
				clientID = existing.ClientID
			}
			if clientSecret == "" {
				clientSecret = existing.ClientSecret
			}
		}
	}

	var sess *host_regiester.GDriveOAuthSession
	var err error
	if customRedirectURI != "" {
		sess, err = host_regiester.StartGoogleDriveOAuthFlow(clientID, clientSecret, targetTitle, func(done host_regiester.GDriveOAuthSession) {
			autoSaved := false
			if done.Status == "completed" && done.RefreshToken != "" && done.TargetTitle != "" {
				if existing, err := host_regiester.GetAccountConfig("google_drive", done.TargetTitle); err == nil && existing != nil {
					updated := *existing
					updated.RefreshToken = done.RefreshToken
					if err := host_regiester.UpdateHostConfig("google_drive", done.TargetTitle, updated); err == nil {
						autoSaved = true
						logger.Infof("[GoogleDrive OAuth] Automatically updated refresh_token for account %q in host.json", done.TargetTitle)
					}
				}
			}

			c.BroadcastEvent("host/google_drive-oauth-complete", sockr.Msg{
				"event":         "host/google_drive-oauth-complete",
				"status":        done.Status,
				"state":         done.State,
				"refresh_token": done.RefreshToken,
				"access_token":  done.AccessToken,
				"user_email":    done.UserEmail,
				"user_name":     done.UserName,
				"target_title":  done.TargetTitle,
				"auto_saved":    autoSaved,
				"error":         done.Error,
			})
		}, customRedirectURI)
	} else {
		sess, err = host_regiester.StartGoogleDriveOAuthFlow(clientID, clientSecret, targetTitle, func(done host_regiester.GDriveOAuthSession) {
			autoSaved := false
			if done.Status == "completed" && done.RefreshToken != "" && done.TargetTitle != "" {
				if existing, err := host_regiester.GetAccountConfig("google_drive", done.TargetTitle); err == nil && existing != nil {
					updated := *existing
					updated.RefreshToken = done.RefreshToken
					if err := host_regiester.UpdateHostConfig("google_drive", done.TargetTitle, updated); err == nil {
						autoSaved = true
						logger.Infof("[GoogleDrive OAuth] Automatically updated refresh_token for account %q in host.json", done.TargetTitle)
					}
				}
			}

			c.BroadcastEvent("host/google_drive-oauth-complete", sockr.Msg{
				"event":         "host/google_drive-oauth-complete",
				"status":        done.Status,
				"state":         done.State,
				"refresh_token": done.RefreshToken,
				"access_token":  done.AccessToken,
				"user_email":    done.UserEmail,
				"user_name":     done.UserName,
				"target_title":  done.TargetTitle,
				"auto_saved":    autoSaved,
				"error":         done.Error,
			})
		})
	}
	if err != nil {
		logger.Errorf("[OAuth] handleGoogleDriveOAuthStart error: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	c.Write(sockr.Msg{
		"status":       "ok",
		"state":        sess.State,
		"auth_url":     sess.AuthURL,
		"local_url":    sess.LocalURL,
		"redirect_uri": host_regiester.GDriveOAuthRedirectURI,
		"message":      "Listening on http://127.0.0.1:53682/ for Google OAuth2 callback",
	})
}

func handleGoogleDriveOAuthStatus(c *sockr.Ctx) {
	sess := host_regiester.GetGoogleDriveOAuthStatus()
	c.Write(sockr.Msg{
		"status":  "ok",
		"session": sess,
	})
}

func handleGoogleDriveOAuthExchange(c *sockr.Ctx) {
	codeOrURL := sockr.PayloadAs[string](c.Payload, "code")
	clientID := sockr.PayloadAs[string](c.Payload, "client_id")
	clientSecret := sockr.PayloadAs[string](c.Payload, "client_secret")
	targetTitle := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	res, err := host_regiester.ExchangeGoogleDriveAuthCode(ctx, codeOrURL, clientID, clientSecret)
	if err != nil {
		logger.Errorf("[OAuth] handleGoogleDriveOAuthExchange: host_regiester.ExchangeGoogleDriveAuthCode failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	autoSaved := false
	if targetTitle != "" && res.RefreshToken != "" {
		if existing, err := host_regiester.GetAccountConfig("google_drive", targetTitle); err == nil && existing != nil {
			updated := *existing
			updated.RefreshToken = res.RefreshToken
			if err := host_regiester.UpdateHostConfig("google_drive", targetTitle, updated); err == nil {
				autoSaved = true
			}
		}
	}

	host_regiester.StopGoogleDriveOAuthServer()
	c.Write(sockr.Msg{
		"status":        "ok",
		"refresh_token": res.RefreshToken,
		"access_token":  res.AccessToken,
		"user_email":    res.UserEmail,
		"user_name":     res.UserName,
		"auto_saved":    autoSaved,
		"message":       "Successfully exchanged authorization code for refresh token",
	})
}

func handleGoogleDriveOAuthStop(c *sockr.Ctx) {
	host_regiester.StopGoogleDriveOAuthServer()
	c.Write(sockr.Msg{"status": "ok", "message": "Stopped local OAuth listener"})
}

// --- OneDrive OAuth ---

func handleOneDriveOAuthStart(c *sockr.Ctx) {
	clientID := sockr.PayloadAs[string](c.Payload, "client_id")
	clientSecret := sockr.PayloadAs[string](c.Payload, "client_secret")
	targetTitle := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))

	if targetTitle != "" && (clientID == "" || clientSecret == "") {
		if existing, err := host_regiester.GetAccountConfig("onedrive", targetTitle); err == nil && existing != nil {
			if clientID == "" {
				clientID = existing.ClientID
			}
			if clientSecret == "" {
				clientSecret = existing.ClientSecret
			}
		}
	}

	sess, err := host_regiester.StartOneDriveOAuthFlow(clientID, clientSecret, targetTitle, func(done host_regiester.OneDriveOAuthSession) {
		autoSaved := false
		if done.Status == "completed" && done.RefreshToken != "" && done.TargetTitle != "" {
			if existing, err := host_regiester.GetAccountConfig("onedrive", done.TargetTitle); err == nil && existing != nil {
				updated := *existing
				updated.RefreshToken = done.RefreshToken
				if updated.ShareID == "" && done.DriveID != "" {
					updated.ShareID = done.DriveID
				}
				if err := host_regiester.UpdateHostConfig("onedrive", done.TargetTitle, updated); err == nil {
					autoSaved = true
					logger.Infof("[OneDrive OAuth] Automatically updated refresh_token for account %q in host.json", done.TargetTitle)
				}
			}
		}

		c.BroadcastEvent("host/onedrive-oauth-complete", sockr.Msg{
			"event":         "host/onedrive-oauth-complete",
			"provider":      "onedrive",
			"status":        done.Status,
			"state":         done.State,
			"refresh_token": done.RefreshToken,
			"access_token":  done.AccessToken,
			"drive_id":      done.DriveID,
			"drive_type":    done.DriveType,
			"user_email":    done.UserEmail,
			"user_name":     done.UserName,
			"target_title":  done.TargetTitle,
			"auto_saved":    autoSaved,
			"error":         done.Error,
		})
	})
	if err != nil {
		logger.Errorf("[OAuth] handleOneDriveOAuthStart: host_regiester.StartOneDriveOAuthFlow failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	c.Write(sockr.Msg{
		"status":       "ok",
		"state":        sess.State,
		"auth_url":     sess.AuthURL,
		"local_url":    sess.LocalURL,
		"redirect_uri": host_regiester.OneDriveOAuthRedirectURI,
		"message":      "Listening on http://localhost:53682/ for Microsoft OneDrive OAuth2 callback",
	})
}

func handleOneDriveOAuthStatus(c *sockr.Ctx) {
	sess := host_regiester.GetOneDriveOAuthStatus()
	c.Write(sockr.Msg{
		"status":  "ok",
		"session": sess,
	})
}

func handleOneDriveOAuthExchange(c *sockr.Ctx) {
	codeOrURL := sockr.PayloadAs[string](c.Payload, "code")
	clientID := sockr.PayloadAs[string](c.Payload, "client_id")
	clientSecret := sockr.PayloadAs[string](c.Payload, "client_secret")
	targetTitle := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	res, err := host_regiester.ExchangeOneDriveAuthCode(ctx, codeOrURL, clientID, clientSecret)
	if err != nil {
		logger.Errorf("[OAuth] handleOneDriveOAuthExchange: host_regiester.ExchangeOneDriveAuthCode failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	autoSaved := false
	if targetTitle != "" && res.RefreshToken != "" {
		if existing, err := host_regiester.GetAccountConfig("onedrive", targetTitle); err == nil && existing != nil {
			updated := *existing
			updated.RefreshToken = res.RefreshToken
			if updated.ShareID == "" && res.DriveID != "" {
				updated.ShareID = res.DriveID
			}
			if err := host_regiester.UpdateHostConfig("onedrive", targetTitle, updated); err == nil {
				autoSaved = true
			}
		}
	}

	host_regiester.StopOneDriveOAuthServer()
	c.Write(sockr.Msg{
		"status":        "ok",
		"provider":      "onedrive",
		"refresh_token": res.RefreshToken,
		"access_token":  res.AccessToken,
		"drive_id":      res.DriveID,
		"drive_type":    res.DriveType,
		"user_email":    res.UserEmail,
		"user_name":     res.UserName,
		"auto_saved":    autoSaved,
		"message":       "Successfully exchanged authorization code for OneDrive refresh token",
	})
}

func handleOneDriveOAuthStop(c *sockr.Ctx) {
	host_regiester.StopOneDriveOAuthServer()
	c.Write(sockr.Msg{"status": "ok", "message": "Stopped local OneDrive OAuth listener"})
}

// --- Dropbox OAuth ---

func handleDropboxOAuthStart(c *sockr.Ctx) {
	clientID := sockr.PayloadAs[string](c.Payload, "client_id")
	clientSecret := sockr.PayloadAs[string](c.Payload, "client_secret")
	targetTitle := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))

	if targetTitle != "" && (clientID == "" || clientSecret == "") {
		if existing, err := host_regiester.GetAccountConfig("dropbox", targetTitle); err == nil && existing != nil {
			if clientID == "" {
				clientID = existing.ClientID
			}
			if clientSecret == "" {
				clientSecret = existing.ClientSecret
			}
		}
	}

	sess, err := host_regiester.StartDropboxOAuthFlow(clientID, clientSecret, targetTitle, func(done host_regiester.DropboxOAuthSession) {
		autoSaved := false
		if done.Status == "completed" && done.RefreshToken != "" && done.TargetTitle != "" {
			if existing, err := host_regiester.GetAccountConfig("dropbox", done.TargetTitle); err == nil && existing != nil {
				updated := *existing
				updated.RefreshToken = done.RefreshToken
				if err := host_regiester.UpdateHostConfig("dropbox", done.TargetTitle, updated); err == nil {
					autoSaved = true
					logger.Infof("[Dropbox OAuth] Automatically updated refresh_token for account %q in host.json", done.TargetTitle)
				}
			}
		}

		c.BroadcastEvent("host/dropbox-oauth-complete", sockr.Msg{
			"event":         "host/dropbox-oauth-complete",
			"provider":      "dropbox",
			"status":        done.Status,
			"state":         done.State,
			"refresh_token": done.RefreshToken,
			"access_token":  done.AccessToken,
			"account_id":    done.AccountID,
			"user_email":    done.UserEmail,
			"user_name":     done.UserName,
			"target_title":  done.TargetTitle,
			"auto_saved":    autoSaved,
			"error":         done.Error,
		})
	})
	if err != nil {
		logger.Errorf("[OAuth] handleDropboxOAuthStart: host_regiester.StartDropboxOAuthFlow failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	c.Write(sockr.Msg{
		"status":       "ok",
		"state":        sess.State,
		"auth_url":     sess.AuthURL,
		"local_url":    sess.LocalURL,
		"redirect_uri": host_regiester.DropboxOAuthRedirectURI,
		"message":      "Listening on http://localhost:53682/ for Dropbox OAuth2 callback",
	})
}

func handleDropboxOAuthStatus(c *sockr.Ctx) {
	sess := host_regiester.GetDropboxOAuthStatus()
	c.Write(sockr.Msg{
		"status":  "ok",
		"session": sess,
	})
}

func handleDropboxOAuthExchange(c *sockr.Ctx) {
	codeOrURL := sockr.PayloadAs[string](c.Payload, "code")
	clientID := sockr.PayloadAs[string](c.Payload, "client_id")
	clientSecret := sockr.PayloadAs[string](c.Payload, "client_secret")
	targetTitle := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	res, err := host_regiester.ExchangeDropboxAuthCode(ctx, codeOrURL, clientID, clientSecret)
	if err != nil {
		logger.Errorf("[OAuth] handleDropboxOAuthExchange: host_regiester.ExchangeDropboxAuthCode failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	autoSaved := false
	if targetTitle != "" && res.RefreshToken != "" {
		if existing, err := host_regiester.GetAccountConfig("dropbox", targetTitle); err == nil && existing != nil {
			updated := *existing
			updated.RefreshToken = res.RefreshToken
			if err := host_regiester.UpdateHostConfig("dropbox", targetTitle, updated); err == nil {
				autoSaved = true
			}
		}
	}

	host_regiester.StopDropboxOAuthServer()
	c.Write(sockr.Msg{
		"status":        "ok",
		"provider":      "dropbox",
		"refresh_token": res.RefreshToken,
		"access_token":  res.AccessToken,
		"account_id":    res.AccountID,
		"user_email":    res.UserEmail,
		"user_name":     res.UserName,
		"auto_saved":    autoSaved,
	})
}

func handleDropboxOAuthStop(c *sockr.Ctx) {
	host_regiester.StopDropboxOAuthServer()
	c.Write(sockr.Msg{"status": "ok", "message": "Stopped Dropbox OAuth listener"})
}

// --- pCloud OAuth ---

func handlePCloudOAuthStart(c *sockr.Ctx) {
	clientID := sockr.PayloadAs[string](c.Payload, "client_id")
	clientSecret := sockr.PayloadAs[string](c.Payload, "client_secret")
	targetTitle := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))

	if targetTitle != "" && (clientID == "" || clientSecret == "") {
		if existing, err := host_regiester.GetAccountConfig("pcloud", targetTitle); err == nil && existing != nil {
			if clientID == "" {
				clientID = existing.ClientID
			}
			if clientSecret == "" {
				clientSecret = existing.ClientSecret
			}
		}
	}

	sess, err := host_regiester.StartPCloudOAuthListener(clientID, clientSecret, targetTitle, func(done host_regiester.PCloudOAuthSession) {
		autoSaved := false
		if done.Status == "completed" && done.AccessToken != "" && done.TargetTitle != "" {
			if existing, err := host_regiester.GetAccountConfig("pcloud", done.TargetTitle); err == nil && existing != nil {
				updated := *existing
				updated.RefreshToken = done.AccessToken
				if done.Hostname != "" {
					updated.DeviceID = done.Hostname
				}
				if err := host_regiester.UpdateHostConfig("pcloud", done.TargetTitle, updated); err == nil {
					autoSaved = true
					logger.Infof("[pCloud OAuth] Automatically updated access_token for account %q in host.json", done.TargetTitle)
				}
			}
		}

		c.BroadcastEvent("host/pcloud-oauth-complete", sockr.Msg{
			"event":         "host/pcloud-oauth-complete",
			"provider":      "pcloud",
			"status":        done.Status,
			"state":         done.State,
			"refresh_token": done.AccessToken,
			"access_token":  done.AccessToken,
			"hostname":      done.Hostname,
			"user_email":    done.UserEmail,
			"target_title":  done.TargetTitle,
			"auto_saved":    autoSaved,
			"error":         done.Error,
		})
	})
	if err != nil {
		logger.Errorf("[OAuth] handlePCloudOAuthStart: host_regiester.StartPCloudOAuthListener failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	c.Write(sockr.Msg{
		"status":       "ok",
		"state":        sess.State,
		"auth_url":     sess.AuthURL,
		"local_url":    sess.LocalURL,
		"redirect_uri": host_regiester.PCloudOAuthRedirectURI,
		"message":      "Listening on http://localhost:53682/ for pCloud OAuth2 callback",
	})
}

func handlePCloudOAuthStatus(c *sockr.Ctx) {
	sess := host_regiester.GetPCloudOAuthStatus()
	c.Write(sockr.Msg{
		"status":  "ok",
		"session": sess,
	})
}

func handlePCloudOAuthExchange(c *sockr.Ctx) {
	codeOrURL := sockr.PayloadAs[string](c.Payload, "code")
	clientID := sockr.PayloadAs[string](c.Payload, "client_id")
	clientSecret := sockr.PayloadAs[string](c.Payload, "client_secret")
	hostname := sockr.PayloadAs[string](c.Payload, "device_id")
	targetTitle := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "title"))

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	res, err := host_regiester.ExchangePCloudAuthCode(ctx, codeOrURL, clientID, clientSecret, hostname)
	if err != nil {
		logger.Errorf("[OAuth] handlePCloudOAuthExchange: host_regiester.ExchangePCloudAuthCode failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}

	autoSaved := false
	if targetTitle != "" && res.AccessToken != "" {
		if existing, err := host_regiester.GetAccountConfig("pcloud", targetTitle); err == nil && existing != nil {
			updated := *existing
			updated.RefreshToken = res.AccessToken
			if res.Hostname != "" {
				updated.DeviceID = res.Hostname
			}
			if err := host_regiester.UpdateHostConfig("pcloud", targetTitle, updated); err == nil {
				autoSaved = true
			}
		}
	}

	host_regiester.StopPCloudOAuthListener()
	c.Write(sockr.Msg{
		"status":        "ok",
		"provider":      "pcloud",
		"refresh_token": res.AccessToken,
		"access_token":  res.AccessToken,
		"hostname":      res.Hostname,
		"user_email":    res.UserEmail,
		"auto_saved":    autoSaved,
	})
}

func handlePCloudOAuthStop(c *sockr.Ctx) {
	host_regiester.StopPCloudOAuthListener()
	c.Write(sockr.Msg{"status": "ok", "message": "Stopped pCloud OAuth listener"})
}
