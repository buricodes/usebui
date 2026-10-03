package annotation

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"server-bui/internal/models"
	"sort"
	"strconv"
	"strings"

	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
)

const (
	maxFrames            = 3
	landmarkTolerancePx  = 8
	axisStraightnessFrac = 0.03
	minFrameExtentFrac   = 0.08
	textOverhangFrac     = 0.15
	markerOverhangFrac   = 0.02
	minFitPoints         = 5
	minLandmarksToRepair = 4
	jumpHeightFrac       = 0.25
	minJumpHeightPx      = 20.0
	maxJumpHeightPx      = 90.0
	spanLiftPx           = 14.0
	textLiftPx           = 36.0
	jumpSamples          = 9
	maxListedValues      = 12
)

type sketchInfo struct {
	overContent bool
	box         [4]float64
}

type singleAxis struct {
	along int
	cross float64
}

type frameLandmark struct {
	Value float64
	At    [2]float64
	Label string
}

func (l *frameLandmark) UnmarshalJSON(data []byte) error {
	var raw struct {
		Value json.RawMessage `json:"value"`
		At    [2]float64      `json:"at"`
		Label string          `json:"label"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	l.At = raw.At
	l.Label = strings.TrimSpace(raw.Label)
	l.Value = math.NaN()
	var number float64
	if err := json.Unmarshal(raw.Value, &number); err == nil {
		l.Value = number
		return nil
	}
	var text string
	if err := json.Unmarshal(raw.Value, &text); err == nil {
		cleaned := strings.Map(func(r rune) rune {
			if (r >= '0' && r <= '9') || r == '.' || r == '-' || r == 'e' || r == 'E' {
				return r
			}
			return -1
		}, text)
		if v, err := strconv.ParseFloat(cleaned, 64); err == nil {
			l.Value = v
		}
	}
	return nil
}

func (a *frameAxis) dropUnreadable() {
	kept := a.Landmarks[:0]
	for _, l := range a.Landmarks {
		if !math.IsNaN(l.Value) {
			kept = append(kept, l)
		}
	}
	a.Landmarks = kept
}

type frameAxis struct {
	Scale     string          `json:"scale"`
	Landmarks []frameLandmark `json:"landmarks"`
}

type frameReading struct {
	ID     string       `json:"id"`
	Title  string       `json:"title"`
	X      frameAxis    `json:"x"`
	Y      frameAxis    `json:"y"`
	Points [][2]float64 `json:"points"`
}

type axisMap struct {
	log      bool
	a, b     float64
	min, max float64
}

func (m axisMap) linear(v float64) (float64, bool) {
	if m.log {
		if v <= 0 {
			return 0, false
		}
		return math.Log10(v), true
	}
	return v, true
}

func (m axisMap) fromLinear(v float64) float64 {
	if m.log {
		return math.Pow(10, v)
	}
	return v
}

func (m axisMap) pixelOfLinear(v float64) float64 {
	return m.a + m.b*v
}

type FrameFit struct {
	Slope, Intercept float64
	XMin, XMax       float64
	Count            int
}

type Frame struct {
	ID       string
	Title    string
	X, Y     axisMap
	Fit      *FrameFit
	Repaired bool
	single   *singleAxis
	sketch   *sketchInfo
	xLabels  []frameLandmark
	points   [][2]float64
}

func (f *Frame) ToPixel(x, y float64) ([2]float64, bool) {
	lx, okX := f.X.linear(x)
	ly, okY := f.Y.linear(y)
	if !okX || !okY {
		return [2]float64{}, false
	}
	return [2]float64{f.X.pixelOfLinear(lx), f.Y.pixelOfLinear(ly)}, true
}

func (f *Frame) FitAt(x float64) (float64, bool) {
	if f.Fit == nil {
		return 0, false
	}
	return f.Y.fromLinear(f.Fit.Intercept + f.Fit.Slope*x), true
}

func (f *Frame) Space() models.AnnotationSpace {
	if f.sketch != nil {
		return "sketch"
	}
	return "frame"
}

func (f *Frame) Confidence() models.AnnotationConfidence {
	if f.Repaired {
		return "medium"
	}
	return "high"
}

func (f *Frame) Describe() string {
	scale := func(m axisMap) string {
		if m.log {
			return "log"
		}
		return "linear"
	}
	var b strings.Builder
	fmt.Fprintf(&b, "- %s", f.ID)
	if f.Title != "" {
		fmt.Fprintf(&b, " %q", f.Title)
	}
	if f.single != nil {
		fmt.Fprintf(&b, ": a single axis from %g to %g (%s); give points as [[value]]",
			f.X.fromLinear(f.X.min), f.X.fromLinear(f.X.max), scale(f.X))
		return b.String()
	}
	if len(f.xLabels) > 0 {
		names := make([]string, len(f.xLabels))
		for i, l := range f.xLabels {
			names[i] = fmt.Sprintf("%g %s", l.Value, l.Label)
		}
		fmt.Fprintf(&b, ": x is categories (%s), y from %g to %g (%s)", strings.Join(names, ", "),
			f.Y.fromLinear(f.Y.min), f.Y.fromLinear(f.Y.max), scale(f.Y))
	} else {
		fmt.Fprintf(&b, ": x from %g to %g (%s), y from %g to %g (%s)",
			f.X.fromLinear(f.X.min), f.X.fromLinear(f.X.max), scale(f.X),
			f.Y.fromLinear(f.Y.min), f.Y.fromLinear(f.Y.max), scale(f.Y))
	}
	if n := len(f.points); n > 0 && n <= maxListedValues {
		values := make([]string, n)
		mean := 0.0
		for i, p := range f.points {
			values[i] = fmt.Sprintf("(%g, %g)", p[0], p[1])
			mean += p[1]
		}
		fmt.Fprintf(&b, "; plotted values %s, mean y %.4g", strings.Join(values, " "), mean/float64(n))
	}
	if f.Fit != nil {
		if f.Y.log {
			fmt.Fprintf(&b, "; least-squares fit of the %d plotted points: log10(y) = %.4g*x + %.4g, for x from %.4g to %.4g",
				f.Fit.Count, f.Fit.Slope, f.Fit.Intercept, f.Fit.XMin, f.Fit.XMax)
		} else {
			fmt.Fprintf(&b, "; least-squares fit of the %d plotted points: y = %.4g*x + %.4g, for x from %.4g to %.4g",
				f.Fit.Count, f.Fit.Slope, f.Fit.Intercept, f.Fit.XMin, f.Fit.XMax)
		}
	}
	return b.String()
}

func ReadFrames(ctx context.Context, svc *ai.AnnotateService, in PipelineInput) ([]*Frame, []string, error) {
	content, err := svc.Call(ctx, ai.AnnotateCall{
		Label:  "frames",
		Model:  svc.FrameModel(),
		System: prompt.FrameReaderInstruction,
		Text:   prompt.ComposeFrameReaderPrompt(in.Question, in.Width, in.Height),
		Image:  &ai.AnnotateImage{Data: in.Image, MediaType: in.MediaType},
	}, nil)
	if err != nil {
		return nil, nil, err
	}
	var parsed struct {
		Frames []frameReading `json:"frames"`
	}
	if err := decodeModelJSON(content, &parsed); err != nil {
		return nil, nil, err
	}

	var frames []*Frame
	var rejected []string
	seen := map[string]bool{}
	ink, inkOK := in.inkMap()
	for i, reading := range parsed.Frames {
		if len(frames) == maxFrames {
			break
		}
		if reading.ID == "" || seen[reading.ID] {
			reading.ID = fmt.Sprintf("f%d", i+1)
		}
		reading.X.dropUnreadable()
		reading.Y.dropUnreadable()
		if len(reading.Y.Landmarks) == 0 {
			frame, reason := buildSingleAxis(reading, ink, inkOK, in.Width, in.Height)
			if reason != "" {
				rejected = append(rejected, fmt.Sprintf("%s: %s", reading.ID, reason))
				continue
			}
			seen[frame.ID] = true
			frames = append(frames, frame)
			continue
		}
		if inkOK {
			var labelledX, labelledY bool
			reading.X, labelledX = ink.checkAxis(reading.X, 0)
			reading.Y, labelledY = ink.checkAxis(reading.Y, 1)
			if !labelledX || !labelledY {
				rejected = append(rejected, fmt.Sprintf("%s: tick labels not visible in the image", reading.ID))
				continue
			}
		}
		frame, reason := buildFrame(reading, in.Width, in.Height)
		if reason != "" {
			rejected = append(rejected, fmt.Sprintf("%s: %s", reading.ID, reason))
			continue
		}
		seen[frame.ID] = true
		frames = append(frames, frame)
	}
	return frames, rejected, nil
}

func buildFrame(r frameReading, width, height int) (*Frame, string) {
	xAxis, repairedX, okX := repairAxis(r.X, 0)
	yAxis, repairedY, okY := repairAxis(r.Y, 1)
	if !okX || !okY {
		return nil, "landmarks disagree and there are too few to tell which is wrong"
	}
	x, reason := fitAxis(xAxis, 0)
	if reason != "" {
		return nil, "x axis " + reason
	}
	y, reason := fitAxis(yAxis, 1)
	if reason != "" {
		return nil, "y axis " + reason
	}
	if x.b <= 0 {
		return nil, "x values do not increase to the right"
	}
	if y.b >= 0 {
		return nil, "y values do not increase upwards"
	}
	if spread(yAxis.Landmarks, 0) > axisStraightnessFrac*float64(width) ||
		spread(xAxis.Landmarks, 1) > axisStraightnessFrac*float64(height) {
		return nil, "axes are not straight"
	}
	x0, x1 := x.pixelOfLinear(x.min), x.pixelOfLinear(x.max)
	y0, y1 := y.pixelOfLinear(y.min), y.pixelOfLinear(y.max)
	if x1-x0 < minFrameExtentFrac*float64(width) || y0-y1 < minFrameExtentFrac*float64(height) {
		return nil, "frame too small"
	}
	if x0 < 0 || x1 > float64(width) || y1 < 0 || y0 > float64(height) {
		return nil, "frame extends outside the image"
	}

	frame := &Frame{ID: r.ID, Title: strings.TrimSpace(r.Title), X: x, Y: y, Repaired: repairedX || repairedY}
	frame.Fit = fitPoints(r.Points, y.log)
	frame.points = r.Points
	if allLabelled(xAxis.Landmarks) {
		frame.xLabels = append([]frameLandmark{}, xAxis.Landmarks...)
		sort.Slice(frame.xLabels, func(i, j int) bool { return frame.xLabels[i].Value < frame.xLabels[j].Value })
	}
	return frame, ""
}

func buildSingleAxis(r frameReading, ink *inkMap, inkOK bool, width, height int) (*Frame, string) {
	along := 0
	if spread(r.X.Landmarks, 1) > spread(r.X.Landmarks, 0) {
		along = 1
	}
	if inkOK {
		checked, labelled := ink.checkAxis(r.X, along)
		if !labelled {
			return nil, "tick labels not visible in the image"
		}
		r.X = checked
	}
	axis, repaired, ok := repairAxis(r.X, along)
	if !ok {
		return nil, "landmarks disagree and there are too few to tell which is wrong"
	}
	m, reason := fitAxis(axis, along)
	if reason != "" {
		return nil, "axis " + reason
	}
	extent := float64(width)
	crossExtent := float64(height)
	if along == 1 {
		extent, crossExtent = crossExtent, extent
	}
	if spread(axis.Landmarks, 1-along) > axisStraightnessFrac*crossExtent {
		return nil, "axis is not straight"
	}
	p0, p1 := m.pixelOfLinear(m.min), m.pixelOfLinear(m.max)
	if math.Abs(p1-p0) < minFrameExtentFrac*extent {
		return nil, "frame too small"
	}
	if math.Min(p0, p1) < 0 || math.Max(p0, p1) > extent {
		return nil, "frame extends outside the image"
	}
	cross := 0.0
	for _, l := range axis.Landmarks {
		cross += l.At[1-along]
	}
	cross /= float64(len(axis.Landmarks))
	return &Frame{
		ID: r.ID, Title: strings.TrimSpace(r.Title), X: m, Repaired: repaired,
		single: &singleAxis{along: along, cross: cross},
	}, ""
}

func (f *Frame) singlePoint(v, lift float64) []float64 {
	along := f.X.pixelOfLinear(v)
	cross := f.single.cross - lift
	if f.single.along == 1 {
		return []float64{f.single.cross - lift, along}
	}
	return []float64{along, cross}
}

func (f *Frame) singleGeometry(kind string, points [][2]float64) ([][]float64, string) {
	values := make([]float64, 0, len(points))
	for _, p := range points {
		v, ok := f.X.linear(p[0])
		if !ok {
			return nil, "point not valid on a log axis"
		}
		values = append(values, v)
	}
	span := f.X.max - f.X.min
	inside := func(v, overhang float64) bool {
		return v >= f.X.min-span*overhang && v <= f.X.max+span*overhang
	}
	switch kind {
	case "marker", "text":
		if len(values) != 1 {
			return nil, "needs exactly one point"
		}
		overhang, lift := markerOverhangFrac, 0.0
		if kind == "text" {
			overhang, lift = textOverhangFrac, textLiftPx
		}
		if !inside(values[0], overhang) {
			return nil, "falls outside the frame"
		}
		return [][]float64{f.singlePoint(values[0], lift)}, ""
	case "line", "curve":
		if len(values) < 2 {
			return nil, "needs at least two points"
		}
		a, b := values[0], values[len(values)-1]
		if !inside(a, 0) || !inside(b, 0) {
			return nil, "falls outside the frame"
		}
		if kind == "line" {
			return [][]float64{f.singlePoint(a, spanLiftPx), f.singlePoint(b, spanLiftPx)}, ""
		}
		distance := math.Abs(f.X.pixelOfLinear(b) - f.X.pixelOfLinear(a))
		height := clamp(jumpHeightFrac*distance, minJumpHeightPx, maxJumpHeightPx)
		out := make([][]float64, jumpSamples)
		for i := range out {
			t := float64(i) / float64(jumpSamples-1)
			out[i] = f.singlePoint(a+(b-a)*t, height*4*t*(1-t))
		}
		return out, ""
	}
	return nil, "not a frame shape"
}

func allLabelled(ls []frameLandmark) bool {
	if len(ls) == 0 {
		return false
	}
	for _, l := range ls {
		if l.Label == "" {
			return false
		}
	}
	return true
}

func (f *Frame) TrendPoints() ([][2]float64, bool) {
	if f.Fit == nil || f.single != nil {
		return nil, false
	}
	y0, _ := f.FitAt(f.Fit.XMin)
	y1, _ := f.FitAt(f.Fit.XMax)
	return [][2]float64{{f.Fit.XMin, y0}, {f.Fit.XMax, y1}}, true
}

func repairAxis(a frameAxis, pixelAxis int) (frameAxis, bool, bool) {
	if len(a.Landmarks) < 3 || landmarkResidual(a, pixelAxis) <= landmarkTolerancePx {
		return a, false, true
	}
	if len(a.Landmarks) < minLandmarksToRepair {
		return a, false, false
	}
	best, bestResidual := a.Landmarks, math.Inf(1)
	for skip := range a.Landmarks {
		kept := append(append([]frameLandmark{}, a.Landmarks[:skip]...), a.Landmarks[skip+1:]...)
		if res := landmarkResidual(frameAxis{Scale: a.Scale, Landmarks: kept}, pixelAxis); res < bestResidual {
			best, bestResidual = kept, res
		}
	}
	if bestResidual > landmarkTolerancePx {
		return a, false, false
	}
	return frameAxis{Scale: a.Scale, Landmarks: best}, true, true
}

func landmarkResidual(a frameAxis, pixelAxis int) float64 {
	m, reason := fitAxis(a, pixelAxis)
	if reason != "" {
		return math.Inf(1)
	}
	worst := 0.0
	for _, l := range a.Landmarks {
		lv, _ := m.linear(l.Value)
		worst = math.Max(worst, math.Abs(m.pixelOfLinear(lv)-l.At[pixelAxis]))
	}
	return worst
}

func fitAxis(a frameAxis, pixelAxis int) (axisMap, string) {
	m := axisMap{log: strings.EqualFold(a.Scale, "log")}
	if len(a.Landmarks) < 2 {
		return m, "has fewer than two landmarks"
	}
	sorted := append([]frameLandmark{}, a.Landmarks...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].Value < sorted[j].Value })
	values := make([]float64, len(sorted))
	pixels := make([]float64, len(sorted))
	for i, l := range sorted {
		v, ok := m.linear(l.Value)
		if !ok {
			return m, "has a non-positive value on a log scale"
		}
		if i > 0 && v == values[i-1] {
			return m, "repeats a value"
		}
		values[i], pixels[i] = v, l.At[pixelAxis]
	}
	for i := 2; i < len(pixels); i++ {
		if (pixels[i]-pixels[i-1])*(pixels[1]-pixels[0]) <= 0 {
			return m, "is not monotonic"
		}
	}
	slope, intercept, ok := leastSquares(values, pixels)
	if !ok {
		return m, "could not be fitted"
	}
	m.a, m.b = intercept, slope
	m.min, m.max = values[0], values[len(values)-1]
	return m, ""
}

func fitPoints(points [][2]float64, logY bool) *FrameFit {
	xs := make([]float64, 0, len(points))
	ys := make([]float64, 0, len(points))
	for _, p := range points {
		y := p[1]
		if logY {
			if y <= 0 {
				continue
			}
			y = math.Log10(y)
		}
		xs = append(xs, p[0])
		ys = append(ys, y)
	}
	if len(xs) < minFitPoints {
		return nil
	}
	slope, intercept, ok := leastSquares(xs, ys)
	if !ok {
		return nil
	}
	fit := &FrameFit{Slope: slope, Intercept: intercept, XMin: xs[0], XMax: xs[0], Count: len(xs)}
	for _, x := range xs {
		fit.XMin, fit.XMax = math.Min(fit.XMin, x), math.Max(fit.XMax, x)
	}
	return fit
}

func leastSquares(xs, ys []float64) (slope, intercept float64, ok bool) {
	n := float64(len(xs))
	if n < 2 {
		return 0, 0, false
	}
	var mx, my float64
	for i := range xs {
		mx += xs[i]
		my += ys[i]
	}
	mx, my = mx/n, my/n
	var num, den float64
	for i := range xs {
		num += (xs[i] - mx) * (ys[i] - my)
		den += (xs[i] - mx) * (xs[i] - mx)
	}
	if den == 0 {
		return 0, 0, false
	}
	slope = num / den
	return slope, my - slope*mx, true
}

func spread(ls []frameLandmark, pixelAxis int) float64 {
	if len(ls) == 0 {
		return 0
	}
	lo, hi := ls[0].At[pixelAxis], ls[0].At[pixelAxis]
	for _, l := range ls {
		lo, hi = math.Min(lo, l.At[pixelAxis]), math.Max(hi, l.At[pixelAxis])
	}
	return hi - lo
}

func (f *Frame) Geometry(kind string, points [][2]float64) ([][]float64, string) {
	if f.single != nil {
		return f.singleGeometry(kind, points)
	}
	linear := make([][2]float64, 0, len(points))
	for _, p := range points {
		lx, okX := f.X.linear(p[0])
		ly, okY := f.Y.linear(p[1])
		if !okX || !okY {
			return nil, "point not valid on a log axis"
		}
		linear = append(linear, [2]float64{lx, ly})
	}

	switch kind {
	case "line", "curve":
		if len(linear) < 2 {
			return nil, "needs at least two points"
		}
		clipped := f.clipPolyline(linear)
		if len(clipped) < 2 {
			return nil, "falls outside the frame"
		}
		return f.pixels(clipped), ""
	case "marker", "text":
		if len(linear) != 1 {
			return nil, "needs exactly one point"
		}
		overhang := markerOverhangFrac
		if kind == "text" {
			overhang = textOverhangFrac
		}
		if !f.within(linear[0], overhang) {
			return nil, "falls outside the frame"
		}
		return f.pixels(linear), ""
	}
	return nil, "not a frame shape"
}

func (f *Frame) Outside(points [][2]float64) bool {
	if f.single != nil || len(points) != 1 {
		return false
	}
	lx, okX := f.X.linear(points[0][0])
	ly, okY := f.Y.linear(points[0][1])
	return okX && okY && !f.within([2]float64{lx, ly}, 0)
}

func (f *Frame) within(p [2]float64, overhang float64) bool {
	dx, dy := (f.X.max-f.X.min)*overhang, (f.Y.max-f.Y.min)*overhang
	return p[0] >= f.X.min-dx && p[0] <= f.X.max+dx && p[1] >= f.Y.min-dy && p[1] <= f.Y.max+dy
}

func (f *Frame) pixels(linear [][2]float64) [][]float64 {
	out := make([][]float64, len(linear))
	for i, p := range linear {
		out[i] = []float64{f.X.pixelOfLinear(p[0]), f.Y.pixelOfLinear(p[1])}
	}
	return out
}

func (f *Frame) clipPolyline(points [][2]float64) [][2]float64 {
	xmin, xmax, ymin, ymax := f.X.min, f.X.max, f.Y.min, f.Y.max
	if f.sketch != nil {
		dx, dy := (xmax-xmin)*textOverhangFrac, (ymax-ymin)*textOverhangFrac
		xmin, xmax, ymin, ymax = xmin-dx, xmax+dx, ymin-dy, ymax+dy
	}
	var out [][2]float64
	for i := 1; i < len(points); i++ {
		a, b, ok := clipSegment(points[i-1], points[i], xmin, xmax, ymin, ymax)
		if !ok {
			continue
		}
		if len(out) == 0 || out[len(out)-1] != a {
			out = append(out, a)
		}
		out = append(out, b)
	}
	return out
}

func clipSegment(a, b [2]float64, xmin, xmax, ymin, ymax float64) ([2]float64, [2]float64, bool) {
	t0, t1 := 0.0, 1.0
	dx, dy := b[0]-a[0], b[1]-a[1]
	edges := [4][2]float64{{-dx, a[0] - xmin}, {dx, xmax - a[0]}, {-dy, a[1] - ymin}, {dy, ymax - a[1]}}
	for _, e := range edges {
		p, q := e[0], e[1]
		if p == 0 {
			if q < 0 {
				return a, b, false
			}
			continue
		}
		t := q / p
		if p < 0 {
			t0 = math.Max(t0, t)
		} else {
			t1 = math.Min(t1, t)
		}
		if t0 > t1 {
			return a, b, false
		}
	}
	return [2]float64{a[0] + t0*dx, a[1] + t0*dy}, [2]float64{a[0] + t1*dx, a[1] + t1*dy}, true
}
