-- +goose Up
-- modify "jobs" table
ALTER TABLE "public"."jobs" DROP CONSTRAINT "jobs_user_id_fkey", ADD CONSTRAINT "jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE;
-- modify "subscriptions" table
ALTER TABLE "public"."subscriptions" DROP CONSTRAINT "subscriptions_user_id_fkey", ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE CASCADE;

-- +goose Down
-- reverse: modify "subscriptions" table
ALTER TABLE "public"."subscriptions" DROP CONSTRAINT "subscriptions_user_id_fkey", ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE NO ACTION;
-- reverse: modify "jobs" table
ALTER TABLE "public"."jobs" DROP CONSTRAINT "jobs_user_id_fkey", ADD CONSTRAINT "jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON UPDATE NO ACTION ON DELETE NO ACTION;
