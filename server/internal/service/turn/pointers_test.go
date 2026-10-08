package turn

import (
	"reflect"
	"testing"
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
