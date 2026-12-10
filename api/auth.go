package api

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"

	"uploaderplus/internal/config"
	"uploaderplus/internal/notifications"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/persistence"
	"uploaderplus/pkg/logger"
)

var (
	sessionsMu         sync.RWMutex
	activeSessions     = make(map[string]time.Time) // keyed by SHA-256 hex of raw token
	sessionLastPersist = make(map[string]time.Time) // throttles sliding expiry DB writes
	sessionCleanupOnce sync.Once
)

func hashSessionToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// LoadPersistedSessions restores active non-expired sessions from SQLite into memory on app startup
// so users stay signed in after closing and relaunching Uploader Plus.
func LoadPersistedSessions() {
	now := time.Now()
	loaded, err := persistence.LoadActiveAuthSessions(now.Unix())
	if err != nil {
		logger.Warnf("[Auth] LoadPersistedSessions failed: %v", err)
		return
	}
	if len(loaded) == 0 {
		return
	}
	sessionsMu.Lock()
	for hash, expUnix := range loaded {
		exp := time.Unix(expUnix, 0)
		if exp.After(now) {
			activeSessions[hash] = exp
			sessionLastPersist[hash] = now
		}
	}
	sessionsMu.Unlock()
	logger.Infof("[Auth] Restored %d active session(s) from SQLite", len(loaded))
}

const (
	sessionDuration = 30 * 24 * time.Hour

	envAuthUsername = "UP_AUTH_USERNAME"
	envAuthPassword = "UP_AUTH_PASSWORD"
	envAuthDisabled = "UP_AUTH_DISABLED"
)

// StartSessionCleanup starts a context-controlled periodic cleanup worker for expired sessions.
func StartSessionCleanup(ctx context.Context) {
	if ctx == nil {
		ctx = context.Background()
	}
	sessionCleanupOnce.Do(func() {
		go func() {
			ticker := time.NewTicker(1 * time.Hour)
			defer ticker.Stop()
			for {
				select {
				case <-ctx.Done():
					return
				case <-ticker.C:
					sessionsMu.Lock()
					now := time.Now()
					for tokenHash, expiresAt := range activeSessions {
						if now.After(expiresAt) {
							delete(activeSessions, tokenHash)
							delete(sessionLastPersist, tokenHash)
						}
					}
					sessionsMu.Unlock()
					_ = persistence.DeleteExpiredAuthSessions(now.Unix())
				}
			}
		}()
	})
}

func isBcryptHash(s string) bool {
	return strings.HasPrefix(s, "$2a$") || strings.HasPrefix(s, "$2b$") || strings.HasPrefix(s, "$2y$")
}

func hashPassword(plain string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(plain), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

func verifyPassword(stored, provided string) bool {
	stored = strings.TrimSpace(stored)
	provided = strings.TrimSpace(provided)
	if stored == "" {
		return false
	}
	if isBcryptHash(stored) {
		return bcrypt.CompareHashAndPassword([]byte(stored), []byte(provided)) == nil
	}
	expectedPlain := obscure.Reveal(stored)
	return subtle.ConstantTimeCompare([]byte(expectedPlain), []byte(provided)) == 1
}

// resolveCredentials returns the effective username, stored secret (bcrypt hash or legacy secret),
// and the backing source ("env", "sqlite", or "config").
func resolveCredentials() (username string, secret string, source string) {
	envUser := strings.TrimSpace(os.Getenv(envAuthUsername))
	envPass := strings.TrimSpace(os.Getenv(envAuthPassword))
	if envUser != "" || envPass != "" {
		if envUser == "" {
			envUser = "admin"
		}
		if envPass == "" {
			envPass = "admin"
		}
		return envUser, envPass, "env"
	}

	if rec, err := persistence.GetAuthCredentials(); err == nil && rec != nil {
		u := strings.TrimSpace(rec.Username)
		if u == "" {
			u = "admin"
		}
		return u, rec.PasswordHash, "sqlite"
	}

	appCfg, err := config.GetAppConfig()
	if err != nil || appCfg == nil {
		return "admin", "admin", "config"
	}

	user := strings.TrimSpace(appCfg.AuthUsername)
	if user == "" {
		user = "admin"
	}
	pass := strings.TrimSpace(appCfg.AuthPassword)
	if pass == "" {
		pass = "admin"
	}
	return user, pass, "config"
}

// InitAuthStore ensures admin credentials are stored as a bcrypt hash in SQLite (data/uploaderplus.db).
// On first startup, it migrates any existing AuthUsername/AuthPassword from config.toml (plain, obscured,
// or bcrypt) into SQLite and removes the credentials from config.toml so no secrets remain on disk there.
func InitAuthStore() {
	if persistence.GetSharedDB() == nil {
		return
	}

	existing, err := persistence.GetAuthCredentials()
	if err != nil {
		logger.Errorf("[Auth] InitAuthStore: persistence.GetAuthCredentials failed: %v", err)
		return
	}

	if existing != nil {
		// Ensure legacy credentials are scrubbed from config.toml if still present
		scrubLegacyConfigCredentials()
		LoadPersistedSessions()
		return
	}

	// Seed SQLite from legacy config.toml if configured, otherwise default admin/admin
	seedUser := "admin"
	seedSecret := "admin"
	migratedFromConfig := false

	if appCfg, err := config.GetAppConfig(); err == nil && appCfg != nil {
		if u := strings.TrimSpace(appCfg.AuthUsername); u != "" {
			seedUser = u
			migratedFromConfig = true
		}
		if p := strings.TrimSpace(appCfg.AuthPassword); p != "" {
			seedSecret = p
			migratedFromConfig = true
		}
	}

	var passwordHash string
	if isBcryptHash(seedSecret) {
		passwordHash = seedSecret
	} else {
		plain := obscure.Reveal(seedSecret)
		h, err := hashPassword(plain)
		if err != nil {
			logger.Errorf("[Auth] InitAuthStore: hashPassword failed: %v", err)
			return
		}
		passwordHash = h
	}

	if err := persistence.SaveAuthCredentials(seedUser, passwordHash); err != nil {
		logger.Errorf("[Auth] InitAuthStore: persistence.SaveAuthCredentials failed: %v", err)
		return
	}

	if migratedFromConfig {
		scrubLegacyConfigCredentials()
		logger.Infof("[Auth] Migrated Web Console credentials for %q from config.toml into SQLite (bcrypt)", seedUser)
	} else {
		logger.Infof("[Auth] Initialized default Web Console credentials for %q in SQLite (bcrypt)", seedUser)
	}
	LoadPersistedSessions()
}

func scrubLegacyConfigCredentials() {
	appCfg, err := config.GetAppConfig()
	if err != nil || appCfg == nil {
		return
	}
	if appCfg.AuthUsername == "" && appCfg.AuthPassword == "" {
		return
	}
	cleaned := *appCfg
	cleaned.AuthUsername = ""
	cleaned.AuthPassword = ""
	if err := config.SaveAppConfig(&cleaned); err != nil {
		logger.Warnf("[Auth] Failed to scrub legacy credentials from config.toml: %v", err)
	}
}

// IsAuthRequired checks whether authentication is required to access the Web UI and API.
// Fails closed on unexpected database errors so transient SQLite issues never disable auth.
func IsAuthRequired() bool {
	if strings.EqualFold(strings.TrimSpace(os.Getenv(envAuthDisabled)), "true") {
		return false
	}
	if strings.TrimSpace(os.Getenv(envAuthUsername)) != "" || strings.TrimSpace(os.Getenv(envAuthPassword)) != "" {
		return true
	}
	if rec, err := persistence.GetAuthCredentials(); err == nil && rec != nil {
		return true
	} else if err != nil && !strings.Contains(err.Error(), "no rows") && !strings.Contains(err.Error(), "not initialized") {
		logger.Errorf("[Auth] IsAuthRequired: database check failed, failing closed: %v", err)
		return true
	}

	appCfg, err := config.GetAppConfig()
	if err != nil || appCfg == nil {
		return true
	}
	// When SQLite is not active, open access is allowed only if both config fields are explicitly empty
	if strings.TrimSpace(appCfg.AuthUsername) == "" && strings.TrimSpace(appCfg.AuthPassword) == "" {
		return false
	}
	return true
}

const maxActiveSessions = 1000

// CreateSession generates a new 32-byte secure session token and persists its hash in memory and SQLite.
func CreateSession() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		logger.Errorf("[Auth] CreateSession: crypto/rand.Read failed: %v", err)
		return ""
	}
	token := hex.EncodeToString(b)
	tokenHash := hashSessionToken(token)
	now := time.Now()
	expiresAt := now.Add(sessionDuration)

	sessionsMu.Lock()
	if len(activeSessions) >= maxActiveSessions {
		for k, exp := range activeSessions {
			if now.After(exp) {
				delete(activeSessions, k)
				delete(sessionLastPersist, k)
			}
		}
		if len(activeSessions) >= maxActiveSessions {
			var oldestKey string
			var oldestExp time.Time
			for k, exp := range activeSessions {
				if oldestKey == "" || exp.Before(oldestExp) {
					oldestKey = k
					oldestExp = exp
				}
			}
			if oldestKey != "" {
				delete(activeSessions, oldestKey)
				delete(sessionLastPersist, oldestKey)
				_ = persistence.DeleteAuthSession(oldestKey)
			}
		}
	}
	activeSessions[tokenHash] = expiresAt
	sessionLastPersist[tokenHash] = now
	sessionsMu.Unlock()

	_ = persistence.SaveAuthSession(tokenHash, expiresAt.Unix())

	return token
}

// RevokeSession removes a session token from memory and SQLite and disconnects matching WS clients.
func RevokeSession(token string) {
	if token == "" {
		return
	}
	tokenHash := hashSessionToken(token)
	sessionsMu.Lock()
	delete(activeSessions, tokenHash)
	delete(sessionLastPersist, tokenHash)
	sessionsMu.Unlock()
	_ = persistence.DeleteAuthSession(tokenHash)
	if automotionHub != nil {
		automotionHub.DisconnectByToken(token)
	}
}

// RevokeAllSessions invalidates every active session in memory and SQLite, disconnects active WS clients, and returns the count removed.
func RevokeAllSessions() int {
	sessionsMu.Lock()
	count := len(activeSessions)
	activeSessions = make(map[string]time.Time)
	sessionLastPersist = make(map[string]time.Time)
	sessionsMu.Unlock()
	_ = persistence.DeleteAllAuthSessions()
	if automotionHub != nil {
		automotionHub.DisconnectAllExcept("")
	}
	return count
}

// ValidateSessionToken verifies whether the provided token matches an active, non-expired session.
func ValidateSessionToken(token string) bool {
	if !IsAuthRequired() {
		return true
	}
	if strings.TrimSpace(token) == "" {
		return false
	}

	tokenHash := hashSessionToken(token)
	now := time.Now()

	sessionsMu.Lock()
	expiresAt, exists := activeSessions[tokenHash]
	if !exists {
		sessionsMu.Unlock()
		// Fallback lookup in SQLite in case sessions were persisted before memory cache warmed
		dbExpUnix, found, err := persistence.GetAuthSession(tokenHash)
		if err != nil || !found {
			return false
		}
		dbExp := time.Unix(dbExpUnix, 0)
		if now.After(dbExp) {
			_ = persistence.DeleteAuthSession(tokenHash)
			return false
		}
		sessionsMu.Lock()
		expiresAt = dbExp
		activeSessions[tokenHash] = expiresAt
		sessionLastPersist[tokenHash] = now
	}

	if now.After(expiresAt) {
		delete(activeSessions, tokenHash)
		delete(sessionLastPersist, tokenHash)
		sessionsMu.Unlock()
		_ = persistence.DeleteAuthSession(tokenHash)
		return false
	}

	// Slide session expiration (throttle SQLite writes to once per hour per session)
	newExp := now.Add(sessionDuration)
	activeSessions[tokenHash] = newExp
	shouldPersist := now.Sub(sessionLastPersist[tokenHash]) >= time.Hour
	if shouldPersist {
		sessionLastPersist[tokenHash] = now
	}
	sessionsMu.Unlock()

	if shouldPersist {
		_ = persistence.SaveAuthSession(tokenHash, newExp.Unix())
	}
	return true
}

// ExtractToken retrieves the authentication token from Cookie, Authorization Header, or query param.
func ExtractToken(r *http.Request) string {
	if r == nil {
		return ""
	}
	if c, err := r.Cookie("up_session"); err == nil && c.Value != "" {
		return c.Value
	}
	if t := r.Header.Get("X-Auth-Token"); t != "" {
		return t
	}
	if auth := r.Header.Get("Authorization"); strings.HasPrefix(auth, "Bearer ") {
		return strings.TrimPrefix(auth, "Bearer ")
	}
	if t := r.URL.Query().Get("token"); t != "" {
		return t
	}
	return ""
}

// RequireAuth wraps an http.HandlerFunc to enforce session validation.
func RequireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token := ExtractToken(r)
		if !ValidateSessionToken(token) {
			http.Error(w, `{"status":"error","message":"Unauthorized"}`, http.StatusUnauthorized)
			return
		}
		next(w, r)
	}
}

// LoginRequest represents incoming login credentials.
type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func isHTTPSRequest(r *http.Request) bool {
	if r == nil {
		return false
	}
	return r.TLS != nil || strings.EqualFold(strings.TrimSpace(r.Header.Get("X-Forwarded-Proto")), "https")
}

func setSessionCookie(w http.ResponseWriter, r *http.Request, token string) {
	http.SetCookie(w, &http.Cookie{
		Name:     "up_session",
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   isHTTPSRequest(r),
		SameSite: http.SameSiteLaxMode,
		Expires:  time.Now().Add(sessionDuration),
		MaxAge:   int(sessionDuration.Seconds()),
	})
}

// HandleLogin processes user login requests and issues session cookies.
func HandleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		logger.Errorf("[Auth] HandleLogin: json.NewDecoder(r.Body).Decode failed: %v", err)
		http.Error(w, `{"status":"error","message":"Invalid request payload"}`, http.StatusBadRequest)
		return
	}

	if !IsAuthRequired() {
		token := CreateSession()
		setSessionCookie(w, r, token)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "ok", "token": token})
		return
	}

	expectedUser, storedSecret, _ := resolveCredentials()
	providedUser := strings.TrimSpace(req.Username)
	if providedUser == "" {
		providedUser = "admin"
	}
	providedPass := strings.TrimSpace(req.Password)

	userMatch := subtle.ConstantTimeCompare([]byte(expectedUser), []byte(providedUser)) == 1
	passMatch := verifyPassword(storedSecret, providedPass)

	if !userMatch || !passMatch {
		time.Sleep(300 * time.Millisecond) // Mitigation against high-speed brute-force
		logger.Warnf("[Auth] Failed login attempt for user %q from %s", req.Username, r.RemoteAddr)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusUnauthorized)
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Invalid username or password"})
		return
	}

	token := CreateSession()
	setSessionCookie(w, r, token)

	logger.Infof("[Auth] Successful login for user %q from %s", providedUser, r.RemoteAddr)
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"status": "ok", "token": token})
}

// HandleObscureTool provides an authenticated utility endpoint to obscure or reveal secrets with rclone AES-256-CTR.
func HandleObscureTool(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var req struct {
		Action string `json:"action"` // "obscure" or "reveal"
		Text   string `json:"text"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		logger.Errorf("[Auth] HandleObscureTool: json.NewDecoder(r.Body).Decode failed: %v", err)
		http.Error(w, `{"status":"error","message":"Invalid request payload"}`, http.StatusBadRequest)
		return
	}

	var result string
	switch strings.ToLower(req.Action) {
	case "reveal":
		result = obscure.Reveal(req.Text)
	default:
		result = obscure.Obscure(req.Text)
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"status": "ok",
		"action": req.Action,
		"result": result,
	})
}

// HandleLogout clears the user session and expires the session cookie.
func HandleLogout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	token := ExtractToken(r)
	RevokeSession(token)

	http.SetCookie(w, &http.Cookie{
		Name:     "up_session",
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   isHTTPSRequest(r),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"status": "ok"})
}

// ChangeCredentialsRequest represents a request to update the Web UI & API username and/or password.
type ChangeCredentialsRequest struct {
	CurrentPassword string `json:"current_password"`
	NewUsername     string `json:"new_username"`
	NewPassword     string `json:"new_password"`
	ConfirmPassword string `json:"confirm_password,omitempty"`
	RevokeOthers    *bool  `json:"revoke_others,omitempty"`
}

// HandleChangeCredentials verifies the current password and updates credentials using a one-way bcrypt hash
// stored in SQLite (data/uploaderplus.db), or falls back to config.toml if SQLite is not attached.
func HandleChangeCredentials(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Method not allowed"})
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	var req ChangeCredentialsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		logger.Errorf("[Auth] HandleChangeCredentials: json.NewDecoder(r.Body).Decode failed: %v", err)
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Invalid request payload"})
		return
	}

	expectedUser, storedSecret, source := resolveCredentials()

	if source == "env" {
		w.WriteHeader(http.StatusConflict)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":  "error",
			"message": "Credentials are managed via environment variables (UP_AUTH_USERNAME / UP_AUTH_PASSWORD) and cannot be changed from the UI",
		})
		return
	}

	if IsAuthRequired() {
		providedCurrent := strings.TrimSpace(req.CurrentPassword)
		if !verifyPassword(storedSecret, providedCurrent) {
			time.Sleep(300 * time.Millisecond)
			logger.Warnf("[Auth] Failed credential update attempt (invalid current password) from %s", r.RemoteAddr)
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Current password is incorrect"})
			return
		}
	}

	newUsername := strings.TrimSpace(req.NewUsername)
	if newUsername == "" {
		newUsername = expectedUser
	}
	if len(newUsername) > 64 {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Username must be 64 characters or fewer"})
		return
	}
	if strings.ContainsAny(newUsername, " \t\r\n") {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Username cannot contain whitespace"})
		return
	}

	newPassword := strings.TrimSpace(req.NewPassword)
	confirmPassword := strings.TrimSpace(req.ConfirmPassword)
	if newPassword != "" {
		if len(newPassword) < 4 {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "New password must be at least 4 characters"})
			return
		}
		if len(newPassword) > 128 {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "New password must be 128 characters or fewer"})
			return
		}
		if req.ConfirmPassword != "" && newPassword != confirmPassword {
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "New password and confirmation do not match"})
			return
		}
	}

	usernameChanged := newUsername != expectedUser
	passwordChanged := newPassword != "" && !verifyPassword(storedSecret, newPassword)
	if !usernameChanged && !passwordChanged {
		w.WriteHeader(http.StatusBadRequest)
		_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Please enter a new username or a different password"})
		return
	}

	// Produce a bcrypt password hash for durable storage
	var finalHash string
	if newPassword != "" {
		h, err := hashPassword(newPassword)
		if err != nil {
			logger.Errorf("[Auth] HandleChangeCredentials: hashPassword failed: %v", err)
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Failed to hash new password"})
			return
		}
		finalHash = h
	} else if isBcryptHash(storedSecret) {
		finalHash = storedSecret
	} else {
		h, err := hashPassword(obscure.Reveal(storedSecret))
		if err != nil {
			logger.Errorf("[Auth] HandleChangeCredentials: hashPassword existing failed: %v", err)
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Failed to upgrade password hash"})
			return
		}
		finalHash = h
	}

	savedSource := "config"
	if persistence.GetSharedDB() != nil {
		if err := persistence.SaveAuthCredentials(newUsername, finalHash); err != nil {
			logger.Errorf("[Auth] HandleChangeCredentials: persistence.SaveAuthCredentials failed: %v", err)
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Failed to save updated credentials"})
			return
		}
		scrubLegacyConfigCredentials()
		savedSource = "sqlite"
	} else {
		currentCfg, err := config.GetAppConfig()
		if err != nil || currentCfg == nil {
			def := config.GetDefaultAppConfig()
			currentCfg = &def
		}
		updated := *currentCfg
		updated.AuthUsername = newUsername
		updated.AuthPassword = finalHash
		config.EnsureAppDefaults(&updated)
		if err := config.SaveAppConfig(&updated); err != nil {
			logger.Errorf("[Auth] HandleChangeCredentials: config.SaveAppConfig failed: %v", err)
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "error", "message": "Failed to save updated credentials"})
			return
		}
	}

	revokeOthers := passwordChanged
	if req.RevokeOthers != nil {
		revokeOthers = *req.RevokeOthers
	}

	var newToken string
	sessionRotated := false
	if revokeOthers {
		RevokeAllSessions()
		newToken = CreateSession()
		sessionRotated = true
		setSessionCookie(w, r, newToken)
	}

	var changeSummary string
	switch {
	case usernameChanged && passwordChanged:
		changeSummary = "Username and password updated successfully"
	case usernameChanged:
		changeSummary = "Username updated successfully"
	default:
		changeSummary = "Password updated successfully"
	}

	notifications.PublishAndLog(notifications.Notification{
		Type:        notifications.EventSystemAlert,
		Category:    notifications.CategorySystem,
		Severity:    notifications.SeveritySuccess,
		Title:       "Account Credentials Updated",
		Message:     fmt.Sprintf("%s (store=%s, sessionsRevoked=%v).", changeSummary, savedSource, sessionRotated),
		Host:        "Security",
		ActionLabel: "Security Settings",
		ActionHref:  "/settings",
	})

	// Broadcast sanitized settings update so open Settings tabs reflect the new username
	settingsHubMu.RLock()
	h := settingsHub
	settingsHubMu.RUnlock()
	if h != nil {
		if appCfg, err := config.GetAppConfig(); err == nil && appCfg != nil {
			h.BroadcastEvent("settings/updated", map[string]any{
				"status":                "ok",
				"settings":              sanitizeSettingsForUI(*appCfg),
				"resolved_download_dir": config.GetDownloadDir(),
			})
		}
	}

	resp := map[string]any{
		"status":          "ok",
		"message":         changeSummary,
		"username":        newUsername,
		"auth_source":     savedSource,
		"session_rotated": sessionRotated,
	}
	if newToken != "" {
		resp["token"] = newToken
	}
	_ = json.NewEncoder(w).Encode(resp)
}

// HandleAuthStatus reports current authentication status to the frontend.
func HandleAuthStatus(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	token := ExtractToken(r)
	authenticated := ValidateSessionToken(token)
	resp := map[string]any{
		"status":        "ok",
		"auth_required": IsAuthRequired(),
		"authenticated": authenticated,
	}
	if authenticated {
		user, _, source := resolveCredentials()
		resp["username"] = user
		resp["auth_source"] = source
	}
	_ = json.NewEncoder(w).Encode(resp)
}
