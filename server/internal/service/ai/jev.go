package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/pkg/apperr"
	"server-bui/pkg/httpx"
	"server-bui/pkg/setting"
	"server-bui/pkg/slots"
	"server-bui/pkg/utils"
)

const jevBaseURL = "https://openrouter.ai/api/v1/systemone"

const jevMaxChoices = 250

const (
	decideRankingSize   = 10
	decideMaxLabelChars = 100
	topChoiceLabelChars = 40
)

type JevService struct {
	apiKey    string
	model     string
	timeout   time.Duration
	sem       chan struct{}
	tracer    *jevTracer
	navigator *Navigator
}

func (s *JevService) WithNavigator(n *Navigator) *JevService {
	s.navigator = n
	return s
}

func NewJevService(apiKey string, cfg setting.JevSettings) *JevService {
	return &JevService{
		apiKey:  apiKey,
		model:   cfg.Model,
		timeout: time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:     make(chan struct{}, cfg.MaxConcurrent),
		tracer:  newTracerIf(cfg.Trace),
	}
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
	release, err := slots.Acquire(ctx, s.sem)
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

	resp, err := httpx.Do(timeoutCtx, httpx.Request{
		Provider: apperr.ProviderOpenRouter,
		Method:   http.MethodPost,
		URL:      jevBaseURL,
		Header:   map[string]string{"Content-Type": "application/json", "Authorization": "Bearer " + s.apiKey},
		Body:     payload,
	})
	if err != nil {
		return jevResponse{}, err
	}
	defer resp.Body.Close()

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
	return fmt.Sprintf("%s %q", node.Role, utils.Truncate(node.Name, decideMaxLabelChars))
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
	if path := jevPath(req.History); path != "" {
		sections = append(sections, path)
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

const (
	jevPathSteps     = 6
	jevPathStepChars = 160
)

func jevPath(history []string) string {
	if len(history) > jevPathSteps {
		history = history[len(history)-jevPathSteps:]
	}
	lines := make([]string, 0, len(history))
	for _, step := range history {
		if step = strings.TrimSpace(step); step == "" {
			continue
		}
		if cut := cutRunes(step, jevPathStepChars); cut != step {
			step = cut + "…"
		}
		lines = append(lines, "- "+step)
	}
	if len(lines) == 0 {
		return ""
	}
	return "Steps already taken toward this, oldest first. Never redo one that worked:\n" + strings.Join(lines, "\n")
}

func (s *JevService) DecideNextAction(ctx context.Context, req models.DecideRequest) (models.DecideResult, error) {
	stateStart := time.Now()
	state := buildDecisionState(req)
	stateMs := time.Since(stateStart).Milliseconds()

	out, err := s.decideRequest(ctx, req, state)
	if err != nil {
		return models.DecideResult{}, err
	}
	logDecideStep(req, out.result, out.labels, stateMs, len(state))
	logNavigator(out.navigator)
	s.traceDecide(req, state, out.parsed.Answers, out.labels, out.result, out.firstTarget, out.navigator)
	s.saveDecideFixture(req, state, out.questions, out.parsed, out.result)
	return out.result, nil
}

func (s *JevService) ReplayRequest(ctx context.Context, req models.DecideRequest) (models.DecideResult, error) {
	out, err := s.decideRequest(ctx, req, buildDecisionState(req))
	return out.result, err
}

func (s *JevService) decideRequest(ctx context.Context, req models.DecideRequest, state string) (decideOutcome, error) {
	candidates, focused := scopedCandidates(req)
	if s.navigator == nil {
		return s.decide(ctx, state, candidates, focused, hasLastAction(req), req.SelectedRefs)
	}
	labels := pageLabels(req)
	navigated := make(chan navigatorOutcome, 1)
	go func() { navigated <- s.navigator.decide(ctx, req, state, labels) }()
	out, err := s.decide(ctx, state, candidates, focused, hasLastAction(req), req.SelectedRefs)
	nav := <-navigated
	merged := withNavigator(out, nav, labels)
	if err != nil && merged.result.Source != models.DecideSourceNavigator {
		return merged, err
	}
	return merged, nil
}

func pageLabels(req models.DecideRequest) map[string]string {
	labels := map[string]string{}
	for _, candidate := range collectRefCandidates(req.Context.Tree, map[string]bool{}, nil) {
		labels[candidate.ref] = candidate.label
	}
	return labels
}

func withNavigator(out decideOutcome, nav navigatorOutcome, labels map[string]string) decideOutcome {
	out.navigator = &nav
	if out.labels == nil {
		out.labels = map[string]string{}
	}
	for ref, label := range labels {
		if _, ok := out.labels[ref]; !ok {
			out.labels[ref] = label
		}
	}
	if out.result.Source == "" {
		out.result.Source = models.DecideSourceJev
	}
	if nav.err != nil {
		global.Logger.Warn("navigator failed, using Jev", "error", nav.err.Error(), "navigatorMs", nav.latencyMs)
		return out
	}
	if problem := navigatorProblem(nav.answer.Next, labels); problem != "" {
		nav.err = fmt.Errorf("%s", problem)
		out.navigator = &nav
		global.Logger.Warn("navigator answer unusable, using Jev", "problem", problem)
		return out
	}
	out.result = mergeNavigator(out.result, nav.answer, labels)
	return out
}

type ReplayCandidate struct {
	Ref   string
	Label string
}

func (s *JevService) Replay(ctx context.Context, state string, candidates []ReplayCandidate, lastAction bool, selectedRefs []string) (models.DecideResult, error) {
	refs := make([]refCandidate, 0, len(candidates))
	for _, candidate := range candidates {
		role, _, _ := strings.Cut(candidate.Label, " ")
		refs = append(refs, refCandidate{ref: candidate.Ref, label: candidate.Label, role: role})
	}
	if s.navigator == nil {
		out, err := s.decide(ctx, state, refs, false, lastAction, selectedRefs)
		return out.result, err
	}
	labels := make(map[string]string, len(refs))
	for _, ref := range refs {
		labels[ref.ref] = ref.label
	}
	navigated := make(chan navigatorOutcome, 1)
	go func() {
		navigated <- s.navigator.decide(ctx, models.DecideRequest{SelectedRefs: selectedRefs}, state, labels)
	}()
	out, err := s.decide(ctx, state, refs, false, lastAction, selectedRefs)
	nav := <-navigated
	if err != nil && nav.err != nil {
		return out.result, err
	}
	return withNavigator(out, nav, labels).result, nil
}

type decideOutcome struct {
	result      models.DecideResult
	questions   map[string]jevQuestion
	parsed      jevResponse
	labels      map[string]string
	firstTarget []models.RankedChoice
	navigator   *navigatorOutcome
}

func hasLastAction(req models.DecideRequest) bool {
	return req.LastInteraction != nil && req.LastInteraction.Action.Type != ""
}

func scopedCandidates(req models.DecideRequest) ([]refCandidate, bool) {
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
	if len(candidates) > jevMaxChoices {
		global.Logger.Warn("decide target list capped", "candidates", len(candidates), "kept", jevMaxChoices)
		candidates = candidates[:jevMaxChoices]
	}
	return candidates, focused
}

const decideStepBudgetCalls = 3

func (s *JevService) decide(ctx context.Context, state string, candidates []refCandidate, focused, lastAction bool, selectedRefs []string) (decideOutcome, error) {
	refDescriptions := make(map[string]string, len(candidates))
	for _, candidate := range candidates {
		refDescriptions[candidate.ref] = candidate.label
	}
	questions := buildDecideQuestions(refDescriptions, lastAction, len(candidates) > 0)

	ctx, cancel := context.WithTimeout(ctx, decideStepBudgetCalls*s.timeout)
	defer cancel()
	start := time.Now()
	parsed, err := s.call(ctx, state, questions)
	if err != nil {
		return decideOutcome{}, err
	}

	result := models.DecideResult{
		CandidateCount: len(candidates),
		Focused:        focused,
		LatencyMs:      time.Since(start).Milliseconds(),
		CostUSD:        parsed.Usage.Cost,
		InputTokens:    parsed.Usage.InputTokens,
		LastStepOk:     -1,
	}
	applyAnswers(parsed.Answers, refDescriptions, &result)
	firstTarget := result.TargetRanking
	if err := s.refineMultiItemTarget(ctx, selectedRefs, state, candidates, &result); err != nil {
		global.Logger.Warn("decide stage refinement failed", "error", err.Error())
	}
	if err := s.refineFillTarget(ctx, state, candidates, &result); err != nil {
		global.Logger.Warn("decide field refinement failed", "error", err.Error())
	}
	if err := s.choosePressKey(ctx, state, &result); err != nil {
		global.Logger.Warn("decide key choice failed", "error", err.Error())
	}

	return decideOutcome{
		result:      result,
		questions:   questions,
		parsed:      parsed,
		labels:      refDescriptions,
		firstTarget: firstTarget,
	}, nil
}

func (s *JevService) refineMultiItemTarget(ctx context.Context, selectedRefs []string, state string, candidates []refCandidate, result *models.DecideResult) error {
	if result.MultipleItems < decideMultipleItemsConfidence || result.Action == "done" {
		return nil
	}
	wanted, err := strconv.Atoi(result.ItemCount)
	if err != nil || wanted < 1 {
		return nil
	}

	stage := decideStageItems
	instructions := decideItemsInstruction
	selected := make(map[string]bool, len(selectedRefs))
	for _, ref := range selectedRefs {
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

	return s.askTarget(ctx, state, stage, instructions, labels, result)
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
	if labels[result.Target] != "" || clickInstead(candidates, result, len(labels) == 0) {
		return nil
	}
	if len(labels) == 0 {
		return nil
	}

	return s.askTarget(ctx, state, decideStageFields, decideFieldInstruction, labels, result)
}

func clickInstead(candidates []refCandidate, result *models.DecideResult, noFields bool) bool {
	fill := result.ActionProbabilities["fill"]
	click := result.ActionProbabilities["click"]
	if !noFields && fill-click > decideClickTargetMargin {
		return false
	}
	for _, candidate := range candidates {
		if candidate.ref == result.Target && clickableRoles[candidate.role] {
			result.Action = "click"
			result.Stage = decideStageClickTarget
			return true
		}
	}
	return false
}

func (s *JevService) askTarget(ctx context.Context, state, stage, instructions string, labels map[string]string, result *models.DecideResult) error {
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
	addUsage(result, start, parsed)
	return nil
}

func (s *JevService) choosePressKey(ctx context.Context, state string, result *models.DecideResult) error {
	if result.Action != models.DecideActionPress {
		return nil
	}
	start := time.Now()
	parsed, err := s.call(ctx, state, map[string]jevQuestion{
		"key": {Type: "choice", Instructions: decideKeyInstruction, Criteria: jevKeyDescriptions},
	})
	if err != nil {
		return err
	}
	result.Key = models.PressKey(parsed.Answers["key"].Choice)
	addUsage(result, start, parsed)
	return nil
}

func addUsage(result *models.DecideResult, start time.Time, parsed jevResponse) {
	result.LatencyMs += time.Since(start).Milliseconds()
	result.CostUSD += parsed.Usage.Cost
	result.InputTokens += parsed.Usage.InputTokens
}

func topChoices(ranking []models.RankedChoice, n int) string {
	parts := make([]string, 0, n)
	for i, choice := range ranking {
		if i == n {
			break
		}
		parts = append(parts, fmt.Sprintf("%s %.2f", utils.Truncate(choice.Label, topChoiceLabelChars), choice.Probability))
	}
	return strings.Join(parts, " | ")
}

func logDecideStep(req models.DecideRequest, result models.DecideResult, labels map[string]string, stateMs int64, stateBytes int) {
	topProbability, margin := result.TargetMargin()
	lastAction, contextChanges, tripwires := "", 0, 0
	if req.LastInteraction != nil {
		lastAction = req.LastInteraction.Action.Type
		contextChanges = len(req.LastInteraction.ContextChanges)
		tripwires = len(req.LastInteraction.Tripwires)
	}
	global.Logger.Info("decide step",
		global.UserText("goal", req.UserRequest),
		global.UserText("userWords", req.UserWords),
		global.UserText("page", req.Context.Title),
		"action", result.Action,
		"actionConfidence", result.Confidence,
		"target", result.Target,
		global.UserText("targetLabel", labels[result.Target]),
		"targetProbability", topProbability,
		"targetMargin", margin,
		global.UserValue("targetTop5", topChoices(result.TargetRanking, 5)),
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
		"source", result.Source,
	)
}

func logNavigator(nav *navigatorOutcome) {
	if nav == nil || nav.err != nil {
		return
	}
	global.Logger.Info("navigator step",
		"promptVersion", prompt.NavigatorPromptVersion,
		"action", nav.answer.Next.Action,
		"target", nav.answer.Next.Target,
		"key", nav.answer.Next.Key,
		global.UserText("reason", nav.answer.Next.Reason),
		global.UserText("lastStep", nav.answer.LastStep),
		global.UserText("memory", nav.answer.Memory),
		global.UserValue("plan", strings.Join(nav.answer.Plan, " > ")),
		"navigatorMs", nav.latencyMs,
	)
}
