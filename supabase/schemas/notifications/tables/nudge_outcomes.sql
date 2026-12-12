-- ===================================================
-- TABLE: what each nudge kind brought back, by day (owner, 2026-12-12)
-- ===================================================
-- One row per Nairobi day and nudge kind: how many were sent, and how many
-- of those learners practised within a day of it. Written by
-- private.record_nudge_outcomes at the start of each nudge run (the last
-- three days again, so a late sync still counts), read back as each kind's
-- return rate over 30 days to weigh the daily pick. A few dozen rows a day,
-- kept 90 days. No client reads it. The guide: docs/notifications.md,
-- "Nudges".
create table public.nudge_outcomes (
  day date not null,
  kind text not null,
  sent integer not null check (sent >= 0),
  returned integer not null check (returned >= 0 and returned <= sent),
  refreshed_at timestamptz not null default now(),
  primary key (day, kind)
);

comment on table public.nudge_outcomes is
  'Nudges: per day and kind, how many were sent and how many brought the learner back within a day.';
