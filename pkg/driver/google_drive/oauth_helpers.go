package googledrive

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

func stopAllGDriveOAuthListeners() {
	StopPCloudOAuthListener()
	StopDropboxOAuthServer()
	StopOneDriveOAuthServer()
	StopGoogleDriveOAuthServer()
}

func initGDriveOAuthSession(cid, csec, state, authURL, localURL, targetTitle string) GDriveOAuthSession {
	sess := GDriveOAuthSession{
		Status: "pending", State: state, AuthURL: authURL, LocalURL: localURL,
		ClientID: cid, ClientSecret: csec, TargetTitle: strings.TrimSpace(targetTitle), UpdatedAt: time.Now(),
	}
	gdriveOAuthMu.Lock()
	gdriveOAuthSession = sess
	gdriveOAuthMu.Unlock()
	return sess
}

func writeGDriveOAuthError(w http.ResponseWriter, statusCode int, errMsg string, onComplete func(GDriveOAuthSession)) {
	gdriveOAuthMu.Lock()
	gdriveOAuthSession.Status = "error"
	gdriveOAuthSession.Error = errMsg
	gdriveOAuthSession.UpdatedAt = time.Now()
	snap := gdriveOAuthSession
	gdriveOAuthMu.Unlock()
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(statusCode)
	_, _ = fmt.Fprint(w, renderOAuthResultHTML(false, errMsg, "", ""))
	if onComplete != nil {
		go onComplete(snap)
	}
	go func() {
		time.Sleep(3 * time.Second)
		StopGoogleDriveOAuthServer()
	}()
}

func writeGDriveOAuthSuccess(w http.ResponseWriter, exchanged *GDriveOAuthSession, onComplete func(GDriveOAuthSession)) {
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
}

func handleGDriveOAuthCallback(w http.ResponseWriter, r *http.Request, cid, csec, state, authURL string, onComplete func(GDriveOAuthSession), redirectURI []string) {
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
		writeGDriveOAuthError(w, http.StatusBadRequest, fmt.Sprintf("Google OAuth returned error: %s", oauthErr), onComplete)
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	exchanged, err := ExchangeGoogleDriveAuthCode(ctx, code, cid, csec, redirectURI...)
	if err != nil {
		logger.Errorf("[GoogleDrive] StartGoogleDriveOAuthFlow: ExchangeGoogleDriveAuthCode failed: %v", err)
		writeGDriveOAuthError(w, http.StatusInternalServerError, err.Error(), onComplete)
		return
	}
	writeGDriveOAuthSuccess(w, exchanged, onComplete)
}

func newGDriveOAuthMux(cid, csec, state, authURL string, onComplete func(GDriveOAuthSession), redirectURI []string) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/auth", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, authURL, http.StatusFound)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		handleGDriveOAuthCallback(w, r, cid, csec, state, authURL, onComplete, redirectURI)
	})
	return mux
}

func startGDriveOAuthServer(mux *http.ServeMux, ln net.Listener, expectedState string) {
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second}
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
	go func(state string) {
		time.Sleep(5 * time.Minute)
		gdriveOAuthMu.Lock()
		stillPending := gdriveOAuthSession.State == state && gdriveOAuthSession.Status == "pending"
		gdriveOAuthMu.Unlock()
		if stillPending {
			StopGoogleDriveOAuthServer()
		}
	}(expectedState)
}
