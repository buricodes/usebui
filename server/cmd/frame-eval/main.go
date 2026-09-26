package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"html/template"
	"log"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/annotation"
	"server-bui/internal/initialize"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/pkg/utils"
)

type truth struct {
	Image  [2]int       `json:"image"`
	Plot   [4]float64   `json:"plot"`
	XTicks [][3]float64 `json:"xTicks"`
	YTicks [][3]float64 `json:"yTicks"`
	LogY   bool         `json:"logY"`
	Fit    struct {
		Slope     float64    `json:"slope"`
		Intercept float64    `json:"intercept"`
		XRange    [2]float64 `json:"xRange"`
	} `json:"fit"`
}

type mapping struct {
	log  bool
	a, b float64
}

func (m mapping) toPixel(v float64) float64 {
	if m.log {
		v = math.Log10(v)
	}
	return m.a + m.b*v
}

func fit(values, pixels []float64, logScale bool) (mapping, bool) {
	xs := make([]float64, len(values))
	for i, v := range values {
		if logScale {
			v = math.Log10(v)
		}
		xs[i] = v
	}
	var mx, my float64
	for i := range xs {
		mx += xs[i]
		my += pixels[i]
	}
	n := float64(len(xs))
	mx, my = mx/n, my/n
	var num, den float64
	for i := range xs {
		num += (xs[i] - mx) * (pixels[i] - my)
		den += (xs[i] - mx) * (xs[i] - mx)
	}
	if den == 0 {
		return mapping{}, false
	}
	b := num / den
	return mapping{log: logScale, a: my - b*mx, b: b}, true
}

type result struct {
	Name      string
	ImageSrc  template.URL
	W, H      int
	ElapsedMs int64
	Pass      string
	FrameErr  string
	LineErr   string
	AngleErr  string
	Note      string
	TrueLine  [4]float64
	ModelLine [4]float64
	HasLine   bool
	TrueTicks [][2]float64
	Error     string
}

func main() {
	dir := flag.String("dir", "logs/frame-fixtures", "folder of chart fixtures")
	model := flag.String("model", "", "override annotate.frameModel")
	only := flag.String("only", "", "run only fixtures whose name contains this")
	flag.Parse()

	utils.LoadDotEnv(".env")
	initialize.LoadConfig("config/config.yaml")
	initialize.LoadLogger()
	cfg := global.Config.Annotate
	if *model != "" {
		cfg.FrameModel = *model
	}
	svc := ai.NewAnnotateService(os.Getenv("ANTHROPIC_API_KEY"), cfg)

	entries, err := os.ReadDir(*dir)
	if err != nil {
		log.Fatal(err)
	}
	names := []string{}
	for _, e := range entries {
		if e.IsDir() && (*only == "" || strings.Contains(e.Name(), *only)) {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)

	results := []result{}
	for _, name := range names {
		r := run(svc, cfg.FrameModel, filepath.Join(*dir, name), name)
		fmt.Printf("%-16s %-4s frame %-14s line %-14s angle %-6s %5dms %s %s\n",
			name, r.Pass, r.FrameErr, r.LineErr, r.AngleErr, r.ElapsedMs, r.Note, r.Error)
		results = append(results, r)
	}

	out := filepath.Join(global.Config.Logging.Dir, fmt.Sprintf("frame-eval-%s.html", time.Now().Format("20060102-150405")))
	if err := writeReport(out, cfg.FrameModel, results); err != nil {
		log.Fatal(err)
	}
	abs, _ := filepath.Abs(out)
	fmt.Println("report:", abs)
}

func run(svc *ai.AnnotateService, model, dir, name string) result {
	r := result{Name: name}
	var t truth
	raw, err := os.ReadFile(filepath.Join(dir, "truth.json"))
	if err == nil {
		err = json.Unmarshal(raw, &t)
	}
	if err != nil {
		r.Error = err.Error()
		return r
	}
	question, _ := os.ReadFile(filepath.Join(dir, "question.txt"))
	image, err := os.ReadFile(filepath.Join(dir, "image.jpg"))
	if err != nil {
		r.Error = err.Error()
		return r
	}
	abs, _ := filepath.Abs(filepath.Join(dir, "image.jpg"))
	r.ImageSrc = template.URL("file://" + abs)
	r.W, r.H = t.Image[0], t.Image[1]
	expectNone := strings.Contains(name, "no-labels")
	for _, tk := range t.XTicks {
		r.TrueTicks = append(r.TrueTicks, [2]float64{tk[1], tk[2]})
	}
	for _, tk := range t.YTicks {
		r.TrueTicks = append(r.TrueTicks, [2]float64{tk[1], tk[2]})
	}

	start := time.Now()
	frames, rejected, err := annotation.ReadFrames(context.Background(), svc, annotation.PipelineInput{
		Question: strings.TrimSpace(string(question)), Image: image, MediaType: "image/jpeg", Width: r.W, Height: r.H,
	})
	r.ElapsedMs = time.Since(start).Milliseconds()
	if err != nil {
		r.Error = err.Error()
		return r
	}
	if len(rejected) > 0 {
		r.Note = "rejected: " + strings.Join(rejected, "; ")
	}
	if len(frames) == 0 {
		r.FrameErr, r.LineErr, r.AngleErr = "none", "-", "-"
		if expectNone {
			r.Pass = "PASS"
		} else {
			r.Pass = "FAIL"
		}
		return r
	}
	frame := frames[0]
	if frame.Repaired {
		r.Note = strings.TrimSpace(r.Note + " repaired")
	}
	if expectNone {
		r.Pass = "FAIL"
	}

	trueX, _ := fit(column(t.XTicks, 0), column(t.XTicks, 1), false)
	trueY, _ := fit(column(t.YTicks, 0), column(t.YTicks, 2), t.LogY)
	var frameErrs []float64
	x0, x1 := t.XTicks[0][0], t.XTicks[len(t.XTicks)-1][0]
	y0, y1 := t.YTicks[0][0], t.YTicks[len(t.YTicks)-1][0]
	for i := 0; i <= 4; i++ {
		for j := 0; j <= 4; j++ {
			vx := x0 + (x1-x0)*float64(i)/4
			vy := y0 + (y1-y0)*float64(j)/4
			if t.LogY {
				vy = math.Pow(10, math.Log10(y0)+(math.Log10(y1)-math.Log10(y0))*float64(j)/4)
			}
			p, ok := frame.ToPixel(vx, vy)
			if ok {
				frameErrs = append(frameErrs, math.Hypot(p[0]-trueX.toPixel(vx), p[1]-trueY.toPixel(vy)))
			}
		}
	}
	r.FrameErr = fmt.Sprintf("%.1f/%.1f px", mean(frameErrs), maxOf(frameErrs))

	lx0, lx1 := t.Fit.XRange[0], t.Fit.XRange[1]
	trueAt := func(x float64) float64 {
		v := t.Fit.Intercept + t.Fit.Slope*x
		if t.LogY {
			v = math.Pow(10, v)
		}
		return trueY.toPixel(v)
	}
	r.TrueLine = [4]float64{trueX.toPixel(lx0), trueAt(lx0), trueX.toPixel(lx1), trueAt(lx1)}
	if frame.Fit == nil {
		r.LineErr, r.AngleErr = "no fit", "-"
		if r.Pass == "" {
			r.Pass = "FAIL"
		}
		return r
	}
	modelAt := func(x float64) float64 {
		y, _ := frame.FitAt(x)
		p, _ := frame.ToPixel(x, y)
		return p[1]
	}
	a, _ := frame.ToPixel(lx0, 1)
	b, _ := frame.ToPixel(lx1, 1)
	r.HasLine = true
	r.ModelLine = [4]float64{a[0], modelAt(lx0), b[0], modelAt(lx1)}
	var gaps []float64
	for k := 0; k <= 10; k++ {
		x := lx0 + (lx1-lx0)*float64(k)/10
		gaps = append(gaps, math.Abs(modelAt(x)-trueAt(x)))
	}
	r.LineErr = fmt.Sprintf("%.1f/%.1f px", mean(gaps), maxOf(gaps))
	angle := func(l [4]float64) float64 { return math.Atan2(l[3]-l[1], l[2]-l[0]) * 180 / math.Pi }
	r.AngleErr = fmt.Sprintf("%.1f°", math.Abs(angle(r.ModelLine)-angle(r.TrueLine)))
	if r.Pass == "" {
		if maxOf(gaps) <= 0.04*float64(r.H) {
			r.Pass = "PASS"
		} else {
			r.Pass = "FAIL"
		}
	}
	return r
}

func column(rows [][3]float64, i int) []float64 {
	out := make([]float64, len(rows))
	for k, row := range rows {
		out[k] = row[i]
	}
	return out
}

func mean(v []float64) float64 {
	if len(v) == 0 {
		return 0
	}
	s := 0.0
	for _, x := range v {
		s += x
	}
	return s / float64(len(v))
}

func maxOf(v []float64) float64 {
	m := 0.0
	for _, x := range v {
		m = math.Max(m, x)
	}
	return m
}

func writeReport(path, model string, results []result) error {
	tmpl := template.Must(template.New("r").Parse(reportTemplate))
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	return tmpl.Execute(f, map[string]any{"Model": model, "Version": prompt.FramePromptVersion, "Results": results})
}

const reportTemplate = `<!doctype html><html><head><meta charset="utf-8"><title>Frame eval</title>
<style>body{font:14px -apple-system,sans-serif;margin:20px;background:#f4f4f2}.card{background:#fff;padding:14px;margin:0 0 22px;border-radius:10px}
.meta{color:#555;font-size:12px}svg{display:block;max-width:100%;height:auto}</style></head><body>
<h1>Frame eval</h1><p class="meta">{{.Model}} · prompt {{.Version}} · green = true best-fit line and true ticks, orange = line fitted in code through the model's frame</p>
{{range .Results}}<div class="card"><h3>{{.Name}} · {{.Pass}}</h3>
<p class="meta">frame {{.FrameErr}} · line {{.LineErr}} · angle {{.AngleErr}} · {{.ElapsedMs}} ms {{.Note}} {{.Error}}</p>
<svg viewBox="0 0 {{.W}} {{.H}}" width="{{.W}}"><image href="{{.ImageSrc}}" width="{{.W}}" height="{{.H}}"/>
{{range .TrueTicks}}<circle cx="{{index . 0}}" cy="{{index . 1}}" r="5" fill="none" stroke="#1a9c3c" stroke-width="2"/>{{end}}
<line x1="{{index .TrueLine 0}}" y1="{{index .TrueLine 1}}" x2="{{index .TrueLine 2}}" y2="{{index .TrueLine 3}}" stroke="#1a9c3c" stroke-width="3"/>
{{if .HasLine}}<line x1="{{index .ModelLine 0}}" y1="{{index .ModelLine 1}}" x2="{{index .ModelLine 2}}" y2="{{index .ModelLine 3}}" stroke="#f08c00" stroke-width="3"/>{{end}}
</svg></div>{{end}}</body></html>`
