-- +goose Up
-- create "memories" table
CREATE TABLE "public"."memories" (
  "id" bigserial NOT NULL,
  "user_id" bigint NOT NULL,
  "kind" text NOT NULL,
  "personal" boolean NOT NULL DEFAULT false,
  "title" text NOT NULL,
  "content" text NOT NULL DEFAULT '',
  "data" jsonb NOT NULL DEFAULT '{}',
  "keywords" text NOT NULL DEFAULT '',
  "source_url" text NOT NULL DEFAULT '',
  "source_title" text NOT NULL DEFAULT '',
  "search" tsvector NOT NULL GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, title || ' ' || content || ' ' || keywords)) STORED,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "last_used_at" timestamptz NULL,
  PRIMARY KEY ("id"),
  CONSTRAINT "memories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE,
  CONSTRAINT "memories_kind_check" CHECK (kind = ANY (ARRAY['about_me'::text, 'preference'::text, 'contact'::text, 'item'::text, 'snippet'::text, 'link'::text, 'note'::text]))
);
-- create index "memories_user_kind_idx" to table: "memories"
CREATE INDEX "memories_user_kind_idx" ON "public"."memories" ("user_id", "kind");
-- create index "memories_search_idx" to table: "memories"
CREATE INDEX "memories_search_idx" ON "public"."memories" USING gin ("search");

-- +goose Down
-- reverse: create index "memories_search_idx" to table: "memories"
DROP INDEX "public"."memories_search_idx";
-- reverse: create index "memories_user_kind_idx" to table: "memories"
DROP INDEX "public"."memories_user_kind_idx";
-- reverse: create "memories" table
DROP TABLE "public"."memories";
