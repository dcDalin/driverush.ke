-- ===================================================
-- ENUMS: progress
-- ===================================================
-- The kinds of level in a course (`app/lib/board/curriculum.ts`): the first
-- drive, cards to read, a road's lanes, a route to watch, a task to drive,
-- and the mixed mock test.
create type public.level_kind as enum ('warmup', 'slides', 'lanes', 'watch', 'drive', 'mock');

comment on type public.level_kind is
  'A course level''s kind: warmup, slides, lanes, watch, drive or mock.';
