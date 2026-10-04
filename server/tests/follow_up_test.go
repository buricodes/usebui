package tests

import (
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func TestFollowUpTurnEndsWithTheQuestion(t *testing.T) {
	ctx := models.BrowserContext{URL: "https://mail.example.com", Title: "Inbox"}
	followUp := &models.TaskFollowUp{Question: "read the email out loud"}

	message, _ := prompt.ComposeActionPrompt("", ctx, "", nil, nil, nil, models.SpokenActivity{}, nil, nil, followUp, false)
	if !strings.HasSuffix(message, prompt.FormatTaskFollowUp(*followUp)) {
		t.Errorf("follow-up turn does not end with the question:\n%s", message)
	}
	if !strings.Contains(prompt.FormatTaskFollowUp(*followUp), `"read the email out loud"`) {
		t.Errorf("question missing from %q", prompt.FormatTaskFollowUp(*followUp))
	}

	proactive, _ := prompt.ComposeActionPrompt("", ctx, "", nil, nil, nil, models.SpokenActivity{}, nil, nil, nil, false)
	if !strings.HasSuffix(proactive, "react to that.") {
		t.Errorf("plain proactive turn lost its trailer:\n%s", proactive)
	}

	spoken, _ := prompt.ComposeActionPrompt("open it", ctx, "", nil, nil, nil, models.SpokenActivity{}, nil, nil, followUp, false)
	if !strings.HasSuffix(spoken, "User message: open it") {
		t.Errorf("a spoken turn must keep the user's message last:\n%s", spoken)
	}
}
