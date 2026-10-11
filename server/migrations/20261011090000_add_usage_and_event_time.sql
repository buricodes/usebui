-- +goose Up
-- modify "subscriptions" table
ALTER TABLE "public"."subscriptions" ADD COLUMN "provider_event_at" timestamptz NULL;
-- create "usage_events" table
CREATE TABLE "public"."usage_events" (
  "id" bigserial NOT NULL,
  "user_id" bigint NOT NULL,
  "kind" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("id"),
  CONSTRAINT "usage_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE,
  CONSTRAINT "usage_events_kind_check" CHECK (kind = ANY (ARRAY['question'::text, 'full_quality'::text]))
);
-- create index "usage_events_user_kind_time_idx" to table: "usage_events"
CREATE INDEX "usage_events_user_kind_time_idx" ON "public"."usage_events" ("user_id", "kind", "created_at");

-- +goose Down
-- reverse: create index "usage_events_user_kind_time_idx" to table: "usage_events"
DROP INDEX "public"."usage_events_user_kind_time_idx";
-- reverse: create "usage_events" table
DROP TABLE "public"."usage_events";
-- reverse: modify "subscriptions" table
ALTER TABLE "public"."subscriptions" DROP COLUMN "provider_event_at";
