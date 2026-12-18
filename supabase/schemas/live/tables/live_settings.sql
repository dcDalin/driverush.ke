-- ===================================================
-- TABLE: public.live_settings
-- ===================================================
-- The su's settings for live classes (owner, 2026-12-18;
-- docs/live/economics.md): the live deal's percentage (the extra share of
-- each school pass a school gives DriveRush for live classes), its range
-- and the ceiling on a deal plus it, and the weekly hours formula's
-- numbers (s, c, the class cap, the minimum, the first month). One row (a
-- check on a constant key), made by its migration; changed only by
-- admin_set_live_settings (the su), each change in platform_audit_events.
-- A change never alters a deal or a payment: the live percentage is fixed
-- on each deal and each payment; s and c apply to the hours at once.
create table public.live_settings (
  id boolean primary key default true check (id),
  -- The live percentage a school starts from (staff may set another in range).
  live_percent_default smallint not null default 10,
  live_percent_min smallint not null default 1,
  live_percent_max smallint not null default 20,
  -- A deal's percentage plus its live percentage, at most (60 is the hard limit).
  total_percent_max smallint not null default 60,
  -- s: the share of the live money spent on hours.
  spend_share numeric(3, 2) not null default 0.50,
  -- c: what one learner-hour costs DriveRush, KES (the spike measures it).
  learner_hour_kes numeric(6, 2) not null default 1.50,
  -- The largest class.
  max_learners smallint not null default 200,
  -- The fewest class-hours a week a school with live money gets.
  min_weekly_class_hours numeric(3, 1) not null default 1.0,
  -- Weeks after a school opts in during which every running pass counts as
  -- if it carried the live part (DriveRush pays).
  first_month_weeks smallint not null default 4,
  -- How long a recording is kept.
  recording_days smallint not null default 30,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (live_percent_min between 1 and 20),
  check (live_percent_max between live_percent_min and 20),
  check (live_percent_default between live_percent_min and live_percent_max),
  check (total_percent_max between 20 and 60),
  check (spend_share > 0 and spend_share <= 1),
  check (learner_hour_kes > 0 and learner_hour_kes <= 100),
  check (max_learners between 2 and 500),
  check (min_weekly_class_hours between 0 and 10),
  check (first_month_weeks between 0 and 12),
  check (recording_days between 1 and 365)
);

create index live_settings_updated_by_idx on public.live_settings (updated_by)
  where updated_by is not null;

comment on table public.live_settings is
  'The su''s settings for live classes: the live deal''s percentage, range and ceiling, and the weekly hours formula (docs/live/economics.md). One row; admin_set_live_settings.';
