-- +goose Up
-- modify "usage_events" table
ALTER TABLE "public"."usage_events" DROP CONSTRAINT "usage_events_kind_check", ADD CONSTRAINT "usage_events_kind_check" CHECK (kind = ANY (ARRAY['question'::text, 'full_quality'::text, 'proactive'::text, 'heavy'::text, 'speech'::text, 'listen'::text]));

-- +goose Down
-- reverse: modify "usage_events" table
ALTER TABLE "public"."usage_events" DROP CONSTRAINT "usage_events_kind_check", ADD CONSTRAINT "usage_events_kind_check" CHECK (kind = ANY (ARRAY['question'::text, 'full_quality'::text, 'proactive'::text, 'heavy'::text, 'speech'::text]));
