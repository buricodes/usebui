package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"html/template"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/annotation"
	"server-bui/internal/initialize"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/pkg/utils"
)

type fixture struct {
	Name        string
	ImagePath   string
	MediaType   string
	Question    string
	PageContext string
	Category    string
	Expected    string
	Hostile     bool
}

type evalResult struct {
	Keep        bool
	Narration   []string
	Annotations []models.Annotation
}

type outcome struct {
	Fixture        fixture
	ImageSrc       template.URL
	Width          int
	Height         int
	ElapsedMs      int64
	FirstStepMs    int64
	CatalogMs      int64
	Corrections    int
	Result         evalResult
	Dropped        []string
	Error          string
	Rung           int
	FramesRejected []string
	FramesRepaired int
}

func main() {
	dir := flag.String("dir", "logs/annotate-fixtures", "folder of fixtures, one subfolder each holding image.jpg|png and question.txt")
	model := flag.String("model", "", "override annotate.model (the page reader)")
	explainer := flag.String("explainer", "", "override annotate.explainerModel")
	verify := flag.String("verify", "", "override annotate.verifyPlacement: true or false")
	effort := flag.String("effort", "", "override annotate.effort")
	think := flag.Bool("think", false, "let the explainer think")
	only := flag.String("only", "", "run only fixtures whose name contains this")
	flag.Parse()

	utils.LoadDotEnv(".env")
	initialize.LoadConfig("config/config.yaml")
	initialize.LoadLogger()

	cfg := global.Config.Annotate
	if *model != "" {
		cfg.Model = *model
	}
	if *explainer != "" {
		cfg.ExplainerModel = *explainer
	}
	if *verify != "" {
		cfg.VerifyPlacement = *verify == "true"
	}
	if *effort != "" {
		cfg.Effort = *effort
	}
	if *think {
		cfg.ExplainerThinking = true
	}
	service := ai.NewAnnotateService(os.Getenv("ANTHROPIC_API_KEY"), cfg)
	if !service.Available() {
		log.Fatal("ANTHROPIC_API_KEY is not set")
	}

	fixtures, err := loadFixtures(*dir, *only)
	if err != nil {
		log.Fatal(err)
	}
	if len(fixtures) == 0 {
		log.Fatalf("no fixtures found in %s", *dir)
	}

	outcomes := make([]outcome, 0, len(fixtures))
	for _, f := range fixtures {
		fmt.Printf("%s ... ", f.Name)
		o := run(service, f)
		if o.Error != "" {
			fmt.Printf("error: %s\n", o.Error)
		} else {
			fmt.Printf("%d annotations, keep %v, %dms\n", len(o.Result.Annotations), o.Result.Keep, o.ElapsedMs)
		}
		outcomes = append(outcomes, o)
	}

	printSummary(outcomes)
	stamp := time.Now().Format("20060102-150405")
	resultsPath := filepath.Join(global.Config.Logging.Dir, fmt.Sprintf("annotate-eval-%s.json", stamp))
	if raw, err := json.MarshalIndent(outcomes, "", " "); err == nil {
		_ = os.WriteFile(resultsPath, raw, 0o644)
		absResults, _ := filepath.Abs(resultsPath)
		fmt.Println("results:", absResults)
	}
	out := filepath.Join(global.Config.Logging.Dir, fmt.Sprintf("annotate-eval-%s.html", stamp))
	if err := writeReport(out, cfg.Model+" reads, "+cfg.ExplainerModel+" explains, verify "+fmt.Sprint(cfg.VerifyPlacement), cfg.Effort, outcomes); err != nil {
		log.Fatal(err)
	}
	abs, _ := filepath.Abs(out)
	fmt.Println("report:", abs)
}

func loadFixtures(dir, only string) ([]fixture, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, fmt.Errorf("reading fixtures: %w", err)
	}
	var fixtures []fixture
	for _, e := range entries {
		if !e.IsDir() || (only != "" && !strings.Contains(e.Name(), only)) {
			continue
		}
		base := filepath.Join(dir, e.Name())
		question, err := os.ReadFile(filepath.Join(base, "question.txt"))
		if err != nil {
			continue
		}
		for _, candidate := range []struct{ file, media string }{
			{"image.jpg", "image/jpeg"}, {"image.jpeg", "image/jpeg"}, {"image.png", "image/png"},
		} {
			path := filepath.Join(base, candidate.file)
			if _, err := os.Stat(path); err == nil {
				f := fixture{
					Name:        e.Name(),
					ImagePath:   path,
					MediaType:   candidate.media,
					Question:    strings.TrimSpace(string(question)),
					PageContext: loadPageContext(base),
				}
				if raw, err := os.ReadFile(filepath.Join(base, "expected.json")); err == nil {
					var exp struct {
						Category string `json:"category"`
						Expected string `json:"expected"`
						Hostile  bool   `json:"hostile"`
					}
					if json.Unmarshal(raw, &exp) == nil {
						f.Category, f.Expected, f.Hostile = exp.Category, exp.Expected, exp.Hostile
					}
				}
				fixtures = append(fixtures, f)
				break
			}
		}
	}
	return fixtures, nil
}

func run(service *ai.AnnotateService, f fixture) outcome {
	o := outcome{Fixture: f}
	data, err := os.ReadFile(f.ImagePath)
	if err != nil {
		o.Error = err.Error()
		return o
	}
	file, err := os.Open(f.ImagePath)
	if err != nil {
		o.Error = err.Error()
		return o
	}
	cfg, _, err := image.DecodeConfig(file)
	file.Close()
	if err != nil {
		o.Error = "decoding image: " + err.Error()
		return o
	}
	o.Width, o.Height = cfg.Width, cfg.Height
	o.ImageSrc = template.URL("file://" + mustAbs(f.ImagePath))
	start := time.Now()

	o.Result = evalResult{Narration: []string{}, Annotations: []models.Annotation{}}
	assembler, stats, err := annotation.RunPipeline(context.Background(), service, annotation.PipelineInput{
		Question:    f.Question,
		PageContext: f.PageContext,
		Image:       data,
		MediaType:   f.MediaType,
		Width:       o.Width,
		Height:      o.Height,
	}, func(step models.AnnotateStep) {
		o.Result.Keep = o.Result.Keep || step.Keep
		o.Result.Narration = append(o.Result.Narration, step.Text)
		o.Result.Annotations = append(o.Result.Annotations, step.Annotations...)
	})
	o.FirstStepMs, o.CatalogMs, o.Corrections = stats.FirstStepMs, stats.CatalogMs, stats.Corrections
	o.Rung = annotation.DrawingLevel(o.Result.Annotations)
	o.FramesRejected, o.FramesRepaired = stats.FramesRejected, stats.FramesRepaired
	o.ElapsedMs = time.Since(start).Milliseconds()
	o.Dropped = assembler.Report.Dropped
	if err != nil {
		o.Error = err.Error()
	}
	return o
}

func loadPageContext(dir string) string {
	raw, err := os.ReadFile(filepath.Join(dir, "context.json"))
	if err != nil {
		return ""
	}
	var browserCtx models.BrowserContext
	if err := json.Unmarshal(raw, &browserCtx); err != nil {
		return ""
	}
	return prompt.FormatBrowserContext(browserCtx)
}

func mustAbs(p string) string {
	abs, err := filepath.Abs(p)
	if err != nil {
		return p
	}
	return abs
}

func writeReport(path, model, effort string, outcomes []outcome) error {
	tmpl := template.Must(template.New("report").Funcs(template.FuncMap{
		"pct": func(v float64) string { return fmt.Sprintf("%.2f%%", v/10) },
		"pts": func(points []models.AnnotationPoint) string {
			parts := make([]string, len(points))
			for i, p := range points {
				parts[i] = fmt.Sprintf("%.1f,%.1f", p.X, p.Y)
			}
			return strings.Join(parts, " ")
		},
	}).Parse(reportTemplate))
	file, err := os.Create(path)
	if err != nil {
		return err
	}
	defer file.Close()
	return tmpl.Execute(file, map[string]any{
		"Model":         model,
		"Effort":        effort,
		"PromptVersion": prompt.AnnotatePromptVersion,
		"Generated":     time.Now().Format(time.RFC1123),
		"Outcomes":      outcomes,
	})
}

const reportTemplate = `<!doctype html>
<html><head><meta charset="utf-8"><title>Annotate eval</title>
<style>
body{font:14px/1.5 -apple-system,sans-serif;margin:24px;background:#f6f6f4;color:#222}
.card{background:#fff;border-radius:10px;padding:16px;margin:0 0 28px;box-shadow:0 1px 3px #0002}
.stage{position:relative;display:inline-block;max-width:100%}
.stage img{display:block;max-width:100%;height:auto}
.mark{position:absolute;border:2px solid #e8590c;border-radius:4px;box-sizing:border-box}
.mark.secondary{border-color:#f59f00}.mark.muted{border-color:#adb5bd;border-style:dashed}
.mark span{position:absolute;top:-20px;left:-2px;background:#e8590c;color:#fff;font-size:11px;padding:1px 5px;border-radius:3px;white-space:nowrap}
.meta{color:#666;font-size:12px}.err{color:#c92a2a}
ol{margin:6px 0 10px 18px;padding:0}
.rate label{margin-right:14px}
.geo{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.geo polyline{fill:none;stroke:#e8590c;stroke-width:3;vector-effect:non-scaling-stroke}
.geo polyline.dashed{stroke-dasharray:8 6}.geo circle{fill:#e8590c}
.geo-text{position:absolute;transform:translate(-50%,-50%);color:#e8590c;font:600 13px -apple-system,sans-serif;white-space:nowrap;text-shadow:0 0 3px #fff}
</style></head><body>
<h1>Annotate eval</h1>
<p class="meta">{{.Model}} · effort {{.Effort}} · prompt {{.PromptVersion}} · {{.Generated}}</p>
{{range .Outcomes}}
<div class="card">
  <h3>{{.Fixture.Name}}</h3>
  <p><b>Q:</b> {{.Fixture.Question}}</p>
  {{if .Error}}<p class="err">{{.Error}}</p>{{else}}
  <p class="meta">first step {{.FirstStepMs}} ms · catalog {{.CatalogMs}} ms · {{.Corrections}} corrected · total {{.ElapsedMs}} ms · {{.Width}}×{{.Height}} · keep {{.Result.Keep}} · {{len .Result.Annotations}} kept{{if .Dropped}} · dropped: {{range .Dropped}}{{.}}; {{end}}{{end}}</p>
  <ol start="0">{{range .Result.Narration}}<li>{{.}}</li>{{end}}</ol>
  <div class="stage"><img src="{{.ImageSrc}}">
  <svg class="geo" viewBox="0 0 1000 1000" preserveAspectRatio="none">{{range .Result.Annotations}}{{if .Points}}{{if eq .Type "marker"}}{{with index .Points 0}}<circle cx="{{.X}}" cy="{{.Y}}" r="5"/>{{end}}{{else if ne .Type "text"}}<polyline class="{{if .Dashed}}dashed{{end}}" points="{{pts .Points}}"/>{{end}}{{end}}{{end}}</svg>
  {{range .Result.Annotations}}{{if .Points}}{{if eq .Type "text"}}{{with index .Points 0}}<div class="geo-text" style="left:{{pct .X}};top:{{pct .Y}}">{{end}}{{.Text}}</div>{{end}}{{else}}<div class="mark {{.Emphasis}}" style="left:{{pct .Target.Box.X}};top:{{pct .Target.Box.Y}};width:{{pct .Target.Box.W}};height:{{pct .Target.Box.H}}"><span>{{.ID}} {{.Type}} · s{{.Cue}}{{if .Text}} · {{.Text}}{{end}}</span></div>{{end}}{{end}}
  </div>
  <p class="rate">Placement: <label><input type="radio" name="{{.Fixture.Name}}"> correct</label><label><input type="radio" name="{{.Fixture.Name}}"> close</label><label><input type="radio" name="{{.Fixture.Name}}"> wrong</label></p>
  {{end}}
</div>
{{end}}
</body></html>`

func printSummary(outcomes []outcome) {
	rungNames := map[int]string{1: "chart frame", 2: "relation or shape", 3: "plain marks", 4: "words only"}
	byCategory := map[string]map[int]int{}
	rejected := map[string]int{}
	repaired := 0
	for _, o := range outcomes {
		if o.Error != "" {
			continue
		}
		category := o.Fixture.Category
		if category == "" {
			category = "uncategorised"
		}
		if byCategory[category] == nil {
			byCategory[category] = map[int]int{}
		}
		byCategory[category][o.Rung]++
		for _, r := range o.FramesRejected {
			rejected[r]++
		}
		repaired += o.FramesRepaired
	}
	categories := make([]string, 0, len(byCategory))
	for c := range byCategory {
		categories = append(categories, c)
	}
	sort.Strings(categories)
	fmt.Println("\nlevel reached, by category:")
	for _, c := range categories {
		parts := []string{}
		for rung := 1; rung <= 4; rung++ {
			if n := byCategory[c][rung]; n > 0 {
				parts = append(parts, fmt.Sprintf("%s %d", rungNames[rung], n))
			}
		}
		fmt.Printf("  %-14s %s\n", c, strings.Join(parts, ", "))
	}
	fmt.Printf("chart frames repaired: %d\n", repaired)
	if len(rejected) > 0 {
		fmt.Println("chart frames rejected:")
		for reason, n := range rejected {
			fmt.Printf("  %dx %s\n", n, reason)
		}
	}
}
