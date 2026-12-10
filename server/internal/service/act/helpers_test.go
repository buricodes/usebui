package act

import (
	"context"
	"errors"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

type fakeHelpers struct {
	started []models.AgentStartRequest
	told    []string
	stopped []string
	fail    bool
}

func (f *fakeHelpers) StartHelper(_ context.Context, _ int64, req models.AgentStartRequest) (string, error) {
	if f.fail {
		return "", errors.New("three helpers are already working")
	}
	f.started = append(f.started, req)
	return "a1", nil
}

func (f *fakeHelpers) TellHelper(_ context.Context, _ int64, id, text string) error {
	f.told = append(f.told, id+":"+text)
	return nil
}

func (f *fakeHelpers) StopHelper(_ context.Context, _ int64, id string) error {
	f.stopped = append(f.stopped, id)
	return nil
}

func (f *fakeHelpers) Helpers(int64) []prompt.HelperBrief {
	return []prompt.HelperBrief{{ID: "a1"}}
}

func TestHelperLinesStartAndTellHelpers(t *testing.T) {
	fake := &fakeHelpers{}
	actions := helperActions{helpers: fake, userID: 7, page: "Shop (https://shop.test/)"}
	step, ok := actions.step(line(t, `{"helper":{"task":"compare desks","label":"Desks"}}`))
	if !ok || step.Kind != models.ActKindHelper || step.Value != "a1" || step.Text != "Desks" {
		t.Fatalf("start step %+v", step)
	}
	if fake.started[0].Page != "Shop (https://shop.test/)" || fake.started[0].Task != "compare desks" {
		t.Fatalf("started %+v", fake.started)
	}
	step, ok = actions.step(line(t, `{"tell":{"helper":"a1","text":"under £300"}}`))
	if !ok || step.Kind != models.ActKindTell || step.Value != "a1" || fake.told[0] != "a1:under £300" {
		t.Fatalf("tell step %+v told %v", step, fake.told)
	}
	if _, ok := actions.step(line(t, `{"say":"hi"}`)); ok {
		t.Fatal("a say line is not a helper line")
	}
}

func TestAHelperThatCannotStartSaysWhy(t *testing.T) {
	actions := helperActions{helpers: &fakeHelpers{fail: true}, userID: 7}
	step, _ := actions.step(line(t, `{"helper":{"task":"compare desks","label":"Desks"}}`))
	if step.Value != "" || step.Text != "not started: three helpers are already working" {
		t.Fatalf("step %+v", step)
	}
}

func TestStopLineStopsTheHelper(t *testing.T) {
	fake := &fakeHelpers{}
	actions := helperActions{helpers: fake, userID: 7}
	step, ok := actions.step(line(t, `{"stop":{"helper":"a1"}}`))
	if !ok || step.Kind != models.ActKindStopHelper || step.Value != "a1" || len(fake.stopped) != 1 {
		t.Fatalf("stop step %+v, stopped %v", step, fake.stopped)
	}
}
