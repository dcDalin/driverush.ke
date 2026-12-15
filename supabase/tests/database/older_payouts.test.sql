-- ===================================================
-- pgTAP: an older Paystack business's payouts, recorded by hand (owner,
-- 2026-12-15)
-- ===================================================
-- DriveRush moved Paystack business, and the payments function's new key
-- cannot ask the old one about its payouts: a school paid by the old
-- business would read "Paystack owes you" for money already in its bank.
-- The su records each such payout from the old business's dashboard, and
-- it is posted exactly as an imported one: the school's book moves it from
-- "Due from Paystack" to "Paid to your bank", the payout is checked
-- against its sales, and the statement traces every pass to the payout
-- that paid it. Only an older business's, only its payments, only once.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(35);

create temp table w as select tests.make_world() as j;
update public.plans set limits = (limits - 'self_enrol_fee_kes') || '{"default_percent": 25}' where code = 'school_pass';
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
  (pg_temp.w('school_a')::uuid, 'OLDPAY', 1000, 'ACCT_oldpay_a', 'Equity ••4321');
select tests.make_ready(pg_temp.w('school_a')::uuid);

-- A school pass of KES 1,000 on the old business: DriveRush 250, Paystack 15, the school 735.
create temp table pay as
select tests.run_as(pg_temp.w('learner_b'), format(
  'select reference from public.start_pass_checkout(%L, %L, %L)', 'school_pass', 'OLDPAY', pg_temp.w('a1'))) as ref;
select tests.run_as('service', format('select public.settle_payment(%L, %s, %s, ''{}'')',
  (select ref from pay), (select amount_kes from public.payments where provider_ref = (select ref from pay)), 15));
create function pg_temp.ref() returns text language sql as $$ select ref from pay $$;

-- Then DriveRush moves business.
delete from public.paystack_businesses;
insert into public.paystack_businesses (id, label, since) values
  ('1556840', 'The older business', '-infinity'),
  ('2142058', 'The current business', now() + interval '1 second');

create function pg_temp.book_balance(p_school text, p_code text) returns numeric language sql as $$
  select coalesce((select t.balance_kes from public.ledger_trial_balance(
            case when p_school is null then private.ledger_platform_book()
                 else private.ledger_school_book(p_school::uuid) end,
            private.nairobi_date(now())) as t where t.code = p_code), 0)
$$;
-- Null when it is recorded (and kept), else the refusal's SQLSTATE.
create function pg_temp.record(p_who text, p_school text, p_business text, p_id text, p_day text, p_kes text, p_refs text)
returns text language plpgsql as $$
declare
  v_sql text := format('select public.admin_record_payout(%s, %L, %L, %s, %s, %L::text[])',
    coalesce(quote_literal(p_school) || '::uuid', 'null'), p_business, p_id, p_day, p_kes, p_refs);
  v_state text := tests.sqlstate_as(p_who, v_sql);
begin
  if v_state <> 'ok' then
    return v_state;
  end if;
  perform tests.run_as(p_who, v_sql);
  return null;
end;
$$;
create function pg_temp.today() returns text language sql as $$ select quote_literal(private.nairobi_date(now())) || '::date' $$;

select is(pg_temp.book_balance(pg_temp.w('school_a'), '1020'), 735.00, 'before: the school''s book says Paystack owes it 735');
create function pg_temp.due(p_payee text) returns numeric language sql as $$
  select (select sum((r ->> 'due_kes')::numeric) from jsonb_array_elements(nullif(tests.run_as(pg_temp.w('staff'),
    'select coalesce(jsonb_agg(d), ''[]'') from public.admin_older_payouts_due() as d'), '')::jsonb) as r
   where r ->> 'payee' = p_payee and r ->> 'reference' = pg_temp.ref())
$$;
select is(pg_temp.due('school'), 735.00, 'the to-do list: the school''s 735 waits for its payout');
select is(pg_temp.due('driverush'), 250.00, '...and DriveRush''s 250 (its share less nothing: the school bore the fee)');

-- ── The school's payout ────────────────────────────────────────────────
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '1556840', '900001', pg_temp.today(), '735',
  format('{%s}', pg_temp.ref())), null, 'su records the older business''s payout to the school');
create temp table st as select * from public.paystack_settlements where paystack_id = '900001';
select is((select school_id from st), pg_temp.w('school_a')::uuid, 'as the school''s payout');
select is((select status from st), 'success', 'paid');
select is((select expected_kes from st), 735.00, 'its sales add up to it');
select is((select raw ->> 'source' from st), 'by_hand', 'marked as recorded by hand');
select is((select raw ->> 'business' from st), '1556840', 'from the older business');
select isnt((select entry_id from st), null, 'and posted');
select is(pg_temp.book_balance(pg_temp.w('school_a'), '1020'), 0.00, 'after: Paystack owes the school nothing');
select is(pg_temp.book_balance(pg_temp.w('school_a'), '1010'), 735.00, '...and 735 is paid to its bank');
select is(pg_temp.due('school'), null, 'the school''s share leaves the to-do list');
select ok(exists (select 1 from public.platform_audit_events
                   where action = 'older_payout_recorded' and detail ->> 'paystack_id' = '900001'),
  'the record is audited');

-- ── Refused ────────────────────────────────────────────────────────────
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '1556840', '900001', pg_temp.today(), '735',
  format('{%s}', pg_temp.ref())), 'P0001', 'the same payout twice');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '2142058', '900002', pg_temp.today(), '735',
  format('{%s}', pg_temp.ref())), 'P0001', 'a payout of the current business (the jobs import those)');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '9999999', '900002', pg_temp.today(), '735',
  format('{%s}', pg_temp.ref())), 'P0001', 'a business DriveRush never had');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '1556840', '900002',
  quote_literal(private.nairobi_date(now()) + 1) || '::date', '735', format('{%s}', pg_temp.ref())), 'P0001', 'a payout in the future');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '1556840', '900002', pg_temp.today(), '0',
  format('{%s}', pg_temp.ref())), '22023', 'no amount');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '1556840', '900002', pg_temp.today(), '1.005',
  format('{%s}', pg_temp.ref())), '22023', 'part of a cent');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '1556840', '900002', pg_temp.today(), '735', '{}'),
  'P0001', 'no payments it paid out');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '1556840', 'PO_12', pg_temp.today(), '735',
  format('{%s}', pg_temp.ref())), '22023', 'not a Paystack payout number');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_a'), '1556840', '900002', pg_temp.today(), '735',
  '{dr_nobody}'), 'P0001', 'a payment that is not ours');
select is(pg_temp.record(pg_temp.w('su'), pg_temp.w('school_b'), '1556840', '900002', pg_temp.today(), '735',
  format('{%s}', pg_temp.ref())), 'P0001', 'another school''s payment');

-- ── DriveRush's payout of the same sale ────────────────────────────────
-- The import saw it before the switch, while Paystack still had it pending.
select tests.run_as('service', format(
  'select public.ledger_record_settlement(%L, null, 250, 0, %s, %L, %L::text[], ''{}'')',
  '900003', pg_temp.today(), 'pending', format('{%s}', pg_temp.ref())));
select is(pg_temp.due('driverush'), 250.00, 'a pending payout is not in the books: DriveRush''s 250 still waits');
create temp table owed as select pg_temp.book_balance(null, '1020') as kes;
select is(pg_temp.record(pg_temp.w('su'), null, '1556840', '900003', pg_temp.today(), '250',
  format('{%s}', pg_temp.ref())), null, 'su completes DriveRush''s pending payout by hand');
select is((select count(*)::int || ' ' || min(status) || ' ' || (min(entry_id::text) is not null)::text
             from public.paystack_settlements where paystack_id = '900003' and school_id is null),
  '1 success true', 'the same payout, now paid and posted');
select is((select kes from owed) - pg_temp.book_balance(null, '1020'), 250.00,
  'Paystack owes DriveRush 250 less: the payout is posted once');
select is(pg_temp.record(pg_temp.w('su'), null, '1556840', '900003', pg_temp.today(), '250',
  format('{%s}', pg_temp.ref())), 'P0001', 'and once paid, it is not recorded again');
select is((select expected_kes from public.paystack_settlements where paystack_id = '900003' and school_id is null), 250.00,
  'DriveRush''s share of the sale is what it expects');
select is(pg_temp.due('driverush'), null, 'and so does DriveRush''s');

-- ── The school's statement traces it ───────────────────────────────────
create temp table s as
select nullif(tests.run_as(pg_temp.w('owner_a'), format('select public.school_statement(%L, %L)',
  pg_temp.w('school_a'), to_char(private.nairobi_date(now()), 'YYYY-MM'))), '')::jsonb as j;
create function pg_temp.line(p_kind text) returns jsonb language sql as $$
  select r from s, jsonb_array_elements(s.j -> 'rows') as r where r ->> 'kind' = p_kind limit 1
$$;
select is(pg_temp.line('sale') ->> 'paidOutBy', '900001', 'the pass says which payout paid it');
select is((pg_temp.line('payout') ->> 'payoutPasses')::int || ' ' || (pg_temp.line('payout') ->> 'byHand'), '1 true',
  'the payout says how many passes it paid, and that DriveRush copied it');
select is((select (j -> 'rows' -> 0 ->> 'owedAfter')::numeric = (j ->> 'closing')::numeric from s), true,
  'the newest line''s running balance is the month''s closing balance');

-- The check against Paystack leaves a hand-recorded older payout alone.
select is((select count(*)::int from public.paystack_checks as k, jsonb_array_elements(k.issues) as e
            where k.id = private.record_paystack_check(now() - interval '1 day', now(), '[]'::jsonb, null, '{}', now() + interval '1 day')
              and e ->> 'payout' in ('900001', '900003')), 0,
  'the nightly check does not judge it');

select * from finish();
rollback;
