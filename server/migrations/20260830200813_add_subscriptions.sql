-- +goose Up
-- modify "users" table
ALTER TABLE "public"."users" ADD COLUMN "payment_provider_customer_id" text NULL, ADD CONSTRAINT "users_payment_provider_customer_id_key" UNIQUE ("payment_provider_customer_id");
-- create "webhook_events" table
CREATE TABLE "public"."webhook_events" (
  "id" bigserial NOT NULL,
  "provider" text NOT NULL,
  "provider_webhook_id" text NOT NULL,
  "event_type" text NOT NULL,
  "received_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("id"),
  CONSTRAINT "webhook_events_provider_provider_webhook_id_key" UNIQUE ("provider", "provider_webhook_id")
);
-- create "subscriptions" table
CREATE TABLE "public"."subscriptions" (
  "id" bigserial NOT NULL,
  "provider" text NOT NULL,
  "provider_subscription_id" text NOT NULL,
  "user_id" bigint NOT NULL,
  "status" text NOT NULL,
  "product_id" text NOT NULL,
  "currency" text NOT NULL,
  "recurring_pre_tax_amount" bigint NOT NULL,
  "subscription_period_interval" text NOT NULL,
  "subscription_period_count" integer NULL,
  "next_billing_date" timestamptz NULL,
  "previous_billing_date" timestamptz NULL,
  "cancel_at_next_billing_date" boolean NOT NULL DEFAULT false,
  "cancelled_at" timestamptz NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("id"),
  CONSTRAINT "subscriptions_provider_provider_subscription_id_key" UNIQUE ("provider", "provider_subscription_id"),
  CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE NO ACTION
);
-- create index "subscriptions_user_id_idx" to table: "subscriptions"
CREATE INDEX "subscriptions_user_id_idx" ON "public"."subscriptions" ("user_id");

-- +goose Down
-- reverse: create index "subscriptions_user_id_idx" to table: "subscriptions"
DROP INDEX "public"."subscriptions_user_id_idx";
-- reverse: create "subscriptions" table
DROP TABLE "public"."subscriptions";
-- reverse: create "webhook_events" table
DROP TABLE "public"."webhook_events";
-- reverse: modify "users" table
ALTER TABLE "public"."users" DROP CONSTRAINT "users_payment_provider_customer_id_key", DROP COLUMN "payment_provider_customer_id";
