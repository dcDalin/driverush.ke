-- ===================================================
-- Is DriveRush in step with Paystack? (owner, 2026-12-15)
-- ===================================================
-- Paystack is the source of truth for money; the database is its copy
-- (payments.status and fee_kes from Paystack's verify, paystack_settlements
-- from its payouts). The schools' payouts once went unimported for days and
-- nothing said so: every check looked at what arrived, none at what should
-- have. Every hour (owner, 2026-12-16) a run of queued jobs reads
-- Paystack's payouts, payments and balance (paystack_runs.sql) and these
-- pieces compare them with the copy; one row in public.paystack_checks a
-- run, and staff are told when something does not match.
--
-- What does not match (issues[].kind):
--   paystack_only         Paystack took a payment DriveRush has no record of
--   not_ours              a payment on DriveRush's business that is not a
--                         DriveRush checkout (reference not dr_)
--   paid_not_settled      Paystack took it; DriveRush still has it pending
--                         or failed (a learner who paid and has no pass)
--   settled_not_paid      DriveRush has it paid; Paystack does not
--   refunded_at_paystack  Paystack reversed it; DriveRush has it paid
--   amount_differs        both paid, different amounts or not shillings
--   fee_differs           Paystack's fee and ours differ by a cent or more
--   not_paid_out          a sale more than three working days old that no
--                         payout covers: DriveRush's share, or the school's
--   payout_differs        a payout that is not what its sales add up to
--   payout_without_sales  a payout whose sales Paystack did not list
--   job_problem           the payout import met something it could not do
--   paystack_unreachable  Paystack's payments could not be read at all
--   and_more              more than 200: the rest are not listed
--
-- Only the current Paystack business's are compared (owner, 2026-12-15:
-- private.paystack_since): payments and sales made, and payouts imported,
-- before the switch belong to the older business and are reconciled by
-- hand.
-- ===================================================

-- Kenya's working days (Monday to Friday) after one day, up to and
-- including another: a payment on a Friday is one working day old on
-- Monday. Public holidays are not known, so a holiday can make a payout a
-- day late against it: the check waits three working days where Paystack
-- takes two.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.record_paystack_check
create or replace function private.working_days_after(p_from date, p_to date)
returns integer
language sql
immutable
set search_path = ''
as $$
  select count(*)::integer
    from generate_series(p_from + 1, p_to, interval '1 day') as d
   where extract(isodow from d) < 6;
$$;

-- Paystack's payments created in [p_from, p_to) against DriveRush's copy
-- (p_transactions: [{reference, status, amount_kes, fees_kes, currency,
-- created_at}], asked of Paystack an hour wider on each side; null when
-- Paystack did not answer). One slice of a run, or a whole check: the
-- issues, each kind newest first.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.record_paystack_check, private.finish_paystack_job
create or replace function private.paystack_payment_issues(
  p_from timestamptz,
  p_to timestamptz,
  p_transactions jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- Before the switch to the current Paystack business, everything was an
  -- older business's: reconciled by hand, never asked of this key.
  v_business timestamptz := private.paystack_since();
  v_issues jsonb := '[]'::jsonb;
begin
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'bad_window' using errcode = '22023';
  end if;
  if p_transactions is not null and jsonb_typeof(p_transactions) <> 'array' then
    raise exception 'bad_transactions' using errcode = '22023';
  end if;
  if p_transactions is null then
    v_issues := v_issues || jsonb_build_array(jsonb_build_object(
      'kind', 'paystack_unreachable',
      'detail', 'Paystack''s payments could not be read, so they were not compared.'));
  else
    v_issues := v_issues || coalesce((
      with theirs as (
        -- One row a reference (a paid try wins over a failed one).
        select distinct on (t ->> 'reference')
               t ->> 'reference' as ref,
               lower(coalesce(t ->> 'status', '')) as status,
               (t ->> 'amount_kes')::numeric as amount,
               nullif(t ->> 'fees_kes', '')::numeric as fees,
               upper(coalesce(nullif(t ->> 'currency', ''), 'KES')) as currency,
               (t ->> 'created_at')::timestamptz as created_at
          from jsonb_array_elements(p_transactions) as t
         where nullif(btrim(t ->> 'reference'), '') is not null
           and (t ->> 'created_at')::timestamptz >= v_business
         order by t ->> 'reference', (lower(coalesce(t ->> 'status', '')) = 'success') desc
      ),
      ours as (
        select p.provider_ref as ref, p.status::text as status, p.amount_kes, p.fee_kes, p.created_at,
               sc.name as school
          from public.payments as p
          left join public.schools as sc on sc.id = p.school_id
         where p.provider = 'paystack' and p.provider_ref is not null
           and p.created_at >= v_business
      ),
      found as (
        -- Paystack took the money; DriveRush has it as paid nowhere.
        select case when o.ref is null and th.ref !~ '^dr_' then 'not_ours'
                    when o.ref is null then 'paystack_only'
                    else 'paid_not_settled' end as kind,
               th.ref, th.amount, o.status as ours, th.status as theirs, o.school, th.created_at as at
          from theirs as th
          left join ours as o on o.ref = th.ref
         where th.status = 'success'
           and th.created_at >= p_from and th.created_at < p_to
           and (o.ref is null or o.status not in ('succeeded', 'refunded'))
        union all
        -- DriveRush has it paid; Paystack has no payment for it.
        select 'settled_not_paid', o.ref, o.amount_kes, o.status, coalesce(th.status, 'missing'), o.school, o.created_at
          from ours as o
          left join theirs as th on th.ref = o.ref
         where o.status in ('succeeded', 'refunded')
           and o.created_at >= p_from and o.created_at < p_to
           and coalesce(th.status, 'missing') not in ('success', 'reversed')
        union all
        -- Paystack gave it back; DriveRush still has it paid.
        select 'refunded_at_paystack', o.ref, o.amount_kes, o.status, th.status, o.school, o.created_at
          from ours as o
          join theirs as th on th.ref = o.ref
         where o.status = 'succeeded' and th.status = 'reversed'
           and o.created_at >= p_from and o.created_at < p_to
        union all
        -- Both paid, not the same money.
        select 'amount_differs', o.ref, th.amount, o.amount_kes::text || ' KES', th.amount::text || ' ' || th.currency,
               o.school, o.created_at
          from ours as o
          join theirs as th on th.ref = o.ref
         where o.status in ('succeeded', 'refunded') and th.status in ('success', 'reversed')
           and o.created_at >= p_from and o.created_at < p_to
           and (th.currency <> 'KES' or th.amount is distinct from o.amount_kes::numeric)
        union all
        -- Paystack's fee, to the cent, against ours.
        select 'fee_differs', o.ref, th.fees, o.fee_kes::text, th.fees::text, o.school, o.created_at
          from ours as o
          join theirs as th on th.ref = o.ref
         where o.status in ('succeeded', 'refunded') and th.status in ('success', 'reversed')
           and o.created_at >= p_from and o.created_at < p_to
           and o.fee_kes is not null and th.fees is not null
           and abs(th.fees - o.fee_kes) >= 0.01
      )
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'kind', f.kind, 'reference', f.ref, 'amount_kes', f.amount,
               'ours', f.ours, 'theirs', f.theirs, 'school', f.school))
             order by f.at desc, f.ref, f.kind)
        from found as f), '[]'::jsonb);
  end if;

  return v_issues;
end;
$$;

-- What only the whole book can say, over 30 days: every sale paid out
-- (DriveRush's share by a payout to DriveRush, a school's by a payout to
-- that school) within three working days, and every payout against the
-- sales it paid. Asked once a run, after all its jobs.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.record_paystack_check, private.finish_paystack_run
create or replace function private.paystack_book_issues(p_now timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.nairobi_date(p_now);
  v_since timestamptz := p_now - interval '30 days';
  v_business timestamptz := private.paystack_since();
  v_issues jsonb := '[]'::jsonb;
begin
  v_issues := v_issues || coalesce((
    with sales as (
      select p.provider_ref as ref, p.school_id, sc.name as school, p.settled_at,
             p.amount_kes, p.driverush_share_kes, p.school_share_kes, p.fee_kes
        from public.payments as p
        left join public.schools as sc on sc.id = p.school_id
       where p.provider = 'paystack' and p.status = 'succeeded'
         and p.settled_at >= greatest(v_since, v_business) and p.settled_at < p_now
         and p.created_at >= v_business
         and private.working_days_after(private.nairobi_date(p.settled_at), v_today) > 3
    ),
    unpaid as (
      select s.ref, s.settled_at, 'DriveRush' as payee, s.school,
             case when s.school_id is null then s.amount_kes - coalesce(s.fee_kes, 0)
                  else s.driverush_share_kes end as amount
        from sales as s
       where not exists (
         select 1 from public.paystack_settlements as st
          where st.school_id is null and st.status = 'success' and st.payment_refs @> array[s.ref])
      union all
      select s.ref, s.settled_at, s.school, s.school, s.school_share_kes - coalesce(s.fee_kes, 0)
        from sales as s
       where s.school_id is not null
         and not exists (
           select 1 from public.paystack_settlements as st
            where st.school_id = s.school_id and st.status = 'success' and st.payment_refs @> array[s.ref])
    )
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'kind', 'not_paid_out', 'reference', u.ref, 'payee', u.payee, 'school', u.school,
             'amount_kes', round(u.amount, 2), 'paid_on', private.nairobi_date(u.settled_at)))
           order by u.settled_at desc, u.ref, u.payee)
      from unpaid as u), '[]'::jsonb);

  -- Payouts against their sales.
  v_issues := v_issues || coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'kind', case when cardinality(st.payment_refs) = 0 then 'payout_without_sales' else 'payout_differs' end,
             'payout', st.paystack_id, 'payee', coalesce(sc.name, 'DriveRush'), 'school', sc.name,
             'amount_kes', st.amount_kes, 'expected_kes', st.expected_kes, 'paid_on', st.settled_on))
           order by st.settled_on desc, st.paystack_id)
      from public.paystack_settlements as st
      left join public.schools as sc on sc.id = st.school_id
     where st.status = 'success' and st.settled_on between v_today - 30 and v_today
       and st.imported_at >= v_business
       -- An older business's payout recorded by hand is not this key's.
       and coalesce(st.raw ->> 'source', '') <> 'by_hand'
       and (cardinality(st.payment_refs) = 0
            or (st.expected_kes is not null and abs(st.expected_kes - st.amount_kes) >= 0.01))), '[]'::jsonb);

  return v_issues;
end;
$$;

-- Records one check: the issues (a runaway guard lists 200 and counts the
-- rest), "At Paystack" in DriveRush's own book beside Paystack's balance,
-- and tells staff when something does not match (once a Nairobi day).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.record_paystack_check, private.finish_paystack_run
create or replace function private.save_paystack_check(
  p_from timestamptz,
  p_to timestamptz,
  p_payments integer,
  p_balance_kes numeric,
  p_issues jsonb,
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.nairobi_date(p_now);
  v_issues jsonb := coalesce(p_issues, '[]'::jsonb);
  v_count integer;
  v_books numeric(14, 2);
  v_id uuid;
begin
  v_count := jsonb_array_length(v_issues);
  if v_count > 200 then
    v_issues := (select jsonb_agg(e order by n) from jsonb_array_elements(v_issues) with ordinality as x (e, n) where n <= 200)
                || jsonb_build_array(jsonb_build_object('kind', 'and_more', 'count', v_count - 200));
  end if;

  select coalesce(sum(l.debit_kes - l.credit_kes), 0) into v_books
    from public.journal_lines as l
    join public.ledger_accounts as a on a.id = l.account_id
   where l.book_id = private.ledger_platform_book() and a.code = '1020';

  insert into public.paystack_checks (
    checked_at, window_from, window_to, paystack_payments, paystack_balance_kes,
    books_at_paystack_kes, issues
  ) values (
    p_now, p_from, p_to, p_payments, round(p_balance_kes, 2), v_books, v_issues
  )
  returning id into v_id;

  if jsonb_array_length(v_issues) > 0 then
    perform private.notify(s.user_id, 'paystack_out_of_step', null,
                           jsonb_build_object('count', least(v_count, 999)),
                           '/console/finance', 'paystack-check:' || v_today::text)
       from private.staff_people() as s;
    update public.paystack_checks set notified = true where id = v_id;
  end if;
  return v_id;
end;
$$;

-- One whole check in one call: the jobs' problems, Paystack's payments in
-- the window, the book's sales and payouts, saved. The hourly run does the
-- same in parts (paystack_runs.sql); this is its reference, and the tests'.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: tests
create or replace function private.record_paystack_check(
  p_from timestamptz,
  p_to timestamptz,
  p_transactions jsonb,
  p_balance_kes numeric,
  p_problems text[],
  p_now timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.save_paystack_check(
    p_from, p_to,
    case when jsonb_typeof(p_transactions) = 'array' then jsonb_array_length(p_transactions) end,
    p_balance_kes,
    private.paystack_problem_issues(p_problems)
      || private.paystack_payment_issues(p_from, p_to, p_transactions)
      || private.paystack_book_issues(p_now),
    p_now);
end;
$$;

-- The jobs' own problems, word for word, as issues.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.record_paystack_check, private.finish_paystack_job
create or replace function private.paystack_problem_issues(p_problems text[])
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', 'job_problem', 'detail', left(btrim(m), 300)) order by m), '[]'::jsonb)
    from unnest(coalesce(p_problems, '{}')) as m
   where btrim(m) <> '';
$$;

-- The latest check, for the console's Finance overview: when, what was
-- read, the balances and what did not match. Null before the first.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console Finance overview (session)
create or replace function private.admin_paystack_check()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
             'checked_at', c.checked_at, 'window_from', c.window_from, 'window_to', c.window_to,
             'paystack_payments', c.paystack_payments,
             'paystack_balance_kes', c.paystack_balance_kes,
             'books_at_paystack_kes', c.books_at_paystack_kes,
             'ok', c.ok, 'issues', c.issues,
             'kind', r.kind, 'schools', r.schools,
             'business', (select b.id from public.paystack_businesses as b order by b.since desc limit 1),
             'business_since', nullif(private.paystack_since(), '-infinity'::timestamptz),
             -- A run under way: how far along (the Finance page says so).
             'running', (select jsonb_build_object('kind', o.kind, 'started_at', o.started_at,
                                                   'total', o.units_total, 'left', o.units_left)
                           from public.paystack_runs as o
                          where o.finished_at is null
                          order by o.started_at desc limit 1))
      from public.paystack_checks as c
      left join public.paystack_runs as r on r.check_id = c.id
     order by c.checked_at desc
     limit 1);
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console Finance overview (session)
create or replace function public.admin_paystack_check()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_paystack_check();
$$;

-- "Check now": starts a run (paystack_runs.sql), or answers for the one
-- already running. Answers whether one runs now (false where the jobs have
-- no secret, as on a stack without functions: nothing would do the work).
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console Finance overview (session)
create or replace function private.admin_run_paystack_check()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.start_paystack_run('manual') is not null;
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console Finance overview (session)
create or replace function public.admin_run_paystack_check()
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.admin_run_paystack_check();
$$;

revoke all on function private.working_days_after(date, date) from public;
revoke all on function private.record_paystack_check(timestamptz, timestamptz, jsonb, numeric, text[], timestamptz) from public;
revoke all on function private.paystack_payment_issues(timestamptz, timestamptz, jsonb) from public;
revoke all on function private.paystack_book_issues(timestamptz) from public;
revoke all on function private.save_paystack_check(timestamptz, timestamptz, integer, numeric, jsonb, timestamptz) from public;
revoke all on function private.paystack_problem_issues(text[]) from public;
revoke all on function private.admin_paystack_check() from public;
revoke all on function public.admin_paystack_check() from public;
revoke all on function private.admin_run_paystack_check() from public;
revoke all on function public.admin_run_paystack_check() from public;
grant execute on function private.working_days_after(date, date) to service_role;
grant execute on function private.record_paystack_check(timestamptz, timestamptz, jsonb, numeric, text[], timestamptz) to service_role;
grant execute on function private.paystack_payment_issues(timestamptz, timestamptz, jsonb) to service_role;
grant execute on function private.paystack_book_issues(timestamptz) to service_role;
grant execute on function private.save_paystack_check(timestamptz, timestamptz, integer, numeric, jsonb, timestamptz) to service_role;
grant execute on function private.paystack_problem_issues(text[]) to service_role;
grant execute on function private.admin_paystack_check() to service_role;
grant execute on function public.admin_paystack_check() to service_role;
grant execute on function private.admin_run_paystack_check() to service_role;
grant execute on function public.admin_run_paystack_check() to service_role;

comment on function private.working_days_after(date, date) is
  'Monday-to-Friday days after one date up to and including another.';
comment on function private.record_paystack_check(timestamptz, timestamptz, jsonb, numeric, text[], timestamptz) is
  'One whole check against Paystack in one call (the hourly run does it in parts): records it and tells staff of a mismatch.';
comment on function private.paystack_payment_issues(timestamptz, timestamptz, jsonb) is
  'Paystack''s payments in a window against DriveRush''s copy: what does not match.';
comment on function private.paystack_book_issues(timestamptz) is
  'Sales not paid out within three working days, and payouts that do not match their sales.';
comment on function private.save_paystack_check(timestamptz, timestamptz, integer, numeric, jsonb, timestamptz) is
  'Records a check against Paystack with its issues and tells staff when something does not match.';
comment on function private.paystack_problem_issues(text[]) is
  'The jobs'' own problems as check issues.';
comment on function private.admin_paystack_check() is
  'Staff: the latest check against Paystack.';
comment on function public.admin_paystack_check() is
  'Staff: the latest check against Paystack.';
comment on function private.admin_run_paystack_check() is
  'Staff: starts a check against Paystack now (payouts imported, payments compared).';
comment on function public.admin_run_paystack_check() is
  'Staff: starts a check against Paystack now (payouts imported, payments compared).';
