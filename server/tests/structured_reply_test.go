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
