package panel

import "testing"

func TestPlainDashes(t *testing.T) {
	cases := map[string]string{
		`{"text":"09:40–10:15 on Tue"}`:          `{"text":"09:40 to 10:15 on Tue"}`,
		`{"text":"lighter—it's 1.09 kg"}`:        `{"text":"lighter, it's 1.09 kg"}`,
		`{"text":"mid-August and checkout-api"}`: `{"text":"mid-August and checkout-api"}`,
	}
	for in, want := range cases {
		if got := string(plainDashes([]byte(in))); got != want {
			t.Errorf("plainDashes(%s) = %s, want %s", in, got, want)
		}
	}
}
