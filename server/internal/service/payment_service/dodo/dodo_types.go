package dodo

import (
	"encoding/json"
	"time"
)

type DodoWebhookEnvelope struct {
	BusinessID string          `json:"business_id"`
	Type       string          `json:"type"`
	Timestamp  string          `json:"timestamp"`
	Data       json.RawMessage `json:"data"`
}
type DodoCustomer struct {
	CustomerID    string `json:"customer_id"`
	CustomerEmail string `json:"email"`
	CustomerName  string `json:"name"`
}

type DodoBillingAddress struct {
	Country string `json:"country"`
	State   string `json:"state"`
	City    string `json:"city"`
	Street  string `json:"street"`
	ZipCode string `json:"zip_code"`
}

type DodoSubscriptionAddon struct {
	AddonID  string `json:"addon_id"`
	Quantity int    `json:"quantity"`
}

type DodoSubscriptionData struct {
	PayloadType    string             `json:"payload_type"`
	SubscriptionID string             `json:"subscription_id"`
	Customer       DodoCustomer       `json:"customer"`
	Billing        DodoBillingAddress `json:"billing"`
	ProductID      string             `json:"product_id"`
	Quantity       int64              `json:"quantity"`

	Status string `json:"status"`

	Currency              string `json:"currency"`
	RecurringPreTaxAmount int64  `json:"recurring_pre_tax_amount"`
	TaxInclusive          bool   `json:"tax_inclusive"`

	PaymentFrequencyInterval   string `json:"payment_frequency_interval"`
	PaymentFrequencyCount      int    `json:"payment_frequency_count"`
	SubscriptionPeriodInterval string `json:"subscription_period_interval"`
	SubscriptionPeriodCount    int    `json:"subscription_period_count"`
	TrialPeriodDays            int    `json:"trial_period_days"`
	OnDemand                   bool   `json:"on_demand"`

	CreatedAt           time.Time  `json:"created_at"`
	NextBillingDate     *time.Time `json:"next_billing_date,omitempty"`
	PreviousBillingDate *time.Time `json:"previous_billing_date,omitempty"`
	ExpiresAt           *time.Time `json:"expires_at,omitempty"`

	CancelAtNextBillingDate bool       `json:"cancel_at_next_billing_date"`
	CancelledAt             *time.Time `json:"cancelled_at,omitempty"`
	CancellationFeedback    *string    `json:"cancellation_feedback,omitempty"`
	CancellationComment     *string    `json:"cancellation_comment,omitempty"`

	DiscountID              *string `json:"discount_id,omitempty"`
	DiscountCyclesRemaining *int    `json:"discount_cycles_remaining,omitempty"`
	PaymentMethodID         *string `json:"payment_method_id,omitempty"`
	TaxID                   *string `json:"tax_id,omitempty"`

	Addons   []DodoSubscriptionAddon `json:"addons,omitempty"`
	Metadata map[string]string       `json:"metadata,omitempty"`

	CreditEntitlementCart json.RawMessage `json:"credit_entitlement_cart,omitempty"`
	CustomFieldResponses  json.RawMessage `json:"custom_field_responses,omitempty"`
}
