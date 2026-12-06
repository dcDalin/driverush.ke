-- ===================================================
-- TABLE: public.price_offers
-- ===================================================
-- A price the DriveRush su runs on one of DriveRush's own passes for a while
-- (owner, 2026-12-06): the launch's KES 10 first month, and whatever comes
-- after it. The plan's price_kes stays the list price, shown struck out;
-- while an offer is live (started, not ended, not stopped) checkout charges
-- the offer's price instead (private.current_price) and the payment keeps
-- which offer it got. Never on a school's pass: a school's price is its
-- owner's.
--
-- At most one live or scheduled offer per plan at any moment (checked by
-- private.admin_create_price_offer). ends_at null runs until the su stops it.
-- Rows are never removed; stopping one sets stopped_at.
create table public.price_offers (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id),
  price_kes integer not null check (price_kes between 1 and 100000),
  label text not null check (char_length(label) between 2 and 40),
  starts_at timestamptz not null,
  ends_at timestamptz,
  stopped_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  stopped_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  check (ends_at is null or ends_at > starts_at)
);

create index price_offers_plan_idx on public.price_offers (plan_id, starts_at desc);
create index price_offers_created_by_idx on public.price_offers (created_by);
create index price_offers_stopped_by_idx on public.price_offers (stopped_by) where stopped_by is not null;

comment on table public.price_offers is
  'A promo price the su runs on an own pass for a window (e.g. KES 10 at launch). Checkout charges it while live. su writes only.';
