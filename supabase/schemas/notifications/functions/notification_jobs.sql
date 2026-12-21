-- ===================================================
-- FUNCTIONS: notification emails and jobs (owner, 2026-11-30)
-- ===================================================
-- Emails go out through a queue (pgmq `notification_emails`), sent by the
-- Edge Function `notification-emails`, which pg_cron wakes every minute
-- only when the queue holds something (no call, no cost, when it is empty).
-- The function's address and its secret live in Vault, never in a job's
-- text. Daily, time brings its own notifications (a pass ending, a student
-- gone quiet or ready); nightly, old notifications are pruned in batches.
--
-- Queues, jobs and secrets are data, not schema: private.setup_jobs()
-- makes them (idempotent), run by the seeds and the deploy, so `db diff`
-- never sees them.

-- Sets a secret the jobs read (the Edge Functions' address, the email and
-- payments functions' bearer secrets). In Vault, encrypted; replaced if it exists.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: npm run setup:production (scripts/jobs-push.ts), the local seed (local_demo.sql)
create or replace function private.set_job_secret(p_name text, p_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: npm run setup:production (scripts/jobs-push.ts)
create or replace function public.set_job_secret(p_name text, p_value text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_job_secret(p_name, p_value);
$$;

-- Makes the email queue and schedules the jobs, by name, so running it
-- again changes nothing (cron.schedule replaces a job of the same name).
-- Times are UTC (Nairobi is three hours ahead): the daily notices at six in
-- the morning; the learners' follow-ups at six in the evening, when they
-- are free to practise; the owners' weekly report at eight on Monday
-- (notification_follow_ups.sql, owner 2026-12-08). The payment and nightly
-- jobs (owner, 2026-12-09, billing/functions/payment_jobs.sql): a missed
-- payment checked within the quarter hour; before dawn in Nairobi, a few
-- minutes apart, Paystack's payouts, the day's revenue, the progress
-- numbers and the job log's prune. The check against Paystack every hour,
-- every school's payouts imported on the way, as queued jobs a minute
-- job works through (owner, 2026-12-16: built for a thousand schools). The migration that
-- brought them runs this too, so a push to main schedules them.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the seeds, the deploy workflow
create or replace function private.setup_jobs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: npm run setup:production (scripts/jobs-push.ts)
create or replace function public.setup_jobs()
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.setup_jobs();
$$;

-- Every minute (pg_cron): if emails wait (notifications, or DriveRush's own
-- emails left by the wake on commit, outbound_emails.sql), wakes the Edge
-- Function that sends them. Nothing waiting, nothing called. Not set up (no
-- secret, a stack without functions): nothing, quietly.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notification-emails), tests
create or replace function private.kick_notification_emails()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select sum(m.queue_length) from pgmq.metrics_all() as m
                where m.queue_name in ('notification_emails', 'outbound_emails')), 0) = 0 then
    return null;
  end if;
  return private.post_email_function();
end;
$$;

-- The Edge Function takes up to p_batch waiting emails (hidden from others
-- for two minutes while it sends): who to, what kind, the words' params.
-- A message read five times without being sent is given up (archived, the
-- notification marked failed), so one bad address never blocks the queue.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.claim_notification_emails(p_batch integer default 50)
returns table (
  msg_id bigint,
  notification_id uuid,
  recipient_id uuid,
  email text,
  name text,
  kind text,
  school_name text,
  params jsonb,
  path text,
  -- email or push (owner, 2026-12-12), and for a push the person's phones
  -- ([{id, endpoint, p256dh, auth}], read here, not one by one).
  channel text,
  subscriptions jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg record;
  v_id uuid;
begin
  for v_msg in
    select * from pgmq.read('notification_emails', 120, least(greatest(coalesce(p_batch, 50), 1), 100))
  loop
    v_id := (v_msg.message ->> 'notification_id')::uuid;
    if v_msg.read_ct > 5 then
      perform pgmq.archive('notification_emails', v_msg.msg_id);
      update public.notifications
         set email_state = case when email_state = 'queued' then 'failed' else email_state end,
             push_state = case when push_state = 'queued' then 'failed' else push_state end
       where id = v_id;
      continue;
    end if;
    -- Unsubscribed from all emails since it was queued (owner,
    -- 2026-12-21): never sent, and nothing left to try.
    if exists (select 1 from public.notifications as n
                where n.id = v_id and n.email_state = 'queued' and n.push_state <> 'queued'
                  and private.emails_off_for(n.recipient_id)) then
      update public.notifications set email_state = 'none' where id = v_id;
      perform pgmq.delete('notification_emails', v_msg.msg_id);
      continue;
    end if;
    return query
      select v_msg.msg_id, n.id, n.recipient_id, u.email::text,
             coalesce(nullif(btrim(p.full_name), ''), split_part(u.email::text, '@', 1)),
             n.kind, s.name, n.params, n.path,
             case when n.push_state = 'queued' then 'push' else 'email' end,
             case when n.push_state = 'queued' then
               coalesce((select jsonb_agg(jsonb_build_object('id', ps.id, 'endpoint', ps.endpoint,
                                                             'p256dh', ps.p256dh, 'auth', ps.auth))
                           from public.push_subscriptions as ps
                          where ps.user_id = n.recipient_id and ps.failures < 3), '[]'::jsonb)
             end
        from public.notifications as n
        join auth.users as u on u.id = n.recipient_id
        left join public.profiles as p on p.id = n.recipient_id
        left join public.schools as s on s.id = n.school_id
       where n.id = v_id and (n.email_state = 'queued' or n.push_state = 'queued');
    if not found then
      -- Gone (pruned, the account deleted) or sent already: nothing to send.
      perform pgmq.delete('notification_emails', v_msg.msg_id);
    end if;
  end loop;
end;
$$;

-- The Edge Function says how one went: sent (the message goes) or failed
-- (it stays, to be tried again until claim gives up on it).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.ack_notification_email(p_msg_id bigint, p_notification_id uuid, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_state = 'sent' then
    update public.notifications set email_state = 'sent' where id = p_notification_id;
    perform pgmq.delete('notification_emails', p_msg_id);
  elsif p_state <> 'retry' then
    raise exception 'bad_state' using errcode = '22023';
  end if;
end;
$$;

-- "Stop these emails" from an email's link: the server checked the signed
-- token, so this turns that kind's email off for that person, everywhere.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/stop (server)
create or replace function private.stop_notification_email(p_user uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_in_app boolean;
begin
  if not exists (select 1 from public.notification_kinds where key = p_kind) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select s.in_app into v_in_app from private.notification_switches(p_user, p_kind, null) as s;
  insert into public.notification_preferences (user_id, kind, school_id, in_app, email, updated_at)
  values (p_user, p_kind, null, coalesce(v_in_app, true), false, now())
  on conflict (user_id, kind, coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set email = false, updated_at = now();
  -- A school's own switch would still send it: off there too.
  update public.notification_preferences
     set email = false, updated_at = now()
   where user_id = p_user and kind = p_kind and school_id is not null;
end;
$$;

-- What time brings, once a day (06:00 Nairobi): a pass ending in a week and
-- in a day (the learner; the school a week ahead), a school's deal ending
-- within 30 days (its owner and staff), a student with a running pass quiet
-- for a week, a student who became ready. Only rows in today's
-- window are read (indexed ranges, never the whole history), and the
-- dedupe key makes a second run a no-op. Returns how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notify-daily), tests
create or replace function private.notify_daily(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_row record;
  v_day text := private.nairobi_day(p_now)::text;
  v_inactive integer := (select inactive_days from private.progress_limits());
begin
  -- A pass ending in seven days, and in one.
  for v_row in
    select s.id, s.user_id, s.ends_at, t.school_id, sc.name as school_name,
           case when s.ends_at < p_now + interval '2 days' then 1 else 7 end as days_left
      from public.learner_subscriptions as s
      join public.learner_tracks as t on t.id = s.track_id
      left join public.schools as sc on sc.id = t.school_id
     where s.status = 'active'
       and ((s.ends_at >= p_now + interval '6 days' and s.ends_at < p_now + interval '7 days')
         or (s.ends_at >= p_now and s.ends_at < p_now + interval '1 day'))
       -- Not if another pass carries on after it.
       and not exists (select 1 from public.learner_subscriptions as later
                        where later.track_id = s.track_id and later.status = 'active'
                          and later.starts_at >= s.ends_at - interval '1 minute')
  loop
    if private.notify(v_row.user_id, 'pass_ending_soon', null,
                      jsonb_strip_nulls(jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_at)),
                      '/pass', 'pass-end:' || v_row.id::text || ':' || v_row.days_left) is not null then
      v_count := v_count + 1;
    end if;
    if v_row.school_id is not null and v_row.days_left = 7 then
      select count(*)::integer + v_count into v_count
        from (select private.notify(p.user_id, 'pass_ending_soon_school', v_row.school_id,
                       jsonb_strip_nulls(jsonb_build_object(
                         'school', v_row.school_name, 'ends', v_row.ends_at,
                         'student', private.person_name(v_row.user_id))),
                       '/school/' || v_row.school_id::text || '/students/' || l.id::text,
                       'pass-end:' || v_row.id::text || ':school', null, null, l.id) as made
                from public.school_student_links as l
                cross join lateral private.notify_school_people(l.school_id, l.branch_id, l.id,
                                     array['owner', 'admin']::public.school_role[]) as p
               where l.school_id = v_row.school_id and l.user_id = v_row.user_id and l.status = 'active') as x
       where x.made is not null;
    end if;
  end loop;

  -- A pass that ended in the last day (owner, 2026-12-06: one pass at a
  -- time, so the learner renews once it ends): told once, unless another
  -- pass carries on after it.
  for v_row in
    select s.id, s.user_id, s.ends_at, sc.name as school_name
      from public.learner_subscriptions as s
      join public.learner_tracks as t on t.id = s.track_id
      left join public.schools as sc on sc.id = t.school_id
     where s.status = 'active'
       and s.ends_at >= p_now - interval '1 day' and s.ends_at < p_now
       and not exists (select 1 from public.learner_subscriptions as later
                        where later.track_id = s.track_id and later.status = 'active'
                          and later.ends_at > s.ends_at)
  loop
    if private.notify(v_row.user_id, 'pass_ended', null,
                      jsonb_strip_nulls(jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_at)),
                      '/pass', 'pass-ended:' || v_row.id::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- A deal the owner has not accepted (owner, 2026-12-11): until they do,
  -- the school takes no new students. The school's newest deal only, once
  -- it is three days old and again at seven (when DriveRush staff hear of
  -- it too); counted from the notice (or from when it was set).
  for v_row in
    -- What DriveRush keeps in all: the deal and any live classes.
    select d.id, d.school_id, d.driverush_percent + coalesce(d.live_percent, 0) as driverush_percent,
           d.starts_on, sc.name as school_name,
           p_now - coalesce(d.notified_at, d.created_at) as age
      from public.school_deals as d
      join public.schools as sc on sc.id = d.school_id and sc.status = 'active'
     where d.acknowledged_at is null
       and coalesce(d.notified_at, d.created_at) <= p_now - interval '3 days'
       and not exists (select 1 from public.school_deals as later
                        where later.school_id = d.school_id
                          and later.created_at > d.created_at)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, null, null, array['owner']::public.school_role[]) as p
     where private.notify(p.user_id, 'deal_to_accept', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'percent', v_row.driverush_percent,
                                'starts', v_row.starts_on),
             '/school/' || v_row.school_id::text || '/agreement',
             'deal-accept:' || v_row.id::text || case when v_row.age >= interval '7 days' then ':7' else ':3' end) is not null;
    if v_row.age >= interval '7 days' then
      select count(*)::integer + v_count into v_count
        from private.staff_people() as st
       where private.notify(st.user_id, 'deal_not_accepted_staff', v_row.school_id,
               jsonb_build_object('school', v_row.school_name, 'percent', v_row.driverush_percent),
               '/console/schools/' || v_row.school_id::text || '/payments',
               'deal-accept:' || v_row.id::text) is not null;
    end if;
  end loop;

  -- A school's deal ending within 30 days (owner, 2026-12-03): its owner
  -- and DriveRush staff, once per deal, while it is the school's latest (a
  -- newer deal already set says nothing). Only deals ending in the window.
  for v_row in
    select d.id, d.school_id, d.ends_on, sc.name as school_name
      from public.school_deals as d
      join public.schools as sc on sc.id = d.school_id and sc.status <> 'archived'
     where d.ends_on > private.nairobi_day(p_now)
       and d.ends_on <= private.nairobi_day(p_now) + 30
       and not exists (select 1 from public.school_deals as later
                        where later.school_id = d.school_id
                          and later.created_at > d.created_at)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, null, null, array['owner']::public.school_role[]) as p
     where private.notify(p.user_id, 'deal_ending', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_on),
             '/school/' || v_row.school_id::text || '/agreement',
             'deal-ending:' || v_row.id::text) is not null;
    select count(*)::integer + v_count into v_count
      from private.staff_people() as st
     where private.notify(st.user_id, 'deal_ending_staff', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_on),
             '/console/schools/' || v_row.school_id::text || '/payments',
             'deal-ending:' || v_row.id::text) is not null;
  end loop;

  -- Quiet for a week, with a running pass: told once, on the day it crosses.
  for v_row in
    select l.id as link_id, l.school_id, l.branch_id, l.user_id, sc.name as school_name
      from public.learner_track_summary as ts
      join public.learner_tracks as t on t.id = ts.track_id
      join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = t.user_id and l.status = 'active'
      join public.schools as sc on sc.id = l.school_id
     where ts.school_id is not null
       and ts.last_active_at >= p_now - make_interval(days => v_inactive + 1)
       and ts.last_active_at < p_now - make_interval(days => v_inactive)
       and private.track_running(t.id)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, v_row.branch_id, v_row.link_id,
                                        array['owner', 'admin']::public.school_role[]) as p
     where private.notify(p.user_id, 'student_inactive', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'student', private.person_name(v_row.user_id),
                                'days', v_inactive),
             '/school/' || v_row.school_id::text || '/students/' || v_row.link_id::text,
             'inactive:' || v_row.link_id::text || ':' || v_day, null, null, v_row.link_id) is not null;
  end loop;

  -- Ready for the test since yesterday.
  for v_row in
    select l.id as link_id, l.school_id, l.branch_id, l.user_id, sc.name as school_name
      from public.learner_track_summary as ts
      join public.learner_tracks as t on t.id = ts.track_id
      join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = t.user_id and l.status = 'active'
      join public.schools as sc on sc.id = l.school_id
     where ts.school_id is not null
       and ts.ready_at >= p_now - interval '1 day' and ts.ready_at < p_now
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, v_row.branch_id, v_row.link_id,
                                        array['owner', 'admin']::public.school_role[]) as p
     where private.notify(p.user_id, 'student_ready', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'student', private.person_name(v_row.user_id)),
             '/school/' || v_row.school_id::text || '/students/' || v_row.link_id::text,
             'ready:' || v_row.link_id::text) is not null;
  end loop;
  return v_count;
end;
$$;

-- Nightly: read notifications go after 90 days, unread after 180, in
-- batches (no long lock, no bloat), and phones not seen for 60 days.
-- Returns how many notifications went.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (prune-notifications), tests
create or replace function private.prune_notifications(p_now timestamptz default now(), p_batch integer default 5000)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_gone integer;
begin
  loop
    delete from public.notifications
     where id in (select n.id from public.notifications as n
                   where (n.read_at is not null and n.created_at < p_now - interval '90 days')
                      or n.created_at < p_now - interval '180 days'
                      -- Nudges after 60 days (the job looks back no further),
                      -- once sent: never on the bell, a row a learner a day.
                      or (n.kind = any (private.nudge_kinds()) and n.email_state <> 'queued'
                          and n.push_state <> 'queued'
                          and n.created_at < p_now - interval '60 days')
                   limit p_batch);
    get diagnostics v_gone = row_count;
    v_total := v_total + v_gone;
    exit when v_gone < p_batch;
  end loop;
  -- Phones not seen for 60 days (owner, 2026-12-12): the learner has moved
  -- on (or the browser forgot us without saying).
  delete from public.push_subscriptions as ps
   where greatest(ps.seen_at, coalesce(ps.last_ok_at, ps.seen_at)) < p_now - interval '60 days';
  return v_total;
end;
$$;

-- Public wrappers the Edge Function and the deploy call (service role).

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.claim_notification_emails(p_batch integer default 50)
returns table (
  msg_id bigint,
  notification_id uuid,
  recipient_id uuid,
  email text,
  name text,
  kind text,
  school_name text,
  params jsonb,
  path text,
  -- email or push (owner, 2026-12-12), and for a push the person's phones
  -- ([{id, endpoint, p256dh, auth}], read here, not one by one).
  channel text,
  subscriptions jsonb
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.claim_notification_emails(p_batch);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.ack_notification_email(p_msg_id bigint, p_notification_id uuid, p_state text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.ack_notification_email(p_msg_id, p_notification_id, p_state);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/stop (server, service role)
create or replace function public.stop_notification_email(p_user uuid, p_kind text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.stop_notification_email(p_user, p_kind);
$$;

revoke all on function private.set_job_secret(text, text) from public;
revoke all on function public.set_job_secret(text, text) from public;
revoke all on function private.setup_jobs() from public;
revoke all on function public.setup_jobs() from public;
revoke all on function private.kick_notification_emails() from public;
revoke all on function private.claim_notification_emails(integer) from public;
revoke all on function public.claim_notification_emails(integer) from public;
revoke all on function private.ack_notification_email(bigint, uuid, text) from public;
revoke all on function public.ack_notification_email(bigint, uuid, text) from public;
revoke all on function private.stop_notification_email(uuid, text) from public;
revoke all on function public.stop_notification_email(uuid, text) from public;
revoke all on function private.notify_daily(timestamptz) from public;
revoke all on function private.prune_notifications(timestamptz, integer) from public;
grant execute on function private.set_job_secret(text, text) to service_role;
grant execute on function public.set_job_secret(text, text) to service_role;
grant execute on function private.setup_jobs() to service_role;
grant execute on function public.setup_jobs() to service_role;
grant execute on function private.kick_notification_emails() to service_role;
grant execute on function private.claim_notification_emails(integer) to service_role;
grant execute on function public.claim_notification_emails(integer) to service_role;
grant execute on function private.ack_notification_email(bigint, uuid, text) to service_role;
grant execute on function public.ack_notification_email(bigint, uuid, text) to service_role;
grant execute on function private.stop_notification_email(uuid, text) to service_role;
grant execute on function public.stop_notification_email(uuid, text) to service_role;
grant execute on function private.notify_daily(timestamptz) to service_role;
grant execute on function private.prune_notifications(timestamptz, integer) to service_role;

comment on function private.set_job_secret(text, text) is 'Sets a jobs secret in Vault (functions_url, notification_emails_secret, payment_jobs_secret).';
comment on function public.set_job_secret(text, text) is 'The deploy''s way in to set_job_secret (service role only).';
comment on function private.setup_jobs() is 'Makes the email queue and schedules the jobs, idempotently.';
comment on function public.setup_jobs() is 'The deploy''s way in to setup_jobs (service role only).';
comment on function private.kick_notification_emails() is 'Wakes the email Edge Function when emails wait (pg_cron, every minute).';
comment on function private.claim_notification_emails(integer) is 'A batch of waiting emails for the Edge Function; gives up on one read five times.';
comment on function public.claim_notification_emails(integer) is 'The Edge Function''s way in to claim_notification_emails (service role only).';
comment on function private.ack_notification_email(bigint, uuid, text) is 'One email sent (gone from the queue) or to retry.';
comment on function public.ack_notification_email(bigint, uuid, text) is 'The Edge Function''s way in to ack_notification_email (service role only).';
comment on function private.stop_notification_email(uuid, text) is 'Turns one kind''s email off for a person (from a signed link).';
comment on function public.stop_notification_email(uuid, text) is 'The server''s way in to stop_notification_email (service role only).';
comment on function private.notify_daily(timestamptz) is 'Daily notifications: passes ending, students quiet for a week, students ready.';
comment on function private.prune_notifications(timestamptz, integer) is 'Nightly: read notifications after 90 days, unread after 180, in batches.';
