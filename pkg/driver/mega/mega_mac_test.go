package mega

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"testing"
)

func referenceMegaChunkMAC(block cipher.Block, nonce []byte, chunk []byte) [16]byte {
	var chunkMAC [16]byte
	copy(chunkMAC[0:8], nonce)
	copy(chunkMAC[8:16], nonce)

	for pos := 0; pos < len(chunk); pos += 16 {
		end := pos + 16
		var blk [16]byte
		if end <= len(chunk) {
			copy(blk[:], chunk[pos:end])
		} else {
			copy(blk[:], chunk[pos:])
		}
		for j := 0; j < 16; j++ {
			chunkMAC[j] ^= blk[j]
		}
		block.Encrypt(chunkMAC[:], chunkMAC[:])
	}
	return chunkMAC
}

func TestComputeMegaChunkMACMatchesReference(t *testing.T) {
	key := []byte{
		0x10, 0x21, 0x32, 0x43, 0x54, 0x65, 0x76, 0x87,
		0x98, 0xa9, 0xba, 0xcb, 0xdc, 0xed, 0xfe, 0x0f,
	}
	nonce := []byte{0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff, 0x11, 0x22}

	block, err := aes.NewCipher(key)
	if err != nil {
		t.Fatalf("aes.NewCipher failed: %v", err)
	}

	lengths := []int{0, 1, 15, 16, 17, 1024, 131072, 1048576}
	for _, length := range lengths {
		chunk := make([]byte, length)
		for i := range chunk {
			chunk[i] = byte((i*31 + 7) & 0xff)
		}
		chunkCopy := append([]byte(nil), chunk...)

		want := referenceMegaChunkMAC(block, nonce, chunk)
		got := computeMegaChunkMAC(block, nonce, chunk)

		if got != want {
			t.Fatalf("length %d: computeMegaChunkMAC = %x, want %x", length, got, want)
		}
		if !bytes.Equal(chunk, chunkCopy) {
			t.Fatalf("length %d: computeMegaChunkMAC mutated input chunk", length)
		}
	}
}
