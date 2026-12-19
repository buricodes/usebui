package act

import (
	"context"
	"errors"
	"testing"

	"server-bui/internal/models"
)

type streamingSpeaker struct {
	echoSpeaker
	parts [][]byte
	err   error
}

func (streamingSpeaker) SampleRate() int { return 24000 }

func (s streamingSpeaker) StreamPCM(_ context.Context, _ string, onPart func([]byte)) error {
	for _, part := range s.parts {
		onPart(part)
	}
	return s.err
}

func speakOneLine(t *testing.T, speaker streamingSpeaker, streamAudio bool) *recorder {
	t.Helper()
	out := &recorder{}
	thinker := &scriptedBrain{reply: "{\"say\":\"Hi there.\"}\n{\"done\":\"greeted\"}"}
	req := models.ActRequest{SessionID: "s", Transcript: "hi", StreamAudio: streamAudio}
	NewService(thinker, speaker, 25, 2).Run(context.Background(), 7, req, out)
	return out
}

func streamOneLine(t *testing.T, speaker streamingSpeaker) *recorder {
	t.Helper()
	return speakOneLine(t, speaker, true)
}

func TestRunSendsAWholeClipToAnExtensionThatCannotPlayStreams(t *testing.T) {
	out := speakOneLine(t, streamingSpeaker{parts: [][]byte{{1, 2}}}, false)

	if len(out.audio) != 1 || out.audio[0].Format != "" || out.audio[0].B64 == "" {
		t.Fatalf("want one whole clip, got %+v", out.audio)
	}
}

func TestRunStreamsSpeechInPartsAndMarksTheLast(t *testing.T) {
	out := streamOneLine(t, streamingSpeaker{parts: [][]byte{{1, 2}, {3, 4}}})

	if len(out.audio) != 3 {
		t.Fatalf("want two parts and an end, got %+v", out.audio)
	}
	for i, audio := range out.audio {
		if audio.Index != 0 || audio.Part != i || audio.Format != models.AudioFormatPCM16 || audio.SampleRate != 24000 {
			t.Fatalf("part %d: %+v", i, audio)
		}
		if audio.Last != (i == 2) {
			t.Fatalf("only the final event is last: %+v", out.audio)
		}
	}
	if out.audio[0].B64 != "AQI=" || out.audio[2].B64 != "" {
		t.Fatalf("payloads: %+v", out.audio)
	}
}

func TestRunEndsABrokenStreamAndReportsIt(t *testing.T) {
	out := streamOneLine(t, streamingSpeaker{parts: [][]byte{{1, 2}}, err: errors.New("connection reset")})

	if len(out.audio) != 2 || !out.audio[1].Last {
		t.Fatalf("a begun stream must still end: %+v", out.audio)
	}
	if _, ok := out.last[models.ActEventNameError]; !ok {
		t.Fatal("the failure should be reported")
	}
}

func TestRunSendsNoAudioWhenTheStreamNeverStarts(t *testing.T) {
	out := streamOneLine(t, streamingSpeaker{err: errors.New("refused")})

	if len(out.audio) != 0 {
		t.Fatalf("nothing to end: %+v", out.audio)
	}
	if _, ok := out.last[models.ActEventNameError]; !ok {
		t.Fatal("the failure should be reported")
	}
}
