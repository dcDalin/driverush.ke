-- The deploy no longer writes the catalog or the notification kinds (owner,
-- 2026-12-09): both are migrations now (*_catalog.sql, *_notification_kinds.sql,
-- scripts/lib/data-migrations.ts), so their service-role entry points go.
SET local check_function_bodies = off;

DROP FUNCTION "public"."sync_course_catalog"(jsonb);

DROP FUNCTION "public"."sync_notification_kinds"(jsonb);
