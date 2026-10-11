package prompt

import (
	"testing"

	"server-bui/internal/models"
)

func TestFormatDevice(t *testing.T) {
	cases := []struct {
		device models.Device
		want   string
	}{
		{models.DeviceMac, "The user's device (§14): a Mac.\n\n"},
		{models.DeviceWindows, "The user's device (§14): Windows.\n\n"},
		{"", ""},
		{"amiga", ""},
	}
	for _, tc := range cases {
		if got := FormatDevice(tc.device); got != tc.want {
			t.Fatalf("FormatDevice(%q) = %q, want %q", tc.device, got, tc.want)
		}
	}
}
