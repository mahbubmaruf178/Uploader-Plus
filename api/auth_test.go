package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"uploaderplus/internal/config"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/persistence"
)

func TestAuth_SessionLifecycle(t *testing.T) {
	defer os.Remove("config.toml")
	// 1. Without username and password set in config
	cfg := config.GetDefaultAppConfig()
	cfg.AuthUsername = ""
	cfg.AuthPassword = ""
	_ = config.SaveAppConfig(&cfg)

	if IsAuthRequired() {
		t.Fatalf("Expected IsAuthRequired() to be false when credentials are explicitly empty")
	}

	// Should validate true when no password is required
	if !ValidateSessionToken("random_non_existent_token") {
		t.Fatalf("Expected ValidateSessionToken to return true when auth is disabled")
	}

	// 2. With password set in config
	cfg.AuthUsername = "admin"
	cfg.AuthPassword = "SuperSecretPassword123"
	_ = config.SaveAppConfig(&cfg)

	if !IsAuthRequired() {
		t.Fatalf("Expected IsAuthRequired() to be true when credentials are set")
	}

	// Non-existent token should fail
	if ValidateSessionToken("invalid_token") {
		t.Fatalf("Expected ValidateSessionToken to return false for invalid token")
	}

	// Create valid session
	token := CreateSession()
	if token == "" {
		t.Fatalf("Expected non-empty token from CreateSession")
	}

	if !ValidateSessionToken(token) {
		t.Fatalf("Expected ValidateSessionToken to return true for active session")
	}

	// Revoke session
	RevokeSession(token)
	if ValidateSessionToken(token) {
		t.Fatalf("Expected ValidateSessionToken to return false after RevokeSession")
	}
}

func TestAuth_HandleLoginAndLogout(t *testing.T) {
	cfg := config.GetDefaultAppConfig()
	cfg.AuthUsername = "admin"
	cfg.AuthPassword = "AdminPassword456"
	_ = config.SaveAppConfig(&cfg)
	defer func() {
		def := config.GetDefaultAppConfig()
		_ = config.SaveAppConfig(&def)
		_ = os.Remove("config.toml")
	}()

	// 1. Incorrect password attempt
	body, _ := json.Marshal(map[string]string{"username": "admin", "password": "WrongPassword"})
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(body))
	rec := httptest.NewRecorder()

	HandleLogin(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("Expected HTTP 401 for wrong password, got %d", rec.Code)
	}

	// 2. Incorrect username attempt
	body, _ = json.Marshal(map[string]string{"username": "wronguser", "password": "AdminPassword456"})
	req = httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(body))
	rec = httptest.NewRecorder()

	HandleLogin(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("Expected HTTP 401 for wrong username, got %d", rec.Code)
	}

	// 3. Correct username and password attempt
	body, _ = json.Marshal(map[string]string{"username": "admin", "password": "AdminPassword456"})
	req = httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(body))
	rec = httptest.NewRecorder()

	HandleLogin(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 for correct credentials, got %d", rec.Code)
	}

	var res map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("Failed to parse login response JSON: %v", err)
	}
	token, ok := res["token"].(string)
	if !ok || token == "" {
		t.Fatalf("Expected valid token in response, got %v", res["token"])
	}

	// Check cookie was set
	cookies := rec.Result().Cookies()
	var foundCookie bool
	for _, c := range cookies {
		if c.Name == "up_session" && c.Value == token {
			foundCookie = true
			break
		}
	}
	if !foundCookie {
		t.Fatalf("Expected up_session cookie with issued token")
	}

	// 4. Status check with token cookie
	reqStatus := httptest.NewRequest(http.MethodGet, "/api/auth/status", nil)
	reqStatus.AddCookie(&http.Cookie{Name: "up_session", Value: token})
	recStatus := httptest.NewRecorder()

	HandleAuthStatus(recStatus, reqStatus)
	var statusRes map[string]any
	_ = json.Unmarshal(recStatus.Body.Bytes(), &statusRes)
	if statusRes["authenticated"] != true || statusRes["auth_required"] != true {
		t.Fatalf("Expected authenticated=true, auth_required=true, got %v", statusRes)
	}

	// 5. Logout
	reqLogout := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	reqLogout.AddCookie(&http.Cookie{Name: "up_session", Value: token})
	recLogout := httptest.NewRecorder()

	HandleLogout(recLogout, reqLogout)
	if recLogout.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 on logout, got %d", recLogout.Code)
	}

	// Validate token is no longer valid
	if ValidateSessionToken(token) {
		t.Fatalf("Expected token to be invalidated after logout")
	}
}

func TestAuth_ObscuredPasswordSupport(t *testing.T) {
	// Obscure a secret password
	plainPassword := "MySecretPassword2026"
	obscuredPassword := obscure.Obscure(plainPassword)

	cfg := config.GetDefaultAppConfig()
	cfg.AuthUsername = "admin"
	cfg.AuthPassword = obscuredPassword // configured as obscured string!
	_ = config.SaveAppConfig(&cfg)
	defer func() {
		def := config.GetDefaultAppConfig()
		_ = config.SaveAppConfig(&def)
		_ = os.Remove("config.toml")
	}()

	// Login with plaintext password
	body, _ := json.Marshal(map[string]string{
		"username": "admin",
		"password": plainPassword,
	})
	req := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(body))
	rec := httptest.NewRecorder()

	HandleLogin(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 when logging in with plaintext of obscured password, got %d: %s", rec.Code, rec.Body.String())
	}
}

func TestAuth_ObscureToolEndpoint(t *testing.T) {
	// Test Obscure action
	body, _ := json.Marshal(map[string]string{
		"action": "obscure",
		"text":   "SecretCredential123",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/tools/obscure", bytes.NewReader(body))
	rec := httptest.NewRecorder()

	HandleObscureTool(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 for obscure tool, got %d", rec.Code)
	}

	var res map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &res)
	obscured, ok := res["result"].(string)
	if !ok || obscured == "" {
		t.Fatalf("Expected non-empty result in obscure tool response")
	}

	// Test Reveal action
	bodyRev, _ := json.Marshal(map[string]string{
		"action": "reveal",
		"text":   obscured,
	})
	reqRev := httptest.NewRequest(http.MethodPost, "/api/tools/obscure", bytes.NewReader(bodyRev))
	recRev := httptest.NewRecorder()

	HandleObscureTool(recRev, reqRev)
	if recRev.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 for reveal tool, got %d", recRev.Code)
	}

	var resRev map[string]any
	_ = json.Unmarshal(recRev.Body.Bytes(), &resRev)
	revealed, _ := resRev["result"].(string)
	if revealed != "SecretCredential123" {
		t.Fatalf("Expected revealed text to match original, got %q", revealed)
	}
}

func TestAuth_HandleChangeCredentials(t *testing.T) {
	cfg := config.GetDefaultAppConfig()
	cfg.AuthUsername = "admin"
	cfg.AuthPassword = obscure.Obscure("OldPassword123")
	_ = config.SaveAppConfig(&cfg)
	defer func() {
		RevokeAllSessions()
		def := config.GetDefaultAppConfig()
		_ = config.SaveAppConfig(&def)
		_ = os.Remove("config.toml")
	}()

	otherSession := CreateSession()
	currentSession := CreateSession()

	// 1. Wrong current password -> 401
	body, _ := json.Marshal(map[string]any{
		"current_password": "WrongPassword",
		"new_username":     "testuser",
		"new_password":     "NewSecret456",
		"confirm_password": "NewSecret456",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/auth/credentials", bytes.NewReader(body))
	req.AddCookie(&http.Cookie{Name: "up_session", Value: currentSession})
	rec := httptest.NewRecorder()
	HandleChangeCredentials(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("Expected HTTP 401 for wrong current password, got %d: %s", rec.Code, rec.Body.String())
	}

	// 2. Password mismatch -> 400
	body, _ = json.Marshal(map[string]any{
		"current_password": "OldPassword123",
		"new_username":     "testuser",
		"new_password":     "NewSecret456",
		"confirm_password": "DifferentPassword",
	})
	req = httptest.NewRequest(http.MethodPost, "/api/auth/credentials", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	HandleChangeCredentials(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("Expected HTTP 400 for confirmation mismatch, got %d", rec.Code)
	}

	// 3. Username with whitespace -> 400
	body, _ = json.Marshal(map[string]any{
		"current_password": "OldPassword123",
		"new_username":     "bad user",
	})
	req = httptest.NewRequest(http.MethodPost, "/api/auth/credentials", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	HandleChangeCredentials(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("Expected HTTP 400 for username with whitespace, got %d", rec.Code)
	}

	// 4. Valid username + password update -> 200, obscured storage, session rotation
	body, _ = json.Marshal(map[string]any{
		"current_password": "OldPassword123",
		"new_username":     "testuser",
		"new_password":     "NewSecret456",
		"confirm_password": "NewSecret456",
	})
	req = httptest.NewRequest(http.MethodPost, "/api/auth/credentials", bytes.NewReader(body))
	req.AddCookie(&http.Cookie{Name: "up_session", Value: currentSession})
	rec = httptest.NewRecorder()
	HandleChangeCredentials(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 on valid credential change, got %d: %s", rec.Code, rec.Body.String())
	}

	var res map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil {
		t.Fatalf("Failed to decode response: %v", err)
	}
	if res["username"] != "testuser" || res["session_rotated"] != true {
		t.Fatalf("Unexpected credential update response: %v", res)
	}
	rotatedToken, _ := res["token"].(string)
	if rotatedToken == "" || !ValidateSessionToken(rotatedToken) {
		t.Fatalf("Expected valid rotated session token, got %q", rotatedToken)
	}
	if ValidateSessionToken(otherSession) {
		t.Fatalf("Expected other sessions to be revoked on password change")
	}

	// Verify stored password in config is a bcrypt hash (not plaintext or obscured)
	savedCfg, err := config.GetAppConfig()
	if err != nil || savedCfg == nil {
		t.Fatalf("Failed to read updated app config: %v", err)
	}
	if !strings.HasPrefix(savedCfg.AuthPassword, "$2") {
		t.Fatalf("Expected AuthPassword to be stored as a bcrypt hash, got %q", savedCfg.AuthPassword)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(savedCfg.AuthPassword), []byte("NewSecret456")); err != nil {
		t.Fatalf("Expected bcrypt hash to match new password: %v", err)
	}

	// Verify old credentials fail login and new credentials succeed
	oldLoginBody, _ := json.Marshal(map[string]string{"username": "admin", "password": "OldPassword123"})
	oldReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(oldLoginBody))
	oldRec := httptest.NewRecorder()
	HandleLogin(oldRec, oldReq)
	if oldRec.Code != http.StatusUnauthorized {
		t.Fatalf("Expected old credentials to fail login, got %d", oldRec.Code)
	}

	newLoginBody, _ := json.Marshal(map[string]string{"username": "testuser", "password": "NewSecret456"})
	newReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(newLoginBody))
	newRec := httptest.NewRecorder()
	HandleLogin(newRec, newReq)
	if newRec.Code != http.StatusOK {
		t.Fatalf("Expected new credentials to succeed login, got %d: %s", newRec.Code, newRec.Body.String())
	}

	// 5. Username-only update without revoking sessions
	revokeFalse := false
	body, _ = json.Marshal(map[string]any{
		"current_password": "NewSecret456",
		"new_username":     "testuser_admin",
		"revoke_others":    revokeFalse,
	})
	req = httptest.NewRequest(http.MethodPost, "/api/auth/credentials", bytes.NewReader(body))
	req.AddCookie(&http.Cookie{Name: "up_session", Value: rotatedToken})
	rec = httptest.NewRecorder()
	HandleChangeCredentials(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 on username-only update, got %d: %s", rec.Code, rec.Body.String())
	}
	if !ValidateSessionToken(rotatedToken) {
		t.Fatalf("Expected existing session to stay valid when revoke_others=false")
	}

	// 6. Auth status returns updated username
	statusReq := httptest.NewRequest(http.MethodGet, "/api/auth/status", nil)
	statusReq.AddCookie(&http.Cookie{Name: "up_session", Value: rotatedToken})
	statusRec := httptest.NewRecorder()
	HandleAuthStatus(statusRec, statusReq)
	var statusRes map[string]any
	_ = json.Unmarshal(statusRec.Body.Bytes(), &statusRes)
	if statusRes["username"] != "testuser_admin" {
		t.Fatalf("Expected auth status username=testuser_admin, got %v", statusRes)
	}
}

func TestAuth_SQLiteBcryptMigrationAndEnvOverride(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "auth_test.db")
	repo, err := persistence.NewRepository(dbPath)
	if err != nil {
		t.Fatalf("Failed to create SQLite repo: %v", err)
	}
	defer func() {
		RevokeAllSessions()
		persistence.SetSharedDB(nil)
		_ = repo.DB().Close()
		def := config.GetDefaultAppConfig()
		_ = config.SaveAppConfig(&def)
		_ = os.Remove("config.toml")
	}()

	// 1. Seed legacy obscured credentials in config.toml and run InitAuthStore()
	legacyCfg := config.GetDefaultAppConfig()
	legacyCfg.AuthUsername = "legacy_user"
	legacyCfg.AuthPassword = obscure.Obscure("LegacyPass789")
	if err := config.SaveAppConfig(&legacyCfg); err != nil {
		t.Fatalf("Failed to save legacy config: %v", err)
	}

	InitAuthStore()

	// Verify SQLite holds bcrypt hash and config.toml was scrubbed
	rec, err := persistence.GetAuthCredentials()
	if err != nil || rec == nil {
		t.Fatalf("Expected migrated credentials in SQLite, got rec=%v err=%v", rec, err)
	}
	if rec.Username != "legacy_user" {
		t.Fatalf("Expected migrated username legacy_user, got %q", rec.Username)
	}
	if !strings.HasPrefix(rec.PasswordHash, "$2") {
		t.Fatalf("Expected bcrypt hash in SQLite, got %q", rec.PasswordHash)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(rec.PasswordHash), []byte("LegacyPass789")); err != nil {
		t.Fatalf("Migrated bcrypt hash did not verify: %v", err)
	}

	scrubbedCfg, _ := config.GetAppConfig()
	if scrubbedCfg.AuthUsername != "" || scrubbedCfg.AuthPassword != "" {
		t.Fatalf("Expected legacy credentials to be scrubbed from config.toml, got user=%q pass=%q",
			scrubbedCfg.AuthUsername, scrubbedCfg.AuthPassword)
	}

	// 2. Change credentials via API -> persists bcrypt hash to SQLite
	body, _ := json.Marshal(map[string]any{
		"current_password": "LegacyPass789",
		"new_username":     "testuser_sqlite",
		"new_password":     "SuperBcryptPass99",
		"confirm_password": "SuperBcryptPass99",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/auth/credentials", bytes.NewReader(body))
	recResp := httptest.NewRecorder()
	HandleChangeCredentials(recResp, req)
	if recResp.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 saving to SQLite, got %d: %s", recResp.Code, recResp.Body.String())
	}

	var changeRes map[string]any
	_ = json.Unmarshal(recResp.Body.Bytes(), &changeRes)
	if changeRes["auth_source"] != "sqlite" || changeRes["username"] != "testuser_sqlite" {
		t.Fatalf("Unexpected response: %v", changeRes)
	}

	// Login with new SQLite credentials
	loginBody, _ := json.Marshal(map[string]string{"username": "testuser_sqlite", "password": "SuperBcryptPass99"})
	loginReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(loginBody))
	loginRec := httptest.NewRecorder()
	HandleLogin(loginRec, loginReq)
	if loginRec.Code != http.StatusOK {
		t.Fatalf("Expected login with SQLite bcrypt credentials to succeed, got %d", loginRec.Code)
	}

	// 3. Environment variable override takes precedence and blocks UI credential changes (409)
	t.Setenv(envAuthUsername, "env_admin")
	t.Setenv(envAuthPassword, "EnvSecretPass123")

	envLoginBody, _ := json.Marshal(map[string]string{"username": "env_admin", "password": "EnvSecretPass123"})
	envLoginReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(envLoginBody))
	envLoginRec := httptest.NewRecorder()
	HandleLogin(envLoginRec, envLoginReq)
	if envLoginRec.Code != http.StatusOK {
		t.Fatalf("Expected login with env credentials to succeed, got %d", envLoginRec.Code)
	}

	envChangeReq := httptest.NewRequest(http.MethodPost, "/api/auth/credentials", bytes.NewReader(body))
	envChangeRec := httptest.NewRecorder()
	HandleChangeCredentials(envChangeRec, envChangeReq)
	if envChangeRec.Code != http.StatusConflict {
		t.Fatalf("Expected HTTP 409 when env credentials are active, got %d", envChangeRec.Code)
	}
}

func TestAuth_SessionPersistsAcrossRestart(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "sessions.db")
	repo, err := persistence.NewRepository(dbPath)
	if err != nil {
		t.Fatalf("NewRepository failed: %v", err)
	}
	t.Cleanup(func() {
		persistence.SetSharedDB(nil)
		_ = repo.Close()
	})

	InitAuthStore()

	// 1. Login and capture persistent session cookie
	loginBody, _ := json.Marshal(map[string]string{"username": "admin", "password": "admin"})
	loginReq := httptest.NewRequest(http.MethodPost, "/api/auth/login", bytes.NewReader(loginBody))
	loginRec := httptest.NewRecorder()
	HandleLogin(loginRec, loginReq)
	if loginRec.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 login, got %d: %s", loginRec.Code, loginRec.Body.String())
	}

	var sessionCookie *http.Cookie
	for _, c := range loginRec.Result().Cookies() {
		if c.Name == "up_session" {
			sessionCookie = c
			break
		}
	}
	if sessionCookie == nil || sessionCookie.Value == "" {
		t.Fatalf("Expected persistent up_session cookie")
	}
	if sessionCookie.Expires.IsZero() || sessionCookie.MaxAge <= 0 {
		t.Fatalf("Expected cookie with explicit Expires and MaxAge > 0, got Expires=%v MaxAge=%d", sessionCookie.Expires, sessionCookie.MaxAge)
	}

	// 2. Simulate full app close & relaunch by clearing all in-memory sessions
	sessionsMu.Lock()
	activeSessions = make(map[string]time.Time)
	sessionLastPersist = make(map[string]time.Time)
	sessionsMu.Unlock()

	// Restore sessions on relaunch and verify auto-login succeeds
	LoadPersistedSessions()
	if !ValidateSessionToken(sessionCookie.Value) {
		t.Fatalf("Expected session cookie to remain valid after app restart")
	}

	// 3. Explicit logout removes session from SQLite permanently
	logoutReq := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	logoutReq.AddCookie(sessionCookie)
	logoutRec := httptest.NewRecorder()
	HandleLogout(logoutRec, logoutReq)
	if logoutRec.Code != http.StatusOK {
		t.Fatalf("Expected HTTP 200 logout, got %d", logoutRec.Code)
	}

	// Simulate another restart after logout — must stay logged out
	sessionsMu.Lock()
	activeSessions = make(map[string]time.Time)
	sessionLastPersist = make(map[string]time.Time)
	sessionsMu.Unlock()
	LoadPersistedSessions()
	if ValidateSessionToken(sessionCookie.Value) {
		t.Fatalf("Expected revoked session to stay invalid after restart")
	}
}
