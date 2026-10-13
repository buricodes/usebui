package prompt

const WebAnswerPromptVersion = "v2"

var WebAnswerSystemInstruction = text("web_answer.md")

func ComposeWebAnswerMessage(question, pageTitle, site string) string {
	return "Question: " + orNone(question) + "\n" +
		"Page the user is on: " + orNone(pageTitle) + " (" + orNone(site) + ")"
}
