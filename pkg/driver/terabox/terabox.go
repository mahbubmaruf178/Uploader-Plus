package terabox

import (
	"bytes"
	"context"
	"crypto/md5"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

const (
	teraboxBaseURL   = "https://www.terabox.com"
	teraboxUploadURL = "https://c-jp.terabox.com/rest/2.0/pcs/superfile2"
	teraboxAppID     = "250528"
	teraboxUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)

type TeraboxFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
	Path  string `json:"path"`
}

type TeraboxFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Linkid      string `json:"linkid"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	Path        string `json:"path"`
	DownloadURL string `json:"download_url"`
	SingleImg   string `json:"single_img"`
	Uploaded    string `json:"uploaded"`
	FldID       string `json:"fld_id"`
}

type TeraboxListResult struct {
	Folders []TeraboxFolder `json:"folders"`
	Files   []TeraboxFile   `json:"files"`
}

type TeraboxListResponse struct {
	Msg    string            `json:"msg"`
	Status int               `json:"status"`
	Result TeraboxListResult `json:"result"`
}

type teraboxTokens struct {
	jsToken   string
	bdsToken  string
	expiresAt time.Time
}

var (
	teraboxTokenCache   = make(map[string]teraboxTokens)
	teraboxTokenCacheMu sync.Mutex
	jsTokenRegex        = regexp.MustCompile(`fn\(["']([0-9A-Fa-f]{32,})["']\)`)
	jsTokenEncodedRegex = regexp.MustCompile(`(?i)fn%28%22([0-9A-Fa-f]{32,})%22%29`)
	jsTokenWindowRegex  = regexp.MustCompile(`window\.jsToken\s*=\s*["']([0-9A-Fa-f]{32,})["']`)
	cookieJSTokenRegex  = regexp.MustCompile(`(?i)(?:^|;\s*)jsToken=([0-9A-Fa-f]{32,})`)
	cookieCsrfRegex     = regexp.MustCompile(`(?i)(?:^|;\s*)csrfToken=([^;\s]+)`)
)

func extractJSTokenFromHTML(raw string) string {
	if m := jsTokenEncodedRegex.FindStringSubmatch(raw); len(m) > 1 {
		return m[1]
	}
	if m := jsTokenRegex.FindStringSubmatch(raw); len(m) > 1 {
		return m[1]
	}
	if m := jsTokenWindowRegex.FindStringSubmatch(raw); len(m) > 1 {
		return m[1]
	}
	if unescaped, err := url.QueryUnescape(raw); err == nil {
		if m := jsTokenRegex.FindStringSubmatch(unescaped); len(m) > 1 {
			return m[1]
		}
		if m := jsTokenWindowRegex.FindStringSubmatch(unescaped); len(m) > 1 {
			return m[1]
		}
	}
	return ""
}

// TeraboxManager implements domain.HostFileManager modeled after AList drivers/terabox.
type TeraboxManager struct {
	Config config.UploadConfig
	Client *http.Client
}

// NewTeraboxManager creates a new TeraBox driver instance.
func NewTeraboxManager(cfg config.UploadConfig) *TeraboxManager {
	return &TeraboxManager{
		Config: cfg,
		Client: &http.Client{Timeout: 0},
	}
}

func (t *TeraboxManager) resolveCookie() (string, error) {
	c := strings.TrimSpace(t.Config.Cookie)
	if c == "" {
		c = strings.TrimSpace(t.Config.APIKey)
	}
	if c == "" {
		c = strings.TrimSpace(t.Config.Pass)
	}
	if c == "" {
		return "", fmt.Errorf("terabox requires a Cookie (e.g. ndus=...) in cookie or api_key")
	}
	if !strings.Contains(c, "=") {
		c = "ndus=" + c
	}
	return c, nil
}

func (t *TeraboxManager) resolveDirPath(folderID string) string {
	f := strings.TrimSpace(folderID)
	if f == "" || f == "0" || f == "root" {
		root := strings.TrimSpace(t.Config.RootFolderID)
		if root != "" && root != "0" && root != "root" {
			if !strings.HasPrefix(root, "/") {
				root = "/" + root
			}
			return root
		}
		return "/"
	}
	if !strings.HasPrefix(f, "/") {
		f = "/" + f
	}
	return f
}

func (t *TeraboxManager) invalidateTokens() {
	cookie, err := t.resolveCookie()
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.invalidateTokens: t.resolveCookie failed: %v", err)
		return
	}
	teraboxTokenCacheMu.Lock()
	delete(teraboxTokenCache, cookie)
	teraboxTokenCacheMu.Unlock()
}

func (t *TeraboxManager) applyHeaders(req *http.Request, cookie string) {
	req.Header.Set("Cookie", cookie)
	req.Header.Set("User-Agent", teraboxUserAgent)
	req.Header.Set("Referer", teraboxBaseURL+"/main?category=all")
	req.Header.Set("Origin", teraboxBaseURL)
	req.Header.Set("Accept", "application/json, text/plain, */*")
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")
	req.Header.Set("X-Requested-With", "XMLHttpRequest")
	if m := cookieCsrfRegex.FindStringSubmatch(cookie); len(m) > 1 {
		req.Header.Set("X-Csrf-Token", m[1])
	}
}

func (t *TeraboxManager) getTokens(ctx context.Context) (string, string, error) {
	cookie, err := t.resolveCookie()
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.getTokens: t.resolveCookie failed: %v", err)
		return "", "", err
	}

	teraboxTokenCacheMu.Lock()
	if cached, ok := teraboxTokenCache[cookie]; ok && cached.jsToken != "" && time.Now().Before(cached.expiresAt) {
		teraboxTokenCacheMu.Unlock()
		return cached.jsToken, cached.bdsToken, nil
	}
	teraboxTokenCacheMu.Unlock()

	httpClient := &http.Client{Timeout: 25 * time.Second}
	jsToken := ""
	bdsToken := ""

	// Check if user provided an explicit jsToken in RefreshToken or inside the Cookie string
	if tok := strings.TrimSpace(t.Config.RefreshToken); len(tok) >= 32 && !strings.Contains(tok, " ") {
		jsToken = tok
	} else if m := cookieJSTokenRegex.FindStringSubmatch(cookie); len(m) > 1 {
		jsToken = m[1]
	}

	// 1. Fetch jsToken from TeraBox web pages (/main, /home, /main?category=all)
	candidatePages := []string{
		teraboxBaseURL + "/main?category=all",
		teraboxBaseURL + "/main",
		teraboxBaseURL + "/home",
		"https://www.1024tera.com/main",
	}
	for _, pageURL := range candidatePages {
		if jsToken != "" {
			break
		}
		req, reqErr := http.NewRequestWithContext(ctx, http.MethodGet, pageURL, nil)
		if reqErr != nil {
			logger.Errorf("[TeraBox] TeraboxManager.getTokens: http.NewRequestWithContext failed: %v", reqErr)
			continue
		}
		req.Header.Set("Cookie", cookie)
		req.Header.Set("User-Agent", teraboxUserAgent)
		req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
		req.Header.Set("Accept-Language", "en-US,en;q=0.9")
		req.Header.Set("Referer", teraboxBaseURL+"/")
		if resp, rErr := httpClient.Do(req); rErr == nil {
			body, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			if extracted := extractJSTokenFromHTML(string(body)); extracted != "" {
				jsToken = extracted
				break
			}
		}
	}

	// 2. Fetch bdstoken from /api/gettemplatevariable
	tplParams := url.Values{}
	tplParams.Set("app_id", teraboxAppID)
	tplParams.Set("web", "1")
	tplParams.Set("channel", "dubox")
	tplParams.Set("clienttype", "0")
	tplParams.Set("fields", `["bdstoken"]`)
	if jsToken != "" {
		tplParams.Set("jsToken", jsToken)
	}
	tplURL := teraboxBaseURL + "/api/gettemplatevariable?" + tplParams.Encode()
	req2, err := http.NewRequestWithContext(ctx, http.MethodGet, tplURL, nil)
	if err == nil {
		t.applyHeaders(req2, cookie)
		if resp2, rErr := httpClient.Do(req2); rErr == nil {
			body2, _ := io.ReadAll(resp2.Body)
			resp2.Body.Close()
			var parsed struct {
				Errno  int `json:"errno"`
				Result struct {
					Bdstoken string `json:"bdstoken"`
				} `json:"result"`
			}
			if json.Unmarshal(body2, &parsed) == nil {
				bdsToken = parsed.Result.Bdstoken
			}
		}
	}

	if jsToken != "" {
		teraboxTokenCacheMu.Lock()
		teraboxTokenCache[cookie] = teraboxTokens{
			jsToken:   jsToken,
			bdsToken:  bdsToken,
			expiresAt: time.Now().Add(20 * time.Minute),
		}
		teraboxTokenCacheMu.Unlock()
	}

	return jsToken, bdsToken, nil
}

// GetTeraboxFiles lists folders and files inside folderID (directory path) on TeraBox (AList style).
func GetTeraboxFiles(cfg config.UploadConfig, folderID string, noCache ...bool) (*TeraboxListResponse, error) {
	mgr := NewTeraboxManager(cfg)
	return cache.CachedHostList("terabox", &mgr.Config, mgr.resolveDirPath(folderID), noCache, func() (*TeraboxListResponse, error) {
		return mgr.ListFolder(context.Background(), folderID)
	})
}

type teraboxRawListItem struct {
	FsID           uint64            `json:"fs_id"`
	Path           string            `json:"path"`
	ServerFilename string            `json:"server_filename"`
	Size           int64             `json:"size"`
	Isdir          int               `json:"isdir"`
	ServerMtime    int64             `json:"server_mtime"`
	Dlink          string            `json:"dlink"`
	Thumbs         map[string]string `json:"thumbs"`
}

type teraboxRawListResponse struct {
	Errno int                  `json:"errno"`
	List  []teraboxRawListItem `json:"list"`
}

func (t *TeraboxManager) ListFolder(ctx context.Context, folderID string) (*TeraboxListResponse, error) {
	cookie, err := t.resolveCookie()
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.ListFolder: t.resolveCookie failed: %v", err)
		return nil, err
	}
	dirPath := t.resolveDirPath(folderID)
	apiURL := t.buildListFolderURL(ctx, dirPath)
	body, statusCode, err := t.doListFolderRequest(ctx, cookie, apiURL)
	if err != nil {
		return nil, err
	}
	raw, err := parseTeraboxListResponse(apiURL, statusCode, body)
	if err != nil {
		return nil, err
	}
	out := buildTeraboxListResponse(dirPath, raw.List)
	logger.Infof("[TeraBox] Listed dir=%s: Folders=%d Files=%d", dirPath, len(out.Result.Folders), len(out.Result.Files))
	return out, nil
}

func (t *TeraboxManager) buildListFolderURL(ctx context.Context, dirPath string) string {
	jsToken, bdsToken, _ := t.getTokens(ctx)
	params := url.Values{}
	params.Set("app_id", teraboxAppID)
	params.Set("web", "1")
	params.Set("channel", "dubox")
	params.Set("clienttype", "0")
	params.Set("dir", dirPath)
	params.Set("num", "1000")
	params.Set("page", "1")
	params.Set("order", "time")
	params.Set("desc", "1")
	if jsToken != "" {
		params.Set("jsToken", jsToken)
	}
	if bdsToken != "" {
		params.Set("bdstoken", bdsToken)
	}
	return teraboxBaseURL + "/api/list?" + params.Encode()
}

func (t *TeraboxManager) doListFolderRequest(ctx context.Context, cookie, apiURL string) ([]byte, int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.ListFolder: http.NewRequestWithContext failed: %v", err)
		return nil, 0, err
	}
	t.applyHeaders(req, cookie)
	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.ListFolder: httpClient.Do failed: %v", err)
		return nil, 0, fmt.Errorf("terabox list failed: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.StatusCode, fmt.Errorf("terabox http error (%d): %s", resp.StatusCode, string(body))
	}
	return body, resp.StatusCode, nil
}

func parseTeraboxListResponse(apiURL string, statusCode int, body []byte) (*teraboxRawListResponse, error) {
	var raw teraboxRawListResponse
	if err := json.Unmarshal(body, &raw); err != nil {
		logger.AuditAPIError("terabox", apiURL, statusCode, body, err)
		return nil, fmt.Errorf("terabox parse error: %w", err)
	}
	if raw.Errno != 0 {
		logger.AuditAPIError("terabox", apiURL, statusCode, body, fmt.Errorf("errno=%d", raw.Errno))
		return nil, fmt.Errorf("terabox api error (errno=%d): verify your Cookie (ndus)", raw.Errno)
	}
	return &raw, nil
}

func buildTeraboxListResponse(dirPath string, items []teraboxRawListItem) *TeraboxListResponse {
	out := &TeraboxListResponse{
		Msg:    "OK",
		Status: 200,
		Result: TeraboxListResult{
			Folders: make([]TeraboxFolder, 0),
			Files:   make([]TeraboxFile, 0),
		},
	}
	for _, item := range items {
		if item.Isdir == 1 {
			out.Result.Folders = append(out.Result.Folders, TeraboxFolder{
				ID:    item.Path,
				FldID: item.Path,
				Name:  item.ServerFilename,
				Code:  item.Path,
				Path:  item.Path,
			})
			continue
		}
		out.Result.Files = append(out.Result.Files, toTeraboxFile(dirPath, item))
	}
	return out
}

func teraboxThumbnail(thumbs map[string]string) string {
	for _, key := range []string{"url3", "url2", "url1"} {
		if v := thumbs[key]; v != "" {
			return v
		}
	}
	return ""
}

func toTeraboxFile(dirPath string, item teraboxRawListItem) TeraboxFile {
	dlURL := item.Dlink
	if dlURL == "" {
		dlURL = fmt.Sprintf("%s/main?category=all&path=%s", teraboxBaseURL, url.QueryEscape(dirPath))
	}
	uploadedStr := ""
	if item.ServerMtime > 0 {
		uploadedStr = time.Unix(item.ServerMtime, 0).Format("2006-01-02 15:04:05")
	}
	return TeraboxFile{
		ID:          item.Path,
		FileCode:    item.Path,
		Linkid:      fmt.Sprintf("%d", item.FsID),
		Name:        item.ServerFilename,
		Title:       item.ServerFilename,
		Size:        item.Size,
		Path:        item.Path,
		DownloadURL: dlURL,
		SingleImg:   teraboxThumbnail(item.Thumbs),
		Uploaded:    uploadedStr,
		FldID:       dirPath,
	}
}

func (t *TeraboxManager) GetFiles(folderID string) (any, error) {
	resp, err := t.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.GetFiles: t.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), "", false), nil
}

func (t *TeraboxManager) GetFolders(folderID string) (any, error) {
	resp, err := t.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.GetFolders: t.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

func (t *TeraboxManager) CreateFolder(parentID string, name string) error {
	if strings.TrimSpace(name) == "" {
		return fmt.Errorf("folder name is required")
	}
	ctx := context.Background()
	cookie, err := t.resolveCookie()
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.CreateFolder: t.resolveCookie failed: %v", err)
		return err
	}
	jsToken, bdsToken, _ := t.getTokens(ctx)

	parentDir := t.resolveDirPath(parentID)
	targetPath := path.Join(parentDir, strings.TrimSpace(name))

	params := url.Values{}
	params.Set("a", "commit")
	params.Set("app_id", teraboxAppID)
	params.Set("web", "1")
	params.Set("channel", "dubox")
	params.Set("clienttype", "0")
	if jsToken != "" {
		params.Set("jsToken", jsToken)
	}
	if bdsToken != "" {
		params.Set("bdstoken", bdsToken)
	}

	form := url.Values{}
	form.Set("path", targetPath)
	form.Set("isdir", "1")
	form.Set("block_list", "[]")

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, teraboxBaseURL+"/api/create?"+params.Encode(), strings.NewReader(form.Encode()))
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.CreateFolder: http.NewRequestWithContext failed: %v", err)
		return err
	}
	t.applyHeaders(req, cookie)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.CreateFolder: httpClient.Do failed: %v", err)
		return fmt.Errorf("terabox create folder failed: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var res struct {
		Errno int `json:"errno"`
	}
	if err := json.Unmarshal(body, &res); err == nil && res.Errno != 0 {
		return fmt.Errorf("terabox create folder error (errno=%d): %s", res.Errno, string(body))
	}
	return nil
}

func (t *TeraboxManager) fileManagerOp(opera string, fileListJSON string) error {
	ctx := context.Background()
	cookie, err := t.resolveCookie()
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.fileManagerOp: t.resolveCookie failed: %v", err)
		return err
	}
	jsToken, bdsToken, _ := t.getTokens(ctx)

	params := url.Values{}
	params.Set("opera", opera)
	params.Set("async", "2")
	params.Set("onnest", "fail")
	params.Set("app_id", teraboxAppID)
	params.Set("web", "1")
	params.Set("channel", "dubox")
	params.Set("clienttype", "0")
	if jsToken != "" {
		params.Set("jsToken", jsToken)
	}
	if bdsToken != "" {
		params.Set("bdstoken", bdsToken)
	}

	form := url.Values{}
	form.Set("filelist", fileListJSON)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, teraboxBaseURL+"/api/filemanager?"+params.Encode(), strings.NewReader(form.Encode()))
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.fileManagerOp: http.NewRequestWithContext failed: %v", err)
		return err
	}
	t.applyHeaders(req, cookie)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")

	httpClient := &http.Client{Timeout: 30 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.fileManagerOp: httpClient.Do failed: %v", err)
		return fmt.Errorf("terabox %s failed: %w", opera, err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var res struct {
		Errno int `json:"errno"`
	}
	if err := json.Unmarshal(body, &res); err == nil && res.Errno != 0 {
		return fmt.Errorf("terabox %s error (errno=%d): %s", opera, res.Errno, string(body))
	}
	return nil
}

func (t *TeraboxManager) DeleteFile(fileID string) error {
	p := strings.TrimSpace(fileID)
	if p == "" {
		return fmt.Errorf("file path is required")
	}
	if !strings.HasPrefix(p, "/") {
		p = "/" + p
	}
	listBytes, _ := json.Marshal([]string{p})
	return t.fileManagerOp("delete", string(listBytes))
}

func (t *TeraboxManager) DeleteFolder(folderID string) error {
	return t.DeleteFile(folderID)
}

func (t *TeraboxManager) RenameFile(fileID string, newName string) error {
	p := strings.TrimSpace(fileID)
	if p == "" || strings.TrimSpace(newName) == "" {
		return fmt.Errorf("fileID and newName are required")
	}
	if !strings.HasPrefix(p, "/") {
		p = "/" + p
	}
	listBytes, _ := json.Marshal([]map[string]string{
		{
			"path":    p,
			"newname": strings.TrimSpace(newName),
		},
	})
	return t.fileManagerOp("rename", string(listBytes))
}

func (t *TeraboxManager) RenameFolder(folderID string, newName string) error {
	return t.RenameFile(folderID, newName)
}

func (t *TeraboxManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("terabox_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return t.UploadFileFromFile(tmpFile, "", nil)
}

func (t *TeraboxManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return t.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

const teraboxChunkSize int64 = 16 * 1024 * 1024 // 16 MB PCS superfile2 slice size

func (t *TeraboxManager) locateUploadEndpoint(ctx context.Context, cookie, remotePath string) string {
	params := url.Values{}
	params.Set("method", "locateupload")
	params.Set("app_id", teraboxAppID)
	params.Set("channel", "dubox")
	params.Set("clienttype", "0")
	params.Set("web", "1")
	params.Set("path", remotePath)
	params.Set("upload_version", "2.0")

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, teraboxBaseURL+"/rest/2.0/pcs/file?"+params.Encode(), nil)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.locateUploadEndpoint: http.NewRequestWithContext failed: %v", err)
		return teraboxUploadURL
	}
	t.applyHeaders(req, cookie)

	httpClient := &http.Client{Timeout: 15 * time.Second}
	resp, err := httpClient.Do(req)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.locateUploadEndpoint: httpClient.Do failed: %v", err)
		return teraboxUploadURL
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var loc struct {
		Host    string `json:"host"`
		Servers []struct {
			Server string `json:"server"`
		} `json:"servers"`
	}
	if err := json.Unmarshal(body, &loc); err == nil {
		for _, srv := range loc.Servers {
			s := strings.TrimSpace(srv.Server)
			if strings.HasPrefix(s, "https://") || strings.HasPrefix(s, "http://") {
				return strings.TrimRight(s, "/") + "/rest/2.0/pcs/superfile2"
			}
		}
		if loc.Host != "" {
			h := strings.TrimSpace(loc.Host)
			if !strings.HasPrefix(h, "http") {
				h = "https://" + h
			}
			return strings.TrimRight(h, "/") + "/rest/2.0/pcs/superfile2"
		}
	}
	return teraboxUploadURL
}

type teraboxPrecreateResult struct {
	Errno      int    `json:"errno"`
	Errmsg     string `json:"errmsg"`
	UploadID   string `json:"uploadid"`
	ReturnType int    `json:"return_type"`
}

// UploadFileFromFileWithContext uploads a file to TeraBox using PCS precreate -> superfile2 -> create (AList style).
func (t *TeraboxManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	defer file.Close()

	stat, err := file.Stat()
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: file.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)

	cookie, err := t.resolveCookie()
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: t.resolveCookie failed: %v", err)
		return nil, err
	}

	dirPath := t.resolveDirPath(folderID)
	remotePath := path.Join(dirPath, fileName)

	chunkMD5s, err := computeTeraboxChunkMD5s(file, fileSize)
	if err != nil {
		return nil, err
	}
	blockListJSON, _ := json.Marshal(chunkMD5s)

	preRes, preParams, err := t.precreateUpload(ctx, cookie, remotePath, fileSize, blockListJSON)
	if err != nil {
		return nil, err
	}

	// If ReturnType == 2, TeraBox completed instant rapid-upload deduplication
	if preRes.ReturnType == 2 {
		if progressFn != nil {
			progressFn(fileSize, fileSize, 0, 100.0)
		}
		return buildTeraboxUploadResult(dirPath, remotePath, fileName), nil
	}

	uploadEndpoint := t.locateUploadEndpoint(ctx, cookie, remotePath)
	committedMD5s, err := t.uploadChunksSuperfile2(ctx, file, fileSize, remotePath, preRes.UploadID, cookie, uploadEndpoint, chunkMD5s, progressFn)
	if err != nil {
		return nil, err
	}

	fsID, err := t.commitTeraboxCreate(ctx, cookie, remotePath, preRes.UploadID, fileSize, committedMD5s, preParams)
	if err != nil {
		return nil, err
	}

	logger.Infof("[TeraBox] Upload completed: %s (Path=%s, FsID=%d)", fileName, remotePath, fsID)
	return buildTeraboxUploadResult(dirPath, remotePath, fileName), nil
}

func buildTeraboxUploadResult(dirPath, remotePath, fileName string) map[string]any {
	viewURL := fmt.Sprintf("%s/main?category=all&path=%s", teraboxBaseURL, url.QueryEscape(dirPath))
	return map[string]any{
		"status":   200,
		"filecode": remotePath,
		"filename": fileName,
		"url":      viewURL,
	}
}

func computeTeraboxChunkMD5s(file *os.File, fileSize int64) ([]string, error) {
	if fileSize == 0 {
		emptySum := md5.Sum(nil)
		_, _ = file.Seek(0, io.SeekStart)
		return []string{hex.EncodeToString(emptySum[:])}, nil
	}

	var chunkMD5s []string
	buf := make([]byte, 256*1024)
	for offset := int64(0); offset < fileSize; offset += teraboxChunkSize {
		limit := teraboxChunkSize
		if offset+limit > fileSize {
			limit = fileSize - offset
		}
		hasher := md5.New()
		if _, cErr := io.CopyBuffer(hasher, io.NewSectionReader(file, offset, limit), buf); cErr != nil {
			logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: io.CopyBuffer failed: %v", cErr)
			return nil, fmt.Errorf("failed computing chunk MD5: %w", cErr)
		}
		chunkMD5s = append(chunkMD5s, hex.EncodeToString(hasher.Sum(nil)))
	}
	_, _ = file.Seek(0, io.SeekStart)
	return chunkMD5s, nil
}

func (t *TeraboxManager) precreateUpload(ctx context.Context, cookie, remotePath string, fileSize int64, blockListJSON []byte) (teraboxPrecreateResult, url.Values, error) {
	var preRes teraboxPrecreateResult
	var preBody []byte
	var preParams url.Values

	for attempt := 0; attempt < 2; attempt++ {
		if attempt > 0 {
			t.invalidateTokens()
		}
		var err error
		preRes, preBody, preParams, err = t.precreateAttempt(ctx, cookie, remotePath, fileSize, blockListJSON)
		if err != nil {
			return teraboxPrecreateResult{}, nil, err
		}
		if preRes.Errno == 0 {
			return preRes, preParams, nil
		}
	}

	if preRes.Errno == 4000023 {
		return teraboxPrecreateResult{}, nil, fmt.Errorf("terabox precreate error (errno=4000023 need verify): jsToken/session verification required — please refresh your TeraBox Cookie (or add jsToken in Access Token) from an active browser session: %s", string(preBody))
	}
	return teraboxPrecreateResult{}, nil, fmt.Errorf("terabox precreate error (errno=%d): %s", preRes.Errno, string(preBody))
}

func (t *TeraboxManager) precreateAttempt(ctx context.Context, cookie, remotePath string, fileSize int64, blockListJSON []byte) (teraboxPrecreateResult, []byte, url.Values, error) {
	jsToken, bdsToken, _ := t.getTokens(ctx)

	preParams := url.Values{}
	preParams.Set("app_id", teraboxAppID)
	preParams.Set("web", "1")
	preParams.Set("channel", "dubox")
	preParams.Set("clienttype", "0")
	if jsToken != "" {
		preParams.Set("jsToken", jsToken)
	}
	if bdsToken != "" {
		preParams.Set("bdstoken", bdsToken)
	}

	preForm := url.Values{}
	preForm.Set("path", remotePath)
	preForm.Set("size", fmt.Sprintf("%d", fileSize))
	preForm.Set("isdir", "0")
	preForm.Set("autoinit", "1")
	preForm.Set("rtype", "3")
	preForm.Set("block_list", string(blockListJSON))

	preReq, reqErr := http.NewRequestWithContext(ctx, http.MethodPost, teraboxBaseURL+"/api/precreate?"+preParams.Encode(), strings.NewReader(preForm.Encode()))
	if reqErr != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", reqErr)
		return teraboxPrecreateResult{}, nil, nil, reqErr
	}
	t.applyHeaders(preReq, cookie)
	preReq.Header.Set("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")

	preResp, doErr := t.Client.Do(preReq)
	if doErr != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: t.Client.Do failed: %v", doErr)
		return teraboxPrecreateResult{}, nil, nil, fmt.Errorf("terabox precreate failed: %w", doErr)
	}
	preBody, _ := io.ReadAll(preResp.Body)
	preResp.Body.Close()

	var preRes teraboxPrecreateResult
	if uErr := json.Unmarshal(preBody, &preRes); uErr != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: json.Unmarshal failed: %v", uErr)
		return teraboxPrecreateResult{}, nil, nil, fmt.Errorf("terabox precreate parse error: %w", uErr)
	}
	return preRes, preBody, preParams, nil
}

func (t *TeraboxManager) uploadChunksSuperfile2(
	ctx context.Context,
	file *os.File,
	fileSize int64,
	remotePath, uploadID, cookie, uploadEndpoint string,
	chunkMD5s []string,
	progressFn config.HostUploadProgressFunc,
) ([]string, error) {
	startTime := time.Now()
	var totalUploadedBeforeChunk int64
	committedMD5s := make([]string, len(chunkMD5s))

	for idx, expectedMD5 := range chunkMD5s {
		offset := int64(idx) * teraboxChunkSize
		chunkLen := teraboxChunkSize
		if offset+chunkLen > fileSize {
			chunkLen = fileSize - offset
		}
		if fileSize == 0 {
			chunkLen = 0
		}

		committedMD5, err := t.uploadSingleChunkSuperfile2(
			ctx, file, fileSize, offset, chunkLen, totalUploadedBeforeChunk,
			idx, expectedMD5, remotePath, uploadID, cookie, uploadEndpoint, startTime, progressFn,
		)
		if err != nil {
			return nil, err
		}
		committedMD5s[idx] = committedMD5

		totalUploadedBeforeChunk += chunkLen
		if progressFn != nil && fileSize > 0 {
			elapsed := time.Since(startTime).Seconds()
			spd := 0.0
			if elapsed > 0 {
				spd = float64(totalUploadedBeforeChunk) / elapsed
			}
			progressFn(totalUploadedBeforeChunk, fileSize, spd, (float64(totalUploadedBeforeChunk)/float64(fileSize))*100.0)
		}
	}
	return committedMD5s, nil
}

func (t *TeraboxManager) uploadSingleChunkSuperfile2(
	ctx context.Context,
	file *os.File,
	fileSize, offset, chunkLen, baseUploaded int64,
	idx int,
	expectedMD5, remotePath, uploadID, cookie, uploadEndpoint string,
	startTime time.Time,
	progressFn config.HostUploadProgressFunc,
) (string, error) {
	section := io.NewSectionReader(file, offset, chunkLen)
	var chunkHeaderBuf bytes.Buffer
	chunkMW := multipart.NewWriter(&chunkHeaderBuf)
	_, _ = chunkMW.CreateFormFile("file", "blob")
	chunkHdrSize := chunkHeaderBuf.Len()
	_ = chunkMW.Close()
	chunkBufBytes := chunkHeaderBuf.Bytes()
	chunkBodyReader := io.MultiReader(
		bytes.NewReader(chunkBufBytes[:chunkHdrSize]),
		section,
		bytes.NewReader(chunkBufBytes[chunkHdrSize:]),
	)
	chunkContentLen := int64(len(chunkBufBytes)) + chunkLen

	progressReader := &progress.HostProgressReader{
		HostName:   "TeraBox",
		Reader:     chunkBodyReader,
		Total:      chunkContentLen,
		StartTime:  startTime,
		LastReport: time.Now(),
		ProgressFn: func(chunkRead, _ int64, speed, _ float64) {
			if progressFn == nil {
				return
			}
			overall := baseUploaded + chunkRead
			if overall > fileSize {
				overall = fileSize
			}
			pct := 0.0
			if fileSize > 0 {
				pct = (float64(overall) / float64(fileSize)) * 100.0
			}
			progressFn(overall, fileSize, speed, pct)
		},
	}

	upParams := url.Values{}
	upParams.Set("method", "upload")
	upParams.Set("app_id", teraboxAppID)
	upParams.Set("channel", "dubox")
	upParams.Set("clienttype", "0")
	upParams.Set("web", "1")
	upParams.Set("path", remotePath)
	upParams.Set("uploadid", uploadID)
	upParams.Set("partseq", fmt.Sprintf("%d", idx))

	upReq, reqErr := http.NewRequestWithContext(ctx, http.MethodPost, uploadEndpoint+"?"+upParams.Encode(), progressReader)
	if reqErr != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", reqErr)
		return "", reqErr
	}
	t.applyHeaders(upReq, cookie)
	upReq.Header.Set("Content-Type", chunkMW.FormDataContentType())
	upReq.ContentLength = chunkContentLen

	upResp, doErr := t.Client.Do(upReq)
	if doErr != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: t.Client.Do failed: %v", doErr)
		return "", fmt.Errorf("terabox superfile2 chunk %d upload failed: %w", idx, doErr)
	}
	upBody, _ := io.ReadAll(upResp.Body)
	upResp.Body.Close()

	if upResp.StatusCode < 200 || upResp.StatusCode >= 300 {
		return "", fmt.Errorf("terabox superfile2 chunk %d HTTP %d: %s", idx, upResp.StatusCode, string(upBody))
	}

	var superRes struct {
		Errno     int    `json:"errno"`
		ErrorCode int    `json:"error_code"`
		ErrorMsg  string `json:"error_msg"`
		MD5       string `json:"md5"`
	}
	if err := json.Unmarshal(upBody, &superRes); err != nil {
		return "", fmt.Errorf("terabox superfile2 chunk %d invalid JSON response: %w", idx, err)
	}
	if superRes.ErrorCode != 0 || superRes.Errno != 0 {
		return "", fmt.Errorf("terabox superfile2 chunk %d error: %s", idx, string(upBody))
	}
	if superRes.MD5 != "" {
		return superRes.MD5, nil
	}
	return expectedMD5, nil
}

func (t *TeraboxManager) commitTeraboxCreate(
	ctx context.Context,
	cookie, remotePath, uploadID string,
	fileSize int64,
	committedMD5s []string,
	preParams url.Values,
) (uint64, error) {
	commitBlockJSON, _ := json.Marshal(committedMD5s)
	createForm := url.Values{}
	createForm.Set("path", remotePath)
	createForm.Set("size", fmt.Sprintf("%d", fileSize))
	createForm.Set("isdir", "0")
	createForm.Set("rtype", "3")
	createForm.Set("uploadid", uploadID)
	createForm.Set("block_list", string(commitBlockJSON))

	createReq, err := http.NewRequestWithContext(ctx, http.MethodPost, teraboxBaseURL+"/api/create?"+preParams.Encode(), bytes.NewReader([]byte(createForm.Encode())))
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return 0, err
	}
	t.applyHeaders(createReq, cookie)
	createReq.Header.Set("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")

	createResp, err := t.Client.Do(createReq)
	if err != nil {
		logger.Errorf("[TeraBox] TeraboxManager.UploadFileFromFileWithContext: t.Client.Do failed: %v", err)
		return 0, fmt.Errorf("terabox create commit failed: %w", err)
	}
	createBody, _ := io.ReadAll(createResp.Body)
	createResp.Body.Close()

	if createResp.StatusCode < 200 || createResp.StatusCode >= 300 {
		return 0, fmt.Errorf("terabox create commit HTTP %d: %s", createResp.StatusCode, string(createBody))
	}

	var createRes struct {
		Errno int    `json:"errno"`
		FsID  uint64 `json:"fs_id"`
		Path  string `json:"path"`
	}
	if err := json.Unmarshal(createBody, &createRes); err != nil {
		return 0, fmt.Errorf("terabox create commit invalid JSON response: %w", err)
	}
	if createRes.Errno != 0 {
		return 0, fmt.Errorf("terabox create commit error (errno=%d): %s", createRes.Errno, string(createBody))
	}
	return createRes.FsID, nil
}
