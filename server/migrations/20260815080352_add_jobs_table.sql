-- +goose Up
-- create "jobs" table
CREATE TABLE "public"."jobs" (
  "id" bigserial NOT NULL,
  "user_id" bigint NOT NULL,
  "agent_name" text NOT NULL,
  "type" text NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "input" jsonb NOT NULL,
  "result" jsonb NULL,
  "error" text NULL,
  "idempotency_key" text NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "cancel_requested_at" timestamptz NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "started_at" timestamptz NULL,
  "finished_at" timestamptz NULL,
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("id"),
  CONSTRAINT "jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE NO ACTION,
  CONSTRAINT "jobs_agent_name_check" CHECK (agent_name = ANY (ARRAY['Wren'::text, 'Fig'::text, 'Moss'::text, 'Ash'::text, 'Sable'::text])),
  CONSTRAINT "jobs_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'running'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text]))
);
-- create index "jobs_user_idempotency_key_idx" to table: "jobs"
CREATE UNIQUE INDEX "jobs_user_idempotency_key_idx" ON "public"."jobs" ("user_id", "idempotency_key") WHERE (idempotency_key IS NOT NULL);

-- +goose Down
-- reverse: create index "jobs_user_idempotency_key_idx" to table: "jobs"
DROP INDEX "public"."jobs_user_idempotency_key_idx";
-- reverse: create "jobs" table
DROP TABLE "public"."jobs";
