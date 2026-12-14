package copy

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path"
	"strconv"
	"strings"
	"time"

	"uploaderplus/internal/host_regiester"
	cloudflarer2 "uploaderplus/pkg/driver/cloudflare_r2"
	"uploaderplus/pkg/driver/dropbox"
	"uploaderplus/pkg/driver/pcloud"
	"uploaderplus/pkg/logger"
	"uploaderplus/pkg/requests"
)

func doodstreamServerSideClone(_ context.Context, req CopyFileRequest, isMove bool) (any, bool, error) {
	if req.DstHostname != "doodstream" {
		return nil, false, nil
	}
	dstCfg, err := host_regiester.GetAccountConfig("doodstream", req.DstTitle)
	if err != nil || dstCfg == nil || strings.TrimSpace(dstCfg.APIKey) == "" {
		return nil, false, nil
	}
	params := map[string]string{
		"key":       strings.TrimSpace(dstCfg.APIKey),
		"file_code": req.FileID,
	}
	if req.DstFolderID != "" && req.DstFolderID != "0" && !strings.EqualFold(req.DstFolderID, "root") {
		params["fld_id"] = req.DstFolderID
	}
	resp, err := requests.Get("https://doodapi.co/api/file/clone", requests.Params{
		Params:  params,
		Timeout: 25 * time.Second,
	})
	if err != nil || !resp.OK() {
		return nil, false, nil
	}
	var apiResp struct {
		Status int    `json:"status"`
		Msg    string `json:"msg"`
		Result any    `json:"result"`
	}
	if err := resp.JSON(&apiResp); err != nil || apiResp.Status != 200 {
		return nil, false, nil
	}
	if isMove {
		if delErr := deleteSourceFileAfterMove(req.SrcHostname, req.SrcTitle, req.FileID); delErr != nil {
			logger.Warnf("[CrossHostCopy] Doodstream cloned %s, but deleting source failed: %v", req.FileID, delErr)
			return &CopyMoveWarningResult{
				Result:              apiResp.Result,
				SourceDeleteWarning: delErr.Error(),
			}, true, nil
		}
	}
	return apiResp.Result, true, nil
}

func streamtapeServerSideMove(_ context.Context, req CopyFileRequest, isMove bool) (any, bool, error) {
	if !isMove {
		return nil, false, nil
	}
	cfg, err := host_regiester.GetAccountConfig("streamtape", req.SrcTitle)
	if err != nil || cfg == nil {
		return nil, false, nil
	}
	folder := req.DstFolderID
	if folder == "0" || strings.EqualFold(folder, "root") {
		folder = ""
	}
	key := strings.TrimSpace(cfg.APIKey)
	if key == "" {
		key = strings.TrimSpace(cfg.Pass)
	}
	params := map[string]string{
		"login":  strings.TrimSpace(cfg.Username),
		"key":    key,
		"file":   req.FileID,
		"folder": folder,
	}
	resp, err := requests.Get("https://api.streamtape.com/file/move", requests.Params{
		Params:  params,
		Timeout: 20 * time.Second,
	})
	if err == nil && resp.OK() {
		var apiResp struct {
			Status int    `json:"status"`
			Msg    string `json:"msg"`
		}
		if resp.JSON(&apiResp) == nil && apiResp.Status == 200 {
			return map[string]any{"file_id": req.FileID, "moved": true}, true, nil
		}
	}
	return nil, false, nil
}

func googleDriveServerSideCopy(ctx context.Context, req CopyFileRequest, isMove bool) (any, bool, error) {
	cfg, err := host_regiester.GetAccountConfig("google_drive", req.SrcTitle)
	if err != nil || cfg == nil {
		return nil, false, nil
	}
	mgr := host_regiester.NewGoogleDriveManager(*cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] googleDriveServerSideCopy: mgr.GetAccessToken failed: %v", err)
		return nil, false, nil
	}
	targetFolder := mgr.ResolveRootFolder(req.DstFolderID)
	copyURL := fmt.Sprintf("https://www.googleapis.com/drive/v3/files/%s/copy?supportsAllDrives=true", url.PathEscape(req.FileID))
	payload := map[string]any{
		"name":    req.FileName,
		"parents": []string{targetFolder},
	}
	b, _ := json.Marshal(payload)
	statusCode, respBody, _, err := mgr.DoRequestWithRetry(ctx, "ServerSideCopy", http.MethodPost, copyURL, map[string]string{
		"Authorization": "Bearer " + tok,
		"Content-Type":  "application/json",
	}, b, 45*time.Second)
	if err == nil && statusCode >= 200 && statusCode < 300 {
		var out any
		_ = json.Unmarshal(respBody, &out)
		if isMove {
			if delErr := mgr.DeleteFile(req.FileID); delErr != nil {
				logger.Warnf("[CrossHostCopy] Google Drive copied %s, but deleting source failed: %v", req.FileID, delErr)
				return &CopyMoveWarningResult{
					Result:              out,
					SourceDeleteWarning: delErr.Error(),
				}, true, nil
			}
		}
		return out, true, nil
	}
	return nil, false, nil
}

func dropboxServerSideCopy(ctx context.Context, req CopyFileRequest, isMove bool) (any, bool, error) {
	cfg, err := host_regiester.GetAccountConfig("dropbox", req.SrcTitle)
	if err != nil || cfg == nil {
		return nil, false, nil
	}
	mgr := host_regiester.NewDropboxManager(cfg)
	tok, err := mgr.GetAccessToken(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] dropboxServerSideCopy: mgr.GetAccessToken failed: %v", err)
		return nil, false, nil
	}
	fromPath := mgr.NormalizeDropboxPath(req.FileID)
	toDir := mgr.NormalizeDropboxPath(req.DstFolderID)
	toPath := "/" + strings.TrimLeft(path.Join(toDir, req.FileName), "/")
	if strings.EqualFold(fromPath, toPath) {
		ext := path.Ext(req.FileName)
		base := strings.TrimSuffix(req.FileName, ext)
		toPath = "/" + strings.TrimLeft(path.Join(toDir, base+" (Copy)"+ext), "/")
	}
	endpoint := dropbox.DropboxAPIBaseURL + "/files/copy_v2"
	if isMove {
		endpoint = dropbox.DropboxAPIBaseURL + "/files/move_v2"
	}
	payload, _ := json.Marshal(map[string]any{
		"from_path":                fromPath,
		"to_path":                  toPath,
		"autorename":               true,
		"allow_ownership_transfer": false,
	})
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		logger.Errorf("[CrossHostCopy] dropboxServerSideCopy: http.NewRequestWithContext failed: %v", err)
		return nil, false, nil
	}
	httpReq.Header.Set("Authorization", "Bearer "+tok)
	httpReq.Header.Set("Content-Type", "application/json")
	resp, err := mgr.Client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] dropboxServerSideCopy: mgr.Client.Do failed: %v", err)
		return nil, false, nil
	}
	defer resp.Body.Close()
	respBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		var out any
		_ = json.Unmarshal(respBody, &out)
		return out, true, nil
	}
	return nil, false, nil
}

func pcloudServerSideCopy(ctx context.Context, req CopyFileRequest, isMove bool) (any, bool, error) {
	cfg, err := host_regiester.GetAccountConfig("pcloud", req.SrcTitle)
	if err != nil || cfg == nil {
		return nil, false, nil
	}
	mgr := host_regiester.NewPCloudManager(cfg)
	authQ, err := mgr.ResolveAuthQuery(ctx)
	if err != nil {
		logger.Errorf("[CrossHostCopy] pcloudServerSideCopy: mgr.ResolveAuthQuery failed: %v", err)
		return nil, false, nil
	}
	numFileID, err := pcloud.ParsePCloudNumericFileID(req.FileID)
	if err != nil {
		logger.Errorf("[CrossHostCopy] pcloudServerSideCopy: pcloud.ParsePCloudNumericFileID failed: %v", err)
		return nil, false, nil
	}
	dstRaw := req.DstFolderID
	if dstRaw == "" || dstRaw == "0" || dstRaw == "/" || strings.EqualFold(dstRaw, "root") {
		dstRaw = mgr.RootFolderID
	}
	numFolderID := pcloud.ParsePCloudNumericFolderID(dstRaw)
	authQ.Set("fileid", strconv.FormatInt(numFileID, 10))
	authQ.Set("tofolderid", strconv.FormatInt(numFolderID, 10))
	action := "copyfile"
	if isMove {
		action = "renamefile"
	}
	apiURL := fmt.Sprintf("https://%s/%s?%s", mgr.Hostname, action, authQ.Encode())
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, apiURL, nil)
	if err != nil {
		logger.Errorf("[CrossHostCopy] pcloudServerSideCopy: http.NewRequestWithContext failed: %v", err)
		return nil, false, nil
	}
	resp, err := mgr.Client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] pcloudServerSideCopy: mgr.Client.Do failed: %v", err)
		return nil, false, nil
	}
	defer resp.Body.Close()
	var pRes struct {
		Result int    `json:"result"`
		Error  string `json:"error"`
	}
	body, _ := io.ReadAll(resp.Body)
	if json.Unmarshal(body, &pRes) == nil && pRes.Result == 0 {
		return map[string]any{"result": 0}, true, nil
	}
	return nil, false, nil
}

func s3FamilyServerSideCopy(ctx context.Context, req CopyFileRequest, isMove bool) (any, bool, error) {
	cfg, err := host_regiester.GetAccountConfig(req.SrcHostname, req.SrcTitle)
	if err != nil || cfg == nil {
		return nil, false, nil
	}
	r2 := newS3FamilyManager(req.SrcHostname, cfg)
	srcBucket, srcKey := r2.ResolveLocation(req.FileID)
	if srcBucket == "" || srcKey == "" {
		return nil, false, nil
	}
	dstBucket, dstPrefix := r2.ResolveLocation(req.DstFolderID)
	if dstBucket == "" {
		dstBucket = srcBucket
	}
	dstKey := req.FileName
	if dstPrefix != "" {
		dstKey = strings.Trim(dstPrefix, "/") + "/" + req.FileName
	}
	if srcBucket == dstBucket && srcKey == dstKey {
		ext := path.Ext(req.FileName)
		base := strings.TrimSuffix(req.FileName, ext)
		dstKey = strings.TrimSuffix(dstKey, req.FileName) + base + "_copy" + ext
	}
	dstURL := fmt.Sprintf("%s/%s/%s", r2.Endpoint, url.PathEscape(dstBucket), r2.EscapeS3KeyPath(dstKey))
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPut, dstURL, nil)
	if err != nil {
		logger.Errorf("[CrossHostCopy] s3FamilyServerSideCopy: http.NewRequestWithContext failed: %v", err)
		return nil, false, nil
	}
	httpReq.Header.Set("x-amz-copy-source", fmt.Sprintf("/%s/%s", url.PathEscape(srcBucket), r2.EscapeS3KeyPath(srcKey)))
	r2.SignR2Request(httpReq, cloudflarer2.R2UnsignedPayloadHash)
	resp, err := r2.Client.Do(httpReq)
	if err != nil {
		logger.Errorf("[CrossHostCopy] s3FamilyServerSideCopy: r2.Client.Do failed: %v", err)
		return nil, false, nil
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		out := map[string]any{"bucket": dstBucket, "key": dstKey}
		if isMove {
			if delErr := r2.DeleteFile(req.FileID); delErr != nil {
				logger.Warnf("[CrossHostCopy] S3/R2 copied %s, but deleting source failed: %v", req.FileID, delErr)
				return &CopyMoveWarningResult{
					Result:              out,
					SourceDeleteWarning: delErr.Error(),
				}, true, nil
			}
		}
		return out, true, nil
	}
	return nil, false, nil
}

// tryServerSideCopyOrMove attempts a zero-bandwidth server-side copy/clone/move when source and destination support it.
// Returns (result, handled, error). If handled == false, the caller falls back to the download+upload bridge.
func tryServerSideCopyOrMove(ctx context.Context, req CopyFileRequest, sameAccount bool) (any, bool, error) {
	isMove := req.Mode == "cut" || req.Mode == "move"

	if req.SrcHostname == "doodstream" {
		return doodstreamServerSideClone(ctx, req, isMove)
	}

	if !sameAccount {
		return nil, false, nil
	}

	switch req.SrcHostname {
	case "streamtape":
		return streamtapeServerSideMove(ctx, req, isMove)
	case "google_drive":
		return googleDriveServerSideCopy(ctx, req, isMove)
	case "dropbox":
		return dropboxServerSideCopy(ctx, req, isMove)
	case "pcloud":
		return pcloudServerSideCopy(ctx, req, isMove)
	case "cloudflare_r2", "s3", "storj":
		return s3FamilyServerSideCopy(ctx, req, isMove)
	default:
		return nil, false, nil
	}
}
