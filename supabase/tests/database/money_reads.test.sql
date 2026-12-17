-- ===================================================
-- pgTAP: the money pages' reads (owner, 2026-12-09: Supabase does the work)
-- ===================================================
-- school_statement, finance_overview, money_now and school_earnings_totals add up in
-- Postgres what the pages used to add up in the server: one school pass of
-- KES 1,000 (DriveRush 25%, Paystack's fee 15) gives the school's month its
-- row and totals, DriveRush's month its figures, and the school's tiles
-- this month's earnings. Each answers only who may read the books.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(32);

create temp table w as select tests.make_world() as j;
-- The plain split (self_enrolment.test.sql covers the fee), at a 25% deal
-- whatever the default is (school_deals.test.sql covers that).
update public.plans set limits = (limits - 'self_enrol_fee_kes') || '{"default_percent": 25}' where code = 'school_pass';
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
  (pg_temp.w('school_a')::uuid, 'MONEY', 1000, 'ACCT_money_a', 'Equity ••4321');
select tests.make_ready(pg_temp.w('school_a')::uuid);

create temp table pay as
select tests.run_as(pg_temp.w('learner_b'), format(
  'select reference from public.start_pass_checkout(%L, %L, %L)', 'school_pass', 'MONEY', pg_temp.w('a1'))) as ref;
select tests.run_as('service', format('select public.settle_payment(%L, %s, %s, ''{}'')',
  (select ref from pay), (select amount_kes from public.payments where provider_ref = (select ref from pay)), 15));

-- The month the sale is in (Nairobi's).
create temp table m as select to_char(private.nairobi_date(now()), 'YYYY-MM') as month;
-- run_as answers '' for a null.
create function pg_temp.statement(p_who text) returns jsonb language sql as $$
  select nullif(tests.run_as(p_who, format('select public.school_statement(%L, %L)',
    pg_temp.w('school_a'), (select month from m))), '')::jsonb
$$;

-- ── The school's month ─────────────────────────────────────────────────
create temp table s as select pg_temp.statement(pg_temp.w('owner_a')) as j;
select is(jsonb_array_length((select j -> 'rows' from s)), 1, 'the owner''s month has the sale');
select is((select j -> 'rows' -> 0 ->> 'kind' from s), 'sale', 'as a sale');
select is((select (j -> 'rows' -> 0 ->> 'paid')::numeric from s), 1000.00, 'the learner paid 1,000');
select is((select (j -> 'rows' -> 0 ->> 'driverushFee')::numeric from s), 250.00, 'DriveRush''s 25%');
select is((select (j -> 'rows' -> 0 ->> 'paystackFee')::numeric from s), 15.00, 'Paystack''s fee');
select is((select (j -> 'rows' -> 0 ->> 'toYou')::numeric from s), 735.00, '735 due to the school');
select is((select j -> 'rows' -> 0 ->> 'branchId' from s), pg_temp.w('a1'), 'at the branch it was sold at');
select isnt((select j -> 'rows' -> 0 ->> 'learner' from s), '', 'with the learner''s email');
select is((select (j -> 'totals' ->> 'sold')::int from s), 1, 'one sold');
select is((select (j -> 'totals' ->> 'toYou')::numeric from s), 735.00, 'the month''s total due');
select is((select (j ->> 'closing')::numeric - (j ->> 'opening')::numeric from s), 735.00,
  'the balance due grew by it');
select is(jsonb_array_length((select j -> 'byBranch' from s)), 1, 'one branch sold');
select is(pg_temp.statement(pg_temp.w('staff')) -> 'totals', (select j -> 'totals' from s), 'staff read the same');
select is(pg_temp.statement(pg_temp.w('owner_b')), null::jsonb, 'another school''s owner reads nothing');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_statement(%L, %L)',
  pg_temp.w('school_a'), '2026-13')), '22023', 'a month that is not one is refused');

-- ── DriveRush's month ──────────────────────────────────────────────────
create temp table f as
select tests.run_as(pg_temp.w('staff'), format('select public.finance_overview(%L)', (select month from m)))::jsonb as j;
select ok((select (j ->> 'balanced')::boolean from f), 'DriveRush''s book balances');
-- The figures match the book's own lines (the world has other sales too).
create temp table dr as select private.ledger_platform_book() as id;
select is((select (j -> 'figures' ->> 'sold')::numeric from f),
  (select sum(l.credit_kes) from public.journal_lines as l
     join public.ledger_accounts as a on a.id = l.account_id
     join public.journal_entries as e on e.id = l.entry_id
    where l.book_id = (select id from dr) and a.code = '2010'
      and to_char(e.entry_date, 'YYYY-MM') = (select month from m)),
  'the month''s sales are its unearned credits');
select is((select (j -> 'figures' ->> 'atPaystack')::numeric from f),
  (select sum(l.debit_kes - l.credit_kes) from public.journal_lines as l
     join public.ledger_accounts as a on a.id = l.account_id
    where l.book_id = (select id from dr) and a.code = '1020'),
  'what Paystack holds is its balance');
select is(tests.run_as(pg_temp.w('owner_a'), format('select public.finance_overview(%L)', (select month from m))),
  '', 'a school''s owner reads none of DriveRush''s books');

-- ── Where the money is today (owner, 2026-12-17) ───────────────────────
create function pg_temp.now_of(p_who text, p_school text) returns jsonb language sql as $$
  select tests.run_as(p_who, format('select public.money_now(%L)', p_school))::jsonb
$$;
create temp table n as select pg_temp.now_of(pg_temp.w('owner_a'), pg_temp.w('school_a')) as j;
select is((select (j ->> 'owed')::numeric from n), 735.00, 'Paystack owes the school its share');
select is((select (j ->> 'paidToBank')::numeric from n), 0.00, 'nothing paid to its bank yet');
select is((select j ->> 'lastPayoutOn' from n), null, 'and no payout yet');
-- Paystack pays 500 of it to the school's bank.
select private.ledger_record_settlement('money-now-1', 'ACCT_money_a', 500, 0,
  private.nairobi_date(now()), 'success', array[(select ref from pay)], '{}'::jsonb);
create temp table n2 as select pg_temp.now_of(pg_temp.w('owner_a'), pg_temp.w('school_a')) as j;
select is((select (j ->> 'paidToBank')::numeric from n2), 500.00, 'the payout is paid to its bank');
select is((select (j ->> 'owed')::numeric from n2), 235.00, 'Paystack owes the rest');
select is((select (j ->> 'lastPayoutKes')::numeric from n2), 500.00, 'the latest payout''s amount');
select is((select (j ->> 'lastPayoutOn')::date from n2), private.nairobi_date(now()), 'and its day');
select is(pg_temp.now_of(pg_temp.w('staff'), pg_temp.w('school_a')), (select j from n2), 'staff read the same');
select is((select (j ->> 'owed')::numeric from (select pg_temp.now_of(pg_temp.w('owner_b'), pg_temp.w('school_a')) as j) as x),
  0::numeric, 'another school''s owner reads only zeros');
-- DriveRush's own book: a null school.
select is((select (pg_temp.now_of(pg_temp.w('staff'), null) ->> 'owed')::numeric),
  (select sum(l.debit_kes - l.credit_kes) from public.journal_lines as l
     join public.ledger_accounts as a on a.id = l.account_id
    where l.book_id = (select id from dr) and a.code = '1020'),
  'staff read what Paystack owes DriveRush');

-- ── The school's tiles ─────────────────────────────────────────────────
create temp table t as
select * from tests.run_as(pg_temp.w('owner_a'), format(
  'select row_to_json(t)::text from public.school_earnings_totals(%L) as t', pg_temp.w('school_a'))) as r(j);
select is((select (j::jsonb ->> 'this_month_kes')::numeric from t), 735.00,
  'this month''s earnings: the share less Paystack''s fee');
select is((select (j::jsonb ->> 'this_month_learners')::int from t), 1, 'one learner paid');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_earnings_totals(%L)', pg_temp.w('school_a'))),
  '42501', 'another school''s owner is refused');

select * from finish();
rollback;
