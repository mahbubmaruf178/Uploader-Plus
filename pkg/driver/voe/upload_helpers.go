package voe

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/pacer"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

func openVOEUploadFile(filePath string) (*os.File, int64, string, error) {
	file, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: os.Open failed: %v", err)
		return nil, 0, "", fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	stat, err := file.Stat()
	if err != nil {
		file.Close()
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: file.Stat failed: %v", err)
		return nil, 0, "", fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	return file, stat.Size(), filepath.Base(filePath), nil
}

func buildVOEMultipartStream(file *os.File, fileSize int64, apiKey, folderID, filename string) (io.Reader, string, int64) {
	cleanFolder := strings.TrimSpace(folderID)
	if cleanFolder == "/" || cleanFolder == "0" || cleanFolder == "root" {
		cleanFolder = ""
	}
	var tempBuffer bytes.Buffer
	tempWriter := multipart.NewWriter(&tempBuffer)
	_ = tempWriter.WriteField("key", apiKey)
	if cleanFolder != "" {
		_ = tempWriter.WriteField("fld_id", cleanFolder)
	}
	_, _ = tempWriter.CreateFormFile("file", filename)
	headerSize := tempBuffer.Len()
	_ = tempWriter.Close()
	bufBytes := tempBuffer.Bytes()
	headerBytes, footerBytes := bufBytes[:headerSize], bufBytes[headerSize:]
	totalSize := int64(len(headerBytes)) + fileSize + int64(len(footerBytes))
	bodyReader := io.MultiReader(bytes.NewReader(headerBytes), file, bytes.NewReader(footerBytes))
	return bodyReader, tempWriter.FormDataContentType(), totalSize
}

func newVOEUploadRequest(ctx context.Context, targetUploadURL, contentType string, totalSize int64, bodyReader io.Reader, progressFn config.HostUploadProgressFunc) (*http.Request, error) {
	progressReader := &progress.HostProgressReader{
		HostName:   "VOE",
		Reader:     bodyReader,
		Total:      totalSize,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressFn,
	}
	req, err := http.NewRequestWithContext(ctx, "POST", targetUploadURL, progressReader)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: http.NewRequestWithContext failed: %v", err)
		return nil, fmt.Errorf("failed to create upload request: %w", err)
	}
	req.Header.Set("Content-Type", contentType)
	req.ContentLength = totalSize
	return req, nil
}

func execVOEUploadRequest(req *http.Request) ([]byte, error) {
	client := &http.Client{Timeout: 0}
	uploadResp, err := client.Do(req)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: client.Do failed: %v", err)
		return nil, fmt.Errorf("voe upload request error: %w", err)
	}
	defer uploadResp.Body.Close()
	respBody, err := io.ReadAll(uploadResp.Body)
	if err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: io.ReadAll failed: %v", err)
		return nil, fmt.Errorf("failed to read voe upload response: %w", err)
	}
	if pacer.IsTransientHTTPStatus(uploadResp.StatusCode) {
		return nil, fmt.Errorf("voe transient HTTP %d: %s", uploadResp.StatusCode, string(respBody))
	}
	return respBody, nil
}

func extractVOECodeFromMap(obj any) string {
	m, ok := obj.(map[string]any)
	if !ok {
		return ""
	}
	for _, k := range []string{"file_code", "filecode", "file_id", "fileid", "code", "id"} {
		v, exists := m[k]
		if !exists || v == nil {
			continue
		}
		switch s := v.(type) {
		case string:
			if s != "" {
				return s
			}
		case float64:
			if s > 0 {
				return fmt.Sprintf("%.0f", s)
			}
		}
	}
	return ""
}

func extractVOECodeFromResult(rObj any) string {
	switch r := rObj.(type) {
	case []any:
		if len(r) > 0 {
			return extractVOECodeFromMap(r[0])
		}
	case map[string]any:
		return extractVOECodeFromMap(r)
	case string:
		return r
	}
	return ""
}

func parseVOEUploadFileCode(respBody []byte) (string, error) {
	var rawMap map[string]any
	if err := json.Unmarshal(respBody, &rawMap); err != nil {
		logger.Errorf("[VOE] VOEManager.uploadStreamOnce: json.Unmarshal failed: %v", err)
		return "", fmt.Errorf("failed to parse voe upload json: %s", string(respBody))
	}
	var fileCode string
	if fObj, ok := rawMap["file"]; ok && fObj != nil {
		fileCode = extractVOECodeFromMap(fObj)
	}
	if fileCode == "" {
		if rObj, ok := rawMap["result"]; ok && rObj != nil {
			fileCode = extractVOECodeFromResult(rObj)
		}
	}
	if fileCode == "" {
		fileCode = extractVOECodeFromMap(rawMap)
	}
	if fileCode == "" {
		if matches := reVOEFileCode.FindSubmatch(respBody); len(matches) > 1 {
			fileCode = string(matches[1])
		}
	}
	if fileCode == "" {
		return "", fmt.Errorf("voe upload completed but no file code in response: %s", string(respBody))
	}
	return fileCode, nil
}
