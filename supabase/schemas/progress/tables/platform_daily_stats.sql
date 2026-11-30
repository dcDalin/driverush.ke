-- ===================================================
-- TABLE: public.platform_daily_stats (owner, 2026-11-30)
-- ===================================================
-- One row per Nairobi day, written by the nightly job: the platform's
-- numbers as they stood, kept for good (raw events go after 180 days). The
-- console's Insights read today live and earlier days from here.
create table public.platform_daily_stats (
  day date primary key,
  active_learners integer not null default 0,
  signups integer not null default 0,
  minutes integer not null default 0,
  attempts integer not null default 0,
  levels_done integer not null default 0,
  paying_learners integer not null default 0,
  ready_learners integer not null default 0,
  taken_at timestamptz not null default now()
);

comment on table public.platform_daily_stats is
  'The platform''s numbers per Nairobi day, snapshotted nightly and kept for good.';
