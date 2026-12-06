package prompt

import (
	"os"
	"path/filepath"
	"testing"
)

func TestPromptTextIsUnchanged(t *testing.T) {
	prompts := map[string]string{
		"annotate_opener":    AnnotateOpenerInstruction,
		"annotate_reader":    AnnotateReaderInstruction,
		"annotate_verify":    AnnotateVerifyInstruction,
		"annotate_explainer": AnnotateExplainerInstruction,
		"frame_reader":       FrameReaderInstruction,
		"panel":              PanelSystemInstruction,
		"memory_writer":      MemoryWriterInstruction,
		"act":                ActSystemInstruction,
		"agent":              AgentSystemInstruction,
		"researcher":         ResearcherSystemInstruction,
	}
	for name, text := range prompts {
		path := filepath.Join("testdata", "prompts", name+".txt")
		if os.Getenv("UPDATE_GOLDEN") == "1" {
			if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
				t.Fatal(err)
			}
			continue
		}
		want, err := os.ReadFile(path)
		if err != nil {
			t.Fatalf("missing golden %s: %v", path, err)
		}
		if string(want) != text {
			t.Errorf("%s prompt text changed", name)
		}
	}
}
