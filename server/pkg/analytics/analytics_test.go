package analytics

import (
	"context"
	"testing"

	"github.com/posthog/posthog-go"
)

type recorded struct{ sent []posthog.Capture }

func (r *recorded) Enqueue(msg posthog.Message) error {
	r.sent = append(r.sent, msg.(posthog.Capture))
	return nil
}

func (r *recorded) Close() error { return nil }

func withSink(t *testing.T) *recorded {
	t.Helper()
	sink := &recorded{}
	client, environment = sink, "test"
	t.Cleanup(func() { client, environment = nil, "" })
	return sink
}

func TestCaptureSendsTheRequestsUserWithTheEnvironment(t *testing.T) {
	sink := withSink(t)
	Capture(WithUser(context.Background(), "user_1"), "question_asked", Props{"site": "amazon.co.uk"})

	if len(sink.sent) != 1 {
		t.Fatalf("sent %d events", len(sink.sent))
	}
	got := sink.sent[0]
	if got.DistinctId != "user_1" || got.Event != "question_asked" || got.Properties["site"] != "amazon.co.uk" || got.Properties["environment"] != "test" {
		t.Fatalf("event %+v", got)
	}
}

func TestNothingIsSentWithoutAUserOrAClient(t *testing.T) {
	sink := withSink(t)
	Capture(context.Background(), "question_asked", nil)
	if len(sink.sent) != 0 {
		t.Fatalf("an event without a user went out: %+v", sink.sent)
	}
	client = nil
	CaptureFor("user_1", "question_asked", nil)
}

func TestSiteOfKeepsOnlyTheHost(t *testing.T) {
	cases := map[string]string{
		"https://www.amazon.co.uk/dp/B0?ref=abc": "amazon.co.uk",
		"https://docs.google.com/document/d/1":   "docs.google.com",
		"":                                       "",
		"chrome://extensions":                    "extensions",
	}
	for address, want := range cases {
		if got := SiteOf(address); got != want {
			t.Errorf("SiteOf(%q) = %q, want %q", address, got, want)
		}
	}
}
