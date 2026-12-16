package pikpak

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"uploaderplus/internal/config"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

func resolvePikPakS3BaseURL(params pikpakResumableParams) string {
	endpoint := strings.TrimSpace(params.Endpoint)
	if !strings.HasPrefix(endpoint, "http") {
		if strings.HasPrefix(endpoint, params.Bucket+".") {
			endpoint = "https://" + endpoint
		} else {
			endpoint = "https://" + params.Bucket + "." + endpoint
		}
	}
	return strings.TrimRight(endpoint, "/") + "/" + strings.TrimLeft(params.Key, "/")
}

func (p *PikPakManager) createPikPakS3Multipart(ctx context.Context, baseURL, mimeType string, params pikpakResumableParams) (string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"?uploads=", nil)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	req.Header.Set("Content-Type", mimeType)
	req.Header.Set("User-Agent", p.userAgent())
	signPikPakS3Request(req, params, sha256Hex(nil))
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: p.Client.Do failed: %v", err)
		return "", fmt.Errorf("pikpak S3 CreateMultipartUpload failed: %w", err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("pikpak S3 CreateMultipartUpload error (%d): %s", resp.StatusCode, string(body))
	}
	var initMP struct {
		UploadID string `xml:"UploadId"`
	}
	if err := xml.Unmarshal(body, &initMP); err != nil || initMP.UploadID == "" {
		return "", fmt.Errorf("failed to parse S3 UploadId: %s", string(body))
	}
	return initMP.UploadID, nil
}

func (p *PikPakManager) uploadPikPakS3Parts(ctx context.Context, f *os.File, fileSize int64, baseURL, uploadID string, params pikpakResumableParams, tracker *progress.HostProgressReader) ([]pikpakCompletePart, error) {
	var completedParts []pikpakCompletePart
	smallBuf := make([]byte, 32*1024)
	partNum := 1
	var offset, uploadedTotal int64
	for {
		chunkLen := int64(pikpakDefaultChunkSize)
		if offset+chunkLen > fileSize {
			chunkLen = fileSize - offset
		}
		if chunkLen < 0 {
			chunkLen = 0
		}
		part, err := p.uploadPikPakS3Part(ctx, f, offset, chunkLen, partNum, baseURL, uploadID, params, tracker, smallBuf)
		if err != nil {
			return nil, err
		}
		completedParts = append(completedParts, part)
		offset += chunkLen
		uploadedTotal += chunkLen
		partNum++
		if uploadedTotal >= fileSize {
			break
		}
	}
	return completedParts, nil
}

func computePikPakSectionSHA256(f *os.File, offset, chunkLen int64, smallBuf []byte) (string, error) {
	h := sha256.New()
	if chunkLen > 0 {
		if _, err := io.CopyBuffer(h, io.NewSectionReader(f, offset, chunkLen), smallBuf); err != nil {
			logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: io.CopyBuffer failed: %v", err)
			return "", err
		}
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func (p *PikPakManager) uploadPikPakS3Part(ctx context.Context, f *os.File, offset, chunkLen int64, partNum int, baseURL, uploadID string, params pikpakResumableParams, tracker *progress.HostProgressReader, smallBuf []byte) (pikpakCompletePart, error) {
	payloadHash, err := computePikPakSectionSHA256(f, offset, chunkLen, smallBuf)
	if err != nil {
		return pikpakCompletePart{}, err
	}
	partURL := fmt.Sprintf("%s?partNumber=%d&uploadId=%s", baseURL, partNum, url.QueryEscape(uploadID))
	tracker.Reader = io.NewSectionReader(f, offset, chunkLen)
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, partURL, tracker)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: http.NewRequestWithContext failed: %v", err)
		return pikpakCompletePart{}, err
	}
	req.ContentLength = chunkLen
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("User-Agent", p.userAgent())
	signPikPakS3Request(req, params, payloadHash)
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: p.Client.Do failed: %v", err)
		return pikpakCompletePart{}, fmt.Errorf("pikpak S3 UploadPart %d failed: %w", partNum, err)
	}
	partBody, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return pikpakCompletePart{}, fmt.Errorf("pikpak S3 UploadPart %d error (%d): %s", partNum, resp.StatusCode, string(partBody))
	}
	return pikpakCompletePart{PartNumber: partNum, ETag: strings.TrimSpace(resp.Header.Get("ETag"))}, nil
}

func (p *PikPakManager) completePikPakS3Multipart(ctx context.Context, baseURL, uploadID string, params pikpakResumableParams, completedParts []pikpakCompletePart) error {
	completeXML, err := xml.Marshal(pikpakCompleteMultipartUpload{Parts: completedParts})
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: xml.Marshal failed: %v", err)
		return err
	}
	completeURL := fmt.Sprintf("%s?uploadId=%s", baseURL, url.QueryEscape(uploadID))
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, completeURL, bytes.NewReader(completeXML))
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: http.NewRequestWithContext failed: %v", err)
		return err
	}
	req.Header.Set("Content-Type", "application/xml")
	req.Header.Set("User-Agent", p.userAgent())
	signPikPakS3Request(req, params, sha256Hex(completeXML))
	resp, err := p.Client.Do(req)
	if err != nil {
		logger.Errorf("[PikPak] PikPakManager.uploadS3Multipart: p.Client.Do failed: %v", err)
		return fmt.Errorf("pikpak S3 CompleteMultipartUpload failed: %w", err)
	}
	compBody, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("pikpak S3 CompleteMultipartUpload error (%d): %s", resp.StatusCode, string(compBody))
	}
	return nil
}

func reportPikPakMultipartDone(progressFn config.HostUploadProgressFunc, startTime time.Time, fileSize int64) {
	if progressFn == nil {
		return
	}
	elapsed := time.Since(startTime).Seconds()
	var speed float64
	if elapsed > 0 {
		speed = float64(fileSize) / elapsed
	}
	progressFn(fileSize, fileSize, speed, 100.0)
}
