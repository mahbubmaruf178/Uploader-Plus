package desktop

import (
	"bytes"
	"image/png"
	"testing"
)

func TestAppIconPNG(t *testing.T) {
	data := AppIconPNG()
	if len(data) == 0 {
		t.Fatal("AppIconPNG returned empty byte slice")
	}

	img, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("AppIconPNG produced invalid PNG: %v", err)
	}
	b := img.Bounds()
	if b.Dx() != 64 || b.Dy() != 64 {
		t.Fatalf("expected 64x64 icon, got %dx%d", b.Dx(), b.Dy())
	}
}
