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
	r := float64(size) * 0.25 // rounded corner radius

	lerp := func(a, b, t float64) uint8 {
		v := a + (b-a)*t
		if v < 0 {
			v = 0
		} else if v > 255 {
			v = 255
		}
		return uint8(math.Round(v))
	}

	// 1. Rounded square background with indigo (#3730A3) -> violet (#7C3AED) -> rose (#F43F5E) gradient
	for y := 0; y < size; y++ {
		for x := 0; x < size; x++ {
			fx, fy := float64(x)+0.5, float64(y)+0.5
			dx := math.Max(math.Max(r-fx, fx-(float64(size)-r)), 0)
			dy := math.Max(math.Max(r-fy, fy-(float64(size)-r)), 0)
			dist := math.Hypot(dx, dy)
			if dist > r+0.6 {
				continue
			}

			alpha := uint8(255)
			if dist > r-0.6 {
				cov := (r + 0.6 - dist) / 1.2
				if cov < 0 {
					cov = 0
				} else if cov > 1 {
					cov = 1
				}
				alpha = uint8(math.Round(cov * 255))
			}

			t := (fx + fy) / (2.0 * float64(size))
			var cr, cg, cb uint8
			if t < 0.5 {
				u := t * 2.0
				cr = lerp(55, 124, u)
				cg = lerp(48, 58, u)
				cb = lerp(163, 237, u)
			} else {
				u := (t - 0.5) * 2.0
				cr = lerp(124, 244, u)
				cg = lerp(58, 63, u)
				cb = lerp(237, 94, u)
			}

			// Subtle top-left gloss highlight
			gDist := math.Hypot(fx-float64(size)*0.22, fy-float64(size)*0.18) / float64(size)
			if gDist < 0.65 {
				boost := (1.0 - gDist/0.65) * 32.0
				cr = lerp(float64(cr), 255, boost/255.0)
				cg = lerp(float64(cg), 255, boost/255.0)
				cb = lerp(float64(cb), 255, boost/255.0)
			}

			img.SetNRGBA(x, y, color.NRGBA{R: cr, G: cg, B: cb, A: alpha})
		}
	}

	// Helper to draw thick rounded capsule segments for "U" and "+"
	drawSeg := func(x1, y1, x2, y2, radius float64, c color.NRGBA) {
		minX := int(math.Floor(math.Min(x1, x2) - radius - 1))
		maxX := int(math.Ceil(math.Max(x1, x2) + radius + 1))
		minY := int(math.Floor(math.Min(y1, y2) - radius - 1))
		maxY := int(math.Ceil(math.Max(y1, y2) + radius + 1))
		vx, vy := x2-x1, y2-y1
		vlen2 := vx*vx + vy*vy
		for y := minY; y <= maxY; y++ {
			if y < 0 || y >= size {
				continue
			}
			for x := minX; x <= maxX; x++ {
				if x < 0 || x >= size {
					continue
				}
				px, py := float64(x)+0.5, float64(y)+0.5
				t := 0.0
				if vlen2 > 0 {
					t = ((px-x1)*vx + (py-y1)*vy) / vlen2
					if t < 0 {
						t = 0
					} else if t > 1 {
						t = 1
					}
				}
				d := math.Hypot(px-(x1+t*vx), py-(y1+t*vy))
				if d <= radius+0.6 {
					cov := 1.0
					if d > radius-0.6 {
						cov = (radius + 0.6 - d) / 1.2
						if cov < 0 {
							cov = 0
						} else if cov > 1 {
							cov = 1
						}
					}
					bg := img.NRGBAAt(x, y)
					outR := lerp(float64(bg.R), float64(c.R), cov)
					outG := lerp(float64(bg.G), float64(c.G), cov)
					outB := lerp(float64(bg.B), float64(c.B), cov)
					img.SetNRGBA(x, y, color.NRGBA{R: outR, G: outG, B: outB, A: bg.A})
				}
			}
		}
	}

	s := float64(size) / 64.0
	white := color.NRGBA{R: 255, G: 255, B: 255, A: 255}
	gold := color.NRGBA{R: 253, G: 224, B: 71, A: 255}

	// Bold "U" monogram (left + right vertical stems + bottom arc)
	drawSeg(17*s, 21*s, 17*s, 36*s, 3.0*s, white)
	drawSeg(35*s, 21*s, 35*s, 36*s, 3.0*s, white)
	// Smooth bottom U curve sampled in 12 segments
	cx, cy, ur := 26.0*s, 36.0*s, 9.0*s
	prevX, prevY := cx-ur, cy
	for i := 1; i <= 12; i++ {
		ang := math.Pi * float64(i) / 12.0
		nx := cx - math.Cos(ang)*ur
		ny := cy + math.Sin(ang)*ur
		drawSeg(prevX, prevY, nx, ny, 3.0*s, white)
		prevX, prevY = nx, ny
	}

	// Crisp gold "+" emblem
	drawSeg(42*s, 28*s, 53*s, 28*s, 2.6*s, gold)
	drawSeg(47.5*s, 22.5*s, 47.5*s, 33.5*s, 2.6*s, gold)

	var buf bytes.Buffer
	_ = png.Encode(&buf, img)
	return buf.Bytes()
}
