-- ===================================================
-- pgTAP: moving to another Paystack business (owner, 2026-12-15)
-- ===================================================
-- DriveRush moved from Gonasi's Starter Business (1556840) to Gonasi
-- Systems' registered one (2142058). Paystack moves nothing between
-- businesses and the payments function holds the new key only, so what
-- DriveRush recorded before the switch is the old business's: the check
-- leaves it out (no false alarms), the jobs stop asking about the old
-- subaccounts, and a school on an old bank takes no payments until its
-- bank is set again. With no business recorded (a local stack) nothing
-- changes. Everything is rolled back.
-- ===================================================
begin;

select plan(22);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
alter table public.payments disable trigger payments_post_to_ledger;

-- The switch, on Thursday 19 September 2030 at 09:00 in Nairobi.
create function pg_temp.at() returns timestamptz language sql as $$ select timestamptz '2030-09-19 06:00:00+00' $$;

-- ── Before any switch ──────────────────────────────────────────────────
delete from public.paystack_businesses;
select is(private.paystack_since(), '-infinity'::timestamptz, 'no business recorded: one business since always');

-- A school paying on a bank made before the switch.
select tests.make_paying(pg_temp.w('school_a')::uuid);
insert into public.school_subaccounts (code, school_id, source, made_at)
select ps.paystack_subaccount_code, ps.school_id, 'existing', pg_temp.at() - interval '10 days'
  from public.school_payment_settings as ps where ps.school_id = pg_temp.w('school_a')::uuid;
create function pg_temp.old_code() returns text language sql as $$
  select paystack_subaccount_code from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid $$;
-- Take the demo prefix off, so the payout jobs would ask about it.
update public.school_payment_settings set paystack_subaccount_code = 'ACCT_old_a' where school_id = pg_temp.w('school_a')::uuid;
update public.school_subaccounts set code = 'ACCT_old_a', checked_at = null
 where school_id = pg_temp.w('school_a')::uuid and source = 'existing';

select is(private.subaccount_is_current('ACCT_old_a'), true, 'its subaccount is current');
select is(private.school_takes_payments(pg_temp.w('school_a')::uuid), true, '...the school takes payments');
-- A payout of its still on its way: money in flight.
insert into public.paystack_settlements (paystack_id, school_id, subaccount_code, amount_kes, settled_on, status)
values ('switch-pending', pg_temp.w('school_a')::uuid, 'ACCT_old_a', 100, date '2030-09-18', 'pending');
create function pg_temp.asked() returns boolean language sql as $$
  select pg_temp.w('school_a')::uuid in (select private.schools_with_money_in_flight(pg_temp.at() + interval '2 hours')) $$;
select ok(pg_temp.asked(), '...its payouts are asked for');
select ok(exists (select 1 from private.paystack_expected(pg_temp.w('school_a')::uuid) where code = 'ACCT_old_a'),
  '...and the sync keeps it in step');

-- ── The switch ─────────────────────────────────────────────────────────
insert into public.paystack_businesses (id, label, since) values
  ('1556840', 'Gonasi (Starter Business)', '-infinity'),
  ('2142058', 'Gonasi Systems, trading as DriveRush', pg_temp.at());

select is(private.paystack_since(), pg_temp.at(), 'the latest business''s since is the switch');
select is(private.subaccount_is_current('ACCT_old_a'), false, 'a subaccount made before it is the old business''s');
select is(private.subaccount_is_current('ACCT_nobody_knows'), true, 'one DriveRush has no record of is taken as current');
select is(private.school_takes_payments(pg_temp.w('school_a')::uuid), false,
  'a school on the old business''s bank takes no payments until its bank is set again');
select ok(not pg_temp.asked(), 'the new key is never asked for the old subaccount''s payouts');
select ok(not exists (select 1 from private.paystack_expected(pg_temp.w('school_a')::uuid) where code = 'ACCT_old_a'),
  'nor does the sync try to keep it in step');
update public.school_payment_settings set paystack_sync_requested_at = null;
update public.school_subaccounts set checked_at = now();
update public.school_subaccounts set checked_at = null where code = 'ACCT_old_a';
select is(private.paystack_sweep_due(), false, 'an unchecked old subaccount does not wake the sweep');

-- Its bank set again on the new business: a new subaccount, after the switch.
insert into public.school_subaccounts (code, school_id, source, made_at)
values ('ACCT_new_a', pg_temp.w('school_a')::uuid, 'bank-set', pg_temp.at() + interval '1 hour');
update public.school_payment_settings set paystack_subaccount_code = 'ACCT_new_a' where school_id = pg_temp.w('school_a')::uuid;
select is(private.school_takes_payments(pg_temp.w('school_a')::uuid), true, 'with its bank set again it takes payments');
select ok(pg_temp.asked(), '...and its new payouts are asked for');

-- ── The check leaves the old business out ──────────────────────────────
create function pg_temp.ours(p_ref text, p_at timestamptz, p_school text default null) returns void language sql as $$
  insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, school_id, school_share_kes,
                               provider, provider_ref, status, fee_kes, created_at, settled_at)
  select pg_temp.w('learner_free')::uuid, p.id,
         case when p_school is null then 1200 else 100 end, case when p_school is null then 1200 else 35 end,
         pg_temp.w(p_school)::uuid, case when p_school is null then 0 else 65 end,
         'paystack', p_ref, 'succeeded', 18, p_at, p_at
    from public.plans as p where p.code = case when p_school is null then 'learner_pass' else 'school_pass' end
$$;
-- Paid on the old business two days before the switch, never paid out here.
select pg_temp.ours('dr_sw_old', pg_temp.at() - interval '6 days');
select pg_temp.ours('dr_sw_old_school', pg_temp.at() - interval '6 days', 'school_a');
-- Paid on the new business, not seen at Paystack.
select pg_temp.ours('dr_sw_new', pg_temp.at() + interval '1 day');
-- An old payout, imported before the switch, short of its sales.
insert into public.paystack_settlements (paystack_id, amount_kes, settled_on, status, expected_kes, payment_refs, imported_at)
values ('P_sw_old', 10, (pg_temp.at() - interval '1 day')::date, 'success', 1182, '{dr_sw_old}', pg_temp.at() - interval '1 hour');
-- A new payout, imported after, short of its sales.
insert into public.paystack_settlements (paystack_id, amount_kes, settled_on, status, expected_kes, payment_refs, imported_at)
values ('P_sw_new', 10, (pg_temp.at() + interval '2 days')::date, 'success', 1182, '{dr_sw_new}', pg_temp.at() + interval '2 days');

-- Six days on: Paystack (the new business) has never heard of the old payments.
create temp table c as select private.record_paystack_check(
  pg_temp.at() - interval '1 day', pg_temp.at() + interval '5 days 21 hours', '[]'::jsonb, null, '{}',
  pg_temp.at() + interval '6 days') as id;
create function pg_temp.kinds(p_ref text) returns text language sql as $$
  select coalesce(string_agg(e ->> 'kind', ',' order by e ->> 'kind'), '')
    from public.paystack_checks as k, jsonb_array_elements(k.issues) as e
   where k.id = (select id from c) and (e ->> 'reference' = p_ref or e ->> 'payout' = p_ref)
$$;
select is(pg_temp.kinds('dr_sw_old'), '', 'an old business''s payment is not called missing at the new one, nor unpaid out');
select is(pg_temp.kinds('dr_sw_old_school'), '', '...nor a school''s');
select is(pg_temp.kinds('P_sw_old'), '', 'an old business''s payout is not judged');
select is(pg_temp.kinds('dr_sw_new'), 'settled_not_paid', 'the new business''s payments are checked as ever');
select is(pg_temp.kinds('P_sw_new'), 'payout_differs', '...and its payouts');

-- Staff see which business the check is about, and from when.
select is(tests.value_as(pg_temp.w('staff'), $$select public.admin_paystack_check() ->> 'business'$$), '2142058',
  'the console names the current business');
select is(tests.value_as(pg_temp.w('staff'), $$select (public.admin_paystack_check() ->> 'business_since')::timestamptz = timestamptz '2030-09-19 06:00:00+00'$$),
  'true', '...and when DriveRush moved to it');

-- No client reads the businesses.
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.paystack_businesses'), '42501',
  'no client reads the businesses, staff included');

select * from finish();
rollback;
