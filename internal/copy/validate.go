package copy

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/host_regiester"
	"uploaderplus/pkg/logger"
	"uploaderplus/pkg/requests"
)

// nonDownloadableHosts maps source providers that do not expose direct binary file download APIs.
var nonDownloadableHosts = map[string]string{
	"doodstream":  "doodstream does not allow direct file download/copy to other hosts (only doodstream -> doodstream cloning is supported)",
	"voe":         "voe does not allow direct file download/copy via API",
	"lulustream":  "lulustream does not allow direct file download/copy via API",
	"mixdrop":     "mixdrop does not allow direct file download/copy via API",
	"terabox":     "terabox does not allow direct file download/copy via API",
	"protondrive": "protondrive does not support direct file download/copy via API",
	"ftp":         "ftp does not support cross-host file copy",
}

// checkSourceDownloadSupported returns ErrHostDownloadNotSupported if the source provider
// cannot be downloaded directly as a binary file.
func checkSourceDownloadSupported(srcHostname string) error {
	norm := strings.ToLower(strings.TrimSpace(srcHostname))
	if reason, blocked := nonDownloadableHosts[norm]; blocked {
		return fmt.Errorf("%w: %s", ErrHostDownloadNotSupported, reason)
	}
	return nil
}

// isWebViewerURL detects HTML watch/embed/share page URLs that are never raw downloadable files.
func isWebViewerURL(rawURL string) bool {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || u.Host == "" {
		return false
	}
	host := strings.ToLower(u.Hostname())
	p := strings.ToLower(u.Path)

	switch {
	case strings.HasSuffix(host, "streamtape.com") && (strings.HasPrefix(p, "/v/") || strings.HasPrefix(p, "/e/")):
		return true
	case (strings.HasSuffix(host, "doodstream.com") || strings.HasSuffix(host, "dood.re") || strings.HasSuffix(host, "dood.so") || strings.HasSuffix(host, "dood.ws") || strings.HasSuffix(host, "dood.yt") || strings.HasSuffix(host, "d000d.com")):
		return true
	case strings.HasSuffix(host, "mypikpak.com") && (strings.HasPrefix(p, "/drive/") || strings.HasPrefix(p, "/s/")):
		return true
	case host == "drive.google.com" && strings.HasPrefix(p, "/file/d/"):
		return true
	case host == "drive.proton.me" && strings.HasPrefix(p, "/u/"):
		return true
	case strings.HasSuffix(host, "mixdrop.ag") || strings.HasSuffix(host, "mixdrop.co"):
		return strings.HasPrefix(p, "/f/") || strings.HasPrefix(p, "/e/")
	case strings.HasSuffix(host, "lulustream.com") && !strings.Contains(p, "/dl/"):
		return true
	case host == "voe.sx" && !strings.Contains(p, "/dl/"):
		return true
	default:
		return false
	}
}

func isExpectedMarkupOrTextExt(fileName string) bool {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(fileName)))
	switch ext {
	case ".html", ".htm", ".xhtml", ".mhtml", ".svg", ".xml":
		return true
	default:
		return false
	}
}

func isExpectedStructuredTextExt(fileName string) bool {
	ext := strings.ToLower(filepath.Ext(strings.TrimSpace(fileName)))
	switch ext {
	case ".json", ".xml", ".txt", ".log", ".csv", ".yaml", ".yml", ".toml", ".html", ".htm", ".svg":
		return true
	default:
		return false
	}
}

type peekedReadCloser struct {
	reader io.Reader
	closer io.Closer
}

func (p *peekedReadCloser) Read(b []byte) (int, error) {
	return p.reader.Read(b)
}

func (p *peekedReadCloser) Close() error {
	return p.closer.Close()
}

// validateDownloadResponse verifies that an HTTP response contains real file bytes rather than
// an HTTP error status, HTML login/captcha/watch page, or JSON/XML API error payload.
// On success, it returns a lossless io.ReadCloser that replays any peeked header bytes.
func validateDownloadResponse(resp *http.Response, fileName, hostLabel string) (io.ReadCloser, error) {
	if resp == nil || resp.Body == nil {
		return nil, fmt.Errorf("%s download failed: empty HTTP response", hostLabel)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		errBody, _ := io.ReadAll(io.LimitReader(resp.Body, 2048))
		resp.Body.Close()
		snippet := strings.TrimSpace(string(errBody))
		if len(snippet) > 300 {
			snippet = snippet[:300] + "..."
		}
		return nil, fmt.Errorf("%s download failed (HTTP %d): %s", hostLabel, resp.StatusCode, snippet)
	}

	ct := strings.ToLower(strings.TrimSpace(resp.Header.Get("Content-Type")))
	if semi := strings.Index(ct, ";"); semi >= 0 {
		ct = strings.TrimSpace(ct[:semi])
	}

	// Reject obvious HTML/XHTML responses when copying a non-HTML file (e.g., .mp4, .mkv, .zip).
	if !isExpectedMarkupOrTextExt(fileName) && (ct == "text/html" || ct == "application/xhtml+xml") {
		resp.Body.Close()
		return nil, fmt.Errorf("%w: %s returned %s instead of %q (host may not allow direct download/copy)",
			ErrHTMLOrErrorPayload, hostLabel, ct, fileName)
	}

	// Peek up to 512 bytes to detect HTML error/challenge pages or small JSON/XML error bodies
	// even when a host mislabels Content-Type as application/octet-stream or omits it.
	peekBuf := make([]byte, 512)
	n, readErr := io.ReadFull(resp.Body, peekBuf)
	if readErr != nil && readErr != io.EOF && readErr != io.ErrUnexpectedEOF {
		resp.Body.Close()
		return nil, fmt.Errorf("%s download read error: %w", hostLabel, readErr)
	}
	peeked := peekBuf[:n]
	if len(peeked) == 0 {
		resp.Body.Close()
		return nil, fmt.Errorf("%w from %s", ErrDownloadedFileEmpty, hostLabel)
	}

	trimmedLower := strings.ToLower(strings.TrimSpace(string(peeked)))
	if !isExpectedMarkupOrTextExt(fileName) {
		if strings.HasPrefix(trimmedLower, "<!doctype html") ||
			strings.HasPrefix(trimmedLower, "<html") ||
			strings.HasPrefix(trimmedLower, "<head") ||
			strings.HasPrefix(trimmedLower, "<body") ||
			strings.HasPrefix(trimmedLower, "<script") ||
			(strings.HasPrefix(trimmedLower, "<?xml") && strings.Contains(trimmedLower, "<error")) {
			resp.Body.Close()
			return nil, fmt.Errorf("%w: %s returned an HTML/XML page instead of %q (host may block direct downloads)",
				ErrHTMLOrErrorPayload, hostLabel, fileName)
		}
	}

	if !isExpectedStructuredTextExt(fileName) && (ct == "application/json" || ct == "text/xml" || ct == "application/xml") {
		// Small JSON/XML responses on binary files are almost always API error payloads returned with HTTP 200.
		if resp.ContentLength >= 0 && resp.ContentLength < 64*1024 {
			if strings.Contains(trimmedLower, `"error"`) ||
				strings.Contains(trimmedLower, `"status"`) ||
				strings.Contains(trimmedLower, `"msg"`) ||
				strings.Contains(trimmedLower, `<error`) {
				resp.Body.Close()
				return nil, fmt.Errorf("%w: %s returned API %s payload instead of %q: %s",
					ErrHTMLOrErrorPayload, hostLabel, ct, fileName, strings.TrimSpace(string(peeked)))
			}
		}
	}

	return &peekedReadCloser{
		reader: io.MultiReader(bytes.NewReader(peeked), resp.Body),
		closer: resp.Body,
	}, nil
}

// resolveStreamtapeDirectDownloadURL resolves a genuine direct media URL via Streamtape's dlticket + dl API.
func resolveStreamtapeDirectDownloadURL(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest) (string, error) {
	login := strings.TrimSpace(cfg.Username)
	key := strings.TrimSpace(cfg.APIKey)
	if key == "" {
		key = strings.TrimSpace(cfg.Pass)
	}
	if login == "" || key == "" {
		return "", fmt.Errorf("%w: streamtape login and API key are required to download file", ErrHostDownloadNotSupported)
	}

	ticketResp, err := requests.Get("https://api.streamtape.com/file/dlticket", requests.Params{
		Params: map[string]string{
			"file":  req.FileID,
			"login": login,
			"key":   key,
		},
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[CrossHostCopy] resolveStreamtapeDirectDownloadURL: dlticket failed: %v", err)
		return "", fmt.Errorf("%w: streamtape dlticket failed: %v", ErrHostDownloadNotSupported, err)
	}
	var tData struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
		Result struct {
			Ticket   string `json:"ticket"`
			WaitTime int    `json:"wait_time"`
		} `json:"result"`
	}
	if err := ticketResp.JSON(&tData); err != nil || tData.Status != 200 || tData.Result.Ticket == "" {
		msg := strings.TrimSpace(tData.Msg)
		if msg == "" {
			msg = "host refused download ticket (download may be disabled or captcha-protected)"
		}
		return "", fmt.Errorf("%w: streamtape dlticket error (%d): %s", ErrHostDownloadNotSupported, tData.Status, msg)
	}
	if tData.Result.WaitTime > 0 && tData.Result.WaitTime <= 15 {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-time.After(time.Duration(tData.Result.WaitTime) * time.Second):
		}
	}

	dlResp, err := requests.Get("https://api.streamtape.com/file/dl", requests.Params{
		Params: map[string]string{
			"file":   req.FileID,
			"ticket": tData.Result.Ticket,
		},
		Timeout: 20 * time.Second,
	})
	if err != nil {
		logger.Errorf("[CrossHostCopy] resolveStreamtapeDirectDownloadURL: dl failed: %v", err)
		return "", fmt.Errorf("%w: streamtape dl failed: %v", ErrHostDownloadNotSupported, err)
	}
	var dlData struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
		Result struct {
			URL string `json:"url"`
		} `json:"result"`
	}
	if err := dlResp.JSON(&dlData); err != nil || dlData.Status != 200 || strings.TrimSpace(dlData.Result.URL) == "" {
		msg := strings.TrimSpace(dlData.Msg)
		if msg == "" {
			msg = "no direct download URL returned"
		}
		return "", fmt.Errorf("%w: streamtape dl error (%d): %s", ErrHostDownloadNotSupported, dlData.Status, msg)
	}
	return strings.TrimSpace(dlData.Result.URL), nil
}

// resolvePikPakDirectDownloadURL resolves a direct media download URL from PikPak's Drive API.
// Never falls back to mypikpak.com HTML viewer pages.
func resolvePikPakDirectDownloadURL(ctx context.Context, cfg *host_regiester.UploadConfig, req CopyFileRequest) (string, string, error) {
	mgr := host_regiester.NewPikPakManager(*cfg)
	ua := mgr.UserAgent()
	tok, capTok, err := mgr.GetAccessToken(ctx)
	if err == nil && tok != "" {
		fileAPI := fmt.Sprintf("https://api-drive.mypikpak.com/drive/v1/files/%s", url.PathEscape(req.FileID))
		httpReq, reqErr := http.NewRequestWithContext(ctx, http.MethodGet, fileAPI, nil)
		if reqErr == nil {
			httpReq.Header.Set("Authorization", "Bearer "+tok)
			httpReq.Header.Set("User-Agent", ua)
			httpReq.Header.Set("X-Device-Id", mgr.DeviceID())
			if capTok != "" {
				httpReq.Header.Set("X-Captcha-Token", capTok)
			}
			if resp, doErr := mgr.Client.Do(httpReq); doErr == nil {
				b, _ := io.ReadAll(resp.Body)
				resp.Body.Close()
				if resp.StatusCode >= 200 && resp.StatusCode < 300 {
					var fInfo struct {
						WebContentLink string `json:"web_content_link"`
						Links          map[string]struct {
							URL string `json:"url"`
						} `json:"links"`
					}
					if json.Unmarshal(b, &fInfo) == nil {
						dlLink := strings.TrimSpace(fInfo.WebContentLink)
						if dlLink == "" {
							for _, l := range fInfo.Links {
								if strings.TrimSpace(l.URL) != "" {
									dlLink = strings.TrimSpace(l.URL)
									break
								}
							}
						}
						if dlLink != "" && !isWebViewerURL(dlLink) {
							return dlLink, ua, nil
						}
					}
				}
			}
		}
	}

	if (strings.HasPrefix(req.DownloadURL, "http://") || strings.HasPrefix(req.DownloadURL, "https://")) && !isWebViewerURL(req.DownloadURL) {
		return req.DownloadURL, ua, nil
	}
	return "", ua, fmt.Errorf("%w: %s did not return a direct downloadable media URL for file %s",
		ErrHostDownloadNotSupported, req.SrcHostname, req.FileID)
}
