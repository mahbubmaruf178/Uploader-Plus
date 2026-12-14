package api

import (
	"context"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/driver/telegram"
	"uploaderplus/pkg/logger"
	sockr "uploaderplus/pkg/sockr"
)

func resolveTelegramConfigFromPayload(c *sockr.Ctx) config.UploadConfig {
	cfg := parseUploadConfigFromPayload(c)
	// If client_id or client_secret were omitted, try falling back to saved account config by title
	if (strings.TrimSpace(cfg.ClientID) == "" || strings.TrimSpace(cfg.ClientSecret) == "") && strings.TrimSpace(cfg.Title) != "" {
		if saved, err := host_regiester.GetAccountConfig("telegram", cfg.Title); err == nil && saved != nil {
			if strings.TrimSpace(cfg.ClientID) == "" {
				cfg.ClientID = saved.ClientID
			}
			if strings.TrimSpace(cfg.ClientSecret) == "" {
				cfg.ClientSecret = saved.ClientSecret
			}
			if strings.TrimSpace(cfg.Username) == "" {
				cfg.Username = saved.Username
			}
			if strings.TrimSpace(cfg.RootFolderID) == "" {
				cfg.RootFolderID = saved.RootFolderID
			}
			if strings.TrimSpace(cfg.Cookie) == "" {
				cfg.Cookie = saved.Cookie
			}
		}
	}
	return cfg
}

func handleTelegramSendCode(c *sockr.Ctx) {
	cfg := resolveTelegramConfigFromPayload(c)
	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
	defer cancel()

	res, err := telegram.StartAuthSendCode(ctx, cfg)
	if err != nil {
		logger.Errorf("[TelegramAuth] SendCode failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status":             "ok",
		"auth_id":            res.AuthID,
		"auth_status":        res.Status,
		"delivery_type":      res.DeliveryType,
		"already_authorized": res.AlreadyAuthorized,
		"user":               res.User,
	})
}

func handleTelegramVerifyCode(c *sockr.Ctx) {
	authID := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "auth_id"))
	code := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "code"))
	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
	defer cancel()

	res, err := telegram.VerifyAuthCode(ctx, authID, code)
	if err != nil {
		logger.Errorf("[TelegramAuth] VerifyCode failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status":        "ok",
		"auth_id":       res.AuthID,
		"auth_status":   res.Status,
		"password_hint": res.PasswordHint,
		"user":          res.User,
	})
}

func handleTelegramVerify2FA(c *sockr.Ctx) {
	authID := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "auth_id"))
	password := sockr.PayloadAs[string](c.Payload, "password")
	ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
	defer cancel()

	res, err := telegram.VerifyAuth2FA(ctx, authID, password)
	if err != nil {
		logger.Errorf("[TelegramAuth] Verify2FA failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status":      "ok",
		"auth_status": res.Status,
		"user":        res.User,
	})
}

func handleTelegramCancelAuth(c *sockr.Ctx) {
	authID := strings.TrimSpace(sockr.PayloadAs[string](c.Payload, "auth_id"))
	telegram.CancelAuth(authID)
	c.Write(sockr.Msg{"status": "ok"})
}

func handleTelegramAuthStatus(c *sockr.Ctx) {
	cfg := resolveTelegramConfigFromPayload(c)
	probe := sockr.PayloadAs[bool](c.Payload, "probe")
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()

	res := telegram.GetAuthStatus(ctx, cfg, probe)
	c.Write(sockr.Msg{
		"status":       "ok",
		"authorized":   res.Authorized,
		"session_file": res.SessionFile,
		"user":         res.User,
		"message":      res.Message,
	})
}

func handleTelegramListChats(c *sockr.Ctx) {
	cfg := resolveTelegramConfigFromPayload(c)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	chats, err := telegram.ListChats(ctx, cfg)
	if err != nil {
		logger.Errorf("[TelegramAuth] ListChats failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{
		"status": "ok",
		"chats":  chats,
	})
}

func handleTelegramLogout(c *sockr.Ctx) {
	cfg := resolveTelegramConfigFromPayload(c)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	if err := telegram.Logout(ctx, cfg); err != nil {
		logger.Errorf("[TelegramAuth] Logout failed: %v", err)
		c.Write(sockr.Msg{"status": "error", "message": err.Error()})
		return
	}
	c.Write(sockr.Msg{"status": "ok", "message": "Signed out of Telegram"})
}
