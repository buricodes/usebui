package payment_service

import (
	"context"
	"errors"
	"time"
)

const (
	SubscriptionStatusPending   = "pending"
	SubscriptionStatusActive    = "active"
	SubscriptionStatusOnHold    = "on_hold"
	SubscriptionStatusPaused    = "paused"
	SubscriptionStatusCancelled = "cancelled"
	SubscriptionStatusFailed    = "failed"
	SubscriptionStatusExpired   = "expired"
)

var (
	ErrInvalidSignature = errors.New("payment: invalid webhook signature")
	ErrInvalidPayload   = errors.New("payment: invalid webhook payload")
	ErrUnknownUser      = errors.New("payment: webhook is not attributable to a user")
)

type CreatePaymentRequest struct {
	UserID int64
	Email  string
	Plan   string
}

type CreatePaymentResult struct {
	SessionID   string `json:"session_id"`
	CheckoutURL string `json:"checkout_url"`
	PaymentID   string `json:"payment_id"`
}

type WebhookHeaders struct {
	ID        string
	Signature string
	Timestamp string
}

type SubscriptionEvent struct {
	Provider        string
	ProviderEventID string
	EventType       string
	EventAt         time.Time
	Subscription    SubscriptionState
}

type SubscriptionState struct {
	ProviderSubscriptionID  string
	ProviderCustomerID      string
	UserID                  int64
	Status                  string
	ProductID               string
	Currency                string
	RecurringPreTaxAmount   int64
	PeriodInterval          string
	PeriodCount             int32
	NextBillingDate         *time.Time
	PreviousBillingDate     *time.Time
	CancelAtNextBillingDate bool
	CancelledAt             *time.Time
}

type PaymentGatewayProviders interface {
	CreatePayment(ctx context.Context, req *CreatePaymentRequest) (*CreatePaymentResult, error)
	ParseWebhook(body []byte, headers WebhookHeaders) (*SubscriptionEvent, error)
}
