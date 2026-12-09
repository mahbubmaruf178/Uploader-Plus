package googledrive

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	mathrand "math/rand"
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
	"uploaderplus/internal/pacer"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

// Default AList / rclone OAuth2 client credentials when user only supplies refresh_token.
const (
	defaultGDriveClientID     = "202264815644.apps.googleusercontent.com"
	defaultGDriveClientSecret = "X4Z3ca8xfWDb1Voo-F9a7ZxJ"
	gdriveFolderMimeType      = "application/vnd.google-apps.folder"
	GDriveOAuthListenAddr     = "127.0.0.1:53682"
	GDriveOAuthRedirectURI    = "http://127.0.0.1:53682/"
	gdriveOAuthScope          = "https://www.googleapis.com/auth/drive"
)

// GDriveOAuthSession holds the live state of the rclone-compatible 127.0.0.1:53682 OAuth2 listener.
type GDriveOAuthSession struct {
	Status       string    `json:"status"` // "idle", "pending", "completed", "error"
	State        string    `json:"state"`
	AuthURL      string    `json:"auth_url"`
	LocalURL     string    `json:"local_url"`
	ClientID     string    `json:"client_id"`
	ClientSecret string    `json:"client_secret,omitempty"`
	TargetTitle  string    `json:"target_title,omitempty"`
	RefreshToken string    `json:"refresh_token,omitempty"`
	AccessToken  string    `json:"access_token,omitempty"`
	TokenType    string    `json:"token_type,omitempty"`
	Expiry       string    `json:"expiry,omitempty"`
	UserEmail    string    `json:"user_email,omitempty"`
	UserName     string    `json:"user_name,omitempty"`
	Error        string    `json:"error,omitempty"`
	UpdatedAt    time.Time `json:"updated_at"`
}

var (
	gdriveOAuthMu      sync.Mutex
	gdriveOAuthSrv     *http.Server
	gdriveOAuthSession = GDriveOAuthSession{Status: "idle"}
)

func resolveGDriveOAuthCreds(clientID, clientSecret string) (string, string) {
	cid := strings.TrimSpace(clientID)
	csec := strings.TrimSpace(clientSecret)
	if cid == "" {
		cid = defaultGDriveClientID
	}
	if csec == "" {
		csec = defaultGDriveClientSecret
	}
	return cid, csec
}

// BuildGoogleDriveAuthURL constructs the Google OAuth2 authorization URL redirecting to http://127.0.0.1:53682/.
func BuildGoogleDriveAuthURL(clientID, state string, redirectURI ...string) string {
	cid, _ := resolveGDriveOAuthCreds(clientID, "")
	rURI := GDriveOAuthRedirectURI
	if len(redirectURI) > 0 && strings.TrimSpace(redirectURI[0]) != "" {
		rURI = strings.TrimSpace(redirectURI[0])
	}
	params := url.Values{}
	params.Set("access_type", "offline")
	params.Set("client_id", cid)
	params.Set("redirect_uri", rURI)
	params.Set("response_type", "code")
	params.Set("scope", gdriveOAuthScope)
	params.Set("prompt", "consent")
	if strings.TrimSpace(state) != "" {
		params.Set("state", strings.TrimSpace(state))
	}
	return "https://accounts.google.com/o/oauth2/auth?" + params.Encode()
}

// ExchangeGoogleDriveAuthCode exchanges an OAuth2 authorization code (or full redirect URL) for a refresh_token,
// testing both trailing-slash and non-trailing-slash redirect URIs to guarantee compatibility with Google Cloud Console.
func ExchangeGoogleDriveAuthCode(ctx context.Context, codeOrURL, clientID, clientSecret string, redirectURI ...string) (*GDriveOAuthSession, error) {
	raw := strings.TrimSpace(codeOrURL)
	if raw == "" {
		return nil, fmt.Errorf("authorization code is empty")
	}

	code := raw
	if strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "https://") || strings.Contains(raw, "code=") {
		if u, err := url.Parse(raw); err == nil {
			if qCode := u.Query().Get("code"); qCode != "" {
				code = qCode
			}
		}
	}

	cid, csec := resolveGDriveOAuthCreds(clientID, clientSecret)

	candidateRedirectURIs := []string{
		GDriveOAuthRedirectURI,   // "http://127.0.0.1:53682/"
		"http://127.0.0.1:53682", // without trailing slash
		"http://localhost:53682/",
		"http://localhost:53682",
	}
	if len(redirectURI) > 0 && strings.TrimSpace(redirectURI[0]) != "" {
		candidateRedirectURIs = append([]string{strings.TrimSpace(redirectURI[0])}, candidateRedirectURIs...)
	}

	var lastBodyBytes []byte
	var lastStatus int
	var tokResp struct {
		AccessToken  string `json:"access_token"`
		RefreshToken string `json:"refresh_token"`
		TokenType    string `json:"token_type"`
		ExpiresIn    int    `json:"expires_in"`
	}

	httpClient := &http.Client{Timeout: 30 * time.Second}

	for _, rURI := range candidateRedirectURIs {
		form := url.Values{}
		form.Set("code", code)
		form.Set("client_id", cid)
		form.Set("client_secret", csec)
		form.Set("redirect_uri", rURI)
		form.Set("grant_type", "authorization_code")

		req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://oauth2.googleapis.com/token", strings.NewReader(form.Encode()))
		if err != nil {
			logger.Errorf("[GoogleDrive] ExchangeGoogleDriveAuthCode: http.NewRequestWithContext failed: %v", err)
			return nil, err
		}
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[GoogleDrive] ExchangeGoogleDriveAuthCode: httpClient.Do failed: %v", err)
			return nil, fmt.Errorf("token exchange failed: %w", err)
		}

		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		lastBodyBytes = b
		lastStatus = resp.StatusCode

		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			_ = json.Unmarshal(b, &tokResp)
			if tokResp.RefreshToken != "" || tokResp.AccessToken != "" {
				break
			}
		}

		// If Google returned redirect_uri_mismatch, try next candidate URI
		if strings.Contains(strings.ToLower(string(b)), "redirect_uri_mismatch") {
			continue
		}
		break
	}

	if tokResp.RefreshToken == "" && tokResp.AccessToken == "" {
		return nil, fmt.Errorf("google oauth2 token error (%d): %s", lastStatus, string(lastBodyBytes))
	}

	expiryTime := time.Now().Add(time.Duration(tokResp.ExpiresIn) * time.Second)
	result := &GDriveOAuthSession{
		Status:       "completed",
		ClientID:     cid,
		ClientSecret: csec,
		RefreshToken: tokResp.RefreshToken,
		AccessToken:  tokResp.AccessToken,
		TokenType:    tokResp.TokenType,
		Expiry:       expiryTime.Format(time.RFC3339),
		UpdatedAt:    time.Now(),
	}

	// Cache access token immediately
	if tokResp.RefreshToken != "" && tokResp.AccessToken != "" {
		cacheKey := cid + "|" + tokResp.RefreshToken
		gdriveTokenCacheMu.Lock()
		gdriveTokenCache[cacheKey] = gdriveTokenCacheEntry{
			accessToken: tokResp.AccessToken,
			expiresAt:   time.Now().Add(45 * time.Minute),
		}
		gdriveTokenCacheMu.Unlock()
	}

	// Best-effort fetch of Google Drive user profile (email & display name)
	if tokResp.AccessToken != "" {
		aboutReq, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)", nil)
		if err == nil {
			aboutReq.Header.Set("Authorization", "Bearer "+tokResp.AccessToken)
			if aboutResp, err := httpClient.Do(aboutReq); err == nil {
				defer aboutResp.Body.Close()
				if aboutResp.StatusCode == http.StatusOK {
					var aboutData struct {
						User struct {
							DisplayName  string `json:"displayName"`
							EmailAddress string `json:"emailAddress"`
						} `json:"user"`
					}
					if b, err := io.ReadAll(aboutResp.Body); err == nil && json.Unmarshal(b, &aboutData) == nil {
						result.UserEmail = aboutData.User.EmailAddress
						result.UserName = aboutData.User.DisplayName
					}
				}
			}
		}
	}

	return result, nil
}

// GetGoogleDriveOAuthStatus returns a snapshot of the current OAuth2 capture session.
func GetGoogleDriveOAuthStatus() GDriveOAuthSession {
	gdriveOAuthMu.Lock()
	defer gdriveOAuthMu.Unlock()
	return gdriveOAuthSession
}

// StopGoogleDriveOAuthServer stops any active 127.0.0.1:53682 listener.
func StopGoogleDriveOAuthServer() {
	gdriveOAuthMu.Lock()
	srv := gdriveOAuthSrv
	gdriveOAuthSrv = nil
	if gdriveOAuthSession.Status == "pending" {
		gdriveOAuthSession.Status = "idle"
	}
	gdriveOAuthMu.Unlock()

	if srv != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
	}
}

// StartGoogleDriveOAuthFlow starts the rclone-compatible local callback server at http://127.0.0.1:53682/
// and invokes onComplete when the user finishes authorizing in their browser.
func StartGoogleDriveOAuthFlow(clientID, clientSecret, targetTitle string, onComplete func(GDriveOAuthSession), redirectURI ...string) (*GDriveOAuthSession, error) {
	// Stop any previous listener first so port 53682 is free.
	StopPCloudOAuthListener()
	StopDropboxOAuthServer()
	StopOneDriveOAuthServer()
	StopGoogleDriveOAuthServer()

	cid, csec := resolveGDriveOAuthCreds(clientID, clientSecret)
	state := fmt.Sprintf("up_%d", time.Now().UnixNano())
	authURL := BuildGoogleDriveAuthURL(cid, state, redirectURI...)
	localURL := fmt.Sprintf("http://%s/auth?state=%s", GDriveOAuthListenAddr, url.QueryEscape(state))

	ln, err := net.Listen("tcp", GDriveOAuthListenAddr)
	if err != nil {
		logger.Errorf("[GoogleDrive] StartGoogleDriveOAuthFlow: net.Listen failed: %v", err)
		return nil, fmt.Errorf("failed to listen on %s (port 53682 may be in use by rclone or another process): %w", GDriveOAuthListenAddr, err)
	}

	sess := GDriveOAuthSession{
		Status:       "pending",
		State:        state,
		AuthURL:      authURL,
		LocalURL:     localURL,
		ClientID:     cid,
		ClientSecret: csec,
		TargetTitle:  strings.TrimSpace(targetTitle),
		UpdatedAt:    time.Now(),
	}

	gdriveOAuthMu.Lock()
	gdriveOAuthSession = sess
	gdriveOAuthMu.Unlock()

	mux := http.NewServeMux()
	var srv *http.Server

	mux.HandleFunc("/auth", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, authURL, http.StatusFound)
	})

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		code := strings.TrimSpace(q.Get("code"))
		oauthErr := strings.TrimSpace(q.Get("error"))
		reqState := strings.TrimSpace(q.Get("state"))

		// If the user opened http://127.0.0.1:53682/ directly in their browser without code/error,
		// redirect them straight to Google OAuth consent screen just like rclone authorize!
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
			errMsg := fmt.Sprintf("Google OAuth returned error: %s", oauthErr)
			gdriveOAuthMu.Lock()
			gdriveOAuthSession.Status = "error"
			gdriveOAuthSession.Error = errMsg
			gdriveOAuthSession.UpdatedAt = time.Now()
			snap := gdriveOAuthSession
			gdriveOAuthMu.Unlock()

			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = fmt.Fprint(w, renderOAuthResultHTML(false, errMsg, "", ""))
			if onComplete != nil {
				go onComplete(snap)
			}
			go func() {
				time.Sleep(3 * time.Second)
				StopGoogleDriveOAuthServer()
			}()
			return
		}

		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		exchanged, err := ExchangeGoogleDriveAuthCode(ctx, code, cid, csec, redirectURI...)
		if err != nil {
			logger.Errorf("[GoogleDrive] StartGoogleDriveOAuthFlow: ExchangeGoogleDriveAuthCode failed: %v", err)
			errMsg := err.Error()
			gdriveOAuthMu.Lock()
			gdriveOAuthSession.Status = "error"
			gdriveOAuthSession.Error = errMsg
			gdriveOAuthSession.UpdatedAt = time.Now()
			snap := gdriveOAuthSession
			gdriveOAuthMu.Unlock()

			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = fmt.Fprint(w, renderOAuthResultHTML(false, errMsg, "", ""))
			if onComplete != nil {
				go onComplete(snap)
			}
			go func() {
				time.Sleep(3 * time.Second)
				StopGoogleDriveOAuthServer()
			}()
			return
		}

		gdriveOAuthMu.Lock()
		gdriveOAuthSession.Status = "completed"
		gdriveOAuthSession.RefreshToken = exchanged.RefreshToken
		gdriveOAuthSession.AccessToken = exchanged.AccessToken
		gdriveOAuthSession.TokenType = exchanged.TokenType
		gdriveOAuthSession.Expiry = exchanged.Expiry
		gdriveOAuthSession.UserEmail = exchanged.UserEmail
		gdriveOAuthSession.UserName = exchanged.UserName
		gdriveOAuthSession.Error = ""
		gdriveOAuthSession.UpdatedAt = time.Now()
		snap := gdriveOAuthSession
		gdriveOAuthMu.Unlock()

		logger.Infof("[GoogleDrive OAuth] Captured fresh refresh_token via 127.0.0.1:53682 (user=%s)", exchanged.UserEmail)

		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprint(w, renderOAuthResultHTML(true, "Google Drive OAuth2 Refresh Token captured automatically by Uploader Plus.", exchanged.RefreshToken, exchanged.UserEmail))

		if onComplete != nil {
			go onComplete(snap)
		}
		go func() {
			time.Sleep(4 * time.Second)
			StopGoogleDriveOAuthServer()
		}()
	})

	srv = &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	gdriveOAuthMu.Lock()
	gdriveOAuthSrv = srv
	gdriveOAuthMu.Unlock()
	oauthutil.SetActiveServer(srv)

	go func() {
		logger.Infof("[GoogleDrive OAuth] Listening on http://%s/ for Google OAuth callback", GDriveOAuthListenAddr)
		if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
			logger.Warnf("[GoogleDrive OAuth] Listener stopped with error: %v", err)
		}
	}()

	// Auto-timeout after 5 minutes if unused
	go func(expectedState string) {
		time.Sleep(5 * time.Minute)
		gdriveOAuthMu.Lock()
		stillPending := gdriveOAuthSession.State == expectedState && gdriveOAuthSession.Status == "pending"
		gdriveOAuthMu.Unlock()
		if stillPending {
			StopGoogleDriveOAuthServer()
		}
	}(state)

	return &sess, nil
}

type GoogleDriveFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

type GoogleDriveFile struct {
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

type GoogleDriveListResult struct {
	Folders []GoogleDriveFolder `json:"folders"`
	Files   []GoogleDriveFile   `json:"files"`
}

type GoogleDriveListResponse struct {
	Msg        string                `json:"msg"`
	Status     int                   `json:"status"`
	Pagination config.PaginationMeta `json:"pagination"`
	Result     GoogleDriveListResult `json:"result"`
}

type gdriveTokenCacheEntry struct {
	accessToken string
	expiresAt   time.Time
}

var (
	gdriveTokenCache   = make(map[string]gdriveTokenCacheEntry)
	gdriveTokenCacheMu sync.Mutex

	// Global Google Drive request pacer (modeled after rclone backend/drive pacer & rclone#7384).
	// Prevents concurrent/rapid write or read calls from bursting against shared project quotas (e.g. 202264815644).
	gdrivePacerMu      sync.Mutex
	gdriveLastReqAt    time.Time
	gdriveLastWriteAt  time.Time
	gdrivePenaltyUntil time.Time
)

func gdrivePaceRequest(ctx context.Context, isWrite bool) error {
	gdrivePacerMu.Lock()
	now := time.Now()

	minGap := 220 * time.Millisecond
	if isWrite {
		minGap = 800 * time.Millisecond
		if now.Before(gdrivePenaltyUntil) {
			minGap = 1600 * time.Millisecond
		}
	} else if now.Before(gdrivePenaltyUntil) {
		minGap = 500 * time.Millisecond
	}

	target := gdriveLastReqAt.Add(minGap)
	if isWrite {
		writeTarget := gdriveLastWriteAt.Add(minGap)
		if writeTarget.After(target) {
			target = writeTarget
		}
	}
	if target.Before(now) {
		target = now
	}
	wait := target.Sub(now)
	gdriveLastReqAt = target
	if isWrite {
		gdriveLastWriteAt = target
	}
	gdrivePacerMu.Unlock()

	if wait <= 0 {
		return nil
	}
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(wait):
		return nil
	}
}

func gdriveNoteRateLimit() {
	gdrivePacerMu.Lock()
	gdrivePenaltyUntil = time.Now().Add(45 * time.Second)
	gdrivePacerMu.Unlock()
}

// normalizeGoogleDriveConfig extracts client_id, client_secret, refresh_token, access_token, and root_folder_id
// when a user pastes an rclone.conf section or JSON token object into RefreshToken, APIKey, or Pass.
func normalizeGoogleDriveConfig(cfg config.UploadConfig) (config.UploadConfig, string, time.Time) {
	var directAccessToken string
	var directExpiry time.Time

	tryParseBlob := func(raw string) {
		s := strings.TrimSpace(raw)
		if s == "" {
			return
		}
		// Check if it's a Google Cloud client_secret_*.json file: {"web":{...}} or {"installed":{...}}
		if strings.HasPrefix(s, "{") && strings.HasSuffix(s, "}") {
			var secretObj struct {
				Web *struct {
					ClientID     string   `json:"client_id"`
					ClientSecret string   `json:"client_secret"`
					RedirectURIs []string `json:"redirect_uris"`
				} `json:"web"`
				Installed *struct {
					ClientID     string   `json:"client_id"`
					ClientSecret string   `json:"client_secret"`
					RedirectURIs []string `json:"redirect_uris"`
				} `json:"installed"`
			}
			if json.Unmarshal([]byte(s), &secretObj) == nil && (secretObj.Web != nil || secretObj.Installed != nil) {
				if secretObj.Web != nil {
					if secretObj.Web.ClientID != "" {
						cfg.ClientID = strings.TrimSpace(secretObj.Web.ClientID)
					}
					if secretObj.Web.ClientSecret != "" {
						cfg.ClientSecret = strings.TrimSpace(secretObj.Web.ClientSecret)
					}
				} else if secretObj.Installed != nil {
					if secretObj.Installed.ClientID != "" {
						cfg.ClientID = strings.TrimSpace(secretObj.Installed.ClientID)
					}
					if secretObj.Installed.ClientSecret != "" {
						cfg.ClientSecret = strings.TrimSpace(secretObj.Installed.ClientSecret)
					}
				}
				return
			}
		}

		// Check if it's a JSON token object: {"access_token":"...","refresh_token":"1//..."}
		if strings.HasPrefix(s, "{") && strings.HasSuffix(s, "}") {
			var tokObj struct {
				AccessToken  string `json:"access_token"`
				RefreshToken string `json:"refresh_token"`
				ClientID     string `json:"client_id"`
				ClientSecret string `json:"client_secret"`
				Expiry       string `json:"expiry"`
			}
			if json.Unmarshal([]byte(s), &tokObj) == nil {
				if tokObj.RefreshToken != "" {
					cfg.RefreshToken = strings.TrimSpace(tokObj.RefreshToken)
				}
				if tokObj.ClientID != "" && cfg.ClientID == "" {
					cfg.ClientID = strings.TrimSpace(tokObj.ClientID)
				}
				if tokObj.ClientSecret != "" && cfg.ClientSecret == "" {
					cfg.ClientSecret = strings.TrimSpace(tokObj.ClientSecret)
				}
				if tokObj.AccessToken != "" {
					directAccessToken = strings.TrimSpace(tokObj.AccessToken)
					if t, err := time.Parse(time.RFC3339, strings.TrimSpace(tokObj.Expiry)); err == nil {
						directExpiry = t
					}
				}
				return
			}
		}
		// Check if it's an rclone.conf INI snippet containing key = value lines
		if strings.Contains(s, "\n") || strings.Contains(s, "=") {
			lines := strings.Split(s, "\n")
			for _, line := range lines {
				line = strings.TrimSpace(line)
				if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, ";") || (strings.HasPrefix(line, "[") && strings.HasSuffix(line, "]")) {
					continue
				}
				eq := strings.Index(line, "=")
				if eq <= 0 {
					continue
				}
				k := strings.ToLower(strings.TrimSpace(line[:eq]))
				v := strings.TrimSpace(line[eq+1:])
				switch k {
				case "client_id":
					if v != "" {
						cfg.ClientID = v
					}
				case "client_secret":
					if v != "" {
						cfg.ClientSecret = v
					}
				case "root_folder_id", "team_drive":
					if v != "" && cfg.RootFolderID == "" {
						cfg.RootFolderID = v
					}
				case "refresh_token":
					if v != "" {
						cfg.RefreshToken = v
					}
				case "token":
					var tokObj struct {
						AccessToken  string `json:"access_token"`
						RefreshToken string `json:"refresh_token"`
						Expiry       string `json:"expiry"`
					}
					if json.Unmarshal([]byte(v), &tokObj) == nil {
						if tokObj.RefreshToken != "" {
							cfg.RefreshToken = strings.TrimSpace(tokObj.RefreshToken)
						}
						if tokObj.AccessToken != "" {
							directAccessToken = strings.TrimSpace(tokObj.AccessToken)
							if t, err := time.Parse(time.RFC3339, strings.TrimSpace(tokObj.Expiry)); err == nil {
								directExpiry = t
							}
						}
					}
				}
			}
		}
	}

	tryParseBlob(cfg.RefreshToken)
	tryParseBlob(cfg.APIKey)
	tryParseBlob(cfg.Pass)

	return cfg, directAccessToken, directExpiry
}

// GoogleDriveManager implements domain.HostFileManager modeled after AList drivers/google_drive.
type GoogleDriveManager struct {
	Config config.UploadConfig
	Client *http.Client
}

// NewGoogleDriveManager creates a new Google Drive driver instance from UploadConfig.
func NewGoogleDriveManager(cfg config.UploadConfig) *GoogleDriveManager {
	normCfg, _, _ := normalizeGoogleDriveConfig(cfg)
	return &GoogleDriveManager{
		Config: normCfg,
		Client: &http.Client{Timeout: 0},
	}
}

func (g *GoogleDriveManager) resolveRootFolder(folderID string) string {
	f := strings.TrimSpace(folderID)
	if f != "" && f != "/" && f != "0" {
		return f
	}
	root := strings.TrimSpace(g.Config.RootFolderID)
	if root != "" {
		return root
	}
	return "root"
}

// getAccessToken exchanges RefreshToken via OAuth2 token endpoint (AList style) or uses direct APIKey/AccessToken.
func (g *GoogleDriveManager) getAccessToken(ctx context.Context) (string, error) {
	normCfg, directAccess, directExpiry := normalizeGoogleDriveConfig(g.Config)
	g.Config = normCfg

	refreshToken := strings.TrimSpace(g.Config.RefreshToken)
	apiKey := strings.TrimSpace(g.Config.APIKey)

	// If no refresh token is set, allow APIKey or Pass to act as refresh token or direct bearer token.
	if refreshToken == "" && strings.HasPrefix(apiKey, "1//") {
		refreshToken = apiKey
	}
	if refreshToken == "" && strings.HasPrefix(strings.TrimSpace(g.Config.Pass), "1//") {
		refreshToken = strings.TrimSpace(g.Config.Pass)
	}

	if refreshToken == "" {
		if directAccess != "" {
			return directAccess, nil
		}
		if apiKey != "" {
			return apiKey, nil
		}
		if strings.TrimSpace(g.Config.Pass) != "" {
			return strings.TrimSpace(g.Config.Pass), nil
		}
		return "", fmt.Errorf("google_drive requires refresh_token or api_key (OAuth2 access/refresh token)")
	}

	clientID := strings.TrimSpace(g.Config.ClientID)
	if clientID == "" && strings.TrimSpace(g.Config.Username) != "" {
		clientID = strings.TrimSpace(g.Config.Username)
	}
	if clientID == "" {
		clientID = defaultGDriveClientID
	}

	clientSecret := strings.TrimSpace(g.Config.ClientSecret)
	if clientSecret == "" && strings.TrimSpace(g.Config.Pass) != "" && !strings.HasPrefix(strings.TrimSpace(g.Config.Pass), "1//") && !strings.Contains(g.Config.Pass, "=") && !strings.HasPrefix(strings.TrimSpace(g.Config.Pass), "{") {
		clientSecret = strings.TrimSpace(g.Config.Pass)
	}
	if clientSecret == "" {
		clientSecret = defaultGDriveClientSecret
	}

	cacheKey := clientID + "|" + refreshToken
	gdriveTokenCacheMu.Lock()
	if cached, ok := gdriveTokenCache[cacheKey]; ok && time.Now().Before(cached.expiresAt) {
		gdriveTokenCacheMu.Unlock()
		return cached.accessToken, nil
	}
	if directAccess != "" && !directExpiry.IsZero() && time.Now().Add(2*time.Minute).Before(directExpiry) {
		gdriveTokenCache[cacheKey] = gdriveTokenCacheEntry{
			accessToken: directAccess,
			expiresAt:   directExpiry.Add(-1 * time.Minute),
		}
		gdriveTokenCacheMu.Unlock()
		return directAccess, nil
	}
	gdriveTokenCacheMu.Unlock()

	form := url.Values{}
	form.Set("client_id", clientID)
	form.Set("client_secret", clientSecret)
	form.Set("refresh_token", refreshToken)
	form.Set("grant_type", "refresh_token")

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://oauth2.googleapis.com/token", strings.NewReader(form.Encode()))
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.getAccessToken: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.getAccessToken: httpClient.Do failed: %v", err)
		return "", fmt.Errorf("google_drive token refresh request failed: %w", err)
	}
	defer resp.Body.Close()

	bodyBytes, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("google_drive token refresh failed (%d): %s", resp.StatusCode, string(bodyBytes))
	}

	var tokResp struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}
	if err := json.Unmarshal(bodyBytes, &tokResp); err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.getAccessToken: json.Unmarshal failed: %v", err)
		return "", fmt.Errorf("google_drive token parse failed: %w", err)
	}
	if tokResp.AccessToken == "" {
		return "", fmt.Errorf("google_drive token response missing access_token")
	}

	exp := time.Duration(tokResp.ExpiresIn-60) * time.Second
	if exp <= 0 {
		exp = 45 * time.Minute
	}

	gdriveTokenCacheMu.Lock()
	gdriveTokenCache[cacheKey] = gdriveTokenCacheEntry{
		accessToken: tokResp.AccessToken,
		expiresAt:   time.Now().Add(exp),
	}
	gdriveTokenCacheMu.Unlock()

	return tokResp.AccessToken, nil
}

// isGDriveRetryableStatus checks if a Google Drive HTTP response is a transient 429/5xx or a 403 rate-limit
// (such as "rateLimitExceeded", "userRateLimitExceeded", "RATE_LIMIT_EXCEEDED", or "defaultPerMinutePerProject").
func isGDriveRetryableStatus(statusCode int, body []byte) bool {
	switch statusCode {
	case http.StatusTooManyRequests,
		http.StatusInternalServerError,
		http.StatusBadGateway,
		http.StatusServiceUnavailable,
		http.StatusGatewayTimeout:
		return true
	case http.StatusForbidden:
		lower := strings.ToLower(string(body))
		return strings.Contains(lower, "ratelimitexceeded") ||
			strings.Contains(lower, "userratelimitexceeded") ||
			strings.Contains(lower, "rate_limit_exceeded") ||
			strings.Contains(lower, "defaultperminuteperproject") ||
			strings.Contains(lower, "queries") ||
			strings.Contains(lower, "requests per minute")
	default:
		return false
	}
}

// gdriveBackoffDuration computes exponential backoff with jitter designed to ride across Google's
// 1/min/project ("defaultPerMinutePerProject") rate-limit window.
func gdriveBackoffDuration(attempt int, hdr http.Header, body ...[]byte) time.Duration {
	if hdr != nil {
		if ra := strings.TrimSpace(hdr.Get("Retry-After")); ra != "" {
			if secs, err := strconv.Atoi(ra); err == nil && secs > 0 && secs <= 180 {
				return time.Duration(secs)*time.Second + time.Duration(mathrand.Int63n(int64(1500*time.Millisecond)))
			}
		}
	}

	var rawBody []byte
	if len(body) > 0 {
		rawBody = body[0]
	}

	// Check if this is the shared project-level queries-per-minute quota exhaustion (e.g. project 202264815644)
	if len(rawBody) > 0 {
		lower := strings.ToLower(string(rawBody))
		if strings.Contains(lower, "defaultperminuteperproject") ||
			strings.Contains(lower, "requests per minute") ||
			strings.Contains(lower, "quota exceeded for quota metric 'queries'") ||
			strings.Contains(lower, "ratelimitexceeded") {
			// Google's defaultPerMinutePerProject rolls over every 60 seconds.
			// Back off with 35s to 65s intervals so the project quota resets before retrying.
			minSec := 35
			if attempt > 1 {
				minSec = 55
			}
			jitterSec := mathrand.Intn(15)
			return time.Duration(minSec+jitterSec) * time.Second
		}
	}

	schedule := []time.Duration{
		1200 * time.Millisecond,
		2500 * time.Millisecond,
		4 * time.Second,
		6 * time.Second,
		8 * time.Second,
		12 * time.Second,
		16 * time.Second,
		24 * time.Second,
		32 * time.Second,
		45 * time.Second,
		60 * time.Second,
	}
	idx := attempt
	if idx < 0 {
		idx = 0
	}
	if idx >= len(schedule) {
		idx = len(schedule) - 1
	}
	base := schedule[idx]
	jitter := time.Duration(mathrand.Int63n(int64(2000 * time.Millisecond)))
	return base + jitter
}

func gdriveWaitBackoff(ctx context.Context, attempt int, opName string, statusCode int, hdr http.Header, body ...[]byte) error {
	gdriveNoteRateLimit()
	wait := gdriveBackoffDuration(attempt, hdr, body...)

	var rawBody []byte
	if len(body) > 0 {
		rawBody = body[0]
	}
	isSharedQuota := false
	if len(rawBody) > 0 {
		lower := strings.ToLower(string(rawBody))
		if strings.Contains(lower, "defaultperminuteperproject") ||
			strings.Contains(lower, "requests per minute") ||
			strings.Contains(lower, "quota exceeded") {
			isSharedQuota = true
		}
	}

	if isSharedQuota {
		logger.Warnf("[GoogleDrive] %s hit shared Google Cloud project quota (840,000 queries/min limit on project 202264815644). Waiting %v for the 1-minute rolling window to clear (attempt %d)...",
			opName, wait.Round(time.Second), attempt+1)
	} else {
		logger.Warnf("[GoogleDrive] %s hit rate-limit/transient HTTP %d (attempt %d) — waiting %v...",
			opName, statusCode, attempt+1, wait.Round(100*time.Millisecond))
	}

	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(wait):
		return nil
	}
}

// doRequestWithRetry executes a Google Drive JSON/metadata API call with pacer + automatic retry on 403 rateLimitExceeded / 429 / 5xx.
func (g *GoogleDriveManager) doRequestWithRetry(ctx context.Context, opName, method, apiURL string, headers map[string]string, bodyBytes []byte, timeout time.Duration) (int, []byte, http.Header, error) {
	httpClient := g.Client
	if timeout > 0 {
		httpClient = &http.Client{Timeout: timeout}
	}
	isWrite := method != http.MethodGet && method != http.MethodHead
	const maxAttempts = 25
	var lastStatus int
	var lastBody []byte
	var lastHdr http.Header

	for attempt := 0; attempt < maxAttempts; attempt++ {
		if err := gdrivePaceRequest(ctx, isWrite); err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.doRequestWithRetry: gdrivePaceRequest failed: %v", err)
			return lastStatus, lastBody, lastHdr, err
		}

		var bodyReader io.Reader
		if bodyBytes != nil {
			bodyReader = bytes.NewReader(bodyBytes)
		}
		req, err := http.NewRequestWithContext(ctx, method, apiURL, bodyReader)
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.doRequestWithRetry: http.NewRequestWithContext failed: %v", err)
			return 0, nil, nil, err
		}
		for k, v := range headers {
			req.Header.Set(k, v)
		}

		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.doRequestWithRetry: httpClient.Do failed: %v", err)
			if ctx.Err() != nil {
				return 0, nil, nil, ctx.Err()
			}
			if attempt+1 < maxAttempts {
				_ = gdriveWaitBackoff(ctx, attempt, opName, 0, nil)
				continue
			}
			return 0, nil, nil, err
		}

		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		lastStatus = resp.StatusCode
		lastBody = b
		lastHdr = resp.Header

		if isGDriveRetryableStatus(resp.StatusCode, b) && attempt+1 < maxAttempts {
			if err := gdriveWaitBackoff(ctx, attempt, opName, resp.StatusCode, resp.Header, b); err != nil {
				logger.Errorf("[GoogleDrive] GoogleDriveManager.doRequestWithRetry: gdriveWaitBackoff failed: %v", err)
				return lastStatus, lastBody, lastHdr, err
			}
			continue
		}
		return lastStatus, lastBody, lastHdr, nil
	}

	return lastStatus, lastBody, lastHdr, nil
}

// GetGoogleDriveFiles lists folders and files inside folderID using Google Drive API v3 (AList style).
func GetGoogleDriveFiles(cfg config.UploadConfig, folderID string, noCache ...bool) (*GoogleDriveListResponse, error) {
	return GetGoogleDriveFilesPage(cfg, folderID, "", noCache...)
}

// GetGoogleDriveFilesPage lists a single page of folders and files inside folderID using Google Drive API v3.
func GetGoogleDriveFilesPage(cfg config.UploadConfig, folderID, pageToken string, noCache ...bool) (*GoogleDriveListResponse, error) {
	mgr := NewGoogleDriveManager(cfg)
	token := strings.TrimSpace(pageToken)
	if token != "" {
		return mgr.ListFolderPage(context.Background(), folderID, token)
	}
	return cache.CachedHostList("google_drive", &mgr.Config, mgr.resolveRootFolder(folderID), noCache, func() (*GoogleDriveListResponse, error) {
		return mgr.ListFolderPage(context.Background(), folderID, "")
	})
}

func (g *GoogleDriveManager) ListFolder(ctx context.Context, folderID string) (*GoogleDriveListResponse, error) {
	return g.ListFolderPage(ctx, folderID, "")
}

func (g *GoogleDriveManager) ListFolderPage(ctx context.Context, folderID, pageToken string) (*GoogleDriveListResponse, error) {
	token, err := g.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.ListFolderPage: g.getAccessToken failed: %v", err)
		return nil, err
	}

	parentID := g.resolveRootFolder(folderID)
	escapedParent := strings.ReplaceAll(parentID, "'", "\\'")
	q := fmt.Sprintf("'%s' in parents and trashed = false", escapedParent)

	params := url.Values{}
	params.Set("q", q)
	params.Set("pageSize", "1000")
	params.Set("orderBy", "folder,name,modifiedTime desc")
	params.Set("supportsAllDrives", "true")
	params.Set("includeItemsFromAllDrives", "true")
	params.Set("fields", "nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,webContentLink,thumbnailLink)")
	if cleanToken := strings.TrimSpace(pageToken); cleanToken != "" {
		params.Set("pageToken", cleanToken)
	}

	apiURL := "https://www.googleapis.com/drive/v3/files?" + params.Encode()
	statusCode, body, _, err := g.doRequestWithRetry(ctx, "ListFolder", http.MethodGet, apiURL, map[string]string{
		"Authorization": "Bearer " + token,
	}, nil, 30*time.Second)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.ListFolderPage: g.doRequestWithRetry failed: %v", err)
		return nil, fmt.Errorf("google_drive list failed: %w", err)
	}
	if statusCode < 200 || statusCode >= 300 {
		return nil, fmt.Errorf("google_drive api error (%d): %s", statusCode, string(body))
	}

	var raw struct {
		NextPageToken string `json:"nextPageToken"`
		Files         []struct {
			ID             string `json:"id"`
			Name           string `json:"name"`
			MimeType       string `json:"mimeType"`
			Size           string `json:"size"`
			ModifiedTime   string `json:"modifiedTime"`
			WebViewLink    string `json:"webViewLink"`
			WebContentLink string `json:"webContentLink"`
			ThumbnailLink  string `json:"thumbnailLink"`
		} `json:"files"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.ListFolderPage: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("google_drive parse error: %w", err)
	}

	out := &GoogleDriveListResponse{
		Msg:    "OK",
		Status: 200,
		Result: GoogleDriveListResult{
			Folders: make([]GoogleDriveFolder, 0),
			Files:   make([]GoogleDriveFile, 0),
		},
	}

	for _, item := range raw.Files {
		if item.MimeType == gdriveFolderMimeType {
			out.Result.Folders = append(out.Result.Folders, GoogleDriveFolder{
				ID:    item.ID,
				FldID: item.ID,
				Name:  item.Name,
				Code:  item.ID,
			})
		} else {
			var sz int64
			_, _ = fmt.Sscanf(item.Size, "%d", &sz)
			dlURL := item.WebViewLink
			if dlURL == "" {
				dlURL = fmt.Sprintf("https://drive.google.com/file/d/%s/view", item.ID)
			}
			out.Result.Files = append(out.Result.Files, GoogleDriveFile{
				ID:          item.ID,
				FileCode:    item.ID,
				Linkid:      item.ID,
				Name:        item.Name,
				Title:       item.Name,
				Size:        sz,
				MimeType:    item.MimeType,
				DownloadURL: dlURL,
				SingleImg:   item.ThumbnailLink,
				Uploaded:    item.ModifiedTime,
				FldID:       parentID,
			})
		}
	}

	nextTok := strings.TrimSpace(raw.NextPageToken)
	out.Pagination = config.PaginationMeta{
		NextToken: nextTok,
		HasMore:   nextTok != "",
		Total:     len(out.Result.Folders) + len(out.Result.Files),
	}

	logger.Infof("[GoogleDrive] Listed folder=%s: Folders=%d Files=%d HasMore=%v", parentID, len(out.Result.Folders), len(out.Result.Files), out.Pagination.HasMore)
	return out, nil
}

func (g *GoogleDriveManager) GetFiles(folderID string) (any, error) {
	resp, err := g.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.GetFiles: g.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (g *GoogleDriveManager) GetFolders(folderID string) (any, error) {
	resp, err := g.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.GetFolders: g.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), resp.Pagination.NextToken, resp.Pagination.HasMore), nil
}

func (g *GoogleDriveManager) CreateFolder(parentID string, name string) error {
	if strings.TrimSpace(name) == "" {
		return fmt.Errorf("folder name is required")
	}
	ctx := context.Background()
	token, err := g.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.CreateFolder: g.getAccessToken failed: %v", err)
		return err
	}

	resolvedParent := g.resolveRootFolder(parentID)
	payload := map[string]any{
		"name":     strings.TrimSpace(name),
		"mimeType": gdriveFolderMimeType,
		"parents":  []string{resolvedParent},
	}
	data, _ := json.Marshal(payload)

	statusCode, body, _, err := g.doRequestWithRetry(ctx, "CreateFolder", http.MethodPost, "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true", map[string]string{
		"Authorization": "Bearer " + token,
		"Content-Type":  "application/json",
	}, data, 30*time.Second)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.CreateFolder: g.doRequestWithRetry failed: %v", err)
		return fmt.Errorf("google_drive create folder failed: %w", err)
	}
	if statusCode < 200 || statusCode >= 300 {
		return fmt.Errorf("google_drive create folder error (%d): %s", statusCode, string(body))
	}
	cache.InvalidateHostConfigCache("google_drive", &g.Config)
	return nil
}

func (g *GoogleDriveManager) DeleteFile(fileID string) error {
	if strings.TrimSpace(fileID) == "" {
		return fmt.Errorf("fileID is required")
	}
	ctx := context.Background()
	token, err := g.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.DeleteFile: g.getAccessToken failed: %v", err)
		return err
	}

	apiURL := fmt.Sprintf("https://www.googleapis.com/drive/v3/files/%s?supportsAllDrives=true", url.PathEscape(strings.TrimSpace(fileID)))
	statusCode, body, _, err := g.doRequestWithRetry(ctx, "DeleteFile", http.MethodDelete, apiURL, map[string]string{
		"Authorization": "Bearer " + token,
	}, nil, 30*time.Second)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.DeleteFile: g.doRequestWithRetry failed: %v", err)
		return fmt.Errorf("google_drive delete failed: %w", err)
	}
	if statusCode < 200 || statusCode >= 300 {
		return fmt.Errorf("google_drive delete error (%d): %s", statusCode, string(body))
	}
	cache.InvalidateHostConfigCache("google_drive", &g.Config)
	return nil
}

func (g *GoogleDriveManager) DeleteFolder(folderID string) error {
	return g.DeleteFile(folderID)
}

func (g *GoogleDriveManager) RenameFile(fileID string, newName string) error {
	if strings.TrimSpace(fileID) == "" || strings.TrimSpace(newName) == "" {
		return fmt.Errorf("fileID and newName are required")
	}
	ctx := context.Background()
	token, err := g.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.RenameFile: g.getAccessToken failed: %v", err)
		return err
	}

	payload := map[string]string{"name": strings.TrimSpace(newName)}
	data, _ := json.Marshal(payload)

	apiURL := fmt.Sprintf("https://www.googleapis.com/drive/v3/files/%s?supportsAllDrives=true", url.PathEscape(strings.TrimSpace(fileID)))
	statusCode, body, _, err := g.doRequestWithRetry(ctx, "RenameFile", http.MethodPatch, apiURL, map[string]string{
		"Authorization": "Bearer " + token,
		"Content-Type":  "application/json",
	}, data, 30*time.Second)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.RenameFile: g.doRequestWithRetry failed: %v", err)
		return fmt.Errorf("google_drive rename failed: %w", err)
	}
	if statusCode < 200 || statusCode >= 300 {
		return fmt.Errorf("google_drive rename error (%d): %s", statusCode, string(body))
	}
	cache.InvalidateHostConfigCache("google_drive", &g.Config)
	return nil
}

func (g *GoogleDriveManager) RenameFolder(folderID string, newName string) error {
	return g.RenameFile(folderID, newName)
}

func (g *GoogleDriveManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("gdrive_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return g.UploadFileFromFile(tmpFile, "", nil)
}

func (g *GoogleDriveManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return g.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// UploadFileFromFileWithContext uploads a file to Google Drive using:
//  1. Single-request Streamed Multipart Upload (uploadType=multipart via io.MultiReader, 0 RAM overhead)
//     for files <= 32 MiB (halves Drive API query quota usage — 1 request instead of 2).
//  2. Multi-Strategy Resumable Upload (uploadType=resumable) with automatic pacer/backoff retry,
//     Two-Step Metadata Shell + PATCH Resumable fallback (/drive/v3/files -> /upload/drive/v3/files/{id}),
//     and Streamed Multipart fallback when Google Drive returns 403 rateLimitExceeded on shared project quotas (rclone#7384).
func (g *GoogleDriveManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFileFromFileWithContext: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)

	token, err := g.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFileFromFileWithContext: g.getAccessToken failed: %v", err)
		return nil, err
	}

	parentID := g.resolveRootFolder(folderID)
	mimeType := RcloneMimeType(fileName)

	meta := map[string]any{
		"name":     fileName,
		"parents":  []string{parentID},
		"mimeType": mimeType,
	}
	metaBytes, _ := json.Marshal(meta)

	// Strategy 1: Fast-path for small files <= 8 MiB using zero-RAM streamed multipart/related (uses 1 Drive API query instead of 2)
	const multipartFastThreshold = 8 * 1024 * 1024
	if fileSize > 0 && fileSize <= multipartFastThreshold {
		if res, err := g.uploadStreamedMultipart(ctx, file, fileSize, fileName, mimeType, metaBytes, token, progressFn); err == nil {
			return res, nil
		}
	}

	// Strategy 2: Initiate resumable upload session (tries standard POST /upload/drive/v3/files?uploadType=resumable
	// and falls back to Two-Step POST /drive/v3/files + PATCH /upload/drive/v3/files/{id}?uploadType=resumable on 403 rateLimitExceeded)
	sessionURI, shellFileID, initErr := g.initResumableUploadSession(ctx, metaBytes, mimeType, fileSize, token)
	if initErr != nil || sessionURI == "" {
		// Only fall back to unchunked multipart for smaller files (<= 32 MiB) where re-streaming on 403 is cheap.
		if fileSize <= 32*1024*1024 {
			logger.Warnf("[GoogleDrive] ResumableInit throttled (%v) — falling back to streamed multipart upload for %s", initErr, fileName)
			if res, mpErr := g.uploadStreamedMultipart(ctx, file, fileSize, fileName, mimeType, metaBytes, token, progressFn); mpErr == nil {
				if shellFileID != "" {
					_ = g.DeleteFile(shellFileID)
				}
				return res, nil
			}
		}
		if shellFileID != "" {
			_ = g.DeleteFile(shellFileID)
		}
		return nil, initErr
	}

	// Step 2: Chunked Resumable Upload with 256 KiB tail-checkpointing.
	// Intermediate chunks (multiples of 256 KiB, up to 32 MiB each) return HTTP 308 Resume Incomplete
	// and are checkpointed by Google's Scotty storage server without consuming Drive file-finalization quota.
	// The final chunk is kept <= 256 KiB so if 403 rateLimitExceeded occurs at 100% finalization,
	// retries only re-send at most 256 KiB (from 99.9% -> 100%) and NEVER restart from 0%.
	const (
		gdriveResumableAlign = 256 * 1024       // 256 KiB alignment required by Google Drive API v3
		gdriveChunkSize      = 32 * 1024 * 1024 // 32 MiB per intermediate checkpoint chunk
		maxChunkAttempts     = 35
	)

	var tailStart int64
	if fileSize > gdriveResumableAlign {
		tailStart = ((fileSize - 1) / gdriveResumableAlign) * gdriveResumableAlign
	}

	uploadClient := &http.Client{
		Timeout: 0,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}

	shortName := fileName
	if len(shortName) > 28 {
		shortName = shortName[:25] + "..."
	}
	hostLabel := fmt.Sprintf("GoogleDrive|%s", shortName)

	uploadStart := time.Now()
	lastReport := uploadStart
	var lastLog time.Time
	var smoothedSpeed float64
	var highWaterUploaded int64

	monotonicProgressFn := func(uploaded, total int64, speed float64, percent float64) {
		if uploaded < highWaterUploaded {
			uploaded = highWaterUploaded
			if total > 0 {
				percent = float64(uploaded) * 100 / float64(total)
			}
		} else {
			highWaterUploaded = uploaded
		}
		if progressFn != nil {
			progressFn(uploaded, total, speed, percent)
		}
	}

	var offset int64
	var respBytes []byte
	var lastPutStatus int
	chunkAttempt := 0

	for offset < fileSize || (fileSize == 0 && lastPutStatus == 0) {
		if chunkAttempt > 0 && fileSize > 0 {
			// Query Google's resumable session to see if the chunk or full file was already committed
			committed, completedBody, sessionExpired := g.queryResumableOffset(ctx, sessionURI, fileSize, token)
			if len(completedBody) > 0 {
				if progressFn != nil {
					progressFn(fileSize, fileSize, smoothedSpeed, 100)
				}
				return parseGDriveUploadedResult(completedBody, fileName), nil
			}
			if sessionExpired {
				if newURI, newShell, iErr := g.initResumableUploadSession(ctx, metaBytes, mimeType, fileSize, token); iErr == nil && newURI != "" {
					if shellFileID != "" && shellFileID != newShell {
						_ = g.DeleteFile(shellFileID)
					}
					sessionURI = newURI
					shellFileID = newShell
					offset = 0
				}
			} else if committed > offset && committed <= fileSize {
				offset = committed
				if offset >= fileSize {
					break
				}
			}
		}

		// Determine chunk length:
		// While offset < tailStart, send up to 32 MiB aligned to 256 KiB stopping at tailStart.
		// Once offset >= tailStart, send the final <= 256 KiB tail to finalize the file.
		var chunkLen int64
		if fileSize == 0 {
			chunkLen = 0
		} else if offset < tailStart {
			chunkLen = tailStart - offset
			if chunkLen > gdriveChunkSize {
				chunkLen = gdriveChunkSize
			}
			chunkLen = (chunkLen / gdriveResumableAlign) * gdriveResumableAlign
			if chunkLen <= 0 {
				chunkLen = fileSize - offset
			}
		} else {
			chunkLen = fileSize - offset
		}

		chunkEnd := offset + chunkLen - 1
		isFinalChunk := fileSize == 0 || (offset+chunkLen >= fileSize)

		if _, seekErr := file.Seek(offset, io.SeekStart); seekErr != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFileFromFileWithContext: file.Seek failed: %v", seekErr)
			return nil, fmt.Errorf("google_drive seek failed: %w", seekErr)
		}

		if err := gdrivePaceRequest(ctx, isFinalChunk); err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFileFromFileWithContext: gdrivePaceRequest failed: %v", err)
			return nil, err
		}

		now := time.Now()
		if lastReport.IsZero() {
			lastReport = now
		}
		// Prevent duplicate 100.0% terminal log spam when retrying the tiny <=256 KiB finalization tail
		if isFinalChunk && chunkAttempt > 0 {
			lastLog = now
		}

		progressReader := &progress.HostProgressReader{
			HostName:      hostLabel,
			Reader:        io.LimitReader(file, chunkLen),
			Total:         fileSize,
			Uploaded:      offset,
			LastBytes:     offset,
			SmoothedSpeed: smoothedSpeed,
			StartTime:     uploadStart,
			LastReport:    lastReport,
			LastLogTime:   lastLog,
			ProgressFn:    monotonicProgressFn,
		}

		putReq, err := http.NewRequestWithContext(ctx, http.MethodPut, sessionURI, progressReader)
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
			return nil, err
		}
		putReq.ContentLength = chunkLen
		putReq.Header.Set("Content-Type", mimeType)
		putReq.Header.Set("Content-Length", fmt.Sprintf("%d", chunkLen))
		if fileSize > 0 {
			putReq.Header.Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", offset, chunkEnd, fileSize))
		}

		putResp, err := uploadClient.Do(putReq)
		if progressReader.SmoothedSpeed > 0 {
			smoothedSpeed = progressReader.SmoothedSpeed
		}
		lastReport = progressReader.LastReport
		lastLog = progressReader.LastLogTime

		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFileFromFileWithContext error: %v", err)
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			if chunkAttempt+1 < maxChunkAttempts {
				_ = gdriveWaitBackoff(ctx, chunkAttempt, "ResumableUpload", 0, nil)
				chunkAttempt++
				continue
			}
			return nil, fmt.Errorf("google_drive resumable upload failed at offset %d: %w", offset, err)
		}

		b, _ := io.ReadAll(putResp.Body)
		putResp.Body.Close()
		lastPutStatus = putResp.StatusCode
		respBytes = b

		// 200 OK or 201 Created: entire upload finalized and committed
		if putResp.StatusCode >= 200 && putResp.StatusCode < 300 {
			offset = fileSize
			break
		}

		// 308 Resume Incomplete: intermediate chunk committed by Google's upload server
		if putResp.StatusCode == 308 {
			nextOffset := offset + chunkLen
			if rangeHdr := strings.TrimSpace(putResp.Header.Get("Range")); strings.HasPrefix(rangeHdr, "bytes=0-") {
				var lastByte int64
				if _, sErr := fmt.Sscanf(strings.TrimPrefix(rangeHdr, "bytes=0-"), "%d", &lastByte); sErr == nil && lastByte >= 0 {
					if lastByte+1 > offset {
						nextOffset = lastByte + 1
					}
				}
			}
			offset = nextOffset
			chunkAttempt = 0
			continue
		}

		if isGDriveRetryableStatus(putResp.StatusCode, b) && chunkAttempt+1 < maxChunkAttempts {
			if wErr := gdriveWaitBackoff(ctx, chunkAttempt, "ResumableUpload", putResp.StatusCode, putResp.Header, b); wErr != nil {
				logger.Errorf("[GoogleDrive] GoogleDriveManager.UploadFileFromFileWithContext: gdriveWaitBackoff failed: %v", wErr)
				return nil, wErr
			}
			chunkAttempt++
			continue
		}

		if shellFileID != "" {
			_ = g.DeleteFile(shellFileID)
		}
		return nil, fmt.Errorf("google_drive upload error (%d): %s", putResp.StatusCode, string(b))
	}

	if lastPutStatus < 200 || lastPutStatus >= 300 {
		if shellFileID != "" {
			_ = g.DeleteFile(shellFileID)
		}
		return nil, fmt.Errorf("google_drive upload error (%d): %s", lastPutStatus, string(respBytes))
	}

	return parseGDriveUploadedResult(respBytes, fileName), nil
}

// initResumableUploadSession initiates a Google Drive resumable upload session with multi-endpoint fallback:
//  1. Primary: POST /upload/drive/v3/files?uploadType=resumable
//  2. Fallback on 403 rateLimitExceeded: Create metadata shell via POST /drive/v3/files, then PATCH /upload/drive/v3/files/{id}?uploadType=resumable
func (g *GoogleDriveManager) initResumableUploadSession(ctx context.Context, metaBytes []byte, mimeType string, fileSize int64, token string) (string, string, error) {
	initURL := "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,size,webViewLink,webContentLink"
	const maxAttempts = 14
	var lastStatus int
	var lastBody []byte
	var shellFileID string

	for attempt := 0; attempt < maxAttempts; attempt++ {
		if err := gdrivePaceRequest(ctx, true); err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.initResumableUploadSession: gdrivePaceRequest failed: %v", err)
			return "", shellFileID, err
		}

		req, err := http.NewRequestWithContext(ctx, http.MethodPost, initURL, bytes.NewReader(metaBytes))
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.initResumableUploadSession: http.NewRequestWithContext failed: %v", err)
			return "", shellFileID, err
		}
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("Content-Type", "application/json; charset=UTF-8")
		req.Header.Set("X-Upload-Content-Type", mimeType)
		req.Header.Set("X-Upload-Content-Length", fmt.Sprintf("%d", fileSize))

		httpClient := &http.Client{Timeout: 45 * time.Second}
		resp, err := httpClient.Do(req)
		if err == nil {
			b, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			lastStatus = resp.StatusCode
			lastBody = b

			if resp.StatusCode >= 200 && resp.StatusCode < 300 {
				if loc := strings.TrimSpace(resp.Header.Get("Location")); loc != "" {
					return loc, "", nil
				}
			}

			// If POST /upload/drive/v3/files?uploadType=resumable returned 403 rateLimitExceeded,
			// try creating the metadata shell via POST /drive/v3/files and initiating a PATCH resumable session on it.
			if isGDriveRetryableStatus(resp.StatusCode, b) {
				if loc, sid, ok := g.tryShellResumableSession(ctx, metaBytes, mimeType, fileSize, token, shellFileID); ok {
					return loc, sid, nil
				} else if sid != "" {
					shellFileID = sid
				}
				if attempt+1 < maxAttempts {
					if wErr := gdriveWaitBackoff(ctx, attempt, "ResumableInit", resp.StatusCode, resp.Header, b); wErr != nil {
						logger.Errorf("[GoogleDrive] GoogleDriveManager.initResumableUploadSession: gdriveWaitBackoff failed: %v", wErr)
						return "", shellFileID, wErr
					}
					continue
				}
			}
			break
		} else {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.initResumableUploadSession: httpClient.Do failed: %v", err)
			if ctx.Err() != nil {
				return "", shellFileID, ctx.Err()
			}
			if attempt+1 < maxAttempts {
				_ = gdriveWaitBackoff(ctx, attempt, "ResumableInit", 0, nil)
				continue
			}
			return "", shellFileID, fmt.Errorf("google_drive resumable init failed: %w", err)
		}
	}

	return "", shellFileID, fmt.Errorf("google_drive resumable init error (%d): %s", lastStatus, string(lastBody))
}

// tryShellResumableSession creates a metadata shell via POST /drive/v3/files (if not already created)
// and initiates a resumable upload via PATCH /upload/drive/v3/files/{fileId}?uploadType=resumable.
func (g *GoogleDriveManager) tryShellResumableSession(ctx context.Context, metaBytes []byte, mimeType string, fileSize int64, token string, existingShellID string) (string, string, bool) {
	httpClient := &http.Client{Timeout: 35 * time.Second}
	shellID := strings.TrimSpace(existingShellID)

	if shellID == "" {
		if err := gdrivePaceRequest(ctx, true); err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.tryShellResumableSession: gdrivePaceRequest failed: %v", err)
			return "", "", false
		}
		createURL := "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id"
		cReq, err := http.NewRequestWithContext(ctx, http.MethodPost, createURL, bytes.NewReader(metaBytes))
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.tryShellResumableSession: http.NewRequestWithContext failed: %v", err)
			return "", "", false
		}
		cReq.Header.Set("Authorization", "Bearer "+token)
		cReq.Header.Set("Content-Type", "application/json; charset=UTF-8")
		cResp, err := httpClient.Do(cReq)
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.tryShellResumableSession: httpClient.Do failed: %v", err)
			return "", "", false
		}
		cb, _ := io.ReadAll(cResp.Body)
		cResp.Body.Close()
		if cResp.StatusCode >= 200 && cResp.StatusCode < 300 {
			var created struct {
				ID string `json:"id"`
			}
			if json.Unmarshal(cb, &created) == nil && created.ID != "" {
				shellID = strings.TrimSpace(created.ID)
			}
		}
	}

	if shellID == "" {
		return "", "", false
	}

	if err := gdrivePaceRequest(ctx, true); err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.tryShellResumableSession: gdrivePaceRequest failed: %v", err)
		return "", shellID, false
	}
	patchURL := fmt.Sprintf("https://www.googleapis.com/upload/drive/v3/files/%s?uploadType=resumable&supportsAllDrives=true&fields=id,name,size,webViewLink,webContentLink", url.PathEscape(shellID))
	pReq, err := http.NewRequestWithContext(ctx, http.MethodPatch, patchURL, bytes.NewReader([]byte(`{}`)))
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.tryShellResumableSession: http.NewRequestWithContext failed: %v", err)
		return "", shellID, false
	}
	pReq.Header.Set("Authorization", "Bearer "+token)
	pReq.Header.Set("Content-Type", "application/json; charset=UTF-8")
	pReq.Header.Set("X-Upload-Content-Type", mimeType)
	pReq.Header.Set("X-Upload-Content-Length", fmt.Sprintf("%d", fileSize))

	pResp, err := httpClient.Do(pReq)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.tryShellResumableSession: httpClient.Do failed: %v", err)
		return "", shellID, false
	}
	_, _ = io.ReadAll(pResp.Body)
	pResp.Body.Close()
	if pResp.StatusCode >= 200 && pResp.StatusCode < 300 {
		if loc := strings.TrimSpace(pResp.Header.Get("Location")); loc != "" {
			logger.Infof("[GoogleDrive] Initiated resumable upload via Two-Step Shell PATCH (fileID=%s)", shellID)
			return loc, shellID, true
		}
	}
	return "", shellID, false
}

func (g *GoogleDriveManager) queryResumableOffset(ctx context.Context, sessionURI string, totalSize int64, token string) (int64, []byte, bool) {
	if totalSize <= 0 {
		return 0, nil, false
	}
	qCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(qCtx, http.MethodPut, sessionURI, nil)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.queryResumableOffset: http.NewRequestWithContext failed: %v", err)
		return 0, nil, false
	}
	req.ContentLength = 0
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	req.Header.Set("Content-Length", "0")
	req.Header.Set("Content-Range", fmt.Sprintf("bytes */%d", totalSize))

	httpClient := &http.Client{
		Timeout: 15 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.queryResumableOffset: httpClient.Do failed: %v", err)
		return 0, nil, false
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
		return 0, nil, true
	}
	// 200 OK or 201 Created: upload session already completed on Google's side
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		b, _ := io.ReadAll(resp.Body)
		return totalSize, b, false
	}
	// 308 Resume Incomplete returns Range: bytes=0-<last_byte>
	if resp.StatusCode == 308 {
		rangeHdr := strings.TrimSpace(resp.Header.Get("Range"))
		if strings.HasPrefix(rangeHdr, "bytes=0-") {
			var lastByte int64
			if _, err := fmt.Sscanf(strings.TrimPrefix(rangeHdr, "bytes=0-"), "%d", &lastByte); err == nil && lastByte >= 0 {
				return lastByte + 1, nil, false
			}
		}
	}
	return 0, nil, false
}

// uploadStreamedMultipart streams a file of ANY size to Google Drive in a single HTTP request
// using multipart/related and io.MultiReader (zero RAM buffering).
func (g *GoogleDriveManager) uploadStreamedMultipart(ctx context.Context, file *os.File, fileSize int64, fileName, mimeType string, metaBytes []byte, token string, progressFn config.HostUploadProgressFunc) (any, error) {
	boundary := fmt.Sprintf("up_gdrive_mp_%d", time.Now().UnixNano())
	var prefixBuf bytes.Buffer
	_, _ = fmt.Fprintf(&prefixBuf, "--%s\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n", boundary)
	_, _ = prefixBuf.Write(metaBytes)
	_, _ = fmt.Fprintf(&prefixBuf, "\r\n--%s\r\nContent-Type: %s\r\n\r\n", boundary, mimeType)
	prefixBytes := prefixBuf.Bytes()
	suffixBytes := []byte(fmt.Sprintf("\r\n--%s--\r\n", boundary))
	totalLength := int64(len(prefixBytes)) + fileSize + int64(len(suffixBytes))

	contentType := "multipart/related; boundary=" + boundary
	uploadURL := "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,size,webViewLink,webContentLink"

	const maxAttempts = 12
	for attempt := 0; attempt < maxAttempts; attempt++ {
		if err := gdrivePaceRequest(ctx, true); err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.uploadStreamedMultipart: gdrivePaceRequest failed: %v", err)
			return nil, err
		}
		if _, err := file.Seek(0, io.SeekStart); err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.uploadStreamedMultipart: file.Seek failed: %v", err)
			return nil, err
		}

		streamReader := io.MultiReader(
			bytes.NewReader(prefixBytes),
			io.LimitReader(file, fileSize),
			bytes.NewReader(suffixBytes),
		)
		now := time.Now()
		pr := &progress.HostProgressReader{
			HostName:   "GoogleDrive",
			Reader:     streamReader,
			Total:      totalLength,
			StartTime:  now,
			LastReport: now,
			ProgressFn: progressFn,
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, uploadURL, pr)
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.uploadStreamedMultipart: http.NewRequestWithContext failed: %v", err)
			return nil, err
		}
		req.ContentLength = totalLength
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("Content-Type", contentType)
		req.Header.Set("Content-Length", fmt.Sprintf("%d", totalLength))

		resp, err := g.Client.Do(req)
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.uploadStreamedMultipart: g.Client.Do failed: %v", err)
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			if attempt+1 < maxAttempts {
				_ = gdriveWaitBackoff(ctx, attempt, "MultipartUpload", 0, nil)
				continue
			}
			return nil, err
		}
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()

		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			if progressFn != nil {
				progressFn(fileSize, fileSize, 0, 100)
			}
			return parseGDriveUploadedResult(b, fileName), nil
		}

		if isGDriveRetryableStatus(resp.StatusCode, b) && attempt+1 < maxAttempts {
			if wErr := gdriveWaitBackoff(ctx, attempt, "MultipartUpload", resp.StatusCode, resp.Header, b); wErr != nil {
				logger.Errorf("[GoogleDrive] GoogleDriveManager.uploadStreamedMultipart: gdriveWaitBackoff failed: %v", wErr)
				return nil, wErr
			}
			continue
		}
		return nil, fmt.Errorf("google_drive multipart upload error (%d): %s", resp.StatusCode, string(b))
	}
	return nil, fmt.Errorf("google_drive multipart upload exhausted retries")
}

// DownloadFileToPath downloads a Google Drive file by ID with automatic pacing and retry on 403 rateLimitExceeded / 429 / 5xx.
func (g *GoogleDriveManager) DownloadFileToPath(ctx context.Context, fileID, dstFilePath string, progressFn config.HostUploadProgressFunc) error {
	token, err := g.getAccessToken(ctx)
	if err != nil {
		logger.Errorf("[GoogleDrive] GoogleDriveManager.DownloadFileToPath: g.getAccessToken failed: %v", err)
		return err
	}
	dlURL := fmt.Sprintf("https://www.googleapis.com/drive/v3/files/%s?alt=media&supportsAllDrives=true", url.PathEscape(strings.TrimSpace(fileID)))

	const maxAttempts = 12
	for attempt := 0; attempt < maxAttempts; attempt++ {
		if err := gdrivePaceRequest(ctx, false); err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.DownloadFileToPath: gdrivePaceRequest failed: %v", err)
			return err
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, dlURL, nil)
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.DownloadFileToPath: http.NewRequestWithContext failed: %v", err)
			return err
		}
		req.Header.Set("Authorization", "Bearer "+token)

		resp, err := g.Client.Do(req)
		if err != nil {
			logger.Errorf("[GoogleDrive] GoogleDriveManager.DownloadFileToPath: g.Client.Do failed: %v", err)
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if attempt+1 < maxAttempts {
				_ = gdriveWaitBackoff(ctx, attempt, "DownloadFile", 0, nil)
				continue
			}
			return fmt.Errorf("google_drive download failed: %w", err)
		}

		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			err := saveResponseToFile(resp, dstFilePath, "google_drive", progressFn)
			return err
		}

		b, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		resp.Body.Close()

		if isGDriveRetryableStatus(resp.StatusCode, b) && attempt+1 < maxAttempts {
			if wErr := gdriveWaitBackoff(ctx, attempt, "DownloadFile", resp.StatusCode, resp.Header, b); wErr != nil {
				logger.Errorf("[GoogleDrive] GoogleDriveManager.DownloadFileToPath: gdriveWaitBackoff failed: %v", wErr)
				return wErr
			}
			continue
		}
		return fmt.Errorf("google_drive download HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	return fmt.Errorf("google_drive download exhausted retries")
}

func parseGDriveUploadedResult(respBytes []byte, fileName string) map[string]any {
	var uploaded struct {
		ID             string `json:"id"`
		Name           string `json:"name"`
		WebViewLink    string `json:"webViewLink"`
		WebContentLink string `json:"webContentLink"`
	}
	_ = json.Unmarshal(respBytes, &uploaded)

	viewURL := uploaded.WebViewLink
	if viewURL == "" && uploaded.ID != "" {
		viewURL = fmt.Sprintf("https://drive.google.com/file/d/%s/view", uploaded.ID)
	}

	logger.Infof("[GoogleDrive] Upload completed: %s (ID=%s)", fileName, uploaded.ID)
	cache.InvalidateHostAccountCache("google_drive")
	return map[string]any{
		"status":   200,
		"filecode": uploaded.ID,
		"filename": fileName,
		"url":      viewURL,
	}
}

func renderOAuthResultHTML(success bool, message, refreshToken, userEmail string) string {
	return oauthutil.RenderOAuthResultHTML(success, message, refreshToken, userEmail)
}
func StopPCloudOAuthListener()                    { oauthutil.StopActiveServer() }
func StopDropboxOAuthServer()                     { oauthutil.StopActiveServer() }
func StopOneDriveOAuthServer()                    { oauthutil.StopActiveServer() }
func RcloneMimeType(filePathOrName string) string { return pacer.RcloneMimeType(filePathOrName) }
func saveResponseToFile(resp *http.Response, dstFilePath, hostLabel string, progressCb config.HostUploadProgressFunc) error {
	return progress.SaveResponseToFile(context.Background(), resp, dstFilePath, hostLabel, progressCb)
}

func (g *GoogleDriveManager) GetAccessToken(ctx context.Context) (string, error) {
	return g.getAccessToken(ctx)
}
func (g *GoogleDriveManager) ResolveRootFolder(folderID string) string {
	return g.resolveRootFolder(folderID)
}
func (g *GoogleDriveManager) DoRequestWithRetry(ctx context.Context, op, method, rawURL string, headers map[string]string, body []byte, timeout time.Duration) (int, []byte, http.Header, error) {
	return g.doRequestWithRetry(ctx, op, method, rawURL, headers, body, timeout)
}
