package act

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

type startingHelpers struct{ err error }

func (f startingHelpers) StartHelper(context.Context, int64, models.AgentStartRequest) (string, error) {
	return "job1", f.err
}

func (startingHelpers) TellHelper(context.Context, int64, string, string) error { return nil }
func (startingHelpers) StopHelper(context.Context, int64, string) error         { return nil }

func (startingHelpers) Helpers(int64) []prompt.HelperBrief { return nil }

func runWithHelpers(t *testing.T, helpers Helpers, reply string) *recorder {
	t.Helper()
	out := &recorder{}
	service := NewService(&scriptedBrain{reply: reply}, echoSpeaker{}, 25, 2)
	service.UseHelpers(helpers)
	service.Run(context.Background(), 7, models.ActRequest{SessionID: "s", Transcript: "is A better than B?"}, out)
	return out
}

const silentHelper = "{\"helper\":{\"task\":\"Compare A and B\",\"label\":\"A vs B\"}}\n{\"done\":\"started a helper\"}"

func TestRunSaysALineWhenAHelperStartsSilently(t *testing.T) {
	out := runWithHelpers(t, startingHelpers{}, silentHelper)

	if len(out.steps) < 2 || out.steps[0].Kind != models.ActKindSay || out.steps[1].Kind != models.ActKindHelper {
		t.Fatalf("want a say before the helper, got %+v", out.steps)
	}
	if !slices.Contains(helperStartLines, out.steps[0].Text) || len(out.audio) != 1 || out.audio[0].Index != 0 {
		t.Fatalf("the line must be spoken: %+v %+v", out.steps[0], out.audio)
	}
}

func TestRunPromisesNothingWhenTheHelperDidNotStart(t *testing.T) {
	out := runWithHelpers(t, startingHelpers{err: errors.New("limit reached")}, silentHelper)

	for _, step := range out.steps {
		if step.Kind == models.ActKindSay {
			t.Fatalf("no 'I'll tell you' line for a helper that never started: %+v", out.steps)
		}
	}
}

func TestRunKeepsBuisOwnLineBeforeAHelper(t *testing.T) {
	out := runWithHelpers(t, startingHelpers{}, "{\"say\":\"Let me check both.\"}\n{\"helper\":{\"task\":\"Compare\",\"label\":\"A vs B\"}}\n{\"done\":\"started\"}")

	if len(out.steps) != 3 || out.steps[0].Text != "Let me check both." {
		t.Fatalf("no extra line when Bui spoke: %+v", out.steps)
	}
}

func TestRunDoesNotAskAgainWhenALineParsedWithoutASteps(t *testing.T) {
	thinker := &scriptedBrain{reply: "{\"goal\":\"compare desks\"}"}
	runScripted(t, thinker, models.ActRequest{SessionID: "s", Transcript: "compare"})

	if thinker.calls != 1 {
		t.Fatalf("a reply with a parsed line must not be asked again, calls = %d", thinker.calls)
	}
}

func TestNoStepsReminderShowsTheReply(t *testing.T) {
	text := noStepsReminder("Sure! Here is what I would do.")
	if !strings.Contains(text, "Sure! Here is what I would do.") || !strings.Contains(text, "no step lines") {
		t.Fatalf("reminder: %q", text)
	}
}

type recordingHelpers struct {
	startingHelpers
	started *[]models.AgentStartRequest
}

func (f recordingHelpers) StartHelper(_ context.Context, _ int64, req models.AgentStartRequest) (string, error) {
	*f.started = append(*f.started, req)
	return "job1", nil
}

func TestRunPassesTheHelpersDepth(t *testing.T) {
	var started []models.AgentStartRequest
	runWithHelpers(t, recordingHelpers{started: &started}, "{\"say\":\"I'll write you a full report.\"}\n{\"helper\":{\"task\":\"Report on grid storage\",\"label\":\"Grid storage\",\"depth\":\"deep\"}}\n{\"done\":\"started\"}")

	if len(started) != 1 || started[0].Depth != models.AgentDepthDeep {
		t.Fatalf("started %+v", started)
	}
}

func TestRunNeverEndsSilentlyAfterTheUserSpoke(t *testing.T) {
	out := runWithHelpers(t, startingHelpers{}, "{\"done\":\"told the user how to stop the helper\"}")

	if len(out.steps) != 2 || out.steps[0].Kind != models.ActKindSay || !slices.Contains(unheardLines, out.steps[0].Text) {
		t.Fatalf("want a spoken line before done, got %+v", out.steps)
	}
	if len(out.audio) != 1 || out.audio[0].Index != 0 {
		t.Fatalf("the line must be spoken: %+v", out.audio)
	}
}

func TestRunMayEndQuietlyInALaterRound(t *testing.T) {
	out := &recorder{}
	service := NewService(&scriptedBrain{reply: "{\"done\":\"finished\"}"}, echoSpeaker{}, 25, 2)
	service.Run(context.Background(), 7, models.ActRequest{SessionID: "s", Round: 2, Goal: "compare"}, out)

	if len(out.steps) != 1 || out.steps[0].Kind != models.ActKindDone {
		t.Fatalf("no extra line when the user did not just speak: %+v", out.steps)
	}
}
