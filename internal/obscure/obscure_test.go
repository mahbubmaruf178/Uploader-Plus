package obscure

import (
	"testing"
)

func TestObscureAndReveal(t *testing.T) {
	cases := []string{
		"admin",
		"password123",
		"Super$ecret!Key#2026",
		"a",
		"This is a longer test password to ensure CTR stream encryption works properly across blocks.",
	}

	for _, tc := range cases {
		obscured := Obscure(tc)
		if obscured == "" {
			t.Fatalf("Expected non-empty obscured string for %q", tc)
		}
		if obscured == tc {
			t.Fatalf("Obscured string should not match plaintext for %q", tc)
		}

		revealed := Reveal(obscured)
		if revealed != tc {
			t.Fatalf("Reveal mismatch: expected %q, got %q", tc, revealed)
		}
	}
}

func TestObscureEmpty(t *testing.T) {
	if Obscure("") != "" {
		t.Fatalf("Expected empty output for empty input")
	}
	if Reveal("") != "" {
		t.Fatalf("Expected empty output for empty input")
	}
}

func TestRevealPlaintextFallback(t *testing.T) {
	// A short plain string that isn't valid base64 or shorter than aes.BlockSize should be returned as-is
	plain := "plain-text"
	if Reveal(plain) != plain {
		t.Fatalf("Expected short non-obscured text to return unchanged, got %q", Reveal(plain))
	}
}
