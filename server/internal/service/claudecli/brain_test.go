package claudecli

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"
	"time"

	"server-bui/global"
	"server-bui/pkg/apperr"
)

var failureCases = []struct {
	name     string
	partial  string
	finished bool
	failed   string
	runErr   error
	wantFail bool
}{
	{name: "a finished reply", partial: "{\"say\":\"hi\"}", finished: true},
	{name: "a finished reply then a killed process", partial: "{\"say\":\"hi\"}", finished: true, runErr: errors.New("signal: killed")},
	{name: "a crash part way through a reply", partial: "{\"say\":\"hi\"}", runErr: errors.New("exit status 1"), wantFail: true},
	{name: "no reply at all", wantFail: true},
	{name: "an error result", finished: true, failed: "rate limited", wantFail: true},
}

func TestFailureOnlyPassesFinishedReplies(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	for _, tc := range failureCases {
		reader := newOutputReader(time.Now(), func(string) {})
		reader.text.WriteString(tc.partial)
		reader.finished = tc.finished
		reader.failure = tc.failed
		err := failure(context.Background(), reader, "", tc.runErr)
		if tc.wantFail != errors.Is(err, apperr.ErrUnavailable) {
			t.Errorf("%s: got %v, want failure %v", tc.name, err, tc.wantFail)
		}
	}
}
