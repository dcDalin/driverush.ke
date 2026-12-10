-- ===================================================
-- TABLES: what DriveRush spends, and the targets it holds itself to
-- ===================================================
-- Unit economics (owner, 2026-12-10: "we want to obsess over our unit
-- economics so we can properly grow"). The database knows every shilling
-- learners pay; what it costs to win them and to run DriveRush the su types
-- in on the console's Unit economics page, at any cadence (a day, a week, a
-- month, any range), under categories the su keeps up to date. The targets
-- the page holds each customer category to (CAC at most 1/6 of LTV, the
-- ACV rule, payback ...) are the su's too. No client touches these tables:
-- every read and write is a su-only function (economics/functions/).

-- A kind of spend. `kind` says what it is for: winning customers
-- (acquisition, counted in CAC) or running DriveRush (running, counted in
-- gross margin). `segment` says whose: direct learners, driving schools, or
-- shared (split between the two on the page). `channel` ties an acquisition
-- category to how a learner first came (private.acquisition_channel, a
-- friend's invite), so CAC can be read per channel.
create table public.cost_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  kind text not null check (kind in ('acquisition', 'running')),
  segment text not null check (segment in ('learners', 'schools', 'shared')),
  channel text check (channel is null or channel in ('ads_meta', 'ads_tiktok', 'campaign', 'friend', 'direct')),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (channel is null or (kind = 'acquisition' and segment <> 'schools'))
);

create unique index cost_categories_name_idx on public.cost_categories (lower(btrim(name)));
create index cost_categories_created_by_idx on public.cost_categories (created_by);

-- One amount spent over a range of Nairobi days, both ends included (a day,
-- a week, a month, or any range up to a year). A window that covers part of
-- the range counts that part, day by day. `utm_campaign` names the ad
-- campaign it paid for (learner_acquisition.utm_campaign). Removed entries
-- are kept (deleted_at) so the audit trail still points at something.
create table public.cost_entries (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.cost_categories (id),
  starts_on date not null,
  ends_on date not null,
  amount_kes integer not null check (amount_kes between 1 and 100000000),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) between 1 and 120),
  note text check (note is null or char_length(note) <= 280),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (ends_on >= starts_on and ends_on - starts_on <= 366)
);

create index cost_entries_range_idx on public.cost_entries (starts_on, ends_on) where deleted_at is null;
create index cost_entries_category_idx on public.cost_entries (category_id);
create index cost_entries_created_by_idx on public.cost_entries (created_by);
create index cost_entries_updated_by_idx on public.cost_entries (updated_by);

-- A target the page holds one customer category to. `direction` says which
-- way is better; `target` is where it turns green and `floor` where it turns
-- red (amber between). `low` is the lower edge of a band (the ACV rule: CAC
-- between 50% and 75% of ACV): under it the page says there is room to
-- spend more. The rows are reference data (a migration); the su changes the
-- numbers, never the rows.
create table public.economics_targets (
  segment text not null check (segment in ('learners', 'schools')),
  metric text not null check (metric ~ '^[a-z]+(_[a-z]+)*$' and char_length(metric) <= 40),
  direction text not null check (direction in ('higher', 'lower')),
  target numeric(12, 4) not null,
  floor numeric(12, 4) not null,
  low numeric(12, 4),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (segment, metric),
  check ((direction = 'higher' and floor <= target) or (direction = 'lower' and floor >= target)),
  check (low is null or low <= target)
);

create index economics_targets_updated_by_idx on public.economics_targets (updated_by);

comment on table public.cost_categories is
  'What DriveRush spends on: acquisition (CAC) or running costs (margin), for learners, schools or shared. The su keeps them.';
comment on table public.cost_entries is
  'Money spent in a category over a range of days, typed in by the su; counted pro rata by day in any window.';
comment on table public.economics_targets is
  'The su''s targets for each customer category''s unit economics (LTV:CAC, the ACV rule, payback, margin ...).';
