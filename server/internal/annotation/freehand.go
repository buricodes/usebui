package annotation

import (
	"encoding/json"
	"math"
	"server-bui/internal/models"
	"sort"
)

const (
	arcBow             = 0.3
	waveAmplitudeFrac  = 0.06
	minWaveAmplitudePx = 6.0
	wavePeriods        = 3
	waveSamples        = 48
	zigzagTeeth        = 6
	loopPaddingPx      = 14.0
	spiralTurns        = 2.5
	spiralSamples      = 60
	minSpiralRadiusPx  = 18.0
	viaSidePx          = 18.0
	maxViaPoints       = 6
)

type viaPoint struct {
	Region string
	Side   string
}

func (v *viaPoint) UnmarshalJSON(data []byte) error {
	var id string
	if err := json.Unmarshal(data, &id); err == nil {
		v.Region = id
		return nil
	}
	var obj struct {
		Region string `json:"region"`
		Side   string `json:"side"`
	}
	if err := json.Unmarshal(data, &obj); err != nil {
		return nil
	}
	v.Region, v.Side = obj.Region, obj.Side
	return nil
}

type freehandMark struct {
	Shape  string
	From   string
	To     string
	Around []string
	Via    []viaPoint
}

func freehandGeometry(m freehandMark, lookup func(string) (relationTarget, bool), w, h float64) (models.AnnotationPrimitive, [][]float64, string) {
	if len(m.Via) > 0 {
		via := m.Via
		if len(via) > maxViaPoints {
			via = via[:maxViaPoints]
		}
		var points [][2]float64
		for i, v := range via {
			t, ok := lookup(v.Region)
			if !ok {
				return "", nil, "via names an unknown region"
			}
			if v.Side == "" {
				points = append(points, t.centre())
				continue
			}
			pair := besideSide(t, v.Side)
			if heading(via, i, lookup) < 0 {
				pair[0], pair[1] = pair[1], pair[0]
			}
			points = append(points, pair[0], pair[1])
		}
		if len(points) < 2 {
			return "", nil, "via needs at least two anchors"
		}
		return "curve", clampRows(points, w, h), ""
	}

	switch m.Shape {
	case "loop":
		if len(m.Around) == 0 {
			return "", nil, "loop needs around"
		}
		var corners [][2]float64
		for _, id := range m.Around {
			t, ok := lookup(id)
			if !ok {
				return "", nil, "loop names an unknown region"
			}
			p := loopPaddingPx
			corners = append(corners,
				[2]float64{t.box[0] - p, t.box[1] - p}, [2]float64{t.box[2] + p, t.box[1] - p},
				[2]float64{t.box[2] + p, t.box[3] + p}, [2]float64{t.box[0] - p, t.box[3] + p})
		}
		hull := convexHull(corners)
		points := append(append([][2]float64{}, hull...), hull[0], hull[1])
		return "curve", clampRows(points, w, h), ""
	case "spiral":
		target := m.From
		if target == "" && len(m.Around) > 0 {
			target = m.Around[0]
		}
		t, ok := lookup(target)
		if !ok {
			return "", nil, "spiral needs a region in from or around"
		}
		c := t.centre()
		radius := math.Max(minSpiralRadiusPx, math.Max(t.box[2]-t.box[0], t.box[3]-t.box[1])/2)
		points := make([][2]float64, spiralSamples)
		for i := range points {
			f := float64(i) / float64(spiralSamples-1)
			a := 2 * math.Pi * spiralTurns * f
			points[i] = [2]float64{c[0] + radius*f*math.Cos(a), c[1] + radius*f*math.Sin(a)}
		}
		return "curve", clampRows(points, w, h), ""
	case "arc", "wave", "zigzag":
		a, okA := lookup(m.From)
		b, okB := lookup(m.To)
		if !okA || !okB {
			return "", nil, m.Shape + " needs from and to naming catalog regions"
		}
		start, end := a.toward(b.centre()), b.toward(a.centre())
		length := distance(start, end)
		if length < minRelationLengthPx {
			return "", nil, "ends too close together"
		}
		d := unit(start, end)
		normal := upward(d)
		along := func(t, offset float64) [2]float64 {
			return [2]float64{start[0] + d[0]*length*t + normal[0]*offset, start[1] + d[1]*length*t + normal[1]*offset}
		}
		switch m.Shape {
		case "arc":
			points := make([][2]float64, waveSamples/2+1)
			for i := range points {
				t := float64(i) / float64(len(points)-1)
				points[i] = along(t, 4*arcBow*length*t*(1-t))
			}
			return "curve", clampRows(points, w, h), ""
		case "wave":
			amplitude := math.Max(minWaveAmplitudePx, waveAmplitudeFrac*length)
			points := make([][2]float64, waveSamples+1)
			for i := range points {
				t := float64(i) / float64(waveSamples)
				points[i] = along(t, amplitude*math.Sin(2*math.Pi*wavePeriods*t))
			}
			return "curve", clampRows(points, w, h), ""
		default:
			amplitude := math.Max(minWaveAmplitudePx, waveAmplitudeFrac*length)
			points := make([][2]float64, 2*zigzagTeeth+1)
			for i := range points {
				offset := 0.0
				if i > 0 && i < len(points)-1 {
					offset = amplitude * float64(1-2*(i%2))
				}
				points[i] = along(float64(i)/float64(len(points)-1), offset)
			}
			return "line", clampRows(points, w, h), ""
		}
	}
	return "", nil, "unknown shape"
}

func besideSide(t relationTarget, side string) [2][2]float64 {
	x0, y0, x1, y1 := t.box[0], t.box[1], t.box[2], t.box[3]
	g := viaSidePx
	switch side {
	case "above":
		return [2][2]float64{{x0, y0 - g}, {x1, y0 - g}}
	case "below":
		return [2][2]float64{{x0, y1 + g}, {x1, y1 + g}}
	case "left":
		return [2][2]float64{{x0 - g, y0}, {x0 - g, y1}}
	case "right":
		return [2][2]float64{{x1 + g, y0}, {x1 + g, y1}}
	}
	c := t.centre()
	return [2][2]float64{c, c}
}

func heading(via []viaPoint, i int, lookup func(string) (relationTarget, bool)) float64 {
	prev, next := i-1, i+1
	if prev < 0 {
		prev = i
	}
	if next >= len(via) {
		next = i
	}
	a, okA := lookup(via[prev].Region)
	b, okB := lookup(via[next].Region)
	if !okA || !okB {
		return 1
	}
	dx, dy := b.centre()[0]-a.centre()[0], b.centre()[1]-a.centre()[1]
	if via[i].Side == "left" || via[i].Side == "right" {
		return dy
	}
	return dx
}

func convexHull(points [][2]float64) [][2]float64 {
	sorted := append([][2]float64{}, points...)
	sort.Slice(sorted, func(i, j int) bool {
		if sorted[i][0] == sorted[j][0] {
			return sorted[i][1] < sorted[j][1]
		}
		return sorted[i][0] < sorted[j][0]
	})
	cross := func(o, a, b [2]float64) float64 {
		return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
	}
	var hull [][2]float64
	for _, pass := range [2]bool{false, true} {
		start := len(hull)
		for k := range sorted {
			p := sorted[k]
			if pass {
				p = sorted[len(sorted)-1-k]
			}
			for len(hull) >= start+2 && cross(hull[len(hull)-2], hull[len(hull)-1], p) <= 0 {
				hull = hull[:len(hull)-1]
			}
			hull = append(hull, p)
		}
		hull = hull[:len(hull)-1]
	}
	return hull
}

func clampRows(points [][2]float64, w, h float64) [][]float64 {
	rows := make([][]float64, len(points))
	for i, p := range points {
		rows[i] = []float64{clamp(p[0], 0, w), clamp(p[1], 0, h)}
	}
	return rows
}
