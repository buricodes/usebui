package prompt

import (
	"encoding/json"

	"server-bui/internal/uicomponent"
)

const TurnActionPromptVersion = "v43"

var TurnActionSystemInstruction = turnSection0Identity +
	"\n\n" + turnSection1Inputs +
	"\n\n" + turnSection2Deciding +
	"\n\n" + turnSection3HandOffs +
	"\n\n" + turnSection4Discovery +
	"\n\n" + turnSection5Goals +
	"\n\n" + turnSection6Voice +
	"\n\n" + turnSection7Reply +
	"\n\n" + turnSection8Background +
	"\n\n" + turnSection9Panel +
	"\n\n" + turnSection10Components +
	"\n\n" + turnSection11RunningSummary +
	"\n\n" + turnSection12Output

var turnSection0Identity = text("turn/00_identity.md")

var turnSection1Inputs = text("turn/01_inputs.md")

var turnSection2Deciding = text("turn/02_deciding.md")

var turnSection3HandOffs = text("turn/03_hand_offs.md")

var turnSection4Discovery = text("turn/04_discovery.md")

var turnSection5Goals = text("turn/05_goals.md")

var turnSection6Voice = text("turn/06_voice.md")

var turnSection7Reply = text("turn/07_reply.md")

var turnSection8Background = text("turn/08_background.md")

var turnSection9Panel = text("turn/09_panel.md")

var turnSection10Components = text("turn/10_components.md")

var turnSection11RunningSummary = text("turn/11_running_summary.md")

var turnSection12Output = text("turn/12_output.md")

var TurnActionResponseSchema = buildTurnActionResponseSchema()

func buildTurnActionResponseSchema() json.RawMessage {
	componentNamesJSON, err := json.Marshal(append([]string{""}, uicomponent.Names()...))
	if err != nil {
		panic("prompt: marshaling ui component names: " + err.Error())
	}

	return json.RawMessage(`{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "type": {
      "type": "string",
      "enum": ["reply", "doing", "annotate", "discover", "background_task", "open", "research"]
    },
    "goal": { "type": "string" },
    "url": { "type": "string" },
    "refs": { "type": "string" },
    "finalAction": { "type": "string", "enum": ["send", "post", "save", "delete", "invite"] },
    "mode": { "type": "string", "enum": ["demo"] },
    "values": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": { "name": { "type": "string" }, "text": { "type": "string" } },
        "required": ["name", "text"]
      }
    },
    "answerAfter": { "type": "string" },
    "synonyms": { "type": "array", "items": { "type": "string" } },
    "task": { "type": "string", "enum": ["download_markdown"] },
    "blocks": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "kind": { "type": "string", "enum": ["component", "text"] },
          "component": { "type": "string", "enum": ` + string(componentNamesJSON) + ` },
          "data": { "type": "string" },
          "caption": { "type": "string" },
          "text": { "type": "string" },
          "afterSentence": { "type": "integer" }
        },
        "required": ["kind", "component", "data", "caption", "text", "afterSentence"]
      }
    },
    "text": { "type": "string" },
    "summary": { "type": "string" }
  },
  "required": ["type", "text", "summary"]
}`)
}
