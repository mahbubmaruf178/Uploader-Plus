package pcloud

import (
	"bytes"
	"context"
	"crypto/sha1"
	"encoding/hex"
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
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

// Constants modeled after https://rclone.org/pcloud/ (github.com/rclone/rclone/backend/pcloud/pcloud.go).
const (
	defaultPCloudClientID              = "DnONSzyJXpm"
	defaultPCloudEncryptedClientSecret = "ej1OIF39VOQQ0PXaSdK9ztkLw3tdLNscW2157TKNQdQKkICR4uU7aFg4eFM"
	pcloudOAuthAuthorizeURL            = "https://my.pcloud.com/oauth2/authorize"
	pcloudDefaultHostname              = "api.pcloud.com"
	pcloudEUHostname                   = "eapi.pcloud.com"

	// PCloudOAuthRedirectURI is registered in rclone's built-in pCloud app.
	PCloudOAuthRedirectURI = "http://localhost:53682/"
	PCloudOAuthListenAddr  = "127.0.0.1:53682"
)

func defaultPCloudClientSecret() string {
	return revealRcloneSecret(defaultPCloudEncryptedClientSecret)
}

// PCloudOAuthSession holds the live state of the rclone-compatible localhost:53682 pCloud OAuth2 listener.
type PCloudOAuthSession struct {
	Status       string    `json:"status"` // "idle", "pending", "completed", "error"
	State        string    `json:"state"`
	AuthURL      string    `json:"auth_url"`
	LocalURL     string    `json:"local_url"`
	ClientID     string    `json:"client_id"`
	ClientSecret string    `json:"client_secret,omitempty"`
	TargetTitle  string    `json:"target_title,omitempty"`
	RefreshToken string    `json:"refresh_token,omitempty"`
	AccessToken  string    `json:"access_token,omitempty"`
	Hostname     string    `json:"hostname,omitempty"`
	UserEmail    string    `json:"user_email,omitempty"`
	Error        string    `json:"error,omitempty"`
	UpdatedAt    time.Time `json:"updated_at"`
}

var (
	pcloudOAuthMu      sync.Mutex
	pcloudOAuthSrv     *http.Server
	pcloudOAuthSession = PCloudOAuthSession{Status: "idle"}
)

func resolvePCloudOAuthCreds(clientID, clientSecret string) (string, string) {
	cid := strings.TrimSpace(clientID)
	csec := strings.TrimSpace(clientSecret)
	if cid == "" {
		cid = defaultPCloudClientID
	}
	if csec == "" {
		csec = defaultPCloudClientSecret()
	}
	return cid, csec
}

// BuildPCloudAuthURL constructs the pCloud OAuth2 authorization URL redirecting to http://localhost:53682/.
func BuildPCloudAuthURL(clientID, state string) string {
	cid, _ := resolvePCloudOAuthCreds(clientID, "")
	params := url.Values{}
	params.Set("client_id", cid)
	params.Set("redirect_uri", PCloudOAuthRedirectURI)
	params.Set("response_type", "code")
	if strings.TrimSpace(state) != "" {
		params.Set("state", strings.TrimSpace(state))
	}
	return pcloudOAuthAuthorizeURL + "?" + params.Encode()
}

// ExchangePCloudAuthCode exchanges a pCloud OAuth2 authorization code (or redirect URL / rclone JSON token) for an access_token.
func ExchangePCloudAuthCode(ctx context.Context, codeOrURL, clientID, clientSecret, hostname string) (*PCloudOAuthSession, error) {
	raw := strings.TrimSpace(codeOrURL)
	if raw == "" {
		return nil, fmt.Errorf("authorization code is empty")
	}

	cid, csec := resolvePCloudOAuthCreds(clientID, clientSecret)
	apiHost := normalizePCloudHostname(hostname)

	// Support pasting an rclone JSON token directly: {"access_token":"..."}
	if strings.HasPrefix(raw, "{") && strings.Contains(raw, "access_token") {
		var rcloneTok struct {
			AccessToken string `json:"access_token"`
			Hostname    string `json:"hostname"`
		}
		if err := json.Unmarshal([]byte(raw), &rcloneTok); err == nil && rcloneTok.AccessToken != "" {
			if rcloneTok.Hostname != "" {
				apiHost = normalizePCloudHostname(rcloneTok.Hostname)
			}
			sess := &PCloudOAuthSession{
				Status:       "completed",
				ClientID:     cid,
				ClientSecret: csec,
				RefreshToken: rcloneTok.AccessToken,
				AccessToken:  rcloneTok.AccessToken,
				Hostname:     apiHost,
				UpdatedAt:    time.Now(),
			}
			populatePCloudProfile(ctx, sess)
			return sess, nil
		}
	}

	code := raw
	if strings.HasPrefix(raw, "http://") || strings.HasPrefix(raw, "https://") || strings.Contains(raw, "code=") {
		if u, err := url.Parse(raw); err == nil {
			if qCode := u.Query().Get("code"); qCode != "" {
				code = qCode
			}
			if qHost := u.Query().Get("hostname"); qHost != "" {
				apiHost = normalizePCloudHostname(qHost)
			}
		}
	}

	// Try primary hostname first, then fallback to EU/US counterpart if needed
	candidates := []string{apiHost, pcloudDefaultHostname, pcloudEUHostname}
	var lastErr error
	for _, hostCand := range candidates {
		q := url.Values{}
		q.Set("client_id", cid)
		q.Set("client_secret", csec)
		q.Set("code", code)
		tokenURL := fmt.Sprintf("https://%s/oauth2_token?%s", hostCand, q.Encode())

		req, err := http.NewRequestWithContext(ctx, http.MethodGet, tokenURL, nil)
		if err != nil {
			logger.Errorf("[pCloud] ExchangePCloudAuthCode: http.NewRequestWithContext failed: %v", err)
			lastErr = err
			continue
		}
		httpClient := &http.Client{Timeout: 25 * time.Second}
		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[pCloud] ExchangePCloudAuthCode: httpClient.Do failed: %v", err)
			lastErr = err
			continue
		}
		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()

		var tokRes struct {
			Result      int    `json:"result"`
			Error       string `json:"error"`
			AccessToken string `json:"access_token"`
		}
		if err := json.Unmarshal(body, &tokRes); err != nil {
			logger.Errorf("[pCloud] ExchangePCloudAuthCode: json.Unmarshal failed: %v", err)
			lastErr = err
			continue
		}
		if tokRes.Result != 0 || tokRes.AccessToken == "" {
			lastErr = fmt.Errorf("pcloud oauth2_token error (%d): %s", tokRes.Result, tokRes.Error)
			continue
		}

		sess := &PCloudOAuthSession{
			Status:       "completed",
			ClientID:     cid,
			ClientSecret: csec,
			RefreshToken: tokRes.AccessToken,
			AccessToken:  tokRes.AccessToken,
			Hostname:     hostCand,
			UpdatedAt:    time.Now(),
		}
		populatePCloudProfile(ctx, sess)
		return sess, nil
	}

	return nil, fmt.Errorf("pcloud token exchange failed: %w", lastErr)
}

func populatePCloudProfile(ctx context.Context, sess *PCloudOAuthSession) {
	if sess == nil || sess.AccessToken == "" {
		return
	}
	hostCand := normalizePCloudHostname(sess.Hostname)
	uURL := fmt.Sprintf("https://%s/userinfo?access_token=%s", hostCand, url.QueryEscape(sess.AccessToken))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, uURL, nil)
	if err != nil {
		logger.Errorf("[pCloud] populatePCloudProfile: http.NewRequestWithContext failed: %v", err)
		return
	}
	httpClient := &http.Client{Timeout: 15 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[pCloud] populatePCloudProfile: httpClient.Do failed: %v", err)
		return
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	var uRes struct {
		Result int    `json:"result"`
		Email  string `json:"email"`
	}
	if json.Unmarshal(body, &uRes) == nil && uRes.Result == 0 {
		sess.UserEmail = uRes.Email
	}
}

func initPCloudOAuthSession(cid, csec, state, authURL, targetTitle string) PCloudOAuthSession {
	return PCloudOAuthSession{
		Status: "pending", State: state, AuthURL: authURL,
		LocalURL: PCloudOAuthRedirectURI, ClientID: cid, ClientSecret: csec,
		TargetTitle: strings.TrimSpace(targetTitle), UpdatedAt: time.Now(),
	}
}

func handlePCloudOAuthErrorParam(w http.ResponseWriter, errParam string, onTokenCaptured func(PCloudOAuthSession)) {
	pcloudOAuthMu.Lock()
	pcloudOAuthSession.Status = "error"
	pcloudOAuthSession.Error = errParam
	pcloudOAuthSession.UpdatedAt = time.Now()
	sessCopy := pcloudOAuthSession
	pcloudOAuthMu.Unlock()
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusBadRequest)
	_, _ = fmt.Fprintf(w, "<html><body style='background:#0b0f17;color:#f87171;font-family:sans-serif;padding:40px;text-align:center;'><h2>pCloud OAuth Error</h2><p>%s</p></body></html>", html.EscapeString(errParam))
	if onTokenCaptured != nil {
		go onTokenCaptured(sessCopy)
	}
}

func applyPCloudOAuthExchangeResult(exchanged *PCloudOAuthSession, exErr error) PCloudOAuthSession {
	pcloudOAuthMu.Lock()
	defer pcloudOAuthMu.Unlock()
	if exErr != nil {
		logger.Errorf("[pCloud] StartPCloudOAuthListener error: %v", exErr)
		pcloudOAuthSession.Status = "error"
		pcloudOAuthSession.Error = exErr.Error()
	} else {
		pcloudOAuthSession.Status = "completed"
		pcloudOAuthSession.RefreshToken = exchanged.RefreshToken
		pcloudOAuthSession.AccessToken = exchanged.AccessToken
		pcloudOAuthSession.Hostname = exchanged.Hostname
		pcloudOAuthSession.UserEmail = exchanged.UserEmail
		pcloudOAuthSession.Error = ""
	}
	pcloudOAuthSession.UpdatedAt = time.Now()
	return pcloudOAuthSession
}

func writePCloudOAuthCallbackHTML(w http.ResponseWriter, exErr error, sessCopy PCloudOAuthSession) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if exErr != nil {
		logger.Errorf("[pCloud] StartPCloudOAuthListener error: %v", exErr)
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = fmt.Fprintf(w, "<html><body style='background:#0b0f17;color:#f87171;font-family:sans-serif;padding:40px;text-align:center;'><h2>Token Exchange Failed</h2><p>%s</p></body></html>", html.EscapeString(exErr.Error()))
		return
	}
	_, _ = fmt.Fprintf(w, "<html><body style='background:#0b0f17;color:#34d399;font-family:sans-serif;padding:40px;text-align:center;'><h2>pCloud Connected to Uploader Plus!</h2><p>Your Access Token (%s) has been captured. You may close this tab.</p><script>setTimeout(()=>window.close(),1500);</script></body></html>", html.EscapeString(sessCopy.Hostname))
}

func makePCloudOAuthCallbackHandler(cid, csec, authURL string, onTokenCaptured func(PCloudOAuthSession)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		code, hostname, errParam := strings.TrimSpace(q.Get("code")), strings.TrimSpace(q.Get("hostname")), strings.TrimSpace(q.Get("error"))
		if code == "" && errParam == "" {
			http.Redirect(w, r, authURL, http.StatusFound)
			return
		}
		if errParam != "" {
			handlePCloudOAuthErrorParam(w, errParam, onTokenCaptured)
			return
		}
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		exchanged, exErr := ExchangePCloudAuthCode(ctx, code, cid, csec, hostname)
		sessCopy := applyPCloudOAuthExchangeResult(exchanged, exErr)
		writePCloudOAuthCallbackHTML(w, exErr, sessCopy)
		if onTokenCaptured != nil {
			go onTokenCaptured(sessCopy)
		}
		go func() {
			time.Sleep(1 * time.Second)
			StopPCloudOAuthListener()
		}()
	}
}

func servePCloudOAuthServer(srv *http.Server, ln net.Listener, state string) {
	go func() {
		if serveErr := srv.Serve(ln); serveErr != nil && serveErr != http.ErrServerClosed {
			logger.Warnf("[pCloud OAuth] Listener stopped: %v", serveErr)
		}
	}()
	go func() {
		time.Sleep(5 * time.Minute)
		pcloudOAuthMu.Lock()
		stillPending := pcloudOAuthSession.Status == "pending" && pcloudOAuthSession.State == state
		pcloudOAuthMu.Unlock()
		if stillPending {
			StopPCloudOAuthListener()
		}
	}()
}

func stopConflictingAndResetPCloudServerLocked() {
	if pcloudOAuthSrv != nil {
		_ = pcloudOAuthSrv.Close()
		pcloudOAuthSrv = nil
	}
}

func markPCloudOAuthPortBusy(err error) *PCloudOAuthSession {
	logger.Errorf("[pCloud] StartPCloudOAuthListener: net.Listen failed: %v", err)
	pcloudOAuthSession.Status = "pending_manual"
	pcloudOAuthSession.Error = fmt.Sprintf("Port 53682 busy (%v) — authorize in browser and paste the redirected localhost:53682 URL.", err)
	cp := pcloudOAuthSession
	return &cp
}

// StartPCloudOAuthListener starts the local HTTP server on 127.0.0.1:53682 to capture the pCloud OAuth redirect.
func StartPCloudOAuthListener(clientID, clientSecret, targetTitle string, onTokenCaptured func(PCloudOAuthSession)) (*PCloudOAuthSession, error) {
	StopGoogleDriveOAuthServer()
	StopOneDriveOAuthServer()
	StopDropboxOAuthServer()
	pcloudOAuthMu.Lock()
	defer pcloudOAuthMu.Unlock()
	stopConflictingAndResetPCloudServerLocked()
	cid, csec := resolvePCloudOAuthCreds(clientID, clientSecret)
	state := fmt.Sprintf("pcld_%d", time.Now().UnixNano())
	authURL := BuildPCloudAuthURL(cid, state)
	pcloudOAuthSession = initPCloudOAuthSession(cid, csec, state, authURL, targetTitle)
	ln, err := net.Listen("tcp", PCloudOAuthListenAddr)
	if err != nil {
		return markPCloudOAuthPortBusy(err), nil
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/", makePCloudOAuthCallbackHandler(cid, csec, authURL, onTokenCaptured))
	srv := &http.Server{Handler: mux, ReadTimeout: 15 * time.Second, WriteTimeout: 15 * time.Second}
	pcloudOAuthSrv = srv
	oauthutil.SetActiveServer(srv)
	servePCloudOAuthServer(srv, ln, state)
	cp := pcloudOAuthSession
	return &cp, nil
}

// StopPCloudOAuthListener shuts down the localhost:53682 pCloud OAuth server if active.
func StopPCloudOAuthListener() {
	pcloudOAuthMu.Lock()
	defer pcloudOAuthMu.Unlock()
	if pcloudOAuthSrv != nil {
		_ = pcloudOAuthSrv.Close()
		pcloudOAuthSrv = nil
	}
}

// GetPCloudOAuthStatus returns a snapshot of the current pCloud OAuth session.
func GetPCloudOAuthStatus() PCloudOAuthSession {
	pcloudOAuthMu.Lock()
	defer pcloudOAuthMu.Unlock()
	return pcloudOAuthSession
}

func normalizePCloudHostname(raw string) string {
	h := strings.ToLower(strings.TrimSpace(raw))
	h = strings.TrimPrefix(h, "https://")
	h = strings.TrimPrefix(h, "http://")
	h = strings.Trim(h, "/")
	if h == "eu" || strings.Contains(h, "eapi.pcloud.com") {
		return pcloudEUHostname
	}
	return pcloudDefaultHostname
}

// PCloudFolder represents a folder in pCloud.
type PCloudFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

// PCloudFile represents a file in pCloud.
type PCloudFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	Uploaded    string `json:"uploaded,omitempty"`
	DownloadURL string `json:"download_url,omitempty"`
	MimeType    string `json:"mime_type,omitempty"`
	FldID       string `json:"fld_id,omitempty"`
}

// PCloudListResult contains folders and files returned by ListFolder.
type PCloudListResult struct {
	Folders []PCloudFolder `json:"folders"`
	Files   []PCloudFile   `json:"files"`
}

// PCloudListResponse wraps PCloudListResult.
type PCloudListResponse struct {
	Msg    string           `json:"msg"`
	Status int              `json:"status"`
	Result PCloudListResult `json:"result"`
}

// PCloudManager implements domain.HostFileManager for pCloud.
type PCloudManager struct {
	AccessToken  string
	Username     string
	Password     string
	Hostname     string
	RootFolderID string
	Client       *http.Client
}

// NewPCloudManager creates a PCloudManager from an UploadConfig.
func NewPCloudManager(cfg *config.UploadConfig) *PCloudManager {
	if cfg == nil {
		return &PCloudManager{
			Hostname: pcloudDefaultHostname,
			Client:   &http.Client{Timeout: 0},
		}
	}
	token := strings.TrimSpace(cfg.RefreshToken)
	if token == "" {
		token = strings.TrimSpace(cfg.APIKey)
	}
	hostname := normalizePCloudHostname(cfg.DeviceID)
	if strings.HasPrefix(token, "{") {
		var rcloneTok struct {
			AccessToken string `json:"access_token"`
			Hostname    string `json:"hostname"`
		}
		if json.Unmarshal([]byte(token), &rcloneTok) == nil && rcloneTok.AccessToken != "" {
			token = rcloneTok.AccessToken
			if rcloneTok.Hostname != "" {
				hostname = normalizePCloudHostname(rcloneTok.Hostname)
			}
		}
	}
	pass := strings.TrimSpace(cfg.Pass)
	if pass != "" {
		pass = revealRcloneSecret(pass)
	}

	return &PCloudManager{
		AccessToken:  token,
		Username:     strings.TrimSpace(cfg.Username),
		Password:     pass,
		Hostname:     hostname,
		RootFolderID: strings.TrimSpace(cfg.RootFolderID),
		Client:       &http.Client{Timeout: 0},
	}
}

func (p *PCloudManager) resolveAuthQuery(ctx context.Context) (url.Values, error) {
	q := url.Values{}
	if p.AccessToken != "" {
		q.Set("access_token", p.AccessToken)
		return q, nil
	}
	if p.Username != "" && p.Password != "" {
		// Authenticate with pCloud digest mechanism
		digURL := fmt.Sprintf("https://%s/getdigest", p.Hostname)
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, digURL, nil)
		if err != nil {
			logger.Errorf("[pCloud] PCloudManager.resolveAuthQuery: http.NewRequestWithContext failed: %v", err)
			return nil, err
		}
		resp, err := p.Client.Do(req)
		if err != nil {
			logger.Errorf("[pCloud] PCloudManager.resolveAuthQuery: p.Client.Do failed: %v", err)
			return nil, err
		}
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		var digRes struct {
			Result int    `json:"result"`
			Digest string `json:"digest"`
		}
		if json.Unmarshal(b, &digRes) == nil && digRes.Digest != "" {
			uHash := sha1.Sum([]byte(strings.ToLower(p.Username)))
			uHex := hex.EncodeToString(uHash[:])
			pDigest := sha1.Sum([]byte(p.Password + uHex + digRes.Digest))
			q.Set("username", p.Username)
			q.Set("digest", digRes.Digest)
			q.Set("passworddigest", hex.EncodeToString(pDigest[:]))
			q.Set("getauth", "1")
			q.Set("logout", "1")
			return q, nil
		}
	}
	return nil, fmt.Errorf("pcloud credentials missing: authorize via Browser (localhost:53682) or provide an Access Token in Host Manager")
}

func parsePCloudNumericFolderID(raw string) int64 {
	s := strings.TrimSpace(raw)
	s = strings.TrimPrefix(strings.ToLower(s), "d")
	if s == "" || s == "0" || s == "/" || s == "root" {
		return 0
	}
	id, err := strconv.ParseInt(s, 10, 64)
	if err != nil || id < 0 {
		return 0
	}
	return id
}

func parsePCloudNumericFileID(raw string) (int64, error) {
	s := strings.TrimSpace(raw)
	s = strings.TrimPrefix(strings.ToLower(s), "f")
	id, err := strconv.ParseInt(s, 10, 64)
	if err != nil {
		logger.Errorf("[pCloud] parsePCloudNumericFileID: strconv.ParseInt failed: %v", err)
		return 0, fmt.Errorf("invalid pcloud fileid %q: %w", raw, err)
	}
	return id, nil
}

// GetPCloudFiles lists files and folders in pCloud.
func GetPCloudFiles(cfg *config.UploadConfig, folderID string, noCache ...bool) (*PCloudListResponse, error) {
	mgr := NewPCloudManager(cfg)
	return cache.CachedHostList("pcloud", cfg, folderID, noCache, func() (*PCloudListResponse, error) {
		return mgr.ListFolder(context.Background(), folderID)
	})
}

func (p *PCloudManager) ListFolder(ctx context.Context, folderID string) (*PCloudListResponse, error) {
	authQ, err := p.resolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.ListFolder: p.resolveAuthQuery failed: %v", err)
		return nil, err
	}
	targetRaw := strings.TrimSpace(folderID)
	if targetRaw == "" || targetRaw == "0" || targetRaw == "/" || strings.EqualFold(targetRaw, "root") {
		targetRaw = p.RootFolderID
	}
	numFolderID := parsePCloudNumericFolderID(targetRaw)
	authQ.Set("folderid", strconv.FormatInt(numFolderID, 10))

	apiURL := fmt.Sprintf("https://%s/listfolder?%s", p.Hostname, authQ.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.ListFolder: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.ListFolder: p.Client.Do failed: %v", err)
		return nil, fmt.Errorf("pcloud listfolder failed: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	var lfRes struct {
		Result   int    `json:"result"`
		Error    string `json:"error"`
		Metadata struct {
			Contents []struct {
				Name        string `json:"name"`
				IsFolder    bool   `json:"isfolder"`
				FolderID    int64  `json:"folderid"`
				FileID      int64  `json:"fileid"`
				Size        int64  `json:"size"`
				ContentType string `json:"contenttype"`
				Modified    string `json:"modified"`
			} `json:"contents"`
		} `json:"metadata"`
	}
	if err := json.Unmarshal(body, &lfRes); err != nil {
		logger.Errorf("[pCloud] PCloudManager.ListFolder: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed parsing pcloud listfolder response: %w", err)
	}
	if lfRes.Result != 0 {
		return nil, fmt.Errorf("pcloud error (%d): %s", lfRes.Result, lfRes.Error)
	}

	out := &PCloudListResponse{
		Msg:    "OK",
		Status: 200,
		Result: PCloudListResult{
			Folders: make([]PCloudFolder, 0),
			Files:   make([]PCloudFile, 0),
		},
	}

	parentStr := fmt.Sprintf("d%d", numFolderID)
	for _, item := range lfRes.Metadata.Contents {
		if item.IsFolder {
			fID := fmt.Sprintf("d%d", item.FolderID)
			out.Result.Folders = append(out.Result.Folders, PCloudFolder{
				ID:    fID,
				FldID: fID,
				Name:  item.Name,
				Code:  fID,
			})
		} else {
			fileCode := strconv.FormatInt(item.FileID, 10)
			dlURL := fmt.Sprintf("https://my.pcloud.com/#/filemanager?folder=%d", numFolderID)
			out.Result.Files = append(out.Result.Files, PCloudFile{
				ID:          fileCode,
				FileCode:    fileCode,
				Name:        item.Name,
				Title:       item.Name,
				Size:        item.Size,
				Uploaded:    item.Modified,
				DownloadURL: dlURL,
				MimeType:    item.ContentType,
				FldID:       parentStr,
			})
		}
	}

	logger.Infof("[pCloud] Listed folder=%d: Folders=%d Files=%d", numFolderID, len(out.Result.Folders), len(out.Result.Files))
	return out, nil
}

func (p *PCloudManager) GetFiles(folderID string) (any, error) {
	resp, err := p.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.GetFiles: p.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), "", false), nil
}

func (p *PCloudManager) GetFolders(folderID string) (any, error) {
	resp, err := p.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.GetFolders: p.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

func (p *PCloudManager) CreateFolder(parentID string, name string) error {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return fmt.Errorf("folder name is required")
	}
	ctx := context.Background()
	authQ, err := p.resolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.CreateFolder: p.resolveAuthQuery failed: %v", err)
		return err
	}
	targetRaw := strings.TrimSpace(parentID)
	if targetRaw == "" || targetRaw == "0" || targetRaw == "/" || strings.EqualFold(targetRaw, "root") {
		targetRaw = p.RootFolderID
	}
	authQ.Set("folderid", strconv.FormatInt(parsePCloudNumericFolderID(targetRaw), 10))
	authQ.Set("name", cleanName)

	apiURL := fmt.Sprintf("https://%s/createfolderifnotexists?%s", p.Hostname, authQ.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.CreateFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.CreateFolder: p.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	var res struct {
		Result int    `json:"result"`
		Error  string `json:"error"`
	}
	if json.Unmarshal(b, &res) == nil && res.Result != 0 {
		return fmt.Errorf("pcloud createfolder error (%d): %s", res.Result, res.Error)
	}
	return nil
}

func (p *PCloudManager) DeleteFile(fileID string) error {
	numID, err := parsePCloudNumericFileID(fileID)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.DeleteFile: parsePCloudNumericFileID failed: %v", err)
		return err
	}
	ctx := context.Background()
	authQ, err := p.resolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.DeleteFile: p.resolveAuthQuery failed: %v", err)
		return err
	}
	authQ.Set("fileid", strconv.FormatInt(numID, 10))
	apiURL := fmt.Sprintf("https://%s/deletefile?%s", p.Hostname, authQ.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.DeleteFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.DeleteFile: p.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	var res struct {
		Result int    `json:"result"`
		Error  string `json:"error"`
	}
	if json.Unmarshal(b, &res) == nil && res.Result != 0 {
		return fmt.Errorf("pcloud deletefile error (%d): %s", res.Result, res.Error)
	}
	return nil
}

func (p *PCloudManager) DeleteFolder(folderID string) error {
	numID := parsePCloudNumericFolderID(folderID)
	if numID == 0 {
		return fmt.Errorf("cannot delete root folder")
	}
	ctx := context.Background()
	authQ, err := p.resolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.DeleteFolder: p.resolveAuthQuery failed: %v", err)
		return err
	}
	authQ.Set("folderid", strconv.FormatInt(numID, 10))
	apiURL := fmt.Sprintf("https://%s/deletefolderrecursive?%s", p.Hostname, authQ.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.DeleteFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.DeleteFolder: p.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	var res struct {
		Result int    `json:"result"`
		Error  string `json:"error"`
	}
	if json.Unmarshal(b, &res) == nil && res.Result != 0 {
		return fmt.Errorf("pcloud deletefolder error (%d): %s", res.Result, res.Error)
	}
	return nil
}

func (p *PCloudManager) RenameFile(fileID string, newName string) error {
	numID, err := parsePCloudNumericFileID(fileID)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.RenameFile: parsePCloudNumericFileID failed: %v", err)
		return err
	}
	cleanName := strings.TrimSpace(newName)
	if cleanName == "" {
		return fmt.Errorf("newName is required")
	}
	ctx := context.Background()
	authQ, err := p.resolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.RenameFile: p.resolveAuthQuery failed: %v", err)
		return err
	}
	authQ.Set("fileid", strconv.FormatInt(numID, 10))
	authQ.Set("toname", cleanName)
	apiURL := fmt.Sprintf("https://%s/renamefile?%s", p.Hostname, authQ.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.RenameFile: http.NewRequestWithContext failed: %v", err)
		return err
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.RenameFile: p.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	var res struct {
		Result int    `json:"result"`
		Error  string `json:"error"`
	}
	if json.Unmarshal(b, &res) == nil && res.Result != 0 {
		return fmt.Errorf("pcloud renamefile error (%d): %s", res.Result, res.Error)
	}
	return nil
}

func (p *PCloudManager) RenameFolder(folderID string, newName string) error {
	numID := parsePCloudNumericFolderID(folderID)
	if numID == 0 {
		return fmt.Errorf("cannot rename root folder")
	}
	cleanName := strings.TrimSpace(newName)
	if cleanName == "" {
		return fmt.Errorf("newName is required")
	}
	ctx := context.Background()
	authQ, err := p.resolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.RenameFolder: p.resolveAuthQuery failed: %v", err)
		return err
	}
	authQ.Set("folderid", strconv.FormatInt(numID, 10))
	authQ.Set("toname", cleanName)
	apiURL := fmt.Sprintf("https://%s/renamefolder?%s", p.Hostname, authQ.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.RenameFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.RenameFolder: p.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	var res struct {
		Result int    `json:"result"`
		Error  string `json:"error"`
	}
	if json.Unmarshal(b, &res) == nil && res.Result != 0 {
		return fmt.Errorf("pcloud renamefolder error (%d): %s", res.Result, res.Error)
	}
	return nil
}

func (p *PCloudManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpFile := filepath.Join(os.TempDir(), fmt.Sprintf("pcloud_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[pCloud] PCloudManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return p.UploadFileFromFile(tmpFile, "", nil)
}

func (p *PCloudManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return p.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

func openAndStatPCloudUploadFile(filePath string) (*os.File, os.FileInfo, error) {
	f, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, nil, fmt.Errorf("failed to open local file: %w", err)
	}
	stat, err := f.Stat()
	if err != nil {
		f.Close()
		logger.Errorf("[pCloud] PCloudManager.UploadFileFromFileWithContext: f.Stat failed: %v", err)
		return nil, nil, fmt.Errorf("failed to stat local file: %w", err)
	}
	return f, stat, nil
}

func (p *PCloudManager) resolveUploadTargetFolderID(folderID string) int64 {
	targetRaw := strings.TrimSpace(folderID)
	if targetRaw == "" || targetRaw == "0" || targetRaw == "/" || strings.EqualFold(targetRaw, "root") {
		targetRaw = p.RootFolderID
	}
	return parsePCloudNumericFolderID(targetRaw)
}

func (p *PCloudManager) buildPCloudUploadRequest(ctx context.Context, authQ url.Values, f *os.File, stat os.FileInfo, numFolderID int64, startTime time.Time, progressFn config.HostUploadProgressFunc) (*http.Request, error) {
	fileSize := stat.Size()
	authQ.Set("folderid", strconv.FormatInt(numFolderID, 10))
	authQ.Set("filename", stat.Name())
	authQ.Set("nopartial", "1")
	authQ.Set("mtime", strconv.FormatInt(stat.ModTime().Unix(), 10))
	var bodyReader io.Reader = f
	if fileSize == 0 {
		bodyReader = bytes.NewReader(nil)
	}
	pr := &progress.HostProgressReader{
		Reader: bodyReader, Total: fileSize, HostName: "pCloud",
		StartTime: startTime, LastReport: startTime, ProgressFn: progressFn,
	}
	uploadURL := fmt.Sprintf("https://%s/uploadfile?%s", p.Hostname, authQ.Encode())
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, uploadURL, pr)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	req.ContentLength = fileSize
	req.Header.Set("Content-Type", "application/octet-stream")
	return req, nil
}

func parsePCloudUploadResponse(body []byte) (int64, error) {
	var upRes struct {
		Result   int     `json:"result"`
		Error    string  `json:"error"`
		FileIDs  []int64 `json:"fileids"`
		Metadata []struct {
			FileID int64  `json:"fileid"`
			Name   string `json:"name"`
		} `json:"metadata"`
	}
	if err := json.Unmarshal(body, &upRes); err != nil {
		logger.Errorf("[pCloud] PCloudManager.UploadFileFromFileWithContext: json.Unmarshal failed: %v", err)
		return 0, fmt.Errorf("failed parsing pcloud uploadfile response: %w", err)
	}
	if upRes.Result != 0 {
		return 0, fmt.Errorf("pcloud uploadfile error (%d): %s", upRes.Result, upRes.Error)
	}
	if len(upRes.FileIDs) > 0 {
		return upRes.FileIDs[0], nil
	}
	if len(upRes.Metadata) > 0 {
		return upRes.Metadata[0].FileID, nil
	}
	return 0, nil
}

func (p *PCloudManager) sendPCloudUploadRequest(req *http.Request) (int64, error) {
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.UploadFileFromFileWithContext: p.Client.Do failed: %v", err)
		return 0, fmt.Errorf("pcloud uploadfile failed: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	return parsePCloudUploadResponse(body)
}

func (p *PCloudManager) resolvePCloudShareURL(ctx context.Context, createdFileID int64, fileCode string, numFolderID int64) string {
	shareURL := fmt.Sprintf("https://my.pcloud.com/#/filemanager?folder=%d", numFolderID)
	if createdFileID <= 0 {
		return shareURL
	}
	pubQ, err := p.resolveAuthQuery(ctx)
	if err != nil || pubQ == nil {
		return shareURL
	}
	pubQ.Set("fileid", fileCode)
	pubURL := fmt.Sprintf("https://%s/getfilepublink?%s", p.Hostname, pubQ.Encode())
	pubReq, err := http.NewRequestWithContext(ctx, http.MethodGet, pubURL, nil)
	if err != nil {
		return shareURL
	}
	pubResp, err := p.Client.Do(pubReq)
	if err != nil {
		return shareURL
	}
	pubBody, _ := io.ReadAll(pubResp.Body)
	pubResp.Body.Close()
	var pubRes struct {
		Result int    `json:"result"`
		Link   string `json:"link"`
	}
	if json.Unmarshal(pubBody, &pubRes) == nil && pubRes.Result == 0 && pubRes.Link != "" {
		return pubRes.Link
	}
	return shareURL
}

func reportPCloudUploadComplete(progressFn config.HostUploadProgressFunc, fileSize int64, startTime time.Time) {
	if progressFn == nil {
		return
	}
	elapsed := time.Since(startTime).Seconds()
	var speed float64
	if elapsed > 0 {
		speed = float64(fileSize) / elapsed
	}
	progressFn(fileSize, fileSize, speed, 100.0)
}

func (p *PCloudManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	authQ, err := p.resolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[pCloud] PCloudManager.UploadFileFromFileWithContext: p.resolveAuthQuery failed: %v", err)
		return nil, err
	}
	f, stat, err := openAndStatPCloudUploadFile(filePath)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	numFolderID := p.resolveUploadTargetFolderID(folderID)
	startTime := time.Now()
	req, err := p.buildPCloudUploadRequest(ctx, authQ, f, stat, numFolderID, startTime, progressFn)
	if err != nil {
		return nil, err
	}
	createdFileID, err := p.sendPCloudUploadRequest(req)
	if err != nil {
		return nil, err
	}
	fileCode := strconv.FormatInt(createdFileID, 10)
	shareURL := p.resolvePCloudShareURL(ctx, createdFileID, fileCode, numFolderID)
	reportPCloudUploadComplete(progressFn, stat.Size(), startTime)
	fileName := filepath.Base(filePath)
	logger.Infof("[pCloud] Upload completed: %s (FileID=%s, URL=%s)", fileName, fileCode, shareURL)
	return map[string]any{"status": 200, "filecode": fileCode, "filename": fileName, "url": shareURL}, nil
}

func revealRcloneSecret(obscured string) string { return obscure.Reveal(obscured) }
func StopGoogleDriveOAuthServer()               { oauthutil.StopActiveServer() }
func StopOneDriveOAuthServer()                  { oauthutil.StopActiveServer() }
func StopDropboxOAuthServer()                   { oauthutil.StopActiveServer() }

func (m *PCloudManager) ResolveAuthQuery(ctx context.Context) (url.Values, error) {
	return m.resolveAuthQuery(ctx)
}
func ParsePCloudNumericFileID(s string) (int64, error) { return parsePCloudNumericFileID(s) }

func ParsePCloudNumericFolderID(s string) int64 { return parsePCloudNumericFolderID(s) }
