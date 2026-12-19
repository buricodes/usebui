package deepgram

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"server-bui/pkg/apperr"
	"server-bui/pkg/setting"
)

func testClient(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client := New("key", setting.DeepgramSettings{Model: "flux-cole-en", Speed: 1, ListenModel: "nova-3", TokenSeconds: 30, TimeoutSeconds: 5, MaxConcurrent: 1})
	client.baseURL = server.URL
	return client
}

func TestSynthesizeSendsTheLineToFluxAndReturnsMP3(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v2/speak" {
			t.Errorf("path = %q", r.URL.Path)
		}
		if got := r.URL.Query(); got.Get("model") != "flux-cole-en" || got.Get("encoding") != "mp3" || got.Get("speed") != "1" || got.Has("expressivity") {
			t.Errorf("query = %v", got)
		}
		if got := r.Header.Get("Authorization"); got != "Token key" {
			t.Errorf("auth = %q", got)
		}
		var body map[string]string
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body["text"] != "hello there" {
			t.Errorf("body = %v", body)
		}
		_, _ = w.Write([]byte("mp3-bytes"))
	})

	mime, b64, _, err := client.SynthesizeBase64(context.Background(), "hello there")
	if err != nil {
		t.Fatal(err)
	}
	if mime != "audio/mpeg" || b64 != "bXAzLWJ5dGVz" {
		t.Fatalf("got %q %q", mime, b64)
	}
}

func TestSynthesizeNamesDeepgramWhenTheKeyIsRefused(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"err_msg":"Invalid credentials."}`))
	})

	_, _, err := client.Synthesize(context.Background(), "hi")
	var upstream *apperr.UpstreamError
	if !errors.As(err, &upstream) || upstream.Provider != apperr.ProviderDeepgram {
		t.Fatalf("err = %v", err)
	}
	if got := apperr.Classify(err).Reason; got != apperr.ReasonUpstreamAuth {
		t.Fatalf("reason = %q", got)
	}
}

type trickle struct {
	reads [][]byte
	err   error
}

func (t *trickle) Read(p []byte) (int, error) {
	if len(t.reads) == 0 {
		if t.err != nil {
			return 0, t.err
		}
		return 0, io.EOF
	}
	n := copy(p, t.reads[0])
	t.reads = t.reads[1:]
	return n, nil
}

func TestSplitPartsSendsAShortFirstPartThenLongerOnesOfWholeSamples(t *testing.T) {
	body := &trickle{reads: [][]byte{
		make([]byte, firstPartBytes-1), make([]byte, 2),
		make([]byte, partBytes/2), make([]byte, partBytes/2),
		make([]byte, 3),
	}}
	var sizes []int
	if err := splitParts(body, func(pcm []byte) { sizes = append(sizes, len(pcm)) }); err != nil {
		t.Fatal(err)
	}
	want := []int{firstPartBytes, partBytes, 4}
	if len(sizes) != len(want) || sizes[0] != want[0] || sizes[1] != want[1] || sizes[2] != want[2] {
		t.Fatalf("sizes = %v, want %v", sizes, want)
	}
	for _, size := range sizes {
		if size%2 != 0 {
			t.Fatalf("part of %d bytes splits a sample", size)
		}
	}
}

func TestSplitPartsReportsABrokenStream(t *testing.T) {
	body := &trickle{reads: [][]byte{make([]byte, 10)}, err: errors.New("reset")}
	if err := splitParts(body, func([]byte) {}); err == nil {
		t.Fatal("want the read error")
	}
}

func TestWarmOpensTheConnectionOnceInAWhile(t *testing.T) {
	hits := make(chan string, 4)
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		hits <- r.Method + " " + r.URL.Path
	})
	client.Warm()
	client.Warm()
	if got := <-hits; got != "GET /v1/auth/token" {
		t.Fatalf("warm hit %q", got)
	}
	select {
	case extra := <-hits:
		t.Fatalf("second warm inside the window: %q", extra)
	case <-time.After(100 * time.Millisecond):
	}
}
