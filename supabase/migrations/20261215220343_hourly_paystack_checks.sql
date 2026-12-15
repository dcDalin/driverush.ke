-- The check against Paystack every hour, as queued jobs (owner, 2026-12-16):
-- built for a thousand schools. A run (paystack_runs) queues one job for
-- DriveRush's payouts and balance, one per school with money in flight and
-- one per six hours of Paystack's payments on pgmq paystack_jobs; the
-- payments function works through them (payment-queue, every minute, and
-- its own wake), and the last job closes the run into paystack_checks.
-- record_paystack_check is split into pieces the jobs share; the
-- two-hourly payouts job and payout_accounts go; Paystack's number for a
-- subaccount is kept; payouts' references get a GIN index.
-- The schedule is data: setup_jobs() at the end makes the jobs on push.

SET local check_function_bodies = off;

DROP FUNCTION "private"."payout_accounts"();

DROP FUNCTION "public"."payout_accounts"();

DROP FUNCTION "public"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, text[], jsonb, numeric);

CREATE TABLE "public"."paystack_runs" (
  "id"                   uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "kind"                 text                     NOT NULL,
  "started_at"           timestamp with time zone NOT NULL DEFAULT now(),
  "finished_at"          timestamp with time zone,
  "window_from"          timestamp with time zone NOT NULL,
  "window_to"            timestamp with time zone NOT NULL,
  "units_total"          integer                  NOT NULL,
  "units_left"           integer                  NOT NULL,
  "schools"              integer                  NOT NULL DEFAULT 0,
  "issues"               jsonb                    NOT NULL DEFAULT '[]'::jsonb,
  "paystack_payments"    integer                  NOT NULL DEFAULT 0,
  "payments_unread"      boolean                  NOT NULL DEFAULT false,
  "paystack_balance_kes" numeric(14,2),
  "check_id"             uuid,
  CONSTRAINT "paystack_runs_check1" CHECK (((units_left >= 0) AND (units_left <= units_total))),
  CONSTRAINT "paystack_runs_check" CHECK ((window_to > window_from)),
  CONSTRAINT "paystack_runs_issues_check" CHECK ((jsonb_typeof(issues) = 'array'::text)),
  CONSTRAINT "paystack_runs_kind_check" CHECK ((kind = ANY (ARRAY['hourly'::text, 'daily'::text, 'manual'::text]))),
  CONSTRAINT "paystack_runs_paystack_payments_check" CHECK ((paystack_payments >= 0)),
  CONSTRAINT "paystack_runs_pkey" PRIMARY KEY (id),
  CONSTRAINT "paystack_runs_schools_check" CHECK ((schools >= 0)),
  CONSTRAINT "paystack_runs_units_total_check" CHECK ((units_total > 0))
);

ALTER TABLE "public"."paystack_runs"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."paystack_runs" FROM "anon", "authenticated";

ALTER TABLE "public"."school_subaccounts"
  ADD COLUMN "paystack_number" text;

CREATE OR REPLACE FUNCTION private.admin_paystack_check()
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.admin_run_paystack_check()
  RETURNS boolean
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.start_paystack_run('manual') is not null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.claim_paystack_jobs (
  p_batch integer DEFAULT 10
)
  RETURNS TABLE (
    msg_id            bigint,
    run_id            uuid,
    unit              text,
    school_id         uuid,
    subaccount        text,
    subaccount_number text,
    window_from       timestamp with time zone,
    window_to         timestamp with time zone
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.count_paystack_job (
  p_run_id      uuid,
  p_issues      jsonb,
  p_payments    integer,
  p_unread      boolean,
  p_balance_kes numeric
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.finish_paystack_job (
  p_msg_id  bigint,
  p_run_id  uuid,
  p_unit    text,
  p_from    timestamp with time zone,
  p_to      timestamp with time zone,
  p_outcome jsonb
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.finish_paystack_run (
  p_run_id uuid,
  p_now    timestamp with time zone DEFAULT now()
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.kick_payment_jobs (
  p_task text
)
  RETURNS bigint
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_url text;
  v_secret text;
begin
  if p_task is null or p_task not in ('reconcile', 'daily', 'queue', 'paystack') then
    raise exception 'bad_task' using errcode = '22023';
  end if;
  if p_task = 'reconcile' and not (private.payment_check_due() or private.paystack_sweep_due()) then
    return null;
  end if;
  if p_task = 'queue' and coalesce((select m.queue_length from pgmq.metrics('paystack_jobs') as m), 0) = 0 then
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
$function$;

CREATE OR REPLACE FUNCTION private.payment_jobs_ready()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select exists (select 1 from vault.decrypted_secrets where name = 'functions_url')
     and exists (select 1 from vault.decrypted_secrets where name = 'payment_jobs_secret');
$function$;

CREATE OR REPLACE FUNCTION private.paystack_book_issues (
  p_now timestamp with time zone DEFAULT now()
)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.paystack_payment_issues (
  p_from         timestamp with time zone,
  p_to           timestamp with time zone,
  p_transactions jsonb
)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.paystack_problem_issues (
  p_problems text[]
)
  RETURNS jsonb
  LANGUAGE sql
  IMMUTABLE
  SET search_path TO ''
  AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('kind', 'job_problem', 'detail', left(btrim(m), 300)) order by m), '[]'::jsonb)
    from unnest(coalesce(p_problems, '{}')) as m
   where btrim(m) <> '';
$function$;

CREATE OR REPLACE FUNCTION private.record_paystack_check (
  p_from         timestamp with time zone,
  p_to           timestamp with time zone,
  p_transactions jsonb,
  p_balance_kes  numeric,
  p_problems     text[],
  p_now          timestamp with time zone DEFAULT now()
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.remember_subaccount_number (
  p_code   text,
  p_number text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if p_number is null or p_number !~ '^[0-9]{1,20}$' then
    raise exception 'bad_number' using errcode = '22023';
  end if;
  update public.school_subaccounts set paystack_number = p_number
   where code = p_code and paystack_number is distinct from p_number;
end;
$function$;

CREATE OR REPLACE FUNCTION private.save_paystack_check (
  p_from        timestamp with time zone,
  p_to          timestamp with time zone,
  p_payments    integer,
  p_balance_kes numeric,
  p_issues      jsonb,
  p_now         timestamp with time zone DEFAULT now()
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.schools_with_money_in_flight (
  p_now timestamp with time zone DEFAULT now()
)
  RETURNS SETOF uuid
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.settlements_elsewhere (
  p_ids       text[],
  p_school_id uuid
)
  RETURNS text[]
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select coalesce(array_agg(distinct s.paystack_id), '{}')
    from public.paystack_settlements as s
   where s.paystack_id = any (coalesce(p_ids, '{}'))
     and s.school_id is distinct from p_school_id;
$function$;

CREATE OR REPLACE FUNCTION private.setup_jobs()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'notification_emails') then
    perform pgmq.create('notification_emails');
  end if;
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'outbound_emails') then
    perform pgmq.create('outbound_emails');
  end if;
  perform cron.schedule('notification-emails', '* * * * *', 'select private.kick_notification_emails()');
  perform cron.schedule('notify-daily', '0 3 * * *', 'select private.notify_daily()');
  perform cron.schedule('notify-follow-ups', '0 15 * * *', 'select private.notify_follow_ups()');
  perform cron.schedule('notify-weekly', '0 5 * * 1', 'select private.notify_weekly()');
  perform cron.schedule('notify-nudges', '0 16 * * *', 'select private.notify_nudges()');
  perform cron.schedule('prune-notifications', '30 0 * * *', 'select private.prune_notifications()');
  perform cron.schedule('payment-reconcile', '*/15 * * * *', 'select private.kick_payment_jobs(''reconcile'')');
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'paystack_jobs') then
    perform pgmq.create('paystack_jobs');
  end if;
  perform cron.schedule('payment-daily', '40 2 * * *', 'select private.kick_payment_jobs(''daily'')');
  -- The check against Paystack hourly, as queued jobs (owner, 2026-12-16);
  -- it took over from the two-hourly payouts job.
  perform cron.unschedule(j.jobid) from cron.job as j where j.jobname = 'payment-payouts';
  perform cron.schedule('payment-checks', '10 * * * *', 'select private.start_paystack_run(''hourly'')');
  perform cron.schedule('payment-queue', '* * * * *', 'select private.kick_payment_jobs(''queue'')');
  perform cron.schedule('ledger-recognise', '50 2 * * *', 'select private.ledger_recognise(private.nairobi_date(now()))');
  perform cron.schedule('progress-nightly', '10 3 * * *', 'select private.progress_nightly()');
  perform cron.schedule('prune-job-history', '20 3 * * *', 'select private.prune_job_history()');
end;
$function$;

CREATE OR REPLACE FUNCTION private.start_paystack_run (
  p_kind text,
  p_now  timestamp with time zone DEFAULT now(),
  p_wake boolean                  DEFAULT true
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.claim_paystack_jobs (
  p_batch integer DEFAULT 10
)
  RETURNS TABLE (
    msg_id            bigint,
    run_id            uuid,
    unit              text,
    school_id         uuid,
    subaccount        text,
    subaccount_number text,
    window_from       timestamp with time zone,
    window_to         timestamp with time zone
  )
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select * from private.claim_paystack_jobs(p_batch);
$function$;

REVOKE ALL ON FUNCTION "public"."claim_paystack_jobs"(integer) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.continue_paystack_queue()
  RETURNS boolean
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.kick_payment_jobs('queue') is not null;
$function$;

REVOKE ALL ON FUNCTION "public"."continue_paystack_queue"() FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.finish_paystack_job (
  p_msg_id  bigint,
  p_run_id  uuid,
  p_unit    text,
  p_outcome jsonb,
  p_from    timestamp with time zone DEFAULT NULL::timestamp WITH time zone,
  p_to      timestamp with time zone DEFAULT NULL::timestamp WITH time zone
)
  RETURNS void
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.finish_paystack_job(p_msg_id, p_run_id, p_unit, p_from, p_to, p_outcome);
$function$;

REVOKE ALL ON FUNCTION "public"."finish_paystack_job"(bigint, uuid, text, jsonb, timestamp WITH time zone, timestamp WITH time zone) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.remember_subaccount_number (
  p_code   text,
  p_number text
)
  RETURNS void
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.remember_subaccount_number(p_code, p_number);
$function$;

REVOKE ALL ON FUNCTION "public"."remember_subaccount_number"(text, text) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.settlements_elsewhere (
  p_ids       text[],
  p_school_id uuid   DEFAULT NULL::uuid
)
  RETURNS text[]
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select private.settlements_elsewhere(p_ids, p_school_id);
$function$;

REVOKE ALL ON FUNCTION "public"."settlements_elsewhere"(text[], uuid) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.start_paystack_run()
  RETURNS uuid
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.start_paystack_run('manual', now(), false);
$function$;

REVOKE ALL ON FUNCTION "public"."start_paystack_run"() FROM PUBLIC, "anon", "authenticated";

ALTER TABLE "public"."paystack_runs"
  ADD CONSTRAINT "paystack_runs_check_id_fkey" FOREIGN KEY (check_id) REFERENCES public.paystack_checks(id) ON DELETE SET NULL;

ALTER TABLE "public"."school_subaccounts"
  ADD CONSTRAINT "school_subaccounts_paystack_number_check" CHECK (((paystack_number IS NULL) OR (paystack_number ~ '^[0-9]{1,20}$'::text)));

CREATE INDEX paystack_runs_check_idx ON public.paystack_runs USING btree (check_id);

CREATE INDEX paystack_runs_open_idx ON public.paystack_runs USING btree (started_at)
  WHERE (finished_at IS NULL);

CREATE INDEX paystack_runs_started_idx ON public.paystack_runs USING btree (started_at DESC);

CREATE INDEX paystack_settlements_refs_idx ON public.paystack_settlements USING gin (payment_refs);

CREATE POLICY "paystack_runs: clients no access" ON "public"."paystack_runs"
  FOR ALL
  TO "anon", "authenticated"
  USING (false)
  WITH CHECK (false);

COMMENT ON FUNCTION "private"."admin_run_paystack_check"() IS 'Staff: starts a check against Paystack now (payouts imported, payments compared).';

COMMENT ON FUNCTION "private"."claim_paystack_jobs"(integer) IS 'The payments function takes a few of a run''s jobs, each with what it needs.';

COMMENT ON FUNCTION "private"."count_paystack_job"(uuid, jsonb, integer, boolean, numeric) IS 'Counts one job of a run done and closes the run after its last.';

COMMENT ON FUNCTION "private"."finish_paystack_job"(bigint, uuid, text, timestamp with time zone, timestamp with time zone, jsonb) IS 'The payments function says how a job went: problems, Paystack''s payments compared, the balance, or retry.';

COMMENT ON FUNCTION "private"."finish_paystack_run"(uuid, timestamp with time zone) IS 'Closes a run into one check against Paystack, with the book-wide issues.';

COMMENT ON FUNCTION "private"."payment_jobs_ready"() IS 'Whether the jobs can call the payments function (its address and secret in Vault).';

COMMENT ON FUNCTION "private"."paystack_book_issues"(timestamp with time zone) IS 'Sales not paid out within three working days, and payouts that do not match their sales.';

COMMENT ON FUNCTION "private"."paystack_payment_issues"(timestamp with time zone, timestamp with time zone, jsonb) IS 'Paystack''s payments in a window against DriveRush''s copy: what does not match.';

COMMENT ON FUNCTION "private"."paystack_problem_issues"(text[]) IS 'The jobs'' own problems as check issues.';

COMMENT ON FUNCTION "private"."record_paystack_check"(timestamp with time zone, timestamp with time zone, jsonb, numeric, text[], timestamp
  with time zone) IS 'One whole check against Paystack in one call (the hourly run does it in parts): records it and tells staff of a mismatch.';

COMMENT ON FUNCTION "private"."remember_subaccount_number"(text, text) IS 'Keeps Paystack''s number for a subaccount once asked.';

COMMENT ON FUNCTION "private"."save_paystack_check"(timestamp with time zone, timestamp with time zone, integer, numeric, jsonb, timestamp
  with time zone) IS 'Records a check against Paystack with its issues and tells staff when something does not match.';

COMMENT ON FUNCTION "private"."schools_with_money_in_flight"(timestamp with time zone) IS 'Schools with a current subaccount and a sale no payout covers yet, or a payout not yet paid.';

COMMENT ON FUNCTION "private"."settlements_elsewhere"(text[], uuid) IS 'Of these payout ids, those recorded for another payee.';

COMMENT ON FUNCTION "private"."start_paystack_run"(text, timestamp with time zone, boolean) IS 'Starts the check against Paystack as queued jobs (hourly, daily or manual) and wakes the payments function.';

COMMENT ON FUNCTION "public"."admin_run_paystack_check"() IS 'Staff: starts a check against Paystack now (payouts imported, payments compared).';

COMMENT ON FUNCTION "public"."claim_paystack_jobs"(integer) IS 'The payments function''s way in to claim_paystack_jobs (service role only).';

COMMENT ON FUNCTION "public"."continue_paystack_queue"() IS 'The payments function wakes its next call while jobs wait (service role only).';

COMMENT ON FUNCTION "public"."finish_paystack_job"(bigint, uuid, text, jsonb, timestamp with time zone, timestamp with time zone) IS 'The payments function''s way in to finish_paystack_job (service role only).';

COMMENT ON FUNCTION "public"."remember_subaccount_number"(text, text) IS 'The payments function''s way in to remember_subaccount_number (service role only).';

COMMENT ON FUNCTION "public"."settlements_elsewhere"(text[], uuid) IS 'The payments function''s way in to settlements_elsewhere (service role only).';

COMMENT ON FUNCTION "public"."start_paystack_run"() IS 'The payments function starts a check to work through itself (service role only).';

COMMENT ON TABLE "public"."paystack_checks" IS 'Each check of DriveRush''s payments, payouts and balance against Paystack''s own, and what did not match.';

COMMENT ON TABLE "public"."paystack_runs" IS 'A check against Paystack while its queued jobs run; closed into paystack_checks by the last.';

REVOKE ALL ON FUNCTION "private"."claim_paystack_jobs"(integer) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."claim_paystack_jobs"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."claim_paystack_jobs"(integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."claim_paystack_jobs"(integer) TO "service_role";

REVOKE ALL ON FUNCTION "private"."count_paystack_job"(uuid, jsonb, integer, boolean, numeric) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."count_paystack_job"(uuid, jsonb, integer, boolean, numeric) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."count_paystack_job"(uuid, jsonb, integer, boolean, numeric) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."count_paystack_job"(uuid, jsonb, integer, boolean, numeric) TO "service_role";

REVOKE ALL ON FUNCTION "private"."finish_paystack_job"(bigint, uuid, text, timestamp WITH time zone, timestamp WITH time zone, jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."finish_paystack_job"(bigint, uuid, text, timestamp WITH time zone, timestamp WITH time zone, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."finish_paystack_job"(bigint, uuid, text, timestamp WITH time zone, timestamp WITH time zone, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."finish_paystack_job"(bigint, uuid, text, timestamp WITH time zone, timestamp WITH time zone, jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "private"."finish_paystack_run"(uuid, timestamp WITH time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."finish_paystack_run"(uuid, timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."finish_paystack_run"(uuid, timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."finish_paystack_run"(uuid, timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "private"."payment_jobs_ready"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."payment_jobs_ready"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."payment_jobs_ready"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."payment_jobs_ready"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."paystack_book_issues"(timestamp WITH time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."paystack_book_issues"(timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."paystack_book_issues"(timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."paystack_book_issues"(timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "private"."paystack_payment_issues"(timestamp WITH time zone, timestamp WITH time zone, jsonb) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."paystack_payment_issues"(timestamp WITH time zone, timestamp WITH time zone, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."paystack_payment_issues"(timestamp WITH time zone, timestamp WITH time zone, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."paystack_payment_issues"(timestamp WITH time zone, timestamp WITH time zone, jsonb) TO "service_role";

REVOKE ALL ON FUNCTION "private"."paystack_problem_issues"(text[]) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."paystack_problem_issues"(text[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."paystack_problem_issues"(text[]) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."paystack_problem_issues"(text[]) TO "service_role";

REVOKE ALL ON FUNCTION "private"."remember_subaccount_number"(text, text) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."remember_subaccount_number"(text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."remember_subaccount_number"(text, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."remember_subaccount_number"(text, text) TO "service_role";

REVOKE ALL ON FUNCTION "private"."save_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, integer, numeric, jsonb, timestamp WITH time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."save_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, integer, numeric, jsonb, timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."save_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, integer, numeric, jsonb, timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."save_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, integer, numeric, jsonb, timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "private"."schools_with_money_in_flight"(timestamp WITH time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."schools_with_money_in_flight"(timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."schools_with_money_in_flight"(timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."schools_with_money_in_flight"(timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "private"."settlements_elsewhere"(text[], uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."settlements_elsewhere"(text[], uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."settlements_elsewhere"(text[], uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."settlements_elsewhere"(text[], uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."start_paystack_run"(text, timestamp WITH time zone, boolean) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."start_paystack_run"(text, timestamp WITH time zone, boolean) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."start_paystack_run"(text, timestamp WITH time zone, boolean) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."start_paystack_run"(text, timestamp WITH time zone, boolean) TO "service_role";

REVOKE ALL ON FUNCTION "public"."claim_paystack_jobs"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_paystack_jobs"(integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_paystack_jobs"(integer) TO "service_role";

REVOKE ALL ON FUNCTION "public"."continue_paystack_queue"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."continue_paystack_queue"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."continue_paystack_queue"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."finish_paystack_job"(bigint, uuid, text, jsonb, timestamp WITH time zone, timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."finish_paystack_job"(bigint, uuid, text, jsonb, timestamp WITH time zone, timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."finish_paystack_job"(bigint, uuid, text, jsonb, timestamp WITH time zone, timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "public"."remember_subaccount_number"(text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."remember_subaccount_number"(text, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."remember_subaccount_number"(text, text) TO "service_role";

REVOKE ALL ON FUNCTION "public"."settlements_elsewhere"(text[], uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."settlements_elsewhere"(text[], uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."settlements_elsewhere"(text[], uuid) TO "service_role";

REVOKE ALL ON FUNCTION "public"."start_paystack_run"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."start_paystack_run"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."start_paystack_run"() TO "service_role";

REVOKE ALL ON TABLE "public"."paystack_runs" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."paystack_runs" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."paystack_runs" TO "service_role";

select private.setup_jobs();
