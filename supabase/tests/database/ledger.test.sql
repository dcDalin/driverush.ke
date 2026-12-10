-- ===================================================
-- pgTAP: the ledger (owner, 2026-11-28: proper accounting)
-- ===================================================
-- A settled payment posts balanced entries in DriveRush's book and, for a
-- school pass, the school's statement; a pass is earned over its days; a
-- refund and a chargeback post their reversal; entries are never changed;
-- the same event posts once; nothing is dated in a closed month; and each
-- person reads only the books that are theirs. now() is fixed inside the
-- transaction, so dates compare exactly.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(39);

create temp table w as select tests.make_world() as j;
-- The plain split: the learners here pay by code, so the self-enrolment fee
-- (owner, 2026-12-05) is switched off for this file; self_enrolment.test.sql
-- covers it. The books are worked at a 25% deal, whatever the default is
-- (school_deals.test.sql covers that).
update public.plans set limits = (limits - 'self_enrol_fee_kes') || '{"default_percent": 25}' where code = 'school_pass';
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.checkout(p_user text, p_plan text, p_code text default null, p_branch text default null)
returns text language sql as $$
  select tests.run_as(p_user, format('select reference from public.start_pass_checkout(%L, %L, %L)',
    p_plan, p_code, p_branch))
$$;
create function pg_temp.pay(p_ref text) returns public.payments
  language sql as $$ select * from public.payments where provider_ref = p_ref $$;
create function pg_temp.settle(p_ref text, p_fee numeric) returns text language sql as $$
  select tests.run_as('service', format('select public.settle_payment(%L, %s, %s, ''{}'')',
    p_ref, (pg_temp.pay(p_ref)).amount_kes, p_fee))
$$;
-- One account's debit (or credit) on the entries about one payment.
create function pg_temp.line(p_book uuid, p_ref text, p_code text, p_side text) returns numeric
  language sql as $$
  select coalesce(sum(case when p_side = 'debit' then l.debit_kes else l.credit_kes end), 0)
    from public.journal_lines as l
    join public.ledger_accounts as a on a.id = l.account_id
   where l.book_id = p_book and a.code = p_code and l.payment_id = (pg_temp.pay(p_ref)).id
$$;
create function pg_temp.balanced(p_book uuid) returns boolean language sql as $$
  select sum(debit_kes) = sum(credit_kes) from public.journal_lines where book_id = p_book
$$;

insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
  (pg_temp.w('school_a')::uuid, 'LEDGA', 1000, 'ACCT_ledger_a', 'Equity ••4321');
select tests.make_ready(pg_temp.w('school_a')::uuid);

create temp table refs (k text primary key, ref text);
insert into refs values
  ('own', pg_temp.checkout(pg_temp.w('learner_free'), 'learner_pass')),
  ('school', pg_temp.checkout(pg_temp.w('learner_b'), 'school_pass', 'LEDGA', pg_temp.w('a1')));
create function pg_temp.r(k text) returns text language sql as $$ select ref from refs where refs.k = r.k $$;

select is((select count(*)::int from public.journal_entries
            where source_id in ((pg_temp.pay(pg_temp.r('own'))).id, (pg_temp.pay(pg_temp.r('school'))).id)),
  0, 'a payment that is only started posts nothing');

select isnt(pg_temp.settle(pg_temp.r('own'), 15), null, 'DriveRush''s own pass settles (fee 15)');
select isnt(pg_temp.settle(pg_temp.r('school'), 15), null, 'a school pass settles (fee 15, the school pays it)');

create temp table b as select private.ledger_platform_book() as dr, private.ledger_school_book(pg_temp.w('school_a')::uuid) as sa;

-- ── DriveRush's own pass: KES 1,200, fee 15 ─────────────────────────────
select is(pg_temp.line((select dr from b), pg_temp.r('own'), '1020', 'debit'), 1185.00, 'Paystack holds 1,185 for us');
select is(pg_temp.line((select dr from b), pg_temp.r('own'), '5010', 'debit'), 15.00, 'we pay the 15 fee');
select is(pg_temp.line((select dr from b), pg_temp.r('own'), '2010', 'credit'), 1200.00, 'all 1,200 is unearned at the sale');

-- ── A school pass: KES 1,000, DriveRush 25% (250), school 750, fee 15 ───
select is(pg_temp.line((select dr from b), pg_temp.r('school'), '1020', 'debit'), 250.00, 'our 25% at Paystack: 250, whole');
select is(pg_temp.line((select dr from b), pg_temp.r('school'), '2010', 'credit'), 250.00, 'our platform fee, unearned');
select is(pg_temp.line((select dr from b), pg_temp.r('school'), '5010', 'debit'), 0::numeric, 'we pay no fee on it');
select is(pg_temp.line((select sa from b), pg_temp.r('school'), '4010', 'credit'), 1000.00, 'the school''s statement: the learner paid 1,000');
select is(pg_temp.line((select sa from b), pg_temp.r('school'), '5010', 'debit'), 250.00, 'DriveRush''s fee 250');
select is(pg_temp.line((select sa from b), pg_temp.r('school'), '5020', 'debit'), 15.00, 'Paystack''s fee 15');
select is(pg_temp.line((select sa from b), pg_temp.r('school'), '1020', 'debit'), 735.00, 'and 735 due to the school from Paystack');
select ok(pg_temp.balanced((select dr from b)), 'DriveRush''s book balances');
select ok(pg_temp.balanced((select sa from b)), 'the school''s book balances');

-- ── Once only ───────────────────────────────────────────────────────────
select pg_temp.settle(pg_temp.r('own'), 15);
select is((select count(*)::int from public.journal_entries where idempotency_key = 'sale:platform:' || (pg_temp.pay(pg_temp.r('own'))).id),
  1, 'settling twice posts the sale once');

-- ── Never changed ───────────────────────────────────────────────────────
select is(tests.sqlstate_as('service', format('update public.journal_lines set debit_kes = 1 where payment_id = %L',
  (pg_temp.pay(pg_temp.r('own'))).id)), 'P0001', 'a line is never changed (ledger_immutable)');
select is(tests.sqlstate_as('service', format('delete from public.journal_entries where book_id = %L', (select dr from b))),
  'P0001', 'an entry is never removed');
select is(tests.sqlstate_as('service', format($$select private.post_entry(%L, current_date, 'adjustment', 'Off', 'manual', null, 'test:unbalanced',
  '[{"code":"1010","debit":10},{"code":"1020","credit":9}]'::jsonb)$$, (select dr from b))), 'P0001',
  'an entry that does not balance is refused');

-- ── Earned over the pass's days ─────────────────────────────────────────
select is((select amount_kes from public.revenue_schedules where payment_id = (pg_temp.pay(pg_temp.r('own'))).id), 1200.00,
  'the own pass is earned over its days');
select is((select revenue_code from public.revenue_schedules where payment_id = (pg_temp.pay(pg_temp.r('school'))).id), '4020',
  'the school pass''s 250 is a platform fee, earned the same way');
-- Move the own pass to be half way through its days.
update public.revenue_schedules
   set starts_at = now() - interval '30 days', ends_at = now() + interval '30 days'
 where payment_id = (pg_temp.pay(pg_temp.r('own'))).id;
select ok(private.ledger_recognise(private.nairobi_date(now() - interval '1 day')) >= 1, 'the nightly job earns what is due');
select ok((select recognised_kes from public.revenue_schedules where payment_id = (pg_temp.pay(pg_temp.r('own'))).id)
          between 580 and 600, 'about half the own pass is earned at day 30');
select is(private.ledger_recognise(private.nairobi_date(now() - interval '1 day')), 0, 'running it again the same day moves nothing');
update public.revenue_schedules set starts_at = now() - interval '61 days', ends_at = now() - interval '1 day'
 where payment_id = (pg_temp.pay(pg_temp.r('school'))).id;
select ok(private.ledger_recognise(private.nairobi_date(now())) >= 1, 'a pass that has ended is earned in full');
select is((select (recognised_kes, status)::text from public.revenue_schedules where payment_id = (pg_temp.pay(pg_temp.r('school'))).id),
  '(250.00,done)', 'to the shilling, and done');
select ok(pg_temp.balanced((select dr from b)), 'the book still balances');

-- ── A refund of our own pass ────────────────────────────────────────────
create temp table earned as select recognised_kes as kes from public.revenue_schedules
 where payment_id = (pg_temp.pay(pg_temp.r('own'))).id;
select tests.run_as('service', format('select public.refund_payment(%L, ''{}'')', pg_temp.r('own')));
select ok(pg_temp.line((select dr from b), pg_temp.r('own'), '4090', 'debit') >= (select kes from earned),
  'the part already earned is a refund against revenue');
select is(pg_temp.line((select dr from b), pg_temp.r('own'), '1020', 'credit'), 1200.00, 'the whole 1,200 leaves Paystack');
select is((select status from public.revenue_schedules where payment_id = (pg_temp.pay(pg_temp.r('own'))).id), 'stopped',
  'and nothing more is earned on it');
select is(pg_temp.line((select dr from b), pg_temp.r('own'), '2010', 'debit')
          - pg_temp.line((select dr from b), pg_temp.r('own'), '2010', 'credit')
          + pg_temp.line((select dr from b), pg_temp.r('own'), '4090', 'debit')
          - pg_temp.line((select dr from b), pg_temp.r('own'), '4010', 'credit'), 0::numeric,
  'unearned and revenue are both back where they started for that pass');

-- ── A school pass that comes back anyway (a chargeback) ─────────────────
select tests.run_as('service', format('select public.refund_payment(%L, ''{}'')', pg_temp.r('school')));
select is((select count(*)::int from public.journal_entries where kind = 'chargeback'
            and source_id = (pg_temp.pay(pg_temp.r('school'))).id), 2, 'is a chargeback in both books, flagged');
select is(pg_temp.line((select sa from b), pg_temp.r('school'), '4090', 'debit'), 735.00, 'the school''s 735 comes off its due');

-- ── Closed months ───────────────────────────────────────────────────────
-- Months are Nairobi's (the books are), so the test is right at any hour,
-- the first hours of a month included.
insert into public.ledger_periods (month, closed_at, close_reason)
values (date_trunc('month', private.nairobi_date(now() - interval '2 months'))::date, now(), 'test');
select is(tests.sqlstate_as('service', format($$select private.post_entry(%L, %L, 'adjustment', 'Late', 'manual', null, 'test:closed',
  '[{"code":"1010","debit":10},{"code":"1020","credit":10}]'::jsonb)$$, (select dr from b), private.nairobi_date(now() - interval '2 months'))),
  'P0001', 'nothing is dated in a closed month');
select is(private.ledger_entry_date(now() - interval '2 months'), private.nairobi_date(now()),
  'a late event from a closed month is booked today');

-- ── Who reads which book ────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('owner_a'), 'select count(distinct book_id)::text from public.journal_lines'), '1',
  'a school owner reads one book: their school''s');
select is(tests.value_as(pg_temp.w('owner_a'), format('select count(*)::text from public.journal_lines where book_id = %L', (select dr from b))), '0',
  'and never DriveRush''s');
select is(tests.value_as(pg_temp.w('admin_a1'), 'select count(*)::text from public.journal_lines'), '0', 'a branch admin reads none');
select is(tests.value_as(pg_temp.w('learner_b'), 'select count(*)::text from public.journal_entries'), '0', 'a learner reads none');

select * from finish();
rollback;
