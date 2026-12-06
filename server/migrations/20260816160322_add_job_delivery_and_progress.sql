-- +goose Up
-- modify "jobs" table
ALTER TABLE "public"."jobs" ADD COLUMN "delivered_at" timestamptz NULL, ADD COLUMN "progress" jsonb NULL;

-- +goose Down
-- reverse: modify "jobs" table
ALTER TABLE "public"."jobs" DROP COLUMN "progress", DROP COLUMN "delivered_at";
