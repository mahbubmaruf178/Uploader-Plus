package mega

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/config"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

type megaChunkUploadState struct {
	block      cipher.Block
	nonce      []byte
	metaMAC    []byte
	ctrIV      [16]byte
	chunkBuf   []byte
	uploadBase string
	tracker    *progress.HostProgressReader
}

func openMegaUploadFile(filePath string) (*os.File, int64, string, error) {
	f, err := os.Open(filePath)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: os.Open failed: %v", err)
		return nil, 0, "", fmt.Errorf("failed to open file %s: %w", filePath, err)
	}
	stat, err := f.Stat()
	if err != nil {
		f.Close()
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: f.Stat failed: %v", err)
		return nil, 0, "", fmt.Errorf("failed to stat file %s: %w", filePath, err)
	}
	return f, stat.Size(), filepath.Base(filePath), nil
}

func (m *MegaManager) initMegaUpload(ctx context.Context, folderID string, fileSize int64) (*megaSession, string, string, error) {
	sess, nodes, rootHandle, err := m.fetchAllNodes(ctx)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: m.fetchAllNodes failed: %v", err)
		return nil, "", "", err
	}
	parentHandle := m.resolveTargetParent(folderID, nodes, rootHandle)
	uArr, err := m.apiRequest(ctx, sess.sid, map[string]any{"a": "u", "s": fileSize})
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: m.apiRequest failed: %v", err)
		return nil, "", "", fmt.Errorf("mega upload init failed: %w", err)
	}
	var uRes struct {
		UploadURL string `json:"p"`
	}
	if len(uArr) == 0 || json.Unmarshal(uArr[0], &uRes) != nil || uRes.UploadURL == "" {
		return nil, "", "", fmt.Errorf("mega did not return an upload URL")
	}
	return sess, parentHandle, uRes.UploadURL, nil
}

func newMegaUploadCipher() ([]byte, []byte, cipher.Block, error) {
	ulKey := make([]byte, 24)
	if _, err := rand.Read(ulKey); err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: rand.Read failed: %v", err)
		return nil, nil, nil, err
	}
	fileAESKey, nonce := ulKey[:16], ulKey[16:24]
	block, err := aes.NewCipher(fileAESKey)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: aes.NewCipher failed: %v", err)
		return nil, nil, nil, err
	}
	return fileAESKey, nonce, block, nil
}

func newMegaChunkUploadState(fileSize int64, uploadURL string, block cipher.Block, nonce []byte, progressFn config.HostUploadProgressFunc) (*megaChunkUploadState, time.Time) {
	startTime := time.Now()
	bufCap := int64(1048576)
	if fileSize < bufCap {
		bufCap = fileSize
	}
	return &megaChunkUploadState{
		block:      block,
		nonce:      nonce,
		metaMAC:    make([]byte, 16),
		chunkBuf:   make([]byte, bufCap),
		uploadBase: strings.TrimRight(uploadURL, "/"),
		tracker: &progress.HostProgressReader{
			HostName:   "MEGA",
			Total:      fileSize,
			StartTime:  startTime,
			LastReport: startTime,
			ProgressFn: progressFn,
		},
	}, startTime
}

func (m *MegaManager) uploadMegaChunks(ctx context.Context, f *os.File, fileSize int64, st *megaChunkUploadState) (string, error) {
	var completionToken string
	for _, ch := range megaChunkSizes(fileSize) {
		chunkSlice, err := prepareMegaChunkPayload(f, ch[0], ch[1], st)
		if err != nil {
			return "", err
		}
		tokenStr, err := m.postMegaChunk(ctx, ch[0], chunkSlice, st)
		if err != nil {
			return "", err
		}
		if tokenStr != "" {
			completionToken = tokenStr
		}
	}
	if completionToken == "" {
		return "", fmt.Errorf("mega upload did not return a completion handle")
	}
	return completionToken, nil
}

func prepareMegaChunkPayload(f *os.File, offset, sz int64, st *megaChunkUploadState) ([]byte, error) {
	if sz > int64(len(st.chunkBuf)) {
		st.chunkBuf = make([]byte, sz)
	}
	chunkSlice := st.chunkBuf[:sz]
	if sz > 0 {
		if _, err := io.ReadFull(f, chunkSlice); err != nil && err != io.EOF && err != io.ErrUnexpectedEOF {
			logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: io.ReadFull failed: %v", err)
			return nil, fmt.Errorf("failed reading local file chunk: %w", err)
		}
	}
	chunkMAC := computeMegaChunkMAC(st.block, st.nonce, chunkSlice)
	for j := 0; j < 16; j++ {
		st.metaMAC[j] ^= chunkMAC[j]
	}
	st.block.Encrypt(st.metaMAC, st.metaMAC)
	copy(st.ctrIV[0:8], st.nonce)
	binary.BigEndian.PutUint64(st.ctrIV[8:16], uint64(offset/16))
	cipher.NewCTR(st.block, st.ctrIV[:]).XORKeyStream(chunkSlice, chunkSlice)
	return chunkSlice, nil
}

func (m *MegaManager) postMegaChunk(ctx context.Context, offset int64, chunkSlice []byte, st *megaChunkUploadState) (string, error) {
	chunkURL := fmt.Sprintf("%s/%d", st.uploadBase, offset)
	st.tracker.Reader = bytes.NewReader(chunkSlice)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, chunkURL, st.tracker)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: http.NewRequestWithContext failed: %v", err)
		return "", err
	}
	req.ContentLength = int64(len(chunkSlice))
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("User-Agent", megaDefaultUA)
	resp, err := m.Client.Do(req)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: m.Client.Do failed: %v", err)
		return "", fmt.Errorf("mega chunk upload at offset %d failed: %w", offset, err)
	}
	respBody, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", fmt.Errorf("mega chunk upload HTTP %d: %s", resp.StatusCode, string(respBody))
	}
	return strings.TrimSpace(string(respBody)), nil
}

func packMegaFullKey(fileAESKey, nonce, metaMAC []byte) []byte {
	var condensedMAC [8]byte
	for i := 0; i < 4; i++ {
		condensedMAC[i] = metaMAC[i] ^ metaMAC[i+4]
		condensedMAC[i+4] = metaMAC[i+8] ^ metaMAC[i+12]
	}
	fullKey := make([]byte, 32)
	copy(fullKey[16:24], nonce)
	copy(fullKey[24:32], condensedMAC[:])
	for i := 0; i < 16; i++ {
		fullKey[i] = fileAESKey[i] ^ fullKey[i+16]
	}
	return fullKey
}

func buildMegaCommitNode(masterKey, fullKey, fileAESKey []byte, completionToken, fileName string) (map[string]any, error) {
	encFullKey, err := aesECBEncrypt(masterKey, fullKey)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: aesECBEncrypt failed: %v", err)
		return nil, err
	}
	encAttr, err := encodeMegaAttributes(fileAESKey, fileName)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: encodeMegaAttributes failed: %v", err)
		return nil, err
	}
	return map[string]any{
		"h": completionToken,
		"t": megaNodeFile,
		"a": encAttr,
		"k": megaBase64Encode(encFullKey),
	}, nil
}

func (m *MegaManager) commitMegaNode(ctx context.Context, sess *megaSession, parentHandle, completionToken string, fullKey, fileAESKey []byte, fileName string) (string, error) {
	nodeEntry, err := buildMegaCommitNode(sess.masterKey, fullKey, fileAESKey, completionToken, fileName)
	if err != nil {
		return "", err
	}
	pArr, err := m.apiRequest(ctx, sess.sid, map[string]any{
		"a": "p",
		"t": parentHandle,
		"n": []map[string]any{nodeEntry},
	})
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFileFromFileWithContext: m.apiRequest failed: %v", err)
		return "", fmt.Errorf("mega commit upload (p) failed: %w", err)
	}
	var pRes struct {
		Nodes []megaRawNode `json:"f"`
	}
	if len(pArr) > 0 && json.Unmarshal(pArr[0], &pRes) == nil && len(pRes.Nodes) > 0 {
		return pRes.Nodes[0].Handle, nil
	}
	return "", nil
}

func (m *MegaManager) exportMegaShareURL(ctx context.Context, sid, createdHandle string, fullKey []byte) string {
	if createdHandle == "" {
		return "https://mega.nz/fm"
	}
	shareURL := fmt.Sprintf("https://mega.nz/fm/%s", createdHandle)
	if lArr, lErr := m.apiRequest(ctx, sid, map[string]any{"a": "l", "n": createdHandle}); lErr == nil && len(lArr) > 0 {
		var pubHandle string
		if json.Unmarshal(lArr[0], &pubHandle) == nil && pubHandle != "" {
			return fmt.Sprintf("https://mega.nz/file/%s#%s", pubHandle, megaBase64Encode(fullKey))
		}
	}
	return shareURL
}

func (m *MegaManager) finishMegaUpload(fileName, createdHandle, shareURL string, fileSize int64, startTime time.Time, progressFn config.HostUploadProgressFunc) map[string]any {
	if progressFn != nil {
		elapsed := time.Since(startTime).Seconds()
		var speed float64
		if elapsed > 0 {
			speed = float64(fileSize) / elapsed
		}
		progressFn(fileSize, fileSize, speed, 100.0)
	}
	logger.Infof("[MEGA] Upload completed: %s (Handle=%s, URL=%s)", fileName, createdHandle, shareURL)
	cache.InvalidateHostConfigCache("mega", &m.Config)
	return map[string]any{"status": 200, "filecode": createdHandle, "filename": fileName, "url": shareURL}
}
