-- The theory drill (owner, 2026-12-13): `/theory/drill` keeps its boxes and
-- today's rounds in its own store, `theory-drill`, synced like the sign
-- trainers'. `db diff` misses a CHECK change, so it is written here by hand.
-- ── supabase/schemas/progress/tables/learner_progress.sql
alter table public.learner_progress drop constraint learner_progress_store_check;
alter table public.learner_progress add constraint learner_progress_store_check
  check (store in (
    'board', 'pelican', 'signs3d', 'streak', 'daily-drive', 'test', 'proud', 'theory',
    'board-lessons', 'theory-drill'
  ));
