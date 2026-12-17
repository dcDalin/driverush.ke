-- ===================================================
-- pgTAP: the payment jobs (owner, 2026-12-09)
-- ===================================================
-- A pending payment is checked with Paystack half an hour after its
-- checkout, then two hours later, then daily for a week, and never twice
-- in one go; the quarter-hour job calls nothing when nothing is due and
-- nothing without its secret. Payouts first seen on their way are brought
-- up to date and posted once paid. Paystack's banks are replaced by the
-- daily list (an empty one changes nothing). The jobs are scheduled, and
-- pg_cron's log is pruned. Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(37);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.pay(p_ref text) returns void language sql as $$
  insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, provider, provider_ref)
  select pg_temp.w('learner_free')::uuid, p.id, 1200, 1200, 'paystack', p_ref
    from public.plans as p where p.code = 'learner_pass' $$;
create function pg_temp.due(p_ref text) returns void language sql as $$
  update public.payments set next_check_at = now() - interval '1 second' where provider_ref = p_ref $$;
create function pg_temp.next_in(p_ref text) returns interval language sql as $$
  select date_trunc('minute', next_check_at - now() + interval '30 seconds') from public.payments where provider_ref = p_ref $$;

-- Only this file's payments are pending checks.
update public.payments set next_check_at = null where status = 'pending';
-- And no school's subaccounts are due their sweep (paystack_sync.test.sql).
update public.school_subaccounts set checked_at = now();
update public.school_payment_settings set paystack_sync_requested_at = null;
-- And no Paystack job waits: the local stack's hourly run
-- (private.start_paystack_run) may have queued some.
select pgmq.purge_queue('paystack_jobs');

-- ── When a payment is checked ──────────────────────────────────────────
select pg_temp.pay('dr_jobs_a');
select is(pg_temp.next_in('dr_jobs_a'), interval '30 minutes', 'a new checkout is first checked half an hour on');
select is(private.payment_check_due(), false, 'not due yet: nothing to do');
select is(private.kick_payment_jobs('reconcile'), null, '...so the quarter-hour job calls nothing');

select pg_temp.due('dr_jobs_a');
select is(private.payment_check_due(), true, 'once its time comes it is due');
select is(array(select private.claim_payment_checks(10)), array['dr_jobs_a'], 'the function claims it');
select is(pg_temp.next_in('dr_jobs_a'), interval '2 hours', '...and its next check is two hours on');
select is((select checks from public.payments where provider_ref = 'dr_jobs_a'), 1::smallint, '...counted once');
select is(array(select private.claim_payment_checks(10)), '{}'::text[], 'claimed, a second run does not ask again');

select pg_temp.due('dr_jobs_a');
select private.claim_payment_checks(10);
select is(pg_temp.next_in('dr_jobs_a'), interval '1 day', 'after that, once a day');

update public.payments set created_at = now() - interval '6 days 12 hours' where provider_ref = 'dr_jobs_a';
select pg_temp.due('dr_jobs_a');
select private.claim_payment_checks(10);
select is((select next_check_at from public.payments where provider_ref = 'dr_jobs_a'), null,
  'a week after the checkout it is not checked again');

select pg_temp.pay('dr_jobs_b');
select pg_temp.due('dr_jobs_b');
select private.settle_payment('dr_jobs_b', 1200, 18, '{}'::jsonb);
select is(private.payment_check_due(), false, 'a settled payment is never checked');

select pg_temp.pay('dr_jobs_c');
select pg_temp.pay('dr_jobs_d');
select pg_temp.due('dr_jobs_c');
select pg_temp.due('dr_jobs_d');
select is((select count(*)::int from private.claim_payment_checks(1)), 1, 'a run takes at most its batch');
select is((select count(*)::int from private.claim_payment_checks(10)), 1, '...and the next run the rest');

-- ── Calling the function ───────────────────────────────────────────────
select is(tests.sqlstate_as('service', $$select private.kick_payment_jobs('drop')$$), '22023', 'an unknown task is refused');
delete from vault.secrets where name = 'payment_jobs_secret';
select is(private.kick_payment_jobs('daily'), null, 'without its secret nothing is called');
select private.set_job_secret('payment_jobs_secret', 'a-test-secret-for-the-payment-jobs');
select isnt(private.kick_payment_jobs('daily'), null, 'with it, the daily job calls the function');
select is(private.kick_payment_jobs('queue'), null, 'the queue job calls nothing while no check''s job waits');
select pgmq.send('paystack_jobs', '{"unit": "payouts"}'::jsonb);
select isnt(private.kick_payment_jobs('queue'), null, '...and the function once one does');
select is(private.kick_payment_jobs('reconcile'), null, 'the reconcile job still waits for a payment due');

-- ── Payouts ────────────────────────────────────────────────────────────
update public.school_payment_settings set paystack_subaccount_code = 'ACCT_demo_jobs'
 where school_id = pg_temp.w('school_a')::uuid;
select ok(not (pg_temp.w('school_a')::uuid in (select private.schools_with_money_in_flight())),
  'the demo''s subaccounts are not Paystack''s: no payouts asked for');

select private.ledger_record_settlement('jobs-1', '', 500, 5, current_date, 'pending', '{}', '{}'::jsonb);
select is((select entry_id from public.paystack_settlements where paystack_id = 'jobs-1'), null,
  'a payout on its way is recorded, not posted');
select is(private.recorded_settlements(array['jobs-1']), '{}'::text[], '...and is asked about again');
select private.ledger_record_settlement('jobs-1', '', 500, 5, current_date, 'success', '{}', '{}'::jsonb);
select is((select status from public.paystack_settlements where paystack_id = 'jobs-1'), 'success',
  'seen again once paid, it is brought up to date');
select isnt((select entry_id from public.paystack_settlements where paystack_id = 'jobs-1'), null, '...and posted');
select is(private.recorded_settlements(array['jobs-1', 'jobs-2']), '{}'::text[],
  'a paid payout recorded without its sales is asked about again');
select private.ledger_record_settlement('jobs-1', '', 500, 5, current_date, 'success', array['dr_jobs_sale'], '{}'::jsonb);
select is((select payment_refs from public.paystack_settlements where paystack_id = 'jobs-1'), array['dr_jobs_sale'],
  '...its sales are filled in once Paystack lists them');
select is((select count(*)::integer from public.journal_entries as j
            join public.paystack_settlements as s on s.id = j.source_id
           where s.paystack_id = 'jobs-1'), 1, '...and it is not posted again');
select private.ledger_record_settlement('jobs-1', '', 500, 5, current_date, 'success', array['dr_other'], '{}'::jsonb);
select is((select payment_refs from public.paystack_settlements where paystack_id = 'jobs-1'), array['dr_jobs_sale'],
  'sales once recorded are kept');
select is(private.recorded_settlements(array['jobs-1', 'jobs-2']), array['jobs-1'], 'a paid payout with its sales is not asked about again');

-- ── Paystack's banks ───────────────────────────────────────────────────
delete from public.paystack_banks;
select is(private.replace_paystack_banks('[{"code": "68", "name": "Equity Bank"}, {"code": "01", "name": "KCB"}, {"code": "", "name": "No code"}]'::jsonb),
  2, 'the daily list replaces the banks (one without a code left out)');
select is(private.replace_paystack_banks('[{"code": "68", "name": "Equity Bank Kenya"}]'::jsonb), 1, 'a newer list');
select is(array(select name from public.paystack_banks order by code), array['Equity Bank Kenya'],
  '...renames a bank and drops one Paystack no longer lists');
select is(private.replace_paystack_banks('[]'::jsonb), 1, 'an empty list changes nothing');
select throws_ok($$ set local role authenticated; select public.replace_paystack_banks('[]'::jsonb) $$, '42501', null,
  'no client may replace them');

-- ── The schedule ───────────────────────────────────────────────────────
select private.setup_jobs();
select is(array(select jobname::text from cron.job
                 where jobname like 'payment-%' or jobname in ('ledger-recognise', 'progress-nightly', 'prune-job-history')
                 order by jobname),
  array['ledger-recognise', 'payment-checks', 'payment-daily', 'payment-queue', 'payment-reconcile', 'progress-nightly', 'prune-job-history'],
  'the payment and nightly jobs are scheduled; the two-hourly payouts job is gone');
select is((select schedule from cron.job where jobname = 'payment-checks'), '10 * * * *',
  'the check against Paystack runs every hour');
select is((select schedule from cron.job where jobname = 'payment-queue'), '* * * * *',
  '...and its jobs are looked for every minute');

select * from finish();
rollback;
