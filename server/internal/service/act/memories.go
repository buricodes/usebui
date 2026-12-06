package act

import (
	"cmp"
	"context"
	"strconv"
	"strings"
	"sync"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

type Memories interface {
	Recall(ctx context.Context, userID int64, text string) ([]models.Memory, error)
	Remember(ctx context.Context, userID int64, in prompt.MemoryWriterInput) ([]models.Memory, error)
	ForgetTitled(ctx context.Context, userID int64, title string) (int, error)
}

const (
	recallWait    = 600 * time.Millisecond
	recallKeep    = 10 * time.Minute
	memoryTimeout = 30 * time.Second
)

type recalled struct {
	query    string
	memories []models.Memory
	at       time.Time
}

type memoryBook struct {
	store  Memories
	mu     sync.Mutex
	byTask map[string]recalled
}

func newMemoryBook(store Memories) *memoryBook {
	return &memoryBook{store: store, byTask: map[string]recalled{}}
}

func bookKey(userID int64, sessionID string) string {
	return strconv.FormatInt(userID, 10) + ":" + sessionID
}

func recallQuery(req models.ActRequest) string {
	return strings.TrimSpace(cmp.Or(req.Goal, req.Transcript) + " " + req.Steer)
}

func (b *memoryBook) cached(key, query string) ([]models.Memory, bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	hit, ok := b.byTask[key]
	if !ok || hit.query != query || time.Since(hit.at) > recallKeep {
		return nil, false
	}
	return hit.memories, true
}

func (b *memoryBook) latest(key string) []models.Memory {
	b.mu.Lock()
	defer b.mu.Unlock()
	if hit, ok := b.byTask[key]; ok && time.Since(hit.at) <= recallKeep {
		return hit.memories
	}
	return nil
}

func (b *memoryBook) keep(key, query string, memories []models.Memory) {
	b.mu.Lock()
	defer b.mu.Unlock()
	for other, entry := range b.byTask {
		if time.Since(entry.at) > recallKeep {
			delete(b.byTask, other)
		}
	}
	b.byTask[key] = recalled{query: query, memories: memories, at: time.Now()}
}

func (b *memoryBook) drop(key string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	delete(b.byTask, key)
}

func (b *memoryBook) fetch(userID int64, key, query string) <-chan []models.Memory {
	done := make(chan []models.Memory, 1)
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), memoryTimeout)
		defer cancel()
		found, err := b.store.Recall(ctx, userID, query)
		if err != nil {
			global.Logger.Warn("act memories recall failed", "error", err.Error())
		} else {
			b.keep(key, query, found)
		}
		done <- found
	}()
	return done
}

func (b *memoryBook) known(ctx context.Context, userID int64, req models.ActRequest) []models.Memory {
	if b == nil || b.store == nil || req.SessionID == "" {
		return nil
	}
	key, query := bookKey(userID, req.SessionID), recallQuery(req)
	if hit, ok := b.cached(key, query); ok {
		return hit
	}
	started := time.Now()
	select {
	case found := <-b.fetch(userID, key, query):
		global.Logger.Info("act memories recalled", "count", len(found), "ms", time.Since(started).Milliseconds())
		return found
	case <-time.After(recallWait):
		earlier := b.latest(key)
		global.Logger.Info("act memories late, round uses the last recall", "waitMs", recallWait.Milliseconds(), "earlier", len(earlier))
		return earlier
	case <-ctx.Done():
		return nil
	}
}

type memoryActions struct {
	book   *memoryBook
	userID int64
	req    models.ActRequest
	known  []models.Memory
}

func (m memoryActions) handle(object fields) bool {
	if text := object.text("remember"); text != "" {
		m.later("remember", func(ctx context.Context) (int, error) { return m.remember(ctx, text) })
		return true
	}
	if title := object.text("forget"); title != "" {
		m.later("forget", func(ctx context.Context) (int, error) { return m.book.store.ForgetTitled(ctx, m.userID, title) })
		return true
	}
	return false
}

func (m memoryActions) later(what string, work func(context.Context) (int, error)) {
	if m.book == nil || m.book.store == nil {
		global.Logger.Warn("act memory line ignored, memories are not set up", "what", what)
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), memoryTimeout)
		defer cancel()
		count, err := work(ctx)
		m.book.drop(bookKey(m.userID, m.req.SessionID))
		if err != nil {
			global.Logger.Warn("act memory "+what+" failed", "error", err.Error())
			return
		}
		global.Logger.Info("act memory "+what+" done", "count", count)
	}()
}

func (m memoryActions) remember(ctx context.Context, text string) (int, error) {
	saved, err := m.book.store.Remember(ctx, m.userID, prompt.MemoryWriterInput{
		Goal:      text,
		UserWords: cmp.Or(m.req.Steer, m.req.Transcript, m.req.Goal),
		Page:      models.MemorySource{URL: m.req.Context.URL, Title: m.req.Context.Title},
		Existing:  m.known,
	})
	return len(saved), err
}
