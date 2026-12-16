package onedrive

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

func stopAllOneDriveOAuthListeners() {
	StopPCloudOAuthListener()
	StopDropboxOAuthServer()
	StopGoogleDriveOAuthServer()
	StopOneDriveOAuthServer()
}

func initOneDriveOAuthSession(cid, csec, state, authURL, localURL, targetTitle string) OneDriveOAuthSession {
	sess := OneDriveOAuthSession{
		Status: "pending", State: state, AuthURL: authURL, LocalURL: localURL,
		ClientID: cid, ClientSecret: csec, TargetTitle: strings.TrimSpace(targetTitle), UpdatedAt: time.Now(),
	}
	onedriveOAuthMu.Lock()
	onedriveOAuthSession = sess
	onedriveOAuthMu.Unlock()
	return sess
}

func writeOneDriveOAuthError(w http.ResponseWriter, statusCode int, errMsg string, onComplete func(OneDriveOAuthSession)) {
	onedriveOAuthMu.Lock()
	onedriveOAuthSession.Status = "error"
	onedriveOAuthSession.Error = strings.TrimSpace(errMsg)
	onedriveOAuthSession.UpdatedAt = time.Now()
	snap := onedriveOAuthSession
	onedriveOAuthMu.Unlock()
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(statusCode)
	_, _ = fmt.Fprint(w, renderOneDriveOAuthHTML(false, errMsg, "", "", ""))
	if onComplete != nil {
		go onComplete(snap)
	}
	go func() {
		time.Sleep(3 * time.Second)
		StopOneDriveOAuthServer()
	}()
}

func writeOneDriveOAuthSuccess(w http.ResponseWriter, exchanged *OneDriveOAuthSession, onComplete func(OneDriveOAuthSession)) {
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
}

func handleOneDriveOAuthCallback(w http.ResponseWriter, r *http.Request, cid, csec, state, authURL string, onComplete func(OneDriveOAuthSession)) {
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
		_, _ = fmt.Fprint(w, renderOneDriveOAuthHTML(false, "Invalid OAuth state parameter (CSRF check failed).", "", "", ""))
		return
	}
	if oauthErr != "" {
		errMsg := fmt.Sprintf("Microsoft OAuth returned error: %s %s", oauthErr, strings.TrimSpace(q.Get("error_description")))
		writeOneDriveOAuthError(w, http.StatusBadRequest, errMsg, onComplete)
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	exchanged, err := ExchangeOneDriveAuthCode(ctx, code, cid, csec)
	if err != nil {
		logger.Errorf("[OneDrive] StartOneDriveOAuthFlow: ExchangeOneDriveAuthCode failed: %v", err)
		writeOneDriveOAuthError(w, http.StatusInternalServerError, err.Error(), onComplete)
		return
	}
	writeOneDriveOAuthSuccess(w, exchanged, onComplete)
}

func newOneDriveOAuthMux(cid, csec, state, authURL string, onComplete func(OneDriveOAuthSession)) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("/auth", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, authURL, http.StatusFound)
	})
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		handleOneDriveOAuthCallback(w, r, cid, csec, state, authURL, onComplete)
	})
	return mux
}

func startOneDriveOAuthServer(mux *http.ServeMux, ln, ln6 net.Listener, expectedState string) {
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second}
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
		go func() { _ = srv.Serve(ln6) }()
	}
	go func(state string) {
		time.Sleep(5 * time.Minute)
		onedriveOAuthMu.Lock()
		stillPending := onedriveOAuthSession.State == state && onedriveOAuthSession.Status == "pending"
		onedriveOAuthMu.Unlock()
		if stillPending {
			StopOneDriveOAuthServer()
		}
	}(expectedState)
}
