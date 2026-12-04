-- ===================================================
-- TABLES: theory progress, Gonasi's way (owner, 2026-12-02)
-- ===================================================
-- How far a learner is through each theory lesson, chapter and the course,
-- as Gonasi keeps it (block, lesson, chapter, course progress): the weight
-- of the blocks answered on their words as they are now, of the whole
-- weight. Blocks are `learner_block_progress`; these three roll them up.
--
-- Written only by private.refresh_theory_progress, which recomputes every
-- row of a track from the block and level rows, so the same events in any
-- order give the same rows. Theory is practised on the learner's own track
-- only. The phone works out the same numbers offline
-- (`app/lib/lesson/course-progress.ts`, `lessonWeight`): change one rule,
-- change both.

-- One go at a theory lesson on one (own) track: the phone names each go
-- (`attempt`, a uuid) on its level_started, block_answered and
-- level_completed events (owner, 2026-12-03). Built from those events in
-- any order, or twice (private.apply_learner_event): started_at is the
-- earliest of its events, finished_at its first finish, which also gives
-- the score and stars. Events without an attempt (older phones) make none.
create table public.learner_lesson_attempts (
  track_id uuid not null,
  user_id uuid not null,
  level_id text not null references public.catalog_levels (id),
  attempt_id uuid not null,
  started_at timestamptz not null,
  finished_at timestamptz,
  score smallint check (score is null or score between 0 and 100),
  stars smallint check (stars is null or stars between 0 and 3),
  blocks_answered integer not null default 0,
  revealed integer not null default 0,
  seconds integer not null default 0,
  last_at timestamptz not null,
  primary key (track_id, level_id, attempt_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_lesson_attempts_track_user_idx on public.learner_lesson_attempts (track_id, user_id);
create index learner_lesson_attempts_user_idx on public.learner_lesson_attempts (user_id, started_at desc);
create index learner_lesson_attempts_level_idx on public.learner_lesson_attempts (level_id);

-- One theory lesson on one (own) track.
create table public.learner_lesson_progress (
  track_id uuid not null,
  user_id uuid not null,
  level_id text not null references public.catalog_levels (id),
  unit_id text not null references public.catalog_units (id),
  total_blocks integer not null default 0,
  completed_blocks integer not null default 0,
  total_weight integer not null default 0,
  completed_weight integer not null default 0,
  -- 100 only once the lesson is finished (its end screen), never before.
  progress_percentage smallint not null default 0 check (progress_percentage between 0 and 100),
  -- The weighted mean of the best scores of its scored blocks, as they are now.
  score smallint check (score is null or score between 0 and 100),
  -- Its attempts (learner_lesson_attempts, from the phones that send one):
  -- begun, finished, and the finished ones' scores: the first, the latest,
  -- the best and their mean. Null until an attempt with a score is finished.
  attempts integer not null default 0,
  finished_attempts integer not null default 0,
  first_score smallint check (first_score is null or first_score between 0 and 100),
  last_score smallint check (last_score is null or last_score between 0 and 100),
  best_score smallint check (best_score is null or best_score between 0 and 100),
  average_score smallint check (average_score is null or average_score between 0 and 100),
  is_completed boolean not null default false,
  completed_at timestamptz,
  last_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (track_id, level_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_lesson_progress_track_user_idx on public.learner_lesson_progress (track_id, user_id);
create index learner_lesson_progress_user_idx on public.learner_lesson_progress (user_id);
create index learner_lesson_progress_level_idx on public.learner_lesson_progress (level_id);
create index learner_lesson_progress_unit_idx on public.learner_lesson_progress (unit_id);

-- One theory chapter on one (own) track: its lessons, by weight, and its road test.
create table public.learner_chapter_progress (
  track_id uuid not null,
  user_id uuid not null,
  unit_id text not null references public.catalog_units (id),
  total_lessons integer not null default 0,
  completed_lessons integer not null default 0,
  total_weight integer not null default 0,
  completed_weight integer not null default 0,
  progress_percentage smallint not null default 0 check (progress_percentage between 0 and 100),
  road_test_passed boolean not null default false,
  -- Every lesson finished (the road test is its own moment).
  is_completed boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (track_id, unit_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_chapter_progress_track_user_idx on public.learner_chapter_progress (track_id, user_id);
create index learner_chapter_progress_user_idx on public.learner_chapter_progress (user_id);
create index learner_chapter_progress_unit_idx on public.learner_chapter_progress (unit_id);

-- The theory course on one (own) track, and where to carry on.
create table public.learner_course_progress (
  track_id uuid not null,
  user_id uuid not null,
  course_id text not null references public.catalog_courses (id),
  total_chapters integer not null default 0,
  completed_chapters integer not null default 0,
  total_lessons integer not null default 0,
  completed_lessons integer not null default 0,
  total_blocks integer not null default 0,
  completed_blocks integer not null default 0,
  total_weight integer not null default 0,
  completed_weight integer not null default 0,
  progress_percentage smallint not null default 0 check (progress_percentage between 0 and 100),
  road_tests_passed integer not null default 0,
  road_tests_total integer not null default 0,
  -- The first lesson or road test not done, in course order (Gonasi's
  -- "continue"); null once all are.
  continue_level_id text references public.catalog_levels (id),
  is_completed boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (track_id, course_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_course_progress_track_user_idx on public.learner_course_progress (track_id, user_id);
create index learner_course_progress_user_idx on public.learner_course_progress (user_id);
create index learner_course_progress_course_idx on public.learner_course_progress (course_id);
create index learner_course_progress_continue_idx on public.learner_course_progress (continue_level_id);

comment on table public.learner_lesson_attempts is 'Progress: one go at a theory lesson on one track (started, finished, score, stars, blocks answered, time).';
comment on table public.learner_lesson_progress is 'Progress: one theory lesson on one track, Gonasi''s way (block weight answered, of all; score; finished).';
comment on table public.learner_chapter_progress is 'Progress: one theory chapter on one track (its lessons by weight, lessons finished, road test passed).';
comment on table public.learner_course_progress is 'Progress: the theory course on one track (chapters, lessons, blocks, road tests; where to carry on).';
