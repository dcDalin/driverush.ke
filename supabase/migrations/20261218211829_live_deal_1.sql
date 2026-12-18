SET local check_function_bodies = off;

ALTER TABLE "public"."payments"
  DROP CONSTRAINT "payments_check4";

ALTER TABLE "public"."school_deals"
  DROP CONSTRAINT "school_deals_check1";

DROP FUNCTION "private"."school_pass_info"(uuid);

DROP FUNCTION "public"."school_pass_info"(uuid);

CREATE TABLE "public"."live_settings" (
  "id"                     boolean                  NOT NULL DEFAULT true,
  "live_percent_default"   smallint                 NOT NULL DEFAULT 10,
  "live_percent_min"       smallint                 NOT NULL DEFAULT 1,
  "live_percent_max"       smallint                 NOT NULL DEFAULT 20,
  "total_percent_max"      smallint                 NOT NULL DEFAULT 60,
  "spend_share"            numeric(3,2)             NOT NULL DEFAULT 0.50,
  "learner_hour_kes"       numeric(6,2)             NOT NULL DEFAULT 1.50,
  "max_learners"           smallint                 NOT NULL DEFAULT 200,
  "min_weekly_class_hours" numeric(3,1)             NOT NULL DEFAULT 1.0,
  "first_month_weeks"      smallint                 NOT NULL DEFAULT 4,
  "recording_days"         smallint                 NOT NULL DEFAULT 30,
  "updated_by"             uuid,
  "updated_at"             timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "live_settings_check1" CHECK (((live_percent_default >= live_percent_min) AND (live_percent_default <= live_percent_max))),
  CONSTRAINT "live_settings_check" CHECK (((live_percent_max >= live_percent_min) AND (live_percent_max <= 20))),
  CONSTRAINT "live_settings_first_month_weeks_check" CHECK (((first_month_weeks >= 0) AND (first_month_weeks <= 12))),
  CONSTRAINT "live_settings_id_check" CHECK (id),
  CONSTRAINT "live_settings_learner_hour_kes_check" CHECK (((learner_hour_kes > (0)::numeric) AND (learner_hour_kes <= (100)::numeric))),
  CONSTRAINT "live_settings_live_percent_min_check" CHECK (((live_percent_min >= 1) AND (live_percent_min <= 20))),
  CONSTRAINT "live_settings_max_learners_check" CHECK (((max_learners >= 2) AND (max_learners <= 500))),
  CONSTRAINT "live_settings_min_weekly_class_hours_check" CHECK (((min_weekly_class_hours >= (0)::numeric) AND (min_weekly_class_hours <= (10)::numeric))),
  CONSTRAINT "live_settings_pkey" PRIMARY KEY (id),
  CONSTRAINT "live_settings_recording_days_check" CHECK (((recording_days >= 1) AND (recording_days <= 365))),
  CONSTRAINT "live_settings_spend_share_check" CHECK (((spend_share > (0)::numeric) AND (spend_share <= (1)::numeric))),
  CONSTRAINT "live_settings_total_percent_max_check" CHECK (((total_percent_max >= 20) AND (total_percent_max <= 60)))
);

ALTER TABLE "public"."live_settings"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."live_settings" FROM "anon", "authenticated";

ALTER TABLE "public"."payments"
  ADD COLUMN "live_percent" smallint;

ALTER TABLE "public"."payments"
  ADD COLUMN "live_share_kes" integer NOT NULL DEFAULT 0;

ALTER TABLE "public"."school_deals"
  ADD COLUMN "live_percent" smallint;

ALTER TYPE "public"."school_audit_action" ADD VALUE 'live_set' AFTER 'school_status_changed';
