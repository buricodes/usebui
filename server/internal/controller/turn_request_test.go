package controller

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/service/turn"
)

func sampleTurnPayload() models.TurnPayload {
	return models.TurnPayload{
		Context: models.BrowserContext{
			URL:   "https://example.com/inbox",
			Title: "Inbox",
			Tree:  models.ContextNode{Role: "main", Children: []models.ContextNode{{Role: "button", Name: "Compose", Ref: "b1"}}},
		},
		Transcript:     "open the first email",
		ClientSttMs:    340,
		HistorySummary: "The user is triaging email.",
		RecentTurns:    []models.ConversationTurn{{User: "hi", Bui: "hey", Page: "Inbox"}},
		LastInteraction: &models.LastInteraction{
			UserRequest: "open inbox",
			Steps:       []string{"clicked Inbox"},
			Outcome:     "done",
		},
		GestureCandidates: []models.GestureCandidate{{Score: 0.9, Tag: "A", Text: "First email", Rect: models.GestureRect{Left: 1, Top: 2, Width: 3, Height: 4}}},
		PendingReply:      &models.PendingReply{UnspokenText: "and then", PageTitle: "Inbox"},
		PageChanges:       []models.PageChange{{AtMs: 120, Line: "dialog opened: Compose"}},
		Journey:           []models.JourneyPage{{AtMs: 0, Title: "Inbox", Address: "example.com/inbox"}},
		PendingJobID:      42,
	}
}

func mustJSON(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func formContext(t *testing.T, fields map[string]string) *gin.Context {
	return formContextWithAudio(t, fields, false)
}

type recordingWriter struct {
	gin.ResponseWriter
	recorder *httptest.ResponseRecorder
}

func (w recordingWriter) Body() string { return w.recorder.Body.String() }

func formContextWithAudio(t *testing.T, fields map[string]string, audio bool) *gin.Context {
	t.Helper()
	body := new(bytes.Buffer)
	writer := multipart.NewWriter(body)
	for key, value := range fields {
		if err := writer.WriteField(key, value); err != nil {
			t.Fatal(err)
		}
	}
	if audio {
		part, err := writer.CreateFormFile("audio", "speech.webm")
		if err != nil {
			t.Fatal(err)
		}
		_, _ = part.Write([]byte("fake audio"))
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Writer = recordingWriter{ResponseWriter: c.Writer, recorder: recorder}
	c.Request = httptest.NewRequest(http.MethodPost, "/api/v1/turn", body)
	c.Request.Header.Set("Content-Type", writer.FormDataContentType())
	return c
}

func TestTurnPayloadParse(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	p := sampleTurnPayload()

	got, ok := parseTurnPayload(formContext(t, map[string]string{"payload": mustJSON(t, p)}))
	if !ok {
		t.Fatal("payload did not parse")
	}

	want := turn.Request{
		Transcript:      p.Transcript,
		ClientSttMs:     "340",
		ContextRaw:      mustJSON(t, p.Context),
		BrowserContext:  p.Context,
		HistorySummary:  p.HistorySummary,
		RecentTurns:     p.RecentTurns,
		LastInteraction: p.LastInteraction,
		Gestures:        []models.Gesture{{Candidates: p.GestureCandidates}},
		PendingReply:    p.PendingReply,
		Activity:        models.SpokenActivity{Journey: p.Journey, PageChanges: p.PageChanges},
		PendingJobID:    p.PendingJobID,
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("parsed turn differs:\ngot  %+v\nwant %+v", got, want)
	}
}

func TestTurnPayloadRequiresContext(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	if _, ok := parseTurnPayload(formContext(t, map[string]string{"payload": `{"transcript":"hi"}`})); ok {
		t.Fatal("a payload without context was accepted")
	}
	if _, ok := parseTurnPayload(formContext(t, map[string]string{"payload": "not json"})); ok {
		t.Fatal("an unreadable payload was accepted")
	}
}
