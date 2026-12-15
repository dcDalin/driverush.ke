-- In step with Paystack (owner, 2026-12-15). Paystack is the source of
-- truth for money and the database its copy; the schools' payouts once went
-- unimported for days and nothing said so.
-- - payouts imported every two hours (task payouts, job payment-payouts):
--   Paystack sends no webhook when it pays a bank;
-- - a daily check against Paystack (public.paystack_checks,
--   private.record_paystack_check): payments both ways, every sale paid
--   out within three working days, payouts against their sales, the jobs'
--   problems, Paystack's balance beside the books; staff told of a mismatch;
-- - the console's payment totals split Paystack's fees by who bears them.
-- The schedule is data: setup_jobs() at the end makes the job on push.

SET local check_function_bodies = off;

DROP FUNCTION "private"."admin_payment_totals"();

DROP FUNCTION "public"."admin_payment_totals"();

CREATE TABLE "public"."paystack_checks" (
  "id"                    uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "checked_at"            timestamp with time zone NOT NULL DEFAULT now(),
  "window_from"           timestamp with time zone NOT NULL,
  "window_to"             timestamp with time zone NOT NULL,
  "paystack_payments"     integer,
  "paystack_balance_kes"  numeric(14,2),
  "books_at_paystack_kes" numeric(14,2),
  "issues"                jsonb                    NOT NULL DEFAULT '[]'::jsonb,
  "ok"                    boolean                  GENERATED ALWAYS AS ((jsonb_array_length(issues) = 0)) STORED,
  "notified"              boolean                  NOT NULL DEFAULT false,
  CONSTRAINT "paystack_checks_check" CHECK ((window_to > window_from)),
  CONSTRAINT "paystack_checks_issues_check" CHECK ((jsonb_typeof(issues) = 'array'::text)),
  CONSTRAINT "paystack_checks_paystack_payments_check" CHECK (((paystack_payments IS NULL) OR (paystack_payments >= 0))),
  CONSTRAINT "paystack_checks_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."paystack_checks"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."paystack_checks" FROM "anon", "authenticated";

CREATE OR REPLACE FUNCTION private.admin_payment_totals()
  RETURNS TABLE (
    month              date,
    payments           bigint,
    paid_kes           bigint,
    driverush_kes      bigint,
    schools_kes        bigint,
    fees_kes           numeric,
    refunded           bigint,
    self_enrol_kes     bigint,
    driverush_fees_kes numeric,
    school_fees_kes    numeric
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_this date := date_trunc('month', (now() at time zone 'Africa/Nairobi'))::date;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select m.month,
           count(p.id) filter (where p.status = 'succeeded'),
           coalesce(sum(p.amount_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.driverush_share_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.school_share_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.fee_kes) filter (where p.status = 'succeeded'), 0),
           count(p.id) filter (where p.status = 'refunded'),
           coalesce(sum(p.self_enrol_fee_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.fee_kes) filter (where p.status = 'succeeded' and p.school_id is null), 0),
           coalesce(sum(p.fee_kes) filter (where p.status = 'succeeded' and p.school_id is not null), 0)
      from (values (v_this), ((v_this - interval '1 month')::date)) as m (month)
      -- A range on settled_at (the Kenyan month's first and last instant),
      -- so the index answers it instead of a scan of every payment.
      left join public.payments as p
        on p.settled_at >= (m.month::timestamp at time zone 'Africa/Nairobi')
       and p.settled_at < ((m.month + interval '1 month')::timestamp at time zone 'Africa/Nairobi')
     group by m.month
     order by m.month desc;
end;
$function$;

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
             'ok', c.ok, 'issues', c.issues)
      from public.paystack_checks as c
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
  return private.kick_payment_jobs('check') is not null;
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
declare
  v_today date := private.nairobi_date(p_now);
  v_since timestamptz := p_now - interval '30 days';
  v_issues jsonb := '[]'::jsonb;
  v_count integer;
  v_books numeric(14, 2);
  v_id uuid;
begin
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'bad_window' using errcode = '22023';
  end if;
  if p_transactions is not null and jsonb_typeof(p_transactions) <> 'array' then
    raise exception 'bad_transactions' using errcode = '22023';
  end if;

  -- The payout import's own problems, word for word.
  v_issues := v_issues || coalesce((
    select jsonb_agg(jsonb_build_object('kind', 'job_problem', 'detail', left(btrim(m), 300)) order by m)
      from unnest(coalesce(p_problems, '{}')) as m
     where btrim(m) <> ''), '[]'::jsonb);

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
         order by t ->> 'reference', (lower(coalesce(t ->> 'status', '')) = 'success') desc
      ),
      ours as (
        select p.provider_ref as ref, p.status::text as status, p.amount_kes, p.fee_kes, p.created_at,
               sc.name as school
          from public.payments as p
          left join public.schools as sc on sc.id = p.school_id
         where p.provider = 'paystack' and p.provider_ref is not null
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
             order by f.at, f.ref, f.kind)
        from found as f), '[]'::jsonb);
  end if;

  -- Every sale paid out: DriveRush's share by a payout to DriveRush, a
  -- school's by a payout to that school, within three working days.
  v_issues := v_issues || coalesce((
    with sales as (
      select p.provider_ref as ref, p.school_id, sc.name as school, p.settled_at,
             p.amount_kes, p.driverush_share_kes, p.school_share_kes, p.fee_kes
        from public.payments as p
        left join public.schools as sc on sc.id = p.school_id
       where p.provider = 'paystack' and p.status = 'succeeded'
         and p.settled_at >= v_since and p.settled_at < p_now
         and private.working_days_after(private.nairobi_date(p.settled_at), v_today) > 3
    ),
    unpaid as (
      select s.ref, s.settled_at, 'DriveRush' as payee, s.school,
             case when s.school_id is null then s.amount_kes - coalesce(s.fee_kes, 0)
                  else s.driverush_share_kes end as amount
        from sales as s
       where not exists (
         select 1 from public.paystack_settlements as st
          where st.school_id is null and st.status = 'success' and s.ref = any (st.payment_refs))
      union all
      select s.ref, s.settled_at, s.school, s.school, s.school_share_kes - coalesce(s.fee_kes, 0)
        from sales as s
       where s.school_id is not null
         and not exists (
           select 1 from public.paystack_settlements as st
            where st.school_id = s.school_id and st.status = 'success' and s.ref = any (st.payment_refs))
    )
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'kind', 'not_paid_out', 'reference', u.ref, 'payee', u.payee, 'school', u.school,
             'amount_kes', round(u.amount, 2), 'paid_on', private.nairobi_date(u.settled_at)))
           order by u.settled_at, u.ref, u.payee)
      from unpaid as u), '[]'::jsonb);

  -- Payouts against their sales.
  v_issues := v_issues || coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'kind', case when cardinality(st.payment_refs) = 0 then 'payout_without_sales' else 'payout_differs' end,
             'payout', st.paystack_id, 'payee', coalesce(sc.name, 'DriveRush'), 'school', sc.name,
             'amount_kes', st.amount_kes, 'expected_kes', st.expected_kes, 'paid_on', st.settled_on))
           order by st.settled_on, st.paystack_id)
      from public.paystack_settlements as st
      left join public.schools as sc on sc.id = st.school_id
     where st.status = 'success' and st.settled_on between v_today - 30 and v_today
       and (cardinality(st.payment_refs) = 0
            or (st.expected_kes is not null and abs(st.expected_kes - st.amount_kes) >= 0.01))), '[]'::jsonb);

  -- A runaway guard: 200 listed, the rest counted.
  v_count := jsonb_array_length(v_issues);
  if v_count > 200 then
    v_issues := (select jsonb_agg(e order by n) from jsonb_array_elements(v_issues) with ordinality as x (e, n) where n <= 200)
                || jsonb_build_array(jsonb_build_object('kind', 'and_more', 'count', v_count - 200));
  end if;

  -- "At Paystack" in DriveRush's own book, beside Paystack's balance.
  select coalesce(sum(l.debit_kes - l.credit_kes), 0) into v_books
    from public.journal_lines as l
    join public.ledger_accounts as a on a.id = l.account_id
   where l.book_id = private.ledger_platform_book() and a.code = '1020';

  insert into public.paystack_checks (
    checked_at, window_from, window_to, paystack_payments, paystack_balance_kes,
    books_at_paystack_kes, issues
  ) values (
    p_now, p_from, p_to,
    case when p_transactions is null then null else jsonb_array_length(p_transactions) end,
    round(p_balance_kes, 2), v_books, v_issues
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
  perform cron.schedule('payment-daily', '40 2 * * *', 'select private.kick_payment_jobs(''daily'')');
  perform cron.schedule('payment-payouts', '10 */2 * * *', 'select private.kick_payment_jobs(''payouts'')');
  perform cron.schedule('ledger-recognise', '50 2 * * *', 'select private.ledger_recognise(private.nairobi_date(now()))');
  perform cron.schedule('progress-nightly', '10 3 * * *', 'select private.progress_nightly()');
  perform cron.schedule('prune-job-history', '20 3 * * *', 'select private.prune_job_history()');
end;
$function$;

CREATE OR REPLACE FUNCTION private.working_days_after (
  p_from date,
  p_to   date
)
  RETURNS integer
  LANGUAGE sql
  IMMUTABLE
  SET search_path TO ''
  AS $function$
  select count(*)::integer
    from generate_series(p_from + 1, p_to, interval '1 day') as d
   where extract(isodow from d) < 6;
$function$;

CREATE OR REPLACE FUNCTION public.admin_payment_totals()
  RETURNS TABLE (
    month              date,
    payments           bigint,
    paid_kes           bigint,
    driverush_kes      bigint,
    schools_kes        bigint,
    fees_kes           numeric,
    refunded           bigint,
    self_enrol_kes     bigint,
    driverush_fees_kes numeric,
    school_fees_kes    numeric
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.admin_payment_totals();
$function$;

REVOKE ALL ON FUNCTION "public"."admin_payment_totals"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_paystack_check()
  RETURNS jsonb
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select private.admin_paystack_check();
$function$;

REVOKE ALL ON FUNCTION "public"."admin_paystack_check"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_run_paystack_check()
  RETURNS boolean
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.admin_run_paystack_check();
$function$;

REVOKE ALL ON FUNCTION "public"."admin_run_paystack_check"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.record_paystack_check (
  p_from         timestamp with time zone,
  p_to           timestamp with time zone,
  p_problems     text[],
  p_transactions jsonb                    DEFAULT NULL::jsonb,
  p_balance_kes  numeric                  DEFAULT NULL::numeric
)
  RETURNS uuid
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.record_paystack_check(p_from, p_to, p_transactions, p_balance_kes, p_problems);
$function$;

REVOKE ALL ON FUNCTION "public"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, text[], jsonb, numeric) FROM PUBLIC, "anon", "authenticated";

CREATE INDEX paystack_checks_checked_idx ON public.paystack_checks USING btree (checked_at DESC);

CREATE POLICY "paystack_checks: clients no access" ON "public"."paystack_checks"
  FOR ALL
  TO "anon", "authenticated"
  USING (false)
  WITH CHECK (false);

COMMENT ON FUNCTION "private"."admin_payment_totals"() IS 'Staff: this month''s and last month''s money (Kenyan calendar).';

COMMENT ON FUNCTION "private"."admin_paystack_check"() IS 'Staff: the latest check against Paystack.';

COMMENT ON FUNCTION "private"."admin_run_paystack_check"() IS 'Staff: wakes the payments function to import payouts and check against Paystack now.';

COMMENT ON FUNCTION "private"."payout_accounts"() IS 'The schools'' Paystack subaccounts whose payouts the payout jobs import.';

COMMENT ON FUNCTION "private"."record_paystack_check"(timestamp with time zone, timestamp with time zone, jsonb, numeric, text[], timestamp
  with time zone) IS 'Compares Paystack''s payments, payouts and balance with DriveRush''s copy, records the check and tells staff of a mismatch.';

COMMENT ON FUNCTION "private"."working_days_after"(date, date) IS 'Monday-to-Friday days after one date up to and including another.';

COMMENT ON FUNCTION "public"."admin_payment_totals"() IS 'Staff: this month''s and last month''s money (Kenyan calendar).';

COMMENT ON FUNCTION "public"."admin_paystack_check"() IS 'Staff: the latest check against Paystack.';

COMMENT ON FUNCTION "public"."admin_run_paystack_check"() IS 'Staff: wakes the payments function to import payouts and check against Paystack now.';

COMMENT ON FUNCTION "public"."record_paystack_check"(timestamp with time zone, timestamp with time zone, text[], jsonb, numeric) IS 'The payments function''s way in to record_paystack_check (service role only).';

COMMENT ON TABLE "public"."paystack_checks" IS 'Each daily check of DriveRush''s payments, payouts and balance against Paystack''s own, and what did not match.';

REVOKE ALL ON FUNCTION "private"."admin_payment_totals"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_payment_totals"() TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_payment_totals"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_payment_totals"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_payment_totals"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_paystack_check"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_paystack_check"() TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_paystack_check"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_paystack_check"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_paystack_check"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_run_paystack_check"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_run_paystack_check"() TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_run_paystack_check"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_run_paystack_check"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_run_paystack_check"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, jsonb, numeric, text[], timestamp WITH time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, jsonb, numeric, text[], timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, jsonb, numeric, text[], timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, jsonb, numeric, text[], timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "private"."working_days_after"(date, date) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."working_days_after"(date, date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."working_days_after"(date, date) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."working_days_after"(date, date) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_payment_totals"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_payment_totals"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_payment_totals"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_payment_totals"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_paystack_check"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_paystack_check"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_paystack_check"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_paystack_check"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_run_paystack_check"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_run_paystack_check"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_run_paystack_check"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_run_paystack_check"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, text[], jsonb, numeric) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, text[], jsonb, numeric) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."record_paystack_check"(timestamp WITH time zone, timestamp WITH time zone, text[], jsonb, numeric) TO "service_role";

REVOKE ALL ON TABLE "public"."paystack_checks" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."paystack_checks" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."paystack_checks" TO "service_role";

select private.setup_jobs();
