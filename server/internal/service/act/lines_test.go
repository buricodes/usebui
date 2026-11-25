package act

import (
	"math/rand"
	"reflect"
	"testing"

	"server-bui/internal/models"
)

func feedInChunks(reply string, seed int64) []models.ActStep {
	var steps []models.ActStep
	parser := newLineParser(func(object fields) {
		if step, ok := stepFrom(object, view{width: 800, height: 500}); ok {
			steps = append(steps, step)
		}
	})
	random := rand.New(rand.NewSource(seed))
	for len(reply) > 0 {
		size := min(1+random.Intn(7), len(reply))
		parser.Write(reply[:size])
		reply = reply[size:]
	}
	parser.Flush()
	return steps
}

func TestParserStreamsStepsFromChunks(t *testing.T) {
	cases := []struct {
		name  string
		reply string
		want  []models.ActStep
	}{
		{
			name:  "plain lines",
			reply: "{\"say\":\"On it.\"}\n{\"fill\":\"#7\",\"text\":\"invoices\"}\n{\"press\":\"Enter\",\"ref\":\"#7\"}\n{\"next\":\"check results\"}\n",
			want: []models.ActStep{
				{Kind: models.ActKindSay, Text: "On it."},
				{Kind: models.ActKindFill, Ref: "#7", Value: "invoices"},
				{Kind: models.ActKindPress, Key: "Enter", Ref: "#7"},
				{Kind: models.ActKindNext, Text: "check results"},
			},
		},
		{
			name:  "fences and junk",
			reply: "Sure thing:\n```json\n{\"say\":\"Here.\"}\n- {\"click\":\"12\",\"label\":\"Compose\"}\n```\n",
			want: []models.ActStep{
				{Kind: models.ActKindSay, Text: "Here."},
				{Kind: models.ActKindClick, Ref: "#12", Text: "Compose"},
			},
		},
		{
			name:  "final line without newline",
			reply: "{\"say\":\"Done.\"}\n{\"done\":\"searched\"}",
			want: []models.ActStep{
				{Kind: models.ActKindSay, Text: "Done."},
				{Kind: models.ActKindDone, Text: "searched"},
			},
		},
		{
			name:  "unknown keys, broken json and invalid refs are skipped",
			reply: "{\"think\":\"hmm\"}\n{\"say\":\"Hi\"\n{\"click\":\"Compose\"}\n[1,2]\n{\"point\":3,\"label\":\"Search\"}\n",
			want: []models.ActStep{
				{Kind: models.ActKindPoint, Ref: "#3", Text: "Search"},
			},
		},
		{
			name:  "new actions mixed with refs and coordinates",
			reply: "{\"say\":\"Sliding it.\"}\n{\"drag\":\"#12\",\"to\":[560,240]}\n{\"click\":[412.5,300]}\n{\"press\":\"cmd+shift+k\"}\n{\"back\":true}\n",
			want: []models.ActStep{
				{Kind: models.ActKindSay, Text: "Sliding it."},
				{Kind: models.ActKindDrag, Ref: "#12", ToX: 560, ToY: 240},
				{Kind: models.ActKindClick, X: 412.5, Y: 300},
				{Kind: models.ActKindPress, Key: "Meta+Shift+K"},
				{Kind: models.ActKindBack},
			},
		},
		{
			name:  "two objects on one line",
			reply: "{\"say\":\"Hi\"} {\"scroll\":\"down\"}\n",
			want: []models.ActStep{
				{Kind: models.ActKindSay, Text: "Hi"},
				{Kind: models.ActKindScroll, Dy: scrollStepPx},
			},
		},
	}
	for _, c := range cases {
		for seed := int64(0); seed < 20; seed++ {
			if got := feedInChunks(c.reply, seed); !reflect.DeepEqual(got, c.want) {
				t.Fatalf("%s (seed %d):\n got %+v\nwant %+v", c.name, seed, got, c.want)
			}
		}
	}
}
