package main

import (
	"context"
	"flag"
	"fmt"
	"html/template"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/annotation"
	"server-bui/internal/initialize"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/pkg/jsonutil"
	"server-bui/pkg/utils"
)

type fixture struct {
	Name      string
	ImagePath string
	MediaType string
	Question  string
}

type outcome struct {
	Fixture   fixture
	ImageSrc  template.URL
	Width     int
	Height    int
	ElapsedMs int64
	Result    models.AnnotateResult
	Dropped   []string
	Error     string
}

func main() {
	dir := flag.String("dir", "logs/annotate-fixtures", "folder of fixtures, one subfolder each holding image.jpg|png and question.txt")
	model := flag.String("model", "", "override annotate.model")
	effort := flag.String("effort", "", "override annotate.effort")
	only := flag.String("only", "", "run only fixtures whose name contains this")
	flag.Parse()

	utils.LoadDotEnv(".env")
	initialize.LoadConfig("config/config.yaml")
	initialize.LoadLogger()

	cfg := global.Config.Annotate
	if *model != "" {
		cfg.Model = *model
	}
	if *effort != "" {
		cfg.Effort = *effort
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
			fmt.Printf("%d annotations, %dms\n", len(o.Result.Annotations), o.ElapsedMs)
		}
		outcomes = append(outcomes, o)
	}

	out := filepath.Join(global.Config.Logging.Dir, fmt.Sprintf("annotate-eval-%s.html", time.Now().Format("20060102-150405")))
	if err := writeReport(out, cfg.Model, cfg.Effort, outcomes); err != nil {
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
				fixtures = append(fixtures, fixture{e.Name(), path, candidate.media, strings.TrimSpace(string(question))})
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
	content, err := service.Annotate(context.Background(), prompt.AnnotateSystemInstruction, prompt.ComposeAnnotatePrompt(f.Question, o.Width, o.Height), data, f.MediaType, nil)
	o.ElapsedMs = time.Since(start).Milliseconds()
	if err != nil {
		o.Error = err.Error()
		return o
	}
	extracted := jsonutil.ExtractJSON(content)
	if extracted == nil {
		o.Error = "no JSON in model output: " + content
		return o
	}
	result, report, err := annotation.Parse(extracted, o.Width, o.Height)
	if err != nil {
		o.Error = err.Error()
		return o
	}
	o.Result, o.Dropped = result, report.Dropped
	return o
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
</style></head><body>
<h1>Annotate eval</h1>
<p class="meta">{{.Model}} · effort {{.Effort}} · prompt {{.PromptVersion}} · {{.Generated}}</p>
{{range .Outcomes}}
<div class="card">
  <h3>{{.Fixture.Name}}</h3>
  <p><b>Q:</b> {{.Fixture.Question}}</p>
  {{if .Error}}<p class="err">{{.Error}}</p>{{else}}
  <p class="meta">{{.ElapsedMs}} ms · {{.Width}}×{{.Height}} · {{len .Result.Annotations}} kept{{if .Dropped}} · dropped: {{range .Dropped}}{{.}}; {{end}}{{end}}</p>
  <ol start="0">{{range .Result.Narration}}<li>{{.}}</li>{{end}}</ol>
  <div class="stage"><img src="{{.ImageSrc}}">
  {{range .Result.Annotations}}<div class="mark {{.Emphasis}}" style="left:{{pct .Target.Box.X}};top:{{pct .Target.Box.Y}};width:{{pct .Target.Box.W}};height:{{pct .Target.Box.H}}"><span>{{.ID}} {{.Type}} · s{{.Cue}}{{if .Text}} · {{.Text}}{{end}}</span></div>{{end}}
  </div>
  <p class="rate">Placement: <label><input type="radio" name="{{.Fixture.Name}}"> correct</label><label><input type="radio" name="{{.Fixture.Name}}"> close</label><label><input type="radio" name="{{.Fixture.Name}}"> wrong</label></p>
  {{end}}
</div>
{{end}}
</body></html>`
