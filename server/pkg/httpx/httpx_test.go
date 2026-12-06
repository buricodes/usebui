package httpx

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"server-bui/pkg/apperr"
)

func serve(t *testing.T, statuses ...int) (*httptest.Server, *atomic.Int32) {
	t.Helper()
	var calls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := int(calls.Add(1)) - 1
		status := statuses[min(n, len(statuses)-1)]
		body, _ := io.ReadAll(r.Body)
		w.WriteHeader(status)
		_, _ = w.Write(body)
	}))
	t.Cleanup(server.Close)
	return server, &calls
}

func request(url string) Request {
	return Request{Provider: "test", Method: http.MethodPost, URL: url, Body: []byte("hello")}
}

func TestRetriesOnceOnBusyAndResendsBody(t *testing.T) {
	server, calls := serve(t, http.StatusServiceUnavailable, http.StatusOK)
	resp, err := Do(context.Background(), request(server.URL))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if calls.Load() != 2 || string(body) != "hello" {
		t.Fatalf("calls=%d body=%q, want 2 calls and the body resent", calls.Load(), body)
	}
}

func TestRetriesOnlyOnce(t *testing.T) {
	server, calls := serve(t, 529)
	_, err := Do(context.Background(), request(server.URL))
	var upstream *apperr.UpstreamError
	if !errors.As(err, &upstream) || upstream.Status != 529 || calls.Load() != 2 {
		t.Fatalf("err=%v calls=%d, want a 529 upstream error after 2 calls", err, calls.Load())
	}
}

func TestNoRetryOnClientError(t *testing.T) {
	server, calls := serve(t, http.StatusBadRequest)
	_, err := Do(context.Background(), request(server.URL))
	if err == nil || calls.Load() != 1 {
		t.Fatalf("err=%v calls=%d, want an error after 1 call", err, calls.Load())
	}
}

func TestNoRetryWhenDeadlineIsClose(t *testing.T) {
	server, calls := serve(t, http.StatusTooManyRequests, http.StatusOK)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if _, err := Do(ctx, request(server.URL)); err == nil || calls.Load() != 1 {
		t.Fatalf("err=%v calls=%d, want an error after 1 call", err, calls.Load())
	}
}

func TestErrorBodyIsBounded(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(strings.Repeat("x", maxErrorBodyBytes*2)))
	}))
	defer server.Close()
	_, err := Do(context.Background(), request(server.URL))
	var upstream *apperr.UpstreamError
	if !errors.As(err, &upstream) || len(upstream.Body) != maxErrorBodyBytes {
		t.Fatalf("body length %d, want %d", len(upstream.Body), maxErrorBodyBytes)
	}
}

func TestReadLimited(t *testing.T) {
	if _, err := ReadLimited(strings.NewReader("12345"), 4); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("want ErrTooLarge, got %v", err)
	}
	data, err := ReadLimited(strings.NewReader("1234"), 4)
	if err != nil || string(data) != "1234" {
		t.Fatalf("got %q, %v", data, err)
	}
}
