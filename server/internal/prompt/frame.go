package prompt

import "fmt"

const FramePromptVersion = "v6"

var FrameReaderInstruction = text("frame_reader.md")

func ComposeFrameReaderPrompt(question string, imageWidth, imageHeight int) string {
	return fmt.Sprintf("Screenshot size: %d x %d pixels.\n\nUser's question: %s", imageWidth, imageHeight, question)
}
