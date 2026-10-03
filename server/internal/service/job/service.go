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

	"server-bui/pkg/apperr"
)

func detachedWriteContext() (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), 15*time.Second)
}

var AgentNames = []string{"Wren", "Fig", "Moss", "Ash", "Sable"}

var ErrAllAgentsBusy = fmt.Errorf("all agents busy: %w", apperr.ErrBusy)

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
		return s.queries.GetJobByIdempotencyKey(ctx, repo.GetJobByIdempotencyKeyParams{
			UserID:         userID,
			IdempotencyKey: key,
		})
	}
	return j, err
}

func (s *JobService) runDownloadMarkdown(j repo.Job) {
	defer func() { s.pool <- j.AgentName }()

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
	markdown, err := s.aiService.Fast.Complete(ctx, downloadMarkdownSystemInstruction, message, 0, nil, nil)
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

func (s *JobService) fail(jobID int64, cause error) {
	ctx, cancel := detachedWriteContext()
	defer cancel()
	s.queries.MarkJobFailed(ctx, repo.MarkJobFailedParams{
		ID:    jobID,
		Error: pgtype.Text{String: cause.Error(), Valid: true},
	})
}

func (s *JobService) GetForUser(ctx context.Context, userID, id int64) (repo.Job, error) {
	return s.queries.GetJobForUser(ctx, repo.GetJobForUserParams{ID: id, UserID: userID})
}

func (s *JobService) FailInterrupted(ctx context.Context) (int64, error) {
	return s.queries.FailInterruptedJobs(ctx)
}

const narrationPreviewCap = 3000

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

func (s *JobService) AgentLikelyFree() bool {
	return len(s.pool) > 0
}
