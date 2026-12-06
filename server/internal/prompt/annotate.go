package prompt

import (
	"fmt"
	"strings"
)

const AnnotatePromptVersion = "v39"

var annotateVoice = text("annotate/voice.md")

var AnnotateOpenerInstruction = text("annotate/opener.md", "annotateVoice", annotateVoice)

var AnnotateReaderInstruction = text("annotate/reader.md")

var AnnotateVerifyInstruction = text("annotate/verify.md")

var AnnotateExplainerInstruction = text("annotate/explainer.md", "annotateVoice", annotateVoice)

type AnnotateRegion struct {
	ID     string
	Label  string
	Kind   string
	Detail string
	W, H   int
}

func ComposeAnnotateOpenerPrompt(question, pageContext string) string {
	return fmt.Sprintf("Page snapshot:\n%s\n\nUser's question: %s", orNotAvailable(pageContext), question)
}

func ComposeAnnotateReaderPrompt(question string, imageWidth, imageHeight int) string {
	return fmt.Sprintf("Screenshot size: %d x %d pixels.\n\nUser's question: %s", imageWidth, imageHeight, question)
}

func ComposeAnnotateVerifyPrompt(regions []AnnotateRegion, imageWidth, imageHeight int) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Screenshot size: %d x %d pixels.\n\nNumbered boxes:\n", imageWidth, imageHeight)
	for i, r := range regions {
		fmt.Fprintf(&b, "%d = %s: %s\n", i+1, r.ID, r.Label)
	}
	return b.String()
}

func ComposeAnnotateExplainerPrompt(question, pageContext, alreadySaid string, regions []AnnotateRegion, frames []string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Page snapshot:\n%s\n\nAlready said: %q\n\nRegions on screen:\n", orNotAvailable(pageContext), alreadySaid)
	if len(regions) == 0 {
		b.WriteString("(none found)\n")
	}
	for _, r := range regions {
		kind := r.Kind
		if r.Detail != "" {
			kind += ", " + r.Detail
		}
		fmt.Fprintf(&b, "- %s: %s (%s, %dx%d px)\n", r.ID, r.Label, kind, r.W, r.H)
	}
	if len(frames) > 0 {
		b.WriteString("\nFrames:\n")
		for _, f := range frames {
			b.WriteString(f + "\n")
		}
	} else {
		b.WriteString("\nFrames: none. No chart on this screen has a readable scale, so nothing can be drawn in chart units on what is shown. A chart that is shown without numbers cannot have an exact trend line: say so and point at its data. To chart numbers you can read, such as a table's, sketch the chart from scratch instead.\n")
	}
	fmt.Fprintf(&b, "\nUser's question: %s", question)
	return b.String()
}

func orNotAvailable(s string) string {
	if strings.TrimSpace(s) == "" {
		return "(not available)"
	}
	return s
}
