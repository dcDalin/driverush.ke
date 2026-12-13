-- ===================================================
-- TABLES: points and leaderboards (owner, 2026-12-03)
-- ===================================================
-- Every 1% a learner scores is 10 points: a driving task's best score (0 to
-- 1,000, shown as a percentage) rounded to the percent and times 10, and a
-- theory lesson's best score (0 to 100) times 10. Points are a learner's,
-- not a track's: a task counts its best on any of their tracks, and a best
-- is never taken back (a reset or an ended pass leaves the points). This
-- week's points are what the bests rose by since Monday 00:00 in Nairobi:
-- a new best adds only the difference.
--
-- Written only by private.raise_points (from each event, by when it
-- happened) and private.refresh_learner_points (after every progress
-- refresh). No client reads them: the leaderboard functions show a name,
-- a school and points, never an id. The guide: docs/leaderboards.md.

-- One task or lesson for one learner: its best in points, ever, and what
-- the best was before the week in week_start began (week_base). The week's
-- gain is best - week_base while week_start is this week; an item untouched
-- this week gained nothing.
create table public.learner_point_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('board', 'theory')),
  -- A catalog challenge (board) or lesson level (theory).
  item_id text not null check (char_length(item_id) between 1 and 80),
  best smallint not null default 0 check (best between 0 and 1000),
  week_start date not null,
  week_base smallint not null default 0 check (week_base between 0 and 1000),
  best_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, item_id),
  check (week_base <= best)
);

-- A learner's points, all time: what the all-time boards rank.
create table public.learner_points (
  user_id uuid primary key references auth.users (id) on delete cascade,
  board_points integer not null default 0 check (board_points >= 0),
  theory_points integer not null default 0 check (theory_points >= 0),
  total_points integer generated always as (board_points + theory_points) stored,
  -- Minutes practised on the sign trainers and the theory drill (owner,
  -- 2026-12-13): the practice board, its own scale, never in the total.
  practice_points integer not null default 0 check (practice_points >= 0),
  -- When the points last changed: on a tie, who got there first is shown first.
  changed_at timestamptz not null default now()
);
create index learner_points_board_idx on public.learner_points (board_points desc) where board_points > 0;
create index learner_points_theory_idx on public.learner_points (theory_points desc) where theory_points > 0;
create index learner_points_total_idx on public.learner_points (total_points desc) where total_points > 0;
create index learner_points_practice_idx on public.learner_points (practice_points desc) where practice_points > 0;

-- A learner's points gained in one week (Monday, Nairobi): what the weekly
-- boards rank. A row per week a learner raised a best, kept as history.
create table public.learner_points_week (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  board_gain integer not null default 0 check (board_gain >= 0),
  theory_gain integer not null default 0 check (theory_gain >= 0),
  total_gain integer generated always as (board_gain + theory_gain) stored,
  -- Minutes practised on signs and the drill that week.
  practice_gain integer not null default 0 check (practice_gain >= 0),
  changed_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
create index learner_points_week_board_idx on public.learner_points_week (week_start, board_gain desc);
create index learner_points_week_theory_idx on public.learner_points_week (week_start, theory_gain desc);
create index learner_points_week_total_idx on public.learner_points_week (week_start, total_gain desc);
create index learner_points_week_practice_idx on public.learner_points_week (week_start, practice_gain desc);

comment on table public.learner_point_items is
  'Points: one task or lesson for one learner, its best in points ever and before this week.';
comment on table public.learner_points is
  'Points: a learner''s points, all time (board, theory, both), for the leaderboards.';
comment on table public.learner_points_week is
  'Points: a learner''s points gained in one Nairobi week (from Monday), for the weekly leaderboards.';
