package annotation

import (
	"math"
	"math/rand"
	"sort"
)

const (
	lineBandFrac        = 0.12
	minLineBandPx       = 12.0
	lineAngleTolerance  = 20.0
	lineInlierPx        = 2.0
	lineSnapIterations  = 400
	lineSnapSamples     = 8000
	minLineInlierShare  = 0.5
	lineGapFrac         = 0.04
	minLineGapPx        = 8.0
	lineColourTolerance = 70.0
	sparseSearchPx      = 3
	minInkAlongShare    = 0.25
	lineSnapRandomSeed  = 7
	minLineSnapInliers  = 20
	lineSnapExtentSlack = 0.25
)

func snapLineEnds(m *inkMap, ends [2][2]float64) ([2][2]float64, bool) {
	length := distance(ends[0], ends[1])
	if length < minRelationLengthPx {
		return ends, false
	}
	band := math.Max(minLineBandPx, lineBandFrac*length)
	dir := unit(ends[0], ends[1])
	x0 := int(math.Min(ends[0][0], ends[1][0]) - band)
	x1 := int(math.Max(ends[0][0], ends[1][0]) + band)
	y0 := int(math.Min(ends[0][1], ends[1][1]) - band)
	y1 := int(math.Max(ends[0][1], ends[1][1]) + band)

	var pixels [][2]float64
	for y := y0; y <= y1; y++ {
		for x := x0; x <= x1; x++ {
			if !m.at(x, y) {
				continue
			}
			p := [2]float64{float64(x), float64(y)}
			along := (p[0]-ends[0][0])*dir[0] + (p[1]-ends[0][1])*dir[1]
			if along < -lineSnapExtentSlack*length || along > (1+lineSnapExtentSlack)*length {
				continue
			}
			if distance(p, projectOnLine(ends[0], ends[1], p)) <= band {
				pixels = append(pixels, p)
			}
		}
	}
	if len(pixels) < minLineSnapInliers {
		return ends, false
	}
	rng := rand.New(rand.NewSource(lineSnapRandomSeed))
	if len(pixels) > lineSnapSamples {
		rng.Shuffle(len(pixels), func(i, j int) { pixels[i], pixels[j] = pixels[j], pixels[i] })
		pixels = pixels[:lineSnapSamples]
	}

	maxTurn := math.Cos(lineAngleTolerance * math.Pi / 180)
	var best [2][2]float64
	bestCount := 0
	for i := 0; i < lineSnapIterations; i++ {
		a, b := pixels[rng.Intn(len(pixels))], pixels[rng.Intn(len(pixels))]
		if distance(a, b) < band {
			continue
		}
		d := unit(a, b)
		if math.Abs(d[0]*dir[0]+d[1]*dir[1]) < maxTurn {
			continue
		}
		count := 0
		for _, p := range pixels {
			if distance(p, projectOnLine(a, b, p)) <= lineInlierPx {
				count++
			}
		}
		if count > bestCount {
			best, bestCount = [2][2]float64{a, b}, count
		}
	}
	if bestCount < minLineSnapInliers {
		return ends, false
	}

	fitDir := unit(best[0], best[1])
	if fitDir[0]*dir[0]+fitDir[1]*dir[1] < 0 {
		fitDir = [2]float64{-fitDir[0], -fitDir[1]}
	}
	var inliers [][2]float64
	for _, p := range pixels {
		if distance(p, projectOnLine(best[0], best[1], p)) <= lineInlierPx {
			inliers = append(inliers, p)
		}
	}
	lineColour := m.medianColour(inliers)
	var positions []float64
	for _, p := range inliers {
		if colourDistance(m.colourAt(int(p[0]), int(p[1])), lineColour) <= lineColourTolerance {
			positions = append(positions, (p[0]-best[0][0])*fitDir[0]+(p[1]-best[0][1])*fitDir[1])
		}
	}
	if len(positions) < minLineSnapInliers {
		return ends, false
	}
	sort.Float64s(positions)
	gap := math.Max(minLineGapPx, lineGapFrac*length)
	lo, hi := positions[0], positions[0]
	runStart := positions[0]
	for i := 1; i < len(positions); i++ {
		if positions[i]-positions[i-1] > gap {
			runStart = positions[i]
		}
		if positions[i]-runStart > hi-lo {
			lo, hi = runStart, positions[i]
		}
	}
	if hi-lo < minLineInlierShare*length {
		return ends, false
	}
	origin := best[0]
	return [2][2]float64{
		{origin[0] + fitDir[0]*lo, origin[1] + fitDir[1]*lo},
		{origin[0] + fitDir[0]*hi, origin[1] + fitDir[1]*hi},
	}, true
}

func (m *inkMap) colourAt(x, y int) [3]uint8 {
	if x < 0 || y < 0 || x >= m.w || y >= m.h {
		return [3]uint8{}
	}
	return m.rgb[y*m.w+x]
}

func (m *inkMap) medianColour(points [][2]float64) [3]uint8 {
	channels := [3][]int{}
	for _, p := range points {
		c := m.colourAt(int(p[0]), int(p[1]))
		for i := range channels {
			channels[i] = append(channels[i], int(c[i]))
		}
	}
	var median [3]uint8
	for i := range channels {
		if len(channels[i]) == 0 {
			continue
		}
		sort.Ints(channels[i])
		median[i] = uint8(channels[i][len(channels[i])/2])
	}
	return median
}

func colourDistance(a, b [3]uint8) float64 {
	dr, dg, db := float64(a[0])-float64(b[0]), float64(a[1])-float64(b[1]), float64(a[2])-float64(b[2])
	return math.Sqrt(dr*dr + dg*dg + db*db)
}

func (m *inkMap) sparseAlong(ends [2][2]float64) bool {
	length := distance(ends[0], ends[1])
	if length < 1 {
		return true
	}
	steps := int(length)
	hits := 0
	for i := 0; i <= steps; i++ {
		t := float64(i) / float64(steps)
		x := ends[0][0] + (ends[1][0]-ends[0][0])*t
		y := ends[0][1] + (ends[1][1]-ends[0][1])*t
		found := false
		for dy := -sparseSearchPx; dy <= sparseSearchPx && !found; dy++ {
			for dx := -sparseSearchPx; dx <= sparseSearchPx; dx++ {
				if m.at(int(x)+dx, int(y)+dy) {
					found = true
					break
				}
			}
		}
		if found {
			hits++
		}
	}
	return float64(hits) < minInkAlongShare*float64(steps+1)
}
