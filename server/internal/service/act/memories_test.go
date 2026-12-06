package act

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"os"
	"sync"
	"testing"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func TestMain(m *testing.M) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	os.Exit(m.Run())
}

type fakeMemories struct {
	mu         sync.Mutex
	recalls    int
	delay      time.Duration
	remembered []prompt.MemoryWriterInput
	forgotten  []string
	done       chan struct{}
}

func (f *fakeMemories) Recall(_ context.Context, _ int64, _ string) ([]models.Memory, error) {
	time.Sleep(f.delay)
	f.mu.Lock()
	defer f.mu.Unlock()
	f.recalls++
	return []models.Memory{{Kind: models.MemoryKindAboutMe, Title: "Home town", Content: "Pune"}}, nil
}

func (f *fakeMemories) Remember(_ context.Context, _ int64, in prompt.MemoryWriterInput) ([]models.Memory, error) {
	f.mu.Lock()
	f.remembered = append(f.remembered, in)
	f.mu.Unlock()
	f.done <- struct{}{}
	return []models.Memory{{Title: in.Goal}}, nil
}

func (f *fakeMemories) ForgetTitled(_ context.Context, _ int64, title string) (int, error) {
	f.mu.Lock()
	f.forgotten = append(f.forgotten, title)
	f.mu.Unlock()
	f.done <- struct{}{}
	return 1, nil
}

func line(t *testing.T, raw string) fields {
	t.Helper()
	var object fields
	if err := json.Unmarshal([]byte(raw), &object); err != nil {
		t.Fatal(err)
	}
	return object
}

func TestMemoriesAreRecalledOncePerTask(t *testing.T) {
	store := &fakeMemories{}
	book := newMemoryBook(store)
	req := models.ActRequest{SessionID: "tab-1", Transcript: "find cafes near me"}
	first := book.known(context.Background(), 7, req)
	req.Round, req.Goal = 1, "find cafes near me"
	second := book.known(context.Background(), 7, req)
	if len(first) != 1 || len(second) != 1 || store.recalls != 1 {
		t.Fatalf("recalls %d, first %v, second %v", store.recalls, first, second)
	}
}

func TestSlowRecallDoesNotHoldTheRound(t *testing.T) {
	store := &fakeMemories{delay: recallWait + 300*time.Millisecond}
	book := newMemoryBook(store)
	started := time.Now()
	if got := book.known(context.Background(), 7, models.ActRequest{SessionID: "tab-1", Transcript: "hi"}); got != nil {
		t.Fatalf("late recall returned %v", got)
	}
	if waited := time.Since(started); waited > recallWait+200*time.Millisecond {
		t.Fatalf("round waited %v", waited)
	}
}

func TestALateRecallFallsBackToTheLastOneInTheConversation(t *testing.T) {
	store := &fakeMemories{delay: recallWait + 300*time.Millisecond}
	book := newMemoryBook(store)
	book.known(context.Background(), 7, models.ActRequest{SessionID: "tab-1", Transcript: "hi"})
	time.Sleep(400 * time.Millisecond)
	got := book.known(context.Background(), 7, models.ActRequest{SessionID: "tab-1", Transcript: "what is a servlet"})
	if len(got) != 1 || got[0].Title != "Home town" {
		t.Fatalf("second round got %v", got)
	}
}

func TestRememberAndForgetLinesRunInTheBackground(t *testing.T) {
	store := &fakeMemories{done: make(chan struct{}, 2)}
	book := newMemoryBook(store)
	req := models.ActRequest{SessionID: "tab-1", Transcript: "remember I'm vegetarian", Context: models.BrowserContext{URL: "https://a.test", Title: "Menu"}}
	actions := memoryActions{book: book, userID: 7, req: req}
	if !actions.handle(line(t, `{"remember":"The user is vegetarian"}`)) || !actions.handle(line(t, `{"forget":"Laptop budget"}`)) {
		t.Fatal("memory lines not taken")
	}
	if actions.handle(line(t, `{"say":"Noted."}`)) {
		t.Fatal("a say line was taken as a memory line")
	}
	<-store.done
	<-store.done
	store.mu.Lock()
	defer store.mu.Unlock()
	if len(store.remembered) != 1 || store.remembered[0].Goal != "The user is vegetarian" || store.remembered[0].Page.Title != "Menu" {
		t.Fatalf("remembered %+v", store.remembered)
	}
	if len(store.forgotten) != 1 || store.forgotten[0] != "Laptop budget" {
		t.Fatalf("forgotten %v", store.forgotten)
	}
}
