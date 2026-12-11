package payment_service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/pkg/analytics"
)

type PaymentService struct {
	q         *repo.Queries
	providers PaymentGatewayProviders
	pool      *pgxpool.Pool
	products  map[string]models.PlanName
}

func NewPaymentService(q *repo.Queries, providers PaymentGatewayProviders, pool *pgxpool.Pool, products map[string]models.PlanName) *PaymentService {
	return &PaymentService{
		products:  products,
		q:         q,
		providers: providers,
		pool:      pool,
	}
}

func (s *PaymentService) CreatePayment(ctx context.Context, req *CreatePaymentRequest) (*CreatePaymentResult, error) {
	return s.providers.CreatePayment(ctx, req)
}

func (s *PaymentService) HandleWebhook(ctx context.Context, body []byte, headers WebhookHeaders) error {
	event, err := s.providers.ParseWebhook(body, headers)
	if err != nil {
		return err
	}
	if event == nil {
		return nil
	}
	if err := s.syncSubscription(ctx, event); err != nil {
		return err
	}
	s.reportSubscription(ctx, event)
	return nil
}

func (s *PaymentService) reportSubscription(ctx context.Context, event *SubscriptionEvent) {
	sub := event.Subscription
	clerkID, err := s.q.GetUserClerkID(ctx, sub.UserID)
	if err != nil {
		return
	}
	plan := s.products[sub.ProductID]
	analytics.CaptureFor(clerkID, "subscription_changed", analytics.Props{
		"event_type": event.EventType,
		"status":     sub.Status,
		"plan":       plan,
		"amount":     sub.RecurringPreTaxAmount,
		"currency":   sub.Currency,
		"interval":   sub.PeriodInterval,
		"cancelling": sub.CancelAtNextBillingDate,
		"$set": analytics.Props{
			"plan":                currentPlan(sub.Status, plan),
			"subscription_status": sub.Status,
		},
	})
}

func currentPlan(status string, plan models.PlanName) models.PlanName {
	if status != SubscriptionStatusActive {
		return models.PlanNameFree
	}
	return plan
}

func (s *PaymentService) syncSubscription(ctx context.Context, event *SubscriptionEvent) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin webhook sync tx: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := s.q.WithTx(tx)

	claimed, err := qtx.ClaimWebhookEvent(ctx, repo.ClaimWebhookEventParams{
		Provider:          event.Provider,
		ProviderWebhookID: event.ProviderEventID,
		EventType:         event.EventType,
	})
	if err != nil {
		return fmt.Errorf("claim webhook event: %w", err)
	}
	if claimed == 0 {
		return nil
	}

	sub := event.Subscription
	if err := qtx.UpsertSubscription(ctx, repo.UpsertSubscriptionParams{
		Provider:                   event.Provider,
		ProviderSubscriptionID:     sub.ProviderSubscriptionID,
		UserID:                     sub.UserID,
		Status:                     sub.Status,
		ProductID:                  sub.ProductID,
		Currency:                   sub.Currency,
		RecurringPreTaxAmount:      sub.RecurringPreTaxAmount,
		SubscriptionPeriodInterval: sub.PeriodInterval,
		SubscriptionPeriodCount:    pgtype.Int4{Int32: sub.PeriodCount, Valid: true},
		NextBillingDate:            timestamptz(sub.NextBillingDate),
		PreviousBillingDate:        timestamptz(sub.PreviousBillingDate),
		CancelAtNextBillingDate:    sub.CancelAtNextBillingDate,
		CancelledAt:                timestamptz(sub.CancelledAt),
		ProviderEventAt:            timestamptz(&event.EventAt),
	}); err != nil {
		if isMissingUser(err) {
			return fmt.Errorf("%w: user %d does not exist", ErrUnknownUser, sub.UserID)
		}
		return fmt.Errorf("upsert subscription: %w", err)
	}

	if sub.ProviderCustomerID != "" {
		if err := qtx.SetUserPaymentProviderCustomerID(ctx, repo.SetUserPaymentProviderCustomerIDParams{
			ID:                        sub.UserID,
			PaymentProviderCustomerID: pgtype.Text{String: sub.ProviderCustomerID, Valid: true},
		}); err != nil {
			return fmt.Errorf("set user payment provider customer id: %w", err)
		}
	}

	return tx.Commit(ctx)
}

func isMissingUser(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503"
}

func timestamptz(t *time.Time) pgtype.Timestamptz {
	if t == nil {
		return pgtype.Timestamptz{}
	}
	return pgtype.Timestamptz{Time: *t, Valid: true}
}
