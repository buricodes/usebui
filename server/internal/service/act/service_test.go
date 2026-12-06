package act

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/service/brain"
)

type scriptedBrain struct {
	reply    string
	replies  []string
	calls    int
	err      error
	call     brain.Call
	prepared []int64
}

func (b *scriptedBrain) Prepare(userID int64, system string) {
	if system != "" {
		b.prepared = append(b.prepared, userID)
	}
}

func (b *scriptedBrain) Close() {}

func (b *scriptedBrain) Name() string { return "scripted" }

func (b *scriptedBrain) Think(_ context.Context, call brain.Call) (brain.Result, error) {
	b.call = call
	reply := b.reply
	if b.calls < len(b.replies) {
		reply = b.replies[b.calls]
	}
	b.calls++
	for _, r := range reply {
		call.OnText(string(r))
	}
	return brain.Result{Text: reply}, b.err
}

type echoSpeaker struct{}

func (echoSpeaker) SynthesizeBase64(_ context.Context, text string) (string, string, int64, error) {
	return "audio/mpeg", "b64:" + text, 1, nil
}

type recorder struct {
	mu     sync.Mutex
	events []models.ActEventName
	last   map[models.ActEventName]any
	audio  []models.ActAudio
	steps  []models.ActStep
}

func (r *recorder) Emit(event models.ActEventName, payload any) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.last == nil {
		r.last = map[models.ActEventName]any{}
	}
	r.events = append(r.events, event)
	r.last[event] = payload
	if audio, ok := payload.(models.ActAudio); ok {
		r.audio = append(r.audio, audio)
	}
	if step, ok := payload.(models.ActStep); ok {
		r.steps = append(r.steps, step)
	}
}

func runScripted(t *testing.T, thinker *scriptedBrain, req models.ActRequest) *recorder {
	t.Helper()
	out := &recorder{}
	NewService(thinker, echoSpeaker{}, 25, 2).Run(context.Background(), 7, req, out)
	return out
}

func TestRunStreamsStepsAudioAndEnd(t *testing.T) {
	thinker := &scriptedBrain{reply: "{\"say\":\"On it.\"}\n{\"fill\":\"#7\",\"text\":\"invoices\"}\n{\"say\":\"Searching.\"}\n{\"next\":\"check results\"}"}
	out := runScripted(t, thinker, models.ActRequest{SessionID: "s1", Transcript: "search my inbox for invoices", Screenshot: "abc"})

	if out.events[len(out.events)-1] != models.ActEventNameEnd {
		t.Fatalf("end must come last: %v", out.events)
	}
	end := out.last[models.ActEventNameEnd].(models.ActEnd)
	if !end.Next || end.Steps != 4 || end.Goal != "search my inbox for invoices" || end.FirstTokenMs < 0 {
		t.Fatalf("end: %+v", end)
	}
	if len(out.audio) != 2 {
		t.Fatalf("want audio for both say lines, got %+v", out.audio)
	}
	for _, audio := range out.audio {
		if audio.Index != 0 && audio.Index != 2 {
			t.Fatalf("audio for a step that is not a say: %+v", audio)
		}
	}
	if thinker.call.UserID != 7 || len(thinker.call.Content) != 2 || thinker.call.Content[1].Type != "image" {
		t.Fatalf("brain call: user %d, %d blocks", thinker.call.UserID, len(thinker.call.Content))
	}
	if !strings.Contains(thinker.call.Content[0].Text, "search my inbox for invoices") {
		t.Fatal("transcript missing from the message")
	}
}

func TestRunDoneEndsWithoutNext(t *testing.T) {
	out := runScripted(t, &scriptedBrain{reply: "{\"say\":\"Here.\"}\n{\"next\":\"x\"}\n{\"done\":\"showed it\"}\n"}, models.ActRequest{SessionID: "s", Goal: "g", Round: 2})
	end := out.last[models.ActEventNameEnd].(models.ActEnd)
	if end.Next || end.Summary != "showed it" || end.Goal != "g" {
		t.Fatalf("end: %+v", end)
	}
}

func TestRunBrainFailureEmitsError(t *testing.T) {
	out := runScripted(t, &scriptedBrain{err: errors.New("boom")}, models.ActRequest{SessionID: "s"})
	if _, ok := out.last[models.ActEventNameError]; !ok {
		t.Fatalf("want act.error, got %v", out.events)
	}
	if _, ok := out.last[models.ActEventNameEnd]; ok {
		t.Fatal("no act.end after a failure")
	}
}

func TestRunStopsAtRoundLimit(t *testing.T) {
	thinker := &scriptedBrain{reply: "{\"say\":\"Hi\"}"}
	out := runScripted(t, thinker, models.ActRequest{SessionID: "s", Round: 25})
	if thinker.call.System != "" || len(out.events) != 1 || out.events[0] != models.ActEventNameError {
		t.Fatalf("events: %v", out.events)
	}
}

func TestRunGoalLineReplacesTheGoalWithoutAStep(t *testing.T) {
	thinker := &scriptedBrain{reply: "{\"goal\":\"book a table for two\"}\n{\"say\":\"New plan.\"}\n{\"next\":\"look\"}\n"}
	out := runScripted(t, thinker, models.ActRequest{SessionID: "s", Goal: "search invoices", Steer: "actually book a table for two", Round: 3})
	end := out.last[models.ActEventNameEnd].(models.ActEnd)
	if end.Goal != "book a table for two" || end.Steps != 2 || !end.Next {
		t.Fatalf("end: %+v", end)
	}
	if !strings.Contains(thinker.call.Content[0].Text, "The user just said: \"actually book a table for two\"") {
		t.Fatalf("steer missing from the message:\n%s", thinker.call.Content[0].Text)
	}
}

func TestRunPreparesAfterEveryRound(t *testing.T) {
	for _, reply := range []string{
		"{\"say\":\"On it.\"}\n{\"next\":\"look\"}\n",
		"{\"say\":\"Click this.\"}\n{\"target\":\"#5\"}\n",
		"{\"say\":\"Done.\"}\n{\"done\":\"ok\"}\n",
	} {
		thinker := &scriptedBrain{reply: reply}
		runScripted(t, thinker, models.ActRequest{SessionID: "s"})
		if len(thinker.prepared) != 1 || thinker.prepared[0] != 7 {
			t.Errorf("%q: prepared %v", reply, thinker.prepared)
		}
	}
	failing := &scriptedBrain{err: errors.New("boom")}
	runScripted(t, failing, models.ActRequest{SessionID: "s"})
	if len(failing.prepared) != 1 {
		t.Error("a failed round still leaves a warm brain for the next try")
	}
}

func TestPrepareForUser(t *testing.T) {
	thinker := &scriptedBrain{}
	NewService(thinker, nil, 25, 2).PrepareForUser(9)
	if len(thinker.prepared) != 1 || thinker.prepared[0] != 9 {
		t.Fatalf("prepared %v", thinker.prepared)
	}
}

func TestRunAttachesGesturePicturesAfterTheScreenshot(t *testing.T) {
	thinker := &scriptedBrain{reply: "{\"done\":\"ok\"}"}
	gesture := models.Gesture{Kind: models.GestureKindRegion, CloseUp: "close", Overview: "whole"}
	runScripted(t, thinker, models.ActRequest{SessionID: "s", Screenshot: "shot", Gestures: []models.Gesture{gesture}})
	content := thinker.call.Content
	if len(content) != 6 || content[1].Source.Data != "shot" || content[3].Source.Data != "close" || content[5].Source.Data != "whole" {
		t.Fatalf("want message, screenshot, then the gesture close up and overview with captions; got %d blocks", len(content))
	}
}

func TestOnlyTheFirstRoundOfAForegroundTaskIsAQuestion(t *testing.T) {
	cases := []struct {
		req  models.ActRequest
		want bool
	}{
		{models.ActRequest{Round: 0}, true},
		{models.ActRequest{Round: 1}, false},
	}
	for _, tc := range cases {
		if got := CountsAsQuestion(tc.req); got != tc.want {
			t.Errorf("round %d: got %v", tc.req.Round, got)
		}
	}
}

func TestRunAsksAgainOnceWhenTheReplyHasNoSteps(t *testing.T) {
	thinker := &scriptedBrain{replies: []string{
		"Let me switch on exact matching.\n<invoke name=\"click\">#64</invoke>",
		"{\"say\":\"Switching on exact matching.\"}\n{\"done\":\"ticked exact match\"}",
	}}
	out := runScripted(t, thinker, models.ActRequest{SessionID: "s1", Transcript: "count my leaves"})

	end := out.last[models.ActEventNameEnd].(models.ActEnd)
	if thinker.calls != 2 || end.Steps != 2 || len(thinker.call.Content) < 2 {
		t.Fatalf("calls %d, steps %d, blocks %d", thinker.calls, end.Steps, len(thinker.call.Content))
	}
}

func TestRunAsksAgainOnlyOnce(t *testing.T) {
	thinker := &scriptedBrain{reply: "just prose"}
	out := runScripted(t, thinker, models.ActRequest{SessionID: "s1", Transcript: "hi"})

	end := out.last[models.ActEventNameEnd].(models.ActEnd)
	if thinker.calls != 2 || end.Steps != 0 {
		t.Fatalf("calls %d, steps %d", thinker.calls, end.Steps)
	}
}
