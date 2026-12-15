-- ===================================================
-- Which Paystack business (owner, 2026-12-15; tables/paystack_businesses.sql)
-- ===================================================

-- From when DriveRush's Paystack key is the current business's: whatever
-- was recorded before is an older business's. '-infinity' with none.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: paystack_payment_issues, paystack_book_issues, schools_with_money_in_flight, start_paystack_run, paystack_expected,
--          paystack_sweep_due, subaccount_is_current, admin_paystack_check
create or replace function private.paystack_since()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(max(since), '-infinity'::timestamptz) from public.paystack_businesses;
$$;

-- Whether a subaccount is the current Paystack business's: one DriveRush
-- made before the switch is the older business's (Paystack keeps
-- subaccounts to one business). A code DriveRush has no record of is taken
-- as current.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_takes_payments, schools_with_money_in_flight, claim_paystack_jobs
create or replace function private.subaccount_is_current(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.school_subaccounts as sa
     where sa.code = p_code and sa.made_at < private.paystack_since());
$$;

revoke all on function private.paystack_since() from public;
revoke all on function private.subaccount_is_current(text) from public;
grant execute on function private.paystack_since() to service_role;
grant execute on function private.subaccount_is_current(text) to service_role;

comment on function private.paystack_since() is
  'From when the payments function''s key is the current Paystack business''s.';
comment on function private.subaccount_is_current(text) is
  'Whether a school subaccount belongs to the current Paystack business.';
