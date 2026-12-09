package dropbox

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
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

// Constants modeled after github.com/rclone/rclone/backend/dropbox/dropbox.go.
const (
	defaultDropboxClientID              = "5jcck7diasz0rqy"
	defaultDropboxEncryptedClientSecret = "fRS5vVLr2v6FbyXYnIgjwBuUAt0osq_QZTXAEcmZ7g"
	dropboxOAuthAuthorizeURL            = "https://www.dropbox.com/oauth2/authorize"
	dropboxOAuthTokenURL                = "https://api.dropboxapi.com/oauth2/token"
	DropboxAPIBaseURL                   = "https://api.dropboxapi.com/2"
	dropboxAPIBaseURL                   = DropboxAPIBaseURL
	DropboxContentBaseURL               = "https://content.dropboxapi.com/2"
	dropboxContentBaseURL               = DropboxContentBaseURL

	// DropboxOAuthRedirectURI is registered in rclone's built-in Dropbox app.
	DropboxOAuthRedirectURI = "http://localhost:53682/"
	DropboxOAuthListenAddr  = "127.0.0.1:53682"

	// rclone defaultChunkSize for Dropbox is 48 MiB (must be a multiple of 4 MiB).
	dropboxUploadChunkSize = 48 * 1024 * 1024
)

func defaultDropboxClientSecret() string {
	return revealRcloneSecret(defaultDropboxEncryptedClientSecret)
}

type dropboxTokenCacheEntry struct {
	accessToken string
	expiresAt   time.Time
}

var (
	dropboxTokenCache   = make(map[string]dropboxTokenCacheEntry)
	dropboxTokenCacheMu sync.Mutex
)

// DropboxOAuthSession holds the live state of the rclone-compatible localhost:53682 Dropbox OAuth2 listener.
type DropboxOAuthSession struct {
	Status       string    `json:"status"` // "idle", "pending", "completed", "error"
	State        string    `json:"state"`
	AuthURL      string    `json:"auth_url"`
	LocalURL     string    `json:"local_url"`
	ClientID     string    `json:"client_id"`
	ClientSecret string    `json:"client_secret,omitempty"`
	TargetTitle  string    `json:"target_title,omitempty"`
	RefreshToken string    `json:"refresh_token,omitempty"`
	AccessToken  string    `json:"access_token,omitempty"`
	AccountID    string    `json:"account_id,omitempty"`
	UserEmail    string    `json:"user_email,omitempty"`
	UserName     string    `json:"user_name,omitempty"`
	Error        string    `json:"error,omitempty"`
	UpdatedAt    time.Time `json:"updated_at"`
}

var (
	dropboxOAuthMu      sync.Mutex
	dropboxOAuthSrv     *http.Server
	dropboxOAuthSession = DropboxOAuthSession{Status: "idle"}
)

func resolveDropboxOAuthCreds(clientID, clientSecret string) (string, string) {
	cid := strings.TrimSpace(clientID)
	csec := strings.TrimSpace(clientSecret)
	if cid == "" {
		cid = defaultDropboxClientID
	}
	if csec == "" {
		csec = defaultDropboxClientSecret()
	}
	return cid, csec
}

// BuildDropboxAuthURL constructs the Dropbox OAuth2 authorization URL redirecting to http://localhost:53682/.
func BuildDropboxAuthURL(clientID, state string) string {
	cid, _ := resolveDropboxOAuthCreds(clientID, "")
	params := url.Values{}
	params.Set("client_id", cid)
	params.Set("redirect_uri", DropboxOAuthRedirectURI)
	params.Set("response_type", "code")
	params.Set("token_access_type", "offline")
	if strings.TrimSpace(state) != "" {
		params.Set("state", strings.TrimSpace(state))
	}
	return dropboxOAuthAuthorizeURL + "?" + params.Encode()
}

// ExchangeDropboxAuthCode exchanges a Dropbox OAuth2 authorization code (or redirect URL / rclone JSON token) for a refresh_token.
func ExchangeDropboxAuthCode(ctx context.Context, codeOrURL, clientID, clientSecret string) (*DropboxOAuthSession, error) {
	raw := strings.TrimSpace(codeOrURL)
	if raw == "" {
		return nil, fmt.Errorf("authorization code is empty")
	}

	// Support pasting an rclone JSON token block directly: {"access_token":"...","refresh_token":"..."}
	if strings.HasPrefix(raw, "{") && (strings.Contains(raw, "refresh_token") || strings.Contains(raw, "access_token")) {
		var rcloneTok struct {
			AccessToken  string `json:"access_token"`
			RefreshToken string `json:"refresh_token"`
		}
		if err := json.Unmarshal([]byte(raw), &rcloneTok); err == nil && (rcloneTok.RefreshToken != "" || rcloneTok.AccessToken != "") {
			cid, csec := resolveDropboxOAuthCreds(clientID, clientSecret)
			sess := &DropboxOAuthSession{
				Status:       "completed",
				ClientID:     cid,
				ClientSecret: csec,
				RefreshToken: rcloneTok.RefreshToken,
				AccessToken:  rcloneTok.AccessToken,
				UpdatedAt:    time.Now(),
			}
			populateDropboxProfile(ctx, sess)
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

	cid, csec := resolveDropboxOAuthCreds(clientID, clientSecret)

	form := url.Values{}
	form.Set("code", code)
	form.Set("grant_type", "authorization_code")
	form.Set("redirect_uri", DropboxOAuthRedirectURI)
	form.Set("client_id", cid)
	form.Set("client_secret", csec)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxOAuthTokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		logger.Errorf("[Dropbox] ExchangeDropboxAuthCode: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[Dropbox] ExchangeDropboxAuthCode: httpClient.Do failed: %v", err)
		return nil, fmt.Errorf("dropbox token exchange failed: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("dropbox oauth2 token error (%d): %s", resp.StatusCode, string(bodyBytes))
	}

	var tokResp struct {
		AccessToken  string `json:"access_token"`
		RefreshToken string `json:"refresh_token"`
		TokenType    string `json:"token_type"`
		ExpiresIn    int    `json:"expires_in"`
		AccountID    string `json:"account_id"`
	}
	if err := json.Unmarshal(bodyBytes, &tokResp); err != nil {
		logger.Errorf("[Dropbox] ExchangeDropboxAuthCode: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse dropbox token response: %w", err)
	}
	if tokResp.RefreshToken == "" && tokResp.AccessToken == "" {
		return nil, fmt.Errorf("dropbox oauth2 response did not include refresh_token or access_token")
	}

	result := &DropboxOAuthSession{
		Status:       "completed",
		ClientID:     cid,
		ClientSecret: csec,
		RefreshToken: tokResp.RefreshToken,
		AccessToken:  tokResp.AccessToken,
		AccountID:    tokResp.AccountID,
		UpdatedAt:    time.Now(),
	}

	if tokResp.RefreshToken != "" && tokResp.AccessToken != "" {
		cacheKey := cid + "|" + tokResp.RefreshToken
		dropboxTokenCacheMu.Lock()
		dropboxTokenCache[cacheKey] = dropboxTokenCacheEntry{
			accessToken: tokResp.AccessToken,
			expiresAt:   time.Now().Add(3 * time.Hour),
		}
		dropboxTokenCacheMu.Unlock()
	}

	populateDropboxProfile(ctx, result)
	return result, nil
}

func populateDropboxProfile(ctx context.Context, sess *DropboxOAuthSession) {
	if sess == nil || sess.AccessToken == "" {
		return
	}
	httpClient := &http.Client{Timeout: 15 * time.Second}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxAPIBaseURL+"/users/get_current_account", bytes.NewReader([]byte("null")))
	if err != nil {
		logger.Errorf("[Dropbox] populateDropboxProfile: http.NewRequestWithContext failed: %v", err)
		return
	}
	req.Header.Set("Authorization", "Bearer "+sess.AccessToken)
	req.Header.Set("Content-Type", "application/json")

	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[Dropbox] populateDropboxProfile: httpClient.Do failed: %v", err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusOK {
		var acct struct {
			AccountID string `json:"account_id"`
			Email     string `json:"email"`
			Name      struct {
				DisplayName string `json:"display_name"`
			} `json:"name"`
		}
		if b, err := io.ReadAll(resp.Body); err == nil && json.Unmarshal(b, &acct) == nil {
			if acct.AccountID != "" {
				sess.AccountID = acct.AccountID
			}
			sess.UserEmail = acct.Email
			sess.UserName = acct.Name.DisplayName
		}
	}
}

// GetDropboxOAuthStatus returns a snapshot of the current Dropbox OAuth2 capture session.
func GetDropboxOAuthStatus() DropboxOAuthSession {
	dropboxOAuthMu.Lock()
	defer dropboxOAuthMu.Unlock()
	return dropboxOAuthSession
}

// StopDropboxOAuthServer stops any active localhost:53682 Dropbox OAuth listener.
func StopDropboxOAuthServer() {
	dropboxOAuthMu.Lock()
	srv := dropboxOAuthSrv
	dropboxOAuthSrv = nil
	if dropboxOAuthSession.Status == "pending" {
		dropboxOAuthSession.Status = "idle"
	}
	dropboxOAuthMu.Unlock()

	if srv != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
	}
}

// StartDropboxOAuthFlow starts the rclone-compatible local callback server at http://localhost:53682/
// and invokes onComplete when the user finishes authorizing Dropbox in their browser.
func StartDropboxOAuthFlow(clientID, clientSecret, targetTitle string, onComplete func(DropboxOAuthSession)) (*DropboxOAuthSession, error) {
	StopPCloudOAuthListener()
	StopGoogleDriveOAuthServer()
	StopOneDriveOAuthServer()
	StopDropboxOAuthServer()

	cid, csec := resolveDropboxOAuthCreds(clientID, clientSecret)
	state := fmt.Sprintf("dbx_%d", time.Now().UnixNano())
	authURL := BuildDropboxAuthURL(cid, state)
	localURL := fmt.Sprintf("http://localhost:53682/auth?state=%s", url.QueryEscape(state))

	ln, err := net.Listen("tcp", DropboxOAuthListenAddr)
	if err != nil {
		logger.Errorf("[Dropbox] StartDropboxOAuthFlow: net.Listen failed: %v", err)
		return nil, fmt.Errorf("failed to listen on %s (port 53682 may be in use by rclone or another process): %w", DropboxOAuthListenAddr, err)
	}

	sess := DropboxOAuthSession{
		Status:       "pending",
		State:        state,
		AuthURL:      authURL,
		LocalURL:     localURL,
		ClientID:     cid,
		ClientSecret: csec,
		TargetTitle:  strings.TrimSpace(targetTitle),
		UpdatedAt:    time.Now(),
	}

	dropboxOAuthMu.Lock()
	dropboxOAuthSession = sess
	dropboxOAuthMu.Unlock()

	mux := http.NewServeMux()
	var srv *http.Server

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
			_, _ = fmt.Fprint(w, renderOAuthResultHTML(false, "Invalid OAuth state parameter (CSRF check failed).", "", ""))
			return
		}

		if oauthErr != "" {
			errMsg := fmt.Sprintf("Dropbox OAuth returned error: %s %s", oauthErr, oauthErrDesc)
			dropboxOAuthMu.Lock()
			dropboxOAuthSession.Status = "error"
			dropboxOAuthSession.Error = strings.TrimSpace(errMsg)
			dropboxOAuthSession.UpdatedAt = time.Now()
			snap := dropboxOAuthSession
			dropboxOAuthMu.Unlock()

			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = fmt.Fprint(w, renderOAuthResultHTML(false, errMsg, "", ""))
			if onComplete != nil {
				go onComplete(snap)
			}
			go func() {
				time.Sleep(3 * time.Second)
				StopDropboxOAuthServer()
			}()
			return
		}

		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		exchanged, err := ExchangeDropboxAuthCode(ctx, code, cid, csec)
		if err != nil {
			logger.Errorf("[Dropbox] StartDropboxOAuthFlow: ExchangeDropboxAuthCode failed: %v", err)
			errMsg := err.Error()
			dropboxOAuthMu.Lock()
			dropboxOAuthSession.Status = "error"
			dropboxOAuthSession.Error = errMsg
			dropboxOAuthSession.UpdatedAt = time.Now()
			snap := dropboxOAuthSession
			dropboxOAuthMu.Unlock()

			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = fmt.Fprint(w, renderOAuthResultHTML(false, errMsg, "", ""))
			if onComplete != nil {
				go onComplete(snap)
			}
			go func() {
				time.Sleep(3 * time.Second)
				StopDropboxOAuthServer()
			}()
			return
		}

		dropboxOAuthMu.Lock()
		dropboxOAuthSession.Status = "completed"
		dropboxOAuthSession.RefreshToken = exchanged.RefreshToken
		dropboxOAuthSession.AccessToken = exchanged.AccessToken
		dropboxOAuthSession.AccountID = exchanged.AccountID
		dropboxOAuthSession.UserEmail = exchanged.UserEmail
		dropboxOAuthSession.UserName = exchanged.UserName
		dropboxOAuthSession.Error = ""
		dropboxOAuthSession.UpdatedAt = time.Now()
		snap := dropboxOAuthSession
		dropboxOAuthMu.Unlock()

		logger.Infof("[Dropbox OAuth] Captured fresh refresh_token via localhost:53682 (user=%s)", exchanged.UserEmail)

		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprint(w, renderOAuthResultHTML(true, "Dropbox OAuth2 Refresh Token captured automatically by Uploader Plus.", exchanged.RefreshToken, exchanged.UserEmail))

		if onComplete != nil {
			go onComplete(snap)
		}
		go func() {
			time.Sleep(4 * time.Second)
			StopDropboxOAuthServer()
		}()
	})

	srv = &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	dropboxOAuthMu.Lock()
	dropboxOAuthSrv = srv
	dropboxOAuthMu.Unlock()
	oauthutil.SetActiveServer(srv)

	go func() {
		logger.Infof("[Dropbox OAuth] Listening on http://localhost:53682/ for Dropbox OAuth callback")
		if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
			logger.Warnf("[Dropbox OAuth] Listener stopped with error: %v", err)
		}
	}()

	// Auto-timeout after 5 minutes if unused so port 53682 is never leaked indefinitely
	go func(expectedState string) {
		time.Sleep(5 * time.Minute)
		dropboxOAuthMu.Lock()
		stillPending := dropboxOAuthSession.State == expectedState && dropboxOAuthSession.Status == "pending"
		dropboxOAuthMu.Unlock()
		if stillPending {
			StopDropboxOAuthServer()
		}
	}(state)

	return &sess, nil
}

// DropboxManager implements domain.HostFileManager for Dropbox (modeled after github.com/rclone/rclone/backend/dropbox).
type DropboxManager struct {
	Config       *config.UploadConfig
	AccessToken  string
	RefreshToken string
	ClientID     string
	ClientSecret string
	RootFolder   string
	Client       *http.Client
}

// NewDropboxManager creates a DropboxManager from an UploadConfig.
func NewDropboxManager(cfg *config.UploadConfig) *DropboxManager {
	if cfg == nil {
		return &DropboxManager{
			ClientID:     defaultDropboxClientID,
			ClientSecret: defaultDropboxClientSecret(),
			Client:       &http.Client{Timeout: 0},
		}
	}

	accessTok := strings.TrimSpace(cfg.APIKey)
	refreshTok := strings.TrimSpace(cfg.RefreshToken)
	clientID := strings.TrimSpace(cfg.ClientID)
	if clientID == "" {
		clientID = strings.TrimSpace(cfg.Username)
	}
	clientSecret := strings.TrimSpace(cfg.ClientSecret)
	if clientSecret == "" {
		clientSecret = strings.TrimSpace(cfg.Pass)
	}

	// Support pasting an rclone JSON token block into RefreshToken or APIKey
	for _, candidate := range []string{refreshTok, accessTok} {
		if strings.HasPrefix(candidate, "{") && (strings.Contains(candidate, "refresh_token") || strings.Contains(candidate, "access_token")) {
			var tokObj struct {
				AccessToken  string `json:"access_token"`
				RefreshToken string `json:"refresh_token"`
			}
			if err := json.Unmarshal([]byte(candidate), &tokObj); err == nil {
				if tokObj.RefreshToken != "" {
					refreshTok = tokObj.RefreshToken
				}
				if tokObj.AccessToken != "" && accessTok == candidate {
					accessTok = tokObj.AccessToken
				}
			}
		}
	}

	if clientID == "" {
		clientID = defaultDropboxClientID
	}
	if clientSecret == "" {
		clientSecret = defaultDropboxClientSecret()
	} else {
		clientSecret = revealRcloneSecret(clientSecret)
	}

	return &DropboxManager{
		Config:       cfg,
		AccessToken:  accessTok,
		RefreshToken: refreshTok,
		ClientID:     clientID,
		ClientSecret: clientSecret,
		RootFolder:   strings.TrimSpace(cfg.RootFolderID),
		Client:       &http.Client{Timeout: 0},
	}
}

func (d *DropboxManager) getAccessToken(ctx context.Context) (string, error) {
	if d.RefreshToken != "" {
		cacheKey := d.ClientID + "|" + d.RefreshToken
		dropboxTokenCacheMu.Lock()
		if entry, ok := dropboxTokenCache[cacheKey]; ok && time.Now().Before(entry.expiresAt) {
			tok := entry.accessToken
			dropboxTokenCacheMu.Unlock()
			return tok, nil
		}
		dropboxTokenCacheMu.Unlock()

		form := url.Values{}
		form.Set("grant_type", "refresh_token")
		form.Set("refresh_token", d.RefreshToken)
		form.Set("client_id", d.ClientID)
		form.Set("client_secret", d.ClientSecret)

		req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxOAuthTokenURL, strings.NewReader(form.Encode()))
		if err != nil {
			logger.Errorf("[Dropbox] DropboxManager.getAccessToken: http.NewRequestWithContext failed: %v", err)
			return "", err
		}
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

		httpClient := &http.Client{Timeout: 30 * time.Second}
		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[Dropbox] DropboxManager.getAccessToken: httpClient.Do failed: %v", err)
			return "", fmt.Errorf("dropbox token refresh request failed: %w", err)
		}
		defer resp.Body.Close()

		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			return "", fmt.Errorf("dropbox oauth2 refresh failed (%d): %s", resp.StatusCode, string(body))
		}

		var tokResp struct {
			AccessToken string `json:"access_token"`
			ExpiresIn   int    `json:"expires_in"`
		}
		if err := json.Unmarshal(body, &tokResp); err != nil || tokResp.AccessToken == "" {
			return "", fmt.Errorf("dropbox oauth2 invalid token response: %s", string(body))
		}

		ttl := 3 * time.Hour
		if tokResp.ExpiresIn > 120 {
			ttl = time.Duration(tokResp.ExpiresIn-60) * time.Second
		}

		dropboxTokenCacheMu.Lock()
		dropboxTokenCache[cacheKey] = dropboxTokenCacheEntry{
			accessToken: tokResp.AccessToken,
			expiresAt:   time.Now().Add(ttl),
		}
		dropboxTokenCacheMu.Unlock()

		return tokResp.AccessToken, nil
	}

	if d.AccessToken != "" {
		return d.AccessToken, nil
	}

	return "", fmt.Errorf("dropbox credentials missing: provide a Refresh Token (or authorize via localhost:53682) or Access Token in Host Manager")
}

// normalizeDropboxPath normalizes a folder/file path for Dropbox API v2 ("" for root, "/sub/path" or "id:..." otherwise).
func (d *DropboxManager) normalizeDropboxPath(p string) string {
	trimmed := strings.TrimSpace(p)
	if trimmed == "" || trimmed == "/" || strings.EqualFold(trimmed, "root") {
		root := strings.TrimSpace(d.RootFolder)
		if root == "" || root == "/" || strings.EqualFold(root, "root") {
			return ""
		}
		if strings.HasPrefix(root, "id:") {
			return root
		}
		return "/" + strings.Trim(root, "/")
	}
	if strings.HasPrefix(trimmed, "id:") {
		return trimmed
	}
	return "/" + strings.Trim(trimmed, "/")
}

type dropboxEntry struct {
	Tag            string `json:".tag"`
	Name           string `json:"name"`
	ID             string `json:"id"`
	PathLower      string `json:"path_lower"`
	PathDisplay    string `json:"path_display"`
	Size           int64  `json:"size"`
	ServerModified string `json:"server_modified"`
}

// GetDropboxFilesWithCache lists files and folders in Dropbox with caching support.
func GetDropboxFilesWithCache(cfg *config.UploadConfig, folderID string, noCache ...bool) (any, error) {
	return GetDropboxFilesPage(cfg, folderID, "", noCache...)
}

// GetDropboxFilesPage lists a single page of files and folders in Dropbox using cursor pagination.
func GetDropboxFilesPage(cfg *config.UploadConfig, folderID, pageToken string, noCache ...bool) (any, error) {
	mgr := NewDropboxManager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListDirectoryPage(folderID, token)
	}
	return cache.CachedHostList("dropbox", cfg, mgr.normalizeDropboxPath(folderID), noCache, func() (map[string]any, error) {
		return mgr.ListDirectoryPage(folderID, "")
	})
}

func (d *DropboxManager) listEntriesPage(ctx context.Context, folderID, pageToken string) ([]dropboxEntry, string, bool, error) {
	token, err := d.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.listEntriesPage: d.getAccessToken failed: %v", err)
		return nil, "", false, err
	}

	var endpoint string
	var bodyBytes []byte
	if cleanToken := strings.TrimSpace(pageToken); cleanToken != "" {
		endpoint = dropboxAPIBaseURL + "/files/list_folder/continue"
		bodyBytes, _ = json.Marshal(map[string]string{"cursor": cleanToken})
	} else {
		endpoint = dropboxAPIBaseURL + "/files/list_folder"
		targetPath := d.normalizeDropboxPath(folderID)
		payload := map[string]any{
			"path":                                targetPath,
			"recursive":                           false,
			"include_deleted":                     false,
			"include_has_explicit_shared_members": false,
			"include_mounted_folders":             true,
			"limit":                               2000,
		}
		bodyBytes, _ = json.Marshal(payload)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.listEntriesPage: http.NewRequestWithContext failed: %v", err)
		return nil, "", false, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.listEntriesPage: httpClient.Do failed: %v", err)
		return nil, "", false, fmt.Errorf("dropbox list_folder failed: %w", err)
	}
	defer resp.Body.Close()

	respData, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, "", false, fmt.Errorf("dropbox list_folder error (%d): %s", resp.StatusCode, string(respData))
	}

	var listResp struct {
		Entries []dropboxEntry `json:"entries"`
		Cursor  string         `json:"cursor"`
		HasMore bool           `json:"has_more"`
	}
	if err := json.Unmarshal(respData, &listResp); err != nil {
		logger.Errorf("[Dropbox] DropboxManager.listEntriesPage: json.Unmarshal failed: %v", err)
		return nil, "", false, fmt.Errorf("failed to parse dropbox list_folder response: %w", err)
	}

	nextCursor := ""
	if listResp.HasMore {
		nextCursor = strings.TrimSpace(listResp.Cursor)
	}
	return listResp.Entries, nextCursor, listResp.HasMore && nextCursor != "", nil
}

// ListDirectory returns both folders and files in the unified dashboard/video-file-manager format.
func (d *DropboxManager) ListDirectory(folderID string) (map[string]any, error) {
	return d.ListDirectoryPage(folderID, "")
}

// ListDirectoryPage returns a single paginated slice of folders and files from Dropbox.
func (d *DropboxManager) ListDirectoryPage(folderID, pageToken string) (map[string]any, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	entries, nextCursor, hasMore, err := d.listEntriesPage(ctx, folderID, pageToken)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.ListDirectoryPage: d.listEntriesPage failed: %v", err)
		return nil, err
	}

	folders := make([]map[string]any, 0)
	files := make([]map[string]any, 0)

	for _, item := range entries {
		itemPath := item.PathDisplay
		if itemPath == "" {
			itemPath = item.PathLower
		}
		if itemPath == "" {
			itemPath = item.ID
		}
		if item.Tag == "folder" {
			folders = append(folders, map[string]any{
				"id":     itemPath,
				"fld_id": itemPath,
				"name":   item.Name,
				"code":   item.ID,
			})
		} else if item.Tag == "file" {
			files = append(files, map[string]any{
				"file_code": itemPath,
				"id":        item.ID,
				"title":     item.Name,
				"name":      item.Name,
				"size":      item.Size,
				"uploaded":  item.ServerModified,
			})
		}
	}

	return map[string]any{
		"status": 200,
		"pagination": config.PaginationMeta{
			NextToken: nextCursor,
			HasMore:   hasMore,
			Total:     len(folders) + len(files),
		},
		"result": map[string]any{
			"folders": folders,
			"files":   files,
		},
	}, nil
}

func (d *DropboxManager) GetFiles(folderID string) (any, error) {
	dir, err := d.ListDirectory(folderID)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.GetFiles: d.ListDirectory failed: %v", err)
		return nil, err
	}
	res, _ := dir["result"].(map[string]any)
	pg, _ := dir["pagination"].(config.PaginationMeta)
	files, _ := res["files"].([]map[string]any)
	return config.NewPaginatedList(files, len(files), pg.NextToken, pg.HasMore), nil
}

func (d *DropboxManager) GetFolders(folderID string) (any, error) {
	dir, err := d.ListDirectory(folderID)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.GetFolders: d.ListDirectory failed: %v", err)
		return nil, err
	}
	res, _ := dir["result"].(map[string]any)
	pg, _ := dir["pagination"].(config.PaginationMeta)
	folders, _ := res["folders"].([]map[string]any)
	return config.NewPaginatedList(folders, len(folders), pg.NextToken, pg.HasMore), nil
}

func (d *DropboxManager) CreateFolder(parentID string, name string) error {
	trimmedName := strings.Trim(strings.TrimSpace(name), "/")
	if trimmedName == "" {
		return fmt.Errorf("folder name is required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	token, err := d.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.CreateFolder: d.getAccessToken failed: %v", err)
		return err
	}

	parentPath := d.normalizeDropboxPath(parentID)
	if strings.HasPrefix(parentPath, "id:") {
		if resolved, rErr := d.resolveMetadataPath(ctx, token, parentPath); rErr == nil && resolved != "" {
			parentPath = resolved
		}
	}

	fullPath := "/" + trimmedName
	if parentPath != "" {
		fullPath = strings.TrimRight(parentPath, "/") + "/" + trimmedName
	}

	payload := map[string]any{
		"path":       fullPath,
		"autorename": false,
	}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxAPIBaseURL+"/files/create_folder_v2", bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.CreateFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.CreateFolder: httpClient.Do failed: %v", err)
		return fmt.Errorf("dropbox create_folder_v2 failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("dropbox create_folder_v2 error (%d): %s", resp.StatusCode, string(body))
	}
	cache.InvalidateHostConfigCache("dropbox", d.Config)
	return nil
}

func (d *DropboxManager) resolveMetadataPath(ctx context.Context, token, fileIDOrPath string) (string, error) {
	payload := map[string]any{"path": strings.TrimSpace(fileIDOrPath)}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxAPIBaseURL+"/files/get_metadata", bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.resolveMetadataPath: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 20 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.resolveMetadataPath: httpClient.Do failed: %v", err)
		return "", err
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("dropbox get_metadata error (%d): %s", resp.StatusCode, string(body))
	}

	var meta dropboxEntry
	if err := json.Unmarshal(body, &meta); err != nil {
		logger.Errorf("[Dropbox] DropboxManager.resolveMetadataPath: json.Unmarshal failed: %v", err)
		return "", err
	}
	if meta.PathDisplay != "" {
		return meta.PathDisplay, nil
	}
	return meta.PathLower, nil
}

func (d *DropboxManager) DeleteFile(fileID string) error {
	target := strings.TrimSpace(fileID)
	if target == "" {
		return fmt.Errorf("fileID is required")
	}
	if !strings.HasPrefix(target, "/") && !strings.HasPrefix(target, "id:") {
		target = "/" + target
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	token, err := d.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.DeleteFile: d.getAccessToken failed: %v", err)
		return err
	}

	payload := map[string]string{"path": target}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxAPIBaseURL+"/files/delete_v2", bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.DeleteFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.DeleteFile: httpClient.Do failed: %v", err)
		return fmt.Errorf("dropbox delete_v2 failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("dropbox delete_v2 error (%d): %s", resp.StatusCode, string(body))
	}
	cache.InvalidateHostConfigCache("dropbox", d.Config)
	return nil
}

func (d *DropboxManager) DeleteFolder(folderID string) error {
	return d.DeleteFile(folderID)
}

func (d *DropboxManager) RenameFile(fileID string, newName string) error {
	target := strings.TrimSpace(fileID)
	trimmedNew := strings.Trim(strings.TrimSpace(newName), "/")
	if target == "" || trimmedNew == "" {
		return fmt.Errorf("fileID and newName are required")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	token, err := d.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.RenameFile: d.getAccessToken failed: %v", err)
		return err
	}

	fromPath := target
	if strings.HasPrefix(fromPath, "id:") {
		resolved, rErr := d.resolveMetadataPath(ctx, token, fromPath)
		if rErr != nil || resolved == "" {
			return fmt.Errorf("failed to resolve dropbox path for %s: %w", fromPath, rErr)
		}
		fromPath = resolved
	} else if !strings.HasPrefix(fromPath, "/") {
		fromPath = "/" + fromPath
	}

	parentDir := path.Dir(fromPath)
	toPath := "/" + trimmedNew
	if parentDir != "." && parentDir != "/" {
		toPath = strings.TrimRight(parentDir, "/") + "/" + trimmedNew
	}

	payload := map[string]any{
		"from_path":  fromPath,
		"to_path":    toPath,
		"autorename": true,
	}
	data, _ := json.Marshal(payload)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxAPIBaseURL+"/files/move_v2", bytes.NewReader(data))
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.RenameFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.RenameFile: httpClient.Do failed: %v", err)
		return fmt.Errorf("dropbox move_v2 failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("dropbox move_v2 error (%d): %s", resp.StatusCode, string(body))
	}
	cache.InvalidateHostConfigCache("dropbox", d.Config)
	return nil
}

func (d *DropboxManager) RenameFolder(folderID string, newName string) error {
	return d.RenameFile(folderID, newName)
}

func (d *DropboxManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("dropbox_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[Dropbox] DropboxManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return d.UploadFileFromFile(tmpFile, "", nil)
}

func (d *DropboxManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return d.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext uploads a local file to Dropbox using single-request /files/upload for files <= 48 MiB
// and chunked /files/upload_session/{start,append_v2,finish} for larger files (matching rclone backend/dropbox).
func (d *DropboxManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)

	token, err := d.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: d.getAccessToken failed: %v", err)
		return nil, err
	}

	parentPath := d.normalizeDropboxPath(folderID)
	if strings.HasPrefix(parentPath, "id:") {
		if resolved, rErr := d.resolveMetadataPath(ctx, token, parentPath); rErr == nil && resolved != "" {
			parentPath = resolved
		}
	}
	destPath := "/" + fileName
	if parentPath != "" {
		destPath = strings.TrimRight(parentPath, "/") + "/" + fileName
	}

	startTime := time.Now()
	progressTracker := &progress.HostProgressReader{
		HostName:   "Dropbox",
		Total:      fileSize,
		StartTime:  startTime,
		LastReport: startTime,
		ProgressFn: progressFn,
	}

	var uploadedEntry dropboxEntry

	if fileSize <= dropboxUploadChunkSize {
		argJSON, _ := json.Marshal(map[string]any{
			"path":            destPath,
			"mode":            "overwrite",
			"autorename":      false,
			"mute":            false,
			"strict_conflict": false,
		})

		err = pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, "Dropbox files/upload", func(attempt int) error {
			if _, err := file.Seek(0, io.SeekStart); err != nil {
				logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: file.Seek failed: %v", err)
				return err
			}
			progressTracker.Uploaded = 0
			progressTracker.LastBytes = 0
			progressTracker.Reader = file

			req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxContentBaseURL+"/files/upload", progressTracker)
			if err != nil {
				logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
				return err
			}
			req.ContentLength = fileSize
			req.Header.Set("Authorization", "Bearer "+token)
			req.Header.Set("Content-Type", "application/octet-stream")
			req.Header.Set("Dropbox-API-Arg", encodeDropboxAPIArg(argJSON))

			resp, err := d.Client.Do(req)
			if err != nil {
				logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: d.Client.Do failed: %v", err)
				return err
			}
			defer resp.Body.Close()
			respBytes, _ := io.ReadAll(resp.Body)

			if pacer.IsTransientHTTPStatus(resp.StatusCode) {
				return fmt.Errorf("dropbox files/upload transient status %d: %s", resp.StatusCode, string(respBytes))
			}
			if resp.StatusCode < 200 || resp.StatusCode >= 300 {
				return fmt.Errorf("dropbox upload error (%d): %s", resp.StatusCode, string(respBytes))
			}
			return json.Unmarshal(respBytes, &uploadedEntry)
		})
		if err != nil {
			logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
			return nil, err
		}
	} else {
		// Step 1: upload_session/start with first chunk
		firstLen := int64(dropboxUploadChunkSize)
		startArg, _ := json.Marshal(map[string]any{"close": false})

		var sessionStart struct {
			SessionID string `json:"session_id"`
		}

		err = pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, "Dropbox upload_session/start", func(attempt int) error {
			firstSection := io.NewSectionReader(file, 0, firstLen)
			progressTracker.Uploaded = 0
			progressTracker.LastBytes = 0
			progressTracker.Reader = firstSection

			startReq, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxContentBaseURL+"/files/upload_session/start", progressTracker)
			if err != nil {
				logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
				return err
			}
			startReq.ContentLength = firstLen
			startReq.Header.Set("Authorization", "Bearer "+token)
			startReq.Header.Set("Content-Type", "application/octet-stream")
			startReq.Header.Set("Dropbox-API-Arg", encodeDropboxAPIArg(startArg))

			startResp, err := d.Client.Do(startReq)
			if err != nil {
				logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: d.Client.Do failed: %v", err)
				return err
			}
			defer startResp.Body.Close()
			startBody, _ := io.ReadAll(startResp.Body)

			if pacer.IsTransientHTTPStatus(startResp.StatusCode) {
				return fmt.Errorf("dropbox upload_session/start transient status %d: %s", startResp.StatusCode, string(startBody))
			}
			if startResp.StatusCode < 200 || startResp.StatusCode >= 300 {
				return fmt.Errorf("dropbox upload_session/start error (%d): %s", startResp.StatusCode, string(startBody))
			}
			if err := json.Unmarshal(startBody, &sessionStart); err != nil || sessionStart.SessionID == "" {
				return fmt.Errorf("dropbox upload_session/start missing session_id: %s", string(startBody))
			}
			return nil
		})
		if err != nil {
			logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
			return nil, err
		}

		offset := firstLen
		// Step 2: upload_session/append_v2 for intermediate chunks
		for offset+int64(dropboxUploadChunkSize) < fileSize {
			chunkLen := int64(dropboxUploadChunkSize)
			currOffset := offset

			err = pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, fmt.Sprintf("Dropbox append_v2 offset %d", currOffset), func(attempt int) error {
				if freshTok, tErr := d.getAccessToken(ctx); tErr == nil && freshTok != "" {
					token = freshTok
				}
				section := io.NewSectionReader(file, currOffset, chunkLen)
				progressTracker.Uploaded = currOffset
				progressTracker.LastBytes = currOffset
				progressTracker.Reader = section

				appendArg, _ := json.Marshal(map[string]any{
					"cursor": map[string]any{
						"session_id": sessionStart.SessionID,
						"offset":     currOffset,
					},
					"close": false,
				})

				appReq, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxContentBaseURL+"/files/upload_session/append_v2", progressTracker)
				if err != nil {
					logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
					return err
				}
				appReq.ContentLength = chunkLen
				appReq.Header.Set("Authorization", "Bearer "+token)
				appReq.Header.Set("Content-Type", "application/octet-stream")
				appReq.Header.Set("Dropbox-API-Arg", encodeDropboxAPIArg(appendArg))

				appResp, err := d.Client.Do(appReq)
				if err != nil {
					logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: d.Client.Do failed: %v", err)
					return err
				}
				defer appResp.Body.Close()
				appBody, _ := io.ReadAll(appResp.Body)

				if pacer.IsTransientHTTPStatus(appResp.StatusCode) {
					return fmt.Errorf("dropbox append_v2 transient status %d: %s", appResp.StatusCode, string(appBody))
				}
				if appResp.StatusCode < 200 || appResp.StatusCode >= 300 {
					return fmt.Errorf("dropbox upload_session/append_v2 error (%d): %s", appResp.StatusCode, string(appBody))
				}
				return nil
			})
			if err != nil {
				logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
				return nil, err
			}

			offset += chunkLen
		}

		// Step 3: upload_session/finish with remaining bytes
		lastLen := fileSize - offset
		lastOffset := offset

		err = pacer.DefaultGlobalPacer.ExecuteWithRetry(ctx, fmt.Sprintf("Dropbox finish offset %d", lastOffset), func(attempt int) error {
			if freshTok, tErr := d.getAccessToken(ctx); tErr == nil && freshTok != "" {
				token = freshTok
			}
			lastSection := io.NewSectionReader(file, lastOffset, lastLen)
			progressTracker.Uploaded = lastOffset
			progressTracker.LastBytes = lastOffset
			progressTracker.Reader = lastSection

			finishArg, _ := json.Marshal(map[string]any{
				"cursor": map[string]any{
					"session_id": sessionStart.SessionID,
					"offset":     lastOffset,
				},
				"commit": map[string]any{
					"path":            destPath,
					"mode":            "overwrite",
					"autorename":      false,
					"mute":            false,
					"strict_conflict": false,
				},
			})

			finReq, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxContentBaseURL+"/files/upload_session/finish", progressTracker)
			if err != nil {
				logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
				return err
			}
			finReq.ContentLength = lastLen
			finReq.Header.Set("Authorization", "Bearer "+token)
			finReq.Header.Set("Content-Type", "application/octet-stream")
			finReq.Header.Set("Dropbox-API-Arg", encodeDropboxAPIArg(finishArg))

			finResp, err := d.Client.Do(finReq)
			if err != nil {
				logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: d.Client.Do failed: %v", err)
				return err
			}
			defer finResp.Body.Close()
			finBody, _ := io.ReadAll(finResp.Body)

			if pacer.IsTransientHTTPStatus(finResp.StatusCode) {
				return fmt.Errorf("dropbox upload_session/finish transient status %d: %s", finResp.StatusCode, string(finBody))
			}
			if finResp.StatusCode < 200 || finResp.StatusCode >= 300 {
				return fmt.Errorf("dropbox upload_session/finish error (%d): %s", finResp.StatusCode, string(finBody))
			}
			return json.Unmarshal(finBody, &uploadedEntry)
		})
		if err != nil {
			logger.Errorf("[Dropbox] DropboxManager.UploadFileFromFileWithContext: pacer.DefaultGlobalPacer.ExecuteWithRetry failed: %v", err)
			return nil, err
		}
	}

	fileCode := uploadedEntry.PathDisplay
	if fileCode == "" {
		fileCode = destPath
	}

	shareURL := d.createOrGetSharedLink(ctx, token, fileCode)
	logger.Infof("[Dropbox] Upload completed: %s (Path=%s, URL=%s)", fileName, fileCode, shareURL)

	return map[string]any{
		"status":   200,
		"filecode": fileCode,
		"filename": fileName,
		"url":      shareURL,
	}, nil
}

func (d *DropboxManager) createOrGetSharedLink(ctx context.Context, token, filePath string) string {
	httpClient := &http.Client{Timeout: 15 * time.Second}
	createBody, _ := json.Marshal(map[string]any{"path": filePath})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxAPIBaseURL+"/sharing/create_shared_link_with_settings", bytes.NewReader(createBody))
	if err == nil {
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("Content-Type", "application/json")
		if resp, err := httpClient.Do(req); err == nil {
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			var linkObj struct {
				URL string `json:"url"`
			}
			if resp.StatusCode >= 200 && resp.StatusCode < 300 && json.Unmarshal(b, &linkObj) == nil && linkObj.URL != "" {
				return linkObj.URL
			}
		}
	}

	// Fallback: list_shared_links if link already exists
	listBody, _ := json.Marshal(map[string]any{"path": filePath, "direct_only": true})
	listReq, err := http.NewRequestWithContext(ctx, http.MethodPost, dropboxAPIBaseURL+"/sharing/list_shared_links", bytes.NewReader(listBody))
	if err == nil {
		listReq.Header.Set("Authorization", "Bearer "+token)
		listReq.Header.Set("Content-Type", "application/json")
		if resp, err := httpClient.Do(listReq); err == nil {
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			var listObj struct {
				Links []struct {
					URL string `json:"url"`
				} `json:"links"`
			}
			if json.Unmarshal(b, &listObj) == nil && len(listObj.Links) > 0 {
				return listObj.Links[0].URL
			}
		}
	}

	return "https://www.dropbox.com/home" + filePath
}

func revealRcloneSecret(obscured string) string { return obscure.Reveal(obscured) }
func renderOAuthResultHTML(success bool, message, refreshToken, userEmail string) string {
	return oauthutil.RenderOAuthResultHTML(success, message, refreshToken, userEmail)
}
func StopPCloudOAuthListener()    { oauthutil.StopActiveServer() }
func StopGoogleDriveOAuthServer() { oauthutil.StopActiveServer() }
func StopOneDriveOAuthServer()    { oauthutil.StopActiveServer() }

func (m *DropboxManager) GetAccessToken(ctx context.Context) (string, error) {
	return m.getAccessToken(ctx)
}
func (m *DropboxManager) NormalizeDropboxPath(p string) string { return m.normalizeDropboxPath(p) }

// encodeDropboxAPIArg escapes all non-ASCII runes (>= 0x7F) as \uXXXX (using UTF-16 surrogate pairs for > 0xFFFF)
// as required by Dropbox HTTP header encoding for Dropbox-API-Arg.
func encodeDropboxAPIArg(raw []byte) string {
	var b strings.Builder
	b.Grow(len(raw))
	for _, r := range string(raw) {
		if r < 0x7F {
			b.WriteRune(r)
		} else if r <= 0xFFFF {
			fmt.Fprintf(&b, "\\u%04x", r)
		} else {
			r1 := 0xD800 + ((r - 0x10000) >> 10)
			r2 := 0xDC00 + ((r - 0x10000) & 0x3FF)
			fmt.Fprintf(&b, "\\u%04x\\u%04x", r1, r2)
		}
	}
	return b.String()
}
