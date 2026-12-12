-- ===================================================
-- TABLE: where each learner stood on this week's boards (owner, 2026-12-12)
-- ===================================================
-- What the nudges need to say "@kev just drove past you": a learner's place
-- this week, and their place when the job last ran. One row per learner and
-- scope (Kenya, or their school), overwritten by private.refresh_board_standings
-- once a day (the nudge job): `rank` moves into `prev_rank` when the day
-- changes, and a new week starts the rows again. Never history, so nothing to
-- prune and never bigger than this week's listed learners. No client reads
-- it. The guide: docs/leaderboards.md, "Standings for the nudges".
create table public.learner_board_standings (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'kenya': everyone listed this week; 'school': the learner's school's board.
  scope text not null check (scope in ('kenya', 'school')),
  -- The school of a 'school' row; the nil uuid on a 'kenya' one (a key part).
  school_key uuid not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  rank integer not null check (rank >= 1),
  points integer not null check (points >= 0),
  -- The place and points the last run saw (another day of the same week).
  prev_rank integer check (prev_rank is null or prev_rank >= 1),
  prev_points integer,
  ranked_on date not null,
  primary key (user_id, scope)
);
-- The rival and the next place up: walk one board by rank.
create index learner_board_standings_board_idx
  on public.learner_board_standings (scope, school_key, rank);

comment on table public.learner_board_standings is
  'Leaderboards: each learner''s place this week (Kenya, their school) and at the last run, for the nudges.';
