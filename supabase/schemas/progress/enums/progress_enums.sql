-- ===================================================
-- ENUMS: progress
-- ===================================================
-- The kinds of level in a course: on the board (`app/lib/board/curriculum.ts`)
-- the first drive, cards to read, a road's lanes, a route to watch, a task to
-- drive and the mixed mock test; in theory (`app/content/theory/`) a lesson
-- played block by block, and the road test that ends each chapter.
create type public.level_kind as enum ('warmup', 'slides', 'lanes', 'watch', 'drive', 'mock', 'lesson', 'road_test');

comment on type public.level_kind is
  'A course level''s kind: warmup, slides, lanes, watch, drive, mock, a theory lesson or a chapter''s road test.';

-- What a learner did, as the phone records it (owner, 2026-11-30): opened or
-- finished a level, tried a driving task (with its faults), finished a mock
-- test, graded a sign, answered a block of a theory lesson, practised for a
-- while, saw the paywall, was shown a pass offer (owner, 2026-12-03: where
-- offers turn into passes, on the console's Growth page), reset a trainer, or
-- graded a theory drill question (owner, 2026-12-13: drill practice counts).
create type public.learner_event_kind as enum (
  'level_started', 'level_completed', 'task_attempt', 'mock_finished',
  'sign_graded', 'practice_time', 'paywall_seen', 'progress_reset',
  'block_answered', 'offer_shown', 'drill_graded'
);

comment on type public.learner_event_kind is
  'A learner event: level started or completed, task attempt, mock finished, sign graded, theory block answered, practice time, paywall seen, offer shown, progress reset, theory drill question graded.';
