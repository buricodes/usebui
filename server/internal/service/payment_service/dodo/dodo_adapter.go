package dodo

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"github.com/dodopayments/dodopayments-go"
	"github.com/dodopayments/dodopayments-go/option"
	"github.com/dodopayments/dodopayments-go/shared"

	"server-bui/internal/service/payment_service"
	"server-bui/pkg/svix"
)

const providerName = "dodo"

type Settings struct {
	APIKey        string
	WebhookSecret string
	Live          bool
	ReturnURL     string
	Products      map[string]string
}

type DodoPaymentAdapter struct {
	client        *dodopayments.Client
	webhookSecret string
	returnURL     string
	products      map[string]string
	live          bool
}

var _ payment_service.PaymentGatewayProviders = (*DodoPaymentAdapter)(nil)

func NewDodoPaymentAdapter(settings Settings) *DodoPaymentAdapter {
	mode := option.WithEnvironmentTestMode()
	if settings.Live {
		mode = option.WithEnvironmentLiveMode()
	}
	return &DodoPaymentAdapter{
		client:        dodopayments.NewClient(option.WithBearerToken(settings.APIKey), mode),
		webhookSecret: settings.WebhookSecret,
		returnURL:     settings.ReturnURL,
		products:      settings.Products,
		live:          settings.Live,
	}
}

func (d *DodoPaymentAdapter) CheckProducts(ctx context.Context) error {
	for plan, id := range d.products {
		product, err := d.client.Products.Get(ctx, id)
		if err != nil {
			return fmt.Errorf("dodo: %s product %s: %w", plan, id, err)
		}
		if !product.IsRecurring {
			return fmt.Errorf("dodo: %s product %s is not a subscription", plan, id)
		}
		if err := checkFullPrice(product.Price); d.live && err != nil {
			return fmt.Errorf("dodo: %s product %s: %w", plan, id, err)
		}
	}
	return nil
}

func checkFullPrice(price dodopayments.Price) error {
	switch {
	case price.PurchasingPowerParity:
		return fmt.Errorf("purchasing power parity is on, so some countries pay less")
	case price.Discount > 0:
		return fmt.Errorf("a %d%% discount is set", price.Discount)
	case price.TrialPeriodDays > 0:
		return fmt.Errorf("a %d day free trial is set", price.TrialPeriodDays)
	}
	return nil
}

func (d *DodoPaymentAdapter) CreatePayment(ctx context.Context, req *payment_service.CreatePaymentRequest) (*payment_service.CreatePaymentResult, error) {
	productID := d.products[req.Plan]
	if productID == "" {
		return nil, fmt.Errorf("dodo: no product configured for plan %q", req.Plan)
	}
	res, err := d.client.CheckoutSessions.New(ctx, dodopayments.CheckoutSessionNewParams{
		CheckoutSessionRequest: dodopayments.CheckoutSessionRequestParam{
			ProductCart: dodopayments.F([]dodopayments.ProductItemReqParam{
				{
					ProductID: dodopayments.F(productID),
					Quantity:  dodopayments.F(int64(1)),
				},
			}),
			Customer: dodopayments.F[dodopayments.CustomerRequestUnionParam](dodopayments.NewCustomerParam{
				Email: dodopayments.F(req.Email),
			}),
			Metadata: dodopayments.F(dodopayments.MetadataParam{
				"user_id": shared.UnionString(strconv.FormatInt(req.UserID, 10)),
			}),
			ReturnURL: dodopayments.F(d.returnURL),
		},
	})
	if err != nil {
		return nil, err
	}
	return &payment_service.CreatePaymentResult{
		SessionID:   res.SessionID,
		CheckoutURL: res.CheckoutURL,
		PaymentID:   res.PaymentID,
	}, nil
}

func (d *DodoPaymentAdapter) ParseWebhook(body []byte, headers payment_service.WebhookHeaders) (*payment_service.SubscriptionEvent, error) {
	if err := svix.Verify(body, headers.ID, headers.Timestamp, headers.Signature, d.webhookSecret); err != nil {
		return nil, fmt.Errorf("%w: %v", payment_service.ErrInvalidSignature, err)
	}

	var envelope DodoWebhookEnvelope
	if err := json.Unmarshal(body, &envelope); err != nil {
		return nil, fmt.Errorf("%w: %v", payment_service.ErrInvalidPayload, err)
	}

	switch envelope.Type {
	case "subscription.active", "subscription.renewed", "subscription.updated",
		"subscription.on_hold", "subscription.paused", "subscription.unpaused",
		"subscription.plan_changed", "subscription.cancelled", "subscription.expired",
		"subscription.failed", "subscription.update_payment_method":
	default:
		return nil, nil
	}

	var sub DodoSubscriptionData
	if err := json.Unmarshal(envelope.Data, &sub); err != nil {
		return nil, fmt.Errorf("%w: %v", payment_service.ErrInvalidPayload, err)
	}

	userID, err := strconv.ParseInt(sub.Metadata["user_id"], 10, 64)
	if err != nil {
		return nil, fmt.Errorf("%w: missing or invalid user_id metadata on subscription %s", payment_service.ErrUnknownUser, sub.SubscriptionID)
	}

	eventAt, err := time.Parse(time.RFC3339, envelope.Timestamp)
	if err != nil {
		return nil, fmt.Errorf("%w: event timestamp %q: %v", payment_service.ErrInvalidPayload, envelope.Timestamp, err)
	}

	return &payment_service.SubscriptionEvent{
		Provider:        providerName,
		ProviderEventID: headers.ID,
		EventType:       envelope.Type,
		EventAt:         eventAt,
		Subscription: payment_service.SubscriptionState{
			ProviderSubscriptionID:  sub.SubscriptionID,
			ProviderCustomerID:      sub.Customer.CustomerID,
			UserID:                  userID,
			Status:                  mapStatus(sub.Status),
			ProductID:               sub.ProductID,
			Currency:                sub.Currency,
			RecurringPreTaxAmount:   sub.RecurringPreTaxAmount,
			PeriodInterval:          sub.SubscriptionPeriodInterval,
			PeriodCount:             int32(sub.SubscriptionPeriodCount),
			NextBillingDate:         sub.NextBillingDate,
			PreviousBillingDate:     sub.PreviousBillingDate,
			CancelAtNextBillingDate: sub.CancelAtNextBillingDate,
			CancelledAt:             sub.CancelledAt,
		},
	}, nil
}

func mapStatus(status string) string {
	switch status {
	case "pending":
		return payment_service.SubscriptionStatusPending
	case "active":
		return payment_service.SubscriptionStatusActive
	case "on_hold":
		return payment_service.SubscriptionStatusOnHold
	case "paused":
		return payment_service.SubscriptionStatusPaused
	case "cancelled":
		return payment_service.SubscriptionStatusCancelled
	case "failed":
		return payment_service.SubscriptionStatusFailed
	case "expired":
		return payment_service.SubscriptionStatusExpired
	default:
		return status
	}
}
