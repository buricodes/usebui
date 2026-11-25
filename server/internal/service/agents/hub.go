package agents

import (
	"context"
	"encoding/json"
	"sync"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/repo"
)

const subscriberBuffer = 64

type hub struct {
	queries store
	mu      sync.Mutex
	subs    map[string]map[chan models.AgentEvent]struct{}
}

func newHub(queries store) *hub {
	return &hub{queries: queries, subs: map[string]map[chan models.AgentEvent]struct{}{}}
}

func (h *hub) emit(ctx context.Context, jobID string, event models.AgentEvent) {
	payload, err := json.Marshal(event)
	if err != nil {
		return
	}
	seq, err := h.queries.AppendAgentEvent(context.WithoutCancel(ctx), repo.AppendAgentEventParams{JobID: jobID, Kind: string(event.Kind), Payload: payload})
	if err != nil {
		global.Logger.Warn("agent event not saved", "job", jobID, "kind", event.Kind, "error", err)
		return
	}
	event.Seq = int(seq)
	h.mu.Lock()
	defer h.mu.Unlock()
	for ch := range h.subs[jobID] {
		select {
		case ch <- event:
		default:
		}
	}
}

func (h *hub) subscribe(jobID string) (<-chan models.AgentEvent, func()) {
	ch := make(chan models.AgentEvent, subscriberBuffer)
	h.mu.Lock()
	if h.subs[jobID] == nil {
		h.subs[jobID] = map[chan models.AgentEvent]struct{}{}
	}
	h.subs[jobID][ch] = struct{}{}
	h.mu.Unlock()
	return ch, func() {
		h.mu.Lock()
		delete(h.subs[jobID], ch)
		if len(h.subs[jobID]) == 0 {
			delete(h.subs, jobID)
		}
		h.mu.Unlock()
	}
}

func (h *hub) watched(jobID string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.subs[jobID]) > 0
}

func (h *hub) since(ctx context.Context, jobID string, after int) ([]models.AgentEvent, error) {
	rows, err := h.queries.ListAgentEvents(ctx, repo.ListAgentEventsParams{JobID: jobID, Seq: int32(after)})
	if err != nil {
		return nil, err
	}
	events := make([]models.AgentEvent, 0, len(rows))
	for _, row := range rows {
		var event models.AgentEvent
		if json.Unmarshal(row.Payload, &event) != nil {
			continue
		}
		event.Seq = int(row.Seq)
		events = append(events, event)
	}
	return events, nil
}
