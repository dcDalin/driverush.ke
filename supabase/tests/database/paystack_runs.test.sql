-- ===================================================
-- pgTAP: the hourly check against Paystack, as queued jobs (owner, 2026-12-16)
-- ===================================================
-- Built for a thousand schools: a run queues one job for DriveRush's own
-- payouts and Paystack's balance, one per school with money in flight and
-- one per six hours of Paystack's payments; the payments function claims a
-- few at a time and says how each went; the last closes the run into one
-- paystack_checks row. Here: which jobs a run makes, the day's run, one run
-- at a time, a run stuck without a function, what a claim hands out, a job
-- finished twice or given back, a job given up, and the run closed with its
-- problems first. The clock is 2030, so the demo's payments are out of the
-- windows. Everything is rolled back.
-- ===================================================
begin;

select plan(50);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
alter table public.payments disable trigger payments_post_to_ledger;

-- Thursday 19 September 2030, 09:00 in Nairobi.
create function pg_temp.now() returns timestamptz language sql as $$ select timestamptz '2030-09-19 06:00:00+00' $$;

-- One business since always; the jobs can call the function; nothing queued.
delete from public.paystack_businesses;
select private.set_job_secret('functions_url', 'http://127.0.0.1:1/functions/v1');
select private.set_job_secret('payment_jobs_secret', 'a-test-secret-for-the-payment-jobs');
delete from public.paystack_runs;
select pgmq.purge_queue('paystack_jobs');

-- Two schools on Paystack: A sold a pass yesterday, B sold nothing.
create function pg_temp.on_paystack(p_school text, p_code text) returns void language sql as $$
  select tests.make_paying(pg_temp.w(p_school)::uuid);
  update public.school_payment_settings set paystack_subaccount_code = p_code where school_id = pg_temp.w(p_school)::uuid;
  insert into public.school_subaccounts (code, school_id, source, made_at)
  values (p_code, pg_temp.w(p_school)::uuid, 'existing', pg_temp.now() - interval '30 days');
$$;
select pg_temp.on_paystack('school_a', 'ACCT_runs_a');
select pg_temp.on_paystack('school_b', 'ACCT_runs_b');

create function pg_temp.ours(p_ref text, p_at timestamptz, p_school text default null) returns void language sql as $$
  insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, school_id, school_share_kes,
                               provider, provider_ref, status, fee_kes, created_at, settled_at)
  select pg_temp.w('learner_free')::uuid, p.id,
         case when p_school is null then 1200 else 100 end, case when p_school is null then 1200 else 35 end,
         pg_temp.w(p_school)::uuid, case when p_school is null then 0 else 65 end,
         'paystack', p_ref, 'succeeded', 18, p_at, p_at
    from public.plans as p
   where p.code = case when p_school is null then 'learner_pass' else 'school_pass' end
$$;
select pg_temp.ours('dr_runs_school', timestamptz '2030-09-18 07:00:00+00', 'school_a');
select pg_temp.ours('dr_runs_own', timestamptz '2030-09-18 08:00:00+00');

create function pg_temp.in_flight(p_school text) returns boolean language sql as $$
  select pg_temp.w(p_school)::uuid in (select private.schools_with_money_in_flight(pg_temp.now())) $$;
create function pg_temp.run(p_id uuid) returns public.paystack_runs language sql as $$
  select * from public.paystack_runs where id = p_id $$;
create function pg_temp.queued() returns integer language sql as $$
  select queue_length::int from pgmq.metrics('paystack_jobs') $$;

-- ── Who is asked about ─────────────────────────────────────────────────
select ok(pg_temp.in_flight('school_a'), 'a school with a sale no payout covers yet is asked about');
select ok(not pg_temp.in_flight('school_b'), 'a school with nothing in flight is not (a thousand idle schools cost nothing)');

-- ── The day's run ──────────────────────────────────────────────────────
create temp table r (k text primary key, id uuid);
insert into r select 'day', private.start_paystack_run('hourly', pg_temp.now(), false);
create function pg_temp.r(p_k text) returns uuid language sql as $$ select id from r where k = p_k $$;

select is((pg_temp.run(pg_temp.r('day'))).kind, 'daily', 'the first hourly run after 05:00 Nairobi is the day''s');
select is((pg_temp.run(pg_temp.r('day'))).window_from, pg_temp.now() - interval '7 days', '...a week of Paystack''s payments');
select is((pg_temp.run(pg_temp.r('day'))).window_to, pg_temp.now() - interval '3 hours', '...up to three hours ago');
-- 165 hours of payments in six-hour slices: 28; DriveRush; school A.
select is((pg_temp.run(pg_temp.r('day'))).units_total, 30, 'one job for DriveRush, one for school A, 28 slices of payments');
select is((pg_temp.run(pg_temp.r('day'))).schools, 1, '...one school asked about');
select is(pg_temp.queued(), 30, '...all of them queued');

select is(private.start_paystack_run('hourly', pg_temp.now() + interval '1 hour', false), pg_temp.r('day'),
  'one run at a time: the next hour answers for the run under way');
select is(private.start_paystack_run('manual', pg_temp.now(), false), pg_temp.r('day'), '..."Check now" too');
select is(pg_temp.queued(), 30, '...and queues nothing more');

-- ── Claiming ───────────────────────────────────────────────────────────
create temp table c as select * from private.claim_paystack_jobs(2);
select is(array(select coalesce(school_id::text, 'driverush') || ':' || unit from c order by msg_id),
  array['driverush:payouts', pg_temp.w('school_a') || ':payouts'], 'DriveRush''s payouts first, then the schools''');
select is((select subaccount from c where school_id is not null), 'ACCT_runs_a', '...a school''s with its current subaccount');
select is((select subaccount_number from c where school_id is not null), null, '...and no number yet');
create temp table c2 as select * from private.claim_paystack_jobs(2);
select is((select count(*)::int from c2 where msg_id in (select msg_id from c)), 0,
  'a claimed job is hidden from the next claim');

select private.remember_subaccount_number('ACCT_runs_a', '2923397');
select is((select paystack_number from public.school_subaccounts where code = 'ACCT_runs_a'), '2923397',
  'Paystack''s number for a subaccount is kept once asked');
select throws_ok($$select private.remember_subaccount_number('ACCT_runs_a', 'ACCT_x')$$, '22023', 'bad_number',
  'a number is digits');

-- ── Finishing ──────────────────────────────────────────────────────────
create function pg_temp.finish(p_msg bigint, p_outcome jsonb) returns void language sql as $$
  select private.finish_paystack_job(c.msg_id, c.run_id, c.unit, c.window_from, c.window_to, p_outcome)
    from c where c.msg_id = p_msg $$;
create function pg_temp.mine() returns bigint language sql as $$ select msg_id from c where school_id is null $$;
create function pg_temp.school() returns bigint language sql as $$ select msg_id from c where school_id is not null $$;

select pg_temp.finish(pg_temp.mine(), '{"problems": [], "balance_kes": 306.40}');
select is((pg_temp.run(pg_temp.r('day'))).units_left, 29, 'a job done is counted');
select is((pg_temp.run(pg_temp.r('day'))).paystack_balance_kes, 306.40, '...DriveRush''s with Paystack''s balance');
select pg_temp.finish(pg_temp.mine(), '{"problems": [], "balance_kes": 306.40}');
select is((pg_temp.run(pg_temp.r('day'))).units_left, 29, 'a job finished twice counts once');

select pg_temp.finish(pg_temp.school(), '{"retry": true}');
select is((pg_temp.run(pg_temp.r('day'))).units_left, 29, 'a job given back (Paystack asked us to slow down) is not done');
select pg_temp.finish(pg_temp.school(), '{"problems": ["[payouts] ACCT_runs_a: boom"]}');
select is((pg_temp.run(pg_temp.r('day'))).units_left, 28, '...until it is');
select throws_ok($$select private.finish_paystack_job(1, gen_random_uuid(), 'drop', null, null, '{}')$$, '22023', 'bad_outcome',
  'a job of no known kind is refused');

-- ── Paystack's payments, slice by slice ────────────────────────────────
delete from c;
insert into c select * from c2;
insert into c select * from private.claim_paystack_jobs(50);
select is((select count(*)::int from c where unit = 'payments'), 28, 'the slices are claimed, at most fifty a claim');
select is((select min(window_from) from c), pg_temp.now() - interval '7 days', '...the first from the window''s start');
select is((select max(window_to) from c), pg_temp.now() - interval '3 hours', '...the last to its end');
select ok(not exists (select 1 from c as a join c as b on a.msg_id <> b.msg_id and a.window_from < b.window_to and b.window_from < a.window_to),
  '...none overlapping');

-- Paystack has both sales; the first slice could not be read.
create temp table theirs as select jsonb_build_object('reference', ref, 'status', 'success', 'amount_kes', amount,
                                                       'fees_kes', 18, 'currency', 'KES', 'created_at', at) as t
  from (values ('dr_runs_school', 100, timestamptz '2030-09-18 07:00:00+00'),
               ('dr_runs_own', 1200, timestamptz '2030-09-18 08:00:00+00')) as v (ref, amount, at);
select pg_temp.finish(c.msg_id,
  case when c.window_from = (select min(window_from) from c) then '{"transactions": null}'::jsonb
       else jsonb_build_object('transactions', coalesce((select jsonb_agg(t) from theirs
                                 where (t ->> 'created_at')::timestamptz >= c.window_from
                                   and (t ->> 'created_at')::timestamptz < c.window_to), '[]'::jsonb)) end)
  from c order by c.msg_id;

-- ── The run closed ─────────────────────────────────────────────────────
create function pg_temp.check_() returns public.paystack_checks language sql as $$
  select k.* from public.paystack_checks as k where k.id = (pg_temp.run(pg_temp.r('day'))).check_id $$;
select isnt((pg_temp.run(pg_temp.r('day'))).finished_at, null, 'the last job closes the run');
select isnt((pg_temp.check_()).id, null, '...into one check');
select is((pg_temp.check_()).issues -> 0 ->> 'kind', 'job_problem', '...its jobs'' problems first');
select is((pg_temp.check_()).issues -> 0 ->> 'detail', '[payouts] ACCT_runs_a: boom', '...word for word');
select ok(exists (select 1 from jsonb_array_elements((pg_temp.check_()).issues) as e where e ->> 'kind' = 'paystack_unreachable'),
  'a slice not read is said, never taken as matching');
select is((pg_temp.check_()).paystack_payments, null, '...so the count of Paystack''s payments is not given');
select ok(not exists (select 1 from jsonb_array_elements((pg_temp.check_()).issues) as e
                       where e ->> 'reference' in ('dr_runs_school', 'dr_runs_own')),
  'each sale is matched in its own slice');
select is((pg_temp.check_()).paystack_balance_kes, 306.40, 'the balance DriveRush''s job read is the check''s');
select is(pg_temp.queued(), 0, 'nothing is left queued');
select is(private.kick_payment_jobs('queue'), null, '...so the minute job calls nothing');

-- ── The next hour, a stuck run, a job given up ─────────────────────────
insert into r select 'hour', private.start_paystack_run('hourly', pg_temp.now() + interval '1 hour', false);
select is((pg_temp.run(pg_temp.r('hour'))).kind, 'hourly', 'later the same day an hourly run');
-- 24 hours of payments: 4 slices; DriveRush; school A.
select is((pg_temp.run(pg_temp.r('hour'))).units_total, 6, '...reads the last day in four slices, not the week');

select is(tests.value_as(pg_temp.w('staff'), $$select public.admin_paystack_check() -> 'running' ->> 'total'$$), '6',
  'the Finance page sees the run under way');

-- Nobody came: four hours on, the next run closes it with what it found.
insert into r select 'next', private.start_paystack_run('hourly', pg_temp.now() + interval '5 hours', false);
select ok((select issues @> '[{"kind": "job_problem", "detail": "6 of 6 jobs of this check never finished"}]'
             from public.paystack_checks where id = (pg_temp.run(pg_temp.r('hour'))).check_id),
  'a run stuck three hours is closed, saying so');
select is((select count(*)::int from private.claim_paystack_jobs(50) as j where j.run_id <> pg_temp.r('next')), 0,
  'its jobs are dropped, not done');

-- A job read five times is given up, so the run still ends.
select pgmq.purge_queue('paystack_jobs');
select pgmq.send('paystack_jobs', jsonb_build_object('run', pg_temp.r('next'), 'unit', 'payouts'));
update pgmq.q_paystack_jobs set read_ct = 5;
update public.paystack_runs set units_left = 1 where id = pg_temp.r('next');
select is((select count(*)::int from private.claim_paystack_jobs(10)), 0, 'a job read five times is not handed out a sixth');
select ok((select c.issues -> 0 ->> 'detail' from public.paystack_checks as c
            where c.id = (pg_temp.run(pg_temp.r('next'))).check_id) = 'gave up after five tries: DriveRush''s payouts',
  '...it is given up, and the run closes saying so');

-- ── Payouts recorded elsewhere ─────────────────────────────────────────
insert into public.paystack_settlements (paystack_id, school_id, amount_kes, settled_on, status) values
  ('P_runs_dr', null, 54.70, date '2030-09-18', 'success'),
  ('P_runs_a', pg_temp.w('school_a')::uuid, 63.50, date '2030-09-18', 'success');
select is(private.settlements_elsewhere(array['P_runs_dr', 'P_runs_a', 'P_runs_new'], pg_temp.w('school_a')::uuid),
  array['P_runs_dr'], 'for a school: the payouts already DriveRush''s (or another school''s)');
select is(private.settlements_elsewhere(array['P_runs_dr', 'P_runs_a', 'P_runs_new'], null),
  array['P_runs_a'], 'for DriveRush: the payouts already a school''s');

-- ── Refusals and who may ───────────────────────────────────────────────
select throws_ok($$select private.start_paystack_run('daily')$$, '22023', 'bad_kind', 'the day''s run is the hourly job''s to start');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select * from public.claim_paystack_jobs(1)$$), '42501',
  'no client claims jobs, staff included');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select count(*) from public.paystack_runs$$), '42501',
  '...nor reads the runs');
delete from vault.secrets where name = 'functions_url';
select is(private.start_paystack_run('hourly', pg_temp.now() + interval '1 day', false), null,
  'where the jobs cannot call the function no run starts (nothing would do its jobs)');

select * from finish();
rollback;
