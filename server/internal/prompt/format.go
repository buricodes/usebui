package prompt

import (
	"fmt"
	"strings"

	"server-bui/internal/models"
)

func orNone(s string) string {
	if s == "" {
		return "none"
	}
	return fmt.Sprintf(`"%s"`, s)
}

func findDialogNode(node models.ContextNode) *models.ContextNode {
	if modal := findDialogWhere(node, true); modal != nil {
		return modal
	}
	return findDialogWhere(node, false)
}

func findDialogWhere(node models.ContextNode, modalOnly bool) *models.ContextNode {
	if node.Role == "dialog" && (node.Modal || !modalOnly) {
		return &node
	}
	for _, child := range node.Children {
		if found := findDialogWhere(child, modalOnly); found != nil {
			return found
		}
	}
	return nil
}

const staticTextRole = "statictext"

func describeContextNode(node models.ContextNode) string {
	if node.Role == staticTextRole {
		return fmt.Sprintf(`static text "%s"`, node.Name)
	}
	parts := []string{node.Role}
	if node.Name != "" {
		parts = append(parts, fmt.Sprintf(`"%s"`, node.Name))
	}
	if node.Selected {
		parts = append(parts, "(currently selected)")
	}
	if node.Current {
		parts = append(parts, "(current page)")
	}
	if node.Checked {
		parts = append(parts, "(checked)")
	}
	if node.Pressed {
		parts = append(parts, "(pressed)")
	}
	if node.Expanded {
		parts = append(parts, "(expanded)")
	}
	if node.Disabled {
		parts = append(parts, "(disabled)")
	}
	if node.Required {
		parts = append(parts, "(required)")
	}
	if node.Placeholder != "" {
		parts = append(parts, fmt.Sprintf(`(placeholder: "%s")`, node.Placeholder))
	}
	if node.Value != "" {
		parts = append(parts, fmt.Sprintf(`(current value: "%s")`, node.Value))
	}
	if node.Ref != "" {
		parts = append(parts, node.Ref)
	}
	return strings.Join(parts, " ")
}

func renderContextNode(node models.ContextNode, depth int, lines *[]string) {
	nextDepth := depth
	if node.Role != "root" {
		*lines = append(*lines, strings.Repeat("  ", depth)+describeContextNode(node))
		nextDepth = depth + 1
	}
	for _, child := range node.Children {
		renderContextNode(child, nextDepth, lines)
	}
}

func renderContextTree(tree models.ContextNode) string {
	var lines []string
	renderContextNode(tree, 0, &lines)
	if len(lines) == 0 {
		return "(nothing structural found on this page)"
	}
	return strings.Join(lines, "\n")
}

func FormatBrowserContext(ctx models.BrowserContext) string {
	lines := []string{
		fmt.Sprintf(`Page: "%s" (%s)`, ctx.Title, ctx.URL),
	}
	if ctx.Selection != "" {
		lines = append(lines, fmt.Sprintf(`Selected text: "%s"`, ctx.Selection))
	}
	if ctx.PrimaryContent != "" {
		lines = append(lines, fmt.Sprintf(`Primary content: "%s"`, ctx.PrimaryContent))
	}
	if ctx.FocusedElement != nil {
		label := ctx.FocusedElement.Label
		if label == "" {
			label = ctx.FocusedElement.Type
		}
		line := "Currently focused: " + label
		if ctx.FocusedElement.Value != "" {
			line += fmt.Sprintf(` (current value: "%s")`, ctx.FocusedElement.Value)
		}
		lines = append(lines, line)
	}

	if len(ctx.Media) > 0 {
		lines = append(lines, describeMedia(ctx.Media))
	}

	lines = append(lines, "Page structure (interactive elements carry a #ref you can use as the action target):")
	lines = append(lines, renderContextTree(ctx.Tree))

	dialog := findDialogNode(ctx.Tree)
	if dialog != nil && !dialog.Modal {
		lines = append(lines, fmt.Sprintf(
			`A panel titled "%s" is open beside the page, shown as the "dialog" node above. It does not block the page: the rest of the page still works, so pick targets from wherever the goal is.`,
			dialog.Name,
		))
	} else if dialog != nil {
		lines = append(lines, fmt.Sprintf(
			`A dialog titled "%s" is currently open — it's the "dialog" node above. The rest of the `+
				`page is not directly interactable while this dialog is open — prefer a target from `+
				`inside the dialog instead.`,
			dialog.Name,
		))
	}

	return strings.Join(lines, "\n")
}

func clock(seconds int) string {
	return fmt.Sprintf("%d:%02d", seconds/60, seconds%60)
}

func describeMedia(media []models.MediaSurface) string {
	parts := make([]string, 0, len(media))
	for _, m := range media {
		part := string(m.Kind)
		if m.Label != "" {
			part += fmt.Sprintf(` "%s"`, m.Label)
		}
		part += fmt.Sprintf(" covering %d%% of the viewport", m.Share)
		if m.Paused != nil && m.Time != nil {
			state := "playing"
			if *m.Paused {
				state = "paused"
			}
			part += fmt.Sprintf(", %s at %s", state, clock(*m.Time))
			if m.Duration != nil {
				part += " of " + clock(*m.Duration)
			}
		}
		parts = append(parts, part)
	}
	return "Visual media on screen (its contents are not in this snapshot): " + strings.Join(parts, "; ")
}

func FormatConversationMemory(summary string, recentTurns []models.ConversationTurn) string {
	var lines []string
	if summary != "" {
		lines = append(lines, fmt.Sprintf(`Summary of the conversation so far: %s`, summary))
	}
	if len(recentTurns) > 0 {
		lines = append(lines, "Most recent exchange(s), verbatim:")
		for _, turn := range recentTurns {
			if turn.Page != "" {
				lines = append(lines, fmt.Sprintf(`On "%s":`, turn.Page))
			}
			lines = append(lines, fmt.Sprintf(`User: "%s"`, turn.User))
			if len(turn.Did) > 0 {
				lines = append(lines, "What the user did on the page while saying it:")
				for _, did := range turn.Did {
					lines = append(lines, "  - "+did)
				}
			}
			lines = append(lines, fmt.Sprintf(`Bui: "%s"`, turn.Bui))
		}
	}
	return strings.Join(lines, "\n")
}

var gestureKindLines = map[models.GestureKind]string{
	models.GestureKindPoint:  "How: pointed at one spot.",
	models.GestureKindRegion: "How: circled an area.",
	models.GestureKindLine:   "How: drew a line, an underline, strike through or arrow; where it ends may be what it points at.",
}

var gestureSurfaceNames = map[models.GestureSurface]string{
	models.GestureSurfaceVideo:  "a video",
	models.GestureSurfaceCanvas: "a canvas drawing",
	models.GestureSurfaceImage:  "an image or graphic",
	models.GestureSurfaceEmbed:  "an embedded frame",
	models.GestureSurfaceMixed:  "partly page content and partly a video, canvas, image or embedded frame",
}

func FormatGestures(gestures []models.Gesture) string {
	if len(gestures) == 1 {
		return "The user pointed at or circled something on the page while asking their question.\n" + formatGesture(gestures[0])
	}
	blocks := []string{fmt.Sprintf("The user made %d gestures on the page while asking their question, in the order they made them.", len(gestures))}
	for i, gesture := range gestures {
		blocks = append(blocks, fmt.Sprintf("Gesture %d:\n%s", i+1, formatGesture(gesture)))
	}
	return strings.Join(blocks, "\n")
}

func formatGesture(gesture models.Gesture) string {
	var lines []string
	if line, ok := gestureKindLines[gesture.Kind]; ok {
		lines = append(lines, line)
	}
	if gesture.CircledText != "" {
		lines = append(lines, fmt.Sprintf(`Exact words inside it: "%s"`, gesture.CircledText))
	}
	if name, ok := gestureSurfaceNames[gesture.Surface]; ok {
		lines = append(lines, "Under it: mostly "+name+videoTimeNote(gesture.VideoTime)+". The page code cannot show what is drawn or playing there, so the candidates may say little about it.")
	}
	if gesture.HasPictures() {
		lines = append(lines, "Pictures of it are attached after this message: a close up and the whole screen with their stroke outlined.")
	}
	return strings.Join(append(lines, formatGestureCandidates(gesture.Candidates)...), "\n")
}

func videoTimeNote(seconds *float64) string {
	if seconds == nil {
		return ""
	}
	total := int(*seconds)
	return fmt.Sprintf(", at %d:%02d in the video", total/60, total%60)
}

func formatGestureCandidates(candidates []models.GestureCandidate) []string {
	if len(candidates) == 0 {
		return []string{"No page elements found under it."}
	}
	lines := []string{"Ranked candidates for what they're referring to, best match first:"}
	for i, cand := range candidates {
		role := cand.Role
		if role == "" {
			role = "none"
		}
		lines = append(lines, fmt.Sprintf(
			`%d. tag: %s, role: %s, text: %s, value: %s, url: %s, style: {color: "%s", background: "%s", fontSize: "%s"} (score %.2f)`,
			i+1, cand.Tag, role, orNone(cand.Text), orNone(cand.Value), orNone(cand.URL),
			cand.Style.Color, cand.Style.BackgroundColor, cand.Style.FontSize, cand.Score,
		))
	}
	return lines
}
