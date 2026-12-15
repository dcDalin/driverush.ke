-- ===================================================
-- FUNCTIONS: the hourly check against Paystack, in queued jobs
-- (owner, 2026-12-16)
-- ===================================================
-- Paystack is the source of truth for money, and DriveRush is built for a
-- thousand schools. One Edge Function call cannot read a thousand schools'
-- payouts (2 s of CPU, 150 s a call on the free plan), so the check is a
-- run of small jobs on the pgmq queue `paystack_jobs`:
--
--   start_paystack_run   pg_cron at ten past every hour (and "Check now"):
--                        one run, its jobs queued, the payments function
--                        woken. The jobs:
--                          payouts   DriveRush's own payouts and Paystack's
--                                    balance (always);
--                          payouts   one per school with money in flight
--                                    (a sale of the last 30 days no payout
--                                    covers, or a payout not yet paid): a
--                                    school with nothing owed costs no call;
--                          payments  Paystack's payments, six hours a job:
--                                    the last day, or the last week on the
--                                    first run after 05:00 Nairobi (daily).
--   claim_paystack_jobs  the payments function takes a few (hidden from
--                        others three minutes), each with what it needs.
--   finish_paystack_job  it says how one went: its problems, Paystack's
--                        payments (compared here at once), the balance; or
--                        retry (Paystack said slow down). A job read five
--                        times is given up and counted as a problem, so the
--                        run always ends.
--   finish_paystack_run  the last job closes the run: the book-wide issues
--                        (every sale paid out, every payout against its
--                        sales) are added and one paystack_checks row is
--                        saved; staff are told of a mismatch.
--
-- payment-queue (pg_cron, every minute) wakes the function while jobs
-- wait; the function also wakes the next call itself when it stops with
-- jobs left (continue_paystack_queue), so a run is done in minutes.

-- Whether the jobs can call the payments function (its address and secret
-- in Vault). Where they cannot (a stack without functions), no run starts:
-- nothing would do its jobs.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.start_paystack_run, private.admin_run_paystack_check
create or replace function private.payment_jobs_ready()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'functions_url')
     and exists (select 1 from vault.decrypted_secrets where name = 'payment_jobs_secret');
$$;

-- The schools whose payouts are worth asking Paystack about now: a current
-- subaccount (this business's, not the demo's), and money in flight: a
-- sale of the last 30 days that no payout to the school covers yet, or a
-- payout Paystack had not paid when last asked.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.start_paystack_run
create or replace function private.schools_with_money_in_flight(p_now timestamptz default now())
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ps.school_id
    from public.school_payment_settings as ps
   where ps.paystack_subaccount_code is not null
     and ps.paystack_subaccount_code not like 'ACCT\_demo\_%'
     and private.subaccount_is_current(ps.paystack_subaccount_code)
     and (exists (
            select 1 from public.payments as p
             where p.school_id = ps.school_id
               and p.provider = 'paystack' and p.status = 'succeeded'
               and p.settled_at >= greatest(p_now - interval '30 days', private.paystack_since())
               and p.created_at >= private.paystack_since()
               and not exists (
                 select 1 from public.paystack_settlements as st
                  where st.school_id = ps.school_id and st.status = 'success'
                    and st.payment_refs @> array[p.provider_ref]))
          or exists (
            select 1 from public.paystack_settlements as st
             where st.school_id = ps.school_id and st.status <> 'success'
               and st.settled_on >= private.nairobi_date(p_now) - 30))
   order by ps.school_id;
$$;

-- Starts a check against Paystack: queues its jobs and wakes the payments
-- function. One run at a time: while one is under way it answers for this
-- one (an hourly that finds the last still going waits for the next hour).
-- A run stuck three hours (no function came) is closed with what it found.
-- The first hourly run after 05:00 Nairobi is the day's: a week of
-- Paystack's payments, not a day. The payments function is woken unless
-- it started the run itself (task check works the jobs in the same call).
-- Answers the run, or null where the jobs cannot call the function.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (payment-checks), private.admin_run_paystack_check, start_paystack_run, tests
create or replace function private.start_paystack_run(
  p_kind text,
  p_now timestamptz default now(),
  p_wake boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := p_kind;
  v_stuck record;
  v_id uuid;
  v_to timestamptz := p_now - interval '3 hours';
  v_from timestamptz;
  v_slice_from timestamptz;
  v_jobs jsonb[];
  v_schools integer;
begin
  if p_kind is null or p_kind not in ('hourly', 'manual') then
    raise exception 'bad_kind' using errcode = '22023';
  end if;
  if not private.payment_jobs_ready() then
    return null;
  end if;

  for v_stuck in
    select r.id, r.units_left, r.units_total from public.paystack_runs as r
     where r.finished_at is null and r.started_at < p_now - interval '3 hours'
     for update skip locked
  loop
    update public.paystack_runs
       set issues = issues || jsonb_build_array(jsonb_build_object(
             'kind', 'job_problem',
             'detail', format('%s of %s jobs of this check never finished', v_stuck.units_left, v_stuck.units_total))),
           units_left = 0
     where id = v_stuck.id;
    perform private.finish_paystack_run(v_stuck.id, p_now);
  end loop;

  select r.id into v_id from public.paystack_runs as r
   where r.finished_at is null order by r.started_at desc limit 1;
  if v_id is not null then
    return v_id;
  end if;

  if p_kind = 'hourly'
     and extract(hour from p_now at time zone 'Africa/Nairobi') >= 5
     and not exists (select 1 from public.paystack_runs as r
                      where r.kind = 'daily' and private.nairobi_date(r.started_at) = private.nairobi_date(p_now)) then
    v_kind := 'daily';
  end if;
  v_from := p_now - case when v_kind = 'daily' then interval '7 days' else interval '27 hours' end;

  -- DriveRush's own payouts and Paystack's balance, then each school with
  -- money in flight, then Paystack's payments six hours a job (none from
  -- before the current business: that is reconciled by hand).
  select coalesce(array_agg(jsonb_build_object('unit', 'payouts', 'school', f) order by f), '{}'), count(*)::integer
    into v_jobs, v_schools
    from private.schools_with_money_in_flight(p_now) as f;
  v_jobs := array[jsonb_build_object('unit', 'payouts')] || v_jobs;
  v_slice_from := greatest(v_from, private.paystack_since());
  v_jobs := v_jobs || coalesce((
    select array_agg(jsonb_build_object('unit', 'payments', 'from', g, 'to', least(g + interval '6 hours', v_to)) order by g)
      from generate_series(v_slice_from, v_to - interval '1 second', interval '6 hours') as g
     where v_slice_from < v_to), '{}');

  insert into public.paystack_runs (kind, started_at, window_from, window_to, units_total, units_left, schools)
  values (v_kind, p_now, v_from, v_to, cardinality(v_jobs), cardinality(v_jobs), v_schools)
  returning id into v_id;

  perform pgmq.send_batch('paystack_jobs',
    (select array_agg(j || jsonb_build_object('run', v_id)) from unnest(v_jobs) as j));
  if p_wake then
    perform private.kick_payment_jobs('queue');
  end if;
  return v_id;
end;
$$;

-- The payments function takes up to p_batch jobs (hidden from others three
-- minutes while it works), each with what it needs: a school's current
-- subaccount and Paystack's number for it when known, a slice's window. A
-- job of a run already closed, or of a school with no current subaccount,
-- is done here (nothing to ask). One read five times is given up: counted
-- as a problem, so the run still ends.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function private.claim_paystack_jobs(p_batch integer default 10)
returns table (
  msg_id bigint,
  run_id uuid,
  unit text,
  school_id uuid,
  subaccount text,
  subaccount_number text,
  window_from timestamptz,
  window_to timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg record;
  v_run uuid;
  v_unit text;
  v_school uuid;
  v_code text;
  v_number text;
begin
  for v_msg in
    select * from pgmq.read('paystack_jobs', 180, least(greatest(coalesce(p_batch, 10), 1), 50))
  loop
    v_run := (v_msg.message ->> 'run')::uuid;
    v_unit := v_msg.message ->> 'unit';
    v_school := (v_msg.message ->> 'school')::uuid;
    if not exists (select 1 from public.paystack_runs as r where r.id = v_run and r.finished_at is null) then
      perform pgmq.delete('paystack_jobs', v_msg.msg_id);
      continue;
    end if;
    if v_msg.read_ct > 5 then
      if pgmq.archive('paystack_jobs', v_msg.msg_id) then
        perform private.count_paystack_job(v_run, jsonb_build_array(jsonb_build_object(
          'kind', 'job_problem',
          'detail', format('gave up after five tries: %s', case
            when v_unit = 'payments' then format('Paystack''s payments from %s', v_msg.message ->> 'from')
            when v_school is null then 'DriveRush''s payouts'
            else format('the payouts of %s', coalesce((select s.name from public.schools as s where s.id = v_school), 'a school'))
          end))), 0, v_unit = 'payments', null);
      end if;
      continue;
    end if;
    if v_unit = 'payouts' and v_school is not null then
      select ps.paystack_subaccount_code, sa.paystack_number into v_code, v_number
        from public.school_payment_settings as ps
        left join public.school_subaccounts as sa on sa.code = ps.paystack_subaccount_code
       where ps.school_id = v_school
         and ps.paystack_subaccount_code is not null
         and private.subaccount_is_current(ps.paystack_subaccount_code);
      if v_code is null then
        if pgmq.delete('paystack_jobs', v_msg.msg_id) then
          perform private.count_paystack_job(v_run, '[]'::jsonb, 0, false, null);
        end if;
        continue;
      end if;
    else
      v_code := null;
      v_number := null;
    end if;
    msg_id := v_msg.msg_id;
    run_id := v_run;
    unit := v_unit;
    school_id := v_school;
    subaccount := v_code;
    subaccount_number := v_number;
    window_from := (v_msg.message ->> 'from')::timestamptz;
    window_to := (v_msg.message ->> 'to')::timestamptz;
    return next;
  end loop;
end;
$$;

-- The payments function says how a job went (p_outcome):
--   {"retry": true}                     Paystack asked it to slow down: the
--                                       job comes back after three minutes;
--   {"problems": [...]}                 what it could not do, word for word;
--   {"transactions": [...] | null}      a payments job: Paystack's payments
--                                       of its slice (null: not read),
--                                       compared at once;
--   {"balance_kes": n}                  DriveRush's job: Paystack's balance.
-- A job finished twice (a slow call another took over) counts once.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function private.finish_paystack_job(
  p_msg_id bigint,
  p_run_id uuid,
  p_unit text,
  p_from timestamptz,
  p_to timestamptz,
  p_outcome jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outcome jsonb := coalesce(p_outcome, '{}'::jsonb);
  v_issues jsonb;
  v_payments integer := 0;
  v_unread boolean := false;
  v_problems text[];
begin
  if jsonb_typeof(v_outcome) <> 'object' or p_unit is null or p_unit not in ('payouts', 'payments') then
    raise exception 'bad_outcome' using errcode = '22023';
  end if;
  if coalesce((v_outcome ->> 'retry')::boolean, false) then
    return;
  end if;
  if not pgmq.delete('paystack_jobs', p_msg_id) then
    return;
  end if;
  select coalesce(array_agg(x), '{}') into v_problems
    from jsonb_array_elements_text(case when jsonb_typeof(v_outcome -> 'problems') = 'array'
                                        then v_outcome -> 'problems' else '[]'::jsonb end) as x;
  v_issues := private.paystack_problem_issues(v_problems);
  if p_unit = 'payments' then
    if jsonb_typeof(v_outcome -> 'transactions') = 'array' then
      v_issues := v_issues || private.paystack_payment_issues(p_from, p_to, v_outcome -> 'transactions');
      v_payments := jsonb_array_length(v_outcome -> 'transactions');
    else
      v_unread := true;
    end if;
  end if;
  perform private.count_paystack_job(p_run_id, v_issues, v_payments, v_unread,
                                     nullif(v_outcome ->> 'balance_kes', '')::numeric);
end;
$$;

-- One job of a run done: its findings kept, and the run closed when it was
-- the last.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.finish_paystack_job, private.claim_paystack_jobs
create or replace function private.count_paystack_job(
  p_run_id uuid,
  p_issues jsonb,
  p_payments integer,
  p_unread boolean,
  p_balance_kes numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_left integer;
begin
  update public.paystack_runs
     set issues = issues || coalesce(p_issues, '[]'::jsonb),
         paystack_payments = paystack_payments + coalesce(p_payments, 0),
         payments_unread = payments_unread or coalesce(p_unread, false),
         paystack_balance_kes = coalesce(p_balance_kes, paystack_balance_kes),
         units_left = greatest(units_left - 1, 0)
   where id = p_run_id and finished_at is null
  returning units_left into v_left;
  if v_left = 0 then
    perform private.finish_paystack_run(p_run_id);
  end if;
end;
$$;

-- Closes a run: the jobs' findings (their problems first), whether some of
-- Paystack's payments could not be read, and the book-wide issues, saved
-- as one check (staff told of a mismatch). Twice is once.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.count_paystack_job, private.start_paystack_run
create or replace function private.finish_paystack_run(p_run_id uuid, p_now timestamptz default now())
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.paystack_runs;
  v_issues jsonb;
  v_check uuid;
begin
  select * into v_run from public.paystack_runs where id = p_run_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_run.finished_at is not null then
    return v_run.check_id;
  end if;
  v_issues := coalesce((
    select jsonb_agg(e order by (e ->> 'kind') <> 'job_problem', n)
      from jsonb_array_elements(v_run.issues) with ordinality as x (e, n)), '[]'::jsonb);
  if v_run.payments_unread then
    v_issues := v_issues || jsonb_build_array(jsonb_build_object(
      'kind', 'paystack_unreachable',
      'detail', 'Some of Paystack''s payments could not be read, so they were not compared.'));
  end if;
  v_check := private.save_paystack_check(
    v_run.window_from, v_run.window_to,
    case when v_run.payments_unread then null else v_run.paystack_payments end,
    v_run.paystack_balance_kes,
    v_issues || private.paystack_book_issues(p_now),
    p_now);
  update public.paystack_runs set finished_at = p_now, check_id = v_check where id = p_run_id;
  return v_check;
end;
$$;

-- Paystack's number for a subaccount, kept once asked (its payouts are
-- filed under it), so the next run asks Paystack one thing a school.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function private.remember_subaccount_number(p_code text, p_number text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_number is null or p_number !~ '^[0-9]{1,20}$' then
    raise exception 'bad_number' using errcode = '22023';
  end if;
  update public.school_subaccounts set paystack_number = p_number
   where code = p_code and paystack_number is distinct from p_number;
end;
$$;

-- Of these payout ids, the ones already recorded for another payee
-- (DriveRush, or another school): a list Paystack answered with someone
-- else's payouts is never recorded on this one.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function private.settlements_elsewhere(p_ids text[], p_school_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct s.paystack_id), '{}')
    from public.paystack_settlements as s
   where s.paystack_id = any (coalesce(p_ids, '{}'))
     and s.school_id is distinct from p_school_id;
$$;

-- Public wrappers the payments function calls through the Data API
-- (service role only).

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, check)
create or replace function public.start_paystack_run()
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.start_paystack_run('manual', now(), false);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function public.claim_paystack_jobs(p_batch integer default 10)
returns table (
  msg_id bigint,
  run_id uuid,
  unit text,
  school_id uuid,
  subaccount text,
  subaccount_number text,
  window_from timestamptz,
  window_to timestamptz
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.claim_paystack_jobs(p_batch);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function public.finish_paystack_job(
  p_msg_id bigint,
  p_run_id uuid,
  p_unit text,
  p_outcome jsonb,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.finish_paystack_job(p_msg_id, p_run_id, p_unit, p_from, p_to, p_outcome);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function public.remember_subaccount_number(p_code text, p_number text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.remember_subaccount_number(p_code, p_number);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function public.settlements_elsewhere(p_ids text[], p_school_id uuid default null)
returns text[]
language sql
stable
security invoker
set search_path = ''
as $$
  select private.settlements_elsewhere(p_ids, p_school_id);
$$;

-- The payments function, stopping with jobs left, wakes the next call
-- (through pg_net, so this call can end). Answers whether it did.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, queue)
create or replace function public.continue_paystack_queue()
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.kick_payment_jobs('queue') is not null;
$$;

revoke all on function private.payment_jobs_ready() from public;
revoke all on function private.schools_with_money_in_flight(timestamptz) from public;
revoke all on function private.start_paystack_run(text, timestamptz, boolean) from public;
revoke all on function private.claim_paystack_jobs(integer) from public;
revoke all on function private.finish_paystack_job(bigint, uuid, text, timestamptz, timestamptz, jsonb) from public;
revoke all on function private.count_paystack_job(uuid, jsonb, integer, boolean, numeric) from public;
revoke all on function private.finish_paystack_run(uuid, timestamptz) from public;
revoke all on function private.remember_subaccount_number(text, text) from public;
revoke all on function private.settlements_elsewhere(text[], uuid) from public;
revoke all on function public.start_paystack_run() from public;
revoke all on function public.claim_paystack_jobs(integer) from public;
revoke all on function public.finish_paystack_job(bigint, uuid, text, jsonb, timestamptz, timestamptz) from public;
revoke all on function public.remember_subaccount_number(text, text) from public;
revoke all on function public.settlements_elsewhere(text[], uuid) from public;
revoke all on function public.continue_paystack_queue() from public;
grant execute on function private.payment_jobs_ready() to service_role;
grant execute on function private.schools_with_money_in_flight(timestamptz) to service_role;
grant execute on function private.start_paystack_run(text, timestamptz, boolean) to service_role;
grant execute on function private.claim_paystack_jobs(integer) to service_role;
grant execute on function private.finish_paystack_job(bigint, uuid, text, timestamptz, timestamptz, jsonb) to service_role;
grant execute on function private.count_paystack_job(uuid, jsonb, integer, boolean, numeric) to service_role;
grant execute on function private.finish_paystack_run(uuid, timestamptz) to service_role;
grant execute on function private.remember_subaccount_number(text, text) to service_role;
grant execute on function private.settlements_elsewhere(text[], uuid) to service_role;
grant execute on function public.start_paystack_run() to service_role;
grant execute on function public.claim_paystack_jobs(integer) to service_role;
grant execute on function public.finish_paystack_job(bigint, uuid, text, jsonb, timestamptz, timestamptz) to service_role;
grant execute on function public.remember_subaccount_number(text, text) to service_role;
grant execute on function public.settlements_elsewhere(text[], uuid) to service_role;
grant execute on function public.continue_paystack_queue() to service_role;

comment on function private.payment_jobs_ready() is
  'Whether the jobs can call the payments function (its address and secret in Vault).';
comment on function private.schools_with_money_in_flight(timestamptz) is
  'Schools with a current subaccount and a sale no payout covers yet, or a payout not yet paid.';
comment on function private.start_paystack_run(text, timestamptz, boolean) is
  'Starts the check against Paystack as queued jobs (hourly, daily or manual) and wakes the payments function.';
comment on function private.claim_paystack_jobs(integer) is
  'The payments function takes a few of a run''s jobs, each with what it needs.';
comment on function private.finish_paystack_job(bigint, uuid, text, timestamptz, timestamptz, jsonb) is
  'The payments function says how a job went: problems, Paystack''s payments compared, the balance, or retry.';
comment on function private.count_paystack_job(uuid, jsonb, integer, boolean, numeric) is
  'Counts one job of a run done and closes the run after its last.';
comment on function private.finish_paystack_run(uuid, timestamptz) is
  'Closes a run into one check against Paystack, with the book-wide issues.';
comment on function private.remember_subaccount_number(text, text) is
  'Keeps Paystack''s number for a subaccount once asked.';
comment on function private.settlements_elsewhere(text[], uuid) is
  'Of these payout ids, those recorded for another payee.';
comment on function public.start_paystack_run() is
  'The payments function starts a check to work through itself (service role only).';
comment on function public.claim_paystack_jobs(integer) is
  'The payments function''s way in to claim_paystack_jobs (service role only).';
comment on function public.finish_paystack_job(bigint, uuid, text, jsonb, timestamptz, timestamptz) is
  'The payments function''s way in to finish_paystack_job (service role only).';
comment on function public.remember_subaccount_number(text, text) is
  'The payments function''s way in to remember_subaccount_number (service role only).';
comment on function public.settlements_elsewhere(text[], uuid) is
  'The payments function''s way in to settlements_elsewhere (service role only).';
comment on function public.continue_paystack_queue() is
  'The payments function wakes its next call while jobs wait (service role only).';
