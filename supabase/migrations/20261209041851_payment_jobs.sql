-- The payment and nightly jobs move from Vercel to Supabase (owner,
-- 2026-12-09; supabase/schemas/billing/functions/payment_jobs.sql): pending
-- payments carry when they are next checked with Paystack (a quarter-hour
-- pg_cron job wakes the Edge Function `payments` only when one is due),
-- payouts first seen on their way are brought up to date, the progress
-- prune works in batches, and the two Data API wrappers only Vercel's
-- /api/cron/nightly called are dropped. Made by
-- `supabase db schema declarative sync` from supabase/schemas; the last
-- statement schedules the jobs (private.setup_jobs, idempotent), so a push
-- to main sets them up.

SET local check_function_bodies = off;

DROP FUNCTION "public"."ledger_recognise"(date);

DROP FUNCTION "public"."progress_nightly"();

ALTER TABLE "public"."payments"
  ADD COLUMN "next_check_at" timestamp WITH time zone DEFAULT (now() + '00:30:00'::interval);

ALTER TABLE "public"."payments"
  ADD COLUMN "checks" smallint NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION private.claim_payment_checks (
  p_limit integer                  DEFAULT 25,
  p_now   timestamp with time zone DEFAULT now()
)
  RETURNS SETOF text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
  if p_task is null or p_task not in ('reconcile', 'daily') then
    raise exception 'bad_task' using errcode = '22023';
  end if;
  if p_task = 'reconcile' and not private.payment_check_due() then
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

CREATE OR REPLACE FUNCTION private.ledger_record_settlement (
  p_paystack_id     text,
  p_subaccount_code text,
  p_amount_kes      numeric,
  p_fees_kes        numeric,
  p_settled_on      date,
  p_status          text,
  p_payment_refs    text[],
  p_raw             jsonb
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_school uuid;
  v_id uuid;
  v_entry uuid;
  v_expected numeric(14, 2);
  v_book uuid;
  v_was text;
begin
  if nullif(btrim(coalesce(p_subaccount_code, '')), '') is not null then
    select ps.school_id into v_school from public.school_payment_settings as ps
     where ps.paystack_subaccount_code = p_subaccount_code
        or ps.pending_subaccount_code = p_subaccount_code
     limit 1;
    if v_school is null then
      -- An old subaccount: the school its payments went to.
      select p.school_id into v_school from public.payments as p
       where p.provider_ref = any (coalesce(p_payment_refs, '{}')) and p.school_id is not null
       limit 1;
    end if;
    if v_school is null then
      raise exception 'unknown_subaccount' using errcode = 'P0001';
    end if;
  end if;

  select s.id, s.status into v_id, v_was from public.paystack_settlements as s
   where s.paystack_id = p_paystack_id and s.school_id is not distinct from v_school;
  if v_id is not null and (v_was = 'success' or v_was = p_status) then
    return v_id;
  end if;

  if coalesce(array_length(p_payment_refs, 1), 0) > 0 then
    select round(sum(case
             when v_school is null and p.school_id is null then p.amount_kes - coalesce(p.fee_kes, 0)
             when v_school is null then p.driverush_share_kes
             else p.school_share_kes - coalesce(p.fee_kes, 0)
           end), 2)
      into v_expected
      from public.payments as p
     where p.provider_ref = any (p_payment_refs)
       and (v_school is null or p.school_id = v_school);
  end if;

  if v_id is null then
    insert into public.paystack_settlements (
      paystack_id, school_id, subaccount_code, amount_kes, fees_kes, settled_on,
      status, expected_kes, payment_refs, raw
    ) values (
      p_paystack_id, v_school, nullif(btrim(coalesce(p_subaccount_code, '')), ''),
      round(p_amount_kes, 2), round(coalesce(p_fees_kes, 0), 2), p_settled_on,
      p_status, v_expected, coalesce(p_payment_refs, '{}'), p_raw
    )
    returning id into v_id;
  else
    update public.paystack_settlements
       set amount_kes = round(p_amount_kes, 2), fees_kes = round(coalesce(p_fees_kes, 0), 2),
           settled_on = p_settled_on, status = p_status, expected_kes = v_expected,
           payment_refs = coalesce(p_payment_refs, '{}'), raw = p_raw, imported_at = now()
     where id = v_id;
  end if;

  if p_status = 'success' and p_amount_kes > 0 then
    v_book := case when v_school is null then private.ledger_platform_book()
                   else private.ledger_school_book(v_school) end;
    v_entry := private.post_entry(
      v_book, private.ledger_entry_date((p_settled_on + 1)::timestamp at time zone 'Africa/Nairobi' - interval '1 second'),
      'payout', format('Paystack paid out KES %s to the bank', round(p_amount_kes, 2)),
      'settlement', v_id, 'payout:' || v_book || ':' || p_paystack_id,
      jsonb_build_array(
        jsonb_build_object('code', '1010', 'debit', round(p_amount_kes, 2)),
        jsonb_build_object('code', '1020', 'credit', round(p_amount_kes, 2))
      ));
    update public.paystack_settlements set entry_id = v_entry where id = v_id;
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.payment_check_due (
  p_now timestamp with time zone DEFAULT now()
)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select exists (
    select 1 from public.payments as p
     where p.status = 'pending'
       and p.provider = 'paystack'
       and p.next_check_at <= p_now
  );
$function$;

CREATE OR REPLACE FUNCTION private.payout_accounts()
  RETURNS text[]
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select coalesce(array_agg(distinct s.paystack_subaccount_code order by s.paystack_subaccount_code), '{}')
    from public.school_payment_settings as s
   where s.paystack_subaccount_code is not null
     and s.paystack_subaccount_code not like 'ACCT\_demo\_%';
$function$;

CREATE OR REPLACE FUNCTION private.progress_nightly (
  p_now   timestamp with time zone DEFAULT now(),
  p_batch integer                  DEFAULT 5000
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_refreshed integer := 0;
  v_pruned integer := 0;
  v_batch integer;
  v_track uuid;
  v_day date := private.nairobi_day(p_now) - 1;
  v_lim record;
begin
  select * into v_lim from private.progress_limits();
  for v_track in
    select track_id from public.learner_track_summary where refreshed_at is null limit p_batch
  loop
    perform private.refresh_track_summary(v_track, p_now);
    v_refreshed := v_refreshed + 1;
  end loop;

  -- In batches, so one night never holds a long lock (pg_cron's jobs
  -- should each finish within minutes).
  loop
    delete from public.learner_events
     where id in (select e.id from public.learner_events as e
                   where e.derived and e.received_at < p_now - v_lim.event_keep
                   limit p_batch);
    get diagnostics v_batch = row_count;
    v_pruned := v_pruned + v_batch;
    exit when v_batch < p_batch;
  end loop;

  insert into public.platform_daily_stats (day, active_learners, signups, minutes, attempts, levels_done,
                                           paying_learners, ready_learners, taken_at)
  select v_day,
         (select count(distinct user_id) from public.learner_daily_activity where day = v_day),
         (select count(*) from auth.users where private.nairobi_day(created_at) = v_day),
         (select coalesce(round(sum(board_seconds + sign_seconds) / 60.0), 0) from public.learner_daily_activity where day = v_day),
         (select coalesce(sum(attempts), 0) from public.learner_daily_activity where day = v_day),
         (select coalesce(sum(levels_done), 0) from public.learner_daily_activity where day = v_day),
         (select count(distinct t.user_id) from public.learner_tracks as t where private.track_running_at(t.id, p_now)),
         (select count(distinct user_id) from public.learner_track_summary where readiness >= v_lim.ready_readiness),
         p_now
  on conflict (day) do update set
    active_learners = excluded.active_learners, signups = excluded.signups, minutes = excluded.minutes,
    attempts = excluded.attempts, levels_done = excluded.levels_done,
    paying_learners = excluded.paying_learners, ready_learners = excluded.ready_learners,
    taken_at = excluded.taken_at;

  return jsonb_build_object('refreshed', v_refreshed, 'pruned', v_pruned, 'day', v_day);
end;
$function$;

CREATE OR REPLACE FUNCTION private.prune_job_history (
  p_keep interval DEFAULT '7 days'::interval
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_count integer;
begin
  delete from cron.job_run_details where end_time < now() - p_keep;
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION private.recorded_settlements (
  p_ids text[]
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
     and s.status = 'success';
$function$;

CREATE OR REPLACE FUNCTION private.set_job_secret (
  p_name  text,
  p_value text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_id uuid;
begin
  if p_name not in ('functions_url', 'notification_emails_secret', 'payment_jobs_secret') then
    raise exception 'bad_secret' using errcode = '22023';
  end if;
  select id into v_id from vault.secrets where name = p_name;
  if v_id is null then
    perform vault.create_secret(p_value, p_name, 'DriveRush jobs');
  else
    perform vault.update_secret(v_id, p_value, p_name, 'DriveRush jobs');
  end if;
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
  perform cron.schedule('notification-emails', '* * * * *', 'select private.kick_notification_emails()');
  perform cron.schedule('notify-daily', '0 3 * * *', 'select private.notify_daily()');
  perform cron.schedule('notify-follow-ups', '0 15 * * *', 'select private.notify_follow_ups()');
  perform cron.schedule('notify-weekly', '0 5 * * 1', 'select private.notify_weekly()');
  perform cron.schedule('prune-notifications', '30 0 * * *', 'select private.prune_notifications()');
  perform cron.schedule('payment-reconcile', '*/15 * * * *', 'select private.kick_payment_jobs(''reconcile'')');
  perform cron.schedule('payment-daily', '40 2 * * *', 'select private.kick_payment_jobs(''daily'')');
  perform cron.schedule('ledger-recognise', '50 2 * * *', 'select private.ledger_recognise(private.nairobi_date(now()))');
  perform cron.schedule('progress-nightly', '10 3 * * *', 'select private.progress_nightly()');
  perform cron.schedule('prune-job-history', '20 3 * * *', 'select private.prune_job_history()');
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_payment_checks (
  p_limit integer DEFAULT 25
)
  RETURNS SETOF text
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.claim_payment_checks(p_limit);
$function$;

REVOKE ALL ON FUNCTION "public"."claim_payment_checks"(integer) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.payout_accounts()
  RETURNS text[]
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.payout_accounts();
$function$;

REVOKE ALL ON FUNCTION "public"."payout_accounts"() FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.recorded_settlements (
  p_ids text[]
)
  RETURNS text[]
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.recorded_settlements(p_ids);
$function$;

REVOKE ALL ON FUNCTION "public"."recorded_settlements"(text[]) FROM PUBLIC, "anon", "authenticated";

ALTER TABLE "public"."payments"
  ADD CONSTRAINT "payments_checks_check" CHECK ((checks >= 0));

CREATE INDEX payments_due_check_idx ON public.payments USING btree (next_check_at)
  WHERE ((status = 'pending'::public.payment_status) AND (PROVIDER = 'paystack'::text) AND (next_check_at IS NOT NULL));

COMMENT ON FUNCTION "private"."claim_payment_checks"(integer, timestamp with time zone) IS 'Pending payments due a check with Paystack, claimed: each one''s next check moves along the back-off.';

COMMENT ON FUNCTION "private"."kick_payment_jobs"(text) IS 'Wakes the payments Edge Function for a job (reconcile only when a payment is due).';

COMMENT ON FUNCTION "private"."ledger_record_settlement"(text, text, numeric, numeric, date, text, text[], jsonb) IS 'Daily: records a Paystack payout (brought up to date until paid) and posts it from Paystack to the bank once, checked against its sales.';

COMMENT ON FUNCTION "private"."payment_check_due"(timestamp with time zone) IS 'Whether a pending payment is due a check (the reconcile job asks before calling anything).';

COMMENT ON FUNCTION "private"."payout_accounts"() IS 'The schools'' Paystack subaccounts whose payouts the daily job imports.';

COMMENT ON FUNCTION "private"."prune_job_history"(interval) IS 'Deletes pg_cron''s run log older than a week.';

COMMENT ON FUNCTION "private"."recorded_settlements"(text[]) IS 'Of these Paystack payout ids, those already recorded as paid out.';

COMMENT ON FUNCTION "private"."set_job_secret"(text, text) IS 'Sets a jobs secret in Vault (functions_url, notification_emails_secret, payment_jobs_secret).';

COMMENT ON FUNCTION "public"."claim_payment_checks"(integer) IS 'The Edge Function''s way in to claim_payment_checks (service role only).';

COMMENT ON FUNCTION "public"."ledger_record_settlement"(text, text, numeric, numeric, date, text, text[], jsonb) IS 'Daily: records a Paystack payout and posts it once it is paid out (service role only).';

COMMENT ON FUNCTION "public"."payout_accounts"() IS 'The Edge Function''s way in to payout_accounts (service role only).';

COMMENT ON FUNCTION "public"."recorded_settlements"(text[]) IS 'The Edge Function''s way in to recorded_settlements (service role only).';

REVOKE ALL ON FUNCTION "private"."claim_payment_checks"(integer, timestamp WITH time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."claim_payment_checks"(integer, timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."claim_payment_checks"(integer, timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."claim_payment_checks"(integer, timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "private"."kick_payment_jobs"(text) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."kick_payment_jobs"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."kick_payment_jobs"(text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."kick_payment_jobs"(text) TO "service_role";

REVOKE ALL ON FUNCTION "private"."payment_check_due"(timestamp WITH time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."payment_check_due"(timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."payment_check_due"(timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."payment_check_due"(timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "private"."payout_accounts"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."payout_accounts"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."payout_accounts"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."payout_accounts"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."prune_job_history"(interval) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."prune_job_history"(interval) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."prune_job_history"(interval) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."prune_job_history"(interval) TO "service_role";

REVOKE ALL ON FUNCTION "private"."recorded_settlements"(text[]) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."recorded_settlements"(text[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."recorded_settlements"(text[]) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."recorded_settlements"(text[]) TO "service_role";

REVOKE ALL ON FUNCTION "public"."claim_payment_checks"(integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_payment_checks"(integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."claim_payment_checks"(integer) TO "service_role";

REVOKE ALL ON FUNCTION "public"."payout_accounts"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."payout_accounts"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."payout_accounts"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."recorded_settlements"(text[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."recorded_settlements"(text[]) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."recorded_settlements"(text[]) TO "service_role";

-- Data, not schema (scripts/db-diff-check.ts leaves it out): the jobs.
select private.setup_jobs();
