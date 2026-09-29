package prompt

import (
	"fmt"
	"strings"
)

const LocatePromptVersion = "v1"

const LocateSystemInstruction = `You look at a screenshot of a web page and find the one element Bui should act on next to carry out the user's request.

Reply with JSON only, one object:
{"found": true, "x": 412, "y": 238, "action": "click", "label": "Subject field"}

- "x" and "y" are the pixel coordinates of the centre of that element in the screenshot, which is WIDTH by HEIGHT pixels.
- "action" is "click" for buttons, links, tabs, rows and anything that opens or selects, and "type" for a text field or text area the next step types into.
- "label" is a few words saying what the element is, as the user would name it.
- Pick the very next step only, based on what is on screen now and the steps already taken.
- If the next step is not visible on this screen, reply {"found": false}.
- Never pick a pay, buy, checkout, delete account, password or log out control.`

type LocateInput struct {
	UserWords string
	Goal      string
	Steps     []string
	Width     int
	Height    int
}

func ComposeLocateMessage(in LocateInput) string {
	lines := []string{}
	if in.UserWords != "" {
		lines = append(lines, fmt.Sprintf("What the user asked for, in their own words: %q", in.UserWords))
	}
	lines = append(lines, "Bui's reading of the request: "+in.Goal)
	if len(in.Steps) > 0 {
		lines = append(lines, "Steps already taken: "+strings.Join(in.Steps, "; "))
	}
	lines = append(lines, fmt.Sprintf("The screenshot is %d by %d pixels.", in.Width, in.Height))
	return strings.Join(lines, "\n")
}

func LocateSystem(width, height int) string {
	return strings.NewReplacer("WIDTH", fmt.Sprint(width), "HEIGHT", fmt.Sprint(height)).Replace(LocateSystemInstruction)
}
