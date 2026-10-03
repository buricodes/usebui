package prompt

import (
	"fmt"
	"strings"
)

const LocatePromptVersion = "v1"

var locateSystemInstruction = text("locate.md")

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
	return strings.NewReplacer("WIDTH", fmt.Sprint(width), "HEIGHT", fmt.Sprint(height)).Replace(locateSystemInstruction)
}
