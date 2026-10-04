package tests

import (
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func TestFieldValueListsTheOptions(t *testing.T) {
	message := prompt.ComposeFieldValueMessage(prompt.FieldValueInput{
		Goal:       "set the month to March",
		FieldLabel: "Month",
		FieldKind:  "select",
		Options:    []string{"January", "February", "March"},
	})
	want := `The field is a list to choose from. Its options: "January", "February", "March"`
	if !strings.HasSuffix(message, want) {
		t.Errorf("message does not end with the options:\n%s", message)
	}
	plain := prompt.ComposeFieldValueMessage(prompt.FieldValueInput{Goal: "g", FieldLabel: "Name"})
	if strings.Contains(plain, "list to choose from") {
		t.Errorf("a plain field must not mention options:\n%s", plain)
	}
}

func TestFieldValueDescribesASlider(t *testing.T) {
	message := prompt.ComposeFieldValueMessage(prompt.FieldValueInput{
		Goal:       "set the video to five minutes",
		FieldLabel: "Seek slider",
		FieldKind:  "slider",
		Range:      &models.SliderRange{Min: 0, Max: 785, Now: 12, Text: "0:12 of 13:05"},
	})
	want := `The field is a slider from 0 to 785, now at 12 ("0:12 of 13:05").`
	if !strings.HasSuffix(message, want) {
		t.Errorf("message does not end with the slider:\n%s", message)
	}
}
