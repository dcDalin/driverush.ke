-- ===================================================
-- TABLES: progress in real tables (owner, 2026-11-30)
-- ===================================================
-- Built from learner_events in the same transaction (`private.apply_learner_event`)
-- and from the saved stores' floor (`private.merge_progress_blob`), so schools
-- and DriveRush staff can read progress per level, task, sign and day without
-- parsing anyone's saved JSON. Every write raises or adds, never blindly
-- overwrites: the same events in any order give the same rows. Board rows are
-- per track (one per pass); sign rows are per learner (they live on the own
-- track). A school reads its own track of its students only, through the
-- school progress functions.

-- One level on one track.
create table public.learner_level_progress (
  track_id uuid not null,
  user_id uuid not null,
  level_id text not null references public.catalog_levels (id),
  status text not null default 'started' check (status in ('started', 'completed', 'reset')),
  opens integer not null default 0,
  completions integer not null default 0,
  first_started_at timestamptz,
  -- Null on a level done before events existed, or carried into a school's
  -- track when the learner joined: "done before joining".
  first_completed_at timestamptz,
  last_completed_at timestamptz,
  completed_revision smallint,
  last_revision smallint,
  seconds integer not null default 0,
  last_at timestamptz,
  source text not null default 'event' check (source in ('event', 'blob')),
  reset_at timestamptz,
  primary key (track_id, level_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_level_progress_track_user_idx on public.learner_level_progress (track_id, user_id);
create index learner_level_progress_user_idx on public.learner_level_progress (user_id);
create index learner_level_progress_level_idx on public.learner_level_progress (level_id, status);

-- One driving task on one track, from every place it was driven (its level,
-- a mock test, a drill, today's drive).
create table public.learner_task_progress (
  track_id uuid not null,
  user_id uuid not null,
  challenge_id text not null references public.catalog_challenges (id),
  attempts integer not null default 0,
  passes integer not null default 0,
  clean_passes integer not null default 0,
  stopped integer not null default 0,
  missed integer not null default 0,
  abandoned integer not null default 0,
  fails_since_pass integer not null default 0,
  best_stars smallint not null default 0 check (best_stars between 0 and 3),
  best_score smallint not null default 0 check (best_score between 0 and 1000),
  best_ms integer,
  faults integer not null default 0,
  serious_faults integer not null default 0,
  hints integer not null default 0,
  first_passed_at timestamptz,
  last_at timestamptz,
  reset_at timestamptz,
  primary key (track_id, challenge_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_task_progress_track_user_idx on public.learner_task_progress (track_id, user_id);
create index learner_task_progress_user_idx on public.learner_task_progress (user_id);
create index learner_task_progress_challenge_idx on public.learner_task_progress (challenge_id);

-- Rules broken on one task on one track: "mistakes by road rule".
create table public.learner_rule_faults (
  track_id uuid not null,
  user_id uuid not null,
  challenge_id text not null references public.catalog_challenges (id),
  rule text not null check (rule ~ '^[a-z_]{1,40}$'),
  count integer not null default 0,
  serious_count integer not null default 0,
  first_at timestamptz,
  last_at timestamptz,
  primary key (track_id, challenge_id, rule),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_rule_faults_track_user_idx on public.learner_rule_faults (track_id, user_id);
create index learner_rule_faults_user_idx on public.learner_rule_faults (user_id);
create index learner_rule_faults_challenge_idx on public.learner_rule_faults (challenge_id);

-- One road sign for one learner, by its code, from both trainers. Mastered
-- when either trainer has it in box 2 or higher (the trainers' own rule);
-- the latest grade in each trainer wins.
create table public.learner_sign_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  sign_code text not null references public.catalog_signs (code),
  pelican_box smallint check (pelican_box between 0 and 5),
  signs3d_box smallint check (signs3d_box between 0 and 5),
  pelican_at timestamptz,
  signs3d_at timestamptz,
  mastered boolean generated always as (greatest(coalesce(pelican_box, 0), coalesce(signs3d_box, 0)) >= 2) stored,
  seen integer not null default 0,
  knew integer not null default 0,
  missed integer not null default 0,
  first_seen_at timestamptz,
  mastered_at timestamptz,
  last_at timestamptz,
  primary key (user_id, sign_code)
);
create index learner_sign_progress_sign_idx on public.learner_sign_progress (sign_code);

-- Every mock test finished.
create table public.learner_mock_results (
  id uuid primary key,
  track_id uuid not null,
  user_id uuid not null,
  clean smallint not null check (clean between 0 and 10),
  total smallint not null check (total between 1 and 10),
  passed boolean not null,
  fault_count integer not null default 0,
  challenges text[] not null default '{}',
  occurred_at timestamptz not null,
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_mock_results_track_idx on public.learner_mock_results (track_id, user_id, occurred_at desc);
create index learner_mock_results_user_idx on public.learner_mock_results (user_id);
create index learner_mock_results_occurred_idx on public.learner_mock_results (occurred_at);

-- One block of a theory lesson for one learner (own track): the best score
-- for the block's words as they are now, the first score, tries, how often
-- the answer was shown. best_hash is the block's content hash when that best
-- was scored: once the block is edited, an older best stops counting.
create table public.learner_block_progress (
  track_id uuid not null,
  user_id uuid not null,
  level_id text not null,
  block_id text not null,
  answers integer not null default 0,
  -- Every answer's score added up: the mean is score_sum / answers.
  score_sum integer not null default 0,
  first_score smallint check (first_score between 0 and 100),
  best_score smallint not null default 0 check (best_score between 0 and 100),
  best_hash text check (best_hash is null or best_hash ~ '^[0-9a-f]{12}$'),
  tries integer not null default 0,
  revealed integer not null default 0,
  seconds integer not null default 0,
  first_at timestamptz,
  last_at timestamptz,
  primary key (track_id, level_id, block_id),
  foreign key (level_id, block_id) references public.catalog_blocks (level_id, id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_block_progress_track_user_idx on public.learner_block_progress (track_id, user_id);
create index learner_block_progress_user_idx on public.learner_block_progress (user_id);
create index learner_block_progress_block_idx on public.learner_block_progress (level_id, block_id);

-- One theory skill for one learner: its review box (the phone works it out,
-- as the sign trainers do; the latest grade wins), and how it has gone.
create table public.learner_skill_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id text not null references public.catalog_skills (id),
  box smallint not null default 0 check (box between 0 and 5),
  box_at timestamptz,
  strong boolean generated always as (box >= 2) stored,
  answers integer not null default 0,
  right_first integer not null default 0,
  first_at timestamptz,
  last_at timestamptz,
  primary key (user_id, skill_id)
);
create index learner_skill_progress_skill_idx on public.learner_skill_progress (skill_id);

-- One day (Nairobi) of practice on one track: for streaks, time spent and
-- the charts. Signs, theory and the theory drill are practised on the own
-- track (owner, 2026-12-13: the drill's time and questions count too).
create table public.learner_daily_activity (
  track_id uuid not null,
  user_id uuid not null,
  day date not null,
  board_seconds integer not null default 0,
  sign_seconds integer not null default 0,
  theory_seconds integer not null default 0,
  drill_seconds integer not null default 0,
  attempts integer not null default 0,
  passes integer not null default 0,
  levels_done integer not null default 0,
  signs_graded integer not null default 0,
  drill_answered integer not null default 0,
  mocks integer not null default 0,
  first_at timestamptz,
  last_at timestamptz,
  primary key (track_id, day),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_daily_activity_track_user_idx on public.learner_daily_activity (track_id, user_id);
create index learner_daily_activity_user_day_idx on public.learner_daily_activity (user_id, day);
create index learner_daily_activity_day_idx on public.learner_daily_activity (day);

-- One row per track, recomputed after every change (`private.refresh_track_summary`):
-- what every list and dashboard reads. The test and the blob floors (mock,
-- streak) are written by the saved-store merge and kept by the refresh.
create table public.learner_track_summary (
  track_id uuid primary key,
  user_id uuid not null,
  school_id uuid references public.schools (id) on delete cascade,
  levels_done integer not null default 0,
  levels_total integer not null default 0,
  readiness smallint not null default 0 check (readiness between 0 and 100),
  next_level_id text,
  next_level_since timestamptz,
  stuck_level_id text,
  stuck_since timestamptz,
  attempts integer not null default 0,
  passes integer not null default 0,
  board_seconds integer not null default 0,
  sign_seconds integer not null default 0,
  total_seconds integer not null default 0,
  practice_days integer not null default 0,
  streak_days integer not null default 0,
  streak_last_day date,
  best_streak integer not null default 0,
  first_active_at timestamptz,
  last_active_at timestamptz,
  mock_count integer not null default 0,
  mock_passes integer not null default 0,
  mock_best_clean smallint,
  mock_best_total smallint,
  last_mock_at timestamptz,
  signs_mastered integer,
  -- Practice on the trainers (own track only, as signs; owner, 2026-12-13):
  -- signs graded on either sign trainer, theory drill questions graded and
  -- the drill's time. Sign time is `sign_seconds`.
  signs_graded integer,
  drill_answered integer,
  drill_seconds integer not null default 0,
  -- Theory (own track only, as signs): lessons finished, of how many, the
  -- weighted mean of the best scores in finished lessons, and skills strong
  -- (box 2 or more) of how many.
  theory_seconds integer not null default 0,
  theory_done integer,
  theory_total integer,
  theory_score smallint check (theory_score is null or theory_score between 0 and 100),
  skills_strong integer,
  skills_total integer,
  -- Chapters' road tests passed, of how many (own track, as theory).
  road_tests_passed integer,
  road_tests_total integer,
  resets integer not null default 0,
  ready_at timestamptz,
  -- From the saved stores (the phone's own copy): kept by the refresh.
  blob_mock_best_clean smallint,
  blob_mock_best_total smallint,
  blob_streak_days integer,
  blob_streak_last_day date,
  blob_best_streak integer,
  -- Streak freezes the phone has saved (0 to 2; `practice-streak.ts`), as of
  -- blob_streak_last_day: a missed day they cover keeps the streak (nudges).
  blob_streak_freezes smallint check (blob_streak_freezes is null or blob_streak_freezes between 0 and 10),
  test_date date,
  test_result text check (test_result is null or test_result in ('passed', 'failed', 'not_yet')),
  test_result_day date,
  broadcast_at timestamptz,
  refreshed_at timestamptz,
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_track_summary_user_idx on public.learner_track_summary (user_id);
create index learner_track_summary_track_user_idx on public.learner_track_summary (track_id, user_id);
create index learner_track_summary_school_idx on public.learner_track_summary (school_id, last_active_at desc);
create index learner_track_summary_readiness_idx on public.learner_track_summary (readiness);
create index learner_track_summary_stale_idx on public.learner_track_summary (track_id) where refreshed_at is null;
-- The daily notifications (private.notify_daily) read school tracks by the
-- day they went quiet and the day they became ready: two small ranges.
create index learner_track_summary_school_quiet_idx
  on public.learner_track_summary (last_active_at) where school_id is not null;
create index learner_track_summary_school_ready_idx
  on public.learner_track_summary (ready_at) where school_id is not null;
-- The follow-up emails (private.notify_follow_ups, owner 2026-12-08) read
-- own tracks by the day they were last active, and test dates by the day.
create index learner_track_summary_own_active_idx
  on public.learner_track_summary (last_active_at) where school_id is null;
create index learner_track_summary_test_date_idx
  on public.learner_track_summary (test_date) where test_date is not null;

comment on table public.learner_level_progress is 'Progress: one level on one track (opened, finished, revision, time).';
comment on table public.learner_task_progress is 'Progress: one driving task on one track (attempts, passes, best stars and score, faults).';
comment on table public.learner_rule_faults is 'Progress: rules broken on one task on one track.';
comment on table public.learner_sign_progress is 'Progress: one road sign for one learner, from both trainers.';
comment on table public.learner_mock_results is 'Progress: every mock test finished.';
comment on table public.learner_block_progress is 'Progress: one block of a theory lesson for one learner (best score at its revision, tries, answers shown).';
comment on table public.learner_skill_progress is 'Progress: one theory skill for one learner (its review box, answers, right first time).';
comment on table public.learner_daily_activity is 'Progress: one Nairobi day of practice on one track.';
comment on table public.learner_track_summary is 'Progress: one row per track, recomputed after every change, for lists and dashboards.';
