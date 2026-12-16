package mega

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha512"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	mathrand "math/rand"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"uploaderplus/internal/config"

	"uploaderplus/internal/cache"
	"uploaderplus/internal/obscure"
	"uploaderplus/internal/progress"
	"uploaderplus/pkg/logger"
)

const (
	megaAPIEndpoint = "https://g.api.mega.co.nz/cs"
	megaDefaultUA   = "rclone/v1.68.2"
	megaNodeFile    = 0
	megaNodeFolder  = 1
	megaNodeRoot    = 2
	megaNodeInbox   = 3
	megaNodeTrash   = 4
)

type MegaFolder struct {
	ID    string `json:"id"`
	FldID string `json:"fld_id"`
	Name  string `json:"name"`
	Code  string `json:"code"`
}

type MegaFile struct {
	ID          string `json:"id"`
	FileCode    string `json:"file_code"`
	Linkid      string `json:"linkid"`
	Name        string `json:"name"`
	Title       string `json:"title"`
	Size        int64  `json:"size"`
	MimeType    string `json:"mime_type"`
	DownloadURL string `json:"download_url"`
	SingleImg   string `json:"single_img"`
	Uploaded    string `json:"uploaded"`
	FldID       string `json:"fld_id"`
}

type MegaListResult struct {
	Folders []MegaFolder `json:"folders"`
	Files   []MegaFile   `json:"files"`
}

type MegaListResponse struct {
	Msg    string         `json:"msg"`
	Status int            `json:"status"`
	Result MegaListResult `json:"result"`
}

type megaSession struct {
	sid       string
	masterKey []byte
	rootID    string
	expiresAt time.Time
}

type megaRawNode struct {
	Handle     string `json:"h"`
	Parent     string `json:"p"`
	User       string `json:"u"`
	Type       int    `json:"t"`
	Attributes string `json:"a"`
	Key        string `json:"k"`
	Size       int64  `json:"s"`
	Timestamp  int64  `json:"ts"`
}

type megaDecodedNode struct {
	Handle    string
	Parent    string
	Type      int
	Name      string
	Size      int64
	Timestamp int64
	AttrKey   []byte // 16-byte key used for attributes
	FullKey   []byte // 16-byte for folder, 32-byte for file
}

var (
	megaSessionCache   = make(map[string]megaSession)
	megaSessionCacheMu sync.Mutex
	megaSeqCounter     uint64 = uint64(mathrand.Int31())
)

// MegaManager implements domain.HostFileManager modeled after github.com/rclone/rclone/backend/mega.
type MegaManager struct {
	Config config.UploadConfig
	Client *http.Client
}

// NewMegaManager creates a new MEGA host manager instance.
func NewMegaManager(cfg config.UploadConfig) *MegaManager {
	return &MegaManager{
		Config: cfg,
		Client: &http.Client{Timeout: 0},
	}
}

func megaBase64Encode(data []byte) string {
	return base64.RawURLEncoding.EncodeToString(data)
}

func megaBase64Decode(s string) ([]byte, error) {
	s = strings.TrimSpace(s)
	s = strings.TrimRight(s, "=")
	s = strings.ReplaceAll(s, "+", "-")
	s = strings.ReplaceAll(s, "/", "_")
	return base64.RawURLEncoding.DecodeString(s)
}

func aesECBEncrypt(key, plaintext []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		logger.Errorf("[MEGA] aesECBEncrypt: aes.NewCipher failed: %v", err)
		return nil, err
	}
	if len(plaintext)%aes.BlockSize != 0 {
		pad := aes.BlockSize - (len(plaintext) % aes.BlockSize)
		plaintext = append(plaintext, make([]byte, pad)...)
	}
	out := make([]byte, len(plaintext))
	for i := 0; i < len(plaintext); i += aes.BlockSize {
		block.Encrypt(out[i:i+aes.BlockSize], plaintext[i:i+aes.BlockSize])
	}
	return out, nil
}

func aesECBDecrypt(key, ciphertext []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		logger.Errorf("[MEGA] aesECBDecrypt: aes.NewCipher failed: %v", err)
		return nil, err
	}
	if len(ciphertext)%aes.BlockSize != 0 {
		return nil, fmt.Errorf("invalid ECB ciphertext length %d", len(ciphertext))
	}
	out := make([]byte, len(ciphertext))
	for i := 0; i < len(ciphertext); i += aes.BlockSize {
		block.Decrypt(out[i:i+aes.BlockSize], ciphertext[i:i+aes.BlockSize])
	}
	return out, nil
}

func aesCBCEncryptZeroIV(key, plaintext []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		logger.Errorf("[MEGA] aesCBCEncryptZeroIV: aes.NewCipher failed: %v", err)
		return nil, err
	}
	if len(plaintext)%aes.BlockSize != 0 {
		pad := aes.BlockSize - (len(plaintext) % aes.BlockSize)
		plaintext = append(plaintext, make([]byte, pad)...)
	}
	out := make([]byte, len(plaintext))
	iv := make([]byte, aes.BlockSize)
	mode := cipher.NewCBCEncrypter(block, iv)
	mode.CryptBlocks(out, plaintext)
	return out, nil
}

func aesCBCDecryptZeroIV(key, ciphertext []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		logger.Errorf("[MEGA] aesCBCDecryptZeroIV: aes.NewCipher failed: %v", err)
		return nil, err
	}
	if len(ciphertext) == 0 || len(ciphertext)%aes.BlockSize != 0 {
		return nil, fmt.Errorf("invalid CBC ciphertext length %d", len(ciphertext))
	}
	out := make([]byte, len(ciphertext))
	iv := make([]byte, aes.BlockSize)
	mode := cipher.NewCBCDecrypter(block, iv)
	mode.CryptBlocks(out, ciphertext)
	return out, nil
}

// pbkdf2SHA512 implements RFC 2898 PBKDF2 with HMAC-SHA512 for MEGA v2 accounts.
func pbkdf2SHA512(password, salt []byte, iter, keyLen int) []byte {
	prf := hmac.New(sha512.New, password)
	hashLen := prf.Size()
	numBlocks := (keyLen + hashLen - 1) / hashLen

	var buf [4]byte
	dk := make([]byte, 0, numBlocks*hashLen)
	u := make([]byte, hashLen)

	for block := 1; block <= numBlocks; block++ {
		prf.Reset()
		prf.Write(salt)
		binary.BigEndian.PutUint32(buf[:], uint32(block))
		prf.Write(buf[:])
		dk = prf.Sum(dk)
		t := dk[len(dk)-hashLen:]
		copy(u, t)

		for n := 2; n <= iter; n++ {
			prf.Reset()
			prf.Write(u)
			u = prf.Sum(u[:0])
			for x := range u {
				t[x] ^= u[x]
			}
		}
	}
	return dk[:keyLen]
}

// megaPrepareKeyV1 derives the 16-byte password key for MEGA v1 accounts.
func megaPrepareKeyV1(pass []byte) []byte {
	pkey := []byte{0x93, 0xC4, 0x67, 0xE3, 0x7D, 0xB0, 0xC7, 0xA4, 0xD1, 0xBE, 0x3F, 0x81, 0x01, 0x52, 0xCB, 0x56}
	if len(pass)%16 != 0 {
		pad := 16 - (len(pass) % 16)
		pass = append(pass, make([]byte, pad)...)
	}
	for r := 0; r < 65536; r++ {
		for idx := 0; idx < len(pass); idx += 16 {
			block, err := aes.NewCipher(pass[idx : idx+16])
			if err == nil {
				block.Encrypt(pkey, pkey)
			}
		}
	}
	return pkey
}

// megaStringHash computes the 8-byte user hash (uh) for MEGA v1 accounts.
func megaStringHash(email string, aesKey []byte) []byte {
	s := []byte(strings.ToLower(strings.TrimSpace(email)))
	if len(s)%16 != 0 {
		pad := 16 - (len(s) % 16)
		s = append(s, make([]byte, pad)...)
	}
	mac := make([]byte, 16)
	block, err := aes.NewCipher(aesKey)
	if err != nil {
		logger.Errorf("[MEGA] megaStringHash: aes.NewCipher failed: %v", err)
		return nil
	}
	for i := 0; i < len(s); i += 16 {
		for j := 0; j < 16; j++ {
			mac[j] ^= s[i+j]
		}
		block.Encrypt(mac, mac)
	}
	for i := 1; i < 16384; i++ {
		block.Encrypt(mac, mac)
	}
	out := make([]byte, 8)
	copy(out[0:4], mac[0:4])
	copy(out[4:8], mac[8:12])
	return out
}

// parseMegaMPI reads a big.Int encoded in MEGA's MPI format (2-byte bit length + big-endian bytes).
func parseMegaMPI(b []byte) (*big.Int, []byte, error) {
	if len(b) < 2 {
		return nil, nil, fmt.Errorf("MPI buffer too short")
	}
	bitLen := int(binary.BigEndian.Uint16(b[:2]))
	byteLen := (bitLen + 7) / 8
	if len(b) < 2+byteLen {
		return nil, nil, fmt.Errorf("MPI truncated: need %d bytes, have %d", byteLen, len(b)-2)
	}
	val := new(big.Int).SetBytes(b[2 : 2+byteLen])
	return val, b[2+byteLen:], nil
}

func (m *MegaManager) apiRequest(ctx context.Context, sid string, reqObj any) ([]json.RawMessage, error) {
	seq := atomic.AddUint64(&megaSeqCounter, 1)
	apiURL := fmt.Sprintf("%s?id=%d", megaAPIEndpoint, seq)
	if sid != "" {
		apiURL += "&sid=" + sid
	}

	payload, err := json.Marshal([]any{reqObj})
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.apiRequest: json.Marshal failed: %v", err)
		return nil, err
	}

	httpClient := &http.Client{Timeout: 45 * time.Second}
	for attempt := 0; attempt < 4; attempt++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, apiURL, bytes.NewReader(payload))
		if err != nil {
			logger.Errorf("[MEGA] MegaManager.apiRequest: http.NewRequestWithContext failed: %v", err)
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("User-Agent", megaDefaultUA)

		resp, err := httpClient.Do(req)
		if err != nil {
			logger.Errorf("[MEGA] MegaManager.apiRequest: httpClient.Do failed: %v", err)
			return nil, fmt.Errorf("mega API request failed: %w", err)
		}
		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()

		trimmed := bytes.TrimSpace(body)
		// Check if MEGA returned a negative integer error code like -3 (EAGAIN) or -9 (ENOENT)
		var singleErr int
		if err := json.Unmarshal(trimmed, &singleErr); err == nil && singleErr < 0 {
			if singleErr == -3 && attempt < 3 {
				select {
				case <-ctx.Done():
					return nil, ctx.Err()
				case <-time.After(time.Duration(attempt+1) * 500 * time.Millisecond):
				}
				continue
			}
			return nil, fmt.Errorf("mega API error code %d (%s)", singleErr, megaErrorName(singleErr))
		}

		var arr []json.RawMessage
		if err := json.Unmarshal(trimmed, &arr); err != nil {
			logger.Errorf("[MEGA] MegaManager.apiRequest: json.Unmarshal failed: %v", err)
			return nil, fmt.Errorf("mega invalid response %s: %w", string(trimmed), err)
		}
		if len(arr) > 0 {
			var elemErr int
			if json.Unmarshal(arr[0], &elemErr) == nil && elemErr < 0 {
				if elemErr == -3 && attempt < 3 {
					select {
					case <-ctx.Done():
						return nil, ctx.Err()
					case <-time.After(time.Duration(attempt+1) * 500 * time.Millisecond):
					}
					continue
				}
				return nil, fmt.Errorf("mega API error code %d (%s)", elemErr, megaErrorName(elemErr))
			}
		}
		return arr, nil
	}
	return nil, fmt.Errorf("mega API request failed after retries")
}

func megaErrorName(code int) string {
	switch code {
	case -1:
		return "EINTERNAL: internal error"
	case -2:
		return "EARGS: invalid arguments"
	case -3:
		return "EAGAIN: try again"
	case -4:
		return "ERATELIMIT: rate limit exceeded"
	case -6:
		return "ETOOMANY: too many concurrent connections"
	case -8:
		return "EEXIST: object already exists"
	case -9:
		return "ENOENT: invalid email/password or object not found"
	case -11:
		return "EACCESS: access denied"
	case -14:
		return "EKEY: decryption error"
	case -15:
		return "ESID: invalid or expired session"
	case -16:
		return "EBLOCKED: account blocked"
	case -17:
		return "EOVERQUOTA: storage quota exceeded"
	case -26:
		return "EMFAREQUIRED: two-factor authentication code required"
	default:
		return "MEGA error"
	}
}

func (m *MegaManager) sessionCacheKey() string {
	email := strings.ToLower(strings.TrimSpace(m.Config.Username))
	rawPass := strings.TrimSpace(m.Config.Pass)
	return fmt.Sprintf("mega|%s|%s", email, rawPass)
}

func (m *MegaManager) invalidateSession() {
	key := m.sessionCacheKey()
	megaSessionCacheMu.Lock()
	delete(megaSessionCache, key)
	megaSessionCacheMu.Unlock()
}

func isMegaESIDError(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "code -15") || strings.Contains(msg, "ESID")
}

func lookupCachedMegaSession(cacheKey string) (*megaSession, bool) {
	megaSessionCacheMu.Lock()
	defer megaSessionCacheMu.Unlock()
	if sess, ok := megaSessionCache[cacheKey]; ok && sess.sid != "" && time.Now().Before(sess.expiresAt) {
		return &sess, true
	}
	return nil, false
}

func storeCachedMegaSession(cacheKey string, sess megaSession) {
	megaSessionCacheMu.Lock()
	megaSessionCache[cacheKey] = sess
	megaSessionCacheMu.Unlock()
}

func megaPasswordCandidates(rawPass string) []string {
	passwords := []string{rawPass}
	if revealed := revealRcloneSecret(rawPass); revealed != "" && revealed != rawPass {
		passwords = append(passwords, revealed)
	}
	return passwords
}

func (m *MegaManager) fetchMegaPreLoginSalt(ctx context.Context, email string) ([]byte, error) {
	us0Arr, err := m.apiRequest(ctx, "", map[string]any{"a": "us0", "user": email})
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.getSession: m.apiRequest failed: %v", err)
		return nil, fmt.Errorf("mega pre-login (us0) failed: %w", err)
	}
	if len(us0Arr) == 0 {
		return nil, fmt.Errorf("mega pre-login returned empty response")
	}
	var us0Res struct {
		Version int    `json:"v"`
		Salt    string `json:"s"`
	}
	if err := json.Unmarshal(us0Arr[0], &us0Res); err != nil {
		logger.Errorf("[MEGA] MegaManager.getSession: json.Unmarshal failed: %v", err)
		return nil, fmt.Errorf("failed to parse mega us0 response: %w", err)
	}
	if us0Res.Version == 2 && us0Res.Salt != "" {
		saltBytes, err := megaBase64Decode(us0Res.Salt)
		if err != nil {
			logger.Errorf("[MEGA] MegaManager.getSession: megaBase64Decode failed: %v", err)
			return nil, fmt.Errorf("invalid mega v2 salt: %w", err)
		}
		return saltBytes, nil
	}
	return nil, nil
}

func deriveMegaPassKeyAndHash(email, password string, saltBytes []byte) ([]byte, []byte) {
	if len(saltBytes) > 0 {
		derived := pbkdf2SHA512([]byte(password), saltBytes, 100000, 32)
		return derived[:16], derived[16:32]
	}
	passKey := megaPrepareKeyV1([]byte(password))
	return passKey, megaStringHash(email, passKey)
}

func buildMegaUSPayload(email string, uh []byte, twoFA string) map[string]any {
	payload := map[string]any{
		"a":    "us",
		"user": email,
		"uh":   megaBase64Encode(uh),
	}
	if pin := strings.TrimSpace(twoFA); pin != "" {
		payload["mfa"] = pin
	}
	return payload
}

func decryptMegaSessionFromUS(passKey []byte, keyB64, privKB64, csid string) (string, []byte, error) {
	encMasterKey, err := megaBase64Decode(keyB64)
	if err != nil || len(encMasterKey) != 16 {
		return "", nil, fmt.Errorf("invalid mega master key")
	}
	masterKey, err := aesECBDecrypt(passKey, encMasterKey)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.getSession: aesECBDecrypt failed: %v", err)
		return "", nil, err
	}
	encPrivK, err := megaBase64Decode(privKB64)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.getSession: megaBase64Decode failed: %v", err)
		return "", nil, fmt.Errorf("invalid mega privk")
	}
	privK, err := aesECBDecrypt(masterKey, encPrivK)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.getSession: aesECBDecrypt failed: %v", err)
		return "", nil, err
	}
	sid, err := decryptMegaSessionID(privK, csid)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.getSession: decryptMegaSessionID failed: %v", err)
		return "", nil, err
	}
	return sid, masterKey, nil
}

func (m *MegaManager) loginMegaWithPassword(ctx context.Context, email, password string, saltBytes []byte) (*megaSession, error) {
	passKey, uh := deriveMegaPassKeyAndHash(email, password, saltBytes)
	usArr, err := m.apiRequest(ctx, "", buildMegaUSPayload(email, uh, m.Config.TwoFA))
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.getSession: m.apiRequest failed: %v", err)
		return nil, err
	}
	if len(usArr) == 0 {
		return nil, fmt.Errorf("mega login returned empty response")
	}
	var usRes struct {
		Key   string `json:"k"`
		PrivK string `json:"privk"`
		CSID  string `json:"csid"`
	}
	if err := json.Unmarshal(usArr[0], &usRes); err != nil {
		logger.Errorf("[MEGA] MegaManager.getSession: json.Unmarshal failed: %v", err)
		return nil, err
	}
	sid, masterKey, err := decryptMegaSessionFromUS(passKey, usRes.Key, usRes.PrivK, usRes.CSID)
	if err != nil {
		return nil, err
	}
	return &megaSession{sid: sid, masterKey: masterKey, expiresAt: time.Now().Add(45 * time.Minute)}, nil
}

func (m *MegaManager) getSession(ctx context.Context) (*megaSession, error) {
	email := strings.ToLower(strings.TrimSpace(m.Config.Username))
	rawPass := strings.TrimSpace(m.Config.Pass)
	if email == "" || rawPass == "" {
		return nil, fmt.Errorf("MEGA requires username (email) and password")
	}
	cacheKey := m.sessionCacheKey()
	if sess, ok := lookupCachedMegaSession(cacheKey); ok {
		return sess, nil
	}
	saltBytes, err := m.fetchMegaPreLoginSalt(ctx, email)
	if err != nil {
		return nil, err
	}
	var lastErr error
	for _, password := range megaPasswordCandidates(rawPass) {
		sess, err := m.loginMegaWithPassword(ctx, email, password, saltBytes)
		if err != nil {
			lastErr = err
			continue
		}
		storeCachedMegaSession(cacheKey, *sess)
		return sess, nil
	}
	return nil, fmt.Errorf("mega authentication failed: %w", lastErr)
}

// decryptMegaSessionID parses the RSA private key components (p, q, d) from privK,
// decrypts the MPI-encoded csid, and base64url-encodes the first 43 raw bytes (58 base64url chars).
func decryptMegaSessionID(privK []byte, csidEncoded string) (string, error) {
	pVal, rem, err := parseMegaMPI(privK)
	if err != nil {
		logger.Errorf("[MEGA] decryptMegaSessionID: parseMegaMPI failed: %v", err)
		return "", fmt.Errorf("invalid mega RSA p: %w", err)
	}
	qVal, rem, err := parseMegaMPI(rem)
	if err != nil {
		logger.Errorf("[MEGA] decryptMegaSessionID: parseMegaMPI failed: %v", err)
		return "", fmt.Errorf("invalid mega RSA q: %w", err)
	}
	dVal, _, err := parseMegaMPI(rem)
	if err != nil {
		logger.Errorf("[MEGA] decryptMegaSessionID: parseMegaMPI failed: %v", err)
		return "", fmt.Errorf("invalid mega RSA d: %w", err)
	}

	csidBytes, err := megaBase64Decode(csidEncoded)
	if err != nil {
		logger.Errorf("[MEGA] decryptMegaSessionID: megaBase64Decode failed: %v", err)
		return "", fmt.Errorf("invalid mega csid base64: %w", err)
	}
	cVal, _, err := parseMegaMPI(csidBytes)
	if err != nil {
		logger.Errorf("[MEGA] decryptMegaSessionID: parseMegaMPI failed: %v", err)
		return "", fmt.Errorf("invalid mega csid MPI: %w", err)
	}

	nVal := new(big.Int).Mul(pVal, qVal)
	if nVal.Sign() <= 0 {
		return "", fmt.Errorf("invalid mega RSA modulus")
	}
	mVal := new(big.Int).Exp(cVal, dVal, nVal)
	sidRaw := mVal.Bytes()
	if len(sidRaw) < 43 {
		padded := make([]byte, 43)
		copy(padded[43-len(sidRaw):], sidRaw)
		sidRaw = padded
	}
	// MEGA session IDs are the first 43 bytes of the decrypted RSA plaintext,
	// encoded as unpadded base64url (58 characters). Do not truncate the encoded string to 43 chars.
	return megaBase64Encode(sidRaw[:43]), nil
}

func decodeMegaNode(raw megaRawNode, masterKey []byte) megaDecodedNode {
	node := megaDecodedNode{
		Handle:    raw.Handle,
		Parent:    raw.Parent,
		Type:      raw.Type,
		Size:      raw.Size,
		Timestamp: raw.Timestamp,
		Name:      raw.Handle,
	}

	switch raw.Type {
	case megaNodeRoot:
		node.Name = "Cloud Drive"
		return node
	case megaNodeInbox:
		node.Name = "Inbox"
		return node
	case megaNodeTrash:
		node.Name = "Rubbish Bin"
		return node
	}

	if raw.Key == "" {
		return node
	}
	parts := strings.Split(raw.Key, "/")
	var keyPart string
	for _, p := range parts {
		if idx := strings.IndexByte(p, ':'); idx >= 0 {
			keyPart = p[idx+1:]
			break
		}
	}
	if keyPart == "" {
		return node
	}

	encKey, err := megaBase64Decode(keyPart)
	if err != nil || (len(encKey) != 16 && len(encKey) != 32) {
		return node
	}
	decKey, err := aesECBDecrypt(masterKey, encKey)
	if err != nil {
		logger.Errorf("[MEGA] decodeMegaNode: aesECBDecrypt failed: %v", err)
		return node
	}
	node.FullKey = decKey

	if len(decKey) == 32 {
		folded := make([]byte, 16)
		for i := 0; i < 16; i++ {
			folded[i] = decKey[i] ^ decKey[i+16]
		}
		node.AttrKey = folded
	} else {
		node.AttrKey = decKey
	}

	if raw.Attributes != "" && len(node.AttrKey) == 16 {
		if encAttr, err := megaBase64Decode(raw.Attributes); err == nil {
			if decAttr, err := aesCBCDecryptZeroIV(node.AttrKey, encAttr); err == nil {
				if bytes.HasPrefix(decAttr, []byte("MEGA{")) {
					clean := bytes.TrimRight(decAttr[4:], "\x00")
					var attrObj struct {
						Name string `json:"n"`
					}
					if json.Unmarshal(clean, &attrObj) == nil && attrObj.Name != "" {
						node.Name = attrObj.Name
					}
				}
			}
		}
	}
	return node
}

func encodeMegaAttributes(attrKey []byte, name string) (string, error) {
	attrJSON, err := json.Marshal(map[string]string{"n": name})
	if err != nil {
		logger.Errorf("[MEGA] encodeMegaAttributes: json.Marshal failed: %v", err)
		return "", err
	}
	plain := append([]byte("MEGA"), attrJSON...)
	enc, err := aesCBCEncryptZeroIV(attrKey, plain)
	if err != nil {
		logger.Errorf("[MEGA] encodeMegaAttributes: aesCBCEncryptZeroIV failed: %v", err)
		return "", err
	}
	return megaBase64Encode(enc), nil
}

type megaNodesCacheEntry struct {
	sess       *megaSession
	nodes      []megaDecodedNode
	rootHandle string
	expiresAt  time.Time
}

var (
	megaNodesCacheMu sync.Mutex
	megaNodesCache   = make(map[string]megaNodesCacheEntry)
)

func invalidateMegaNodesCache() {
	megaNodesCacheMu.Lock()
	megaNodesCache = make(map[string]megaNodesCacheEntry)
	megaNodesCacheMu.Unlock()
}

func (m *MegaManager) fetchAllNodes(ctx context.Context) (*megaSession, []megaDecodedNode, string, error) {
	sess, err := m.getSession(ctx)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.fetchAllNodes: m.getSession failed: %v", err)
		return nil, nil, "", err
	}

	accID, _ := cache.AccountCacheIdentityFromConfig(&m.Config)
	now := time.Now()
	megaNodesCacheMu.Lock()
	for k, entry := range megaNodesCache {
		if !now.Before(entry.expiresAt) {
			delete(megaNodesCache, k)
		}
	}
	if cached, ok := megaNodesCache[accID]; ok && now.Before(cached.expiresAt) && len(cached.nodes) > 0 {
		nodesCopy := append([]megaDecodedNode(nil), cached.nodes...)
		megaNodesCacheMu.Unlock()
		return sess, nodesCopy, cached.rootHandle, nil
	}
	megaNodesCacheMu.Unlock()

	arr, err := m.apiRequest(ctx, sess.sid, map[string]any{
		"a": "f",
		"c": 1,
	})
	if err != nil && isMegaESIDError(err) {
		logger.Errorf("[MEGA] MegaManager.fetchAllNodes: m.apiRequest failed: %v", err)
		m.invalidateSession()
		sess, err = m.getSession(ctx)
		if err != nil {
			logger.Errorf("[MEGA] MegaManager.fetchAllNodes: m.getSession failed: %v", err)
			return nil, nil, "", err
		}
		arr, err = m.apiRequest(ctx, sess.sid, map[string]any{
			"a": "f",
			"c": 1,
		})
	}
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.fetchAllNodes error: %v", err)
		return nil, nil, "", err
	}
	if len(arr) == 0 {
		return nil, nil, "", fmt.Errorf("mega get nodes returned empty response")
	}

	var fRes struct {
		Nodes []megaRawNode `json:"f"`
	}
	if err := json.Unmarshal(arr[0], &fRes); err != nil {
		logger.Errorf("[MEGA] MegaManager.fetchAllNodes: json.Unmarshal failed: %v", err)
		return nil, nil, "", fmt.Errorf("failed to parse mega nodes: %w", err)
	}

	nodes := make([]megaDecodedNode, 0, len(fRes.Nodes))
	var rootHandle string
	for _, rn := range fRes.Nodes {
		dn := decodeMegaNode(rn, sess.masterKey)
		if dn.Type == megaNodeRoot {
			rootHandle = dn.Handle
		}
		nodes = append(nodes, dn)
	}

	storeNow := time.Now()
	megaNodesCacheMu.Lock()
	for k, entry := range megaNodesCache {
		if !storeNow.Before(entry.expiresAt) {
			delete(megaNodesCache, k)
		}
	}
	megaNodesCache[accID] = megaNodesCacheEntry{
		sess:       sess,
		nodes:      nodes,
		rootHandle: rootHandle,
		expiresAt:  storeNow.Add(cache.DefaultFolderListCacheTTL),
	}
	megaNodesCacheMu.Unlock()

	return sess, nodes, rootHandle, nil
}

func (m *MegaManager) resolveTargetParent(folderID string, nodes []megaDecodedNode, rootHandle string) string {
	target := strings.TrimSpace(folderID)
	if target == "" || target == "0" || target == "/" || strings.EqualFold(target, "root") {
		target = strings.TrimSpace(m.Config.RootFolderID)
	}
	if target == "" || target == "0" || target == "/" || strings.EqualFold(target, "root") {
		return rootHandle
	}

	// Check if target matches an existing node handle directly
	for _, n := range nodes {
		if n.Handle == target {
			return n.Handle
		}
	}

	// Check if target matches a folder name under root
	cleanName := strings.Trim(target, "/")
	for _, n := range nodes {
		if n.Type == megaNodeFolder && n.Parent == rootHandle && strings.EqualFold(n.Name, cleanName) {
			return n.Handle
		}
	}

	return target
}

// GetMegaFiles lists files and folders from a MEGA account.
func GetMegaFiles(cfg config.UploadConfig, folderID string, noCache ...bool) (*MegaListResponse, error) {
	if cache.IsBypassCache(noCache) {
		invalidateMegaNodesCache()
	}
	mgr := NewMegaManager(cfg)
	return cache.CachedHostList("mega", &mgr.Config, folderID, noCache, func() (*MegaListResponse, error) {
		return mgr.ListFolder(context.Background(), folderID)
	})
}

func (m *MegaManager) ListFolder(ctx context.Context, folderID string) (*MegaListResponse, error) {
	_, nodes, rootHandle, err := m.fetchAllNodes(ctx)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.ListFolder: m.fetchAllNodes failed: %v", err)
		return nil, err
	}

	parentHandle := m.resolveTargetParent(folderID, nodes, rootHandle)
	out := &MegaListResponse{
		Msg:    "OK",
		Status: 200,
		Result: MegaListResult{
			Folders: make([]MegaFolder, 0),
			Files:   make([]MegaFile, 0),
		},
	}

	for _, n := range nodes {
		if n.Parent != parentHandle {
			continue
		}
		switch n.Type {
		case megaNodeFolder:
			out.Result.Folders = append(out.Result.Folders, MegaFolder{
				ID:    n.Handle,
				FldID: n.Handle,
				Name:  n.Name,
				Code:  n.Handle,
			})
		case megaNodeFile:
			upTime := ""
			if n.Timestamp > 0 {
				upTime = time.Unix(n.Timestamp, 0).UTC().Format(time.RFC3339)
			}
			dlURL := fmt.Sprintf("https://mega.nz/fm/%s", n.Handle)
			out.Result.Files = append(out.Result.Files, MegaFile{
				ID:          n.Handle,
				FileCode:    n.Handle,
				Linkid:      n.Handle,
				Name:        n.Name,
				Title:       n.Name,
				Size:        n.Size,
				MimeType:    "application/octet-stream",
				DownloadURL: dlURL,
				Uploaded:    upTime,
				FldID:       parentHandle,
			})
		}
	}

	logger.Infof("[MEGA] Listed parent=%s: Folders=%d Files=%d", parentHandle, len(out.Result.Folders), len(out.Result.Files))
	return out, nil
}

func (m *MegaManager) GetFiles(folderID string) (any, error) {
	resp, err := m.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.GetFiles: m.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Files, len(resp.Result.Files), "", false), nil
}

func (m *MegaManager) GetFolders(folderID string) (any, error) {
	resp, err := m.ListFolder(context.Background(), folderID)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.GetFolders: m.ListFolder failed: %v", err)
		return nil, err
	}
	return config.NewPaginatedList(resp.Result.Folders, len(resp.Result.Folders), "", false), nil
}

func (m *MegaManager) CreateFolder(parentID string, name string) error {
	cleanName := strings.TrimSpace(name)
	if cleanName == "" {
		return fmt.Errorf("folder name is required")
	}
	ctx := context.Background()
	sess, nodes, rootHandle, err := m.fetchAllNodes(ctx)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.CreateFolder: m.fetchAllNodes failed: %v", err)
		return err
	}
	parentHandle := m.resolveTargetParent(parentID, nodes, rootHandle)

	folderKey := make([]byte, 16)
	if _, err := rand.Read(folderKey); err != nil {
		logger.Errorf("[MEGA] MegaManager.CreateFolder: rand.Read failed: %v", err)
		return err
	}
	encAttr, err := encodeMegaAttributes(folderKey, cleanName)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.CreateFolder: encodeMegaAttributes failed: %v", err)
		return err
	}
	encKey, err := aesECBEncrypt(sess.masterKey, folderKey)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.CreateFolder: aesECBEncrypt failed: %v", err)
		return err
	}

	_, err = m.apiRequest(ctx, sess.sid, map[string]any{
		"a": "p",
		"t": parentHandle,
		"n": []map[string]any{
			{
				"h": "xxxxxxxx",
				"t": megaNodeFolder,
				"a": encAttr,
				"k": megaBase64Encode(encKey),
			},
		},
	})
	if err == nil {
		cache.InvalidateHostConfigCache("mega", &m.Config)
	}
	return err
}

func (m *MegaManager) RenameFile(fileID string, newName string) error {
	cleanID := strings.TrimSpace(fileID)
	cleanName := strings.TrimSpace(newName)
	if cleanID == "" || cleanName == "" {
		return fmt.Errorf("fileID and newName are required")
	}
	ctx := context.Background()
	sess, nodes, _, err := m.fetchAllNodes(ctx)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.RenameFile: m.fetchAllNodes failed: %v", err)
		return err
	}

	var targetNode *megaDecodedNode
	for i := range nodes {
		if nodes[i].Handle == cleanID {
			targetNode = &nodes[i]
			break
		}
	}
	if targetNode == nil || len(targetNode.AttrKey) != 16 {
		return fmt.Errorf("mega node %s not found or missing attribute key", cleanID)
	}

	encAttr, err := encodeMegaAttributes(targetNode.AttrKey, cleanName)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.RenameFile: encodeMegaAttributes failed: %v", err)
		return err
	}

	_, err = m.apiRequest(ctx, sess.sid, map[string]any{
		"a":  "a",
		"n":  cleanID,
		"at": encAttr,
	})
	if err == nil {
		cache.InvalidateHostConfigCache("mega", &m.Config)
	}
	return err
}

func (m *MegaManager) RenameFolder(folderID string, newName string) error {
	return m.RenameFile(folderID, newName)
}

func (m *MegaManager) DeleteFile(fileID string) error {
	cleanID := strings.TrimSpace(fileID)
	if cleanID == "" {
		return fmt.Errorf("fileID is required")
	}
	ctx := context.Background()
	sess, err := m.getSession(ctx)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.DeleteFile: m.getSession failed: %v", err)
		return err
	}
	_, err = m.apiRequest(ctx, sess.sid, map[string]any{
		"a": "d",
		"n": cleanID,
	})
	if err != nil && isMegaESIDError(err) {
		logger.Errorf("[MEGA] MegaManager.DeleteFile: m.apiRequest failed: %v", err)
		m.invalidateSession()
		sess, err = m.getSession(ctx)
		if err != nil {
			logger.Errorf("[MEGA] MegaManager.DeleteFile: m.getSession failed: %v", err)
			return err
		}
		_, err = m.apiRequest(ctx, sess.sid, map[string]any{
			"a": "d",
			"n": cleanID,
		})
	}
	if err == nil {
		cache.InvalidateHostConfigCache("mega", &m.Config)
	}
	return err
}

func (m *MegaManager) DeleteFolder(folderID string) error {
	return m.DeleteFile(folderID)
}

func (m *MegaManager) UploadFile(filename string, fileData []byte) (any, error) {
	tmpDir := os.TempDir()
	tmpFile := filepath.Join(tmpDir, fmt.Sprintf("mega_up_%d_%s", time.Now().UnixNano(), filepath.Base(filename)))
	if err := os.WriteFile(tmpFile, fileData, 0600); err != nil {
		logger.Errorf("[MEGA] MegaManager.UploadFile: os.WriteFile failed: %v", err)
		return nil, err
	}
	defer os.Remove(tmpFile)
	return m.UploadFileFromFile(tmpFile, "", nil)
}

func (m *MegaManager) UploadFileFromFile(filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	return m.UploadFileFromFileWithContext(context.Background(), filePath, folderID, progressFn)
}

// megaChunkSizes returns the progressive chunk (offset, size) schedule mandated by MEGA's upload protocol.
func megaChunkSizes(fileSize int64) [][2]int64 {
	if fileSize == 0 {
		return [][2]int64{{0, 0}}
	}
	var chunks [][2]int64
	var offset int64
	for i := 1; offset < fileSize; i++ {
		var sz int64
		if i <= 8 {
			sz = int64(i) * 131072 // 128 KiB * i (up to 1 MiB)
		} else {
			sz = 1048576 // 1 MiB thereafter
		}
		if offset+sz > fileSize {
			sz = fileSize - offset
		}
		chunks = append(chunks, [2]int64{offset, sz})
		offset += sz
	}
	return chunks
}

var megaMACScratchPool = sync.Pool{
	New: func() any {
		b := make([]byte, 1048576)
		return &b
	},
}

// computeMegaChunkMAC computes MEGA's CBC-MAC (IV = nonce || nonce, zero-padded final block) over chunk.
func computeMegaChunkMAC(block cipher.Block, nonce []byte, chunk []byte) [16]byte {
	var iv [16]byte
	copy(iv[0:8], nonce)
	copy(iv[8:16], nonce)

	if len(chunk) == 0 {
		return iv
	}

	fullLen := len(chunk) &^ 15
	rem := len(chunk) - fullLen

	cbc := cipher.NewCBCEncrypter(block, iv[:])
	var mac [16]byte

	if fullLen > 0 {
		bufPtr := megaMACScratchPool.Get().(*[]byte)
		scratch := *bufPtr
		if cap(scratch) < fullLen {
			scratch = make([]byte, fullLen)
		} else {
			scratch = scratch[:fullLen]
		}
		cbc.CryptBlocks(scratch, chunk[:fullLen])
		if rem == 0 {
			copy(mac[:], scratch[fullLen-16:fullLen])
		}
		if cap(scratch) <= 2*1048576 {
			*bufPtr = scratch[:cap(scratch)]
			megaMACScratchPool.Put(bufPtr)
		}
	}

	if rem > 0 {
		var lastBlk [16]byte
		copy(lastBlk[:], chunk[fullLen:])
		cbc.CryptBlocks(mac[:], lastBlk[:])
	}

	return mac
}

// UploadFileFromFileWithContext encrypts and uploads a file to MEGA in chunks, commits the node, and exports a public link.
func (m *MegaManager) UploadFileFromFileWithContext(ctx context.Context, filePath string, folderID string, progressFn config.HostUploadProgressFunc) (any, error) {
	f, fileSize, fileName, err := openMegaUploadFile(filePath)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	sess, parentHandle, uploadURL, err := m.initMegaUpload(ctx, folderID, fileSize)
	if err != nil {
		return nil, err
	}
	fileAESKey, nonce, block, err := newMegaUploadCipher()
	if err != nil {
		return nil, err
	}
	st, startTime := newMegaChunkUploadState(fileSize, uploadURL, block, nonce, progressFn)
	completionToken, err := m.uploadMegaChunks(ctx, f, fileSize, st)
	if err != nil {
		return nil, err
	}
	fullKey := packMegaFullKey(fileAESKey, nonce, st.metaMAC)
	createdHandle, err := m.commitMegaNode(ctx, sess, parentHandle, completionToken, fullKey, fileAESKey, fileName)
	if err != nil {
		return nil, err
	}
	shareURL := m.exportMegaShareURL(ctx, sess.sid, createdHandle, fullKey)
	return m.finishMegaUpload(fileName, createdHandle, shareURL, fileSize, startTime, progressFn), nil
}

// DownloadFileToPath downloads and AES-CTR decrypts a MEGA file node by handle to dstFilePath.
func (m *MegaManager) DownloadFileToPath(ctx context.Context, fileHandle, dstFilePath string, progressCb config.HostUploadProgressFunc) error {
	sess, nodes, _, err := m.fetchAllNodes(ctx)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.DownloadFileToPath: m.fetchAllNodes failed: %v", err)
		return err
	}
	var targetNode *megaDecodedNode
	for i := range nodes {
		if nodes[i].Handle == fileHandle {
			targetNode = &nodes[i]
			break
		}
	}
	if targetNode == nil || len(targetNode.FullKey) < 32 {
		return fmt.Errorf("mega file node %q not found or missing decryption key", fileHandle)
	}

	rawRes, err := m.apiRequest(ctx, sess.sid, map[string]any{
		"a": "g",
		"g": 1,
		"n": fileHandle,
	})
	if err != nil || len(rawRes) == 0 {
		return fmt.Errorf("mega download URL request failed: %w", err)
	}
	var dlInfo struct {
		G string `json:"g"`
		S int64  `json:"s"`
	}
	if err := json.Unmarshal(rawRes[0], &dlInfo); err != nil || dlInfo.G == "" {
		return fmt.Errorf("mega did not return a download URL for %s", fileHandle)
	}

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodGet, dlInfo.G, nil)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.DownloadFileToPath: http.NewRequestWithContext failed: %v", err)
		return err
	}
	resp, err := m.Client.Do(httpReq)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.DownloadFileToPath: m.Client.Do failed: %v", err)
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("mega download HTTP %d", resp.StatusCode)
	}

	// Unpack 32-byte FullKey into 16-byte AES key and 8-byte nonce (IV = nonce || 00000000)
	k := targetNode.FullKey
	aesKey := make([]byte, 16)
	for i := 0; i < 16; i++ {
		aesKey[i] = k[i] ^ k[i+16]
	}
	iv := make([]byte, 16)
	copy(iv[0:8], k[16:24])

	block, err := aes.NewCipher(aesKey)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.DownloadFileToPath: aes.NewCipher failed: %v", err)
		return err
	}
	stream := cipher.NewCTR(block, iv)

	outFile, err := os.Create(dstFilePath)
	if err != nil {
		logger.Errorf("[MEGA] MegaManager.DownloadFileToPath: os.Create failed: %v", err)
		return err
	}
	defer outFile.Close()

	total := dlInfo.S
	if total <= 0 {
		total = resp.ContentLength
	}
	pr := &progress.HostProgressReader{
		HostName:   "MEGA-Download",
		Reader:     resp.Body,
		Total:      total,
		StartTime:  time.Now(),
		LastReport: time.Now(),
		ProgressFn: progressCb,
	}
	cipherReader := &cipher.StreamReader{S: stream, R: pr}
	_, err = io.Copy(outFile, cipherReader)
	return err
}

func init() {
	cache.SetMegaInvalidateHook(func(cfg ...*config.UploadConfig) {
		invalidateMegaNodesCache()
	})
}

func revealRcloneSecret(obscured string) string { return obscure.Reveal(obscured) }
