-- +goose Up
-- create "agent_jobs" table
CREATE TABLE "public"."agent_jobs" (
  "id" text NOT NULL,
  "user_id" bigint NOT NULL,
  "label" text NOT NULL,
  "task" text NOT NULL,
  "status" text NOT NULL DEFAULT 'running',
  "plan" jsonb NOT NULL DEFAULT '[]',
  "question" jsonb NULL,
  "result" text NOT NULL DEFAULT '',
  "error" text NOT NULL DEFAULT '',
  "history" jsonb NOT NULL DEFAULT '[]',
  "steps" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("id"),
  CONSTRAINT "agent_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE,
  CONSTRAINT "agent_jobs_status_check" CHECK (status = ANY (ARRAY['running'::text, 'waiting'::text, 'done'::text, 'failed'::text, 'cancelled'::text]))
);
-- create index "agent_jobs_status_idx" to table: "agent_jobs"
CREATE INDEX "agent_jobs_status_idx" ON "public"."agent_jobs" ("status");
-- create index "agent_jobs_user_idx" to table: "agent_jobs"
CREATE INDEX "agent_jobs_user_idx" ON "public"."agent_jobs" ("user_id", "created_at" DESC);
-- create "agent_events" table
CREATE TABLE "public"."agent_events" (
  "job_id" text NOT NULL,
  "seq" integer NOT NULL,
  "kind" text NOT NULL,
  "payload" jsonb NOT NULL DEFAULT '{}',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("job_id", "seq"),
  CONSTRAINT "agent_events_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "public"."agent_jobs" ("id") ON UPDATE NO ACTION ON DELETE CASCADE
);

-- +goose Down
-- reverse: create "agent_events" table
DROP TABLE "public"."agent_events";
-- reverse: create index "agent_jobs_user_idx" to table: "agent_jobs"
DROP INDEX "public"."agent_jobs_user_idx";
-- reverse: create index "agent_jobs_status_idx" to table: "agent_jobs"
DROP INDEX "public"."agent_jobs_status_idx";
-- reverse: create "agent_jobs" table
DROP TABLE "public"."agent_jobs";
