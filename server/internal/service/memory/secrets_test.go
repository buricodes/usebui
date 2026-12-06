package memory

import (
	"testing"

	"server-bui/internal/models"
)

func TestLooksSecret(t *testing.T) {
	cases := []struct {
		name  string
		draft models.MemoryDraft
		want  bool
	}{
		{"username", models.MemoryDraft{Title: "Twitter username", Content: "Buricodes"}, false},
		{"budget", models.MemoryDraft{Title: "Laptop budget", Content: "Under 1200 pounds"}, false},
		{"phone", models.MemoryDraft{Title: "Phone", Content: "+44 7700 900123"}, false},
		{"order number", models.MemoryDraft{Title: "Order", Content: "1234567890123"}, false},
		{"amazon order", models.MemoryDraft{Title: "Amazon order", Content: "123-4567890-1234567"}, false},
		{"isbn", models.MemoryDraft{Title: "Book", Content: "978-0-306-40615-7"}, false},
		{"tracking", models.MemoryDraft{Title: "Parcel", Content: "1Z 999 AA1 0123456784"}, false},
		{"amex", models.MemoryDraft{Title: "Card", Content: "3782 822463 10005"}, true},
		{"password", models.MemoryDraft{Title: "Wifi password", Content: "hunter2"}, true},
		{"pin in data", models.MemoryDraft{Title: "Bank", Data: map[string]string{"PIN": "4321"}}, true},
		{"card", models.MemoryDraft{Title: "My card", Content: "4111 1111 1111 1111"}, true},
		{"card in data", models.MemoryDraft{Title: "Payment", Data: map[string]string{"number": "5555-5555-5555-4444"}}, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := looksSecret(tc.draft); got != tc.want {
				t.Fatalf("looksSecret = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestWithoutSecretsKeepsTheRest(t *testing.T) {
	kept := withoutSecrets([]models.MemoryDraft{
		{Title: "Name", Content: "Bui"},
		{Title: "Password", Content: "x"},
	})
	if len(kept) != 1 || kept[0].Title != "Name" {
		t.Fatalf("kept %+v", kept)
	}
}
