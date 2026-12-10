package agents

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/setting"
)

func TestMain(m *testing.M) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	global.Config = &setting.Config{}
	m.Run()
}

type fakeModel struct {
	mu      sync.Mutex
	replies []anthropic.Result
	seen    [][]anthropic.Message
	asked   []anthropic.Request
	gate    chan struct{}
}

func (f *fakeModel) Available() bool { return true }

func (f *fakeModel) StreamBlocks(ctx context.Context, _ string, req anthropic.Request, _ func(string), onBlock func(anthropic.Block)) (anthropic.Result, error) {
	if f.gate != nil {
		select {
		case <-f.gate:
		case <-ctx.Done():
			return anthropic.Result{}, ctx.Err()
		}
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.seen = append(f.seen, req.Messages)
	f.asked = append(f.asked, req)
	if len(f.replies) == 0 {
		return reply("end_turn", `{"type":"text","text":"Done."}`), nil
	}
	next := f.replies[0]
	f.replies = f.replies[1:]
	for _, block := range next.Blocks {
		if block.Type != "text" && onBlock != nil {
			onBlock(streamedBlock(block))
		}
	}
	return next, nil
}

func streamedBlock(block anthropic.ContentBlock) anthropic.Block {
	var fields struct {
		Input json.RawMessage `json:"input"`
	}
	_ = json.Unmarshal(block.Raw, &fields)
	return anthropic.Block{Type: block.Type, Start: block.Raw, Input: string(fields.Input)}
}

func (f *fakeModel) calls() [][]anthropic.Message {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([][]anthropic.Message(nil), f.seen...)
}

func reply(stop string, blocks ...string) anthropic.Result {
	result := anthropic.Result{StopReason: stop}
	for _, block := range blocks {
		var parsed anthropic.ContentBlock
		_ = json.Unmarshal([]byte(block), &parsed)
		result.Blocks = append(result.Blocks, parsed)
		var text struct {
			Text string `json:"text"`
		}
		if json.Unmarshal([]byte(block), &text) == nil {
			result.Text = text.Text
		}
	}
	return result
}

type fakeStore struct {
	mu     sync.Mutex
	jobs   map[string]repo.AgentJob
	events map[string][]repo.ListAgentEventsRow
}

func newFakeStore() *fakeStore {
	return &fakeStore{jobs: map[string]repo.AgentJob{}, events: map[string][]repo.ListAgentEventsRow{}}
}

func (s *fakeStore) CreateAgentJob(_ context.Context, arg repo.CreateAgentJobParams) (repo.AgentJob, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	row := repo.AgentJob{ID: arg.ID, UserID: arg.UserID, Label: arg.Label, Task: arg.Task, Depth: arg.Depth, Status: "running", History: arg.History, Plan: []byte("[]")}
	s.jobs[arg.ID] = row
	return row, nil
}

func (s *fakeStore) GetAgentJob(_ context.Context, arg repo.GetAgentJobParams) (repo.AgentJob, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	row, ok := s.jobs[arg.ID]
	if !ok || row.UserID != arg.UserID {
		return repo.AgentJob{}, ErrNotFound
	}
	return row, nil
}

func (s *fakeStore) ListAgentJobs(context.Context, repo.ListAgentJobsParams) ([]repo.ListAgentJobsRow, error) {
	return nil, nil
}

func (s *fakeStore) ListUnfinishedAgentJobs(context.Context) ([]repo.AgentJob, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var rows []repo.AgentJob
	for _, row := range s.jobs {
		if row.Status == "running" || row.Status == "waiting" {
			rows = append(rows, row)
		}
	}
	return rows, nil
}

func (s *fakeStore) SaveAgentJob(_ context.Context, arg repo.SaveAgentJobParams) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	row := s.jobs[arg.ID]
	row.Status, row.Plan, row.Question, row.Result, row.Error, row.History, row.Steps = arg.Status, arg.Plan, arg.Question, arg.Result, arg.Error, arg.History, arg.Steps
	s.jobs[arg.ID] = row
	return nil
}

func (s *fakeStore) AppendAgentEvent(_ context.Context, arg repo.AppendAgentEventParams) (int32, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	seq := int32(len(s.events[arg.JobID]) + 1)
	s.events[arg.JobID] = append(s.events[arg.JobID], repo.ListAgentEventsRow{Seq: seq, Kind: arg.Kind, Payload: arg.Payload})
	return seq, nil
}

func (s *fakeStore) ListAgentEvents(_ context.Context, arg repo.ListAgentEventsParams) ([]repo.ListAgentEventsRow, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var rows []repo.ListAgentEventsRow
	for _, row := range s.events[arg.JobID] {
		if row.Seq > arg.Seq {
			rows = append(rows, row)
		}
	}
	return rows, nil
}

func (s *fakeStore) job(id string) repo.AgentJob {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.jobs[id]
}

func testSettings() setting.AgentsSettings {
	return setting.AgentsSettings{Model: "claude-haiku-5-5", MaxTokens: 1000, MaxSteps: 10, WallMinutes: 5, AnswerWaitMinutes: 5, MaxRunning: 3, TimeoutSeconds: 5}
}

func waitForStatus(t *testing.T, s *fakeStore, id, status string) repo.AgentJob {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		if row := s.job(id); row.Status == status {
			return row
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("job %s never reached %s, now %s", id, status, s.job(id).Status)
	return repo.AgentJob{}
}

func kinds(s *fakeStore, id string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	var names []string
	for _, row := range s.events[id] {
		names = append(names, row.Kind)
	}
	return strings.Join(names, ",")
}

const planCall = `{"type":"tool_use","id":"p1","name":"update_plan","input":{"plan":[{"step":"Search desks","status":"in_progress"},{"step":"Compare","status":"pending"}]}}`

func TestAJobPlansThenFinishesWithItsAnswer(t *testing.T) {
	model := &fakeModel{replies: []anthropic.Result{
		reply("tool_use", `{"type":"text","text":"Looking now."}`, planCall),
		reply("end_turn", `{"type":"text","text":"The Flexispot E7 is the pick.\n\n| Desk | Price |"}`),
	}}
	st := newFakeStore()
	svc := newService(model, st, testSettings())
	job, err := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "best standing desk", Label: "Desks"})
	if err != nil {
		t.Fatal(err)
	}
	row := waitForStatus(t, st, job.ID, "done")
	if !strings.HasPrefix(row.Result, "The Flexispot E7 is the pick.") || !strings.Contains(string(row.Plan), "Search desks") {
		t.Fatalf("row %+v", row)
	}
	if got := kinds(st, job.ID); got != "progress,plan,answer,status" {
		t.Fatalf("events %s", got)
	}
	second := model.calls()[1]
	last := second[len(second)-1]
	encoded, _ := json.Marshal(last.Content)
	if last.Role != "user" || !strings.Contains(string(encoded), `"tool_use_id":"p1"`) || !strings.Contains(string(encoded), "cache_control") {
		t.Fatalf("second call should end with the cached plan result: %s", encoded)
	}
}

func TestAWebSearchShowsAsProgressWhileTheCallRuns(t *testing.T) {
	model := &fakeModel{replies: []anthropic.Result{
		reply("end_turn",
			`{"type":"server_tool_use","id":"s1","name":"web_search","input":{"query":"dodo payments fees"}}`,
			`{"type":"web_search_tool_result","tool_use_id":"s1","content":[]}`,
			`{"type":"text","text":"Dodo takes 4% plus 40c."}`,
		),
	}}
	st := newFakeStore()
	svc := newService(model, st, testSettings())
	job, err := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "dodo fees", Label: "Fees"})
	if err != nil {
		t.Fatal(err)
	}
	row := waitForStatus(t, st, job.ID, "done")
	if row.Result != "Dodo takes 4% plus 40c." {
		t.Fatalf("result %q", row.Result)
	}
	if got := kinds(st, job.ID); got != "progress,answer,status" {
		t.Fatalf("events %s", got)
	}
}

func TestAQuestionWaitsForTheUsersAnswer(t *testing.T) {
	model := &fakeModel{replies: []anthropic.Result{
		reply("tool_use", planCall, `{"type":"tool_use","id":"q1","name":"ask_user","input":{"question":"What budget?","choices":["Under £300","Any"]}}`),
		reply("end_turn", `{"type":"text","text":"Got it."}`),
	}}
	st := newFakeStore()
	svc := newService(model, st, testSettings())
	job, _ := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "desk", Label: "Desks"})
	waiting := waitForStatus(t, st, job.ID, "waiting")
	if !strings.Contains(string(waiting.Question), "What budget?") {
		t.Fatalf("question not saved: %s", waiting.Question)
	}
	if err := svc.Tell(context.Background(), 7, job.ID, "Under £300"); err != nil {
		t.Fatal(err)
	}
	waitForStatus(t, st, job.ID, "done")
	encoded, _ := json.Marshal(model.calls()[1])
	for _, want := range []string{`"tool_use_id":"p1"`, `"tool_use_id":"q1","content":"Under £300"`} {
		if !strings.Contains(string(encoded), want) {
			t.Fatalf("missing %s in %s", want, encoded)
		}
	}
}

func TestAMessageWhileWorkingReachesTheNextCall(t *testing.T) {
	gate := make(chan struct{})
	model := &fakeModel{gate: gate, replies: []anthropic.Result{reply("tool_use", planCall)}}
	st := newFakeStore()
	svc := newService(model, st, testSettings())
	job, _ := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "desk", Label: "Desks"})
	gate <- struct{}{}
	if err := svc.Tell(context.Background(), 7, job.ID, "also check Amazon"); err != nil {
		t.Fatal(err)
	}
	close(gate)
	waitForStatus(t, st, job.ID, "done")
	encoded, _ := json.Marshal(model.calls()[1:])
	if !strings.Contains(string(encoded), "The user says: also check Amazon") {
		t.Fatalf("steer note missing from the later calls: %s", encoded)
	}
}

func TestAMessageWhileTheReportIsMadeKeepsTheJobGoing(t *testing.T) {
	gate := make(chan struct{})
	model := &fakeModel{gate: gate, replies: []anthropic.Result{
		reply("end_turn", `{"type":"text","text":"Sony WH-CH720N wins."}`),
		reply("end_turn", `{"type":"text","text":"Sheet made."}`),
	}}
	st := newFakeStore()
	svc := newService(model, st, testSettings())
	var id string
	told := false
	svc.pictures = func(ctx context.Context, _ string) []models.AgentImage {
		if !told {
			told = true
			_ = svc.Tell(ctx, 7, id, "put it in a Google Sheet")
		}
		return nil
	}
	job, _ := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "headphones", Label: "Headphones"})
	id = job.ID
	close(gate)
	row := waitForStatus(t, st, job.ID, "done")
	if row.Result != "Sheet made." {
		t.Fatalf("the late message should run before the job ends, result %q", row.Result)
	}
	encoded, _ := json.Marshal(model.calls()[1])
	if !strings.Contains(string(encoded), "put it in a Google Sheet") {
		t.Fatalf("second call misses the late message: %s", encoded)
	}
}

func TestAJobStopsAtItsStepLimit(t *testing.T) {
	var replies []anthropic.Result
	for i := 0; i < 5; i++ {
		replies = append(replies, reply("tool_use", planCall))
	}
	cfg := testSettings()
	cfg.MaxSteps = 3
	st := newFakeStore()
	svc := newService(&fakeModel{replies: replies}, st, cfg)
	job, _ := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "desk", Label: "Desks"})
	row := waitForStatus(t, st, job.ID, "failed")
	if row.Steps != 3 || !strings.Contains(row.Error, "steps") {
		t.Fatalf("row %+v", row)
	}
}

func TestCancelStopsTheJob(t *testing.T) {
	gate := make(chan struct{})
	st := newFakeStore()
	svc := newService(&fakeModel{gate: gate}, st, testSettings())
	job, _ := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "desk", Label: "Desks"})
	if err := svc.Cancel(context.Background(), 7, job.ID); err != nil {
		t.Fatal(err)
	}
	waitForStatus(t, st, job.ID, "cancelled")
	if err := svc.Cancel(context.Background(), 8, job.ID); err != ErrNotFound {
		t.Fatalf("another user's cancel: %v", err)
	}
}

func TestShutdownKeepsTheJobForResume(t *testing.T) {
	gate := make(chan struct{})
	st := newFakeStore()
	svc := newService(&fakeModel{gate: gate}, st, testSettings())
	job, _ := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "desk", Label: "Desks"})
	svc.Close()
	time.Sleep(50 * time.Millisecond)
	if status := st.job(job.ID).Status; status != "running" {
		t.Fatalf("shutdown changed the status to %s", status)
	}
	model := &fakeModel{}
	resumed := newService(model, st, testSettings())
	resumed.Resume(context.Background())
	waitForStatus(t, st, job.ID, "done")
	encoded, _ := json.Marshal(model.calls()[0])
	if !strings.Contains(string(encoded), "Bui restarted") {
		t.Fatalf("resume note missing: %s", encoded)
	}
}

func TestTooManyHelpersAreRefused(t *testing.T) {
	gate := make(chan struct{})
	defer close(gate)
	cfg := testSettings()
	cfg.MaxRunning = 1
	svc := newService(&fakeModel{gate: gate}, newFakeStore(), cfg)
	if _, err := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "a", Label: "A"}); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "b", Label: "B"}); err != ErrTooMany {
		t.Fatalf("second start: %v", err)
	}
}

const browserCall = `{"type":"tool_use","id":"b1","name":"browser","input":{"op":"open","url":"https://shop.test/"}}`

func TestABrowserCallIsRelayedAndAnswered(t *testing.T) {
	model := &fakeModel{replies: []anthropic.Result{reply("tool_use", browserCall)}}
	st := newFakeStore()
	svc := newService(model, st, testSettings())
	gate := make(chan struct{})
	model.gate = gate
	job, _ := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "desk", Label: "Desks"})
	_, live, stop, err := svc.Events(context.Background(), 7, job.ID, 0)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	close(gate)
	var call *models.AgentCall
	for call == nil {
		select {
		case event := <-live:
			call = event.Call
		case <-time.After(2 * time.Second):
			t.Fatal("no browser call relayed")
		}
	}
	if call.ID != "b1" || call.Op != models.AgentBrowserOpOpen {
		t.Fatalf("call %+v", call)
	}
	result := models.AgentCallResult{CallID: "b1", Text: "opened tab 12", Context: &models.BrowserContext{Title: "Shop", URL: "https://shop.test/"}}
	if err := svc.Result(context.Background(), 7, job.ID, result); err != nil {
		t.Fatal(err)
	}
	waitForStatus(t, st, job.ID, "done")
	encoded, _ := json.Marshal(model.calls()[1])
	if !strings.Contains(string(encoded), "opened tab 12") || !strings.Contains(string(encoded), `Page: \"Shop\"`) {
		t.Fatalf("result not passed on: %s", encoded)
	}
}

func TestABrowserCallWithNobodyWatchingFailsFast(t *testing.T) {
	model := &fakeModel{replies: []anthropic.Result{reply("tool_use", browserCall)}}
	st := newFakeStore()
	svc := newService(model, st, testSettings())
	job, _ := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "desk", Label: "Desks"})
	waitForStatus(t, st, job.ID, "done")
	encoded, _ := json.Marshal(model.calls()[1])
	if !strings.Contains(string(encoded), "browser isn't connected") {
		t.Fatalf("offline note missing: %s", encoded)
	}
}

func TestResumeClosesACallCutOffByARestart(t *testing.T) {
	st := newFakeStore()
	history, _ := json.Marshal([]anthropic.Message{
		{Role: "user", Content: []anthropic.ContentBlock{anthropic.Text("desk")}},
		{Role: "assistant", Content: reply("tool_use", browserCall).Blocks},
	})
	st.jobs["a9"] = repo.AgentJob{ID: "a9", UserID: 7, Label: "Desks", Status: "running", History: history, Plan: []byte("[]")}
	model := &fakeModel{}
	newService(model, st, testSettings()).Resume(context.Background())
	waitForStatus(t, st, "a9", "done")
	encoded, _ := json.Marshal(model.calls()[0])
	if !strings.Contains(string(encoded), `"tool_use_id":"b1"`) || !strings.Contains(string(encoded), "outcome is unknown") {
		t.Fatalf("cut off call not closed: %s", encoded)
	}
}
