package annotation

import (
	"fmt"
	"math"
	"strconv"
)

const (
	relationGapPx       = 6.0
	minRelationLengthPx = 12.0
	relationSamples     = 7
	maxParallelOffset   = 0.3
	maxAnchorAreaFrac   = 0.4
	maxSequenceSteps    = 5
	sequenceLabelGapPx  = 14.0
	containerSlackPx    = 4.0
)

var relationBows = []float64{0.08, 0.18, 0.3}

type relationTarget struct {
	box  [4]float64
	ends *[2][2]float64
}

type relationMark struct {
	From          string
	To            string
	Through       string
	Parallel      string
	Perpendicular string
	At            string
	Between       []string
	Offset        float64
	Along         string
	Edge          string
}

func (m relationMark) empty() bool {
	return m.From == "" && m.To == "" && m.Through == "" && m.Parallel == "" && m.Perpendicular == "" &&
		m.At == "" && len(m.Between) == 0 && m.Along == ""
}

func (t relationTarget) centre() [2]float64 {
	if t.ends != nil {
		return midpoint(t.ends[0], t.ends[1])
	}
	return [2]float64{(t.box[0] + t.box[2]) / 2, (t.box[1] + t.box[3]) / 2}
}

func (t relationTarget) area() float64 {
	return (t.box[2] - t.box[0]) * (t.box[3] - t.box[1])
}

func (t relationTarget) contains(p [2]float64) bool {
	return p[0] >= t.box[0] && p[0] <= t.box[2] && p[1] >= t.box[1] && p[1] <= t.box[3]
}

func (t relationTarget) toward(p [2]float64) [2]float64 {
	if t.ends != nil {
		q := nearestOnSegment(t.ends[0], t.ends[1], p)
		return stepToward(q, p, relationGapPx)
	}
	c := t.centre()
	if t.contains(p) {
		return c
	}
	dx, dy := p[0]-c[0], p[1]-c[1]
	halfW, halfH := (t.box[2]-t.box[0])/2, (t.box[3]-t.box[1])/2
	scale := math.Inf(1)
	if dx != 0 {
		scale = math.Min(scale, halfW/math.Abs(dx))
	}
	if dy != 0 {
		scale = math.Min(scale, halfH/math.Abs(dy))
	}
	edge := [2]float64{c[0] + dx*scale, c[1] + dy*scale}
	return stepToward(edge, p, relationGapPx)
}

func relationGeometry(kind string, m relationMark, lookup func(string) (relationTarget, bool), others []relationTarget, w, h float64) ([][]float64, string) {
	get := func(id string) (relationTarget, bool) {
		if id == "" {
			return relationTarget{}, false
		}
		return lookup(id)
	}

	switch kind {
	case "marker", "text":
		if t, ok := get(m.At); ok {
			return toRows(t.centre()), ""
		}
		if len(m.Between) == 2 {
			a, okA := get(m.Between[0])
			b, okB := get(m.Between[1])
			if okA && okB {
				return toRows(midpoint(a.centre(), b.centre())), ""
			}
		}
		return nil, "needs \"at\" or \"between\" naming catalog regions"
	case "line", "curve":
	default:
		return nil, "not a relation shape"
	}

	if m.Along != "" {
		t, ok := get(m.Along)
		if !ok {
			return nil, "along must name a catalog region"
		}
		x0, y0, x1, y1 := t.box[0], t.box[1], t.box[2], t.box[3]
		var p, q [2]float64
		switch m.Edge {
		case "top":
			p, q = [2]float64{x0, y0 - relationGapPx}, [2]float64{x1, y0 - relationGapPx}
		case "bottom":
			p, q = [2]float64{x0, y1 + relationGapPx}, [2]float64{x1, y1 + relationGapPx}
		case "left":
			p, q = [2]float64{x0 - relationGapPx, y0}, [2]float64{x0 - relationGapPx, y1}
		case "right":
			p, q = [2]float64{x1 + relationGapPx, y0}, [2]float64{x1 + relationGapPx, y1}
		default:
			return nil, "along needs an edge: top, bottom, left or right"
		}
		if distance(p, q) < minRelationLengthPx {
			return nil, "edge too short"
		}
		return toRows(p, q), ""
	}

	if m.From != "" && m.Through != "" && m.To == "" && m.Parallel == "" && m.Perpendicular == "" {
		a, okA := get(m.From)
		b, okB := get(m.Through)
		if !okA || !okB {
			return nil, "from and through must both name catalog regions"
		}
		start, pivot := a.centre(), b.centre()
		end := [2]float64{2*pivot[0] - start[0], 2*pivot[1] - start[1]}
		p, q, visible := clipSegment(start, end, 0, w, 0, h)
		if !visible || distance(p, q) < minRelationLengthPx {
			return nil, "falls outside the screen"
		}
		return toRows(p, q), ""
	}

	if m.From != "" || m.To != "" {
		a, okA := get(m.From)
		b, okB := get(m.To)
		if !okA || !okB {
			return nil, "from and to must both name catalog regions"
		}
		if a.area() > maxAnchorAreaFrac*w*h || b.area() > maxAnchorAreaFrac*w*h {
			return nil, "an end is too large to point from"
		}
		start, end := a.toward(b.centre()), b.toward(a.centre())
		if distance(start, end) < minRelationLengthPx {
			return nil, "ends too close together"
		}
		obstacles := make([]relationTarget, 0, len(others))
		for _, o := range others {
			if o.box == a.box || o.box == b.box || o.contains(start) || o.contains(end) {
				continue
			}
			obstacles = append(obstacles, o)
		}
		if kind == "line" && !crossesAny(start, end, obstacles) {
			return toRows(start, end), ""
		}
		return bowedPath(start, end, obstacles), ""
	}

	if m.Through == "" && m.Parallel != "" && m.Offset != 0 {
		ref, ok := get(m.Parallel)
		if !ok || ref.ends == nil {
			return nil, "parallel needs a catalog line"
		}
		shift := axisShift(*ref.ends, clamp(m.Offset, -maxParallelOffset, maxParallelOffset))
		bounds := boundsFor(ref, others, w, h)
		p, q, visible := clipSegment(
			[2]float64{ref.ends[0][0] + shift[0], ref.ends[0][1] + shift[1]},
			[2]float64{ref.ends[1][0] + shift[0], ref.ends[1][1] + shift[1]},
			bounds[0], bounds[2], bounds[1], bounds[3],
		)
		if !visible || distance(p, q) < minRelationLengthPx {
			return nil, "falls outside the screen"
		}
		return toRows(p, q), ""
	}

	through, ok := get(m.Through)
	if !ok {
		return nil, "needs from and to, through with parallel or perpendicular, or parallel with offset"
	}
	refID := m.Parallel
	if refID == "" {
		refID = m.Perpendicular
	}
	ref, ok := get(refID)
	if !ok || ref.ends == nil {
		return nil, "parallel and perpendicular need a catalog line"
	}
	c := through.centre()
	if m.Parallel != "" {
		d := unit(ref.ends[0], ref.ends[1])
		half := distance(ref.ends[0], ref.ends[1]) / 2
		bounds := boundsFor(ref, others, w, h)
		p, q, visible := clipSegment(
			[2]float64{c[0] - d[0]*half, c[1] - d[1]*half},
			[2]float64{c[0] + d[0]*half, c[1] + d[1]*half},
			bounds[0], bounds[2], bounds[1], bounds[3],
		)
		if !visible || distance(p, q) < minRelationLengthPx {
			return nil, "falls outside the screen"
		}
		return toRows(p, q), ""
	}
	foot := projectOnLine(ref.ends[0], ref.ends[1], c)
	start := through.toward(foot)
	if distance(start, foot) < minRelationLengthPx {
		return nil, "already on the line"
	}
	return toRows(start, foot), ""
}

func sequenceMarks(ids []string, arrows bool, lookup func(string) (relationTarget, bool), others []relationTarget, w, h float64) ([]rawAnnotation, string) {
	if len(ids) < 2 {
		return nil, "a sequence needs at least two regions"
	}
	if len(ids) > maxSequenceSteps {
		ids = ids[:maxSequenceSteps]
	}
	targets := make([]relationTarget, len(ids))
	for i, id := range ids {
		t, ok := lookup(id)
		if !ok {
			return nil, fmt.Sprintf("unknown region %q in sequence", id)
		}
		targets[i] = t
	}
	var marks []rawAnnotation
	for i, t := range targets {
		label := [2]float64{
			clamp(t.box[0]-sequenceLabelGapPx, 0, w),
			clamp(t.box[1]-sequenceLabelGapPx, 0, h),
		}
		marks = append(marks, rawAnnotation{
			Type: "text", Points: toRows(label), Text: strconv.Itoa(i + 1),
			Space: "relation", Confidence: "medium", Emphasis: "primary",
		})
	}
	if !arrows {
		return marks, ""
	}
	for i := 1; i < len(targets); i++ {
		points, reason := relationGeometry("curve", relationMark{From: ids[i-1], To: ids[i]}, lookup, others, w, h)
		if reason != "" {
			continue
		}
		marks = append(marks, rawAnnotation{
			Type: "curve", Points: points, Arrow: true,
			Space: "relation", Confidence: "medium", Emphasis: "secondary",
		})
	}
	return marks, ""
}

func bowedPath(start, end [2]float64, obstacles []relationTarget) [][]float64 {
	length := distance(start, end)
	d := unit(start, end)
	normal := upward(d)
	mid := midpoint(start, end)
	sample := func(bow, side float64) [][2]float64 {
		control := [2]float64{mid[0] + normal[0]*side*bow*length*2, mid[1] + normal[1]*side*bow*length*2}
		points := make([][2]float64, relationSamples)
		for i := range points {
			t := float64(i) / float64(relationSamples-1)
			u := 1 - t
			points[i] = [2]float64{
				u*u*start[0] + 2*u*t*control[0] + t*t*end[0],
				u*u*start[1] + 2*u*t*control[1] + t*t*end[1],
			}
		}
		return points
	}
	clear := func(points [][2]float64) bool {
		for i := 1; i < len(points); i++ {
			if crossesAny(points[i-1], points[i], obstacles) {
				return false
			}
		}
		return true
	}
	for _, bow := range relationBows {
		for _, side := range []float64{1, -1} {
			if points := sample(bow, side); clear(points) {
				return toRows(points...)
			}
		}
	}
	return toRows(sample(relationBows[0], 1)...)
}

func boundsFor(ref relationTarget, others []relationTarget, w, h float64) [4]float64 {
	best := [4]float64{0, 0, w, h}
	bestArea := w * h
	for _, o := range others {
		if o.ends != nil {
			continue
		}
		grown := relationTarget{box: [4]float64{
			o.box[0] - containerSlackPx, o.box[1] - containerSlackPx,
			o.box[2] + containerSlackPx, o.box[3] + containerSlackPx,
		}}
		if !grown.contains(ref.ends[0]) || !grown.contains(ref.ends[1]) {
			continue
		}
		if area := (o.box[2] - o.box[0]) * (o.box[3] - o.box[1]); area < bestArea {
			best, bestArea = o.box, area
		}
	}
	return best
}

func axisShift(ends [2][2]float64, offset float64) [2]float64 {
	gap := offset * distance(ends[0], ends[1])
	d := unit(ends[0], ends[1])
	if math.Abs(d[0]) >= math.Abs(d[1]) {
		return [2]float64{0, -gap / math.Abs(d[0])}
	}
	return [2]float64{-gap / math.Abs(d[1]), 0}
}

func upward(d [2]float64) [2]float64 {
	normal := [2]float64{d[1], -d[0]}
	if normal[1] > 0 || (normal[1] == 0 && normal[0] > 0) {
		normal = [2]float64{-normal[0], -normal[1]}
	}
	return normal
}

func crossesAny(a, b [2]float64, obstacles []relationTarget) bool {
	for _, o := range obstacles {
		if _, _, hit := clipSegment(a, b, o.box[0], o.box[2], o.box[1], o.box[3]); hit {
			return true
		}
	}
	return false
}

func nearestOnSegment(a, b, p [2]float64) [2]float64 {
	dx, dy := b[0]-a[0], b[1]-a[1]
	lengthSq := dx*dx + dy*dy
	if lengthSq == 0 {
		return a
	}
	t := clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/lengthSq, 0, 1)
	return [2]float64{a[0] + t*dx, a[1] + t*dy}
}

func projectOnLine(a, b, p [2]float64) [2]float64 {
	dx, dy := b[0]-a[0], b[1]-a[1]
	lengthSq := dx*dx + dy*dy
	if lengthSq == 0 {
		return a
	}
	t := ((p[0]-a[0])*dx + (p[1]-a[1])*dy) / lengthSq
	return [2]float64{a[0] + t*dx, a[1] + t*dy}
}

func stepToward(from, to [2]float64, by float64) [2]float64 {
	if distance(from, to) <= by {
		return from
	}
	d := unit(from, to)
	return [2]float64{from[0] + d[0]*by, from[1] + d[1]*by}
}

func unit(a, b [2]float64) [2]float64 {
	length := distance(a, b)
	if length == 0 {
		return [2]float64{1, 0}
	}
	return [2]float64{(b[0] - a[0]) / length, (b[1] - a[1]) / length}
}

func midpoint(a, b [2]float64) [2]float64 {
	return [2]float64{(a[0] + b[0]) / 2, (a[1] + b[1]) / 2}
}

func distance(a, b [2]float64) float64 {
	return math.Hypot(b[0]-a[0], b[1]-a[1])
}

func toRows(points ...[2]float64) [][]float64 {
	rows := make([][]float64, len(points))
	for i, p := range points {
		rows[i] = []float64{p[0], p[1]}
	}
	return rows
}

func lineDirection(ends [2][2]float64) string {
	dx, dy := ends[1][0]-ends[0][0], ends[1][1]-ends[0][1]
	if dx < 0 {
		dx, dy = -dx, -dy
	}
	angle := math.Atan2(-dy, dx) * 180 / math.Pi
	switch {
	case math.Abs(angle) < 10:
		return "horizontal"
	case math.Abs(angle) > 80:
		return "vertical"
	case angle > 0:
		return "rising left to right"
	default:
		return "falling left to right"
	}
}
