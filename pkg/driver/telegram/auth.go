package telegram

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"time"

	gotdtelegram "github.com/gotd/td/telegram"
	"github.com/gotd/td/telegram/auth"
	"github.com/gotd/td/tg"

	"uploaderplus/internal/config"
	"uploaderplus/pkg/logger"
)

const telegramAuthSessionTTL = 10 * time.Minute

type pendingAuthSession struct {
	id            string
	sessionKey    string
	sessionPath   string
	phone         string
	phoneCodeHash string
	stage         string // "code_sent" | "password_required"
	passwordHint  string
	client        *gotdtelegram.Client
	createdAt     time.Time
	lastActivity  time.Time
	mu            sync.Mutex
}

func (s *pendingAuthSession) close() {
	if s == nil || s.client == nil {
		return
	}
	_ = s.client.Close()
	s.client = nil
}

var (
	authSessionsMu sync.Mutex
	authSessions   = make(map[string]*pendingAuthSession)
)

// AuthSendCodeResult is returned when requesting a Telegram MTProto login code.
type AuthSendCodeResult struct {
	AuthID            string            `json:"auth_id"`
	Status            string            `json:"status"` // "code_sent" | "authorized"
	DeliveryType      string            `json:"delivery_type,omitempty"`
	AlreadyAuthorized bool              `json:"already_authorized"`
	User              *TelegramUserInfo `json:"user,omitempty"`
}

// AuthVerifyResult is returned after submitting the OTP code or 2FA cloud password.
type AuthVerifyResult struct {
	AuthID       string            `json:"auth_id,omitempty"`
	Status       string            `json:"status"` // "authorized" | "2fa_required"
	PasswordHint string            `json:"password_hint,omitempty"`
	User         *TelegramUserInfo `json:"user,omitempty"`
}

// AuthStatusResult reports the current authorization status of a Telegram account.
type AuthStatusResult struct {
	Authorized  bool              `json:"authorized"`
	SessionFile bool              `json:"session_file"`
	User        *TelegramUserInfo `json:"user,omitempty"`
	Message     string            `json:"message,omitempty"`
}

func generateAuthID() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return fmt.Sprintf("tg_%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(b[:])
}

func reapExpiredAuthSessions() {
	now := time.Now()
	var expired []*pendingAuthSession

	authSessionsMu.Lock()
	for id, sess := range authSessions {
		sess.mu.Lock()
		isOld := now.Sub(sess.lastActivity) > telegramAuthSessionTTL
		sess.mu.Unlock()
		if isOld {
			expired = append(expired, sess)
			delete(authSessions, id)
		}
	}
	authSessionsMu.Unlock()

	for _, sess := range expired {
		sess.mu.Lock()
		sess.close()
		sess.mu.Unlock()
	}
}

// CloseAllAuthSessions closes and removes all pending interactive auth flows.
func CloseAllAuthSessions() {
	var all []*pendingAuthSession
	authSessionsMu.Lock()
	for id, sess := range authSessions {
		all = append(all, sess)
		delete(authSessions, id)
	}
	authSessionsMu.Unlock()

	for _, sess := range all {
		sess.mu.Lock()
		sess.close()
		sess.mu.Unlock()
	}
}

func describeSentCodeType(t tg.AuthSentCodeTypeClass) string {
	switch t.(type) {
	case *tg.AuthSentCodeTypeApp:
		return "Telegram app message"
	case *tg.AuthSentCodeTypeSMS:
		return "SMS"
	case *tg.AuthSentCodeTypeCall:
		return "Phone call"
	case *tg.AuthSentCodeTypeFlashCall:
		return "Flash call"
	case *tg.AuthSentCodeTypeEmailCode:
		return "Email"
	default:
		return "Telegram"
	}
}

// StartAuthSendCode initiates MTProto user authentication by sending a verification code to the phone number.
func StartAuthSendCode(ctx context.Context, cfg config.UploadConfig) (*AuthSendCodeResult, error) {
	startClientReaper()

	appID, appHash, phone, _, err := ParseCredentials(cfg)
	if err != nil {
		return nil, err
	}
	if phone == "" {
		return nil, fmt.Errorf("Phone number (in international format, e.g. +14155552671) is required")
	}

	if err := ensureSessionDir(); err != nil {
		return nil, fmt.Errorf("failed to create Telegram session directory: %w", err)
	}

	sessionKey := SessionKey(cfg)
	sessionPath := SessionFilePath(cfg)
	hydrateSessionFromCookie(cfg, sessionPath)

	// Close any existing pooled client or stale pending auth flow for the same account
	InvalidateClient(cfg)
	cancelPendingForSessionKey(sessionKey)

	connectCtx, cancel := context.WithTimeout(ctx, telegramConnectTimeout)
	defer cancel()

	cli, err := gotdtelegram.Connect(connectCtx, appID, appHash, newGotdOptions(sessionPath))
	if err != nil {
		logger.Errorf("[Telegram] StartAuthSendCode: Connect failed: %v", err)
		return nil, fmt.Errorf("failed to connect to Telegram: %w", err)
	}

	status, err := cli.Auth().Status(connectCtx)
	if err != nil {
		_ = cli.Close()
		return nil, fmt.Errorf("failed to query Telegram auth status: %w", err)
	}
	if status.Authorized {
		self, _ := cli.Self(connectCtx)
		_ = cli.Close()
		return &AuthSendCodeResult{
			Status:            "authorized",
			AlreadyAuthorized: true,
			User:              userToInfo(self),
		}, nil
	}

	sent, err := cli.Auth().SendCode(connectCtx, phone, auth.SendCodeOptions{})
	if err != nil {
		_ = cli.Close()
		return nil, fmt.Errorf("Telegram SendCode failed: %w", err)
	}

	switch s := sent.(type) {
	case *tg.AuthSentCodeSuccess:
		self, _ := cli.Self(connectCtx)
		_ = cli.Close()
		return &AuthSendCodeResult{
			Status:            "authorized",
			AlreadyAuthorized: true,
			User:              userToInfo(self),
		}, nil

	case *tg.AuthSentCode:
		authID := generateAuthID()
		sess := &pendingAuthSession{
			id:            authID,
			sessionKey:    sessionKey,
			sessionPath:   sessionPath,
			phone:         phone,
			phoneCodeHash: s.PhoneCodeHash,
			stage:         "code_sent",
			client:        cli,
			createdAt:     time.Now(),
			lastActivity:  time.Now(),
		}
		authSessionsMu.Lock()
		authSessions[authID] = sess
		authSessionsMu.Unlock()

		return &AuthSendCodeResult{
			AuthID:       authID,
			Status:       "code_sent",
			DeliveryType: describeSentCodeType(s.Type),
		}, nil

	default:
		_ = cli.Close()
		return nil, fmt.Errorf("unexpected SendCode response type from Telegram")
	}
}

func cancelPendingForSessionKey(sessionKey string) {
	var matched []*pendingAuthSession
	authSessionsMu.Lock()
	for id, sess := range authSessions {
		if sess.sessionKey == sessionKey {
			matched = append(matched, sess)
			delete(authSessions, id)
		}
	}
	authSessionsMu.Unlock()
	for _, sess := range matched {
		sess.mu.Lock()
		sess.close()
		sess.mu.Unlock()
	}
}

// VerifyAuthCode verifies the OTP code sent to Telegram/SMS. If 2FA is enabled on the account,
// it returns Status="2fa_required" with PasswordHint and keeps the MTProto session alive for VerifyAuth2FA.
func VerifyAuthCode(ctx context.Context, authID, code string) (*AuthVerifyResult, error) {
	authID = strings.TrimSpace(authID)
	code = strings.TrimSpace(strings.ReplaceAll(code, "-", ""))
	code = strings.ReplaceAll(code, " ", "")
	if authID == "" || code == "" {
		return nil, fmt.Errorf("auth_id and verification code are required")
	}

	authSessionsMu.Lock()
	sess, ok := authSessions[authID]
	authSessionsMu.Unlock()
	if !ok || sess == nil {
		return nil, fmt.Errorf("verification session expired or not found — please click 'Send Code' again")
	}

	sess.mu.Lock()
	defer sess.mu.Unlock()

	if sess.client == nil {
		removeAuthSession(authID)
		return nil, fmt.Errorf("Telegram auth connection closed — please click 'Send Code' again")
	}
	sess.lastActivity = time.Now()

	opCtx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()

	_, err := sess.client.Auth().SignIn(opCtx, sess.phone, code, sess.phoneCodeHash)
	if err != nil {
		if errors.Is(err, auth.ErrPasswordAuthNeeded) {
			hint := ""
			if pwdInfo, pErr := sess.client.API().AccountGetPassword(opCtx); pErr == nil && pwdInfo != nil {
				hint = pwdInfo.Hint
			}
			sess.stage = "password_required"
			sess.passwordHint = hint
			return &AuthVerifyResult{
				AuthID:       authID,
				Status:       "2fa_required",
				PasswordHint: hint,
			}, nil
		}
		return nil, fmt.Errorf("Telegram code verification failed: %w", err)
	}

	self, _ := sess.client.Self(opCtx)
	sess.close()
	removeAuthSession(authID)

	return &AuthVerifyResult{
		Status: "authorized",
		User:   userToInfo(self),
	}, nil
}

// VerifyAuth2FA completes MTProto login by verifying the user's Telegram Two-Step Verification password (SRP).
func VerifyAuth2FA(ctx context.Context, authID, password string) (*AuthVerifyResult, error) {
	authID = strings.TrimSpace(authID)
	if authID == "" || password == "" {
		return nil, fmt.Errorf("auth_id and 2FA cloud password are required")
	}

	authSessionsMu.Lock()
	sess, ok := authSessions[authID]
	authSessionsMu.Unlock()
	if !ok || sess == nil {
		return nil, fmt.Errorf("2FA session expired or not found — please click 'Send Code' again")
	}

	sess.mu.Lock()
	defer sess.mu.Unlock()

	if sess.client == nil {
		removeAuthSession(authID)
		return nil, fmt.Errorf("Telegram auth connection closed — please click 'Send Code' again")
	}
	sess.lastActivity = time.Now()

	opCtx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()

	if _, err := sess.client.Auth().Password(opCtx, password); err != nil {
		return nil, fmt.Errorf("Telegram 2FA password verification failed: %w", err)
	}

	self, _ := sess.client.Self(opCtx)
	sess.close()
	removeAuthSession(authID)

	return &AuthVerifyResult{
		Status: "authorized",
		User:   userToInfo(self),
	}, nil
}

// CancelAuth closes and discards an in-progress interactive login flow.
func CancelAuth(authID string) {
	authID = strings.TrimSpace(authID)
	if authID == "" {
		return
	}
	authSessionsMu.Lock()
	sess, ok := authSessions[authID]
	if ok {
		delete(authSessions, authID)
	}
	authSessionsMu.Unlock()

	if ok && sess != nil {
		sess.mu.Lock()
		sess.close()
		sess.mu.Unlock()
	}
}

func removeAuthSession(authID string) {
	authSessionsMu.Lock()
	delete(authSessions, authID)
	authSessionsMu.Unlock()
}

// GetAuthStatus checks whether a valid Telegram session exists for the given credentials.
// If probe is true and a session file exists, it verifies live authorization and returns user info.
func GetAuthStatus(ctx context.Context, cfg config.UploadConfig, probe bool) *AuthStatusResult {
	_, _, _, _, err := ParseCredentials(cfg)
	if err != nil {
		return &AuthStatusResult{
			Authorized: false,
			Message:    err.Error(),
		}
	}

	sessionPath := SessionFilePath(cfg)
	hydrateSessionFromCookie(cfg, sessionPath)
	info, statErr := os.Stat(sessionPath)
	hasFile := statErr == nil && info.Size() > 0
	if !hasFile {
		return &AuthStatusResult{
			Authorized:  false,
			SessionFile: false,
			Message:     "Not signed in",
		}
	}

	if !probe {
		return &AuthStatusResult{
			Authorized:  true,
			SessionFile: true,
			Message:     "Session file present",
		}
	}

	pc, err := acquireClient(ctx, cfg)
	if err != nil {
		return &AuthStatusResult{
			Authorized:  false,
			SessionFile: true,
			Message:     err.Error(),
		}
	}
	pc.touch()

	opCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	self, err := pc.client.Self(opCtx)
	if err != nil {
		return &AuthStatusResult{
			Authorized:  false,
			SessionFile: true,
			Message:     err.Error(),
		}
	}

	return &AuthStatusResult{
		Authorized:  true,
		SessionFile: true,
		User:        userToInfo(self),
		Message:     "Signed in",
	}
}

// Logout logs out the MTProto session on Telegram servers (best-effort) and deletes the local session file.
func Logout(ctx context.Context, cfg config.UploadConfig) error {
	sessionPath := SessionFilePath(cfg)
	sessionKey := SessionKey(cfg)
	cancelPendingForSessionKey(sessionKey)

	// Try graceful server-side logout if a session exists
	if info, err := os.Stat(sessionPath); err == nil && info.Size() > 0 {
		if pc, err := acquireClient(ctx, cfg); err == nil {
			opCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
			_, _ = pc.client.LogOut(opCtx)
			cancel()
		}
	}

	InvalidateClient(cfg)
	if err := os.Remove(sessionPath); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("failed to remove Telegram session file: %w", err)
	}
	return nil
}
