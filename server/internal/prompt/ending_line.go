package prompt

const EndingLinePromptVersion = "v2"

var EndingLineSystemInstruction = text("ending_line.md")

func ComposeEndingLineMessage(userWords, howItEnded, pageTitle string) string {
	return "What the user asked for: " + orNone(userWords) + "\n" +
		"How the task ended: " + orNone(howItEnded) + "\n" +
		"Page it ended on: " + orNone(pageTitle)
}
