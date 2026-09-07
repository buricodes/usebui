package job

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"server-bui/internal/repo"
	"server-bui/internal/service/ai"
)

// persistContext is for writes that must land independent of any caller's
// request context, but still needs its own bound: context.Background() alone
// has no deadline at all, so a stuck DB call behind it would hang forever
// with no escape valve, trading one failure mode for a worse one.
func persistContext() (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), 15*time.Second)
}

var AgentNames = []string{"Wren", "Fig", "Moss", "Ash", "Sable"}

var ErrAllAgentsBusy = errors.New("all agents busy")

const downloadMarkdownSystemInstruction = `Convert the given web page content into clean,
well-structured Markdown. Preserve the original structure using headings, lists, links, and
emphasis where they reflect the source. Do not summarize or omit content. Respond with the
Markdown only, no commentary, no surrounding code fence.`

type downloadMarkdownInput struct {
	URL     string `json:"url"`
	Title   string `json:"title"`
	Content string `json:"content"`
}

type downloadMarkdownResult struct {
	Markdown string `json:"markdown"`
	Summary  string `json:"summary"`
}

type downloadMarkdownProgress struct {
	Stage string `json:"stage"`
}

type JobService struct {
	queries   *repo.Queries
	aiService *ai.AIService
	pool      chan string
}

func NewJobService(queries *repo.Queries, aiService *ai.AIService) *JobService {
	pool := make(chan string, len(AgentNames))
	for _, name := range AgentNames {
		pool <- name
	}
	return &JobService{queries: queries, aiService: aiService, pool: pool}
}

// SubmitDownloadMarkdown assigns a free agent and starts the conversion in
// the background, returning immediately. The job outlives the request that
// created it, callers must not assume ctx is still valid by the time the
// job finishes.
func (s *JobService) SubmitDownloadMarkdown(ctx context.Context, userID int64, url, title, content, idempotencyKey string) (repo.Job, error) {
	input, err := json.Marshal(downloadMarkdownInput{URL: url, Title: title, Content: content})
	if err != nil {
		return repo.Job{}, fmt.Errorf("job: marshaling input: %w", err)
	}

	select {
	case agentName := <-s.pool:
		j, err := s.create(ctx, userID, agentName, "download_markdown", input, idempotencyKey)
		if err != nil {
			s.pool <- agentName
			return repo.Job{}, err
		}
		go s.runDownloadMarkdown(j)
		return j, nil
	default:
		return repo.Job{}, ErrAllAgentsBusy
	}
}

func (s *JobService) create(ctx context.Context, userID int64, agentName, jobType string, input []byte, idempotencyKey string) (repo.Job, error) {
	var key pgtype.Text
	if idempotencyKey != "" {
		key = pgtype.Text{String: idempotencyKey, Valid: true}
	}

	j, err := s.queries.CreateJob(ctx, repo.CreateJobParams{
		UserID:         userID,
		AgentName:      agentName,
		Type:           jobType,
		Input:          input,
		IdempotencyKey: key,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		// Idempotency key already used by this user, return the existing job
		// instead of creating a duplicate.
		return s.queries.GetJobByIdempotencyKey(ctx, repo.GetJobByIdempotencyKeyParams{
			UserID:         userID,
			IdempotencyKey: key,
		})
	}
	return j, err
}

func (s *JobService) runDownloadMarkdown(j repo.Job) {
	defer func() { s.pool <- j.AgentName }()

	// Deliberately not the originating request's context: that context is
	// cancelled the moment /turn's SSE response finishes, but this job must
	// keep running well after that.
	ctx := context.Background()

	j, err := s.queries.MarkJobRunning(ctx, j.ID)
	if err != nil {
		return
	}

	var input downloadMarkdownInput
	if err := json.Unmarshal(j.Input, &input); err != nil {
		s.fail(j.ID, fmt.Errorf("job: unmarshaling input: %w", err))
		return
	}

	if progress, err := json.Marshal(downloadMarkdownProgress{Stage: "converting"}); err == nil {
		s.queries.UpdateJobProgress(ctx, repo.UpdateJobProgressParams{ID: j.ID, Progress: progress})
	}

	message := fmt.Sprintf("Page: %s (%s)\n\n%s", input.Title, input.URL, input.Content)
	markdown, err := s.aiService.Complete(ctx, "claude-cli", downloadMarkdownSystemInstruction, message, 0, nil, nil)
	if err != nil {
		s.fail(j.ID, err)
		return
	}
	markdown = stripCodeFence(markdown)

	result, err := json.Marshal(downloadMarkdownResult{
		Markdown: markdown,
		Summary:  summarizeMarkdown(markdown),
	})
	if err != nil {
		s.fail(j.ID, fmt.Errorf("job: marshaling result: %w", err))
		return
	}

	s.queries.MarkJobSucceeded(ctx, repo.MarkJobSucceededParams{ID: j.ID, Result: result})
}

// summarizeMarkdown reports honest, computed facts about the conversion,
// not an LLM-generated description, no extra model call, no chance of it
// inventing something not actually in the content.
func summarizeMarkdown(markdown string) string {
	words := len(strings.Fields(markdown))
	links := strings.Count(markdown, "](")
	return fmt.Sprintf("%s, %s", pluralize(words, "word"), pluralize(links, "link"))
}

func pluralize(n int, noun string) string {
	if n == 1 {
		return fmt.Sprintf("1 %s", noun)
	}
	return fmt.Sprintf("%d %ss", n, noun)
}

// Always context.Background(), never a caller's request context: this must
// still land even if whatever triggered it (a request, a client) is already gone.
func (s *JobService) fail(jobID int64, cause error) {
	ctx, cancel := persistContext()
	defer cancel()
	s.queries.MarkJobFailed(ctx, repo.MarkJobFailedParams{
		ID:    jobID,
		Error: pgtype.Text{String: cause.Error(), Valid: true},
	})
}

func (s *JobService) GetByID(ctx context.Context, id int64) (repo.Job, error) {
	return s.queries.GetJobByID(ctx, id)
}

// MarkDelivered records that the user actually consumed a finished job's
// outcome (downloaded it, or dismissed it), distinct from the job itself
// having finished. Only succeeds once the job is already in a terminal
// state, callers should check that first for a clearer error than the
// no-rows-matched failure this returns otherwise.
func (s *JobService) MarkDelivered(ctx context.Context, id int64) (repo.Job, error) {
	return s.queries.MarkJobDelivered(ctx, id)
}

// Unused today, download_markdown has no mid-flight progress to report.
func (s *JobService) UpdateProgress(ctx context.Context, id int64, progress json.RawMessage) (repo.Job, error) {
	return s.queries.UpdateJobProgress(ctx, repo.UpdateJobProgressParams{ID: id, Progress: progress})
}

// narrationPreviewCap bounds how much raw content gets fed back into the
// conversational prompt for narration, so a large real page doesn't blow up
// prompt size. The full content is always available separately via the
// result's own markdown field, this only limits what the model sees to
// describe it out loud.
const narrationPreviewCap = 3000

// ResultText turns a finished job's raw result column into human-readable
// text for narration, dispatching on the job's own type.
func ResultText(j repo.Job) string {
	switch j.Type {
	case "download_markdown":
		var r downloadMarkdownResult
		if err := json.Unmarshal(j.Result, &r); err != nil {
			return string(j.Result)
		}
		preview := r.Markdown
		if len(preview) > narrationPreviewCap {
			preview = preview[:narrationPreviewCap] + "\n\n...(truncated for narration, full content is in the actual result)"
		}
		return fmt.Sprintf("%s\n\n%s", r.Summary, preview)
	default:
		return string(j.Result)
	}
}

// stripCodeFence removes a single wrapping ```/```lang fence, the model is
// told not to add one but doesn't always comply.
func stripCodeFence(s string) string {
	trimmed := strings.TrimSpace(s)
	if !strings.HasPrefix(trimmed, "```") || !strings.HasSuffix(trimmed, "```") {
		return s
	}
	trimmed = strings.TrimSuffix(trimmed, "```")
	firstNewline := strings.IndexByte(trimmed, '\n')
	if firstNewline == -1 {
		return s
	}
	return strings.TrimSpace(trimmed[firstNewline+1:])
}

// IsTerminal reports whether a job status is one the job will never leave
// on its own (as opposed to pending/running, which can still change).
func IsTerminal(status string) bool {
	return status == "succeeded" || status == "failed" || status == "cancelled"
}

// AnyAgentFree is a best-effort peek, not a reservation: the result can be
// stale by the time Submit is actually called. Submit's own non-blocking
// acquire is still the source of truth, this only exists to tell the model
// up front whether to offer background_task at all this turn.
func (s *JobService) AnyAgentFree() bool {
	return len(s.pool) > 0
}
