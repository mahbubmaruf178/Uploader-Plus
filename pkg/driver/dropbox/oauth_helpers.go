package dropbox

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"strings"
	"time"

	"uploaderplus/internal/oauthutil"
	"uploaderplus/pkg/logger"
)

func stopAllDropboxOAuthListeners() {
	StopPCloudOAuthListener()
	StopGoogleDriveOAuthServer()
	StopOneDriveOAuthServer()
	StopDropboxOAuthServer()
}

func initDropboxOAuthSession(cid, csec, state, authURL, localURL, targetTitle string) DropboxOAuthSession {
	sess := DropboxOAuthSession{
		Status: "pending", State: state, AuthURL: authURL, LocalURL: localURL,
		ClientID: cid, ClientSecret: csec, TargetTitle: strings.TrimSpace(targetTitle), UpdatedAt: time.Now(),
	}
	dropboxOAuthMu.Lock()
	dropboxOAuthSession = sess
	dropboxOAuthMu.Unlock()
	return sess
}

func writeDropboxOAuthError(w http.ResponseWriter, statusCode int, errMsg string, onComplete func(DropboxOAuthSession)) {
	dropboxOAuthMu.Lock()
	dropboxOAuthSession.Status = "error"
	dropboxOAuthSession.Error = strings.TrimSpace(errMsg)
	dropboxOAuthSession.UpdatedAt = time.Now()
	snap := dropboxOAuthSession
	dropboxOAuthMu.Unlock()
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(statusCode)
	_, _ = fmt.Fprint(w, renderOAuthResultHTML(false, errMsg, "", ""))
	if onComplete != nil {
		go onComplete(snap)
	}
	go func() {
		time.Sleep(3 * time.Second)
		StopDropboxOAuthServer()
	}()
}

func writeDropboxOAuthSuccess(w http.ResponseWriter, exchanged *DropboxOAuthSession, onComplete func(DropboxOAuthSession)) {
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
}

func handleDropboxOAuthCallback(w http.ResponseWriter, r *http.Request, cid, csec, state, authURL string, onComplete func(DropboxOAuthSession)) {
	q := r.URL.Query()
	code := strings.TrimSpace(q.Get("code"))
	oauthErr := strings.TrimSpace(q.Get("error"))
	if code == "" && oauthErr == "" {
		http.Redirect(w, r, authURL, http.StatusFound)
		return
	}
	if reqState := strings.TrimSpace(q.Get("state")); reqState != "" && reqState != state {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusBadRequest)
		_, _ = fmt.Fprint(w, renderOAuthResultHTML(false, "Invalid OAuth state parameter (CSRF check failed).", "", ""))
		return
	}
	if oauthErr != "" {
		errMsg := fmt.Sprintf("Dropbox OAuth returned error: %s %s", oauthErr, strings.TrimSpace(q.Get("error_description")))
		writeDropboxOAuthError(w, http.StatusBadRequest, errMsg, onComplete)
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	exchanged, err := ExchangeDropboxAuthCode(ctx, code, cid, csec)
	if err != nil {
		logger.Errorf("[Dropbox] StartDropboxOAuthFlow: ExchangeDropboxAuthCode failed: %v", err)
		writeDropboxOAuthError(w, http.StatusInternalServerError, err.Error(), onComplete)
		return
	}
	writeDropboxOAuthSuccess(w, exchanged, onComplete)
}

func newDropboxOAuthMux(cid, csec, state, authURL string, onComplete func(DropboxOAuthSession)) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/auth", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, authURL, http.StatusFound)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		handleDropboxOAuthCallback(w, r, cid, csec, state, authURL, onComplete)
	})
	return mux
}

func startDropboxOAuthServer(mux *http.ServeMux, ln net.Listener, expectedState string) {
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second}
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
	go func(state string) {
		time.Sleep(5 * time.Minute)
		dropboxOAuthMu.Lock()
		stillPending := dropboxOAuthSession.State == state && dropboxOAuthSession.Status == "pending"
		dropboxOAuthMu.Unlock()
		if stillPending {
			StopDropboxOAuthServer()
		}
	}(expectedState)
}
