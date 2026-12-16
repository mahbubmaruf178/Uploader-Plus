package pikpak

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"uploaderplus/pkg/logger"
)

func parsePikPakTokenInputs(refreshToken, apiKey string) (string, string) {
	directBearer := ""
	for _, candidate := range []string{refreshToken, apiKey} {
		if !strings.HasPrefix(candidate, "{") || (!strings.Contains(candidate, "refresh_token") && !strings.Contains(candidate, "access_token")) {
			continue
		}
		var tokObj struct {
			AccessToken  string `json:"access_token"`
			RefreshToken string `json:"refresh_token"`
		}
		if json.Unmarshal([]byte(candidate), &tokObj) == nil {
			if tokObj.RefreshToken != "" {
				refreshToken = strings.TrimSpace(tokObj.RefreshToken)
			}
			if tokObj.AccessToken != "" {
				directBearer = cleanBearerToken(tokObj.AccessToken)
			}
		}
	}
	return refreshToken, directBearer
}

func resolvePikPakDirectBearer(apiKey, refreshToken, directBearer string) (string, bool) {
	for _, candidate := range []string{apiKey, refreshToken} {
		if candidate == "" {
			continue
		}
		if isPikPakJWT(candidate) || (len(candidate) >= 7 && strings.EqualFold(candidate[:7], "bearer ")) {
			return cleanBearerToken(candidate), true
		}
	}
	if directBearer != "" && (refreshToken == "" || strings.HasPrefix(refreshToken, "{")) {
		return directBearer, true
	}
	return "", false
}

func lookupPikPakSessionCache(cacheKey, refreshToken string) (string, string, string, bool) {
	rclonePikPakSessionCacheMu.Lock()
	defer rclonePikPakSessionCacheMu.Unlock()
	if entry, ok := rclonePikPakSessionCache[cacheKey]; ok {
		if entry.accessToken != "" && time.Now().Before(entry.expiresAt) {
			return entry.accessToken, entry.captchaToken, refreshToken, true
		}
		if entry.refreshToken != "" {
			refreshToken = entry.refreshToken
		}
	}
	return "", "", refreshToken, false
}

func storePikPakSessionCache(cacheKey, accessToken, refreshToken, userID, captchaToken string) {
	rclonePikPakSessionCacheMu.Lock()
	rclonePikPakSessionCache[cacheKey] = pikpakSessionCacheEntry{
		accessToken:  accessToken,
		refreshToken: refreshToken,
		userID:       userID,
		captchaToken: captchaToken,
		expiresAt:    time.Now().Add(45 * time.Minute),
	}
	rclonePikPakSessionCacheMu.Unlock()
}

func (p *PikPakManager) tryPikPakRefreshFlow(ctx context.Context, httpClient *http.Client, cacheKey, devID, refreshToken string) (string, string, error) {
	if refreshToken == "" || strings.HasPrefix(refreshToken, "{") {
		return "", "", nil
	}
	payload := map[string]string{
		"client_id": rclonePikPakClientID, "client_secret": rclonePikPakClientSecret,
		"grant_type": "refresh_token", "refresh_token": refreshToken,
	}
	b, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://user.mypikpak.com/v1/auth/token", bytes.NewReader(b))
	if err != nil {
		return "", "", nil
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", p.userAgent())
	req.Header.Set("X-Device-Id", devID)
	return p.execPikPakRefreshReq(ctx, httpClient, req, cacheKey)
}

func (p *PikPakManager) execPikPakRefreshReq(ctx context.Context, httpClient *http.Client, req *http.Request, cacheKey string) (string, string, error) {
	resp, rErr := httpClient.Do(req)
	if rErr != nil {
		return "", "", fmt.Errorf("PikPak token refresh request failed: %w", rErr)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", "", fmt.Errorf("PikPak token refresh failed (HTTP %d): %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	var tok struct {
		AccessToken  string `json:"access_token"`
		RefreshToken string `json:"refresh_token"`
		Sub          string `json:"sub"`
		ExpiresIn    int    `json:"expires_in"`
	}
	if json.Unmarshal(body, &tok) == nil && tok.AccessToken != "" {
		capTok := p.fetchCaptchaToken(ctx, "GET:/drive/v1/files", tok.Sub, "")
		storePikPakSessionCache(cacheKey, tok.AccessToken, tok.RefreshToken, tok.Sub, capTok)
		return tok.AccessToken, capTok, nil
	}
	return "", "", nil
}

func (p *PikPakManager) finishPikPakAuth(ctx context.Context, httpClient *http.Client, cacheKey, devID, username, rawPass string, refreshErr error) (string, string, error) {
	if username != "" && rawPass != "" {
		return p.signInWithPasswords(ctx, httpClient, cacheKey, devID, username, rawPass)
	}
	if refreshErr != nil {
		return "", "", refreshErr
	}
	return "", "", fmt.Errorf("pikpak credentials required (Personal Access Token, refresh_token, or username + password)")
}

func (p *PikPakManager) signInWithPasswords(ctx context.Context, httpClient *http.Client, cacheKey, devID, username, rawPass string) (string, string, error) {
	passwordsToTry := []string{rawPass}
	if revealed := revealRcloneSecret(rawPass); revealed != "" && revealed != rawPass {
		passwordsToTry = []string{revealed, rawPass}
	}
	var lastErr error
	for _, password := range passwordsToTry {
		acc, capTok, stop, err := p.tryPikPakSignIn(ctx, httpClient, cacheKey, devID, username, password)
		if err == nil {
			return acc, capTok, nil
		}
		lastErr = err
		if stop {
			break
		}
	}
	return "", "", lastErr
}

func (p *PikPakManager) tryPikPakSignIn(ctx context.Context, httpClient *http.Client, cacheKey, devID, username, password string) (string, string, bool, error) {
	captchaToken := p.fetchCaptchaToken(ctx, "POST:/v1/auth/signin", "", username)
	statusCode, body, err := p.postPikPakSignIn(ctx, httpClient, devID, username, password, captchaToken)
	if err != nil {
		return "", "", false, err
	}
	return p.parsePikPakSignInResponse(ctx, statusCode, body, cacheKey, username, captchaToken)
}

func (p *PikPakManager) postPikPakSignIn(ctx context.Context, httpClient *http.Client, devID, username, password, captchaToken string) (int, []byte, error) {
	b, _ := json.Marshal(map[string]string{
		"client_id": rclonePikPakClientID, "client_secret": rclonePikPakClientSecret,
		"username": username, "password": password, "captcha_token": captchaToken,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://user.mypikpak.com/v1/auth/signin", bytes.NewReader(b))
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.getAccessToken: http.NewRequestWithContext failed: %v", err)
		return 0, nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", p.userAgent())
	req.Header.Set("X-Device-Id", devID)
	if captchaToken != "" {
		req.Header.Set("X-Captcha-Token", captchaToken)
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.getAccessToken: httpClient.Do failed: %v", err)
		return 0, nil, fmt.Errorf("pikpak signin request failed: %w", err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	return resp.StatusCode, body, nil
}

func (p *PikPakManager) parsePikPakSignInResponse(ctx context.Context, statusCode int, body []byte, cacheKey, username, captchaToken string) (string, string, bool, error) {
	if statusCode >= 200 && statusCode < 300 {
		var tok struct {
			AccessToken  string `json:"access_token"`
			RefreshToken string `json:"refresh_token"`
			Sub          string `json:"sub"`
		}
		if err := json.Unmarshal(body, &tok); err == nil && tok.AccessToken != "" {
			apiCapTok := p.fetchCaptchaToken(ctx, "GET:/drive/v1/files", tok.Sub, username)
			if apiCapTok == "" {
				apiCapTok = captchaToken
			}
			storePikPakSessionCache(cacheKey, tok.AccessToken, tok.RefreshToken, tok.Sub, apiCapTok)
			return tok.AccessToken, apiCapTok, false, nil
		}
	}
	stop, err := classifyPikPakSignInError(statusCode, string(body))
	return "", "", stop, err
}

func classifyPikPakSignInError(statusCode int, bodyStr string) (bool, error) {
	if statusCode == http.StatusBadRequest && (strings.Contains(bodyStr, "captcha_required") || strings.Contains(bodyStr, `"error_code":4001`)) {
		return true, fmt.Errorf("PikPak requires interactive safety verification for password sign-in (error 4001). Generate a Personal Access Token in PikPak Settings -> Connected Apps and paste it in Host Manager -> Edit PikPak Account")
	}
	if strings.Contains(strings.ToLower(bodyStr), "too frequent") || statusCode == http.StatusTooManyRequests {
		return true, fmt.Errorf("PikPak rate-limited this request (%d): reduce concurrent uploads or wait a moment before retrying", statusCode)
	}
	return false, fmt.Errorf("pikpak signin failed (%d): %s", statusCode, bodyStr)
}
