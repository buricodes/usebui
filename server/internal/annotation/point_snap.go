package annotation

import "math"

const (
	pointSearchScale     = 3.0
	minPointSearchPx     = 30.0
	minDotAreaPx         = 12
	maxDotAreaPx         = 900
	minDotFill           = 0.6
	maxDotAspect         = 1.5
	maxComponentPx       = 4000
	pointSnapPaddingPx   = 1.0
	pointColourTolerance = 90.0
)

func snapPoint(m *inkMap, box []float64) ([]float64, bool) {
	cx, cy := (box[0]+box[2])/2, (box[1]+box[3])/2
	half := math.Max(minPointSearchPx, pointSearchScale*math.Max(box[2]-box[0], box[3]-box[1])) / 2
	x0, y0 := int(cx-half), int(cy-half)
	x1, y1 := int(cx+half), int(cy+half)
	seen := map[int]bool{}
	var best []float64
	bestDistance := math.Inf(1)
	for y := y0; y <= y1; y++ {
		for x := x0; x <= x1; x++ {
			if !m.at(x, y) || seen[y*m.w+x] {
				continue
			}
			seen[y*m.w+x] = true
			seed := m.colourAt(x, y)
			minX, minY, maxX, maxY, area := x, y, x, y, 0
			stack := [][2]int{{x, y}}
			for len(stack) > 0 && area <= maxComponentPx {
				p := stack[len(stack)-1]
				stack = stack[:len(stack)-1]
				area++
				minX, minY = min(minX, p[0]), min(minY, p[1])
				maxX, maxY = max(maxX, p[0]), max(maxY, p[1])
				for _, d := range [4][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
					nx, ny := p[0]+d[0], p[1]+d[1]
					if nx < x0 || ny < y0 || nx > x1 || ny > y1 || !m.at(nx, ny) || seen[ny*m.w+nx] ||
						colourDistance(m.colourAt(nx, ny), seed) > pointColourTolerance {
						continue
					}
					seen[ny*m.w+nx] = true
					stack = append(stack, [2]int{nx, ny})
				}
			}
			w, h := float64(maxX-minX+1), float64(maxY-minY+1)
			if area < minDotAreaPx || area > maxDotAreaPx || math.Max(w, h)/math.Min(w, h) > maxDotAspect {
				continue
			}
			if float64(area)/(w*h) < minDotFill {
				continue
			}
			d := math.Hypot(float64(minX+maxX)/2-cx, float64(minY+maxY)/2-cy)
			if d < bestDistance {
				bestDistance = d
				best = []float64{
					float64(minX) - pointSnapPaddingPx, float64(minY) - pointSnapPaddingPx,
					float64(maxX) + pointSnapPaddingPx, float64(maxY) + pointSnapPaddingPx,
				}
			}
		}
	}
	return best, best != nil
}
