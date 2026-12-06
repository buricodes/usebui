package dodo

import (
	"testing"

	"github.com/dodopayments/dodopayments-go"
)

func TestCheckFullPrice(t *testing.T) {
	cases := []struct {
		name  string
		price dodopayments.Price
		ok    bool
	}{
		{"full price", dodopayments.Price{}, true},
		{"purchasing power parity", dodopayments.Price{PurchasingPowerParity: true}, false},
		{"discount", dodopayments.Price{Discount: 20}, false},
		{"free trial", dodopayments.Price{TrialPeriodDays: 7}, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if err := checkFullPrice(tc.price); (err == nil) != tc.ok {
				t.Fatalf("checkFullPrice ok %v, want %v (err %v)", err == nil, tc.ok, err)
			}
		})
	}
}
