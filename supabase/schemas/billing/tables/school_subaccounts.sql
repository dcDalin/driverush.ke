-- ===================================================
-- TABLE: public.school_subaccounts
-- ===================================================
-- Every Paystack subaccount DriveRush made for a school (owner, 2026-12-11),
-- and what Paystack last said about it. DriveRush is the source of truth:
-- the payments function keeps each one as the database says it should be
-- (private.paystack_expected): the school's live and waiting banks active,
-- at the school's deal, under the school's name, with its owner's contact
-- and our ids in Paystack's metadata; every other one (replaced, turned
-- down, withdrawn) switched off. Paystack has no delete, so a subaccount is
-- never removed there, only switched off; here its row stays too.
--
-- A row is made the moment Paystack makes the subaccount, before the bank
-- is recorded on school_payment_settings, so one whose request the database
-- then refused is known and switched off. Paystack's own state is written
-- only from what Paystack answered (private.record_paystack_state), never
-- from what was sent. No client reads it: staff through
-- admin_school_subaccounts.
create table public.school_subaccounts (
  code text primary key check (code ~ '^ACCT_[A-Za-z0-9_]+$'),
  school_id uuid not null references public.schools (id) on delete cascade,
  -- How it came: the owner's request, su's bank, an older bank recorded
  -- when this table began, or found on Paystack with a school's id on it.
  source text not null check (source in ('bank-request', 'bank-set', 'existing', 'found')),
  made_by uuid references auth.users (id) on delete set null,
  made_at timestamptz not null default now(),
  -- What Paystack holds, as it last answered: DriveRush's percentage
  -- (percentage_charge), active, and whether someone verified it on
  -- Paystack's dashboard (its first payout waits for that; no API can).
  split_percent integer check (split_percent is null or split_percent between 0 and 100),
  active boolean,
  is_verified boolean,
  -- A digest of the details last sent and confirmed (name, contact,
  -- metadata, split, active): a change of any of them is sent again.
  applied_hash text,
  checked_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  -- The last time Paystack held something else and was put right, and what.
  fixed_at timestamptz,
  fixed text[],
  -- Paystack's number for it (its `id`), which payouts are filed under:
  -- asked once, then kept, so the hourly payout jobs make one call a school
  -- (owner, 2026-12-16).
  paystack_number text check (paystack_number is null or paystack_number ~ '^[0-9]{1,20}$')
);

create index school_subaccounts_school_idx on public.school_subaccounts (school_id, made_at desc);
create index school_subaccounts_made_by_idx on public.school_subaccounts (made_by);
create index school_subaccounts_checked_idx on public.school_subaccounts (checked_at);

comment on table public.school_subaccounts is
  'Every Paystack subaccount made for a school and what Paystack last said of it; kept in step by the payments function (DriveRush is the source of truth).';
comment on column public.school_subaccounts.split_percent is
  'Paystack''s percentage_charge as it last answered: DriveRush''s percentage of each payment (Paystack''s dashboard lists the school''s, 100 minus this).';
