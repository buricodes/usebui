package annotation

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	_ "image/png"
	"strconv"
)

const (
	overlayStroke     = 3
	overlayDigitScale = 4
	overlayQuality    = 85
)

var (
	overlayInk   = color.RGBA{R: 230, G: 0, B: 200, A: 255}
	overlayPaper = color.RGBA{R: 255, G: 255, B: 255, A: 255}
)

var digitGlyphs = [10][5]string{
	{"111", "101", "101", "101", "111"},
	{"010", "110", "010", "010", "111"},
	{"111", "001", "111", "100", "111"},
	{"111", "001", "111", "001", "111"},
	{"101", "101", "111", "001", "001"},
	{"111", "100", "111", "001", "111"},
	{"111", "100", "111", "101", "111"},
	{"111", "001", "001", "001", "001"},
	{"111", "101", "111", "101", "111"},
	{"111", "101", "111", "001", "111"},
}

type NumberedBox struct {
	Number int
	Box    [4]float64
}

func DrawNumberedBoxes(data []byte, boxes []NumberedBox) ([]byte, error) {
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, fmt.Errorf("annotation: decoding screenshot: %w", err)
	}
	canvas := image.NewRGBA(src.Bounds())
	draw.Draw(canvas, canvas.Bounds(), src, src.Bounds().Min, draw.Src)

	for _, b := range boxes {
		r := image.Rect(int(b.Box[0]), int(b.Box[1]), int(b.Box[2]), int(b.Box[3])).Intersect(canvas.Bounds())
		if r.Empty() {
			continue
		}
		outline(canvas, r)
		drawNumber(canvas, r.Min.X, r.Min.Y, b.Number)
	}

	var out bytes.Buffer
	if err := jpeg.Encode(&out, canvas, &jpeg.Options{Quality: overlayQuality}); err != nil {
		return nil, fmt.Errorf("annotation: encoding screenshot: %w", err)
	}
	return out.Bytes(), nil
}

func outline(canvas *image.RGBA, r image.Rectangle) {
	fill := func(rect image.Rectangle) {
		draw.Draw(canvas, rect.Intersect(canvas.Bounds()), &image.Uniform{C: overlayInk}, image.Point{}, draw.Src)
	}
	fill(image.Rect(r.Min.X, r.Min.Y, r.Max.X, r.Min.Y+overlayStroke))
	fill(image.Rect(r.Min.X, r.Max.Y-overlayStroke, r.Max.X, r.Max.Y))
	fill(image.Rect(r.Min.X, r.Min.Y, r.Min.X+overlayStroke, r.Max.Y))
	fill(image.Rect(r.Max.X-overlayStroke, r.Min.Y, r.Max.X, r.Max.Y))
}

func drawNumber(canvas *image.RGBA, x, y, n int) {
	digits := strconv.Itoa(n)
	glyphW, glyphH := 3*overlayDigitScale, 5*overlayDigitScale
	pad := overlayDigitScale
	label := image.Rect(x, y, x+len(digits)*(glyphW+pad)+pad, y+glyphH+2*pad)
	draw.Draw(canvas, label.Intersect(canvas.Bounds()), &image.Uniform{C: overlayInk}, image.Point{}, draw.Src)

	for i, ch := range digits {
		glyph := digitGlyphs[ch-'0']
		ox := x + pad + i*(glyphW+pad)
		for row, bits := range glyph {
			for col, bit := range bits {
				if bit != '1' {
					continue
				}
				px := image.Rect(
					ox+col*overlayDigitScale, y+pad+row*overlayDigitScale,
					ox+(col+1)*overlayDigitScale, y+pad+(row+1)*overlayDigitScale,
				)
				draw.Draw(canvas, px.Intersect(canvas.Bounds()), &image.Uniform{C: overlayPaper}, image.Point{}, draw.Src)
			}
		}
	}
}
