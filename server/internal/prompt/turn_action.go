package prompt

import "encoding/json"

const TurnActionPromptVersion = "v62"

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
	"\n\n" + turnSection10RunningSummary +
	"\n\n" + turnSection11Output +
	"\n\n" + turnSection12Memory +
	"\n\n" + turnSection13Plan +
	"\n\n" + turnSection14Shortcuts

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

var turnSection10RunningSummary = text("turn/10_running_summary.md")

var turnSection11Output = text("turn/11_output.md")

var turnSection12Memory = text("turn/12_memory.md")

var turnSection13Plan = text("turn/13_plan.md")

var turnSection14Shortcuts = text("turn/14_shortcuts.md")

var TurnActionResponseSchema = json.RawMessage(`{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "type": {
      "type": "string",
      "enum": ["reply", "doing", "annotate", "discover", "background_task", "open", "research", "panel", "show_panel", "remember", "forget", "web"]
    },
    "goal": { "type": "string" },
    "url": { "type": "string" },
    "refs": { "type": "string" },
    "finalAction": { "type": "string", "enum": ["send", "post", "save", "delete", "invite"] },
    "mode": { "type": "string", "enum": ["demo", "quick", "quiet"] },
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
    "text": { "type": "string" },
    "summary": { "type": "string" }
  },
  "required": ["type", "text", "summary"]
}`)
