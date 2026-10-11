package turn

import (
	"reflect"
	"testing"

	"server-bui/internal/models"
)

func TestSplitPointers(t *testing.T) {
	text, refs := splitPointers("It started around three and a half thousand [#412], then crept up [#413, #415].")
	if text != "It started around three and a half thousand, then crept up." {
		t.Fatalf("spoken text %q", text)
	}
	if !reflect.DeepEqual(refs, []string{"#412", "#413", "#415"}) {
		t.Fatalf("refs %v", refs)
	}
	plain, none := splitPointers("No pointers here [like this].")
	if plain != "No pointers here [like this]." || none != nil {
		t.Fatalf("got %q %v", plain, none)
	}
}

func TestSplitShortcuts(t *testing.T) {
	text, keys := splitShortcuts("Press Command and Control together [keys:talk], and tap Space twice for the panel [keys:panel].")
	if text != "Press Command and Control together, and tap Space twice for the panel." {
		t.Fatalf("spoken text %q", text)
	}
	if !reflect.DeepEqual(keys, []models.Shortcut{models.ShortcutTalk, models.ShortcutPanel}) {
		t.Fatalf("keys %v", keys)
	}
	plain, none := splitShortcuts("No such shortcut [keys:fly].")
	if plain != "No such shortcut [keys:fly]." || none != nil {
		t.Fatalf("got %q %v", plain, none)
	}
}
