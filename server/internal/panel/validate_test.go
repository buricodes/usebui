package panel

import (
	"encoding/json"
	"strings"
	"testing"

	"server-bui/internal/models"
)

func testMaterial() Material {
	return NewMaterial(models.PageRead{
		URL: "https://shop.test/list",
		Images: []models.PageImage{
			{Src: "https://cdn.test/a.jpg", Link: "https://shop.test/a"},
			{Src: "https://cdn.test/b.jpg"},
		},
	})
}

func mustCheck(t *testing.T, line string) map[string]any {
	t.Helper()
	normalized, _, err := Check(line, testMaterial())
	if err != nil {
		t.Fatalf("check failed: %v", err)
	}
	var out map[string]any
	if err := json.Unmarshal(normalized, &out); err != nil {
		t.Fatal(err)
	}
	return out
}

func TestItemsResolveImageIDsAndLinks(t *testing.T) {
	out := mustCheck(t, `{"kind":"items","items":[{"title":"A","image":"img1"},{"title":"B","image":"img9","url":"https://made.up/x"}]}`)
	items := out["items"].([]any)
	first := items[0].(map[string]any)
	if first["image"] != "https://cdn.test/a.jpg" || first["url"] != "https://shop.test/a" {
		t.Fatalf("first item not resolved: %v", first)
	}
	second := items[1].(map[string]any)
	if _, has := second["image"]; has {
		t.Fatalf("unknown image id kept: %v", second)
	}
	if _, has := second["url"]; has {
		t.Fatalf("invented link kept: %v", second)
	}
}

func TestGalleryDropsUnknownImages(t *testing.T) {
	out := mustCheck(t, `{"kind":"gallery","images":[{"src":"img2"},{"src":"https://made.up/y.jpg"}]}`)
	if len(out["images"].([]any)) != 1 {
		t.Fatalf("got %v", out)
	}
}

func TestTableRowsFitTheColumns(t *testing.T) {
	out := mustCheck(t, `{"kind":"table","columns":["A","B"],"rows":[["1"],["1","2","3"]]}`)
	rows := out["rows"].([]any)
	if len(rows[0].([]any)) != 2 || len(rows[1].([]any)) != 2 {
		t.Fatalf("rows not fitted: %v", rows)
	}
}

func TestRejectsBrokenParts(t *testing.T) {
	cases := map[string]string{
		"unknown kind":         `{"kind":"carousel"}`,
		"unknown field":        `{"kind":"heading","text":"Hi","size":3}`,
		"chart length":         `{"kind":"chart","chart":"bar","title":"T","labels":["a","b"],"series":[{"name":"s","values":[1]}]}`,
		"bad tone":             `{"kind":"callout","tone":"loud","text":"x"}`,
		"one option":           `{"kind":"choices","question":"Q","options":["only"]}`,
		"percent over 100":     `{"kind":"metric","label":"L","value":"1","progressPercent":140}`,
		"empty paragraph":      `{"kind":"paragraph","text":"  "}`,
		"gallery all invented": `{"kind":"gallery","images":[{"src":"https://made.up/z.jpg"}]}`,
		"not json":             `here is your summary`,
	}
	for name, line := range cases {
		if _, _, err := Check(line, testMaterial()); err == nil {
			t.Errorf("%s: expected an error", name)
		} else if strings.TrimSpace(err.Error()) == "" {
			t.Errorf("%s: empty error", name)
		}
	}
}

func TestItemsSpreadSharedFactLabels(t *testing.T) {
	out := mustCheck(t, `{"kind":"items","facts":["Price","Weight"],"items":[{"title":"A","values":["£1","1 kg"]},{"title":"B","values":["£2",""]}]}`)
	if _, has := out["facts"]; has {
		t.Fatalf("labels leaked: %v", out)
	}
	items := out["items"].([]any)
	first := items[0].(map[string]any)["facts"].([]any)
	second := items[1].(map[string]any)["facts"].([]any)
	if len(first) != 2 || first[1].(map[string]any)["label"] != "Weight" || len(second) != 1 {
		t.Fatalf("facts not spread: %v", items)
	}
	if _, _, err := Check(`{"kind":"items","facts":["Price"],"items":[{"title":"A","values":["£1","x"]}]}`, testMaterial()); err == nil {
		t.Fatal("accepted more values than labels")
	}
}

func TestCiteTagsAreStripped(t *testing.T) {
	out := mustCheck(t, `{"kind":"paragraph","text":"<cite index=\"2-2,6-4\">Scotland offers £7,500</cite>, plus a loan."}`)
	if out["text"] != "Scotland offers £7,500, plus a loan." {
		t.Fatalf("tags left: %v", out["text"])
	}
}
