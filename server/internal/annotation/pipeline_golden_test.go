package annotation

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/color"
	"image/png"
	"io"
	"log/slog"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/pkg/httpx"
	"server-bui/pkg/setting"
)

var cannedReplies = map[string]string{
	prompt.AnnotateOpenerInstruction: `{"steps":[{"say":"Let me show you."}]}`,
	prompt.AnnotateReaderInstruction: `{"regions":[
		{"id":"r1","label":"Total","kind":"text","box":[40,40,140,90]},
		{"id":"r2","label":"Chart","kind":"chart","box":[200,60,360,220]},
		{"id":"r3","label":"Button","kind":"control","box":[60,200,160,240]}]}`,
	prompt.AnnotateVerifyInstruction: `{"corrections":[{"id":"r3","box":[58,198,162,242]}]}`,
	prompt.FrameReaderInstruction:    `{"frames":[]}`,
	prompt.AnnotateExplainerInstruction: `{"steps":[
		{"say":"This is the total.","marks":[{"type":"box","region":"r1","emphasis":"primary"}]},
		{"say":"It feeds the chart.","marks":[{"type":"line","from":"r1","to":"r2","arrow":true}]},
		{"say":"Then you press here.","keep":true,"marks":[{"type":"sequence","regions":["r1","r2","r3"]}]},
		{"say":"Around the chart.","marks":[{"type":"shape","shape":"loop","around":["r2"]}]},
		{"say":"Odd ones.","marks":[
			{"type":"marker","frame":"f9","points":[[1,2]]},
			{"type":"line"},
			{"type":"label","region":"nope","text":"x"},
			{"type":"label","region":"r3","text":"Press"}]}]}`,
}

type cannedModel struct{}

func (cannedModel) RoundTrip(req *http.Request) (*http.Response, error) {
	var body struct {
		System []struct {
			Text string `json:"text"`
		} `json:"system"`
	}
	raw, _ := io.ReadAll(req.Body)
	_ = json.Unmarshal(raw, &body)
	reply := ""
	if len(body.System) > 0 {
		reply = cannedReplies[body.System[0].Text]
	}
	delta, _ := json.Marshal(map[string]any{"type": "content_block_delta", "index": 0, "delta": map[string]string{"type": "text_delta", "text": reply}})
	stream := "event: content_block_delta\ndata: " + string(delta) + "\n\n" +
		"event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":1}}\n\n"
	return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(stream)), Header: http.Header{}}, nil
}

func testImage(t *testing.T) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 400, 300))
	for y := 0; y < 300; y++ {
		for x := 0; x < 400; x++ {
			img.Set(x, y, color.White)
		}
	}
	ink := color.Black
	for _, box := range [][4]int{{40, 40, 140, 90}, {200, 60, 360, 220}, {60, 200, 160, 240}} {
		for x := box[0]; x <= box[2]; x++ {
			img.Set(x, box[1], ink)
			img.Set(x, box[3], ink)
		}
		for y := box[1]; y <= box[3]; y++ {
			img.Set(box[0], y, ink)
			img.Set(box[2], y, ink)
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

type pipelineRecord struct {
	Steps    []models.AnnotateStep `json:"steps"`
	Received int                   `json:"received"`
	Dropped  []string              `json:"dropped"`
	Regions  int                   `json:"regions"`
	Fixed    int                   `json:"corrections"`
	Frames   int                   `json:"frames"`
}

func TestPipelineOutputIsUnchanged(t *testing.T) {
	previous := httpx.Transport
	httpx.Transport = cannedModel{}
	defer func() { httpx.Transport = previous }()

	svc := ai.NewAnnotateService("key", setting.AnnotateSettings{
		Model: "reader", ExplainerModel: "explainer", FrameModel: "frames", Frames: true, Freehand: true,
		VerifyPlacement: true, MaxTokens: 1000, TimeoutSeconds: 30, MaxConcurrent: 8,
	})
	var steps []models.AnnotateStep
	assembler, stats, err := RunPipeline(context.Background(), svc, PipelineInput{
		Question: "explain this", Image: testImage(t), MediaType: "image/png", Width: 400, Height: 300,
	}, func(step models.AnnotateStep) { steps = append(steps, step) })
	if err != nil {
		t.Fatal(err)
	}
	got := pipelineRecord{
		Steps: steps, Received: assembler.Report.Received, Dropped: assembler.Report.Dropped,
		Regions: stats.Regions, Fixed: stats.Corrections, Frames: stats.Frames,
	}

	path := filepath.Join("testdata", "pipeline_golden.json")
	gotJSON, _ := json.MarshalIndent(got, "", "  ")
	if os.Getenv("UPDATE_GOLDEN") == "1" {
		if err := os.WriteFile(path, append(gotJSON, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	wantJSON, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("missing golden %s: %v", path, err)
	}
	var want, have any
	_ = json.Unmarshal(wantJSON, &want)
	_ = json.Unmarshal(gotJSON, &have)
	if !reflect.DeepEqual(roundFloats(want), roundFloats(have)) {
		t.Fatalf("pipeline output changed:\nwant %s\ngot  %s", wantJSON, gotJSON)
	}
}

const goldenPrecision = 1e6

func roundFloats(value any) any {
	switch v := value.(type) {
	case float64:
		return math.Round(v*goldenPrecision) / goldenPrecision
	case []any:
		for i, item := range v {
			v[i] = roundFloats(item)
		}
	case map[string]any:
		for key, item := range v {
			v[key] = roundFloats(item)
		}
	}
	return value
}

func TestMain(m *testing.M) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	os.Exit(m.Run())
}
