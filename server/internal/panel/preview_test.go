package panel

import (
	"strings"
	"testing"
)

func material() Material {
	return testMaterial()
}

func TestPreviewShowsTextSoFar(t *testing.T) {
	out, ok := Preview(`{"kind":"paragraph","lead":true,"text":"The Aero 14 is the light`, material())
	if !ok || !strings.Contains(string(out), `"text":"The Aero 14 is the light"`) {
		t.Fatalf("got %s %v", out, ok)
	}
}

func TestPreviewItemsResolveImagesAndSpreadFacts(t *testing.T) {
	out, ok := Preview(`{"kind":"items","facts":["Price","Weight"],"items":[{"title":"Aero","image":"img1","values":["£1,149","1.09"]},{"title":"Made up","image":"img9","url":"https://made.up"}`, material())
	text := string(out)
	if !ok || strings.Contains(text, "img") && !strings.Contains(text, "cdn.test/a.jpg") || strings.Contains(text, "values") || strings.Contains(text, "made.up") {
		t.Fatalf("leaked or unresolved: %s", text)
	}
	if !strings.Contains(text, `"label":"Weight","value":"1.09"`) {
		t.Fatalf("facts not spread: %s", text)
	}
}

func TestPreviewSkipsKindsThatMustBeComplete(t *testing.T) {
	for _, pending := range []string{
		`{"kind":"chart","chart":"bar","labels":["A"`,
		`{"kind":"gallery","images":[{"src":"img1"`,
		`{"kind":"table","from":{"table":"t1"`,
		`{"kind":"choices","question":"Which`,
		`{"kin`,
	} {
		if _, ok := Preview(pending, material()); ok {
			t.Errorf("previewed %s", pending)
		}
	}
	if kind, ok := PendingKind(`{"kind":"chart","chart":"b`); !ok || kind != "chart" {
		t.Errorf("kind not read early: %v %v", kind, ok)
	}
}

func TestPreviewHidesHalfWrittenCitation(t *testing.T) {
	out, ok := Preview(`{"kind":"paragraph","text":"See the guide [s1`, material())
	if !ok || strings.Contains(string(out), "[s") {
		t.Fatalf("half citation shown: %s", out)
	}
}

func TestPreviewWaitsForTheFieldsAViewNeeds(t *testing.T) {
	for _, pending := range []string{
		`{"kind":"paragraph","lead":true`,
		`{"kind":"list","items":[`,
		`{"kind":"points","items":[{"label":"Why"`,
		`{"kind":"callout","text":"Careful`,
		`{"kind":"table","columns":["A"],"rows":[`,
	} {
		if out, ok := Preview(pending, material()); ok {
			t.Errorf("previewed %s as %s", pending, out)
		}
	}
	out, ok := Preview(`{"kind":"points","items":[{"label":"A","text":"one"},{"label":"B"`, material())
	if !ok || strings.Contains(string(out), `"B"`) {
		t.Fatalf("unfinished entry kept: %s", out)
	}
}
