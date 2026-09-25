package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/pkg/setting"
)

const jevBaseURL = "https://openrouter.ai/api/v1/systemone"

var jevActionDescriptions = map[string]string{
	"point":    "point the cursor at an element without clicking it",
	"scroll":   "scroll the page to reveal something",
	"click":    "click or activate an element",
	"fill":     "type a specific value into a form field",
	"autofill": "fill every empty field on the page with plausible values",
	"search":   "search the web or navigate to a URL",
	"done":     "the goal already looks satisfied by the current page, nothing left to do",
}

var goalProbabilityScale = []string{"Not satisfied at all", "Fully satisfied"}
var stuckProbabilityScale = []string{"Making real progress", "Completely stuck, no further progress possible"}

type JevService struct {
	apiKey  string
	model   string
	timeout time.Duration
	sem     chan struct{}
	client  *http.Client
}

func NewJevService(apiKey string, cfg setting.JevSettings) *JevService {
	return &JevService{
		apiKey:  apiKey,
		model:   cfg.Model,
		timeout: time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:     make(chan struct{}, cfg.MaxConcurrent),
		client:  &http.Client{},
	}
}

func (s *JevService) Available() bool {
	return s.apiKey != ""
}

type jevQuestion struct {
	Type         string `json:"type"`
	Instructions string `json:"instructions"`
	Criteria     any    `json:"criteria,omitempty"`
}

type jevAnswer struct {
	Type          string             `json:"type"`
	Choice        string             `json:"choice,omitempty"`
	Score         float64            `json:"score,omitempty"`
	Noul          float64            `json:"noul,omitempty"`
	Confidence    float64            `json:"confidence,omitempty"`
	Probabilities map[string]float64 `json:"probabilities,omitempty"`
}

type jevRequest struct {
	Model     string                 `json:"model"`
	State     string                 `json:"state"`
	Questions map[string]jevQuestion `json:"questions"`
}

type jevUsage struct {
	InputTokens  int     `json:"input_tokens"`
	OutputTokens int     `json:"output_tokens"`
	Cost         float64 `json:"cost"`
}

type jevResponse struct {
	Answers map[string]jevAnswer `json:"answers"`
	Usage   jevUsage             `json:"usage"`
}

func (s *JevService) decide(ctx context.Context, state string, questions map[string]jevQuestion) (map[string]jevAnswer, error) {
	parsed, err := s.call(ctx, state, questions)
	if err != nil {
		return nil, err
	}
	return parsed.Answers, nil
}

func (s *JevService) call(ctx context.Context, state string, questions map[string]jevQuestion) (jevResponse, error) {
	release, err := acquireSemaphore(ctx, s.sem)
	if err != nil {
		return jevResponse{}, err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()

	reqBody := jevRequest{Model: s.model, State: state, Questions: questions}
	payload, err := json.Marshal(reqBody)
	if err != nil {
		return jevResponse{}, fmt.Errorf("jev: encoding request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(timeoutCtx, http.MethodPost, jevBaseURL, bytes.NewReader(payload))
	if err != nil {
		return jevResponse{}, fmt.Errorf("jev: building request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+s.apiKey)

	resp, err := s.client.Do(httpReq)
	if err != nil {
		return jevResponse{}, fmt.Errorf("jev: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body := new(bytes.Buffer)
		body.ReadFrom(resp.Body)
		return jevResponse{}, fmt.Errorf("jev request failed with %d: %s", resp.StatusCode, body.String())
	}

	var parsed jevResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return jevResponse{}, fmt.Errorf("jev: decoding response: %w", err)
	}

	return parsed, nil
}

func describeNodeForJev(node models.ContextNode) string {
	if node.Name != "" {
		return fmt.Sprintf("%s %q", node.Role, node.Name)
	}
	return node.Role
}

func collectRefDescriptions(node models.ContextNode) map[string]string {
	refs := map[string]string{}
	if node.Ref != "" {
		refs[node.Ref] = describeNodeForJev(node)
	}
	for _, child := range node.Children {
		for ref, desc := range collectRefDescriptions(child) {
			refs[ref] = desc
		}
	}
	return refs
}

func buildDecisionState(req models.DecideRequest) string {
	sections := []string{
		"User's goal: " + req.UserRequest,
		prompt.FormatBrowserContext(req.Context),
	}
	if len(req.Plan) > 0 {
		sections = append(sections, prompt.FormatPlan(req.Plan))
	}
	if req.LastInteraction != nil {
		sections = append(sections, prompt.FormatLastInteraction(*req.LastInteraction))
	} else {
		sections = append(sections, "This is the first action toward the goal — there is no prior interaction yet.")
	}

	state := sections[0]
	for _, section := range sections[1:] {
		state += "\n\n" + section
	}
	return state
}

func (s *JevService) DecideNextAction(ctx context.Context, req models.DecideRequest) (models.DecideResult, error) {
	refDescriptions := collectRefDescriptions(req.Context.Tree)
	state := buildDecisionState(req)

	questions := map[string]jevQuestion{
		"isActionable": {
			Type:         "noul",
			Instructions: "Does the user's goal require performing an action on this page (clicking, scrolling, filling a field, searching), as opposed to just answering a question or having a conversation?",
		},
		"action": {
			Type: "choice",
			Instructions: "Given the goal and the current page, what is the single next browser action to take? " +
				"If the goal names something that isn't visible on the current page at all yet (e.g. the goal is " +
				"about a specific conversation, item, or section that requires navigating there first), don't treat " +
				"that as a reason to give up — prefer the most plausible navigational step toward it (a nav link, " +
				"sidebar item, or tab that looks like it leads toward the goal) over declining to act.",
			Criteria: jevActionDescriptions,
		},
		"goalProbability": {
			Type:         "score",
			Instructions: "How likely is it that the user's goal is already fully satisfied by the current page state?",
			Criteria:     goalProbabilityScale,
		},
		"stuckProbability": {
			Type:         "score",
			Instructions: "How likely is it that repeating the same kind of action here would not make any further progress toward the goal?",
			Criteria:     stuckProbabilityScale,
		},
	}
	if len(refDescriptions) > 0 {
		questions["target"] = jevQuestion{
			Type:         "choice",
			Instructions: "Which element ref should the chosen action target? Only meaningful if the action isn't \"done\".",
			Criteria:     refDescriptions,
		}
	}

	answers, err := s.decide(ctx, state, questions)
	if err != nil {
		return models.DecideResult{}, err
	}

	result := models.DecideResult{}
	if a, ok := answers["isActionable"]; ok {
		result.IsActionable = a.Noul
	}
	if a, ok := answers["action"]; ok {
		result.Action = a.Choice
		result.Confidence = a.Confidence
	}
	if a, ok := answers["target"]; ok {
		result.Target = a.Choice
	}
	if a, ok := answers["goalProbability"]; ok {
		result.GoalProbability = a.Score
	}
	if a, ok := answers["stuckProbability"]; ok {
		result.StuckProbability = a.Score
	}

	return result, nil
}
