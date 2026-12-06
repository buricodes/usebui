package setting

import (
	"os"
	"path/filepath"
	"testing"
)

func TestTheActBrainCanBeChosenFromTheEnvironment(t *testing.T) {
	path, err := filepath.Abs("../../config/config.yaml")
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("ACT_BRAIN", ActBrainAPI)
	cfg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Act.Brain != ActBrainAPI {
		t.Fatalf("brain %q, want %q", cfg.Act.Brain, ActBrainAPI)
	}
}

func TestAnUnknownActBrainStopsTheServer(t *testing.T) {
	path, _ := filepath.Abs("../../config/config.yaml")
	t.Setenv("ACT_BRAIN", "cli")
	if _, err := Load(path); err == nil {
		t.Fatal("want an error for an unknown brain")
	}
}

func TestTheConfigFileBrainStaysWithoutTheVariable(t *testing.T) {
	path, _ := filepath.Abs("../../config/config.yaml")
	t.Setenv("APP_ENV", "development")
	t.Setenv("ACT_BRAIN", "")
	os.Unsetenv("ACT_BRAIN")
	cfg, err := Load(path)
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Act.Brain != ActBrainClaudeCLI {
		t.Fatalf("brain %q, want %q", cfg.Act.Brain, ActBrainClaudeCLI)
	}
}

func TestTheLiveServerRefusesTheCLIBrain(t *testing.T) {
	path, _ := filepath.Abs("../../config/config.yaml")
	t.Setenv("APP_ENV", EnvProduction)
	t.Setenv("ACT_BRAIN", "")
	os.Unsetenv("ACT_BRAIN")
	if _, err := Load(path); err == nil {
		t.Fatal("want an error when the live server would use the CLI brain")
	}
	t.Setenv("ACT_BRAIN", ActBrainAPI)
	if _, err := Load(path); err != nil {
		t.Fatal(err)
	}
}
