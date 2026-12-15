-- ===================================================
-- TABLE: public.paystack_businesses
-- ===================================================
-- The Paystack businesses DriveRush has taken money on, and from when
-- (owner, 2026-12-15: from Gonasi's Starter Business 1556840 to Gonasi
-- Systems' registered business 2142058, which pays its own bank). The
-- payments function holds one key, the latest business's; Paystack never
-- moves payments, payouts or subaccounts between businesses. So whatever
-- DriveRush recorded before the latest `since` belongs to an older
-- business: the check against Paystack leaves it out, the jobs no longer
-- ask about its subaccounts, and a school whose bank is an older
-- business's takes no payments until its bank is set again. What was
-- pending there is reconciled by hand (docs/schools/payments.md).
--
-- Rows are data, written by a migration at the switch. None (a local
-- stack, a test) means one business since always.
-- ===================================================
create table public.paystack_businesses (
  -- Paystack's business (integration) number.
  id text primary key check (id ~ '^[0-9]{3,12}$'),
  label text not null check (char_length(label) between 2 and 80),
  -- From when DriveRush's key is this business's ('-infinity': the first).
  since timestamptz not null unique
);

comment on table public.paystack_businesses is
  'The Paystack businesses DriveRush has used and from when; the latest is the one its key is for.';
