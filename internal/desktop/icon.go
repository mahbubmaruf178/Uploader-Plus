package desktop

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"math"
	"sync"
)

var (
	cachedIconOnce sync.Once
	cachedIconPNG  []byte
)

// AppIconPNG returns a crisp 64x64 RGBA PNG icon matching the Uploader Plus brand gradient and "U+" emblem.
// Generated once in pure Go so Windows, Linux, and macOS window/tray icons work without external icon assets.
func AppIconPNG() []byte {
	cachedIconOnce.Do(func() {
		cachedIconPNG = RenderAppIconPNG(64)
	})
	return cachedIconPNG
}

// RenderAppIconPNG renders the Uploader Plus rounded gradient "U+" logo at the requested square pixel size.
func RenderAppIconPNG(size int) []byte {
	img := image.NewNRGBA(image.Rect(0, 0, size, size))
	drawIconBackground(img, size)
	drawIconEmblem(img, size)
	var buf bytes.Buffer
	_ = png.Encode(&buf, img)
	return buf.Bytes()
}

func lerpByte(a, b, t float64) uint8 {
	v := a + (b-a)*t
	if v < 0 {
		return 0
	}
	if v > 255 {
		return 255
	}
	return uint8(math.Round(v))
}

func roundedRectAlpha(fx, fy, size, r float64) (uint8, bool) {
	dx := math.Max(math.Max(r-fx, fx-(size-r)), 0)
	dy := math.Max(math.Max(r-fy, fy-(size-r)), 0)
	dist := math.Hypot(dx, dy)
	if dist > r+0.6 {
		return 0, false
	}
	if dist <= r-0.6 {
		return 255, true
	}
	cov := math.Min(1, math.Max(0, (r+0.6-dist)/1.2))
	return uint8(math.Round(cov * 255)), true
}

func brandGradientColor(fx, fy, size float64) color.NRGBA {
	t := (fx + fy) / (2.0 * size)
	var cr, cg, cb uint8
	if t < 0.5 {
		u := t * 2.0
		cr, cg, cb = lerpByte(55, 124, u), lerpByte(48, 58, u), lerpByte(163, 237, u)
	} else {
		u := (t - 0.5) * 2.0
		cr, cg, cb = lerpByte(124, 244, u), lerpByte(58, 63, u), lerpByte(237, 94, u)
	}
	gDist := math.Hypot(fx-size*0.22, fy-size*0.18) / size
	if gDist < 0.65 {
		w := (1.0 - gDist/0.65) * 32.0 / 255.0
		cr, cg, cb = lerpByte(float64(cr), 255, w), lerpByte(float64(cg), 255, w), lerpByte(float64(cb), 255, w)
	}
	return color.NRGBA{R: cr, G: cg, B: cb}
}

func drawIconBackground(img *image.NRGBA, size int) {
	r, fSize := float64(size)*0.25, float64(size)
	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			fx, fy := float64(x)+0.5, float64(y)+0.5
			alpha, ok := roundedRectAlpha(fx, fy, fSize, r)
			if !ok {
				continue
			}
			c := brandGradientColor(fx, fy, fSize)
			c.A = alpha
			img.SetNRGBA(x, y, c)
		}
	}
}

func segmentCoverage(px, py, x1, y1, x2, y2, radius float64) float64 {
	vx, vy := x2-x1, y2-y1
	t := 0.0
	if vlen2 := vx*vx + vy*vy; vlen2 > 0 {
		t = math.Min(1, math.Max(0, ((px-x1)*vx+(py-y1)*vy)/vlen2))
	}
	d := math.Hypot(px-(x1+t*vx), py-(y1+t*vy))
	if d > radius+0.6 {
		return 0
	}
	if d <= radius-0.6 {
		return 1
	}
	return math.Min(1, math.Max(0, (radius+0.6-d)/1.2))
}

func drawIconSegment(img *image.NRGBA, size int, x1, y1, x2, y2, radius float64, c color.NRGBA) {
	minX := max(0, int(math.Floor(math.Min(x1, x2)-radius-1)))
	maxX := min(size-1, int(math.Ceil(math.Max(x1, x2)+radius+1)))
	minY := max(0, int(math.Floor(math.Min(y1, y2)-radius-1)))
	maxY := min(size-1, int(math.Ceil(math.Max(y1, y2)+radius+1)))
	for y := minY; y <= maxY; y++ {
		for x := minX; x <= maxX; x++ {
			if cov := segmentCoverage(float64(x)+0.5, float64(y)+0.5, x1, y1, x2, y2, radius); cov > 0 {
				bg := img.NRGBAAt(x, y)
				img.SetNRGBA(x, y, color.NRGBA{
					R: lerpByte(float64(bg.R), float64(c.R), cov),
					G: lerpByte(float64(bg.G), float64(c.G), cov),
					B: lerpByte(float64(bg.B), float64(c.B), cov),
					A: bg.A,
				})
			}
		}
	}
}

func drawIconEmblem(img *image.NRGBA, size int) {
	s := float64(size) / 64.0
	white := color.NRGBA{R: 255, G: 255, B: 255, A: 255}
	gold := color.NRGBA{R: 253, G: 224, B: 71, A: 255}
	drawIconSegment(img, size, 17*s, 21*s, 17*s, 36*s, 3.0*s, white)
	drawIconSegment(img, size, 35*s, 21*s, 35*s, 36*s, 3.0*s, white)
	cx, cy, ur := 26.0*s, 36.0*s, 9.0*s
	prevX, prevY := cx-ur, cy
	for i := 1; i <= 12; i++ {
		ang := math.Pi * float64(i) / 12.0
		nx, ny := cx-math.Cos(ang)*ur, cy+math.Sin(ang)*ur
		drawIconSegment(img, size, prevX, prevY, nx, ny, 3.0*s, white)
		prevX, prevY = nx, ny
	}
	drawIconSegment(img, size, 42*s, 28*s, 53*s, 28*s, 2.6*s, gold)
	drawIconSegment(img, size, 47.5*s, 22.5*s, 47.5*s, 33.5*s, 2.6*s, gold)
}
