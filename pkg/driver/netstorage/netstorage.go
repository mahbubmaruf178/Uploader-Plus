package netstorage

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

// Constants modeled after https://rclone.org/netstorage/ (github.com/rclone/rclone/backend/netstorage).
const (
	netStorageDefaultScheme = "https"
)

// NetStorageFolder represents a folder entry in Akamai NetStorage.
type NetStorageFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

// NetStorageFile represents a file entry in Akamai NetStorage.
type NetStorageFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	Uploaded    string `json:"uploaded,omitempty"`
	DownloadURL string `json:"download_url,omitempty"`
	FldID       string `json:"fld_id,omitempty"`
}

// NetStorageListResult holds folders and files returned by ListFolder.
type NetStorageListResult struct {
	Folders []NetStorageFolder `json:"folders"`
	Files   []NetStorageFile   `json:"files"`
}

// NetStorageListResponse wraps NetStorageListResult.
type NetStorageListResponse struct {
	Msg    string               `json:"msg"`
	Status int                  `json:"status"`
	Result NetStorageListResult `json:"result"`
}

// NetStorageManager implements domain.HostFileManager for Akamai NetStorage HTTP API.
type NetStorageManager struct {
	Scheme        string
	Host          string // e.g. "<domain>-nsu.akamaihd.net"
	CPCodePath    string // e.g. "<cpcode>" or "<cpcode>/subpath"
	Account       string // Upload Account ID (G2O user)
	Secret        string // G2O Key / Shared Secret
	PublicBaseURL string // Optional public delivery hostname
	Client        *http.Client
}

// NewNetStorageManager creates a NetStorageManager from an UploadConfig.
// Mapping:
// - Host + CPCode: cfg.APIKey or cfg.DeviceID (e.g. "<domain>-nsu.akamaihd.net/<cpcode>")
// - Account:       cfg.Username (or cfg.ClientID)
// - Secret:        cfg.Pass (or cfg.ClientSecret; plain or rclone-obscured)
// - RootFolderID:  cfg.RootFolderID (optional CPCode or subpath override)
// - PublicBaseURL: cfg.ShareID (optional CDN delivery URL)
func NewNetStorageManager(cfg *config.UploadConfig) *NetStorageManager {
	if cfg == nil {
		return &NetStorageManager{
			Scheme: netStorageDefaultScheme,
			Client: &http.Client{Timeout: 0},
		}
	}

	rawHost := strings.TrimSpace(cfg.APIKey)
	if rawHost == "" {
		rawHost = strings.TrimSpace(cfg.DeviceID)
	}
	account := strings.TrimSpace(cfg.Username)
	if account == "" {
		account = strings.TrimSpace(cfg.ClientID)
	}
	secret := strings.TrimSpace(cfg.Pass)
	if secret == "" {
		secret = strings.TrimSpace(cfg.ClientSecret)
	}
	protocol := strings.ToLower(strings.TrimSpace(cfg.TwoFA))
	rootPath := strings.Trim(strings.TrimSpace(cfg.RootFolderID), "/")
	publicURL := strings.TrimRight(strings.TrimSpace(cfg.ShareID), "/")

	// Allow pasting an rclone.conf [netstorage] INI block
	for _, block := range []string{cfg.APIKey, cfg.RefreshToken} {
		if strings.Contains(block, "account") && strings.Contains(block, "secret") {
			for _, line := range strings.Split(block, "\n") {
				line = strings.TrimSpace(line)
				if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, ";") || strings.HasPrefix(line, "[") {
					continue
				}
				parts := strings.SplitN(line, "=", 2)
				if len(parts) != 2 {
					continue
				}
				k := strings.ToLower(strings.TrimSpace(parts[0]))
				v := strings.TrimSpace(parts[1])
				switch k {
				case "host":
					rawHost = v
				case "account":
					if account == "" {
						account = v
					}
				case "secret":
					if secret == "" {
						secret = v
					}
				case "protocol":
					if protocol == "" {
						protocol = strings.ToLower(v)
					}
				}
			}
		}
	}

	if secret != "" {
		secret = revealRcloneSecret(secret)
	}
	scheme, hostDomain, cpPath := parseNetStorageHost(rawHost, protocol)
	if rootPath != "" {
		if cpPath == "" {
			cpPath = rootPath
		} else if !strings.HasPrefix(rootPath, cpPath) {
			cpPath = path.Join(cpPath, rootPath)
		}
	}

	return &NetStorageManager{
		Scheme:        scheme,
		Host:          hostDomain,
		CPCodePath:    strings.Trim(cpPath, "/"),
		Account:       account,
		Secret:        secret,
		PublicBaseURL: publicURL,
		Client:        &http.Client{Timeout: 0},
	}
}

func parseNetStorageHost(rawHost, protocol string) (string, string, string) {
	scheme := netStorageDefaultScheme
	if protocol == "http" || protocol == "https" {
		scheme = protocol
	}
	s := strings.TrimSpace(rawHost)
	if s == "" {
		return scheme, "", ""
	}
	if strings.HasPrefix(s, "http://") {
		scheme = "http"
		s = strings.TrimPrefix(s, "http://")
	} else if strings.HasPrefix(s, "https://") {
		scheme = "https"
		s = strings.TrimPrefix(s, "https://")
	}
	s = strings.Trim(s, "/")
	parts := strings.SplitN(s, "/", 2)
	hostDomain := strings.TrimSpace(parts[0])
	cpPath := ""
	if len(parts) > 1 {
		cpPath = strings.Trim(parts[1], "/")
	}
	return scheme, hostDomain, cpPath
}

func (n *NetStorageManager) validateConfig() error {
	if n.Host == "" {
		return fmt.Errorf("netstorage host missing: provide <domain>-nsu.akamaihd.net/<cpcode> in Host Manager")
	}
	if n.Account == "" || n.Secret == "" {
		return fmt.Errorf("netstorage credentials missing: provide Upload Account and G2O Secret Key in Host Manager")
	}
	return nil
}

// buildNetStorageTargetPath constructs the URL-encoded path starting with "/<cpcode>/...".
func (n *NetStorageManager) buildNetStorageTargetPath(relPath string) string {
	cleanRel := strings.Trim(strings.TrimSpace(relPath), "/")
	if cleanRel == "0" || strings.EqualFold(cleanRel, "root") {
		cleanRel = ""
	}
	base := strings.Trim(n.CPCodePath, "/")
	var combined string
	if base != "" && cleanRel != "" {
		if cleanRel == base || strings.HasPrefix(cleanRel, base+"/") {
			combined = cleanRel
		} else {
			combined = path.Join(base, cleanRel)
		}
	} else if base != "" {
		combined = base
	} else {
		combined = cleanRel
	}
	if combined == "" {
		return "/"
	}
	segments := strings.Split(combined, "/")
	for i, seg := range segments {
		segments[i] = url.PathEscape(seg)
	}
	return "/" + strings.Join(segments, "/")
}

// computeNetStorageG2OSignature computes the Akamai NetStorage G2O v5 headers:
// - X-Akamai-ACS-Auth-Data: 5, 0.0.0.0, 0.0.0.0, <unix_time>, <unique_id>, <account>
// - X-Akamai-ACS-Auth-Sign: Base64(HMAC-SHA256(secret, authData + urlPath + "\n" + "x-akamai-acs-action:" + acsAction + "\n"))
func computeNetStorageG2OSignature(account, secret, urlPath, acsAction string, now time.Time, uniqueID string) (string, string) {
	if uniqueID == "" {
		var rnd [8]byte
		_, _ = rand.Read(rnd[:])
		uniqueID = hex.EncodeToString(rnd[:])
	}
	authData := fmt.Sprintf("5, 0.0.0.0, 0.0.0.0, %d, %s, %s", now.Unix(), uniqueID, account)
	signPayload := fmt.Sprintf("%s%s\nx-akamai-acs-action:%s\n", authData, urlPath, strings.TrimSpace(acsAction))
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(signPayload))
	authSign := base64.StdEncoding.EncodeToString(mac.Sum(nil))
	return authData, authSign
}

func (n *NetStorageManager) doNetStorageRequest(ctx context.Context, method, rawRelPath, acsAction string, body io.Reader, contentLen int64) (*http.Response, error) {
	if err := n.validateConfig(); err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.doNetStorageRequest: n.validateConfig failed: %v", err)
		return nil, err
	}
	escapedPath := n.buildNetStorageTargetPath(rawRelPath)
	endpointURL := fmt.Sprintf("%s://%s%s", n.Scheme, n.Host, escapedPath)

	req, err := http.NewRequestWithContext(ctx, method, endpointURL, body)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.doNetStorageRequest: http.NewRequestWithContext failed: %v", err)
		return nil, err
	}
	if contentLen >= 0 {
		req.ContentLength = contentLen
	}

	authData, authSign := computeNetStorageG2OSignature(n.Account, n.Secret, escapedPath, acsAction, time.Now().UTC(), "")
	req.Header.Set("X-Akamai-ACS-Action", acsAction)
	req.Header.Set("X-Akamai-ACS-Auth-Data", authData)
	req.Header.Set("X-Akamai-ACS-Auth-Sign", authSign)
	req.Header.Set("User-Agent", "rclone/v1.68.2")

	return n.Client.Do(req)
}

type netStorageStatXML struct {
	XMLName xml.Name             `xml:"stat"`
	Files   []netStorageFileAttr `xml:"file"`
}

type netStorageFileAttr struct {
	Type  string `xml:"type,attr"`
	Name  string `xml:"name,attr"`
	Size  int64  `xml:"size,attr"`
	Mtime int64  `xml:"mtime,attr"`
	MD5   string `xml:"md5,attr"`
}

// GetNetStorageFiles lists files and folders in Akamai NetStorage.
func GetNetStorageFiles(cfg *config.UploadConfig, folderID string, noCache ...bool) (*NetStorageListResponse, error) {
	mgr := NewNetStorageManager(cfg)
	return cache.CachedHostList("netstorage", cfg, folderID, noCache, func() (*NetStorageListResponse, error) {
		return mgr.ListFolder(context.Background(), folderID)
	})
}

// ListFolder executes the NetStorage "dir" action (format=xml) and returns folders and files.
func (n *NetStorageManager) ListFolder(ctx context.Context, folderID string) (*NetStorageListResponse, error) {
	cleanFolder := strings.Trim(strings.TrimSpace(folderID), "/")
	if cleanFolder == "0" || strings.EqualFold(cleanFolder, "root") {
		cleanFolder = ""
	}

	resp, err := n.doNetStorageRequest(ctx, http.MethodGet, cleanFolder, "version=1&action=dir&format=xml", nil, 0)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.ListFolder: n.doNetStorageRequest failed: %v", err)
		return nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)

	if resp.StatusCode == http.StatusNotFound {
		return &NetStorageListResponse{
			Msg:    "OK",
			Status: 200,
			Result: NetStorageListResult{
				Folders: []NetStorageFolder{},
				Files:   []NetStorageFile{},
			},
		}, nil
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("netstorage dir HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var parsed netStorageStatXML
	if err := xml.Unmarshal(body, &parsed); err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.ListFolder: xml.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse netstorage XML dir response: %w", err)
	}

	out := &NetStorageListResponse{
		Msg:    "OK",
		Status: 200,
		Result: NetStorageListResult{
			Folders: make([]NetStorageFolder, 0),
			Files:   make([]NetStorageFile, 0),
		},
	}

	for _, item := range parsed.Files {
		name := strings.TrimSpace(item.Name)
		if name == "" {
			continue
		}
		itemPath := name
		if cleanFolder != "" {
			itemPath = path.Join(cleanFolder, name)
		}
		if strings.EqualFold(item.Type, "dir") {
			out.Result.Folders = append(out.Result.Folders, NetStorageFolder{
				ID:    itemPath,
				FldID: itemPath,
				Name:  name,
				Code:  itemPath,
			})
		} else {
			uploaded := ""
			if item.Mtime > 0 {
				uploaded = time.Unix(item.Mtime, 0).UTC().Format("2006-01-02 15:04:05")
			}
			dlURL := fmt.Sprintf("%s://%s%s", n.Scheme, n.Host, n.buildNetStorageTargetPath(itemPath))
			if n.PublicBaseURL != "" {
				dlURL = fmt.Sprintf("%s/%s", n.PublicBaseURL, strings.TrimLeft(itemPath, "/"))
			}
			out.Result.Files = append(out.Result.Files, NetStorageFile{
				ID:          itemPath,
				FileCode:    itemPath,
				Name:        name,
				Title:       name,
				Size:        item.Size,
				Uploaded:    uploaded,
				DownloadURL: dlURL,
				FldID:       cleanFolder,
			})
		}
	}

	logger.Infof("[NetStorage] Listed %q: Folders=%d Files=%d", cleanFolder, len(out.Result.Folders), len(out.Result.Files))
	return out, nil
}

func (n *NetStorageManager) GetFiles(folderID string) (any, error) {
	resp, err := n.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.GetFiles: n.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), "", false), nil
}

func (n *NetStorageManager) GetFolders(folderID string) (any, error) {
	resp, err := n.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.GetFolders: n.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

func (n *NetStorageManager) CreateFolder(parentID string, name string) error {
	cleanName := strings.Trim(strings.TrimSpace(name), "/")
	if cleanName == "" {
		return fmt.Errorf("folder name cannot be empty")
	}
	cleanParent := strings.Trim(strings.TrimSpace(parentID), "/")
	if cleanParent == "0" || strings.EqualFold(cleanParent, "root") {
		cleanParent = ""
	}
	target := cleanName
	if cleanParent != "" {
		target = path.Join(cleanParent, cleanName)
	}
	resp, err := n.doNetStorageRequest(context.Background(), http.MethodPut, target, "version=1&action=mkdir", nil, 0)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.CreateFolder: n.doNetStorageRequest failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("netstorage mkdir HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	return nil
}

func (n *NetStorageManager) DeleteFile(fileID string) error {
	cleanID := strings.Trim(strings.TrimSpace(fileID), "/")
	if cleanID == "" {
		return fmt.Errorf("file path is required")
	}
	resp, err := n.doNetStorageRequest(context.Background(), http.MethodPut, cleanID, "version=1&action=delete", nil, 0)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.DeleteFile: n.doNetStorageRequest failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("netstorage delete HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	return nil
}

func (n *NetStorageManager) DeleteFolder(folderID string) error {
	cleanID := strings.Trim(strings.TrimSpace(folderID), "/")
	if cleanID == "" {
		return fmt.Errorf("folder path is required")
	}
	resp, err := n.doNetStorageRequest(context.Background(), http.MethodPut, cleanID, "version=1&action=rmdir", nil, 0)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.DeleteFolder: n.doNetStorageRequest failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		return nil
	}
	// Fallback to quick-delete if directory is non-empty and quick-delete is enabled on the CPCode
	resp2, err2 := n.doNetStorageRequest(context.Background(), http.MethodPut, cleanID, "version=1&action=quick-delete&quick-delete=imreallyreallysure", nil, 0)
	if err2 != nil {
		logger.Errorf("[NetStorage] NetStorageManager.DeleteFolder: n.doNetStorageRequest failed: %v", err2)
		return err2
	}
	defer resp2.Body.Close()
	if resp2.StatusCode < 200 || resp2.StatusCode >= 300 {
		b, _ := io.ReadAll(resp2.Body)
		return fmt.Errorf("netstorage rmdir HTTP %d: %s", resp2.StatusCode, strings.TrimSpace(string(b)))
	}
	return nil
}

func (n *NetStorageManager) RenameFile(fileID string, newName string) error {
	cleanID := strings.Trim(strings.TrimSpace(fileID), "/")
	cleanNew := strings.Trim(strings.TrimSpace(newName), "/")
	if cleanID == "" || cleanNew == "" {
		return fmt.Errorf("file path and new name are required")
	}
	dir := path.Dir(cleanID)
	destRel := cleanNew
	if dir != "." && dir != "/" && dir != "" {
		destRel = path.Join(dir, filepath.Base(cleanNew))
	}
	destFull := n.buildNetStorageTargetPath(destRel)
	action := "version=1&action=rename&destination=" + url.QueryEscape(destFull)
	resp, err := n.doNetStorageRequest(context.Background(), http.MethodPut, cleanID, action, nil, 0)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.RenameFile: n.doNetStorageRequest failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("netstorage rename HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	return nil
}

func (n *NetStorageManager) RenameFolder(folderID string, newName string) error {
	return n.RenameFile(folderID, newName)
}

func (n *NetStorageManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpFile := filepath.Join(os.TempDir(), fmt.Sprintf("netstorage_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return n.UploadFileFromFile(tmpFile, "", nil)
}

func (n *NetStorageManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return n.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

func (n *NetStorageManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	if err := n.validateConfig(); err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.UploadFileFromFileWithContext: n.validateConfig failed: %v", err)
		return nil, err
	}
	f, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, fmt.Errorf("failed to open local file: %w", err)
	}
	defer f.Close()

	stat, err := f.Stat()
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.UploadFileFromFileWithContext: f.Stat failed: %v", err)
		return nil, fmt.Errorf("failed to stat local file: %w", err)
	}
	fileSize := stat.Size()
	fileName := filepath.Base(filePath)

	cleanFolder := strings.Trim(strings.TrimSpace(folderID), "/")
	if cleanFolder == "0" || strings.EqualFold(cleanFolder, "root") {
		cleanFolder = ""
	}
	targetRel := fileName
	if cleanFolder != "" {
		targetRel = path.Join(cleanFolder, fileName)
	}

	startTime := time.Now()
	var bodyReader io.Reader = f
	if fileSize == 0 {
		bodyReader = bytes.NewReader(nil)
	}
	progressReader := &progress.HostProgressReader{
		Reader:     bodyReader,
		Total:      fileSize,
		HostName:   "NetStorage",
		StartTime:  startTime,
		LastReport: startTime,
		ProgressFn: progressFn,
	}

	action := "version=1&action=upload&mtime=" + strconv.FormatInt(stat.ModTime().Unix(), 10)
	resp, err := n.doNetStorageRequest(ctx, http.MethodPut, targetRel, action, progressReader, fileSize)
	if err != nil {
		logger.Errorf("[NetStorage] NetStorageManager.UploadFileFromFileWithContext: n.doNetStorageRequest failed: %v", err)
		return nil, fmt.Errorf("netstorage upload failed: %w", err)
	}
	defer resp.Body.Close()
	respBody, _ := io.ReadAll(resp.Body)

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("netstorage upload HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(respBody)))
	}

	if progressFn != nil {
		elapsed := time.Since(startTime).Seconds()
		var speed float64
		if elapsed > 0 {
			speed = float64(fileSize) / elapsed
		}
		progressFn(fileSize, fileSize, speed, 100.0)
	}

	dlURL := fmt.Sprintf("%s://%s%s", n.Scheme, n.Host, n.buildNetStorageTargetPath(targetRel))
	if n.PublicBaseURL != "" {
		dlURL = fmt.Sprintf("%s/%s", n.PublicBaseURL, strings.TrimLeft(targetRel, "/"))
	}

	logger.Infof("[NetStorage] Upload completed: %s -> %s", fileName, targetRel)
	return map[string]any{
		"status":   200,
		"filecode": targetRel,
		"filename": fileName,
		"url":      dlURL,
	}, nil
}

func revealRcloneSecret(obscured string) string { return obscure.Reveal(obscured) }

func (m *NetStorageManager) DoNetStorageRequest(ctx context.Context, method, remotePath, action string, body io.Reader, contentLen int64) (*http.Response, error) {
	return m.doNetStorageRequest(ctx, method, remotePath, action, body, contentLen)
}
