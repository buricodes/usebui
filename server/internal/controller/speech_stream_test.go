package controller

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"server-bui/global"
)

func TestMain(m *testing.M) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	m.Run()
}

type pcmVoice struct {
	parts [][]byte
	err   error
}

func (pcmVoice) Synthesize(context.Context, string) ([]byte, string, error) {
	return []byte("mp3"), "audio/mpeg", nil
}

func (pcmVoice) SynthesizeBase64(context.Context, string) (string, string, int64, error) {
	return "audio/mpeg", "bXAz", 0, nil
}

func (pcmVoice) SampleRate() int { return 24000 }

func (v pcmVoice) StreamPCM(_ context.Context, _ string, onPart func([]byte)) error {
	for _, part := range v.parts {
		onPart(part)
	}
	return v.err
}

func speak(t *testing.T, voice pcmVoice, body string) *httptest.ResponseRecorder {
	t.Helper()
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodPost, "/api/v1/speech", strings.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")
	NewSpeechController(voice).Synthesize(c)
	return recorder
}

func TestSpeechStreamsPCMWhenAsked(t *testing.T) {
	got := speak(t, pcmVoice{parts: [][]byte{{1, 2}, {3, 4}}}, `{"text":"hi","stream":true}`)
	if got.Code != http.StatusOK || got.Header().Get("Content-Type") != "audio/l16;rate=24000" || got.Body.String() != "\x01\x02\x03\x04" {
		t.Fatalf("%d %q %q", got.Code, got.Header().Get("Content-Type"), got.Body.String())
	}
}

func TestSpeechSendsAWholeClipUnlessAsked(t *testing.T) {
	got := speak(t, pcmVoice{parts: [][]byte{{1, 2}}}, `{"text":"hi"}`)
	if got.Header().Get("Content-Type") != "audio/mpeg" || got.Body.String() != "mp3" {
		t.Fatalf("%q %q", got.Header().Get("Content-Type"), got.Body.String())
	}
}

func TestSpeechReportsAStreamThatNeverStarted(t *testing.T) {
	got := speak(t, pcmVoice{err: errors.New("refused")}, `{"text":"hi","stream":true}`)
	if got.Code == http.StatusOK {
		t.Fatalf("want an error reply, got %d", got.Code)
	}
}
