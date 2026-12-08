-- The follow-up emails (owner, 2026-12-08; docs/notifications.md): the
-- daily follow-ups for learners and a school's owner, the owners' weekly
-- report, their indexes, and two more pg_cron jobs in private.setup_jobs
-- (notify-follow-ups at 18:00 Nairobi, notify-weekly on Monday at 08:00).
-- Written by hand (the Supabase CLI's db diff now compares migrations with
-- the live database); the bodies are copied verbatim from the files named.

-- ── supabase/schemas/progress/tables/learner_derived.sql
create index learner_track_summary_own_active_idx
  on public.learner_track_summary (last_active_at) where school_id is null;
create index learner_track_summary_test_date_idx
  on public.learner_track_summary (test_date) where test_date is not null;

-- ── supabase/schemas/profiles/tables/profiles.sql
create index profiles_onboarded_at_idx on public.profiles (onboarded_at) where onboarded_at is not null;

-- ── supabase/schemas/schools/tables/school_members.sql
create index school_members_owner_since_idx on public.school_members (created_at) where role = 'owner';

-- ── supabase/schemas/notifications/functions/notification_jobs.sql (private.setup_jobs)
-- Makes the email queue and schedules the jobs, by name, so running it
-- again changes nothing (cron.schedule replaces a job of the same name).
-- Times are UTC (Nairobi is three hours ahead): the daily notices at six in
-- the morning; the learners' follow-ups at six in the evening, when they
-- are free to practise; the owners' weekly report at eight on Monday
-- (notification_follow_ups.sql, owner 2026-12-08).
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
  perform cron.schedule('notification-emails', '* * * * *', 'select private.kick_notification_emails()');
  perform cron.schedule('notify-daily', '0 3 * * *', 'select private.notify_daily()');
  perform cron.schedule('notify-follow-ups', '0 15 * * *', 'select private.notify_follow_ups()');
  perform cron.schedule('notify-weekly', '0 5 * * 1', 'select private.notify_weekly()');
  perform cron.schedule('prune-notifications', '30 0 * * *', 'select private.prune_notifications()');
end;
$$;

-- ── supabase/schemas/notifications/functions/notification_follow_ups.sql
-- ===================================================
-- The follow-up emails (owner, 2026-12-08)
-- ===================================================
-- After the welcome, a few emails that follow what the person did, never a
-- calendar drip. pg_cron picks who gets what (`notify-follow-ups` daily at
-- 18:00 Nairobi, `notify-weekly` on Monday at 08:00; `private.setup_jobs`),
-- `private.notify` queues each in pgmq, and the Edge Function
-- `notification-emails` sends them through Resend, paced, one idempotency
-- key per notification, retried from the queue: a nudge the day after sign-up if they never practised, the
-- pass offered once the free road of the board is done (the aha, as the
-- app's own offer card: `app/lib/pass/offer.ts`), a friend invite after a
-- three-day streak, a "come back" a week after they went quiet, and the
-- NTSA test seven days and one day ahead; for a school's owner, a nudge two
-- days after the hand-over while the school is not ready to go public, and
-- every Monday a week's report (who practised, joined, became ready).
--
-- They are notification kinds (email on, the bell off; `KINDS` in
-- `supabase/functions/_shared/notification-kinds.ts`), so each has its
-- switch, its "Stop these emails" link and its dedupe key, and rides the
-- same queue and Edge Function. One follow-up a person every two days at
-- most (`follow_up_recent`), the most useful first: the test, the free
-- road, the first drive, coming back, the invite. Learner follow-ups skip
-- DriveRush staff and the people who run a school. Each part reads only
-- today's window through its own index. The guide: docs/notifications.md.
-- ===================================================

-- Is a board level free without a pass? Mirrors `levelFree`
-- (`app/lib/board/paywall.ts`): the first two units whole (FREE_UNITS),
-- then each later unit up to its first drive (only its first level when it
-- has no drive); the mock test never (it has its free try instead). Parity:
-- `test/db/board-level-free.test.ts`.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_follow_ups
create or replace function private.board_level_free(p_level_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select l.kind <> 'mock'
           and (u.position <= 2
                or l.position <= coalesce(
                     (select min(d.position) from public.catalog_levels as d
                       where d.unit_id = l.unit_id and d.kind = 'drive' and d.retired_at is null),
                     (select min(f.position) from public.catalog_levels as f
                       where f.unit_id = l.unit_id and f.retired_at is null)))
      from public.catalog_levels as l
      join public.catalog_units as u on u.id = l.unit_id
     where l.id = p_level_id and l.course_id = 'board'
  ), false);
$$;

-- The follow-up kinds, for the two-day cap.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_follow_ups
create or replace function private.follow_up_kinds()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['first_drive', 'free_road_done', 'invite_friends', 'come_back',
               'test_countdown', 'school_setup_left'];
$$;

-- Did this person get a follow-up in the two days before p_now?
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_follow_ups
create or replace function private.follow_up_recent(p_user uuid, p_now timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.notifications as n
     where n.recipient_id = p_user
       and n.created_at > p_now - interval '2 days'
       and n.kind = any (private.follow_up_kinds())
  );
$$;

-- A learner the learner follow-ups are for: not DriveRush staff, not
-- someone who runs a school (they hear as the school instead).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_follow_ups
create or replace function private.follow_up_learner(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.user_roles as r
                      where r.user_id = p_user and r.role in ('driverush_su', 'driverush_admin'))
     and not exists (select 1 from public.school_members as m where m.user_id = p_user);
$$;

-- Does this person have a pass running on any track?
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_follow_ups
create or replace function private.has_running_pass(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.learner_tracks as t
                  where t.user_id = p_user and private.track_running(t.id));
$$;

-- The follow-ups, once a day (pg_cron notify-follow-ups, 18:00 Nairobi).
-- Returns how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notify-follow-ups), tests
create or replace function private.notify_follow_ups(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_row record;
  v_today date := private.nairobi_day(p_now);
  v_price integer;
  v_list integer;
  v_offer_ends timestamptz;
  v_offer jsonb;
begin
  -- The own month pass today: the su's live offer, else the list price.
  select pp.price_kes, pp.list_price_kes, pp.offer_ends_at
    into v_price, v_list, v_offer_ends
    from private.pass_prices() as pp
   where pp.code = 'learner_pass';
  v_offer := jsonb_strip_nulls(jsonb_build_object(
    'price', v_price,
    'list', case when v_price < v_list then v_list end,
    'ends', case when v_price < v_list then v_offer_ends end));

  -- The NTSA test in seven days, and tomorrow (the date the learner set on
  -- their test card). With no pass running, the offer rides along.
  for v_row in
    select distinct on (ts.user_id) ts.user_id, ts.test_date,
           (ts.test_date - v_today) as days_left
      from public.learner_track_summary as ts
     where ts.test_date in (v_today + 1, v_today + 7)
       and ts.test_result is distinct from 'passed'
     order by ts.user_id, ts.refreshed_at desc nulls last
  loop
    continue when private.follow_up_recent(v_row.user_id, p_now) and v_row.days_left = 7;
    if private.notify(v_row.user_id, 'test_countdown', null,
         jsonb_build_object('days', v_row.days_left, 'starts', v_row.test_date)
           || case when private.has_running_pass(v_row.user_id)
                   then jsonb_build_object('full', true) else v_offer end,
         '/home', 'test:' || v_row.user_id::text || ':' || v_row.test_date::text || ':' || v_row.days_left)
       is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- The free road of the board done (the next level needs a pass), with no
  -- pass running: the pass, with today's price and the friend invite as
  -- the other way to the full course. Once.
  for v_row in
    select ts.user_id, ts.levels_done, p.invite_code
      from public.learner_track_summary as ts
      join public.profiles as p on p.id = ts.user_id
     where ts.school_id is null
       and ts.last_active_at >= p_now - interval '1 day' and ts.last_active_at < p_now
       and ts.next_level_id is not null
       and not private.board_level_free(ts.next_level_id)
  loop
    continue when not private.follow_up_learner(v_row.user_id)
               or private.has_running_pass(v_row.user_id)
               or private.follow_up_recent(v_row.user_id, p_now);
    if private.notify(v_row.user_id, 'free_road_done', null,
         jsonb_build_object('count', v_row.levels_done, 'code', v_row.invite_code) || v_offer,
         '/pass', 'free-road:' || v_row.user_id::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- A day after onboarding and nothing practised yet: the first drive.
  for v_row in
    select p.id as user_id
      from public.profiles as p
     where p.onboarded_at >= p_now - interval '2 days' and p.onboarded_at < p_now - interval '1 day'
       and not exists (select 1 from public.learner_track_summary as ts
                        where ts.user_id = p.id and ts.first_active_at is not null)
  loop
    continue when not private.follow_up_learner(v_row.user_id)
               or private.follow_up_recent(v_row.user_id, p_now);
    if private.notify(v_row.user_id, 'first_drive', null, '{}'::jsonb, '/home',
                      'first-drive:' || v_row.user_id::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- Quiet for a week after practising: come back, to the level they were
  -- on. Told on the day it crosses.
  for v_row in
    select ts.user_id, ts.levels_done, l.title as next_title
      from public.learner_track_summary as ts
      left join public.catalog_levels as l on l.id = ts.next_level_id
     where ts.school_id is null
       and ts.first_active_at is not null
       and ts.last_active_at >= p_now - interval '8 days' and ts.last_active_at < p_now - interval '7 days'
  loop
    continue when not private.follow_up_learner(v_row.user_id)
               or private.follow_up_recent(v_row.user_id, p_now);
    if private.notify(v_row.user_id, 'come_back', null,
         jsonb_strip_nulls(jsonb_build_object('count', v_row.levels_done, 'level', v_row.next_title)),
         '/home', 'come-back:' || v_row.user_id::text || ':' || v_today::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- Three days in a row: a win, so the friend invite (a friend's pass earns
  -- them free days: docs/invites.md). Once.
  for v_row in
    select ts.user_id, greatest(ts.streak_days, coalesce(ts.blob_streak_days, 0)) as streak,
           p.invite_code
      from public.learner_track_summary as ts
      join public.profiles as p on p.id = ts.user_id
     where ts.school_id is null
       and ts.last_active_at >= p_now - interval '1 day' and ts.last_active_at < p_now
       and greatest(ts.streak_days, coalesce(ts.blob_streak_days, 0)) >= 3
  loop
    continue when not private.follow_up_learner(v_row.user_id)
               or private.follow_up_recent(v_row.user_id, p_now);
    if private.notify(v_row.user_id, 'invite_friends', null,
         jsonb_build_object('days', v_row.streak, 'code', v_row.invite_code),
         '/account/invites', 'invite-friends:' || v_row.user_id::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- A school's owner two days after taking it over, while it is not yet
  -- public (no logo, profile text or open branch, or not active): once.
  for v_row in
    select m.user_id, m.school_id, s.name as school_name
      from public.school_members as m
      join public.schools as s on s.id = m.school_id and s.status <> 'archived'
     where m.role = 'owner'
       and m.created_at >= p_now - interval '3 days' and m.created_at < p_now - interval '2 days'
       and not private.is_active_school(m.school_id)
  loop
    if private.notify(v_row.user_id, 'school_setup_left', v_row.school_id,
         jsonb_build_object('school', v_row.school_name),
         '/school/' || v_row.school_id::text,
         'setup-left:' || v_row.school_id::text || ':' || v_row.user_id::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

-- A school owner's week, every Monday (pg_cron notify-weekly, 08:00
-- Nairobi): how many students practised in the last seven days, how many
-- joined, how many became ready for the test, of the current students.
-- Only schools with students (current, or joined this week). Once a week
-- (the dedupe key is the day). Returns how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notify-weekly), tests
create or replace function private.notify_weekly(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_row record;
  v_today date := private.nairobi_day(p_now);
begin
  for v_row in
    select s.id as school_id, s.name as school_name, w.students, w.joined, w.active, w.ready
      from public.schools as s
      cross join lateral (
        select
          (select count(*)::integer from public.school_student_links as l
            where l.school_id = s.id and l.status = 'active' and l.pass_ends_at > p_now) as students,
          (select count(*)::integer from public.school_student_links as l
            where l.school_id = s.id and l.status = 'active'
              and l.starts_at >= p_now - interval '7 days' and l.starts_at < p_now) as joined,
          (select count(*)::integer from public.learner_track_summary as ts
            where ts.school_id = s.id and ts.last_active_at >= p_now - interval '7 days') as active,
          (select count(*)::integer from public.learner_track_summary as ts
            where ts.school_id = s.id
              and ts.ready_at >= p_now - interval '7 days' and ts.ready_at < p_now) as ready
      ) as w
     where s.status = 'active'
       and (w.students > 0 or w.joined > 0)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, null, null, array['owner']::public.school_role[]) as p
     where private.notify(p.user_id, 'school_week', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'count', v_row.students,
                                'active', v_row.active, 'joined', v_row.joined, 'ready', v_row.ready),
             '/school/' || v_row.school_id::text || '/students',
             'week:' || v_row.school_id::text || ':' || v_today::text) is not null;
  end loop;
  return v_count;
end;
$$;

revoke all on function private.notify_weekly(timestamptz) from public;
grant execute on function private.notify_weekly(timestamptz) to service_role;
comment on function private.notify_weekly(timestamptz) is 'The school owners'' weekly report, every Monday.';

revoke all on function private.board_level_free(text) from public;
revoke all on function private.follow_up_kinds() from public;
revoke all on function private.follow_up_recent(uuid, timestamptz) from public;
revoke all on function private.follow_up_learner(uuid) from public;
revoke all on function private.has_running_pass(uuid) from public;
revoke all on function private.notify_follow_ups(timestamptz) from public;
grant execute on function private.board_level_free(text) to service_role;
grant execute on function private.follow_up_kinds() to service_role;
grant execute on function private.follow_up_recent(uuid, timestamptz) to service_role;
grant execute on function private.follow_up_learner(uuid) to service_role;
grant execute on function private.has_running_pass(uuid) to service_role;
grant execute on function private.notify_follow_ups(timestamptz) to service_role;

comment on function private.board_level_free(text) is 'Is a board level free without a pass (mirrors levelFree in app/lib/board/paywall.ts).';
comment on function private.follow_up_kinds() is 'The follow-up email kinds, for the two-day cap.';
comment on function private.follow_up_recent(uuid, timestamptz) is 'Did this person get a follow-up email in the last two days.';
comment on function private.follow_up_learner(uuid) is 'A learner the learner follow-ups are for: not staff, not running a school.';
comment on function private.has_running_pass(uuid) is 'Does this person have a pass running on any track.';
comment on function private.notify_follow_ups(timestamptz) is 'The follow-up emails, once a day: test countdown, free road done, first drive, come back, invite friends, school set-up.';
