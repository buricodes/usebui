package agents

import (
	"context"
	"encoding/json"

	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/internal/service/anthropic"
)

type storedQuestion struct {
	Text      string                   `json:"text"`
	Choices   []string                 `json:"choices,omitempty"`
	ToolUseID string                   `json:"toolUseId"`
	Done      []anthropic.ContentBlock `json:"done,omitempty"`
}

type state struct {
	id       string
	userID   int64
	label    string
	task     string
	depth    models.AgentDepth
	status   models.AgentStatus
	plan     []models.AgentPlanStep
	question *storedQuestion
	result   string
	failure  string
	history  []anthropic.Message
	steps    int
	short    bool

	analyticsID string
	// followUp marks a run started by the user steering a finished job: its stats are added to the first run's.
	followUp bool
}

func stateFromRow(row repo.AgentJob) (*state, error) {
	st := &state{
		id:      row.ID,
		userID:  row.UserID,
		label:   row.Label,
		task:    row.Task,
		depth:   models.AgentDepth(row.Depth),
		status:  models.AgentStatus(row.Status),
		result:  row.Result,
		failure: row.Error,
		steps:   int(row.Steps),
	}
	if err := json.Unmarshal(row.History, &st.history); err != nil {
		return nil, err
	}
	_ = json.Unmarshal(row.Plan, &st.plan)
	if len(row.Question) > 0 {
		_ = json.Unmarshal(row.Question, &st.question)
	}
	return st, nil
}

func (st *state) save(ctx context.Context, queries store) error {
	history, err := json.Marshal(st.history)
	if err != nil {
		return err
	}
	plan, _ := json.Marshal(nonNilPlan(st.plan))
	var question []byte
	if st.question != nil {
		question, _ = json.Marshal(st.question)
	}
	return queries.SaveAgentJob(context.WithoutCancel(ctx), repo.SaveAgentJobParams{
		ID:       st.id,
		Status:   string(st.status),
		Plan:     plan,
		Question: question,
		Result:   st.result,
		Error:    st.failure,
		History:  history,
		Steps:    int32(st.steps),
	})
}

func (st *state) appendUser(blocks ...anthropic.ContentBlock) {
	if last := len(st.history) - 1; last >= 0 && st.history[last].Role == "user" {
		st.history[last].Content = append(st.history[last].Content, blocks...)
		return
	}
	st.history = append(st.history, anthropic.Message{Role: "user", Content: blocks})
}

func nonNilPlan(plan []models.AgentPlanStep) []models.AgentPlanStep {
	if plan == nil {
		return []models.AgentPlanStep{}
	}
	return plan
}

func publicJob(row repo.AgentJob) models.AgentJob {
	job := models.AgentJob{
		ID:        row.ID,
		Label:     row.Label,
		Task:      row.Task,
		Depth:     models.AgentDepth(row.Depth),
		Status:    models.AgentStatus(row.Status),
		Result:    row.Result,
		Error:     row.Error,
		CreatedAt: row.CreatedAt.Time,
		UpdatedAt: row.UpdatedAt.Time,
	}
	_ = json.Unmarshal(row.Plan, &job.Plan)
	job.Plan = nonNilPlan(job.Plan)
	if len(row.Question) > 0 {
		var question storedQuestion
		if json.Unmarshal(row.Question, &question) == nil {
			job.Question = &models.AgentQuestion{Text: question.Text, Choices: question.Choices}
		}
	}
	return job
}
