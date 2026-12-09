package obscure

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"io"
	"strings"
	"uploaderplus/pkg/logger"
)

// rcloneHardcodedKey is the standard 256-bit AES key used across rclone to obscure secrets.
var rcloneHardcodedKey = []byte{
	0x9c, 0x93, 0x5b, 0x48, 0x73, 0x0a, 0x55, 0x4d,
	0x6b, 0xfd, 0x7c, 0x63, 0xc8, 0x86, 0xa9, 0x2b,
	0xd3, 0x90, 0x19, 0x8e, 0xb8, 0x12, 0x8a, 0xfb,
	0xf4, 0xde, 0x16, 0x2b, 0x8b, 0x95, 0xf6, 0x38,
}

// Obscure encrypts a plaintext string using AES-256-CTR with the standard rclone hardcoded key
// and returns a URL-safe Base64 encoded string without padding.
func Obscure(plaintext string) string {
	if plaintext == "" {
		return ""
	}
	out, err := MustObscure(plaintext)
	if err != nil {
		logger.Errorf("[Config] Obscure: MustObscure failed: %v", err)
		return plaintext
	}
	return out
}

// Reveal decrypts an rclone obscured string using AES-256-CTR.
// If the input cannot be decoded or is not an obscured secret, the input is returned unchanged.
func Reveal(obscured string) string {
	raw := strings.TrimSpace(obscured)
	if raw == "" {
		return ""
	}
	out, err := MustReveal(raw)
	if err != nil {
		return raw
	}
	return out
}

// MustObscure encrypts plaintext using AES-256-CTR and returns the obscured string or an error.
func MustObscure(plaintext string) (string, error) {
	if plaintext == "" {
		return "", nil
	}
	block, err := aes.NewCipher(rcloneHardcodedKey)
	if err != nil {
		logger.Errorf("[Config] MustObscure: aes.NewCipher failed: %v", err)
		return "", err
	}
	buf := make([]byte, aes.BlockSize+len(plaintext))
	iv := buf[:aes.BlockSize]
	if _, err := io.ReadFull(rand.Reader, iv); err != nil {
		logger.Errorf("[Config] MustObscure: io.ReadFull failed: %v", err)
		return "", err
	}
	stream := cipher.NewCTR(block, iv)
	stream.XORKeyStream(buf[aes.BlockSize:], []byte(plaintext))
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// MustReveal decrypts an rclone obscured string or returns an error if decoding fails.
func MustReveal(obscured string) (string, error) {
	raw := strings.TrimSpace(obscured)
	if raw == "" {
		return "", nil
	}
	buf, err := base64.RawURLEncoding.DecodeString(raw)
	if err != nil {
		return "", err
	}
	if len(buf) < aes.BlockSize {
		return "", errors.New("ciphertext too short to be an obscured secret")
	}
	block, err := aes.NewCipher(rcloneHardcodedKey)
	if err != nil {
		logger.Errorf("[Config] MustReveal: aes.NewCipher failed: %v", err)
		return "", err
	}
	iv := buf[:aes.BlockSize]
	ciphertext := buf[aes.BlockSize:]
	stream := cipher.NewCTR(block, iv)
	plaintext := make([]byte, len(ciphertext))
	stream.XORKeyStream(plaintext, ciphertext)
	return string(plaintext), nil
}
