package tests

import (
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func TestFormatPendingReply(t *testing.T) {
	cases := []struct {
		name  string
		reply models.PendingReply
		want  string
	}{
		{
			name:  "with page title",
			reply: models.PendingReply{UnspokenText: "and the second chart shows March.", PageTitle: "Billing, March"},
			want:  "Left unsaid before the navigation: \"and the second chart shows March.\"\nThe reply was about: \"Billing, March\"",
		},
		{
			name:  "without page title",
			reply: models.PendingReply{UnspokenText: "one more thing."},
			want:  "Left unsaid before the navigation: \"one more thing.\"\nThe reply was about: none",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := prompt.FormatPendingReply(tc.reply); got != tc.want {
				t.Errorf("got %q, want %q", got, tc.want)
			}
		})
	}
}
