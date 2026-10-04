package ai

import "server-bui/internal/models"

const (
	decideMultipleItemsConfidence = 0.6
	decideStageItems              = "items"
	decideStageControls           = "controls"
	decideStageFields             = "fields"
	decideStageClickTarget        = "click-target"
	decideClickTargetMargin       = 0.2
	decideTargetInstruction       = "Which element ref should the chosen action target? Only meaningful if the action isn't \"done\"."
	decideItemsInstruction        = decideTargetInstruction + " When picking which items to select, only pick items whose label matches " +
		"what the user asked for, such as unread; \"the first two\" means the first two that match, not the first two on the page."
)

var itemRoles = map[string]bool{"checkbox": true, "radio": true, "option": true}

var clickableRoles = map[string]bool{
	"button": true, "link": true, "checkbox": true, "radio": true, "option": true,
	"menuitem": true, "tab": true, "row": true, "switch": true,
}

var nonFieldRoles = map[string]bool{
	"heading": true, "dialog": true, "button": true, "link": true, "checkbox": true, "radio": true,
	"option": true, "menuitem": true, "tab": true, "row": true, "switch": true,
}

const openChoiceRule = "A list, menu or picker that is still open after the previous action usually means a choice is not finished yet: typing into a search or picker field only filters it, and the matching option still has to be picked or the picker confirmed."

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
	"point":   "hover over an element without clicking it: to open a hover menu, show a tooltip, or reveal a control that only appears on hover, such as a volume slider next to a speaker icon",
	"scroll":  "scroll the page to reveal something",
	"click":   "click or activate an element",
	"fill":    "type a specific value into a form field",
	"search":  "search the web or navigate to a URL",
	"press":   "press a key on an element: Enter to submit or confirm, Escape to close, Tab to move on, an arrow key to move through a list",
	"check":   "turn a checkbox, radio button or switch on (nothing happens if it is already on)",
	"uncheck": "turn a checkbox or switch off (nothing happens if it is already off)",
	"back":    "go back to the previous page",
	"slide":   "move a slider, such as a video timeline, a volume or a price range, to a value",
	"done":    "what the user asked for already looks done on the current page, nothing left to do",
}

const decideKeyInstruction = "The next action presses a key on the chosen element. Which key?"

var jevKeyDescriptions = map[string]string{
	string(models.PressKeyEnter):      "Enter: submit, confirm or choose the highlighted item",
	string(models.PressKeyEscape):     "Escape: close a popup, menu or dialog",
	string(models.PressKeyTab):        "Tab: move to the next field",
	string(models.PressKeyArrowDown):  "ArrowDown: move down a list or menu",
	string(models.PressKeyArrowUp):    "ArrowUp: move up a list or menu",
	string(models.PressKeyArrowLeft):  "ArrowLeft: move left",
	string(models.PressKeyArrowRight): "ArrowRight: move right",
}

var goalProbabilityScale = []string{"Not satisfied at all", "Fully satisfied"}
var stuckProbabilityScale = []string{"Making real progress", "Completely stuck, no further progress possible"}

func buildDecideQuestions(refDescriptions map[string]string, lastAction, hasCandidates bool) map[string]jevQuestion {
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
				"sidebar item, or tab that looks like it leads toward it) over declining to act. " + openChoiceRule,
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
				"for example items still to select, a button still to press, or a page still to open. " +
				openChoiceRule,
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
	if lastAction {
		questions["lastStepOk"] = jevQuestion{
			Type: "noul",
			Instructions: "Look only at the previous action on its own: given what it was expected to do and what changed " +
				"on the page after it, did it have that effect? Answer this whether or not the whole request is finished yet.",
		}
	}
	if hasCandidates {
		questions["target"] = jevQuestion{
			Type:         "choice",
			Instructions: decideTargetInstruction,
			Criteria:     refDescriptions,
		}
	}
	return questions
}

func applyAnswers(answers map[string]jevAnswer, refDescriptions map[string]string, result *models.DecideResult) {
	if a, ok := answers["isActionable"]; ok {
		result.IsActionable = a.Noul
	}
	if a, ok := answers["action"]; ok {
		result.Action = models.DecideAction(a.Choice)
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
}
