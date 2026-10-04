package tests

import (
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func TestFormatConversationMemoryShowsWhatTheUserDid(t *testing.T) {
	text := prompt.FormatConversationMemory("", []models.ConversationTurn{{
		User: "I am doing something and",
		Bui:  "I think I lost you there.",
		Page: "Young People",
		Did:  []string{`went to "Dashboard"`, `went to "Calendar" (passed through)`},
	}})
	userAt := strings.Index(text, "User:")
	didAt := strings.Index(text, `- went to "Calendar" (passed through)`)
	buiAt := strings.Index(text, "Bui:")
	if userAt < 0 || didAt < userAt || buiAt < didAt {
		t.Fatalf("what the user did should sit between their words and Bui's reply:\n%s", text)
	}
}
