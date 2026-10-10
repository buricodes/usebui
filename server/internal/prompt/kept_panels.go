package prompt

import (
	"fmt"
	"strings"

	"server-bui/internal/models"
)

func FormatKeptPanels(panels []models.KeptPanel) string {
	lines := []string{"Panels you made for the user, newest first (for show_panel, see §9.3):"}
	for _, panel := range panels {
		where := ""
		if panel.Page != "" {
			where = fmt.Sprintf(" on %q", panel.Page)
		}
		lines = append(lines, fmt.Sprintf("%s: %q, %s%s", panel.Ref, panel.Goal, panel.Ago, where))
		for _, part := range panel.Parts {
			lines = append(lines, fmt.Sprintf("  %s %s: %s", part.Ref, part.Kind, part.Label))
		}
	}
	return strings.Join(lines, "\n")
}
