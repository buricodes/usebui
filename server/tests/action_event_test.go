package tests

import (
	"encoding/json"
	"testing"

	"server-bui/internal/models"
)

func TestActionEventJSONIsUnchanged(t *testing.T) {
	cases := []struct {
		event models.ActionEvent
		want  string
	}{
		{
			event: models.ActionEvent{TurnAction: models.TurnAction{Type: "doing", Text: "On it", Goal: "Reply to Sam", Synonyms: []string{"a"}, Values: map[string]string{"body": "hi"}, FinalAction: "send", Mode: "demo"}},
			want:  `{"type":"doing","text":"On it","goal":"Reply to Sam","synonyms":["a"],"values":{"body":"hi"},"finalAction":"send","mode":"demo"}`,
		},
		{
			event: models.ActionEvent{TurnAction: models.TurnAction{Type: "doing", Goal: "Open the latest email", AnswerAfter: "read the email out loud"}},
			want:  `{"type":"doing","goal":"Open the latest email","answerAfter":"read the email out loud"}`,
		},
		{
			event: models.ActionEvent{TurnAction: models.TurnAction{Type: "background_task"}, AgentName: "Wren", JobID: 7, TaskType: "download_markdown"},
			want:  `{"type":"background_task","agentName":"Wren","jobId":7,"taskType":"download_markdown"}`,
		},
	}
	for _, tc := range cases {
		got, err := json.Marshal(tc.event)
		if err != nil || string(got) != tc.want {
			t.Errorf("got %s (%v), want %s", got, err, tc.want)
		}
	}
}
