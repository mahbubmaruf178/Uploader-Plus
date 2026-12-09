package mega

import (
	"crypto/rand"
	"crypto/rsa"
	"encoding/binary"
	"math/big"
	"testing"
)

func TestMegaCryptoAndChunking(t *testing.T) {
	key := megaPrepareKeyV1([]byte("correct horse battery staple"))
	if len(key) != 16 {
		t.Fatalf("expected 16-byte AES key from megaPrepareKeyV1, got %d", len(key))
	}
	uh := megaStringHash("user@example.com", key)
	if len(uh) == 0 {
		t.Fatalf("expected non-empty megaStringHash")
	}

	derived := pbkdf2SHA512([]byte("password"), []byte("0123456789abcdef"), 10, 32)
	if len(derived) != 32 {
		t.Fatalf("expected 32-byte PBKDF2-HMAC-SHA512 output, got %d", len(derived))
	}

	chunks := megaChunkSizes(3 * 1024 * 1024)
	if len(chunks) == 0 {
		t.Fatalf("expected non-empty chunk schedule")
	}
	var total int64
	for _, ch := range chunks {
		if ch[0] != total {
			t.Fatalf("expected contiguous chunk offset %d, got %d", total, ch[0])
		}
		total += ch[1]
	}
	if total != 3*1024*1024 {
		t.Fatalf("expected total chunk size %d, got %d", 3*1024*1024, total)
	}
}

func encodeTestMegaMPI(n *big.Int) []byte {
	b := n.Bytes()
	bitLen := uint16(n.BitLen())
	out := make([]byte, 2+len(b))
	binary.BigEndian.PutUint16(out[:2], bitLen)
	copy(out[2:], b)
	return out
}

func TestMegaDecryptSessionID(t *testing.T) {
	priv, err := rsa.GenerateKey(rand.Reader, 1024)
	if err != nil {
		t.Fatalf("failed generating RSA key: %v", err)
	}
	pVal := priv.Primes[0]
	qVal := priv.Primes[1]
	dVal := priv.D

	var privK []byte
	privK = append(privK, encodeTestMegaMPI(pVal)...)
	privK = append(privK, encodeTestMegaMPI(qVal)...)
	privK = append(privK, encodeTestMegaMPI(dVal)...)
	if rem := len(privK) % 16; rem != 0 {
		privK = append(privK, make([]byte, 16-rem)...)
	}

	expectedSIDRaw := make([]byte, 43)
	for i := range expectedSIDRaw {
		expectedSIDRaw[i] = byte(i + 1)
	}
	plainBlock := make([]byte, 100)
	copy(plainBlock[:43], expectedSIDRaw)
	for i := 43; i < len(plainBlock); i++ {
		plainBlock[i] = 0x5A
	}

	mVal := new(big.Int).SetBytes(plainBlock)
	eVal := big.NewInt(int64(priv.PublicKey.E))
	cVal := new(big.Int).Exp(mVal, eVal, priv.PublicKey.N)
	csidEncoded := megaBase64Encode(encodeTestMegaMPI(cVal))

	sid, err := decryptMegaSessionID(privK, csidEncoded)
	if err != nil {
		t.Fatalf("decryptMegaSessionID failed: %v", err)
	}
	expectedSID := megaBase64Encode(expectedSIDRaw)
	if sid != expectedSID {
		t.Fatalf("expected 58-char base64url sid %q (len=%d), got %q (len=%d)", expectedSID, len(expectedSID), sid, len(sid))
	}
	if len(sid) != 58 {
		t.Fatalf("expected 58-char base64url sid for 43 bytes, got len=%d", len(sid))
	}
}
