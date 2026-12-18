-- ===================================================
-- TABLE: public.payments
-- ===================================================
-- Every payment a learner starts for a pass (owner, 2026-11-25): a public
-- pass, a pass through their driving school, or an extension. Paystack takes
-- the money on its checkout page; provider_ref is our own reference, sent to
-- Paystack, so the webhook and the return page find the row and settling it
-- twice changes nothing (unique (provider, provider_ref)).
--
-- A school pass is split at source: Paystack settles school_share_kes to the
-- school's bank (its subaccount) and driverush_share_kes to DriveRush. The
-- amounts are fixed when the checkout starts, from the school's price and its
-- deal's percentage (deal_percent, private.deal_cut_kes), so a later price or
-- deal change never alters a payment.
--
-- Written by start_pass_checkout (pending) and the payment flow (service
-- role) only.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payer_user_id uuid references auth.users (id) on delete set null,
  -- The school the learner paid through (its share is school_share_kes).
  school_id uuid references public.schools (id) on delete set null,
  branch_id uuid references public.school_branches (id) on delete set null,
  plan_id uuid references public.plans (id),
  amount_kes integer not null check (amount_kes > 0),
  driverush_share_kes integer not null check (driverush_share_kes > 0),
  school_share_kes integer not null default 0 check (school_share_kes >= 0),
  -- Paystack's fee, known once settled. DriveRush pays it on its own passes
  -- (bearer: account); on a school pass it comes out of the school's share
  -- (bearer: subaccount), so DriveRush always receives its whole share.
  fee_kes numeric(10, 2) check (fee_kes is null or fee_kes >= 0),
  -- A school pass the school did not bring (owner, 2026-12-05): the learner
  -- joined by themselves, so amount_kes is the school's price plus this fee,
  -- and driverush_share_kes is the deal's cut plus the fee less
  -- self_enrol_cover_kes, the part left with the school for Paystack's fee
  -- on it (billing/functions/self_enrolment.sql). 0 otherwise.
  self_enrol_fee_kes integer not null default 0 check (self_enrol_fee_kes >= 0),
  self_enrol_cover_kes integer not null default 0,
  -- The school's deal when the checkout started (owner, 2026-12-06): the
  -- percentage of the school's price DriveRush kept. Null on an own pass and
  -- on rows written outside start_pass_checkout (seeds, tests).
  deal_percent smallint check (deal_percent is null or deal_percent between 10 and 50),
  -- Live classes (owner, 2026-12-18): the school's live percentage when the
  -- checkout started and the shillings it came to (private.live_cut_kes,
  -- rounded down). live_share_kes is inside driverush_share_kes (so the
  -- split's sum is unchanged) and funds the school's weekly live hours
  -- (private.live_allowance). 0 and null on an own pass and when the
  -- school had no live classes.
  live_percent smallint check (live_percent is null or live_percent between 1 and 20),
  live_share_kes integer not null default 0 check (live_share_kes >= 0),
  -- The learner picked branch_id on /pass (owner, 2026-12-05: optional);
  -- false when it came from their invite or enrolment, or was the school's
  -- first open branch because they left it. A self-joined learner's link
  -- keeps which (school_student_links.branch_choice).
  branch_picked boolean not null default false,
  -- How long the pass runs, fixed when the checkout starts (owner,
  -- 2026-12-06: a calendar month, or three), so a plan changed while the
  -- learner is on Paystack never changes what they bought. Null only on rows
  -- written outside start_pass_checkout (seeds, tests): settling then uses
  -- the plan's period.
  period interval check (period is null or period > interval '0'),
  -- The plan's list price when the checkout started, and the su's price
  -- offer it was charged at instead, if any (price_offers): amount_kes is
  -- what they paid. Null on a school pass and on rows written outside
  -- start_pass_checkout.
  list_price_kes integer check (list_price_kes is null or list_price_kes >= 0),
  price_offer_id uuid references public.price_offers (id),
  provider text not null check (char_length(provider) between 2 and 40),
  provider_ref text,
  status public.payment_status not null default 'pending',
  raw jsonb,
  -- Paystack's checkout page for this try, so a second Buy within minutes
  -- goes back to it instead of starting another (server only).
  checkout_url text check (checkout_url is null or checkout_url ~ '^https://'),
  -- When the payment-reconcile job next asks Paystack about a payment still
  -- pending (owner, 2026-12-09: a missed webhook settles within the quarter
  -- hour): half an hour after the checkout, two hours after that, then once
  -- a day for a week (private.claim_payment_checks). checks counts the asks.
  next_check_at timestamptz default (now() + interval '30 minutes'),
  checks smallint not null default 0 check (checks >= 0),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  check (driverush_share_kes + school_share_kes = amount_kes),
  check ((school_share_kes > 0) = (school_id is not null)),
  check (self_enrol_cover_kes between 0 and self_enrol_fee_kes),
  check (self_enrol_fee_kes = 0 or school_id is not null),
  check (live_share_kes <= driverush_share_kes),
  check (live_share_kes = 0 or school_id is not null),
  check (live_share_kes = 0 or live_percent is not null),
  check ((status in ('succeeded', 'refunded')) = (settled_at is not null)),
  unique (provider, provider_ref)
);

create index payments_payer_idx on public.payments (payer_user_id);
create index payments_school_idx on public.payments (school_id, settled_at);
create index payments_branch_idx on public.payments (branch_id);
create index payments_plan_idx on public.payments (plan_id);
create index payments_price_offer_idx on public.payments (price_offer_id) where price_offer_id is not null;
-- The console's payments list (newest first) and its month totals (by when
-- the money settled).
create index payments_created_idx on public.payments (created_at desc, id desc);
create index payments_settled_idx on public.payments (settled_at) where settled_at is not null;
-- The pending payments due a check, for the every-quarter-hour job: only
-- pending Paystack rows are in it, so it stays a handful of rows.
create index payments_due_check_idx on public.payments (next_check_at)
  where status = 'pending' and provider = 'paystack' and next_check_at is not null;

comment on table public.payments is
  'Learner payments for passes (Paystack). A school pass carries the school''s share, split at source. Service role writes only.';
