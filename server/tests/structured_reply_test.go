package tests

import (
	"encoding/json"
	"testing"

	"server-bui/internal/models"
)

func TestValuesReadEitherShape(t *testing.T) {
	for _, raw := range []string{
		`{"values":{"message":"Hello Sam","guest":"Priya"}}`,
		`{"values":[{"name":"message","text":"Hello Sam"},{"name":"guest","text":"Priya"}]}`,
	} {
		var action models.TurnAction
		if err := json.Unmarshal([]byte(raw), &action); err != nil {
			t.Fatalf("%s: %v", raw, err)
		}
		if action.Values["message"] != "Hello Sam" || action.Values["guest"] != "Priya" || len(action.Values) != 2 {
			t.Errorf("%s read as %v", raw, action.Values)
		}
	}
}

func TestBlockDataReadAsObjectOrString(t *testing.T) {
	for _, raw := range []string{
		`{"kind":"component","component":"TipCallout","data":{"text":"hi"},"afterSentence":0}`,
		`{"kind":"component","component":"TipCallout","data":"{\"text\":\"hi\"}","afterSentence":0}`,
	} {
		var block models.UIBlockInstruction
		if err := json.Unmarshal([]byte(raw), &block); err != nil {
			t.Fatalf("%s: %v", raw, err)
		}
		if string(block.Data) != `{"text":"hi"}` || block.Component != "TipCallout" {
			t.Errorf("%s read as data %s", raw, block.Data)
		}
	}
	var broken models.UIBlockInstruction
	if err := json.Unmarshal([]byte(`{"kind":"component","data":"not json","afterSentence":0}`), &broken); err == nil {
		t.Error("data that is not JSON should be refused")
	}
}
