package annotation

import (
	"math"
)

var chartAspects = []float64{1.5, 1.2, 1.0}

const (
	sketchCellPx        = 16
	sketchMaxBusyShare  = 0.005
	sketchCellInkShare  = 0.03
	sketchMaxHeightFrac = 0.5
	sketchMinHeightFrac = 0.34
	backdropPaddingPx   = 10.0
	sketchShapeOverhang = 0.35
	sketchMarginCells   = 2
	sketchSideCells     = 24
	sketchSandwichShare = 0.3
	sketchHeightStep    = 0.06
	sketchMaxWidthFrac  = 0.6
	sketchOverlayFrac   = 0.4
	sketchPaddingFrac   = 0.08
	sketchMinAspect     = 0.6
	sketchMaxAspect     = 2.2
	circleSamples       = 48
	maxSketchSpaces     = 2
)

type sketchSpec struct {
	ID    string     `json:"id"`
	X     [2]float64 `json:"x"`
	Y     [2]float64 `json:"y"`
	Near  string     `json:"near"`
	Equal bool       `json:"equal"`
}

type sketchPlacement struct {
	box         [4]float64
	overContent bool
}

func placeSketch(m *inkMap, spec sketchSpec, near *[4]float64, w, h float64) (sketchPlacement, bool) {
	dx, dy := spec.X[1]-spec.X[0], spec.Y[1]-spec.Y[0]
	if !(dx > 0) || !(dy > 0) || math.IsInf(dx, 0) || math.IsInf(dy, 0) {
		return sketchPlacement{}, false
	}
	aspects := chartAspects
	if spec.Equal {
		a := clamp(dx/dy, sketchMinAspect, sketchMaxAspect)
		aspects = []float64{a, math.Max(sketchMinAspect, a*0.8), math.Max(sketchMinAspect, a*0.6)}
	}
	aspect := aspects[0]
	target := [2]float64{w / 2, h / 2}
	if near != nil {
		target = [2]float64{(near[0] + near[2]) / 2, (near[1] + near[3]) / 2}
	}

	if m != nil {
		cols, rows := m.w/sketchCellPx, m.h/sketchCellPx
		raw := make([]bool, cols*rows)
		for r := 0; r < rows; r++ {
			for c := 0; c < cols; c++ {
				ink, total := m.count(c*sketchCellPx, r*sketchCellPx, (c+1)*sketchCellPx-1, (r+1)*sketchCellPx-1)
				raw[r*cols+c] = total > 0 && float64(ink)/float64(total) > sketchCellInkShare
			}
		}
		busy := make([]int, (cols+1)*(rows+1))
		for r := 0; r < rows; r++ {
			for c := 0; c < cols; c++ {
				v := 0
				for dr := -sketchMarginCells; dr <= sketchMarginCells && v == 0; dr++ {
					for dc := -sketchMarginCells; dc <= sketchMarginCells; dc++ {
						rr, cc := r+dr, c+dc
						if rr >= 0 && cc >= 0 && rr < rows && cc < cols && raw[rr*cols+cc] {
							v = 1
							break
						}
					}
				}
				busy[(r+1)*(cols+1)+c+1] = v + busy[r*(cols+1)+c+1] + busy[(r+1)*(cols+1)+c] - busy[r*(cols+1)+c]
			}
		}
		sum := func(c0, r0, c1, r1 int) int {
			return busy[r1*(cols+1)+c1] - busy[r0*(cols+1)+c1] - busy[r1*(cols+1)+c0] + busy[r0*(cols+1)+c0]
		}
		for frac := sketchMaxHeightFrac; frac >= sketchMinHeightFrac-1e-9; frac -= sketchHeightStep {
			for _, aspect := range aspects {
				bh := int(frac * h / sketchCellPx)
				bw := int(math.Min(aspect*frac*h, sketchMaxWidthFrac*w) / sketchCellPx)
				if bh < 2 || bw < 2 || bh > rows || bw > cols {
					continue
				}
				var best [4]float64
				bestDistance := math.Inf(1)
				for r := 0; r+bh <= rows; r++ {
					for c := 0; c+bw <= cols; c++ {
						if float64(sum(c, r, c+bw, r+bh)) > sketchMaxBusyShare*float64(bw*bh) {
							continue
						}
						left := sum(max(0, c-sketchSideCells), r, c, r+bh)
						right := sum(c+bw, r, min(cols, c+bw+sketchSideCells), r+bh)
						if left > 0 && right > 0 && sandwiched(raw, cols, c, r, bw, bh) {
							continue
						}
						box := [4]float64{
							float64(c * sketchCellPx), float64(r * sketchCellPx),
							float64((c + bw) * sketchCellPx), float64((r + bh) * sketchCellPx),
						}
						d := distance(target, [2]float64{(box[0] + box[2]) / 2, (box[1] + box[3]) / 2})
						if d < bestDistance {
							best, bestDistance = box, d
						}
					}
				}
				if !math.IsInf(bestDistance, 1) {
					return sketchPlacement{box: best}, true
				}
			}
		}
	}

	bh := sketchOverlayFrac * h
	bw := math.Min(aspect*bh, sketchMaxWidthFrac*w)
	x0 := clamp(target[0]-bw/2, 0, w-bw)
	y0 := clamp(target[1]-bh/2, 0, h-bh)
	return sketchPlacement{box: [4]float64{x0, y0, x0 + bw, y0 + bh}, overContent: true}, true
}

func newSketchFrame(spec sketchSpec, placement sketchPlacement) *Frame {
	b := placement.box
	padX, padY := (b[2]-b[0])*sketchPaddingFrac, (b[3]-b[1])*sketchPaddingFrac
	innerW, innerH := b[2]-b[0]-2*padX, b[3]-b[1]-2*padY
	dx, dy := spec.X[1]-spec.X[0], spec.Y[1]-spec.Y[0]
	scaleX, scaleY := innerW/dx, innerH/dy
	if spec.Equal {
		scaleX = math.Min(scaleX, scaleY)
		scaleY = scaleX
	}
	offsetX := b[0] + padX + (innerW-scaleX*dx)/2
	offsetY := b[1] + padY + (innerH-scaleY*dy)/2
	return &Frame{
		ID:     spec.ID,
		X:      axisMap{a: offsetX - scaleX*spec.X[0], b: scaleX, min: spec.X[0], max: spec.X[1]},
		Y:      axisMap{a: offsetY + scaleY*spec.Y[1], b: -scaleY, min: spec.Y[0], max: spec.Y[1]},
		sketch: &sketchInfo{overContent: placement.overContent, box: placement.box},
	}
}

func (f *Frame) Polygon(points [][2]float64) ([][]float64, string) {
	if f.single != nil {
		return nil, "a polygon needs a two-axis frame"
	}
	if len(points) < 3 {
		return nil, "a polygon needs at least three corners"
	}
	linear := make([][2]float64, 0, len(points)+1)
	for _, p := range points {
		lx, okX := f.X.linear(p[0])
		ly, okY := f.Y.linear(p[1])
		if !okX || !okY || !f.within([2]float64{lx, ly}, f.shapeOverhang()) {
			return nil, "a corner falls outside the frame"
		}
		linear = append(linear, [2]float64{lx, ly})
	}
	linear = append(linear, linear[0])
	return f.pixels(linear), ""
}

func (f *Frame) Circle(centre [2]float64, radius float64) ([][]float64, string) {
	if f.single != nil || f.X.log || f.Y.log || !(radius > 0) {
		return nil, "a circle needs a positive radius on linear axes"
	}
	linear := make([][2]float64, circleSamples+2)
	for i := range linear {
		a := 2 * math.Pi * float64(i) / float64(circleSamples)
		linear[i] = [2]float64{centre[0] + radius*math.Cos(a), centre[1] + radius*math.Sin(a)}
		if !f.within(linear[i], f.shapeOverhang()) {
			return nil, "the circle falls outside the frame"
		}
	}
	return f.pixels(linear), ""
}

func (f *Frame) shapeOverhang() float64 {
	if f.sketch != nil {
		return sketchShapeOverhang
	}
	return markerOverhangFrac
}

func FitLine(points [][2]float64) ([][2]float64, bool) {
	if len(points) < 2 {
		return nil, false
	}
	xs := make([]float64, len(points))
	ys := make([]float64, len(points))
	lo, hi := math.Inf(1), math.Inf(-1)
	for i, p := range points {
		xs[i], ys[i] = p[0], p[1]
		lo, hi = math.Min(lo, p[0]), math.Max(hi, p[0])
	}
	slope, intercept, ok := leastSquares(xs, ys)
	if !ok || hi <= lo {
		return nil, false
	}
	return [][2]float64{{lo, intercept + slope*lo}, {hi, intercept + slope*hi}}, true
}

func sandwiched(raw []bool, cols, c, r, bw, bh int) bool {
	rows := len(raw) / cols
	both := 0
	for rr := r; rr < r+bh && rr < rows; rr++ {
		hasLeft, hasRight := false, false
		for cc := max(0, c-sketchSideCells); cc < c; cc++ {
			hasLeft = hasLeft || raw[rr*cols+cc]
		}
		for cc := c + bw; cc < min(cols, c+bw+sketchSideCells); cc++ {
			hasRight = hasRight || raw[rr*cols+cc]
		}
		if hasLeft && hasRight {
			both++
		}
	}
	return float64(both) > sketchSandwichShare*float64(bh)
}

func (f *Frame) Backdrop() ([][]float64, bool) {
	if f.sketch == nil || !f.sketch.overContent {
		return nil, false
	}
	b := f.sketch.box
	p := backdropPaddingPx
	return [][]float64{{b[0] - p, b[1] - p}, {b[2] + p, b[1] - p}, {b[2] + p, b[3] + p}, {b[0] - p, b[3] + p}, {b[0] - p, b[1] - p}}, true
}
