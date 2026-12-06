package agents

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/anthropic"
)

const researcherTurns = 4

// researchShare is how much of the job's remaining time one round of research may use, so the lead
// still has time to write the report.
const researchShare = 0.7

type researchQuestion struct {
	Question string `json:"question"`
	Focus    string `json:"focus"`
}

type finding struct {
	text    string
	costUSD float64
}

func parseResearch(input json.RawMessage, most int) []researchQuestion {
	var args struct {
		Questions []researchQuestion `json:"questions"`
	}
	_ = json.Unmarshal(input, &args)
	var questions []researchQuestion
	for _, q := range args.Questions {
		if q.Question = strings.TrimSpace(q.Question); q.Question != "" && len(questions) < most {
			questions = append(questions, q)
		}
	}
	return questions
}

func (r *runner) research(use toolUse) anthropic.ContentBlock {
	p := r.profile()
	questions := parseResearch(use.Input, p.researchers)
	if len(questions) == 0 {
		return anthropic.ToolResult(use.ID, "Give at least one question.", true)
	}
	budget := time.Duration(researchShare * float64(p.wall-r.active()))
	if budget <= 0 {
		return anthropic.ToolResult(use.ID, "No time left for research: write the report from what you have.", true)
	}
	ctx, cancel := context.WithTimeout(r.ctx, budget)
	defer cancel()
	r.emit(models.AgentEvent{Kind: models.AgentEventKindProgress, Text: fmt.Sprintf("Researching %d questions at once", len(questions))})
	findings := make([]finding, len(questions))
	var wg sync.WaitGroup
	for i, q := range questions {
		wg.Go(func() { findings[i] = r.svc.investigate(ctx, p.researcher, q, r.st.task) })
	}
	wg.Wait()
	var parts []string
	for i, q := range questions {
		r.costUSD += findings[i].costUSD
		parts = append(parts, fmt.Sprintf("## %d. %s\n\n%s", i+1, q.Question, findings[i].text))
	}
	return anthropic.ToolResult(use.ID, strings.Join(parts, "\n\n"), false)
}

func (s *Service) investigate(ctx context.Context, p researcherProfile, q researchQuestion, report string) finding {
	history := []anthropic.Message{{Role: "user", Content: []anthropic.ContentBlock{
		anthropic.Text(prompt.ComposeResearchBrief(q.Question, q.Focus, report, time.Now())),
	}}}
	var found finding
	for range researcherTurns {
		result, err := s.researchCall(ctx, p, history)
		found.costUSD += anthropic.CostUSD(p.model, result.Usage)
		if err != nil && ctx.Err() != nil {
			found.text = "This researcher ran out of time before answering. Cover this question yourself if it matters."
			return found
		}
		if err != nil {
			global.Logger.Warn("researcher failed", "error", err.Error())
			found.text = "This researcher could not finish: the model call failed. Cover this question yourself."
			return found
		}
		history = append(history, anthropic.Message{Role: "assistant", Content: result.Blocks})
		if result.StopReason != stopPauseTurn {
			found.text = anthropic.FinalText(result.Blocks)
			return found
		}
	}
	found.text = "This researcher ran out of turns before answering. Cover this question yourself."
	return found
}

func (s *Service) researchCall(ctx context.Context, p researcherProfile, history []anthropic.Message) (anthropic.Result, error) {
	callCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()
	req := anthropic.Request{
		Model:     p.model,
		MaxTokens: p.maxTokens,
		System:    []anthropic.ContentBlock{anthropic.CachedText(prompt.ResearcherSystemInstruction)},
		Messages:  history,
		Thinking:  &anthropic.Thinking{Type: "adaptive"},
		Tools:     p.tools,
		Betas:     p.betas,
	}
	if p.effort != "" && anthropic.SupportsEffort(p.model) {
		req.OutputConfig = &anthropic.OutputConfig{Effort: p.effort}
	}
	return s.client.StreamBlocks(callCtx, "researcher", req, nil, nil)
}
