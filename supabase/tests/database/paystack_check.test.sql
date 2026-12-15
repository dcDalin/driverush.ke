-- ===================================================
-- pgTAP: in step with Paystack (owner, 2026-12-15)
-- ===================================================
-- The daily check compares Paystack's payments, payouts and balance with
-- DriveRush's copy. The bug it is for: the schools' payouts went unimported
-- for days, so a school's Money page said Paystack still owed it, and
-- nothing said so. Every kind of mismatch is made here once, beside its
-- near miss: the window's edges, a sale paid out to the wrong account, a
-- payout still on its way, a weekend and Nairobi's midnight, a fee a cent
-- out, a refund on either side. The check runs in 2030 so the demo's
-- payments are out of its windows. Everything is rolled back.
-- ===================================================
begin;

select plan(88);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

-- The check's clock: Thursday 19 September 2030, 09:00 in Nairobi.
create function pg_temp.now() returns timestamptz language sql as $$ select timestamptz '2030-09-19 06:00:00+00' $$;
create function pg_temp.from_() returns timestamptz language sql as $$ select pg_temp.now() - interval '7 days' $$;
create function pg_temp.to_() returns timestamptz language sql as $$ select pg_temp.now() - interval '3 hours' $$;
-- Wednesday 18 September, in the window; Friday 13, four working days back.
create function pg_temp.day() returns timestamptz language sql as $$ select timestamptz '2030-09-18 07:00:00+00' $$;
create function pg_temp.fri() returns timestamptz language sql as $$ select timestamptz '2030-09-13 06:00:00+00' $$;

-- Payments are made as the payments function leaves them; the ledger's
-- postings are not what this file is about.
alter table public.payments disable trigger payments_post_to_ledger;

-- Our payment: an own pass (1200), or a school's (100: 65 the school, 35 DriveRush).
create function pg_temp.ours(
  p_ref text, p_status text, p_at timestamptz, p_fee numeric default 18, p_school text default null,
  p_settled timestamptz default null
) returns void language sql as $$
  insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, school_id, school_share_kes,
                               provider, provider_ref, status, fee_kes, created_at, settled_at)
  select pg_temp.w('learner_free')::uuid, p.id,
         case when p_school is null then 1200 else 100 end,
         case when p_school is null then 1200 else 35 end,
         pg_temp.w(p_school)::uuid,
         case when p_school is null then 0 else 65 end,
         'paystack', p_ref, p_status::public.payment_status, p_fee, p_at,
         case when p_status in ('succeeded', 'refunded') then coalesce(p_settled, p_at) end
    from public.plans as p
   where p.code = case when p_school is null then 'learner_pass' else 'school_pass' end
$$;
-- Paystack's payment, as the function hands it over.
create function pg_temp.theirs(
  p_ref text, p_status text, p_at timestamptz, p_amount numeric default 1200, p_fees numeric default 18,
  p_currency text default 'KES'
) returns jsonb language sql as $$
  select jsonb_build_object('reference', p_ref, 'status', p_status, 'amount_kes', p_amount,
                            'fees_kes', p_fees, 'currency', p_currency, 'created_at', p_at)
$$;
create function pg_temp.payout(
  p_id text, p_school text, p_refs text[], p_amount numeric, p_expected numeric,
  p_status text default 'success', p_on date default date '2030-09-17'
) returns void language sql as $$
  insert into public.paystack_settlements (paystack_id, school_id, amount_kes, settled_on, status, expected_kes, payment_refs)
  values (p_id, pg_temp.w(p_school)::uuid, p_amount, p_on, p_status, p_expected, p_refs)
$$;

-- Runs the check and keeps its row.
create temp table runs (k text primary key, id uuid);
create function pg_temp.run(
  p_k text, p_tx jsonb, p_problems text[] default '{}', p_balance numeric default null,
  p_now timestamptz default null
) returns void language sql as $$
  insert into runs
  select p_k, private.record_paystack_check(
    coalesce(p_now, pg_temp.now()) - interval '7 days', coalesce(p_now, pg_temp.now()) - interval '3 hours',
    p_tx, p_balance, p_problems, coalesce(p_now, pg_temp.now()))
$$;
create function pg_temp.check_(p_k text) returns public.paystack_checks language sql as $$
  select c.* from public.paystack_checks as c join runs as r on r.id = c.id where r.k = p_k
$$;
-- The kinds found about one reference (or payout), in order.
create function pg_temp.kinds(p_k text, p_ref text) returns text language sql as $$
  select coalesce(string_agg(e ->> 'kind', ',' order by e ->> 'kind'), '')
    from jsonb_array_elements((pg_temp.check_(p_k)).issues) as e
   where e ->> 'reference' = p_ref or e ->> 'payout' = p_ref
$$;
create function pg_temp.issue(p_k text, p_kind text, p_ref text) returns jsonb language sql as $$
  select e from jsonb_array_elements((pg_temp.check_(p_k)).issues) as e
   where e ->> 'kind' = p_kind and (e ->> 'reference' = p_ref or e ->> 'payout' = p_ref)
   limit 1
$$;
create function pg_temp.told(p_who text) returns integer language sql as $$
  select count(*)::int from public.notifications
   where recipient_id = pg_temp.w(p_who)::uuid and kind = 'paystack_out_of_step'
$$;

-- ── Working days ───────────────────────────────────────────────────────
select is(private.working_days_after('2030-09-13', '2030-09-16'), 1, 'Friday to Monday is one working day');
select is(private.working_days_after('2030-09-13', '2030-09-19'), 4, 'Friday to Thursday is four');
select is(private.working_days_after('2030-09-14', '2030-09-15'), 0, 'a weekend is none');
select is(private.working_days_after('2030-09-19', '2030-09-19'), 0, 'the same day is none');

-- ── Payments, both ways (created Wednesday 18 September) ───────────────
select pg_temp.ours('dr_ok', 'succeeded', pg_temp.day());
select pg_temp.ours('dr_paid_pending', 'pending', pg_temp.day());
select pg_temp.ours('dr_paid_failed', 'failed', pg_temp.day());
select pg_temp.ours('dr_not_there', 'succeeded', pg_temp.day());
select pg_temp.ours('dr_abandoned', 'succeeded', pg_temp.day());
select pg_temp.ours('dr_refund_both', 'refunded', pg_temp.day());
select pg_temp.ours('dr_reversed_only', 'succeeded', pg_temp.day());
select pg_temp.ours('dr_amount', 'succeeded', pg_temp.day());
select pg_temp.ours('dr_currency', 'succeeded', pg_temp.day());
select pg_temp.ours('dr_fee_cent', 'succeeded', pg_temp.day());
select pg_temp.ours('dr_fee_null', 'succeeded', pg_temp.day(), null);
select pg_temp.ours('dr_failed_both', 'failed', pg_temp.day());
select pg_temp.ours('dr_pending_abandoned', 'pending', pg_temp.day());
select pg_temp.ours('dr_retried', 'succeeded', pg_temp.day());
select pg_temp.ours('dr_school_ok', 'succeeded', pg_temp.day(), 1.5, 'school_a');
-- At the window's edges: from is in, to is out.
select pg_temp.ours('dr_ours_at_to', 'succeeded', pg_temp.to_());
select pg_temp.ours('dr_ours_in_grace', 'succeeded', pg_temp.to_() + interval '1 hour');

create temp table tx as select jsonb_build_array(
  pg_temp.theirs('dr_ok', 'success', pg_temp.day()),
  pg_temp.theirs('dr_only_there', 'success', pg_temp.day()),
  pg_temp.theirs('T1234567', 'success', pg_temp.day()),
  pg_temp.theirs('T7654321', 'failed', pg_temp.day()),
  pg_temp.theirs('dr_paid_pending', 'success', pg_temp.day()),
  pg_temp.theirs('dr_paid_failed', 'success', pg_temp.day()),
  pg_temp.theirs('dr_abandoned', 'abandoned', pg_temp.day()),
  pg_temp.theirs('dr_refund_both', 'reversed', pg_temp.day()),
  pg_temp.theirs('dr_reversed_only', 'reversed', pg_temp.day()),
  pg_temp.theirs('dr_amount', 'success', pg_temp.day(), 1000),
  pg_temp.theirs('dr_currency', 'success', pg_temp.day(), 1200, 18, 'USD'),
  pg_temp.theirs('dr_fee_cent', 'success', pg_temp.day(), 1200, 18.01),
  pg_temp.theirs('dr_fee_null', 'success', pg_temp.day(), 1200, 20),
  pg_temp.theirs('dr_failed_both', 'failed', pg_temp.day()),
  pg_temp.theirs('dr_pending_abandoned', 'abandoned', pg_temp.day()),
  pg_temp.theirs('dr_retried', 'failed', pg_temp.day()),
  pg_temp.theirs('dr_retried', 'success', pg_temp.day()),
  pg_temp.theirs('dr_school_ok', 'success', pg_temp.day(), 100, 1.5),
  pg_temp.theirs('dr_before_from', 'success', pg_temp.from_() - interval '1 minute'),
  pg_temp.theirs('dr_at_from', 'success', pg_temp.from_()),
  pg_temp.theirs('dr_in_grace', 'success', pg_temp.to_() + interval '1 hour'),
  pg_temp.theirs('', 'success', pg_temp.day())
) as j;

select pg_temp.run('main', (select j from tx), '{}', 414.755);

select is(pg_temp.kinds('main', 'dr_ok'), '', 'the same payment on both sides: nothing');
select is(pg_temp.kinds('main', 'dr_school_ok'), '', '...a school''s too');
select is(pg_temp.kinds('main', 'dr_only_there'), 'paystack_only', 'paid at Paystack, unknown here: paystack_only');
select is(pg_temp.kinds('main', 'T1234567'), 'not_ours', 'paid at Paystack, not a DriveRush checkout: not_ours');
select is(pg_temp.kinds('main', 'T7654321'), '', '...but not when it failed');
select is(pg_temp.kinds('main', 'dr_paid_pending'), 'paid_not_settled', 'paid at Paystack, still pending here: paid_not_settled');
select is(pg_temp.kinds('main', 'dr_paid_failed'), 'paid_not_settled', '...or failed here');
select is(pg_temp.issue('main', 'paid_not_settled', 'dr_paid_failed') ->> 'ours', 'failed', '...saying what we have');
select is(pg_temp.kinds('main', 'dr_not_there'), 'settled_not_paid', 'paid here, absent at Paystack: settled_not_paid');
select is(pg_temp.issue('main', 'settled_not_paid', 'dr_not_there') ->> 'theirs', 'missing', '...Paystack''s side is missing');
select is(pg_temp.kinds('main', 'dr_abandoned'), 'settled_not_paid', 'paid here, abandoned at Paystack: settled_not_paid');
select is(pg_temp.kinds('main', 'dr_refund_both'), '', 'refunded here and reversed there: nothing');
select is(pg_temp.kinds('main', 'dr_reversed_only'), 'refunded_at_paystack', 'reversed there, paid here: refunded_at_paystack only');
select is(pg_temp.kinds('main', 'dr_amount'), 'amount_differs', 'a different amount: amount_differs');
select is(pg_temp.issue('main', 'amount_differs', 'dr_amount') ->> 'theirs', '1000 KES', '...with Paystack''s amount');
select is(pg_temp.kinds('main', 'dr_currency'), 'amount_differs', 'the same number in dollars: amount_differs');
select is(pg_temp.kinds('main', 'dr_fee_cent'), 'fee_differs', 'a fee a cent out: fee_differs');
select is(pg_temp.kinds('main', 'dr_fee_null'), '', 'no fee of ours to compare: nothing');
select is(pg_temp.kinds('main', 'dr_failed_both'), '', 'failed on both sides: nothing');
select is(pg_temp.kinds('main', 'dr_pending_abandoned'), '', 'pending here, abandoned there: nothing');
select is(pg_temp.kinds('main', 'dr_retried'), '', 'a failed try and a paid one at Paystack: the paid one counts');
select is(pg_temp.kinds('main', 'dr_before_from'), '', 'before the window: not compared');
select is(pg_temp.kinds('main', 'dr_at_from'), 'paystack_only', 'at the window''s start: compared');
select is(pg_temp.kinds('main', 'dr_ours_at_to'), '', 'ours at the window''s end: not compared');
select is(pg_temp.kinds('main', 'dr_ours_in_grace'), '', 'ours in the last three hours: not compared yet');
select is(pg_temp.kinds('main', 'dr_in_grace'), '', 'theirs in the last three hours: not compared yet');
select is((select count(*)::int from jsonb_array_elements((pg_temp.check_('main')).issues) as e
            where coalesce(e ->> 'reference', '') = ''
              and e ->> 'kind' in ('paystack_only', 'not_ours')), 0, 'a payment with no reference is left out');

select is((pg_temp.check_('main')).paystack_payments, 22, 'how many of Paystack''s payments were read');
select is((pg_temp.check_('main')).paystack_balance_kes, 414.76, 'Paystack''s balance, to the cent');
select is((pg_temp.check_('main')).books_at_paystack_kes,
  (select coalesce(sum(l.debit_kes - l.credit_kes), 0)::numeric(14, 2)
     from public.journal_lines as l join public.ledger_accounts as a on a.id = l.account_id
    where l.book_id = private.ledger_platform_book() and a.code = '1020'),
  '"At Paystack" in DriveRush''s books, beside it');
select is((pg_temp.check_('main')).window_to - (pg_temp.check_('main')).window_from, interval '7 days' - interval '3 hours',
  'the window it compared is kept');
select is((pg_temp.check_('main')).ok, false, 'a check that found something is not ok');

-- ── Every sale paid out (the bug) ──────────────────────────────────────
-- Friday 13 September is four working days before Thursday: past due.
select pg_temp.ours('dr_po_own_paid', 'succeeded', pg_temp.fri() - interval '30 days', 18, null, pg_temp.fri());
select pg_temp.ours('dr_po_own_unpaid', 'succeeded', pg_temp.fri() - interval '30 days', 18, null, pg_temp.fri());
select pg_temp.ours('dr_po_own_pending', 'succeeded', pg_temp.fri() - interval '30 days', 18, null, pg_temp.fri());
select pg_temp.ours('dr_po_own_on_school', 'succeeded', pg_temp.fri() - interval '30 days', 18, null, pg_temp.fri());
select pg_temp.ours('dr_po_weekend', 'succeeded', pg_temp.fri() - interval '30 days', 18, null, timestamptz '2030-09-14 08:00:00+00');
select pg_temp.ours('dr_po_monday', 'succeeded', pg_temp.fri() - interval '30 days', 18, null, timestamptz '2030-09-16 08:00:00+00');
-- Sunday 22:00 in UTC is Monday 01:00 in Nairobi: three working days, not four.
select pg_temp.ours('dr_po_nairobi', 'succeeded', pg_temp.fri() - interval '30 days', 18, null, timestamptz '2030-09-15 22:00:00+00');
select pg_temp.ours('dr_po_too_old', 'succeeded', pg_temp.fri() - interval '60 days', 18, null, pg_temp.now() - interval '31 days');
select pg_temp.ours('dr_po_refunded', 'refunded', pg_temp.fri() - interval '30 days', 18, null, pg_temp.fri());
select pg_temp.ours('dr_po_school_both', 'succeeded', pg_temp.fri() - interval '30 days', 1.5, 'school_a', pg_temp.fri());
select pg_temp.ours('dr_po_school_dr_only', 'succeeded', pg_temp.fri() - interval '30 days', 1.5, 'school_a', pg_temp.fri());
select pg_temp.ours('dr_po_school_school_only', 'succeeded', pg_temp.fri() - interval '30 days', 1.5, 'school_a', pg_temp.fri());
select pg_temp.ours('dr_po_school_wrong', 'succeeded', pg_temp.fri() - interval '30 days', 1.5, 'school_a', pg_temp.fri());

select pg_temp.payout('P_main', null, '{dr_po_own_paid,dr_po_school_both,dr_po_school_dr_only,dr_po_school_wrong}', 1287, 1287);
select pg_temp.payout('P_on_way', null, '{dr_po_own_pending}', 1182, 1182, 'pending');
select pg_temp.payout('S_a', 'school_a', '{dr_po_school_both,dr_po_school_school_only,dr_po_own_on_school}', 1309, 1309);
select pg_temp.payout('S_b', 'school_b', '{dr_po_school_wrong}', 63.5, 63.5);

select pg_temp.run('sales', (select j from tx));

select is(pg_temp.kinds('sales', 'dr_po_own_paid'), '', 'an own pass in DriveRush''s payout: paid out');
select is(pg_temp.kinds('sales', 'dr_po_own_unpaid'), 'not_paid_out', 'an own pass in no payout four working days on: not_paid_out');
select is(pg_temp.issue('sales', 'not_paid_out', 'dr_po_own_unpaid') ->> 'amount_kes', '1182.00',
  '...what DriveRush should have had: the price less Paystack''s fee');
select is(pg_temp.kinds('sales', 'dr_po_own_pending'), 'not_paid_out', 'a payout still on its way does not count');
select is(pg_temp.kinds('sales', 'dr_po_own_on_school'), 'not_paid_out', 'DriveRush''s sale in a school''s payout does not count');
select is(pg_temp.kinds('sales', 'dr_po_weekend'), 'not_paid_out', 'a Saturday sale is past due by Thursday');
select is(pg_temp.kinds('sales', 'dr_po_monday'), '', 'a Monday sale is not due yet');
select is(pg_temp.kinds('sales', 'dr_po_nairobi'), '', 'a sale is dated in Nairobi, not in UTC');
select is(pg_temp.kinds('sales', 'dr_po_too_old'), '', 'past 30 days a sale is not looked at');
select is(pg_temp.kinds('sales', 'dr_po_refunded'), '', 'a refunded sale is not expected in a payout');
select is(pg_temp.kinds('sales', 'dr_po_school_both'), '', 'a school pass in both payouts: paid out');
select is(pg_temp.kinds('sales', 'dr_po_school_dr_only'), 'not_paid_out',
  'the bug: DriveRush''s share paid out, the school''s not imported');
select is(pg_temp.issue('sales', 'not_paid_out', 'dr_po_school_dr_only') - 'kind' - 'reference' - 'paid_on',
  jsonb_build_object('payee', (select name from public.schools where id = pg_temp.w('school_a')::uuid),
                     'school', (select name from public.schools where id = pg_temp.w('school_a')::uuid),
                     'amount_kes', 63.5),
  '...named for the school, its share less Paystack''s fee');
select is(pg_temp.issue('sales', 'not_paid_out', 'dr_po_school_school_only') ->> 'payee', 'DriveRush',
  'the school paid, DriveRush''s share not: DriveRush''s is missing');
select is(pg_temp.issue('sales', 'not_paid_out', 'dr_po_school_school_only') ->> 'amount_kes', '35.00',
  '...its cut, whole (the school bears the fee)');
select is(pg_temp.kinds('sales', 'dr_po_school_wrong'), 'not_paid_out', 'a school''s sale in another school''s payout does not count');
select is((select string_agg(e ->> 'reference', ',' order by n)
             from jsonb_array_elements((pg_temp.check_('sales')).issues) with ordinality as x (e, n)
            where e ->> 'kind' = 'not_paid_out' and e ->> 'reference' in ('dr_po_weekend', 'dr_po_own_unpaid')),
  'dr_po_weekend,dr_po_own_unpaid', 'sales not paid out are listed newest first (Saturday''s above Friday''s)');

-- ── Payouts against their sales ────────────────────────────────────────
select pg_temp.payout('P_short', null, '{dr_gone}', 1000, 1182);
select pg_temp.payout('P_cent', null, '{dr_gone_2}', 100, 100.01);
select pg_temp.payout('P_unknown', null, '{dr_gone_3}', 100, null);
select pg_temp.payout('P_empty', null, '{}', 50, null);
select pg_temp.payout('P_short_pending', null, '{dr_gone_4}', 1, 1182, 'pending');
select pg_temp.payout('P_short_old', null, '{dr_gone_5}', 1, 1182, 'success', date '2030-08-01');

select pg_temp.run('payouts', (select j from tx));
select is(pg_temp.kinds('payouts', 'P_main'), '', 'a payout that adds up: nothing');
select is(pg_temp.kinds('payouts', 'P_short'), 'payout_differs', 'a payout short of its sales: payout_differs');
select is(pg_temp.issue('payouts', 'payout_differs', 'P_short') ->> 'expected_kes', '1182.00', '...with what it should have been');
select is(pg_temp.kinds('payouts', 'P_cent'), 'payout_differs', '...even by a cent');
select is(pg_temp.kinds('payouts', 'P_unknown'), '', 'a payout whose sales are not known is not judged');
select is(pg_temp.kinds('payouts', 'P_empty'), 'payout_without_sales', 'a paid payout listing no sales: payout_without_sales');
select is(pg_temp.kinds('payouts', 'P_short_pending'), '', 'a payout still on its way is not judged');
select is(pg_temp.kinds('payouts', 'P_short_old'), '', 'past 30 days a payout is not judged');

-- ── When Paystack does not answer, and the jobs' own problems ─────────
select pg_temp.run('down', null, array['[payouts] ACCT_x: Paystack 502', '  ', '']);
select is((pg_temp.check_('down')).paystack_payments, null, 'Paystack not read: no count, not zero');
select is((select count(*)::int from jsonb_array_elements((pg_temp.check_('down')).issues) as e
            where e ->> 'kind' = 'paystack_unreachable'), 1, '...and said once');
select is((select count(*)::int from jsonb_array_elements((pg_temp.check_('down')).issues) as e
            where e ->> 'kind' in ('settled_not_paid', 'paystack_only')), 0, '...nothing called missing for it');
select is(pg_temp.kinds('down', 'dr_po_own_unpaid'), 'not_paid_out', '...while the payouts are still checked');
select is((select array_agg(e ->> 'detail') from jsonb_array_elements((pg_temp.check_('down')).issues) as e
            where e ->> 'kind' = 'job_problem'), array['[payouts] ACCT_x: Paystack 502'],
  'the import''s problems, word for word; blank ones left out');

-- ── Told once a day, staff only ────────────────────────────────────────
select is(pg_temp.told('su'), 1, 'the su is told of a check that found something');
select is(pg_temp.told('staff'), 1, '...as is staff, once for four checks the same day');
select is(pg_temp.told('learner_free'), 0, '...and nobody else');
select is((select path from public.notifications where recipient_id = pg_temp.w('su')::uuid and kind = 'paystack_out_of_step'),
  '/console/finance', '...opening Finance');
select is((pg_temp.check_('main')).notified, true, 'the check says it told staff');

-- A day with nothing out of step: in 2032 nothing is in its windows.
select pg_temp.run('clean', '[]'::jsonb, '{}', null, timestamptz '2032-01-15 06:00:00+00');
select is((pg_temp.check_('clean')).ok, true, 'nothing found: ok');
select is((pg_temp.check_('clean')).issues, '[]'::jsonb, '...no issues');
select is((pg_temp.check_('clean')).notified, false, '...nobody told');
select is(pg_temp.told('su'), 1, '...no new notification');

-- A runaway: 200 listed, the rest counted.
select pg_temp.run('flood', '[]'::jsonb,
  (select array_agg('[payouts] problem ' || n) from generate_series(1, 205) as n), null,
  timestamptz '2032-01-16 06:00:00+00');
select is(jsonb_array_length((pg_temp.check_('flood')).issues), 201, 'more than 200: 200 listed and one more...');
select is((pg_temp.check_('flood')).issues -> 200, jsonb_build_object('kind', 'and_more', 'count', 5), '...saying how many more');
select is(pg_temp.told('su'), 2, 'a new day''s mismatch is told again');

-- ── Refusals ───────────────────────────────────────────────────────────
select throws_ok($$select private.record_paystack_check(now(), now() - interval '1 day', '[]', null, '{}')$$,
  '22023', 'bad_window', 'a window that ends before it starts is refused');
select throws_ok($$select private.record_paystack_check(now() - interval '1 day', now(), '{}', null, '{}')$$,
  '22023', 'bad_transactions', 'Paystack''s payments must be a list');

-- ── Who may ────────────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('staff'), $$select public.admin_paystack_check() ->> 'checked_at'$$),
  (select to_jsonb((pg_temp.check_('flood')).checked_at) #>> '{}'), 'staff read the latest check');
select is(tests.value_as(pg_temp.w('su'), $$select jsonb_array_length(public.admin_paystack_check() -> 'issues')::text$$), '201',
  '...the whole of it');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), $$select public.admin_paystack_check()$$), '42501',
  'a school''s owner may not');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select public.admin_run_paystack_check()$$), '42501',
  'a learner may not run it');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select count(*) from public.paystack_checks$$), '42501',
  'no client reads the checks themselves, staff included');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.record_paystack_check(now() - interval '1 day', now(), '{}')$$), '42501',
  'nor records one');
select is(tests.value_as('service', $$select public.record_paystack_check(now() - interval '1 day', now(), '{}') is not null$$), 'true',
  'the payments function records one, Paystack''s readings left out when it had none');
select is(tests.value_as(pg_temp.w('staff'), $$select public.admin_run_paystack_check()::text$$), 'true',
  'staff''s "Check now" wakes the payments function');

select * from finish();
rollback;
