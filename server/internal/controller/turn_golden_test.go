package controller

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/elevenlabs"
	"server-bui/internal/service/job"
	"server-bui/internal/service/turn"
	"server-bui/pkg/httpx"
	"server-bui/pkg/setting"
)

type turnScenario struct {
	name        string
	payload     models.TurnPayload
	audio       bool
	modelReply  string
	modelStatus int
	sttReply    string
	sttStatus   int
}

const deltaGap = 10 * time.Millisecond

type fakeUpstream struct{ scenario turnScenario }

func (f fakeUpstream) RoundTrip(req *http.Request) (*http.Response, error) {
	body, _ := io.ReadAll(req.Body)
	switch {
	case strings.Contains(req.URL.Host, "anthropic"):
		if f.scenario.modelStatus != 0 {
			return reply(f.scenario.modelStatus, `{"type":"error","error":{"type":"invalid_request_error","message":"bad"}}`), nil
		}
		return streamReply(modelEvents(f.scenario.modelReply)), nil
	case strings.Contains(req.URL.Path, "text-to-speech"):
		var spoken struct {
			Text string `json:"text"`
		}
		_ = json.Unmarshal(body, &spoken)
		return reply(http.StatusOK, "audio:"+spoken.Text), nil
	case strings.Contains(req.URL.Path, "speech-to-text"):
		status := f.scenario.sttStatus
		if status == 0 {
			status = http.StatusOK
		}
		return reply(status, f.scenario.sttReply), nil
	}
	return reply(http.StatusNotFound, "unexpected "+req.URL.String()), nil
}

func reply(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body)), Header: http.Header{}}
}

func streamReply(events []string) *http.Response {
	reader, writer := io.Pipe()
	go func() {
		for _, event := range events {
			time.Sleep(deltaGap)
			_, _ = writer.Write([]byte(event))
		}
		_ = writer.Close()
	}()
	return &http.Response{StatusCode: http.StatusOK, Body: reader, Header: http.Header{}}
}

func modelEvents(text string) []string {
	events := []string{"event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":1}}}\n\n"}
	for _, piece := range splitEvery(text, 12) {
		delta, _ := json.Marshal(map[string]any{"type": "content_block_delta", "index": 0, "delta": map[string]string{"type": "text_delta", "text": piece}})
		events = append(events, "event: content_block_delta\ndata: "+string(delta)+"\n\n")
	}
	return append(events, "event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":1}}\n\n")
}

func splitEvery(text string, size int) []string {
	runes := []rune(text)
	var pieces []string
	for len(runes) > 0 {
		n := min(size, len(runes))
		pieces = append(pieces, string(runes[:n]))
		runes = runes[n:]
	}
	return pieces
}

func turnSettings() {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	global.Config = &setting.Config{Turn: setting.TurnSettings{FillerDelaySeconds: 600, LargeContextWarnBytes: 1 << 20, JourneyBudgetChars: 4000}}
}

func newTestTurnController() *TurnController {
	anthropic := setting.AnthropicSettings{Model: "turn-model", MaxTokens: 1000, TimeoutSeconds: 30, MaxConcurrent: 4}
	aiService := &ai.AIService{Turn: ai.NewTextModel("turn", "key", anthropic), Fast: ai.NewTextModel("fast", "key", anthropic)}
	voice := elevenlabs.New("key", true,
		setting.ElevenLabsSettings{DefaultVoiceID: "voice", ModelID: "tts", TimeoutSeconds: 30, MaxConcurrent: 4},
		setting.STTElevenLabsSettings{ModelID: "stt", TimeoutSeconds: 30, MaxConcurrent: 4},
	)
	return NewTurnController(turn.NewService(aiService, nil, voice, job.NewJobService(nil, aiService)))
}

type recordedEvent struct {
	Event string          `json:"event"`
	Data  json.RawMessage `json:"data"`
}

func runTurnScenario(t *testing.T, s turnScenario) []recordedEvent {
	t.Helper()
	previous := httpx.Transport
	httpx.Transport = fakeUpstream{scenario: s}
	defer func() { httpx.Transport = previous }()

	fields := map[string]string{"payload": mustJSON(t, s.payload)}
	c := formContextWithAudio(t, fields, s.audio)
	recorder := c.Writer.(interface{ Body() string })
	c.Set(middlewares.ContextUserKey, repo.User{ID: 1})
	newTestTurnController().Turn(c)
	return parseRecordedSSE(t, recorder.Body())
}

func parseRecordedSSE(t *testing.T, body string) []recordedEvent {
	t.Helper()
	var events []recordedEvent
	var current recordedEvent
	scanner := bufio.NewScanner(strings.NewReader(body))
	scanner.Buffer(make([]byte, 0, 64<<10), 1<<20)
	for scanner.Scan() {
		line := scanner.Text()
		switch {
		case strings.HasPrefix(line, "event:"):
			current = recordedEvent{Event: strings.TrimSpace(strings.TrimPrefix(line, "event:"))}
		case strings.HasPrefix(line, "data:"):
			current.Data = json.RawMessage(strings.TrimSpace(strings.TrimPrefix(line, "data:")))
			events = append(events, current)
		}
	}
	return normalizeBlockIDs(events)
}

func normalizeBlockIDs(events []recordedEvent) []recordedEvent {
	names := map[string]string{}
	for i, e := range events {
		var fields map[string]any
		if json.Unmarshal(e.Data, &fields) != nil {
			continue
		}
		id, ok := fields["id"].(string)
		if !ok || (e.Event != string(models.TurnEventNameBlock) && e.Event != string(models.TurnEventNameReveal)) {
			continue
		}
		if _, seen := names[id]; !seen {
			names[id] = fmt.Sprintf("block-%d", len(names)+1)
		}
		fields["id"] = names[id]
		events[i].Data, _ = json.Marshal(fields)
	}
	return events
}

func checkTurnGolden(t *testing.T, name string, got []recordedEvent) {
	t.Helper()
	path := filepath.Join("testdata", "turn_events", name+".json")
	gotJSON, _ := json.MarshalIndent(got, "", "  ")
	if os.Getenv("UPDATE_GOLDEN") == "1" {
		if err := os.WriteFile(path, append(gotJSON, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	wantJSON, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("missing golden %s (run with UPDATE_GOLDEN=1): %v", path, err)
	}
	var want, have any
	_ = json.Unmarshal(wantJSON, &want)
	_ = json.Unmarshal(gotJSON, &have)
	if !reflect.DeepEqual(want, have) {
		t.Fatalf("%s: /turn events changed:\nwant %s\ngot  %s", name, wantJSON, gotJSON)
	}
}

func baseTurn(transcript string) models.TurnPayload {
	return models.TurnPayload{
		Context:    models.BrowserContext{URL: "https://example.com", Title: "Example", Tree: models.ContextNode{Role: "main"}},
		Transcript: transcript,
	}
}

func followUpTurn(question string) models.TurnPayload {
	payload := baseTurn("")
	payload.Proactive = true
	payload.FollowUp = &models.TaskFollowUp{Question: question}
	return payload
}

func TestTurnEventsAreUnchanged(t *testing.T) {
	turnSettings()
	scenarios := []turnScenario{
		{name: "spoken_reply", payload: baseTurn("what is this page"), modelReply: `{"type":"reply","text":"It is an example page. Nothing else here.","summary":"Asked about the page."}`},
		{name: "reply_with_blocks", payload: baseTurn("summarise this for me"), modelReply: `{"type":"reply","blocks":[{"kind":"text","text":"Example page summary.","afterSentence":0}],"text":"Here is the summary. It is short.","summary":"Summarised the page."}`},
		{name: "doing_hand_off", payload: baseTurn("open the inbox"), modelReply: `{"type":"doing","goal":"open the inbox","values":{},"text":"Opening it now.","summary":"Asked to open the inbox."}`},
		{name: "doing_then_answer", payload: baseTurn("open the latest email and read it out"), modelReply: `{"type":"doing","goal":"open the most recent email","answerAfter":"read the email out loud","text":"On it.","summary":"Asked to open and read the latest email."}`},
		{name: "follow_up_answer", payload: followUpTurn("read the email out loud"), modelReply: `{"type":"reply","text":"It's a receipt from ElevenLabs. You paid five dollars.","summary":"Read the email out."}`},
		{name: "structured_doing", payload: baseTurn("text Sam hello"), modelReply: `{"type":"doing","goal":"send Sam a message saying hello","values":[{"name":"message","text":"hello"}],"text":"On it.","summary":"Asked to message Sam."}`},
		{name: "structured_reply_with_card", payload: baseTurn("any tips"), modelReply: `{"type":"reply","blocks":[{"kind":"component","component":"TipCallout","data":"{\"text\":\"Use the filters.\"}","caption":"Tip","afterSentence":0}],"text":"Try the filters. They help.","summary":"Gave a tip."}`},
		{name: "annotate_hand_off", payload: baseTurn("explain this chart"), modelReply: `{"type":"annotate","goal":"explain the chart","summary":"Asked about the chart."}`},
		{name: "plain_text_reply", payload: baseTurn("hello"), modelReply: `Hi there, nice to see you.`},
		{name: "model_error", payload: baseTurn("hello"), modelStatus: http.StatusBadRequest},
		{name: "server_transcription", payload: baseTurn(""), audio: true, sttReply: `{"text":"what is this page","language_code":"en"}`, modelReply: `{"type":"reply","text":"It is an example page.","summary":"Asked."}`},
		{name: "transcription_failure", payload: baseTurn(""), audio: true, sttStatus: http.StatusInternalServerError, sttReply: `{"detail":"boom"}`},
		{name: "nothing_heard", payload: baseTurn(""), audio: true, sttReply: `{"text":"","language_code":"en"}`},
	}
	for _, s := range scenarios {
		t.Run(s.name, func(t *testing.T) {
			checkTurnGolden(t, s.name, runTurnScenario(t, s))
		})
	}
}
