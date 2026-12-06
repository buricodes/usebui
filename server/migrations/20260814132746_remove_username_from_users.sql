-- +goose Up
-- modify "users" table
ALTER TABLE "public"."users" DROP COLUMN "username";

-- +goose Down
-- reverse: modify "users" table
ALTER TABLE "public"."users" ADD COLUMN "username" text NULL;
