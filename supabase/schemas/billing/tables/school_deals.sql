-- ===================================================
-- TABLE: public.school_deals
-- ===================================================
-- What DriveRush keeps of each pass a learner buys through a school (owner,
-- 2026-12-03; a percentage of the school's price since 2026-12-06): a deal
-- DriveRush staff set when they create the school's account, from 10% to 50%
-- of each pass, for a term (6 months by default, the school_pass plan's
-- deal_months), subject to change. Every
-- change is a new row, told to the school the same way (an email with the
-- agreement as a PDF, and the dashboard's Agreement page).
--
-- The deal in force is the latest one that has started (private.current_deal,
-- by Kenyan date). One whose term has run out still holds until DriveRush
-- sets a new one; the nightly job tells the owner and staff 30 days before
-- (deal_ending). A school with no deal yet pays the plan's default_percent.
--
-- Append-only (private.school_deals_append_only): rows are never changed,
-- except notified_at (the server sent the notice) and acknowledged_at /
-- acknowledged_by (the owner read it), each set once by its function; never
-- removed, unless with the school itself (the test suites' clean-up).
create table public.school_deals (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  driverush_percent smallint not null check (driverush_percent between 10 and 50),
  -- Live classes (owner, 2026-12-18; docs/live/economics.md, The live
  -- deal): a school that opts in gives DriveRush this many more points of
  -- each pass, which pay for its weekly hours of live classes. Null: no
  -- live classes. The su's range and ceiling (live_settings) are checked
  -- by the functions that set it; these are the hard limits.
  live_percent smallint check (live_percent is null or live_percent between 1 and 20),
  starts_on date not null,
  ends_on date not null,
  note text check (note is null or char_length(note) between 1 and 500),
  created_by uuid references auth.users (id) on delete set null,
  -- The moment itself (clock_timestamp): two deals set in one transaction
  -- keep their order.
  created_at timestamptz not null default clock_timestamp(),
  -- The notice (email and PDF) went to the owner.
  notified_at timestamptz,
  -- The owner pressed "I've read this".
  acknowledged_at timestamptz,
  acknowledged_by uuid references auth.users (id) on delete set null,
  check (ends_on > starts_on),
  check (driverush_percent + coalesce(live_percent, 0) <= 60),
  check (acknowledged_by is null or acknowledged_at is not null)
);

-- The school's deals, newest first (the deal in force, the history).
create index school_deals_school_idx
  on public.school_deals (school_id, starts_on desc, created_at desc);
-- The nightly job: deals ending in the next 30 days.
create index school_deals_ends_idx on public.school_deals (ends_on);
create index school_deals_created_by_idx on public.school_deals (created_by);
create index school_deals_acknowledged_by_idx
  on public.school_deals (acknowledged_by) where acknowledged_by is not null;

comment on table public.school_deals is
  'What DriveRush keeps of each school pass (10% to 50% of its price), per school, for a term. Append-only; set by staff (admin_set_school_deal).';
comment on column public.school_deals.live_percent is
  'Live classes: the extra percentage of each pass DriveRush keeps while the school has live classes (null: none). Part of DriveRush''s cut at checkout (private.live_cut_kes) and of the Paystack split.';
comment on column public.school_deals.driverush_percent is
  'DriveRush''s cut of each pass a learner buys through the school, a whole percentage of the school''s price (rounded down to the shilling at checkout, private.deal_cut_kes); the school keeps the rest and pays Paystack''s fee from it.';
