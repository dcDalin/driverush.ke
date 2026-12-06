-- ===================================================
-- EXTENSIONS
-- ===================================================
-- citext: case-insensitive email columns, so a school adding
-- "Wanjiru@Mail.com" matches the learner who signed up as "wanjiru@mail.com".
create extension if not exists citext with schema extensions;

-- Notifications by email (owner, 2026-11-30): a queue the Edge Function
-- sends from (pgmq, its own schema), the minute and daily jobs (pg_cron,
-- its own schema) and the job's call to the function (pg_net, in
-- extensions, never public).
create extension if not exists pgmq;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Search (owner, 2026-12-06): staff and school lists search names and
-- emails with ilike '%term%'; trigram indexes answer that without reading
-- every row.
create extension if not exists pg_trgm with schema extensions;
