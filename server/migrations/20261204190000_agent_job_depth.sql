-- +goose Up
-- modify "agent_jobs" table
ALTER TABLE "public"."agent_jobs" ADD COLUMN "depth" text NOT NULL DEFAULT 'compare', ADD CONSTRAINT "agent_jobs_depth_check" CHECK (depth = ANY (ARRAY['quick'::text, 'compare'::text, 'deep'::text]));

-- +goose Down
-- reverse: modify "agent_jobs" table
ALTER TABLE "public"."agent_jobs" DROP CONSTRAINT "agent_jobs_depth_check", DROP COLUMN "depth";
