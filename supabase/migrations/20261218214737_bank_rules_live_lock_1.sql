SET local check_function_bodies = off;

DROP FUNCTION "private"."school_live_status"(uuid);

DROP FUNCTION "public"."school_live_status"(uuid);

ALTER TABLE "public"."school_payment_settings"
  ADD COLUMN "bank_live_since" timestamp WITH time zone;

ALTER TABLE "public"."school_payment_settings"
  ADD COLUMN "bank_change_allowed_until" timestamp WITH time zone;

ALTER TABLE "public"."school_payment_settings"
  ADD COLUMN "bank_change_allowed_by" uuid;

ALTER TYPE "public"."school_audit_action" ADD VALUE 'bank_change_allowed' AFTER 'live_set';
