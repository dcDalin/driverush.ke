-- Practice on the trainers counts (owner, 2026-12-13): the theory drill's
-- questions and time join the signs' in each day and summary, and a
-- practice leaderboard ranks minutes on the sign trainers and the drill.
-- Written by `supabase db schema declarative sync`, which also wanted to
-- unschedule every pg_cron job and drop the pgmq queues (data made by
-- private.setup_jobs, not schema): those statements are taken out by hand.
-- The new enum value is in this file alone: the functions using it (the
-- next two files) run in later transactions.
SET local check_function_bodies = off;

DROP VIEW "private"."leaderboard_scores";

DROP FUNCTION "private"."add_activity"(uuid, uuid, timestamp WITH time zone, integer, integer, integer, integer, integer, integer, integer, integer);

DROP FUNCTION "private"."profile_by_username"(text);

DROP FUNCTION "private"."school_progress_rows"(uuid, uuid, timestamp WITH time zone, text, uuid);

DROP FUNCTION "public"."profile_by_username"(text);

ALTER TABLE "public"."learner_daily_activity"
  ADD COLUMN "drill_seconds" integer NOT NULL DEFAULT 0;

ALTER TABLE "public"."learner_daily_activity"
  ADD COLUMN "drill_answered" integer NOT NULL DEFAULT 0;

ALTER TABLE "public"."learner_points"
  ADD COLUMN "practice_points" integer NOT NULL DEFAULT 0;

ALTER TABLE "public"."learner_points_week"
  ADD COLUMN "practice_gain" integer NOT NULL DEFAULT 0;

ALTER TABLE "public"."learner_track_summary"
  ADD COLUMN "signs_graded" integer;

ALTER TABLE "public"."learner_track_summary"
  ADD COLUMN "drill_answered" integer;

ALTER TABLE "public"."learner_track_summary"
  ADD COLUMN "drill_seconds" integer NOT NULL DEFAULT 0;

ALTER TYPE "public"."learner_event_kind" ADD VALUE 'drill_graded' AFTER 'offer_shown';

