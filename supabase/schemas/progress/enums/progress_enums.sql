-- ===================================================
-- ENUMS: progress
-- ===================================================
-- The kinds of level in a course (`app/lib/board/curriculum.ts`): the first
-- drive, cards to read, a road's lanes, a route to watch, a task to drive,
-- and the mixed mock test.
create type public.level_kind as enum ('warmup', 'slides', 'lanes', 'watch', 'drive', 'mock');

comment on type public.level_kind is
  'A course level''s kind: warmup, slides, lanes, watch, drive or mock.';

-- What a learner did, as the phone records it (owner, 2026-11-30): opened or
-- finished a level, tried a driving task (with its faults), finished a mock
-- test, graded a sign, practised for a while, saw the paywall, or reset a
-- trainer.
create type public.learner_event_kind as enum (
  'level_started', 'level_completed', 'task_attempt', 'mock_finished',
  'sign_graded', 'practice_time', 'paywall_seen', 'progress_reset'
);

comment on type public.learner_event_kind is
  'A learner event: level started or completed, task attempt, mock finished, sign graded, practice time, paywall seen, progress reset.';
