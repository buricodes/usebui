package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/pkg/setting"

	"server-bui/pkg/apperr"
)

const jevBaseURL = "https://openrouter.ai/api/v1/systemone"

const (
	decideMaxTargets    = 250
	decideRankingSize   = 10
	decideMaxLabelChars = 100
)

const (
	decideMultipleItemsConfidence = 0.6
	decideStageItems              = "items"
	decideStageControls           = "controls"
	decideStageFields             = "fields"
	decideTargetInstruction       = "Which element ref should the chosen action target? Only meaningful if the action isn't \"done\"."
	decideItemsInstruction        = decideTargetInstruction + " When picking which items to select, only pick items whose label matches " +
		"what the user asked for, such as unread; \"the first two\" means the first two that match, not the first two on the page."
)

var itemRoles = map[string]bool{"checkbox": true, "radio": true, "option": true}

var nonFieldRoles = map[string]bool{
	"heading": true, "dialog": true, "button": true, "link": true, "checkbox": true, "radio": true,
	"option": true, "menuitem": true, "tab": true, "row": true,
}

const decideFieldInstruction = "The next action types into a form field. Which field should it type into next? " +
	"Pick a field that still needs a value for what the user asked for."

var jevItemCountDescriptions = map[string]string{
	"1":       "one item",
	"2":       "two items",
	"3":       "three items",
	"4":       "four items",
	"5":       "five items",
	"all":     "every matching item",
	"unclear": "the request does not say how many",
}

var jevBlockerDescriptions = map[string]string{
	"none":              "nothing is blocking the next step",
	"validation_error":  "the page shows a validation or error message about something the user or Bui entered",
	"login":             "the page is a login screen or says the session expired",
	"permission":        "the page says the user lacks permission, or asks for payment or an upgrade",
	"unexpected_dialog": "an unrelated dialog, banner or popup is covering what is needed",
	"disabled_control":  "the control needed next is disabled until something else is done",
	"captcha":           "the page asks to prove the user is human",
}

var jevExpectedDescriptions = map[string]string{
	"dialog_opens":      "a dialog, drawer or panel opens",
	"menu_opens":        "a menu, dropdown or list of options opens",
	"value_changes":     "a field's value or a control's state (checked, selected, on or off) changes",
	"item_added":        "an item is added to a list or the page",
	"item_removed":      "an item is removed or hidden",
	"section_expands":   "a section expands or collapses",
	"page_navigates":    "a different page or view loads",
	"content_refreshes": "the page's content filters, sorts or refreshes",
	"success_message":   "a success or confirmation message appears",
	"nothing_visible":   "nothing visible is expected to change",
}

var jevActionDescriptions = map[string]string{
	"point":  "point the cursor at an element without clicking it",
	"scroll": "scroll the page to reveal something",
	"click":  "click or activate an element",
	"fill":   "type a specific value into a form field",
	"search": "search the web or navigate to a URL",
	"done":   "what the user asked for already looks done on the current page, nothing left to do",
}

var goalProbabilityScale = []string{"Not satisfied at all", "Fully satisfied"}
var stuckProbabilityScale = []string{"Making real progress", "Completely stuck, no further progress possible"}

type JevService struct {
	apiKey  string
	model   string
	timeout time.Duration
	sem     chan struct{}
	client  *http.Client
	tracer  *jevTracer
}

func NewJevService(apiKey string, cfg setting.JevSettings) *JevService {
	return &JevService{
		apiKey:  apiKey,
		model:   cfg.Model,
		timeout: time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:     make(chan struct{}, cfg.MaxConcurrent),
		client:  &http.Client{},
		tracer:  newTracerIf(cfg.Trace),
	}
}

func newTracerIf(enabled bool) *jevTracer {
	if !enabled {
		return nil
	}
	return newJevTracer(filepath.Join(global.Config.Logging.Dir, "jev-traces"))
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
		return jevResponse{}, apperr.Transport(apperr.ProviderOpenRouter, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body := new(bytes.Buffer)
		body.ReadFrom(resp.Body)
		return jevResponse{}, apperr.Upstream(apperr.ProviderOpenRouter, resp.StatusCode, body.String())
	}

	var parsed jevResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return jevResponse{}, fmt.Errorf("jev: decoding response: %w", err)
	}

	return parsed, nil
}

func describeNodeForJev(node models.ContextNode) string {
	if node.Name == "" {
		return node.Role
	}
	name := []rune(node.Name)
	if len(name) > decideMaxLabelChars {
		name = append(name[:decideMaxLabelChars], '…')
	}
	return fmt.Sprintf("%s %q", node.Role, string(name))
}

type refCandidate struct {
	ref   string
	label string
	role  string
}

func collectRefCandidates(node models.ContextNode, seen map[string]bool, out []refCandidate) []refCandidate {
	if node.Ref != "" && !seen[node.Ref] {
		seen[node.Ref] = true
		out = append(out, refCandidate{ref: node.Ref, label: describeNodeForJev(node), role: node.Role})
	}
	for _, child := range node.Children {
		out = collectRefCandidates(child, seen, out)
	}
	return out
}

func rankChoices(probabilities map[string]float64, labels map[string]string, limit int) []models.RankedChoice {
	ranked := make([]models.RankedChoice, 0, len(probabilities))
	for id, p := range probabilities {
		ranked = append(ranked, models.RankedChoice{ID: id, Label: labels[id], Probability: p})
	}
	sort.Slice(ranked, func(i, j int) bool { return ranked[i].Probability > ranked[j].Probability })
	if len(ranked) > limit {
		ranked = ranked[:limit]
	}
	return ranked
}

func buildDecisionState(req models.DecideRequest) string {
	var sections []string
	if req.UserWords != "" && req.UserWords != req.UserRequest {
		sections = append(sections,
			fmt.Sprintf("What the user asked for, in their own words: %q", req.UserWords),
			"Bui's reading of that request, which can leave things out or name the wrong items. "+
				"Use it to understand who or what the user means, but wherever it differs from the user's own words, "+
				"the user's own words win: "+req.UserRequest,
		)
	} else {
		sections = append(sections, "What the user asked for: "+req.UserRequest)
	}
	sections = append(sections, prompt.FormatBrowserContext(req.Context))
	if len(req.Plan) > 0 {
		sections = append(sections, prompt.FormatPlan(req.Plan))
	}
	if req.LastInteraction != nil {
		sections = append(sections, prompt.FormatLastInteraction(*req.LastInteraction))
	} else {
		sections = append(sections, "This is the first action toward what the user asked for; there is no prior interaction yet.")
	}

	state := sections[0]
	for _, section := range sections[1:] {
		state += "\n\n" + section
	}
	return state
}

func (s *JevService) DecideNextAction(ctx context.Context, req models.DecideRequest) (models.DecideResult, error) {
	stateStart := time.Now()
	candidates := collectRefCandidates(req.Context.Tree, map[string]bool{}, nil)
	focused := false
	if len(req.FocusRefs) > 0 {
		inFocus := make(map[string]bool, len(req.FocusRefs))
		for _, ref := range req.FocusRefs {
			inFocus[ref] = true
		}
		var scoped []refCandidate
		for _, candidate := range candidates {
			if inFocus[candidate.ref] {
				scoped = append(scoped, candidate)
			}
		}
		if len(scoped) > 0 {
			candidates = scoped
			focused = true
		}
	}
	if len(candidates) > decideMaxTargets {
		global.Logger.Warn("decide target list capped", "candidates", len(candidates), "kept", decideMaxTargets)
		candidates = candidates[:decideMaxTargets]
	}
	refDescriptions := make(map[string]string, len(candidates))
	for _, candidate := range candidates {
		refDescriptions[candidate.ref] = candidate.label
	}
	state := buildDecisionState(req)
	stateMs := time.Since(stateStart).Milliseconds()

	questions := map[string]jevQuestion{
		"isActionable": {
			Type:         "noul",
			Instructions: "Does what the user asked for require performing an action on this page (clicking, scrolling, filling a field, searching), as opposed to just answering a question or having a conversation?",
		},
		"action": {
			Type: "choice",
			Instructions: "Given what the user asked for and the current page, what is the single next browser action to take? " +
				"If the request names something that isn't visible on the current page at all yet (e.g. it is " +
				"about a specific conversation, item, or section that requires navigating there first), don't treat " +
				"that as a reason to give up — prefer the most plausible navigational step toward it (a nav link, " +
				"sidebar item, or tab that looks like it leads toward it) over declining to act.",
			Criteria: jevActionDescriptions,
		},
		"goalProbability": {
			Type:         "score",
			Instructions: "How likely is it that what the user asked for is already fully satisfied by the current page state?",
			Criteria:     goalProbabilityScale,
		},
		"stuckProbability": {
			Type:         "score",
			Instructions: "How likely is it that repeating the same kind of action here would not make any further progress toward what the user asked for?",
			Criteria:     stuckProbabilityScale,
		},
		"goalDone": {
			Type: "noul",
			Instructions: "Is every part of what the user asked for now complete on this page? Answer no if any part is still left to do, " +
				"for example items still to select, a button still to press, or a page still to open.",
		},
		"itemCount": {
			Type:         "choice",
			Instructions: "How many items does the user want this done to? Count only what their own words ask for.",
			Criteria:     jevItemCountDescriptions,
		},
		"multipleItems": {
			Type: "noul",
			Instructions: "Does what the user asked for involve acting on more than one item of the same kind, " +
				"for example several emails, rows, files or results?",
		},
		"blocker": {
			Type:         "choice",
			Instructions: "Is anything on the current page blocking the next step toward what the user asked for?",
			Criteria:     jevBlockerDescriptions,
		},
		"expected": {
			Type:         "choice",
			Instructions: "If the chosen next action is taken, what should visibly happen on the page?",
			Criteria:     jevExpectedDescriptions,
		},
	}
	if req.LastInteraction != nil && req.LastInteraction.Action.Type != "" {
		questions["lastStepOk"] = jevQuestion{
			Type: "noul",
			Instructions: "Look only at the previous action on its own: given what it was expected to do and what changed " +
				"on the page after it, did it have that effect? Answer this whether or not the whole request is finished yet.",
		}
	}
	if len(candidates) > 0 {
		questions["target"] = jevQuestion{
			Type:         "choice",
			Instructions: decideTargetInstruction,
			Criteria:     refDescriptions,
		}
	}

	start := time.Now()
	parsed, err := s.call(ctx, state, questions)
	if err != nil {
		return models.DecideResult{}, err
	}
	answers := parsed.Answers

	result := models.DecideResult{
		CandidateCount: len(candidates),
		Focused:        focused,
		LatencyMs:      time.Since(start).Milliseconds(),
		CostUSD:        parsed.Usage.Cost,
		InputTokens:    parsed.Usage.InputTokens,
		LastStepOk:     -1,
	}
	if a, ok := answers["isActionable"]; ok {
		result.IsActionable = a.Noul
	}
	if a, ok := answers["action"]; ok {
		result.Action = a.Choice
		result.Confidence = a.Confidence
		result.ActionProbabilities = a.Probabilities
	}
	if a, ok := answers["target"]; ok {
		result.Target = a.Choice
		result.TargetConfidence = a.Confidence
		result.TargetRanking = rankChoices(a.Probabilities, refDescriptions, decideRankingSize)
	}
	if a, ok := answers["goalProbability"]; ok {
		result.GoalProbability = a.Score
	}
	if a, ok := answers["stuckProbability"]; ok {
		result.StuckProbability = a.Score
	}
	if a, ok := answers["goalDone"]; ok {
		result.GoalDone = a.Noul
	}
	if a, ok := answers["lastStepOk"]; ok {
		result.LastStepOk = a.Noul
	}
	if a, ok := answers["multipleItems"]; ok {
		result.MultipleItems = a.Noul
	}
	if a, ok := answers["blocker"]; ok {
		result.Blocker = a.Choice
		result.BlockerConfidence = a.Probabilities[a.Choice]
	}
	if a, ok := answers["expected"]; ok {
		result.Expected = a.Choice
	}

	if a, ok := answers["itemCount"]; ok {
		result.ItemCount = a.Choice
	}
	firstTarget := result.TargetRanking
	if err := s.refineMultiItemTarget(ctx, req, state, candidates, &result); err != nil {
		global.Logger.Warn("decide stage refinement failed", "error", err.Error())
	}
	if err := s.refineFillTarget(ctx, state, candidates, &result); err != nil {
		global.Logger.Warn("decide field refinement failed", "error", err.Error())
	}

	logDecideStep(req, result, refDescriptions, stateMs, len(state))
	s.traceDecide(req, state, answers, refDescriptions, result, firstTarget)
	if os.Getenv("DECIDE_SAVE_FIXTURES") == "true" {
		saveDecideFixture(state, questions, parsed)
	}
	return result, nil
}

func saveDecideFixture(state string, questions map[string]jevQuestion, parsed jevResponse) {
	dir := filepath.Join(global.Config.Logging.Dir, "decide-fixtures")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		global.Logger.Warn("decide fixture dir failed", "error", err.Error())
		return
	}
	payload, err := json.MarshalIndent(map[string]any{"state": state, "questions": questions, "answers": parsed.Answers}, "", "  ")
	if err != nil {
		return
	}
	path := filepath.Join(dir, time.Now().Format("20060102-150405.000")+".json")
	if err := os.WriteFile(path, payload, 0o644); err != nil {
		global.Logger.Warn("decide fixture write failed", "error", err.Error())
	}
}

func (s *JevService) refineMultiItemTarget(ctx context.Context, req models.DecideRequest, state string, candidates []refCandidate, result *models.DecideResult) error {
	if result.MultipleItems < decideMultipleItemsConfidence || result.Action == "done" {
		return nil
	}
	wanted, err := strconv.Atoi(result.ItemCount)
	if err != nil || wanted < 1 {
		return nil
	}

	stage := decideStageItems
	instructions := decideItemsInstruction
	selected := make(map[string]bool, len(req.SelectedRefs))
	for _, ref := range req.SelectedRefs {
		selected[ref] = true
	}
	if len(selected) >= wanted {
		stage = decideStageControls
		instructions = decideTargetInstruction
	}
	labels := map[string]string{}
	for _, candidate := range candidates {
		if selected[candidate.ref] {
			continue
		}
		if candidate.role == "row" {
			continue
		}
		if itemRoles[candidate.role] == (stage == decideStageItems) {
			labels[candidate.ref] = candidate.label
		}
	}
	if len(labels) == 0 {
		return nil
	}

	start := time.Now()
	parsed, err := s.call(ctx, state, map[string]jevQuestion{
		"target": {Type: "choice", Instructions: instructions, Criteria: labels},
	})
	if err != nil {
		return err
	}
	answer, ok := parsed.Answers["target"]
	if !ok || answer.Choice == "" {
		return nil
	}
	result.Stage = stage
	result.Target = answer.Choice
	result.TargetConfidence = answer.Confidence
	result.TargetRanking = rankChoices(answer.Probabilities, labels, decideRankingSize)
	result.LatencyMs += time.Since(start).Milliseconds()
	result.CostUSD += parsed.Usage.Cost
	result.InputTokens += parsed.Usage.InputTokens
	return nil
}

func (s *JevService) refineFillTarget(ctx context.Context, state string, candidates []refCandidate, result *models.DecideResult) error {
	if result.Action != "fill" {
		return nil
	}
	labels := map[string]string{}
	for _, candidate := range candidates {
		if !nonFieldRoles[candidate.role] {
			labels[candidate.ref] = candidate.label
		}
	}
	if len(labels) == 0 || labels[result.Target] != "" {
		return nil
	}

	start := time.Now()
	parsed, err := s.call(ctx, state, map[string]jevQuestion{
		"target": {Type: "choice", Instructions: decideFieldInstruction, Criteria: labels},
	})
	if err != nil {
		return err
	}
	answer, ok := parsed.Answers["target"]
	if !ok || answer.Choice == "" {
		return nil
	}
	result.Stage = decideStageFields
	result.Target = answer.Choice
	result.TargetConfidence = answer.Confidence
	result.TargetRanking = rankChoices(answer.Probabilities, labels, decideRankingSize)
	result.LatencyMs += time.Since(start).Milliseconds()
	result.CostUSD += parsed.Usage.Cost
	result.InputTokens += parsed.Usage.InputTokens
	return nil
}

func topChoices(ranking []models.RankedChoice, n int) string {
	parts := make([]string, 0, n)
	for i, choice := range ranking {
		if i == n {
			break
		}
		label := []rune(choice.Label)
		if len(label) > 40 {
			label = append(label[:40], '…')
		}
		parts = append(parts, fmt.Sprintf("%s %.2f", string(label), choice.Probability))
	}
	return strings.Join(parts, " | ")
}

func logDecideStep(req models.DecideRequest, result models.DecideResult, labels map[string]string, stateMs int64, stateBytes int) {
	topProbability, margin := 0.0, 0.0
	if len(result.TargetRanking) > 0 {
		topProbability = result.TargetRanking[0].Probability
		margin = topProbability
		if len(result.TargetRanking) > 1 {
			margin = topProbability - result.TargetRanking[1].Probability
		}
	}
	lastAction, contextChanges, tripwires := "", 0, 0
	if req.LastInteraction != nil {
		lastAction = req.LastInteraction.Action.Type
		contextChanges = len(req.LastInteraction.ContextChanges)
		tripwires = len(req.LastInteraction.Tripwires)
	}
	global.Logger.Info("decide step",
		"goal", req.UserRequest,
		"userWords", req.UserWords,
		"page", req.Context.Title,
		"action", result.Action,
		"actionConfidence", result.Confidence,
		"target", result.Target,
		"targetLabel", labels[result.Target],
		"targetProbability", topProbability,
		"targetMargin", margin,
		"targetTop5", topChoices(result.TargetRanking, 5),
		"isActionable", result.IsActionable,
		"goalProbability", result.GoalProbability,
		"goalDone", result.GoalDone,
		"lastStepOk", result.LastStepOk,
		"multipleItems", result.MultipleItems,
		"itemCount", result.ItemCount,
		"selectedItems", len(req.SelectedRefs),
		"stage", result.Stage,
		"blocker", result.Blocker,
		"blockerConfidence", result.BlockerConfidence,
		"expected", result.Expected,
		"stuckProbability", result.StuckProbability,
		"candidates", result.CandidateCount,
		"focused", result.Focused,
		"lastAction", lastAction,
		"contextChanges", contextChanges,
		"tripwires", tripwires,
		"stateMs", stateMs,
		"stateBytes", stateBytes,
		"inputTokens", result.InputTokens,
		"costUsd", result.CostUSD,
		"jevMs", result.LatencyMs,
	)
}
