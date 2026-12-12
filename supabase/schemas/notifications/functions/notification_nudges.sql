-- ===================================================
-- The nudges (owner, 2026-12-12)
-- ===================================================
-- One message a day at most, the most useful one, while a learner is in
-- their month before the NTSA test: the pace to the test date, a streak about
-- to die, someone who passed them on the week's board, the pass's last day.
-- Most learners need DriveRush for about a month, so the window closes when
-- they pass (one `graduated` email), a few days after their test date (one
-- `test_result_ask`), 45 days after joining with no pass or test ahead, or
-- 14 days after a pass ended. pg_cron `notify-nudges` runs at 19:00 Nairobi,
-- an hour after the follow-ups (notification_follow_ups.sql), so the evening
-- is left to save a streak; `week_recap` rides `notify-weekly` on Monday.
--
-- Cheap by design (owner, 2026-12-12): every part is set-based, one
-- statement over this month's learners read off their own indexes, never a
-- loop calling a function per learner; one insert and one pgmq.send_batch;
-- the Edge Function woken once. The standings are one row per learner,
-- overwritten (learner_board_standings), so a rank move is a join, never a
-- count per learner.
--
-- The kinds are notification kinds (email on, the bell off; `KINDS` in
-- supabase/functions/_shared/notification-kinds.ts; words in
-- `emails/nudge-words.ts`), so each has its switch and "Stop these emails".
-- The guide: docs/notifications.md, "Nudges".
-- ===================================================

-- The nudge kinds, for the one-a-day gate and the backoff.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_nudges, notify_week_recap, tests
create or replace function private.nudge_kinds()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['test_pace', 'ready_set_date', 'test_result_ask', 'graduated',
               'streak_at_risk', 'streak_saved', 'streak_lost', 'streak_milestone_next',
               'overtaken', 'overtaken_school', 'so_close', 'week_ending', 'week_recap',
               'pass_last_day', 'pass_idle', 'offer_ending'];
$$;

-- Where every learner on this week's boards stands now (Kenya, and their
-- school's), moving the last run's place into prev_rank when the day
-- changed. One rank() over the week's listed learners (the same rule as
-- private.leaderboard_scores), read off learner_points_week's week index.
-- A learner's school is the one their leaderboard shows
-- (private.leaderboard_school: the latest current enrolment). Returns how
-- many rows it holds.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_nudges, tests
create or replace function private.refresh_board_standings(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week date := private.points_week(p_now);
  v_today date := private.nairobi_day(p_now);
  v_nil constant uuid := '00000000-0000-0000-0000-000000000000'::uuid;
  v_count integer;
begin
  with week as (
    select w.user_id, w.total_gain as points
      from public.learner_points_week as w
     where w.week_start = v_week and w.total_gain > 0
       and exists (select 1 from public.profiles as pr
                    where pr.id = w.user_id and pr.onboarded_at is not null)
       and not exists (select 1 from public.user_roles as r
                        where r.user_id = w.user_id and r.role in ('driverush_su', 'driverush_admin'))
  ), schooled as (
    select distinct on (l.user_id) l.user_id, l.school_id
      from week as w
      join public.school_student_links as l on l.user_id = w.user_id and l.status = 'active'
      join public.schools as s on s.id = l.school_id and s.status = 'active'
     where private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now)
     order by l.user_id, l.starts_at desc, s.id
  ), ranked as (
    select w.user_id, 'kenya'::text as scope, v_nil as school_key,
           (rank() over (order by w.points desc))::integer as rank, w.points
      from week as w
    union all
    select w.user_id, 'school', sc.school_id,
           (rank() over (partition by sc.school_id order by w.points desc))::integer, w.points
      from week as w
      join schooled as sc on sc.user_id = w.user_id
  )
  insert into public.learner_board_standings as t
    (user_id, scope, school_key, week_start, rank, points, prev_rank, prev_points, ranked_on)
  select r.user_id, r.scope, r.school_key, v_week, r.rank, r.points, null, null, v_today
    from ranked as r
  on conflict (user_id, scope) do update set
    -- Another day of the same week on the same board: today's place moves
    -- into prev. The same day again (a second run) keeps prev; a new week or
    -- a new school starts again.
    prev_rank = case when t.week_start <> excluded.week_start or t.school_key <> excluded.school_key then null
                     when t.ranked_on < excluded.ranked_on then t.rank
                     else t.prev_rank end,
    prev_points = case when t.week_start <> excluded.week_start or t.school_key <> excluded.school_key then null
                       when t.ranked_on < excluded.ranked_on then t.points
                       else t.prev_points end,
    school_key = excluded.school_key, week_start = excluded.week_start,
    rank = excluded.rank, points = excluded.points, ranked_on = excluded.ranked_on;

  -- Off the board now (last week's rows, a school left): gone.
  delete from public.learner_board_standings as t where t.ranked_on < v_today;
  select count(*)::integer into v_count from public.learner_board_standings;
  return v_count;
end;
$$;

-- Writes the day's nudges at once: rows of {user_id, kind, params, path,
-- in_app, email, push} (switches already applied by the caller; push only
-- with a phone that allowed it, and then never email too), one per learner
-- (the dedupe key is the day, so a second nudge the same day is nothing),
-- then one pgmq.send_batch for the emails and pushes and one wake of the Edge Function.
-- Never on the bell unless the learner turned the kind on there. Returns how
-- many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_nudges, notify_week_recap
create or replace function private.send_nudges(p_today date, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_msgs jsonb[];
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    return 0;
  end if;
  with made as (
    insert into public.notifications
      (recipient_id, kind, school_id, params, path, dedupe_key, email_state, push_state, archived_at)
    select r.user_id, r.kind, null, coalesce(r.params, '{}'::jsonb), r.path,
           'nudge:' || r.user_id::text || ':' || p_today::text,
           case when r.email and not coalesce(r.push, false) then 'queued' else 'none' end,
           case when coalesce(r.push, false) then 'queued' else 'none' end,
           case when r.in_app then null else clock_timestamp() end
      from jsonb_to_recordset(p_rows) as r(user_id uuid, kind text, params jsonb, path text,
                                           in_app boolean, email boolean, push boolean)
     where r.in_app or r.email or coalesce(r.push, false)
    on conflict (recipient_id, dedupe_key) do nothing
    returning id, email_state, push_state
  )
  select count(*)::integer,
         array_agg(jsonb_build_object('notification_id', m.id))
           filter (where m.email_state = 'queued' or m.push_state = 'queued')
    into v_count, v_msgs
    from made as m;

  if coalesce(array_length(v_msgs, 1), 0) > 0 then
    -- A missing queue (not set up) never stops the job; the minute kick
    -- sends whatever is queued if the wake fails.
    begin
      perform pgmq.send_batch('notification_emails', v_msgs);
      perform private.post_email_function();
    exception when others then
      raise warning '[send_nudges] queue: % (sqlstate %)', sqlerrm, sqlstate;
    end;
  end if;
  return v_count;
end;
$$;

-- The nudges, once a day (pg_cron notify-nudges, 19:00 Nairobi). One
-- statement: this month's learners (each part off its own index), the gates
-- (nudged or told today, backoff, 4 in 7), every kind that applies as a row
-- with its priority, the switches, then the first row per learner. Returns
-- how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notify-nudges), tests
create or replace function private.notify_nudges(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.nairobi_day(p_now);
  v_day_start timestamptz := (private.nairobi_day(p_now)::timestamp at time zone 'Africa/Nairobi');
  v_week date := private.points_week(p_now);
  v_sunday boolean := extract(isodow from private.nairobi_day(p_now)) = 7;
  v_nudges text[] := private.nudge_kinds();
  -- Anything that counts as "told today": the follow-ups, the nudges and
  -- the pass notices.
  v_gate text[] := private.nudge_kinds() || private.follow_up_kinds()
                   || array['pass_ending_soon', 'pass_ended'];
  v_price integer;
  v_list integer;
  v_offer_ends timestamptz;
  v_rows jsonb;
begin
  perform private.refresh_board_standings(p_now);

  select pp.price_kes, pp.list_price_kes, pp.offer_ends_at
    into v_price, v_list, v_offer_ends
    from private.pass_prices() as pp
   where pp.code = 'learner_pass';

  with cand as (
    -- Who might be in their month, each part off its own index.
    select ts.user_id from public.learner_track_summary as ts
     where ts.school_id is null and ts.last_active_at >= p_now - interval '45 days'
    union
    select ts.user_id from public.learner_track_summary as ts
     where ts.school_id is not null and ts.last_active_at >= p_now - interval '45 days'
    union
    select p.id from public.profiles as p
     where p.onboarded_at >= p_now - interval '45 days'
    union
    select s.user_id from public.learner_subscriptions as s
     where s.ends_at >= p_now - interval '14 days' and s.status = 'active'
    union
    select ts.user_id from public.learner_track_summary as ts
     where ts.test_date >= v_today - 10
  ), learner as (
    select c.user_id, p.onboarded_at,
           act.last_active,
           best.levels_done, best.levels_total, best.readiness,
           own.test_date, own.test_result, own.test_result_day,
           st.days as streak, st.last_day as streak_last, st.freezes,
           (v_today - st.last_day - 1) as missed,
           exists (select 1 from public.learner_subscriptions as s
                    where s.user_id = c.user_id and s.status = 'active'
                      and s.starts_at <= p_now and s.ends_at > p_now) as running,
           exists (select 1 from public.learner_subscriptions as s
                    where s.user_id = c.user_id and s.status = 'active'
                      and s.ends_at <= p_now and s.ends_at > p_now - interval '14 days') as ended_lately
      from cand as c
      join public.profiles as p on p.id = c.user_id and p.onboarded_at is not null
      left join public.learner_track_summary as own on own.user_id = c.user_id and own.school_id is null
      cross join lateral (
        select max(t.last_active_at) as last_active
          from public.learner_track_summary as t where t.user_id = c.user_id
      ) as act
      left join lateral (
        select t.levels_done, t.levels_total, t.readiness
          from public.learner_track_summary as t where t.user_id = c.user_id
         order by t.readiness desc, t.levels_done desc limit 1
      ) as best on true
      left join lateral (
        -- The streak: the phone's when it is as new (it knows the freezes),
        -- else the server's; the track that practised last.
        select case when t.blob_streak_last_day >= coalesce(t.streak_last_day, t.blob_streak_last_day)
                    then t.blob_streak_days else t.streak_days end as days,
               greatest(t.streak_last_day, t.blob_streak_last_day) as last_day,
               case when t.blob_streak_last_day >= coalesce(t.streak_last_day, t.blob_streak_last_day)
                    then coalesce(t.blob_streak_freezes, 0) else 0 end as freezes
          from public.learner_track_summary as t
         where t.user_id = c.user_id
           and greatest(t.streak_last_day, t.blob_streak_last_day) is not null
         order by greatest(t.streak_last_day, t.blob_streak_last_day) desc,
                  greatest(t.streak_days, coalesce(t.blob_streak_days, 0)) desc
         limit 1
      ) as st on true
     where not exists (select 1 from public.user_roles as r
                        where r.user_id = c.user_id and r.role in ('driverush_su', 'driverush_admin'))
       and not exists (select 1 from public.school_members as m where m.user_id = c.user_id)
  ), l as (
    select x.*,
           coalesce(x.last_active >= v_day_start, false) as today,
           coalesce(x.last_active >= p_now - interval '7 days', false) as warm,
           -- The month (owner, 2026-12-12): not passed, and joined lately,
           -- or a pass running or just ended, or a test ahead; a test date
           -- more than three days gone with no result closes it.
           (x.test_result is distinct from 'passed'
            and not (x.test_date is not null and x.test_date < v_today - 3 and x.test_result is null)
            and (x.onboarded_at >= p_now - interval '45 days' or x.running or x.ended_lately
                 or x.test_date >= v_today)) as in_window
      from learner as x
  ), sent as (
    -- What each of them was sent lately, by kind: the gates and the
    -- once-only rules read this, never the table again per row.
    select n.recipient_id as user_id, n.kind, max(n.created_at) as last_at, count(*)::integer as n
      from l
      join public.notifications as n
        on n.recipient_id = l.user_id and n.created_at >= p_now - interval '60 days'
     where n.kind = any (v_gate) or n.kind = 'free_road_done'
     group by n.recipient_id, n.kind
  ), gate as (
    select l.user_id,
           bool_or(s.kind = any (v_gate) and s.last_at >= v_day_start) as told_today,
           coalesce(sum(s.n) filter (where s.kind = any (v_nudges) and s.last_at >= p_now - interval '7 days'), 0) as week_n,
           array_agg(s.kind) filter (where s.kind = any (v_nudges) and s.last_at >= v_day_start - interval '2 days') as lately
      from l
      left join sent as s on s.user_id = l.user_id
     group by l.user_id
  ), ignored as (
    -- Nudges since they last practised: three in a row unanswered and we
    -- stop until they practise (counted exactly, off the recipient index).
    select l.user_id, count(*)::integer as n
      from l
      join public.notifications as n
        on n.recipient_id = l.user_id
       and n.created_at > coalesce(l.last_active, l.onboarded_at)
       and n.created_at >= p_now - interval '45 days'
     where n.kind = any (v_nudges) and n.kind not in ('graduated', 'test_result_ask')
     group by l.user_id
  ), me as (
    select b.* from public.learner_board_standings as b
     where b.week_start = v_week and b.ranked_on = v_today
  ), cands as (
    -- Every kind that applies, as (user, kind, priority, params, path).

    -- They passed: thanks, and their link for a friend still learning. Once.
    select l.user_id, 'graduated'::text as kind, 0 as prio, '{}'::jsonb as params,
           '/account/invites?nudge=graduated'::text as path
      from l
     where l.test_result = 'passed' and l.test_result_day >= v_today - 7
       and not exists (select 1 from public.notifications as n
                        where n.recipient_id = l.user_id and n.kind = 'graduated')

    -- Three to ten days after the test date with no result: how did it go?
    union all
    select l.user_id, 'test_result_ask', 0, jsonb_build_object('starts', l.test_date),
           '/home?nudge=test_result_ask'
      from l
     where l.test_date between v_today - 10 and v_today - 3
       and (l.test_result is null or l.test_result_day < l.test_date)
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'test_result_ask'
                          and s.last_at >= (l.test_date::timestamp at time zone 'Africa/Nairobi'))

    -- Behind the pace to be ready by the test date (levels to 80% over the
    -- days left), or quiet two days with a test ahead.
    union all
    select l.user_id, 'test_pace', 1,
           jsonb_build_object('days', l.test_date - v_today, 'readiness', l.readiness,
                              'perDay', ceil((ceil(l.levels_total * 0.8) - l.levels_done)::numeric
                                             / (l.test_date - v_today))::integer),
           '/go/drive?nudge=test_pace'
      from l
     where l.in_window and not l.today
       and l.test_date between v_today + 2 and v_today + 60
       and l.readiness < 80 and l.levels_total > 0
       and ceil(l.levels_total * 0.8) - l.levels_done > 0
       and (ceil((ceil(l.levels_total * 0.8) - l.levels_done)::numeric / (l.test_date - v_today)) >= 2
            or l.last_active is null or l.last_active < p_now - interval '2 days')

    -- The pass ends tomorrow and levels are left on its track.
    union all
    select s.user_id, 'pass_last_day', 2,
           jsonb_build_object('left', ts.levels_total - ts.levels_done, 'ends', s.ends_at),
           '/go/drive?nudge=pass_last_day'
      from public.learner_subscriptions as s
      join l on l.user_id = s.user_id
      join public.learner_track_summary as ts on ts.track_id = s.track_id
     where s.status = 'active' and s.starts_at <= p_now
       and s.ends_at >= v_day_start + interval '1 day' and s.ends_at < v_day_start + interval '2 days'
       and l.in_window and not l.today
       and ts.levels_total > ts.levels_done
       and not exists (select 1 from public.learner_subscriptions as q
                        where q.track_id = s.track_id and q.status = 'active' and q.starts_at >= s.ends_at)

    -- The streak dies at midnight: practised yesterday, nothing today, no
    -- freeze left to cover it. Seven days or more outranks a rival.
    union all
    select l.user_id, 'streak_at_risk', case when l.streak >= 7 then 3 else 8 end,
           jsonb_build_object('days', l.streak), '/go/drive?nudge=streak_at_risk'
      from l
     where l.in_window and not l.today and l.streak >= 2 and l.missed = 0 and l.freezes = 0
       and not (l.streak + 1 in (7, 14, 30))

    -- A freeze covered a missed day; say how many are left.
    union all
    select l.user_id, 'streak_saved', case when l.streak >= 7 then 3 else 8 end,
           jsonb_build_object('days', l.streak, 'freezes', l.freezes - l.missed),
           '/go/drive?nudge=streak_saved'
      from l
     where l.in_window and not l.today and l.streak >= 2 and l.missed >= 1 and l.missed <= l.freezes

    -- One drive today makes 7, 14 or 30 days in a row.
    union all
    select l.user_id, 'streak_milestone_next', 7,
           jsonb_build_object('days', l.streak, 'target', l.streak + 1),
           '/go/drive?nudge=streak_milestone_next'
      from l
     where l.in_window and not l.today and l.missed = 0 and l.streak + 1 in (7, 14, 30)

    -- The streak (five days or more) died last night. Once a streak.
    union all
    select l.user_id, 'streak_lost', 10, jsonb_build_object('days', l.streak),
           '/go/drive?nudge=streak_lost'
      from l
     where l.in_window and not l.today and l.streak >= 5 and l.missed = l.freezes + 1
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'streak_lost'
                          and s.last_at >= (l.streak_last::timestamp at time zone 'Africa/Nairobi'))

    -- A classmate passed them on their school's week board.
    union all
    select l.user_id, 'overtaken_school', 4,
           jsonb_build_object('rival', '@' || private.shown_username(rp.username::text, rp.is_private),
                              'rank', b.rank, 'was', b.prev_rank, 'points', b.points, 'school', sc.name),
           '/go/drive?nudge=overtaken_school'
      from l
      join me as b on b.user_id = l.user_id and b.scope = 'school'
      join public.schools as sc on sc.id = b.school_key
      cross join lateral (
        select r.user_id from public.learner_board_standings as r
         where r.scope = 'school' and r.school_key = b.school_key and r.rank < b.rank
           and (r.prev_rank is null or r.prev_rank > b.prev_rank)
         order by r.rank desc limit 1
      ) as rv
      join public.profiles as rp on rp.id = rv.user_id
     where l.in_window and not l.today and b.prev_rank is not null and b.rank > b.prev_rank
       and rp.username is not null

    -- Someone passed them on Kenya's week board: the top hundred, or a fall
    -- of three places or more.
    union all
    select l.user_id, 'overtaken', 5,
           jsonb_build_object('rival', '@' || private.shown_username(rp.username::text, rp.is_private),
                              'rank', b.rank, 'was', b.prev_rank, 'points', b.points),
           '/go/drive?nudge=overtaken'
      from l
      join me as b on b.user_id = l.user_id and b.scope = 'kenya'
      cross join lateral (
        select r.user_id from public.learner_board_standings as r
         where r.scope = 'kenya' and r.school_key = b.school_key and r.rank < b.rank
           and (r.prev_rank is null or r.prev_rank > b.prev_rank)
         order by r.rank desc limit 1
      ) as rv
      join public.profiles as rp on rp.id = rv.user_id
     where l.in_window and not l.today and b.prev_rank is not null and b.rank > b.prev_rank
       and (b.prev_rank <= 100 or b.rank - b.prev_rank >= 3)
       and rp.username is not null

    -- Sunday: the board resets at midnight and two drives (2,000 points)
    -- reach the top 3, 10 or 50.
    union all
    select l.user_id, 'week_ending', 6,
           jsonb_build_object('rank', b.rank, 'target', band.b, 'gap', band.gap),
           '/go/drive?nudge=week_ending'
      from l
      join me as b on b.user_id = l.user_id and b.scope = 'kenya'
      cross join lateral (
        select t.b, (t.pts - b.points + 1) as gap
          from (select x.b,
                       (select r.points from public.learner_board_standings as r
                         where r.scope = 'kenya' and r.school_key = b.school_key and r.rank <= x.b
                         order by r.rank desc limit 1) as pts
                  from unnest(array[3, 10, 50]) as x(b)
                 where b.rank > x.b) as t
         where t.pts is not null and t.pts - b.points + 1 <= 2000
         order by t.b limit 1
      ) as band
     where v_sunday and l.in_window and not l.today

    -- One clean drive (1,000 points) from the next place up, and practised
    -- lately: redo a level for the difference.
    union all
    select l.user_id, 'so_close', 11,
           jsonb_build_object('rank', b.rank, 'target', up.rank, 'gap', up.points - b.points),
           '/go/redo?nudge=so_close'
      from l
      join me as b on b.user_id = l.user_id and b.scope = 'kenya'
      cross join lateral (
        select r.rank, r.points from public.learner_board_standings as r
         where r.scope = 'kenya' and r.school_key = b.school_key and r.rank < b.rank
         order by r.rank desc limit 1
      ) as up
     where l.in_window and not l.today and l.last_active >= p_now - interval '3 days'
       and up.points - b.points between 1 and 1000

    -- The su's offer ends within two days: to those the app would offer it
    -- (the free road done, or a pass that ended), never with a pass running.
    union all
    select l.user_id, 'offer_ending', 9,
           jsonb_build_object('price', v_price, 'list', v_list, 'ends', v_offer_ends),
           '/pass?nudge=offer_ending'
      from l
     where v_price < v_list and v_offer_ends > p_now and v_offer_ends <= p_now + interval '2 days'
       and l.in_window and not l.today and not l.running
       and (l.ended_lately
            or exists (select 1 from public.notifications as n
                        where n.recipient_id = l.user_id and n.kind = 'free_road_done'))
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'offer_ending'
                          and s.last_at >= p_now - interval '5 days')

    -- No test date yet: ask for one (twice at most, ten days apart).
    union all
    select l.user_id, 'ready_set_date', 12, jsonb_build_object('readiness', l.readiness),
           '/home?nudge=ready_set_date'
      from l
     where l.in_window and not l.today and l.warm and l.test_date is null
       and l.onboarded_at <= p_now - interval '3 days'
       and coalesce((select s.n from sent as s where s.user_id = l.user_id and s.kind = 'ready_set_date'), 0) < 2
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'ready_set_date'
                          and s.last_at >= p_now - interval '10 days')

    -- A pass running and four quiet days: they paid for these. Weekly.
    union all
    select l.user_id, 'pass_idle', 13,
           jsonb_build_object('ends', (select max(s.ends_at) from public.learner_subscriptions as s
                                        where s.user_id = l.user_id and s.status = 'active'
                                          and s.starts_at <= p_now and s.ends_at > p_now)),
           '/go/drive?nudge=pass_idle'
      from l
     where l.in_window and l.running and l.last_active < p_now - interval '4 days'
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'pass_idle'
                          and s.last_at >= p_now - interval '7 days')
  ), phones as (
    -- The learners with a phone that takes pushes (push_subscriptions).
    select distinct ps.user_id
      from public.push_subscriptions as ps
     where ps.failures < 3 and ps.user_id in (select c.user_id from cands as c)
  ), switched as (
    -- Each kind's switch for them (everywhere, else the kind's default).
    -- Push (owner, 2026-12-12): only to a phone that allowed it, read once
    -- per learner (phones), and then instead of the email.
    select c.*, coalesce(pg.in_app, k.default_in_app) as in_app,
           coalesce(pg.email, k.default_email) as email,
           coalesce(pg.push, k.default_push) and ph.user_id is not null as push
      from cands as c
      join public.notification_kinds as k on k.key = c.kind and k.retired_at is null
      left join public.notification_preferences as pg
        on pg.user_id = c.user_id and pg.kind = c.kind and pg.school_id is null
      left join phones as ph on ph.user_id = c.user_id
  ), pick as (
    select distinct on (c.user_id) c.user_id, c.kind, c.params, c.path, c.in_app, c.email, c.push
      from switched as c
      join gate as g on g.user_id = c.user_id
      left join ignored as i on i.user_id = c.user_id
     where (c.in_app or c.email or c.push)
       and not coalesce(g.told_today, false)
       -- Backoff: the window's closing words always go; the rest stop after
       -- three unanswered in a row, and at four in seven days.
       and (c.kind in ('graduated', 'test_result_ask')
            or (coalesce(i.n, 0) < 3 and g.week_n < 4))
     -- Variety: a kind sent in the last three days goes behind every other.
     order by c.user_id,
              c.prio + case when c.kind = any (coalesce(g.lately, '{}')) then 100 else 0 end,
              c.kind
  )
  select jsonb_agg(jsonb_build_object(
           'user_id', p.user_id, 'kind', p.kind,
           -- v: which wording, from the learner and the day.
           'params', jsonb_strip_nulls(p.params)
                     || jsonb_build_object('v', abs(hashtext(p.user_id::text || v_today::text)) % 4),
           'path', p.path, 'in_app', p.in_app, 'email', p.email, 'push', p.push))
    into v_rows
    from pick as p;

  return private.send_nudges(v_today, v_rows);
end;
$$;

-- Monday morning (rides pg_cron notify-weekly, 08:00 Nairobi): where each
-- learner finished last week, and a fresh, empty board. For learners in
-- their month who practised in the last three weeks; one rank() over last
-- week's points. Counts as the day's nudge. Returns how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.notify_weekly, tests
create or replace function private.notify_week_recap(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.nairobi_day(p_now);
  v_day_start timestamptz := (private.nairobi_day(p_now)::timestamp at time zone 'Africa/Nairobi');
  v_last_week date := private.points_week(p_now) - 7;
  v_gate text[] := private.nudge_kinds() || private.follow_up_kinds()
                   || array['pass_ending_soon', 'pass_ended'];
  v_rows jsonb;
begin
  with last_week as (
    select w.user_id, w.total_gain as points,
           (rank() over (order by w.total_gain desc))::integer as rank
      from public.learner_points_week as w
     where w.week_start = v_last_week and w.total_gain > 0
       and exists (select 1 from public.profiles as pr
                    where pr.id = w.user_id and pr.onboarded_at is not null)
       and not exists (select 1 from public.user_roles as r
                        where r.user_id = w.user_id and r.role in ('driverush_su', 'driverush_admin'))
  ), who as (
    select ts.user_id
      from public.learner_track_summary as ts
     where ts.school_id is null and ts.last_active_at >= p_now - interval '21 days'
    union
    select ts.user_id
      from public.learner_track_summary as ts
     where ts.school_id is not null and ts.last_active_at >= p_now - interval '21 days'
  ), picked as (
    select w.user_id, lw.rank, lw.points,
           coalesce(pg.in_app, k.default_in_app) as in_app,
           coalesce(pg.email, k.default_email) as email
      from who as w
      join public.profiles as p on p.id = w.user_id and p.onboarded_at is not null
      join public.notification_kinds as k on k.key = 'week_recap' and k.retired_at is null
      left join public.notification_preferences as pg
        on pg.user_id = w.user_id and pg.kind = 'week_recap' and pg.school_id is null
      left join last_week as lw on lw.user_id = w.user_id
      left join public.learner_track_summary as own on own.user_id = w.user_id and own.school_id is null
     where own.test_result is distinct from 'passed'
       and not exists (select 1 from public.user_roles as r
                        where r.user_id = w.user_id and r.role in ('driverush_su', 'driverush_admin'))
       and not exists (select 1 from public.school_members as m where m.user_id = w.user_id)
       and not exists (select 1 from public.notifications as n
                        where n.recipient_id = w.user_id and n.created_at >= v_day_start
                          and n.kind = any (v_gate))
  )
  select jsonb_agg(jsonb_build_object(
           'user_id', r.user_id, 'kind', 'week_recap',
           'params', jsonb_strip_nulls(jsonb_build_object(
             'rank', r.rank, 'points', r.points,
             'v', abs(hashtext(r.user_id::text || v_today::text)) % 4)),
           'path', '/go/drive?nudge=week_recap', 'in_app', r.in_app, 'email', r.email))
    into v_rows
    from picked as r;

  return private.send_nudges(v_today, v_rows);
end;
$$;

revoke all on function private.nudge_kinds() from public;
revoke all on function private.refresh_board_standings(timestamptz) from public;
revoke all on function private.send_nudges(date, jsonb) from public;
revoke all on function private.notify_nudges(timestamptz) from public;
revoke all on function private.notify_week_recap(timestamptz) from public;
grant execute on function private.nudge_kinds() to service_role;
grant execute on function private.refresh_board_standings(timestamptz) to service_role;
grant execute on function private.send_nudges(date, jsonb) to service_role;
grant execute on function private.notify_nudges(timestamptz) to service_role;
grant execute on function private.notify_week_recap(timestamptz) to service_role;

comment on function private.nudge_kinds() is 'The nudge kinds, for the one-a-day gate and the backoff.';
comment on function private.refresh_board_standings(timestamptz) is
  'Where every learner on this week''s boards stands now and at the last run (Kenya, their school).';
comment on function private.send_nudges(date, jsonb) is
  'Writes the day''s nudges at once, one per learner, and queues their emails in one batch.';
comment on function private.notify_nudges(timestamptz) is
  'The nudges, once a day: the most useful one per learner in their month before the test.';
comment on function private.notify_week_recap(timestamptz) is
  'Monday: where each learner finished last week, and a fresh board.';
