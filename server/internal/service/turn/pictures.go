package turn

import (
	"fmt"

	"server-bui/internal/models"
	"server-bui/internal/service/anthropic"
)

func gesturePictures(gestures []models.Gesture) []anthropic.ContentBlock {
	var blocks []anthropic.ContentBlock
	for i, gesture := range gestures {
		if !gesture.HasPictures() {
			continue
		}
		blocks = append(blocks,
			anthropic.Text(fmt.Sprintf("Gesture %d, close up of what they marked, their stroke hidden:", i+1)),
			anthropic.Base64Image("image/jpeg", gesture.CloseUp),
			anthropic.Text(fmt.Sprintf("Gesture %d, the whole screen with their stroke outlined in magenta:", i+1)),
			anthropic.Base64Image("image/jpeg", gesture.Overview),
		)
	}
	return blocks
}
