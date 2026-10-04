package annotation

import (
	"strings"
	"testing"
)

func boxMark(x float64) rawAnnotation {
	return rawAnnotation{Type: "box", Box: []float64{x, 10, x + 50, 60}}
}

func TestAssemblerCapsMarksAcrossSteps(t *testing.T) {
	assembler := newAssembler(1000, 800)
	marks := make([]rawAnnotation, 0, maxAnnotations+3)
	for i := 0; i < maxAnnotations+3; i++ {
		marks = append(marks, boxMark(float64(i*60)))
	}
	first := assembler.AddStep("  first  ", marks[:5])
	second := assembler.AddStep("second", marks[5:])

	if first.Index != 0 || second.Index != 1 || first.Text != "first" {
		t.Fatalf("unexpected steps: %+v %+v", first, second)
	}
	if kept := len(first.Annotations) + len(second.Annotations); kept != maxAnnotations {
		t.Errorf("kept %d marks, want the cap of %d", kept, maxAnnotations)
	}
	if assembler.Report.Received != maxAnnotations+3 || len(assembler.Report.Dropped) != 3 {
		t.Errorf("report %+v", assembler.Report)
	}
	for _, reason := range assembler.Report.Dropped {
		if !strings.Contains(reason, "over cap") {
			t.Errorf("unexpected drop reason %q", reason)
		}
	}
	if first.Annotations[0].ID != "a1" || second.Annotations[0].ID != "a6" {
		t.Errorf("ids not sequential: %s %s", first.Annotations[0].ID, second.Annotations[0].ID)
	}
}

func TestAssemblerRepairsGeometry(t *testing.T) {
	assembler := newAssembler(1000, 500)
	step := assembler.AddStep("lines", []rawAnnotation{
		{Type: "line", Points: [][]float64{{100, 100}, {101, 100}}},
		{Type: "line", Points: [][]float64{{0, 0}}},
		{Type: "text", Points: [][]float64{{10, 10}}, Text: "   "},
		{Type: "text", Points: [][]float64{{10, 10}}, Text: strings.Repeat("x", maxLabelRunes+10)},
	})
	if len(step.Annotations) != 2 {
		t.Fatalf("kept %d, want 2; dropped %v", len(step.Annotations), assembler.Report.Dropped)
	}
	line := step.Annotations[0]
	if line.Points[1].X-line.Points[0].X < minVisibleStrokePx/1000.0*modelSpace-0.001 {
		t.Errorf("short line was not lengthened: %+v", line.Points)
	}
	if got := len([]rune(step.Annotations[1].Text)); got != maxLabelRunes {
		t.Errorf("label has %d runes, want %d", got, maxLabelRunes)
	}
	if len(assembler.Report.Dropped) != 2 {
		t.Errorf("dropped %v", assembler.Report.Dropped)
	}
}
