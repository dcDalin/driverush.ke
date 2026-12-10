-- Keep-practising reminders that widen (owner, 2026-12-10;
-- docs/notifications.md, Keep practising): come_back goes 1, 3, 7, 14 and
-- 30 days after the last day a learner practised on any track (from
-- sign-up for one who never has), then none until they practise again; it
-- follows the learner's pass (running, ended) and stops once the NTSA test
-- is passed. The two-day cap counts Nairobi days. Written by hand (the
-- Supabase CLI's db diff compares migrations with the database); the file
-- below is copied verbatim.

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
-- three-day streak, "keep practising" reminders that widen while they stay
-- away (1, 3, 7, 14 and 30 days, then none until they practise), and the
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

-- The keep-practising reminder due after this many quiet days (owner,
-- 2026-12-10): 1, 3, 7, 14 and 30, each about twice the last, then none.
-- Null before the first and from three days after the last (the window a
-- held-back last step has to go).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_follow_ups
create or replace function private.come_back_step(p_days integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_days > 33 then null
              else (select max(s) from unnest(array[1, 3, 7, 14, 30]) as s where s <= p_days) end;
$$;

-- Did this person get a follow-up today or yesterday (Nairobi days, so
-- a job at the same hour two days later is never held back by seconds)?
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
       and n.created_at >= ((private.nairobi_day(p_now) - 1)::timestamp at time zone 'Africa/Nairobi')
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
  v_day_start timestamptz := (v_today::timestamp at time zone 'Africa/Nairobi');
  -- The reminders' window: the last step, and three days to catch it up.
  v_from timestamptz := v_day_start - interval '33 days';
  v_step integer;
  v_pass text;
  v_pass_ends timestamptz;
  v_pass_school text;
  v_sell boolean;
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

  -- Keep practising (owner, 2026-12-10): reminders that widen while a
  -- learner stays away, 1, 3, 7, 14 and 30 days (`private.come_back_steps`)
  -- after the last day they practised on any track, then nothing until they
  -- practise again, which starts a new spell. One who never practised is
  -- counted from sign-up (the day after is `first_drive`, above). Each step
  -- is sent once a spell: the latest one due, so a step the two-day cap held
  -- back goes the next day unless a later one is due by then. The email
  -- follows the pass: running (they paid for these days), ended (renew; the
  -- free levels stay open) or none (the price only at 7 and 14 days, and
  -- only once the free road is done: the offer rule of `app/lib/pass/offer.ts`).
  -- A learner who passed the NTSA test hears no more; one told about their
  -- pass ending today or yesterday waits a day.
  for v_row in
    with quiet as (
      select ts.user_id, ts.school_id, ts.last_active_at, ts.next_level_id, ts.levels_done,
             greatest(ts.streak_days, coalesce(ts.blob_streak_days, 0)) as streak
        from public.learner_track_summary as ts
       where ts.school_id is null
         and ts.last_active_at >= v_from and ts.last_active_at < v_day_start
      union all
      select ts.user_id, ts.school_id, ts.last_active_at, ts.next_level_id, ts.levels_done,
             greatest(ts.streak_days, coalesce(ts.blob_streak_days, 0))
        from public.learner_track_summary as ts
       where ts.school_id is not null
         and ts.last_active_at >= v_from and ts.last_active_at < v_day_start
    ), latest as (
      select distinct on (q.user_id) q.*
        from quiet as q
       order by q.user_id, q.last_active_at desc
    )
    select l.user_id, l.last_active_at as since, true as started, l.next_level_id,
           l.levels_done, l.streak, c.title as next_title
      from latest as l
      left join public.catalog_levels as c on c.id = l.next_level_id
     -- Practised today on another track: not quiet.
     where not exists (select 1 from public.learner_track_summary as o
                        where o.user_id = l.user_id and o.last_active_at >= v_day_start)
    union all
    select p.id, p.onboarded_at, false, null, 0, 0, null
      from public.profiles as p
     where p.onboarded_at >= v_from and p.onboarded_at < v_day_start
       and not exists (select 1 from public.learner_track_summary as ts
                        where ts.user_id = p.id and ts.first_active_at is not null)
  loop
    v_step := private.come_back_step(v_today - private.nairobi_day(v_row.since));
    -- The day after sign-up is first_drive's.
    continue when v_step is null or (not v_row.started and v_step = 1);
    -- Sent this step, or a later one, this spell? (An email from before the
    -- steps carried none: it was the week's.)
    continue when coalesce((select max(coalesce((n.params ->> 'step')::integer, 7))
                              from public.notifications as n
                             where n.recipient_id = v_row.user_id and n.kind = 'come_back'
                               and n.created_at > v_row.since), 0) >= v_step;
    continue when not private.follow_up_learner(v_row.user_id)
               or private.follow_up_recent(v_row.user_id, p_now)
               or exists (select 1 from public.learner_track_summary as ts
                           where ts.user_id = v_row.user_id and ts.test_result = 'passed')
               or exists (select 1 from public.notifications as n
                           where n.recipient_id = v_row.user_id
                             and n.kind in ('pass_ending_soon', 'pass_ended')
                             and n.created_at >= v_day_start - interval '1 day');

    -- The pass: running (until when), else the last one that ended.
    v_pass := null;
    v_pass_ends := null;
    v_pass_school := null;
    if private.has_running_pass(v_row.user_id) then
      v_pass := 'running';
      select max(s.ends_at) into v_pass_ends
        from public.learner_subscriptions as s
       where s.user_id = v_row.user_id and s.status = 'active'
         and s.starts_at <= p_now and s.ends_at > p_now;
    else
      select 'ended', s.ends_at, sc.name into v_pass, v_pass_ends, v_pass_school
        from public.learner_subscriptions as s
        join public.learner_tracks as t on t.id = s.track_id
        left join public.schools as sc on sc.id = t.school_id
       where s.user_id = v_row.user_id and s.status = 'active' and s.ends_at <= p_now
       order by s.ends_at desc
       limit 1;
    end if;

    -- The price: a week and two weeks away, with no pass running, once the
    -- free road is done or a pass has ended.
    v_sell := v_step in (7, 14) and v_pass is distinct from 'running'
              and (v_pass = 'ended'
                   or (v_row.next_level_id is not null
                       and not private.board_level_free(v_row.next_level_id)));

    if private.notify(v_row.user_id, 'come_back', null,
         jsonb_strip_nulls(jsonb_build_object(
           'step', v_step,
           'fresh', case when not v_row.started then true end,
           'count', case when v_row.started and v_row.levels_done > 0 then v_row.levels_done end,
           'level', v_row.next_title,
           -- Yesterday's streak, for the day after.
           'days', case when v_step = 1 and v_row.streak >= 2 then v_row.streak end,
           'pass', v_pass,
           'ends', v_pass_ends,
           'school', v_pass_school,
           -- A test date ahead (the countdown has the last week).
           'starts', (select min(ts.test_date) from public.learner_track_summary as ts
                       where ts.user_id = v_row.user_id and ts.test_date > v_today + 7)))
         || case when v_sell then v_offer else '{}'::jsonb end,
         case when v_sell then '/pass' else '/home' end,
         'come-back:' || v_row.user_id::text || ':' || private.nairobi_day(v_row.since)::text
           || ':' || v_step) is not null then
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
revoke all on function private.come_back_step(integer) from public;
revoke all on function private.follow_up_recent(uuid, timestamptz) from public;
revoke all on function private.follow_up_learner(uuid) from public;
revoke all on function private.has_running_pass(uuid) from public;
revoke all on function private.notify_follow_ups(timestamptz) from public;
grant execute on function private.board_level_free(text) to service_role;
grant execute on function private.follow_up_kinds() to service_role;
grant execute on function private.come_back_step(integer) to service_role;
grant execute on function private.follow_up_recent(uuid, timestamptz) to service_role;
grant execute on function private.follow_up_learner(uuid) to service_role;
grant execute on function private.has_running_pass(uuid) to service_role;
grant execute on function private.notify_follow_ups(timestamptz) to service_role;

comment on function private.board_level_free(text) is 'Is a board level free without a pass (mirrors levelFree in app/lib/board/paywall.ts).';
comment on function private.follow_up_kinds() is 'The follow-up email kinds, for the two-day cap.';
comment on function private.come_back_step(integer) is 'The keep-practising reminder due after this many quiet days: 1, 3, 7, 14 or 30, else null.';
comment on function private.follow_up_recent(uuid, timestamptz) is 'Did this person get a follow-up email today or yesterday (Nairobi).';
comment on function private.follow_up_learner(uuid) is 'A learner the learner follow-ups are for: not staff, not running a school.';
comment on function private.has_running_pass(uuid) is 'Does this person have a pass running on any track.';
comment on function private.notify_follow_ups(timestamptz) is 'The follow-up emails, once a day: test countdown, free road done, first drive, keep practising (1, 3, 7, 14, 30 days), invite friends, school set-up.';
