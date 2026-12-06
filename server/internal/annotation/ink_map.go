package annotation

import (
	"bytes"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"math"
	"sort"
)

const (
	inkContrast        = 60
	axisSearchPx       = 14
	axisMinCoverage    = 0.5
	tickBandPx         = 9
	tickMinInk         = 4
	labelMinInkFrac    = 0.01
	labelsPresentShare = 0.5
	tickMatchRounds    = 4
)

type inkMap struct {
	w, h int
	ink  []bool
	rgb  [][3]uint8
}

func newInkMap(data []byte) (*inkMap, bool) {
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, false
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	lum := make([]float64, w*h)
	rgb := make([][3]uint8, w*h)
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			r, g, bl, _ := img.At(b.Min.X+x, b.Min.Y+y).RGBA()
			lum[y*w+x] = (0.299*float64(r) + 0.587*float64(g) + 0.114*float64(bl)) / 257
			rgb[y*w+x] = [3]uint8{uint8(r >> 8), uint8(g >> 8), uint8(bl >> 8)}
		}
	}
	sorted := append([]float64{}, lum...)
	sort.Float64s(sorted)
	background := sorted[len(sorted)/2]
	m := &inkMap{w: w, h: h, ink: make([]bool, w*h), rgb: rgb}
	for i, v := range lum {
		m.ink[i] = math.Abs(v-background) > inkContrast
	}
	return m, true
}

func (m *inkMap) at(x, y int) bool {
	if x < 0 || y < 0 || x >= m.w || y >= m.h {
		return false
	}
	return m.ink[y*m.w+x]
}

func (m *inkMap) count(x0, y0, x1, y1 int) (ink, total int) {
	for y := y0; y <= y1; y++ {
		for x := x0; x <= x1; x++ {
			if x < 0 || y < 0 || x >= m.w || y >= m.h {
				continue
			}
			total++
			if m.ink[y*m.w+x] {
				ink++
			}
		}
	}
	return ink, total
}

func (m *inkMap) axisLine(landmarks []frameLandmark, pixelAxis int) (float64, bool) {
	if len(landmarks) < 2 {
		return 0, false
	}
	along, across := pixelAxis, 1-pixelAxis
	lo, hi, mid := math.Inf(1), math.Inf(-1), 0.0
	for _, l := range landmarks {
		lo, hi = math.Min(lo, l.At[along]), math.Max(hi, l.At[along])
		mid += l.At[across]
	}
	mid /= float64(len(landmarks))
	best, bestCount := 0, 0
	for offset := -axisSearchPx; offset <= axisSearchPx; offset++ {
		line := int(math.Round(mid)) + offset
		count := 0
		for p := int(lo); p <= int(hi); p++ {
			x, y := p, line
			if pixelAxis == 1 {
				x, y = line, p
			}
			if m.at(x, y) {
				count++
			}
		}
		if count > bestCount {
			best, bestCount = line, count
		}
	}
	span := hi - lo + 1
	return float64(best), float64(bestCount) >= axisMinCoverage*span
}

func (m *inkMap) detectTicks(axisAt float64, pixelAxis int) []float64 {
	line := int(axisAt)
	start, stop := 0, m.w-1
	if pixelAxis == 1 {
		stop = m.h - 1
	}
	var ticks []float64
	runStart, runEnd := -1, -1
	flush := func() {
		if runStart >= 0 {
			ticks = append(ticks, float64(runStart+runEnd)/2)
		}
		runStart, runEnd = -1, -1
	}
	for p := start; p <= stop; p++ {
		var out, in int
		if pixelAxis == 0 {
			out, _ = m.count(p, line+2, p, line+tickBandPx)
			in, _ = m.count(p, line-tickBandPx, p, line-2)
		} else {
			out, _ = m.count(line-tickBandPx, p, line-2, p)
			in, _ = m.count(line+2, p, line+tickBandPx, p)
		}
		if max(out, in) >= tickMinInk {
			if runStart < 0 {
				runStart = p
			}
			runEnd = p
			continue
		}
		flush()
	}
	flush()
	return ticks
}

func (m *inkMap) matchTicks(a frameAxis, ticks []float64, pixelAxis int) frameAxis {
	if len(ticks) < 2 {
		return a
	}
	spacings := make([]float64, 0, len(ticks)-1)
	for i := 1; i < len(ticks); i++ {
		spacings = append(spacings, ticks[i]-ticks[i-1])
	}
	sort.Float64s(spacings)
	maxDistance := spacings[len(spacings)/2] / 2

	current := a
	for round := 0; round < tickMatchRounds; round++ {
		mapping, reason := fitAxis(current, pixelAxis)
		if reason != "" {
			return a
		}
		next := frameAxis{Scale: a.Scale}
		for _, l := range a.Landmarks {
			v, ok := mapping.linear(l.Value)
			if !ok {
				continue
			}
			predicted := mapping.pixelOfLinear(v)
			best, bestDistance := predicted, math.Inf(1)
			for _, t := range ticks {
				if d := math.Abs(t - predicted); d < bestDistance {
					best, bestDistance = t, d
				}
			}
			if bestDistance <= maxDistance {
				l.At[pixelAxis] = best
			}
			next.Landmarks = append(next.Landmarks, l)
		}
		current = next
	}
	return current
}

func (m *inkMap) labelPresent(tickPos, axisAt float64, pixelAxis int) bool {
	h := float64(m.h)
	var x0, y0, x1, y1 float64
	if pixelAxis == 0 {
		x0, x1 = tickPos-0.03*float64(m.w), tickPos+0.03*float64(m.w)
		y0, y1 = axisAt+0.012*h, axisAt+0.1*h
	} else {
		x0, x1 = axisAt-0.12*float64(m.w), axisAt-0.008*float64(m.w)
		y0, y1 = tickPos-0.025*h, tickPos+0.025*h
	}
	ink, total := m.count(int(x0), int(y0), int(x1), int(y1))
	return total > 0 && float64(ink)/float64(total) >= labelMinInkFrac
}

func (m *inkMap) checkAxis(a frameAxis, pixelAxis int) (frameAxis, bool) {
	axisAt, found := m.axisLine(a.Landmarks, pixelAxis)
	if !found {
		return a, true
	}
	matched := m.matchTicks(a, m.detectTicks(axisAt, pixelAxis), pixelAxis)
	labelled := 0
	for i := range matched.Landmarks {
		matched.Landmarks[i].At[1-pixelAxis] = axisAt
		if m.labelPresent(matched.Landmarks[i].At[pixelAxis], axisAt, pixelAxis) {
			labelled++
		}
	}
	return matched, len(matched.Landmarks) > 0 && float64(labelled) >= labelsPresentShare*float64(len(matched.Landmarks))
}
