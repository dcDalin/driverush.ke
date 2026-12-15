-- ===================================================
-- FUNCTIONS: the payment jobs (owner, 2026-12-09)
-- ===================================================
-- Supabase does the scheduled work, not the site. pg_cron runs these
-- (private.setup_jobs, notification_jobs.sql):
--
--   payment-reconcile  every quarter hour: if a pending payment is due a
--                      check, or the schools' subaccounts are due their
--                      sweep (paystack_sync.sql), wakes the Edge Function
--                      `payments` (route /jobs, task reconcile), which asks
--                      Paystack how each payment ended and settles or fails
--                      it, then puts every subaccount in step with the
--                      database. Nothing due, no call.
--
-- A change Paystack should hear of wakes the same function at once (task
-- paystack, from private.request_paystack_sync), without waiting for cron.
--   payment-daily      once a day: the same function imports Paystack's
--                      payouts and its banks (task daily).
--   payment-payouts    every two hours: the payouts alone (task payouts;
--                      owner, 2026-12-15: Paystack sends no webhook when it
--                      pays a bank).
-- The daily task also checks DriveRush against Paystack
-- (ledger/functions/paystack_check.sql); task check is the payouts and that
-- check alone, from the console's "Check now".
--   ledger-recognise,
--   progress-nightly,
--   prune-job-history  plain SQL, no function called.
--
-- The free plan counts Edge Function calls, so the database decides first
-- whether there is work; the function's address and its bearer secret are
-- in Vault (private.set_job_secret), never in a job's text.

-- The pending payments due a check now, claimed for one run: each one's
-- next check moves along the back-off as it is taken (two hours after the
-- first, then a day, and none a week after the checkout), so a run that
-- dies or a Paystack that does not answer never has it asked again within
-- minutes. Rows another run holds are skipped.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, reconcile), tests
create or replace function private.claim_payment_checks(p_limit integer default 25, p_now timestamptz default now())
returns setof text
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with due as (
    select p.id
      from public.payments as p
     where p.status = 'pending'
       and p.provider = 'paystack'
       and p.provider_ref is not null
       and p.next_check_at <= p_now
     order by p.next_check_at
     limit greatest(1, least(coalesce(p_limit, 25), 100))
     for update skip locked
  ), nxt as (
    select d.id,
           p_now + case when p.checks = 0 then interval '2 hours' else interval '1 day' end as at,
           p.created_at
      from due as d
      join public.payments as p on p.id = d.id
  )
  update public.payments as p
     set checks = least(p.checks + 1, 32767),
         next_check_at = case when n.at > n.created_at + interval '7 days' then null else n.at end
    from nxt as n
   where p.id = n.id
  returning p.provider_ref;
end;
$$;

-- Whether a pending payment is due a check: the quarter-hour job's question
-- before it calls anything (the partial index payments_due_check_idx).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.kick_payment_jobs
create or replace function private.payment_check_due(p_now timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.payments as p
     where p.status = 'pending'
       and p.provider = 'paystack'
       and p.next_check_at <= p_now
  );
$$;

-- The schools' Paystack subaccounts whose payouts are imported (the demo
-- seed's ACCT_demo_ ones are not Paystack's). DriveRush's own payouts are
-- asked for as subaccount "none" by the function.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, daily)
create or replace function private.payout_accounts()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct s.paystack_subaccount_code order by s.paystack_subaccount_code), '{}')
    from public.school_payment_settings as s
   where s.paystack_subaccount_code is not null
     and s.paystack_subaccount_code not like 'ACCT\_demo\_%'
     -- The current Paystack business's only: its key cannot ask about
     -- another's (owner, 2026-12-15).
     and private.subaccount_is_current(s.paystack_subaccount_code);
$$;

-- Of these Paystack payout ids, the ones already recorded as paid out: the
-- function asks Paystack for the payments in a payout only once.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, daily)
create or replace function private.recorded_settlements(p_ids text[])
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct s.paystack_id), '{}')
    from public.paystack_settlements as s
   where s.paystack_id = any (coalesce(p_ids, '{}'))
     and s.status = 'success';
$$;

-- Replaces Paystack's Kenyan banks with today's list (the daily job). An
-- empty or malformed list changes nothing: the forms keep yesterday's.
-- Answers how many banks the list now holds.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, daily)
create or replace function private.replace_paystack_banks(p_banks jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if jsonb_typeof(p_banks) is distinct from 'array' then
    return (select count(*)::integer from public.paystack_banks);
  end if;
  select count(distinct btrim(b ->> 'code'))::integer into v_rows
    from jsonb_array_elements(p_banks) as b
   where coalesce(btrim(b ->> 'code'), '') <> '' and coalesce(btrim(b ->> 'name'), '') <> '';
  if v_rows = 0 then
    return (select count(*)::integer from public.paystack_banks);
  end if;
  delete from public.paystack_banks as pb
   where not exists (select 1 from jsonb_array_elements(p_banks) as b
                      where btrim(b ->> 'code') = pb.code and coalesce(btrim(b ->> 'name'), '') <> '');
  insert into public.paystack_banks (code, name, updated_at)
    select distinct on (btrim(b ->> 'code')) btrim(b ->> 'code'), btrim(b ->> 'name'), now()
      from jsonb_array_elements(p_banks) as b
     where coalesce(btrim(b ->> 'code'), '') <> '' and coalesce(btrim(b ->> 'name'), '') <> ''
  on conflict (code) do update set name = excluded.name, updated_at = excluded.updated_at;
  return v_rows;
end;
$$;

-- Wakes the Edge Function `payments` for a job, with the secret from Vault.
-- `reconcile` only when a payment is due a check or the subaccounts their
-- sweep; `daily` and `paystack` (the schools marked for Paystack) always. Not set up
-- (no secret, a stack without functions): nothing, quietly. The answer
-- comes back to pg_net, which keeps it six hours (net._http_response).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (payment-reconcile, payment-daily, payment-payouts), request_paystack_sync, admin_run_paystack_check, tests
create or replace function private.kick_payment_jobs(p_task text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if p_task is null or p_task not in ('reconcile', 'daily', 'payouts', 'check', 'paystack') then
    raise exception 'bad_task' using errcode = '22023';
  end if;
  if p_task = 'reconcile' and not (private.payment_check_due() or private.paystack_sweep_due()) then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'payment_jobs_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/payments/jobs',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := jsonb_build_object('task', p_task),
    timeout_milliseconds := 120000
  );
end;
$$;

-- Keeps pg_cron's own log to a week: the every-minute email job alone
-- writes 1,440 rows a day.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (prune-job-history)
create or replace function private.prune_job_history(p_keep interval default interval '7 days')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from cron.job_run_details where end_time < now() - p_keep;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Public wrappers the Edge Function calls through the Data API (service
-- role only).

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, reconcile)
create or replace function public.claim_payment_checks(p_limit integer default 25)
returns setof text
language sql
security invoker
set search_path = ''
as $$
  select private.claim_payment_checks(p_limit);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, daily)
create or replace function public.payout_accounts()
returns text[]
language sql
security invoker
set search_path = ''
as $$
  select private.payout_accounts();
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, daily)
create or replace function public.recorded_settlements(p_ids text[])
returns text[]
language sql
security invoker
set search_path = ''
as $$
  select private.recorded_settlements(p_ids);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs, daily)
create or replace function public.replace_paystack_banks(p_banks jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select private.replace_paystack_banks(p_banks);
$$;

revoke all on function private.claim_payment_checks(integer, timestamptz) from public;
revoke all on function private.payment_check_due(timestamptz) from public;
revoke all on function private.payout_accounts() from public;
revoke all on function private.recorded_settlements(text[]) from public;
revoke all on function private.kick_payment_jobs(text) from public;
revoke all on function private.prune_job_history(interval) from public;
revoke all on function public.claim_payment_checks(integer) from public;
revoke all on function public.payout_accounts() from public;
revoke all on function public.recorded_settlements(text[]) from public;
revoke all on function private.replace_paystack_banks(jsonb) from public;
revoke all on function public.replace_paystack_banks(jsonb) from public;
grant execute on function private.claim_payment_checks(integer, timestamptz) to service_role;
grant execute on function private.payment_check_due(timestamptz) to service_role;
grant execute on function private.payout_accounts() to service_role;
grant execute on function private.recorded_settlements(text[]) to service_role;
grant execute on function private.kick_payment_jobs(text) to service_role;
grant execute on function private.prune_job_history(interval) to service_role;
grant execute on function public.claim_payment_checks(integer) to service_role;
grant execute on function public.payout_accounts() to service_role;
grant execute on function public.recorded_settlements(text[]) to service_role;
grant execute on function private.replace_paystack_banks(jsonb) to service_role;
grant execute on function public.replace_paystack_banks(jsonb) to service_role;

comment on function private.claim_payment_checks(integer, timestamptz) is
  'Pending payments due a check with Paystack, claimed: each one''s next check moves along the back-off.';
comment on function private.payment_check_due(timestamptz) is
  'Whether a pending payment is due a check (the reconcile job asks before calling anything).';
comment on function private.payout_accounts() is
  'The schools'' Paystack subaccounts whose payouts the payout jobs import.';
comment on function private.recorded_settlements(text[]) is
  'Of these Paystack payout ids, those already recorded as paid out.';
comment on function private.kick_payment_jobs(text) is
  'Wakes the payments Edge Function for a job (reconcile only when a payment is due).';
comment on function private.prune_job_history(interval) is
  'Deletes pg_cron''s run log older than a week.';
comment on function public.claim_payment_checks(integer) is
  'The Edge Function''s way in to claim_payment_checks (service role only).';
comment on function public.payout_accounts() is
  'The Edge Function''s way in to payout_accounts (service role only).';
comment on function public.recorded_settlements(text[]) is
  'The Edge Function''s way in to recorded_settlements (service role only).';
comment on function private.replace_paystack_banks(jsonb) is
  'Replaces Paystack''s Kenyan banks with today''s list (an empty list changes nothing).';
comment on function public.replace_paystack_banks(jsonb) is
  'The Edge Function''s way in to replace_paystack_banks (service role only).';
