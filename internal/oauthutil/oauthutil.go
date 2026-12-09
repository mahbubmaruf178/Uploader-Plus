package oauthutil

import (
	"fmt"
	"html"
	"net/http"
	"sync"
)

var (
	activeServerMu sync.Mutex
	activeServers  []*http.Server
)

// SetActiveServer registers one or more running local OAuth callback servers after stopping any previous ones.
func SetActiveServer(srvs ...*http.Server) {
	activeServerMu.Lock()
	defer activeServerMu.Unlock()
	for _, prev := range activeServers {
		if prev != nil {
			_ = prev.Close()
		}
	}
	activeServers = activeServers[:0]
	for _, s := range srvs {
		if s != nil {
			activeServers = append(activeServers, s)
		}
	}
}

// StopActiveServer gracefully closes any running local OAuth capture listener.
func StopActiveServer() {
	activeServerMu.Lock()
	defer activeServerMu.Unlock()
	for _, s := range activeServers {
		if s != nil {
			_ = s.Close()
		}
	}
	activeServers = nil
}

// RenderOAuthResultHTML generates styled HTML for browser redirect completions.
func RenderOAuthResultHTML(success bool, message, refreshToken, userEmail string) string {
	statusColor := "#10b981"
	badgeText := "TOKEN CAPTURED SUCCESSFULLY"
	icon := "✅"
	if !success {
		statusColor = "#f43f5e"
		badgeText = "AUTHORIZATION FAILED"
		icon = "⚠️"
	}
	userLine := ""
	if userEmail != "" {
		userLine = fmt.Sprintf(`<p style="color:#94a3b8;font-size:13px;margin-top:6px;">Signed in as <strong style="color:#e2e8f0;">%s</strong></p>`, html.EscapeString(userEmail))
	}
	tokenBlock := ""
	if refreshToken != "" {
		tokenBlock = fmt.Sprintf(`
		<div style="margin-top:20px;text-align:left;background:#090d16;border:1px solid #1e293b;border-radius:12px;padding:14px;">
			<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#64748b;margin-bottom:6px;">Captured Refresh Token (Sent to Uploader Plus)</div>
			<code style="display:block;word-break:break-all;font-family:monospace;font-size:12px;color:#34d399;line-height:1.5;">%s</code>
		</div>`, html.EscapeString(refreshToken))
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Uploader Plus — OAuth2</title>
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
    <h1>Uploader Plus — Authorization</h1>
    <p>%s</p>
    %s
    %s
    <p style="margin-top:22px;font-size:12px;color:#64748b;">You can safely close this browser tab and return to Uploader Plus.</p>
  </div>
</body>
</html>`, statusColor, statusColor, statusColor, icon, badgeText, html.EscapeString(message), userLine, tokenBlock)
}
