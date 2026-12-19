package deepgram

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"testing"

	"server-bui/pkg/apperr"
	"server-bui/pkg/setting"
)

func TestRealtimeTokenAsksForAShortLivedGrant(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/v1/auth/grant" {
			t.Errorf("request = %s %s", r.Method, r.URL.Path)
		}
		if got := r.Header.Get("Authorization"); got != "Token key" {
			t.Errorf("auth = %q", got)
		}
		var body map[string]int
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body["ttl_seconds"] != 30 {
			t.Errorf("body = %v", body)
		}
		_, _ = w.Write([]byte(`{"access_token":"jwt","expires_in":30}`))
	})

	token, err := client.RealtimeToken(context.Background())
	if err != nil || token != "jwt" {
		t.Fatalf("got %q, %v", token, err)
	}
}

func TestRealtimeTokenFailsWhenTheGrantHasNoToken(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{}`))
	})

	_, err := client.RealtimeToken(context.Background())
	var upstream *apperr.UpstreamError
	if !errors.As(err, &upstream) || upstream.Provider != apperr.ProviderDeepgram {
		t.Fatalf("err = %v", err)
	}
}

func TestTranscribeSendsTheRecordingAndReturnsTheTranscript(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/listen" {
			t.Errorf("path = %q", r.URL.Path)
		}
		if got := r.URL.Query(); got.Get("model") != "nova-3" || got.Get("language") != "en" || got.Get("smart_format") != "true" {
			t.Errorf("query = %v", got)
		}
		if got := r.Header.Get("Content-Type"); got != "audio/webm" {
			t.Errorf("content type = %q", got)
		}
		if body, _ := io.ReadAll(r.Body); string(body) != "audio" {
			t.Errorf("body = %q", body)
		}
		_, _ = w.Write([]byte(`{"results":{"channels":[{"alternatives":[{"transcript":" Hey Bui. "}]}]}}`))
	})

	transcript, err := client.Transcribe(context.Background(), []byte("audio"), "audio/webm")
	if err != nil || transcript != "Hey Bui." {
		t.Fatalf("got %q, %v", transcript, err)
	}
}

func TestListeningWithoutAKeyIsUnavailable(t *testing.T) {
	client := New("", setting.DeepgramSettings{ListenModel: "nova-3", TokenSeconds: 30, TimeoutSeconds: 5, MaxConcurrent: 1})

	_, err := client.RealtimeToken(context.Background())
	if !errors.Is(err, apperr.ErrUnavailable) {
		t.Fatalf("err = %v", err)
	}
}
