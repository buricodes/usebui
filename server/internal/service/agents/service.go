package agents

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/repo"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/analytics"
	"server-bui/pkg/setting"
)

var (
	ErrNotFound    = errors.New("agents: job not found")
	ErrTooMany     = errors.New("agents: too many helpers running")
	ErrUnavailable = errors.New("agents: no model key configured")
)

const listLimit = 30

type model interface {
	Available() bool
	StreamBlocks(ctx context.Context, label string, req anthropic.Request, onText func(string), onBlock func(anthropic.Block)) (anthropic.Result, error)
}

type store interface {
	CreateAgentJob(ctx context.Context, arg repo.CreateAgentJobParams) (repo.AgentJob, error)
	GetAgentJob(ctx context.Context, arg repo.GetAgentJobParams) (repo.AgentJob, error)
	ListAgentJobs(ctx context.Context, arg repo.ListAgentJobsParams) ([]repo.ListAgentJobsRow, error)
	ListUnfinishedAgentJobs(ctx context.Context) ([]repo.AgentJob, error)
	SaveAgentJob(ctx context.Context, arg repo.SaveAgentJobParams) error
	AppendAgentEvent(ctx context.Context, arg repo.AppendAgentEventParams) (int32, error)
	ListAgentEvents(ctx context.Context, arg repo.ListAgentEventsParams) ([]repo.ListAgentEventsRow, error)
}

type Service struct {
	client      model
	queries     store
	cfg         setting.AgentsSettings
	profiles    map[models.AgentDepth]profile
	answerWait  time.Duration
	timeout     time.Duration
	hub         *hub
	base        context.Context
	shutdown    context.CancelFunc
	mu          sync.Mutex
	runners     map[string]*runner
	briefs      map[string]tracked
	allowanceOf Allowance
	pictures    func(context.Context, string) []models.AgentImage
}

func NewService(apiKey string, queries *repo.Queries, cfg setting.AgentsSettings) *Service {
	return newService(anthropic.New(apiKey), queries, cfg)
}

func newService(client model, queries store, cfg setting.AgentsSettings) *Service {
	base, shutdown := context.WithCancel(context.Background())
	return &Service{
		client:     client,
		queries:    queries,
		cfg:        cfg,
		profiles:   profilesFrom(cfg),
		answerWait: time.Duration(cfg.AnswerWaitMinutes) * time.Minute,
		timeout:    time.Duration(cfg.TimeoutSeconds) * time.Second,
		hub:        newHub(queries),
		base:       base,
		shutdown:   shutdown,
		runners:    map[string]*runner{},
		briefs:     map[string]tracked{},
		pictures:   reportPictures,
	}
}

func (s *Service) Start(ctx context.Context, userID int64, req models.AgentStartRequest) (models.AgentJob, error) {
	if !s.client.Available() {
		return models.AgentJob{}, ErrUnavailable
	}
	atOnce, full := s.allowance(ctx, userID)
	if s.runningFor(userID) >= atOnce {
		return models.AgentJob{}, ErrTooMany
	}
	depth := allowedDepth(req.Depth, full)
	st := &state{id: newJobID(), userID: userID, label: req.Label, task: req.Task, depth: depth, status: models.AgentStatusRunning, short: !full, analyticsID: analytics.UserOf(ctx)}
	st.appendUser(anthropic.Text(prompt.ComposeAgentBrief(req.Task, req.Page, depth, time.Now())))
	history, err := json.Marshal(st.history)
	if err != nil {
		return models.AgentJob{}, err
	}
	row, err := s.queries.CreateAgentJob(ctx, repo.CreateAgentJobParams{ID: st.id, UserID: userID, Label: req.Label, Task: req.Task, History: history, Depth: string(depth)})
	if err != nil {
		return models.AgentJob{}, err
	}
	global.Logger.Info("agent started", "job", st.id, "label", req.Label, "depth", depth, global.UserText("task", req.Task))
	reportStarted(ctx, st, req.Depth)
	s.launch(st)
	return publicJob(row), nil
}

func (s *Service) List(ctx context.Context, userID int64) ([]models.AgentJob, error) {
	rows, err := s.queries.ListAgentJobs(ctx, repo.ListAgentJobsParams{UserID: userID, Limit: listLimit})
	if err != nil {
		return nil, err
	}
	jobs := make([]models.AgentJob, len(rows))
	for i, row := range rows {
		jobs[i] = publicJob(repo.AgentJob{
			ID: row.ID, Label: row.Label, Task: row.Task, Depth: row.Depth, Status: row.Status, Plan: row.Plan, Question: row.Question,
			Result: row.Result, Error: row.Error, CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
		})
	}
	return jobs, nil
}

func (s *Service) Tell(ctx context.Context, userID int64, id, text string) error {
	if r := s.runnerFor(userID, id); r != nil {
		r.tell(text)
		return nil
	}
	st, err := s.load(ctx, userID, id)
	if err != nil {
		return err
	}
	atOnce, full := s.allowance(ctx, userID)
	if s.runningFor(userID) >= atOnce {
		return ErrTooMany
	}
	st.short = !full
	st.analyticsID = analytics.UserOf(ctx)
	st.followUp = true
	st.appendUser(anthropic.Text(prompt.AgentSteerNote(text)))
	st.status, st.result, st.failure, st.question = models.AgentStatusRunning, "", "", nil
	s.launch(st)
	return nil
}

func (s *Service) Result(ctx context.Context, userID int64, id string, result models.AgentCallResult) error {
	if r := s.runnerFor(userID, id); r != nil && r.deliver(result) {
		return nil
	}
	_, err := s.load(ctx, userID, id)
	return err
}

func (s *Service) Cancel(ctx context.Context, userID int64, id string) error {
	if r := s.runnerFor(userID, id); r != nil {
		r.stop()
		return nil
	}
	_, err := s.load(ctx, userID, id)
	return err
}

func (s *Service) Events(ctx context.Context, userID int64, id string, after int) ([]models.AgentEvent, <-chan models.AgentEvent, func(), error) {
	if _, err := s.queries.GetAgentJob(ctx, repo.GetAgentJobParams{ID: id, UserID: userID}); err != nil {
		return nil, nil, nil, notFound(err)
	}
	live, stop := s.hub.subscribe(id)
	past, err := s.hub.since(ctx, id, after)
	if err != nil {
		stop()
		return nil, nil, nil, err
	}
	return past, live, stop, nil
}

func (s *Service) Resume(ctx context.Context) {
	rows, err := s.queries.ListUnfinishedAgentJobs(ctx)
	if err != nil {
		global.Logger.Warn("agents not resumed", "error", err)
		return
	}
	for _, row := range rows {
		st, err := stateFromRow(row)
		if err != nil {
			continue
		}
		if st.question == nil {
			closeDangling(st)
			st.appendUser(anthropic.Text(prompt.AgentResumedNote))
		}
		global.Logger.Info("agent resumed", "job", st.id, "status", st.status)
		s.launch(st)
	}
}

func (s *Service) Close() {
	s.shutdown()
}

func (s *Service) call(ctx context.Context, depth models.AgentDepth, history []anthropic.Message, onBlock func(anthropic.Block)) (anthropic.Result, error) {
	callCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()
	p := s.profileFor(depth)
	req := anthropic.Request{
		Model:     p.model,
		MaxTokens: p.maxTokens,
		System:    []anthropic.ContentBlock{anthropic.CachedText(prompt.AgentSystemInstruction)},
		Messages:  withRollingCache(history),
		Thinking:  &anthropic.Thinking{Type: "adaptive"},
		Tools:     p.tools,
		Betas:     p.betas,
	}
	if p.effort != "" && anthropic.SupportsEffort(p.model) {
		req.OutputConfig = &anthropic.OutputConfig{Effort: p.effort}
	}
	result, err := s.client.StreamBlocks(callCtx, "agent", req, nil, onBlock)
	result.Text = anthropic.FinalText(result.Blocks)
	return result, err
}

func withRollingCache(history []anthropic.Message) []anthropic.Message {
	last := len(history) - 1
	if last < 0 || history[last].Role != "user" || len(history[last].Content) == 0 {
		return history
	}
	messages := append([]anthropic.Message(nil), history...)
	content := append([]anthropic.ContentBlock(nil), messages[last].Content...)
	content[len(content)-1].CacheControl = anthropic.Ephemeral
	messages[last].Content = content
	return messages
}

func (s *Service) launch(st *state) {
	s.track(st)
	r := newRunner(s, st)
	s.mu.Lock()
	s.runners[st.id] = r
	s.mu.Unlock()
	go r.run()
}

func (s *Service) forget(id string) {
	s.mu.Lock()
	delete(s.runners, id)
	s.mu.Unlock()
}

func (s *Service) runnerFor(userID int64, id string) *runner {
	s.mu.Lock()
	defer s.mu.Unlock()
	if r := s.runners[id]; r != nil && r.st.userID == userID {
		return r
	}
	return nil
}

func (s *Service) runningFor(userID int64) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	count := 0
	for _, r := range s.runners {
		if r.st.userID == userID {
			count++
		}
	}
	return count
}

func (s *Service) load(ctx context.Context, userID int64, id string) (*state, error) {
	row, err := s.queries.GetAgentJob(ctx, repo.GetAgentJobParams{ID: id, UserID: userID})
	if err != nil {
		return nil, notFound(err)
	}
	return stateFromRow(row)
}

func notFound(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func newJobID() string {
	raw := make([]byte, 8)
	_, _ = rand.Read(raw)
	return "a" + hex.EncodeToString(raw)
}

type Allowance func(ctx context.Context, userID int64) (atOnce int, fullReports bool, err error)

func (s *Service) UseAllowance(allowance Allowance) {
	s.allowanceOf = allowance
}

func (s *Service) allowance(ctx context.Context, userID int64) (int, bool) {
	if s.allowanceOf == nil {
		return s.cfg.MaxRunning, true
	}
	atOnce, full, err := s.allowanceOf(ctx, userID)
	if err != nil {
		global.Logger.Warn("agents: plan check failed, using the free allowance", "error", err.Error())
	}
	return min(atOnce, s.cfg.MaxRunning), full
}
