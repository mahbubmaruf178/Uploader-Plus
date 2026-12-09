package onedrive

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/oauthutil"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/pacer"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

// Default rclone OneDrive OAuth2 credentials (from github.com/rclone/rclone/backend/onedrive).
const (
	defaultOneDriveClientID        = "b15665d9-eda6-4092-8539-0eec376afd59"
	defaultOneDriveEncryptedSecret = "_JUdzh3LnKNqSPcf4Wu5fgMFIQOI8glZu_akYgR8yf6egowNBg-R"
	OneDriveOAuthListenAddr        = "127.0.0.1:53682"
	OneDriveOAuthRedirectURI       = "http://localhost:53682/"
	onedriveOAuthAuthorizeURL      = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize"
	onedriveOAuthTokenURL          = "https://login.microsoftonline.com/common/oauth2/v2.0/token"
	onedriveGraphBaseURL           = "https://graph.microsoft.com/v1.0"
	onedriveOAuthScope             = "Files.Read Files.ReadWrite Files.Read.All Files.ReadWrite.All Sites.Read.All offline_access"
	// 10 MiB chunk size (32 * 320 KiB), matching rclone's default OneDrive chunk size.
	onedriveUploadChunkSize = 10 * 1024 * 1024
)

// revealRcloneSecret reveals an rclone obscured secret string using AES-256-CTR,
// or returns the original string unchanged if it is already a plain-text secret.
func revealRcloneSecret(obscured string) string {
	return obscure.Reveal(obscured)
}

func defaultOneDriveClientSecret() string {
	return revealRcloneSecret(defaultOneDriveEncryptedSecret)
}

type OneDriveFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

type OneDriveFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Linkid      string `json:"linkid"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	MimeType    string `json:"mime_type"`
	DownloadURL string `json:"download_url"`
	SingleImg   string `json:"single_img"`
	Uploaded    string `json:"uploaded"`
	FldID       string `json:"fld_id"`
}

type OneDriveListResult struct {
	Folders []OneDriveFolder `json:"folders"`
	Files   []OneDriveFile   `json:"files"`
}

type OneDriveListResponse struct {
	Msg        string                `json:"msg"`
	Status     int                   `json:"status"`
	Pagination config.PaginationMeta `json:"pagination"`
	Result     OneDriveListResult    `json:"result"`
}

type onedriveTokenCacheEntry struct {
	accessToken string
	expiresAt   time.Time
}

var (
	onedriveTokenCache   = make(map[string]onedriveTokenCacheEntry)
	onedriveTokenCacheMu sync.Mutex
)

// OneDriveOAuthSession holds the live state of the rclone-compatible localhost:53682 OneDrive OAuth2 listener.
type OneDriveOAuthSession struct {
	Status       string    `json:"status"` // "idle", "pending", "completed", "error"
	State        string    `json:"state"`
	AuthURL      string    `json:"auth_url"`
	LocalURL     string    `json:"local_url"`
	ClientID     string    `json:"client_id"`
	ClientSecret string    `json:"client_secret,omitempty"`
	TargetTitle  string    `json:"target_title,omitempty"`
	RefreshToken string    `json:"refresh_token,omitempty"`
	AccessToken  string    `json:"access_token,omitempty"`
	DriveID      string    `json:"drive_id,omitempty"`
	DriveType    string    `json:"drive_type,omitempty"`
	UserEmail    string    `json:"user_email,omitempty"`
	UserName     string    `json:"user_name,omitempty"`
	Error        string    `json:"error,omitempty"`
	UpdatedAt    time.Time `json:"updated_at"`
}

var (
	onedriveOAuthMu      sync.Mutex
	onedriveOAuthSrv     *http.Server
	onedriveOAuthSession = OneDriveOAuthSession{Status: "idle"}
)

func resolveOneDriveOAuthCreds(clientID, clientSecret string) (string, string) {
	cid := strings.TrimSpace(clientID)
	csec := strings.TrimSpace(clientSecret)
	if cid == "" {
		cid = defaultOneDriveClientID
	}
	if csec == "" {
		csec = defaultOneDriveClientSecret()
	}
	return cid, csec
}

// BuildOneDriveAuthURL constructs the Microsoft OAuth2 v2.0 authorization URL redirecting to http://localhost:53682/.
func BuildOneDriveAuthURL(clientID, state string) string {
	cid, _ := resolveOneDriveOAuthCreds(clientID, "")
	params := url.Values{}
	params.Set("access_type", "offline")
	params.Set("client_id", cid)
	params.Set("redirect_uri", OneDriveOAuthRedirectURI)
	params.Set("response_type", "code")
	params.Set("scope", onedriveOAuthScope)
	params.Set("prompt", "select_account")
	if strings.TrimSpace(state) != "" {
		params.Set("state", strings.TrimSpace(state))
	}
	return onedriveOAuthAuthorizeURL + "?" + params.Encode()
}

// ExchangeOneDriveAuthCode exchanges an OAuth2 authorization code (or redirect URL) for a Microsoft OneDrive refresh_token.
func ExchangeOneDriveAuthCode(ctx context.Context, codeOrURL, clientID, clientSecret string) (*OneDriveOAuthSession, error) {
	raw := strings.TrimSpace(codeOrURL)
	if raw == "" {
		return nil, fmt.Errorf("authorization code is empty")
	}

	// Also allow pasting an rclone JSON token block directly: {"access_token":"...","refresh_token":"..."}
	if strings.HasPrefix(raw, "{") && strings.Contains(raw, "refresh_token") {
		var rcloneTok struct {
			AccessToken  string `json:"access_token"`
			RefreshToken string `json:"refresh_token"`
		}
		if err := json.Unmarshal([]byte(raw), &rcloneTok); err == nil && rcloneTok.RefreshToken != "" {
			cid, csec := resolveOneDriveOAuthCreds(clientID, clientSecret)
			sess := &OneDriveOAuthSession{
				Status:       "completed",
				ClientID:     cid,
				ClientSecret: csec,
				RefreshToken: rcloneTok.RefreshToken,
				AccessToken:  rcloneTok.AccessToken,
				UpdatedAt:    time.Now(),
			}
			populateOneDriveProfile(ctx, sess)
			return sess, nil
		}
	}

	code := raw
	if strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "https://") || strings.Contains(raw, "code=") {
		if u, err := url.Parse(raw); err == nil {
			if qCode := u.Query().Get("code"); qCode != "" {
				code = qCode
			}
		}
	}

	cid, csec := resolveOneDriveOAuthCreds(clientID, clientSecret)

	form := url.Values{}
	form.Set("code", code)
	form.Set("client_id", cid)
	form.Set("client_secret", csec)
	form.Set("redirect_uri", OneDriveOAuthRedirectURI)
	form.Set("grant_type", "authorization_code")

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, onedriveOAuthTokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		logger.Errorf("[OneDrive] ExchangeOneDriveAuthCode: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[OneDrive] ExchangeOneDriveAuthCode: httpClient.Do failed: %v", err)
		return nil, fmt.Errorf("onedrive token exchange failed: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("onedrive oauth2 token error (%d): %s", resp.StatusCode, string(bodyBytes))
	}

	var tokResp struct {
		AccessToken  string `json:"access_token"`
		RefreshToken string `json:"refresh_token"`
		TokenType    string `json:"token_type"`
		ExpiresIn    int    `json:"expires_in"`
	}
	if err := json.Unmarshal(bodyBytes, &tokResp); err != nil {
		logger.Errorf("[OneDrive] ExchangeOneDriveAuthCode: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse onedrive token response: %w", err)
	}
	if tokResp.RefreshToken == "" && tokResp.AccessToken == "" {
		return nil, fmt.Errorf("onedrive oauth2 response did not include refresh_token or access_token")
	}

	result := &OneDriveOAuthSession{
		Status:       "completed",
		ClientID:     cid,
		ClientSecret: csec,
		RefreshToken: tokResp.RefreshToken,
		AccessToken:  tokResp.AccessToken,
		UpdatedAt:    time.Now(),
	}

	if tokResp.RefreshToken != "" && tokResp.AccessToken != "" {
		cacheKey := cid + "|" + tokResp.RefreshToken
		onedriveTokenCacheMu.Lock()
		onedriveTokenCache[cacheKey] = onedriveTokenCacheEntry{
			accessToken: tokResp.AccessToken,
			expiresAt:   time.Now().Add(45 * time.Minute),
		}
		onedriveTokenCacheMu.Unlock()
	}

	populateOneDriveProfile(ctx, result)
	return result, nil
}

func populateOneDriveProfile(ctx context.Context, sess *OneDriveOAuthSession) {
	if sess == nil || sess.AccessToken == "" {
		return
	}
	httpClient := &http.Client{Timeout: 20 * time.Second}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, onedriveGraphBaseURL+"/me/drive", nil)
	if err != nil {
		logger.Errorf("[OneDrive] populateOneDriveProfile: http.NewRequestWithContext failed: %v", err)
		return
	}
	req.Header.Set("Authorization", "Bearer "+sess.AccessToken)
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[OneDrive] populateOneDriveProfile: httpClient.Do failed: %v", err)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return
	}
	var driveInfo struct {
		ID        string `json:"id"`
		DriveType string `json:"driveType"`
		Owner     struct {
			User struct {
				DisplayName string `json:"displayName"`
				Email       string `json:"email"`
			} `json:"user"`
		} `json:"owner"`
	}
	if b, err := io.ReadAll(resp.Body); err == nil && json.Unmarshal(b, &driveInfo) == nil {
		sess.DriveID = driveInfo.ID
		sess.DriveType = driveInfo.DriveType
		sess.UserName = driveInfo.Owner.User.DisplayName
		sess.UserEmail = driveInfo.Owner.User.Email
	}
}

// GetOneDriveOAuthStatus returns the current OneDrive OAuth2 session state.
func GetOneDriveOAuthStatus() OneDriveOAuthSession {
	onedriveOAuthMu.Lock()
	defer onedriveOAuthMu.Unlock()
	return onedriveOAuthSession
}

// StopOneDriveOAuthServer stops any active OneDrive localhost:53682 listener.
func StopOneDriveOAuthServer() {
	onedriveOAuthMu.Lock()
	srv := onedriveOAuthSrv
	onedriveOAuthSrv = nil
	if onedriveOAuthSession.Status == "pending" {
		onedriveOAuthSession.Status = "idle"
	}
	onedriveOAuthMu.Unlock()

	if srv != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
	}
}

// StartOneDriveOAuthFlow starts the rclone-compatible local callback server at http://localhost:53682/
// and invokes onComplete when the user completes Microsoft authorization in their browser.
func StartOneDriveOAuthFlow(clientID, clientSecret, targetTitle string, onComplete func(OneDriveOAuthSession)) (*OneDriveOAuthSession, error) {
	// Ensure port 53682 is free from any previous Google Drive, OneDrive, Dropbox, or pCloud OAuth listener.
	StopPCloudOAuthListener()
	StopDropboxOAuthServer()
	StopGoogleDriveOAuthServer()
	StopOneDriveOAuthServer()

	cid, csec := resolveOneDriveOAuthCreds(clientID, clientSecret)
	state := fmt.Sprintf("od_%d", time.Now().UnixNano())
	authURL := BuildOneDriveAuthURL(cid, state)
	localURL := fmt.Sprintf("http://localhost:53682/auth?state=%s", url.QueryEscape(state))

	ln, err := net.Listen("tcp", OneDriveOAuthListenAddr)
	if err != nil {
		logger.Errorf("[OneDrive] StartOneDriveOAuthFlow: net.Listen failed: %v", err)
		return nil, fmt.Errorf("failed to listen on %s (port 53682 may be in use by rclone or another process): %w", OneDriveOAuthListenAddr, err)
	}
	// Also listen on IPv6 loopback [::1]:53682 if available so http://localhost:53682/ works on both IPv4 and IPv6.
	ln6, _ := net.Listen("tcp6", "[::1]:53682")

	sess := OneDriveOAuthSession{
		Status:       "pending",
		State:        state,
		AuthURL:      authURL,
		LocalURL:     localURL,
		ClientID:     cid,
		ClientSecret: csec,
		TargetTitle:  strings.TrimSpace(targetTitle),
		UpdatedAt:    time.Now(),
	}

	onedriveOAuthMu.Lock()
	onedriveOAuthSession = sess
	onedriveOAuthMu.Unlock()

	mux := http.NewServeMux()
	mux.HandleFunc("/auth", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, authURL, http.StatusFound)
	})

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		code := strings.TrimSpace(q.Get("code"))
		oauthErr := strings.TrimSpace(q.Get("error"))
		oauthErrDesc := strings.TrimSpace(q.Get("error_description"))
		reqState := strings.TrimSpace(q.Get("state"))

		if code == "" && oauthErr == "" {
			http.Redirect(w, r, authURL, http.StatusFound)
			return
		}

		if reqState != "" && reqState != state {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = fmt.Fprint(w, renderOneDriveOAuthHTML(false, "Invalid OAuth state parameter (CSRF check failed).", "", "", ""))
			return
		}

		if oauthErr != "" {
			errMsg := fmt.Sprintf("Microsoft OAuth returned error: %s %s", oauthErr, oauthErrDesc)
			onedriveOAuthMu.Lock()
			onedriveOAuthSession.Status = "error"
			onedriveOAuthSession.Error = strings.TrimSpace(errMsg)
			onedriveOAuthSession.UpdatedAt = time.Now()
			snap := onedriveOAuthSession
			onedriveOAuthMu.Unlock()

			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = fmt.Fprint(w, renderOneDriveOAuthHTML(false, errMsg, "", "", ""))
			if onComplete != nil {
				go onComplete(snap)
			}
			go func() {
				time.Sleep(3 * time.Second)
				StopOneDriveOAuthServer()
			}()
			return
		}

		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		exchanged, err := ExchangeOneDriveAuthCode(ctx, code, cid, csec)
		if err != nil {
			logger.Errorf("[OneDrive] StartOneDriveOAuthFlow: ExchangeOneDriveAuthCode failed: %v", err)
			errMsg := err.Error()
			onedriveOAuthMu.Lock()
			onedriveOAuthSession.Status = "error"
			onedriveOAuthSession.Error = errMsg
			onedriveOAuthSession.UpdatedAt = time.Now()
			snap := onedriveOAuthSession
			onedriveOAuthMu.Unlock()

			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = fmt.Fprint(w, renderOneDriveOAuthHTML(false, errMsg, "", "", ""))
			if onComplete != nil {
				go onComplete(snap)
			}
			go func() {
				time.Sleep(3 * time.Second)
				StopOneDriveOAuthServer()
			}()
			return
		}

		onedriveOAuthMu.Lock()
		onedriveOAuthSession.Status = "completed"
		onedriveOAuthSession.RefreshToken = exchanged.RefreshToken
		onedriveOAuthSession.AccessToken = exchanged.AccessToken
		onedriveOAuthSession.DriveID = exchanged.DriveID
		onedriveOAuthSession.DriveType = exchanged.DriveType
		onedriveOAuthSession.UserEmail = exchanged.UserEmail
		onedriveOAuthSession.UserName = exchanged.UserName
		onedriveOAuthSession.Error = ""
		onedriveOAuthSession.UpdatedAt = time.Now()
		snap := onedriveOAuthSession
		onedriveOAuthMu.Unlock()

		logger.Infof("[OneDrive OAuth] Captured fresh refresh_token via localhost:53682 (drive_id=%s, user=%s)", exchanged.DriveID, exchanged.UserEmail)

		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprint(w, renderOneDriveOAuthHTML(true, "Microsoft OneDrive OAuth2 Refresh Token captured automatically by Uploader Plus.", exchanged.RefreshToken, exchanged.DriveID, exchanged.UserEmail))

		if onComplete != nil {
			go onComplete(snap)
		}
		go func() {
			time.Sleep(4 * time.Second)
			StopOneDriveOAuthServer()
		}()
	})

	srv := &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	onedriveOAuthMu.Lock()
	onedriveOAuthSrv = srv
	onedriveOAuthMu.Unlock()
	oauthutil.SetActiveServer(srv)

	go func() {
		logger.Infof("[OneDrive OAuth] Listening on http://localhost:53682/ for Microsoft OAuth callback")
		if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
			logger.Warnf("[OneDrive OAuth] Listener stopped with error: %v", err)
		}
	}()
	if ln6 != nil {
		go func() {
			_ = srv.Serve(ln6)
		}()
	}

	go func(expectedState string) {
		time.Sleep(5 * time.Minute)
		onedriveOAuthMu.Lock()
		stillPending := onedriveOAuthSession.State == expectedState && onedriveOAuthSession.Status == "pending"
		onedriveOAuthMu.Unlock()
		if stillPending {
			StopOneDriveOAuthServer()
		}
	}(state)

	return &sess, nil
}

func renderOneDriveOAuthHTML(success bool, message, refreshToken, driveID, userEmail string) string {
	statusColor := "#38bdf8"
	badgeText := "ONEDRIVE TOKEN CAPTURED"
	icon := "☁️"
	if !success {
		statusColor = "#f43f5e"
		badgeText = "AUTHORIZATION FAILED"
		icon = "⚠️"
	}
	metaLine := ""
	if userEmail != "" || driveID != "" {
		metaLine = fmt.Sprintf(`<p style="color:#94a3b8;font-size:13px;margin-top:6px;">Account: <strong style="color:#e2e8f0;">%s</strong> %s</p>`,
			html.EscapeString(userEmail),
			func() string {
				if driveID != "" {
					return fmt.Sprintf(`(Drive ID: <code style="color:#38bdf8;">%s</code>)`, html.EscapeString(driveID))
				}
				return ""
			}(),
		)
	}
	tokenBlock := ""
	if refreshToken != "" {
		tokenBlock = fmt.Sprintf(`
		<div style="margin-top:20px;text-align:left;background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;">
			<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;margin-bottom:6px;">Captured OneDrive Refresh Token (Sent to Uploader Plus)</div>
			<code style="display:block;word-break:break-all;font-family:monospace;font-size:12px;color:#38bdf8;line-height:1.5;">%s</code>
		</div>`, html.EscapeString(refreshToken))
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Uploader Plus — Microsoft OneDrive OAuth2</title>
<style>
  body { background:#0B0F19; color:#f8fafc; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:20px; box-sizing:border-box; }
  .card { background:#0D1424; border:1px solid #1e293b; border-radius:20px; max-width:520px; width:100%%; padding:32px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,0.6); }
  .badge { display:inline-block; padding:5px 12px; border-radius:999px; font-size:11px; font-weight:800; letter-spacing:0.06em; background:%s20; color:%s; border:1px solid %s40; margin-bottom:16px; }
  h1 { font-size:20px; margin:0 0 8px 0; color:#ffffff; }
  p { font-size:14px; color:#94a3b8; line-height:1.6; margin:0; }
</style>
</head>
<body>
  <div class="card">
    <div style="font-size:40px;margin-bottom:12px;">%s</div>
    <div class="badge">%s</div>
    <h1>Uploader Plus — OneDrive Auth</h1>
    <p>%s</p>
    %s
    %s
    <p style="margin-top:22px;font-size:12px;color:#64748b;">You can safely close this browser tab and return to Uploader Plus.</p>
  </div>
</body>
</html>`, statusColor, statusColor, statusColor, icon, badgeText, html.EscapeString(message), metaLine, tokenBlock)
}

// OneDriveManager implements domain.HostFileManager modeled after rclone backend/onedrive.
type OneDriveManager struct {
	Config config.UploadConfig
	Client *http.Client
}

// NewOneDriveManager creates a new Microsoft OneDrive driver instance from UploadConfig.
func NewOneDriveManager(cfg config.UploadConfig) *OneDriveManager {
	return &OneDriveManager{
		Config: cfg,
		Client: &http.Client{Timeout: 0},
	}
}

func (o *OneDriveManager) resolveRootFolder(folderID string) string {
	f := strings.TrimSpace(folderID)
	if f != "" && f != "/" && f != "0" {
		return f
	}
	root := strings.TrimSpace(o.Config.RootFolderID)
	if root != "" && root != "/" && root != "0" {
		return root
	}
	return "root"
}

// driveBaseURL returns https://graph.microsoft.com/v1.0/drives/{drive_id} if a drive_id is configured
// in ShareID, or https://graph.microsoft.com/v1.0/me/drive by default.
func (o *OneDriveManager) DriveBaseURL() string {
	return o.driveBaseURL()
}
func (o *OneDriveManager) driveBaseURL() string {
	driveID := strings.TrimSpace(o.Config.ShareID)
	if driveID != "" {
		return fmt.Sprintf("%s/drives/%s", onedriveGraphBaseURL, url.PathEscape(driveID))
	}
	return onedriveGraphBaseURL + "/me/drive"
}

func (o *OneDriveManager) GetAccessToken(ctx context.Context) (string, error) {
	return o.getAccessToken(ctx)
}
func (o *OneDriveManager) getAccessToken(ctx context.Context) (string, error) {
	refreshToken := strings.TrimSpace(o.Config.RefreshToken)
	apiKey := strings.TrimSpace(o.Config.APIKey)

	// Allow pasting a raw rclone JSON token block into refresh_token or api_key
	for _, candidate := range []string{refreshToken, apiKey} {
		if strings.HasPrefix(candidate, "{") && strings.Contains(candidate, "refresh_token") {
			var tokObj struct {
				RefreshToken string `json:"refresh_token"`
				AccessToken  string `json:"access_token"`
			}
			if json.Unmarshal([]byte(candidate), &tokObj) == nil && tokObj.RefreshToken != "" {
				refreshToken = tokObj.RefreshToken
				break
			}
		}
	}

	if refreshToken == "" {
		if apiKey != "" {
			return apiKey, nil
		}
		if strings.TrimSpace(o.Config.Pass) != "" {
			return strings.TrimSpace(o.Config.Pass), nil
		}
		return "", fmt.Errorf("onedrive requires refresh_token (use Auto Token or rclone authorize \"onedrive\")")
	}

	cid, csec := resolveOneDriveOAuthCreds(o.Config.ClientID, o.Config.ClientSecret)

	cacheKey := cid + "|" + refreshToken
	onedriveTokenCacheMu.Lock()
	if cached, ok := onedriveTokenCache[cacheKey]; ok && time.Now().Before(cached.expiresAt) {
		onedriveTokenCacheMu.Unlock()
		return cached.accessToken, nil
	}
	onedriveTokenCacheMu.Unlock()

	form := url.Values{}
	form.Set("client_id", cid)
	form.Set("client_secret", csec)
	form.Set("refresh_token", refreshToken)
	form.Set("redirect_uri", OneDriveOAuthRedirectURI)
	form.Set("grant_type", "refresh_token")

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, onedriveOAuthTokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.getAccessToken: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.getAccessToken: httpClient.Do failed: %v", err)
		return "", fmt.Errorf("onedrive token refresh request failed: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("onedrive token refresh failed (%d): %s", resp.StatusCode, string(bodyBytes))
	}

	var tokResp struct {
		AccessToken  string `json:"access_token"`
		RefreshToken string `json:"refresh_token"`
		ExpiresIn    int    `json:"expires_in"`
	}
	if err := json.Unmarshal(bodyBytes, &tokResp); err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.getAccessToken: json.Unmarshal failed: %v", err)
		return "", fmt.Errorf("onedrive token parse failed: %w", err)
	}
	if tokResp.AccessToken == "" {
		return "", fmt.Errorf("onedrive token response missing access_token")
	}
	if tokResp.RefreshToken != "" {
		o.Config.RefreshToken = tokResp.RefreshToken
	}

	exp := time.Duration(tokResp.ExpiresIn-60) * time.Second
	if exp <= 0 {
		exp = 45 * time.Minute
	}

	onedriveTokenCacheMu.Lock()
	onedriveTokenCache[cacheKey] = onedriveTokenCacheEntry{
		accessToken: tokResp.AccessToken,
		expiresAt:   time.Now().Add(exp),
	}
	onedriveTokenCacheMu.Unlock()

	return tokResp.AccessToken, nil
}

// GetOneDriveFiles lists folders and files inside folderID using Microsoft Graph API v1.0.
func GetOneDriveFiles(cfg config.UploadConfig, folderID string, noCache ...bool) (*OneDriveListResponse, error) {
	return GetOneDriveFilesPage(cfg, folderID, "", noCache...)
}

// GetOneDriveFilesPage lists a single page of folders and files inside folderID using Microsoft Graph API v1.0.
// When pageToken is non-empty, it fetches the next page directly without using the page-1 cache.
func GetOneDriveFilesPage(cfg config.UploadConfig, folderID, pageToken string, noCache ...bool) (*OneDriveListResponse, error) {
	mgr := NewOneDriveManager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListFolderPage(context.Background(), folderID, token)
	}
	return cache.CachedHostList("onedrive", &mgr.Config, mgr.resolveRootFolder(folderID), noCache, func() (*OneDriveListResponse, error) {
		return mgr.ListFolderPage(context.Background(), folderID, "")
	})
}

func (o *OneDriveManager) ListFolder(ctx context.Context, folderID string) (*OneDriveListResponse, error) {
	return o.ListFolderPage(ctx, folderID, "")
}

func (o *OneDriveManager) ListFolderPage(ctx context.Context, folderID, pageToken string) (*OneDriveListResponse, error) {
	token, err := o.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.ListFolderPage: o.getAccessToken failed: %v", err)
		return nil, err
	}

	parentID := o.resolveRootFolder(folderID)
	base := o.driveBaseURL()
	var endpoint string
	cleanToken := strings.TrimSpace(pageToken)
	if cleanToken != "" {
		if strings.HasPrefix(cleanToken, "https://") {
			parsed, pErr := url.Parse(cleanToken)
			if pErr != nil || !strings.EqualFold(parsed.Hostname(), "graph.microsoft.com") {
				return nil, fmt.Errorf("invalid onedrive nextLink host")
			}
			endpoint = cleanToken
		} else {
			if parentID == "root" {
				endpoint = base + "/root/children?$top=1000&$skiptoken=" + url.QueryEscape(cleanToken)
			} else {
				endpoint = fmt.Sprintf("%s/items/%s/children?$top=1000&$skiptoken=%s", base, url.PathEscape(parentID), url.QueryEscape(cleanToken))
			}
		}
	} else if parentID == "root" {
		endpoint = base + "/root/children?$top=1000"
	} else {
		endpoint = fmt.Sprintf("%s/items/%s/children?$top=1000", base, url.PathEscape(parentID))
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.ListFolderPage: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+token)

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.ListFolderPage: httpClient.Do failed: %v", err)
		return nil, fmt.Errorf("onedrive list failed: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("onedrive graph error (%d): %s", resp.StatusCode, string(body))
	}

	var raw struct {
		NextLink string `json:"@odata.nextLink"`
		Value    []struct {
			ID                   string `json:"id"`
			Name                 string `json:"name"`
			Size                 int64  `json:"size"`
			WebURL               string `json:"webUrl"`
			LastModifiedDateTime string `json:"lastModifiedDateTime"`
			DownloadURL          string `json:"@microsoft.graph.downloadUrl"`
			Folder               *struct {
				ChildCount int `json:"childCount"`
			} `json:"folder"`
			File *struct {
				MimeType string `json:"mimeType"`
			} `json:"file"`
		} `json:"value"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.ListFolderPage: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("onedrive parse error: %w", err)
	}

	out := &OneDriveListResponse{
		Msg:    "OK",
		Status: 200,
		Result: OneDriveListResult{
			Folders: make([]OneDriveFolder, 0),
			Files:   make([]OneDriveFile, 0),
		},
	}

	for _, item := range raw.Value {
		if item.Folder != nil {
			out.Result.Folders = append(out.Result.Folders, OneDriveFolder{
				ID:    item.ID,
				FldID: item.ID,
				Name:  item.Name,
				Code:  item.ID,
			})
		} else {
			dlURL := item.DownloadURL
			if dlURL == "" {
				dlURL = item.WebURL
			}
			mimeType := "application/octet-stream"
			if item.File != nil && item.File.MimeType != "" {
				mimeType = item.File.MimeType
			}
			out.Result.Files = append(out.Result.Files, OneDriveFile{
				ID:          item.ID,
				FileCode:    item.ID,
				Linkid:      item.ID,
				Name:        item.Name,
				Title:       item.Name,
				Size:        item.Size,
				MimeType:    mimeType,
				DownloadURL: dlURL,
				Uploaded:    item.LastModifiedDateTime,
				FldID:       parentID,
			})
		}
	}

	nextLink := strings.TrimSpace(raw.NextLink)
	out.Pagination = config.PaginationMeta{
		NextToken: nextLink,
		HasMore:   nextLink != "",
		Total:     len(out.Result.Folders) + len(out.Result.Files),
	}

	logger.Infof("[OneDrive] Listed folder=%s: Folders=%d Files=%d HasMore=%v", parentID, len(out.Result.Folders), len(out.Result.Files), out.Pagination.HasMore)
	return out, nil
}

func (o *OneDriveManager) GetFiles(folderID string) (any, error) {
	resp, err := o.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.GetFiles: o.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (o *OneDriveManager) GetFolders(folderID string) (any, error) {
	resp, err := o.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.GetFolders: o.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (o *OneDriveManager) CreateFolder(parentID string, name string) error {
	if strings.TrimSpace(name) == "" {
		return fmt.Errorf("folder name is required")
	}
	ctx := context.Background()
	token, err := o.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.CreateFolder: o.getAccessToken failed: %v", err)
		return err
	}

	resolvedParent := o.resolveRootFolder(parentID)
	base := o.driveBaseURL()
	var endpoint string
	if resolvedParent == "root" {
		endpoint = base + "/root/children"
	} else {
		endpoint = fmt.Sprintf("%s/items/%s/children", base, url.PathEscape(resolvedParent))
	}

	payload := map[string]any{
		"name":                              strings.TrimSpace(name),
		"folder":                            map[string]any{},
		"@microsoft.graph.conflictBehavior": "rename",
	}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.CreateFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.CreateFolder: httpClient.Do failed: %v", err)
		return fmt.Errorf("onedrive create folder failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("onedrive create folder error (%d): %s", resp.StatusCode, string(body))
	}
	cache.InvalidateHostConfigCache("onedrive", &o.Config)
	return nil
}

func (o *OneDriveManager) DeleteFile(fileID string) error {
	if strings.TrimSpace(fileID) == "" {
		return fmt.Errorf("fileID is required")
	}
	ctx := context.Background()
	token, err := o.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.DeleteFile: o.getAccessToken failed: %v", err)
		return err
	}

	endpoint := fmt.Sprintf("%s/items/%s", o.driveBaseURL(), url.PathEscape(strings.TrimSpace(fileID)))
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, endpoint, nil)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.DeleteFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.DeleteFile: httpClient.Do failed: %v", err)
		return fmt.Errorf("onedrive delete failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("onedrive delete error (%d): %s", resp.StatusCode, string(body))
	}
	cache.InvalidateHostConfigCache("onedrive", &o.Config)
	return nil
}

func (o *OneDriveManager) DeleteFolder(folderID string) error {
	return o.DeleteFile(folderID)
}

func (o *OneDriveManager) RenameFile(fileID string, newName string) error {
	if strings.TrimSpace(fileID) == "" || strings.TrimSpace(newName) == "" {
		return fmt.Errorf("fileID and newName are required")
	}
	ctx := context.Background()
	token, err := o.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.RenameFile: o.getAccessToken failed: %v", err)
		return err
	}

	payload := map[string]string{"name": strings.TrimSpace(newName)}
	data, _ := json.Marshal(payload)

	endpoint := fmt.Sprintf("%s/items/%s", o.driveBaseURL(), url.PathEscape(strings.TrimSpace(fileID)))
	req, err := http.NewRequestWithContext(ctx, http.MethodPatch, endpoint, bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.RenameFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.RenameFile: httpClient.Do failed: %v", err)
		return fmt.Errorf("onedrive rename failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("onedrive rename error (%d): %s", resp.StatusCode, string(body))
	}
	cache.InvalidateHostConfigCache("onedrive", &o.Config)
	return nil
}

func (o *OneDriveManager) queryOneDriveExpectedOffset(ctx context.Context, uploadURL string) (int64, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, uploadURL, nil)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.queryOneDriveExpectedOffset: http.NewRequestWithContext failed: %v", err)
		return 0, err
	}
	resp, err := o.Client.Do(req)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.queryOneDriveExpectedOffset: o.Client.Do failed: %v", err)
		return 0, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return 0, fmt.Errorf("onedrive query upload status error (%d): %s", resp.StatusCode, string(body))
	}
	var statusResp struct {
		NextExpectedRanges []string `json:"nextExpectedRanges"`
	}
	if err := json.Unmarshal(body, &statusResp); err != nil || len(statusResp.NextExpectedRanges) == 0 {
		return 0, fmt.Errorf("no nextExpectedRanges in status response")
	}
	rangeStr := statusResp.NextExpectedRanges[0]
	parts := strings.Split(rangeStr, "-")
	if len(parts) > 0 {
		if nextOffset, err := strconv.ParseInt(strings.TrimSpace(parts[0]), 10, 64); err == nil {
			return nextOffset, nil
		}
	}
	return 0, fmt.Errorf("failed to parse nextExpectedRanges: %s", rangeStr)
}

func (o *OneDriveManager) RenameFolder(folderID string, newName string) error {
	return o.RenameFile(folderID, newName)
}

func (o *OneDriveManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("onedrive_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return o.UploadFileFromFile(tmpFile, "", nil)
}

func (o *OneDriveManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return o.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext streams a file to Microsoft OneDrive using Microsoft Graph createUploadSession
// and 10 MiB chunked PUT uploads (matching rclone backend/onedrive).
func (o *OneDriveManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)

	token, err := o.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: o.getAccessToken failed: %v", err)
		return nil, err
	}

	parentID := o.resolveRootFolder(folderID)
	base := o.driveBaseURL()
	escapedName := url.PathEscape(fileName)

	var createSessionURL string
	if parentID == "root" {
		createSessionURL = fmt.Sprintf("%s/root:/%s:/createUploadSession", base, escapedName)
	} else {
		createSessionURL = fmt.Sprintf("%s/items/%s:/%s:/createUploadSession", base, url.PathEscape(parentID), escapedName)
	}

	sessionReqBody := map[string]any{
		"item": map[string]any{
			"@microsoft.graph.conflictBehavior": "replace",
			"name":                              fileName,
		},
	}
	sessionBytes, _ := json.Marshal(sessionReqBody)

	var sessionInfo struct {
		UploadURL string `json:"uploadUrl"`
	}

	// Create upload session with exponential backoff & retry
	err = pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, "OneDrive createUploadSession", func(attempt int) error {
		initReq, err := http.NewRequestWithContext(ctx, http.MethodPost, createSessionURL, bytes.NewReader(sessionBytes))
		if err != nil {
			logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
			return err
		}
		initReq.Header.Set("Authorization", "Bearer "+token)
		initReq.Header.Set("Content-Type", "application/json")

		initResp, err := o.Client.Do(initReq)
		if err != nil {
			logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: o.Client.Do failed: %v", err)
			return err
		}
		defer initResp.Body.Close()

		initBody, _ := io.ReadAll(initResp.Body)
		if pacer.IsTransientHTTPStatus(initResp.StatusCode) {
			return fmt.Errorf("onedrive createUploadSession transient status %d: %s", initResp.StatusCode, string(initBody))
		}
		if initResp.StatusCode < 200 || initResp.StatusCode >= 300 {
			return fmt.Errorf("onedrive createUploadSession error (%d): %s", initResp.StatusCode, string(initBody))
		}

		if err := json.Unmarshal(initBody, &sessionInfo); err != nil || sessionInfo.UploadURL == "" {
			return fmt.Errorf("onedrive createUploadSession missing uploadUrl: %s", string(initBody))
		}
		return nil
	})
	if err != nil {
		logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
		return nil, fmt.Errorf("failed to create onedrive upload session: %w", err)
	}

	startTime := time.Now()
	progressTracker := &progress.HostProgressReader{
		HostName:   "OneDrive",
		Total:      fileSize,
		StartTime:  startTime,
		LastReport: startTime,
		ProgressFn: progressFn,
	}

	var finalRespBody []byte
	var offset int64 = 0

	for offset < fileSize || fileSize == 0 {
		chunkLen := int64(onedriveUploadChunkSize)
		if offset+chunkLen > fileSize {
			chunkLen = fileSize - offset
		}

		currentOffset := offset
		currentLen := chunkLen

		// Execute chunk PUT upload with rclone-style pacer retry and session status offset recovery
		chunkErr := pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, fmt.Sprintf("OneDrive chunk [%d-%d]", currentOffset, currentOffset+currentLen-1), func(attempt int) error {
			// On retry attempts, check if Microsoft Graph already accepted a higher byte offset
			if attempt > 0 {
				if nextOff, qErr := o.queryOneDriveExpectedOffset(ctx, sessionInfo.UploadURL); qErr == nil && nextOff > currentOffset {
					logger.Infof("[OneDrive] Recovered session offset: jumping from %d to %d", currentOffset, nextOff)
					currentOffset = nextOff
					if currentOffset >= fileSize && fileSize > 0 {
						return nil // Completed
					}
					currentLen = int64(onedriveUploadChunkSize)
					if currentOffset+currentLen > fileSize {
						currentLen = fileSize - currentOffset
					}
				}
			}

			// Reset progress tracker to the current chunk's start offset to prevent double-counting on retry
			progressTracker.Uploaded = currentOffset
			progressTracker.LastBytes = currentOffset

			section := io.NewSectionReader(file, currentOffset, currentLen)
			progressTracker.Reader = section

			putReq, err := http.NewRequestWithContext(ctx, http.MethodPut, sessionInfo.UploadURL, progressTracker)
			if err != nil {
				logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
				return err
			}
			putReq.ContentLength = currentLen
			putReq.Header.Set("Content-Length", fmt.Sprintf("%d", currentLen))
			if fileSize > 0 {
				putReq.Header.Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", currentOffset, currentOffset+currentLen-1, fileSize))
			}

			putResp, err := o.Client.Do(putReq)
			if err != nil {
				logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: o.Client.Do failed: %v", err)
				return err
			}
			defer putResp.Body.Close()
			respBytes, _ := io.ReadAll(putResp.Body)

			if pacer.IsTransientHTTPStatus(putResp.StatusCode) {
				return fmt.Errorf("onedrive chunk upload transient status %d: %s", putResp.StatusCode, string(respBytes))
			}
			if putResp.StatusCode < 200 || putResp.StatusCode >= 300 {
				return fmt.Errorf("onedrive chunk upload error (%d): %s", putResp.StatusCode, string(respBytes))
			}

			finalRespBody = respBytes
			return nil
		})

		if chunkErr != nil {
			logger.Errorf("[OneDrive] OneDriveManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", chunkErr)
			return nil, chunkErr
		}

		offset = currentOffset + currentLen
		if fileSize == 0 || offset >= fileSize {
			break
		}
	}

	var uploaded struct {
		ID          string `json:"id"`
		Name        string `json:"name"`
		WebURL      string `json:"webUrl"`
		DownloadURL string `json:"@microsoft.graph.downloadUrl"`
	}
	_ = json.Unmarshal(finalRespBody, &uploaded)

	viewURL := uploaded.WebURL
	if viewURL == "" {
		viewURL = uploaded.DownloadURL
	}

	logger.Infof("[OneDrive] Upload completed: %s (ID=%s)", fileName, uploaded.ID)
	cache.InvalidateHostConfigCache("onedrive", &o.Config)
	return map[string]any{
		"status":   200,
		"filecode": uploaded.ID,
		"filename": fileName,
		"url":      viewURL,
	}, nil
}

func StopPCloudOAuthListener()    { oauthutil.StopActiveServer() }
func StopDropboxOAuthServer()     { oauthutil.StopActiveServer() }
func StopGoogleDriveOAuthServer() { oauthutil.StopActiveServer() }
