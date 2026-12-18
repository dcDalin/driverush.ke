-- ===================================================
-- FUNCTIONS: what DriveRush staff see of learning (owner, 2026-11-30)
-- ===================================================
-- Every learner named (with or without a school), one learner in full, and
-- the numbers DriveRush, schools and investors ask about: who is active,
-- growth, the course funnel, outcomes, retention, school by school. Staff
-- only (`private.is_staff`: a password or Google session), read-only.

-- One track's figures, as the student and learner pages show them.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.admin_learner_detail
create or replace function private.track_figures(p_track_id uuid, p_own_track_id uuid, p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'levels_done', coalesce(s.levels_done, 0),
    'levels_total', coalesce(s.levels_total, (select count(*) from public.catalog_levels
                                               where course_id = 'board' and retired_at is null and kind <> 'mock')),
    'readiness', coalesce(s.readiness, 0),
    'ready', coalesce(s.readiness, 0) >= (select ready_readiness from private.progress_limits()),
    'next_level_title', (select title from public.catalog_levels where id = s.next_level_id),
    'stuck_level_title', (select title from public.catalog_levels where id = s.stuck_level_id),
    'stuck_since', s.stuck_since,
    'signs_mastered', coalesce(os.signs_mastered, 0),
    'streak_days', coalesce(private.live_streak(s.streak_days, s.streak_last_day, p_now), 0),
    'best_streak', coalesce(s.best_streak, 0),
    'practice_days', coalesce(s.practice_days, 0),
    'last_active_at', s.last_active_at,
    'total_seconds', coalesce(s.total_seconds, 0),
    'attempts', coalesce(s.attempts, 0),
    'mock_count', coalesce(s.mock_count, 0),
    'mock_best_clean', s.mock_best_clean,
    'mock_best_total', s.mock_best_total,
    'test_date', os.test_date,
    'test_result', os.test_result,
    'theory_done', coalesce(os.theory_done, 0),
    'theory_total', coalesce(os.theory_total, (select count(*) from public.catalog_levels
                                                where course_id = 'theory' and kind = 'lesson' and retired_at is null)),
    'theory_score', os.theory_score,
    'skills_strong', coalesce(os.skills_strong, 0),
    'skills_total', coalesce(os.skills_total, (select count(*) from public.catalog_skills where retired_at is null)),
    'road_tests_passed', coalesce(os.road_tests_passed, 0),
    'road_tests_total', coalesce(os.road_tests_total, (select count(*) from public.catalog_levels
                                                        where kind = 'road_test' and retired_at is null)),
    -- Practice on the trainers, from the own track (owner, 2026-12-13).
    'signs_graded', coalesce(os.signs_graded, 0),
    'sign_seconds', coalesce(os.sign_seconds, 0),
    'drill_answered', coalesce(os.drill_answered, 0),
    'drill_seconds', coalesce(os.drill_seconds, 0)
  )
  from (select 1) as one
  left join public.learner_track_summary as s on s.track_id = p_track_id
  left join public.learner_track_summary as os on os.track_id = p_own_track_id;
$$;

-- A page of learners: searched by name or email, filtered by school (one,
-- any, none), activity and paying, sorted, with the total.
--   p_scope:    any, school (enrolled somewhere), none (no school)
--   p_activity: any, active (practised this week), inactive, never
--   p_paid:     any, yes (a pass runs), no
--   p_sort:     recent, joined, readiness, time, name
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (private.is_staff)
-- Callers: the console's Learners page (session)
create or replace function private.admin_list_learners(
  p_search text default null,
  p_school uuid default null,
  p_scope text default 'any',
  p_activity text default 'any',
  p_paid text default 'any',
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  email text,
  full_name text,
  joined_at timestamptz,
  last_active_at timestamptz,
  readiness integer,
  levels_done integer,
  levels_total integer,
  total_seconds integer,
  streak_days integer,
  signs_mastered integer,
  schools text[],
  paying boolean,
  ready boolean,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_pattern text;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_scope, 'any') not in ('any', 'school', 'none')
     or coalesce(p_activity, 'any') not in ('any', 'active', 'inactive', 'never')
     or coalesce(p_paid, 'any') not in ('any', 'yes', 'no')
     or coalesce(p_sort, 'recent') not in ('recent', 'joined', 'readiness', 'time', 'name') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_pattern := case when nullif(btrim(p_search), '') is null then null
                    else '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;

  -- Filtered, sorted and counted on cheap columns (the own track's summary
  -- and one pass over every track's summary); the costly figures (schools,
  -- streak, signs) are read for the page's rows only. The count stops at
  -- 10,000 (`total_count` 10001 means "more than 10,000").
  return query
  with tracks as (
    select s.user_id, max(s.last_active_at) as last_active_at,
           max(s.readiness)::integer as readiness, max(s.levels_done) as levels_done
      from public.learner_track_summary as s
     group by s.user_id
  ), matched as (
    select p.id, p.email::text as email, p.full_name, u.created_at as joined_at, own.id as own_track,
           t.last_active_at, coalesce(t.readiness, 0) as readiness, coalesce(t.levels_done, 0) as levels_done,
           coalesce(os.total_seconds, 0) as total_seconds
      from public.profiles as p
      join auth.users as u on u.id = p.id
      join public.learner_tracks as own on own.user_id = p.id and own.school_id is null
      left join public.learner_track_summary as os on os.track_id = own.id
      left join tracks as t on t.user_id = p.id
     where (v_pattern is null or p.email::text ilike v_pattern or p.full_name ilike v_pattern)
       -- Staff and school owners or admins are not learners, unless they practise.
       and (os.last_active_at is not null
            or not (exists (select 1 from public.user_roles as r
                             where r.user_id = p.id and r.role in ('driverush_admin', 'driverush_su'))
                    or exists (select 1 from public.school_members as m where m.user_id = p.id)))
       and (p_school is null
            or exists (select 1 from public.school_student_links as l
                        where l.user_id = p.id and l.status = 'active' and l.school_id = p_school))
       and case coalesce(p_scope, 'any')
             when 'school' then exists (select 1 from public.school_student_links as l
                                         where l.user_id = p.id and l.status = 'active')
             when 'none' then not exists (select 1 from public.school_student_links as l
                                           where l.user_id = p.id and l.status = 'active')
             else true end
       and case coalesce(p_activity, 'any')
             when 'active' then t.last_active_at >= v_now - interval '7 days'
             when 'inactive' then t.last_active_at < v_now - interval '7 days'
             when 'never' then t.last_active_at is null
             else true end
       and case coalesce(p_paid, 'any')
             when 'any' then true
             else exists (select 1 from public.learner_tracks as tr
                           where tr.user_id = p.id and private.track_running(tr.id)) = (p_paid = 'yes') end
  ), counted as (
    select count(*) as n from (select 1 from matched limit 10001) as c
  ), page as (
    select m.* from matched as m
     order by
       case when coalesce(p_sort, 'recent') = 'recent' then m.last_active_at end desc nulls last,
       case when p_sort = 'joined' then m.joined_at end desc,
       case when p_sort = 'readiness' then m.readiness end desc,
       case when p_sort = 'time' then m.total_seconds end desc,
       case when p_sort = 'name' then lower(coalesce(m.full_name, m.email)) end,
       m.joined_at desc, m.id
     limit least(greatest(coalesce(p_limit, 25), 1), 200)
     offset greatest(coalesce(p_offset, 0), 0)
  )
  select g.id, g.email, g.full_name, g.joined_at, g.last_active_at, g.readiness, g.levels_done,
         (select count(*)::integer from public.catalog_levels where course_id = 'board' and retired_at is null and kind <> 'mock'),
         g.total_seconds,
         coalesce(private.live_streak(os.streak_days, os.streak_last_day, v_now), 0),
         coalesce(os.signs_mastered, 0),
         coalesce((select array_agg(sc.name order by sc.name)
                     from public.school_student_links as l join public.schools as sc on sc.id = l.school_id
                    where l.user_id = g.id and l.status = 'active'), '{}'),
         exists (select 1 from public.learner_tracks as tr where tr.user_id = g.id and private.track_running(tr.id)),
         g.readiness >= (select ready_readiness from private.progress_limits()),
         (select c.n from counted as c)
    from page as g
    left join public.learner_track_summary as os on os.track_id = g.own_track
   order by
     case when coalesce(p_sort, 'recent') = 'recent' then g.last_active_at end desc nulls last,
     case when p_sort = 'joined' then g.joined_at end desc,
     case when p_sort = 'readiness' then g.readiness end desc,
     case when p_sort = 'time' then g.total_seconds end desc,
     case when p_sort = 'name' then lower(coalesce(g.full_name, g.email)) end,
     g.joined_at desc, g.id;
end;
$$;

-- One learner in full: who, each track (their own and one per school paid
-- for) with its figures and detail, and their payments.
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (private.is_staff)
-- Callers: the console's learner page (session)
create or replace function private.admin_learner_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_own uuid;
  v_result jsonb;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select id into v_own from public.learner_tracks where user_id = p_user_id and school_id is null;
  if v_own is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'learner', (select jsonb_build_object('user_id', p.id, 'email', p.email, 'full_name', p.full_name,
                                          'username', p.username, 'is_private', p.is_private,
                                          'onboarded_at', p.onboarded_at,
                                          'joined_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at)
                  from public.profiles as p join auth.users as u on u.id = p.id where p.id = p_user_id),
    'chosen_track_id', private.chosen_track_id(p_user_id),
    'tracks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'track_id', t.id, 'school_id', t.school_id, 'school_name', sc.name,
               'pass_running', coalesce(private.track_running(t.id), false),
               'pass_ends_at', private.track_pass_ends_at(t.id),
               'joined_at', l.starts_at,
               'summary', private.track_figures(t.id, v_own),
               'detail', private.track_detail(t.id, v_own, l.starts_at))
             order by t.school_id nulls first, sc.name)
        from public.learner_tracks as t
        left join public.schools as sc on sc.id = t.school_id
        left join public.school_student_links as l
          on l.user_id = t.user_id and l.school_id = t.school_id and l.status = 'active'
       where t.user_id = p_user_id), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('id', py.id, 'amount_kes', py.amount_kes, 'status', py.status,
                                          'school_name', sc.name, 'created_at', py.created_at,
                                          'settled_at', py.settled_at)
             order by py.created_at desc)
        from public.payments as py left join public.schools as sc on sc.id = py.school_id
       where py.payer_user_id = p_user_id), '[]'::jsonb),
    -- The free passes they took up (owner, 2026-12-18): a tester's tag.
    'free_passes', coalesce((
      select jsonb_agg(jsonb_build_object('invite_id', i.id, 'months', i.months, 'note', i.note,
                                          'sent_at', i.created_at, 'accepted_at', i.closed_at)
             order by i.closed_at desc)
        from public.free_pass_invites as i
       where i.accepted_by = p_user_id and i.status = 'accepted'), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- The learning numbers for a period (the last p_days days) and the one
-- before it, for trends. Definitions are in docs/progress.md.
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (private.is_staff)
-- Callers: the console's Insights page and overview (session)
create or replace function private.admin_learning_metrics(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  v_now timestamptz := now();
  v_today date := private.nairobi_day(now());
  v_from timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
  v_prev timestamptz := now() - make_interval(days => 2 * least(greatest(coalesce(p_days, 30), 1), 365));
  v_result jsonb;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with activity as (
    select distinct d.user_id, d.day from public.learner_daily_activity as d where d.day > v_today - 2 * v_days - 7
  ),
  users as (
    select u.id, u.created_at from auth.users as u
     where exists (select 1 from public.learner_tracks as t where t.user_id = u.id and t.school_id is null)
  ),
  paid as (
    select py.payer_user_id as user_id, min(py.settled_at) as first_paid
      from public.payments as py where py.status = 'succeeded' and py.payer_user_id is not null
     group by py.payer_user_id
  ),
  walls as (
    select e.user_id, min(e.occurred_at) as first_seen
      from public.learner_events as e
     where e.kind = 'paywall_seen' and e.occurred_at >= v_from
     group by e.user_id
  ),
  signups as (select * from users where created_at >= v_from),
  prev_signups as (select * from users where created_at >= v_prev and created_at < v_from)
  select jsonb_build_object(
    'days', v_days,
    'activity', jsonb_build_object(
      'today', (select count(distinct user_id) from activity where day = v_today),
      'week', (select count(distinct user_id) from activity where day > v_today - 7),
      'month', (select count(distinct user_id) from activity where day > v_today - 30),
      'period', (select count(distinct user_id) from activity where day > v_today - v_days),
      'previous', (select count(distinct user_id) from activity where day > v_today - 2 * v_days and day <= v_today - v_days),
      'minutes_per_active_week', (select coalesce(round(sum(d.board_seconds + d.sign_seconds) / 60.0
                                    / nullif((select count(distinct user_id) from activity where day > v_today - 7), 0)), 0)
                                    from public.learner_daily_activity as d where d.day > v_today - 7)
    ),
    'growth', jsonb_build_object(
      'signups', (select count(*) from signups),
      'previous', (select count(*) from prev_signups),
      'learners', (select count(*) from users),
      -- Of sign-ups at least a week old: finished 5 levels in their first
      -- week (the course opens with reading levels; the first graded drive
      -- comes later).
      'activated', (select count(*) from signups as s
                     where s.created_at <= v_now - interval '7 days'
                       and (select count(distinct lp.level_id) from public.learner_level_progress as lp
                             where lp.user_id = s.id and lp.status = 'completed'
                               and lp.first_completed_at <= s.created_at + interval '7 days') >= 5),
      'activation_base', (select count(*) from signups where created_at <= v_now - interval '7 days'),
      'paid_30d', (select count(*) from signups as s join paid on paid.user_id = s.id
                    where paid.first_paid <= s.created_at + interval '30 days'),
      'paying_now', (select count(distinct t.user_id) from public.learner_tracks as t where private.track_running(t.id)),
      'paywall_seen', (select count(*) from walls),
      'paywall_paid_7d', (select count(*) from walls as w
                           where exists (select 1 from public.payments as py
                                          where py.payer_user_id = w.user_id and py.status = 'succeeded'
                                            and py.settled_at between w.first_seen and w.first_seen + interval '7 days'))
    ),
    'funnel', coalesce((
      select jsonb_agg(jsonb_build_object('level_id', l.id, 'n', l.n, 'title', l.title, 'kind', l.kind,
               'learners', (select count(distinct x.user_id) from (
                  select lp.user_id from public.learner_level_progress as lp
                   where lp.level_id = l.id and lp.status = 'completed'
                  union
                  select tp.user_id from public.learner_task_progress as tp
                   where l.kind = 'drive' and tp.challenge_id = l.challenge_id and tp.best_stars > 0) as x))
             order by l.position)
        from public.catalog_levels as l
       where l.course_id = 'board' and l.retired_at is null and l.kind <> 'mock'), '[]'::jsonb),
    -- Theory: learners who finished each lesson, in course order, and the
    -- questions most often missed the first time (at least 5 answers), to
    -- show which blocks need rewriting.
    'theory_funnel', coalesce((
      select jsonb_agg(jsonb_build_object('level_id', l.id, 'n', l.n, 'title', l.title,
               'learners', (select count(distinct lp.user_id) from public.learner_level_progress as lp
                             where lp.level_id = l.id and lp.status = 'completed'))
             order by l.position)
        from public.catalog_levels as l
       where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null), '[]'::jsonb),
    'theory_hardest', coalesce((
      select jsonb_agg(x order by (x ->> 'first_score')::numeric, x ->> 'level_id', x ->> 'block_id')
        from (select jsonb_build_object('level_id', b.level_id, 'block_id', b.id, 'type', b.type,
                       'lesson_title', l.title, 'answers', count(*),
                       'first_score', round(avg(bp.first_score)),
                       'revealed', sum(bp.revealed)) as x
                from public.catalog_blocks as b
                join public.catalog_levels as l on l.id = b.level_id
                join public.learner_block_progress as bp on bp.level_id = b.level_id and bp.block_id = b.id
               where b.scored and b.retired_at is null and bp.first_score is not null
               group by b.level_id, b.id, b.type, l.title
              having count(*) >= 5
               order by avg(bp.first_score) limit 10) as h), '[]'::jsonb),
    'outcomes', jsonb_build_object(
      'mocks', (select count(*) from public.learner_mock_results where occurred_at >= v_from),
      'mock_passes', (select count(*) from public.learner_mock_results where occurred_at >= v_from and passed),
      'ntsa_passed', (select count(*) from public.learner_track_summary where school_id is null and test_result = 'passed'),
      'ntsa_failed', (select count(*) from public.learner_track_summary where school_id is null and test_result = 'failed'),
      'ready_now', (select count(distinct user_id) from public.learner_track_summary
                     where readiness >= (select ready_readiness from private.progress_limits())),
      'median_days_to_ready', (select round((percentile_cont(0.5) within group (
                                  order by extract(epoch from ready_at - first_active_at) / 86400))::numeric, 1)
                                 from public.learner_track_summary
                                where ready_at is not null and first_active_at is not null and ready_at >= v_from)
    ),
    'retention', coalesce((
      select jsonb_agg(jsonb_build_object('week', c.week, 'size', c.size,
               'w1', c.w1, 'w2', c.w2, 'w3', c.w3, 'w4', c.w4) order by c.week)
        from (
          select date_trunc('week', u.created_at)::date as week, count(*) as size,
                 count(*) filter (where exists (select 1 from activity as a where a.user_id = u.id
                    and a.day >= date_trunc('week', u.created_at)::date + 7 and a.day < date_trunc('week', u.created_at)::date + 14)) as w1,
                 count(*) filter (where exists (select 1 from activity as a where a.user_id = u.id
                    and a.day >= date_trunc('week', u.created_at)::date + 14 and a.day < date_trunc('week', u.created_at)::date + 21)) as w2,
                 count(*) filter (where exists (select 1 from activity as a where a.user_id = u.id
                    and a.day >= date_trunc('week', u.created_at)::date + 21 and a.day < date_trunc('week', u.created_at)::date + 28)) as w3,
                 count(*) filter (where exists (select 1 from activity as a where a.user_id = u.id
                    and a.day >= date_trunc('week', u.created_at)::date + 28 and a.day < date_trunc('week', u.created_at)::date + 35)) as w4
            from users as u
           where u.created_at >= date_trunc('week', v_now) - interval '8 weeks'
           group by 1
        ) as c), '[]'::jsonb),
    'schools', coalesce((
      select jsonb_agg(x order by (x ->> 'enrolled')::integer desc, x ->> 'name')
        from (
          select jsonb_build_object('school_id', sc.id, 'name', sc.name, 'slug', sc.slug,
                   'enrolled', count(r.link_id) filter (where r.pass_running),
                   'active_week', count(r.link_id) filter (where r.pass_running and r.last_active_at >= v_now - interval '7 days'),
                   'avg_readiness', coalesce(round(avg(r.readiness) filter (where r.pass_running)), 0),
                   'ready', count(r.link_id) filter (where r.pass_running and r.ready),
                   -- How they came (owner, 2026-11-30): on their own with the
                   -- school's code, or invited by its people.
                   'self_joined', count(r.link_id) filter (where r.pass_running and r.source = 'school_code'),
                   'invited', count(r.link_id) filter (where r.pass_running and r.source <> 'school_code'),
                   'passes', (select count(*) from public.payments as py
                               where py.school_id = sc.id and py.status = 'succeeded' and py.settled_at >= v_from),
                   'revenue_kes', (select coalesce(sum(py.amount_kes), 0) from public.payments as py
                                    where py.school_id = sc.id and py.status = 'succeeded' and py.settled_at >= v_from)) as x
            from public.schools as sc
            left join lateral private.school_progress_rows(sc.id, null, v_now) as r on true
           where sc.status = 'active'
           group by sc.id, sc.name, sc.slug
        ) as s), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', g.day,
               'active', coalesce(st.active_learners, (select count(distinct user_id) from activity as a where a.day = g.day)),
               'signups', coalesce(st.signups, (select count(*) from users as u where private.nairobi_day(u.created_at) = g.day)),
               'minutes', coalesce(st.minutes, (select coalesce(round(sum(d.board_seconds + d.sign_seconds) / 60.0), 0)
                                                 from public.learner_daily_activity as d where d.day = g.day)))
             order by g.day)
        from (select (v_today - s)::date as day from generate_series(0, v_days - 1) as s) as g
        left join public.platform_daily_stats as st on st.day = g.day and g.day < v_today), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- The nightly job's progress part: refresh summaries a catalog change left
-- stale (a few thousand a night), prune raw events past their 180 days
-- (their totals stay), and write yesterday's platform numbers. Safe to run
-- twice.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (progress-nightly, private.setup_jobs), tests
create or replace function private.progress_nightly(p_now timestamptz default now(), p_batch integer default 5000)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (the private body checks)
-- Callers: the console's Learners page (session)
create or replace function public.admin_list_learners(
  p_search text default null,
  p_school uuid default null,
  p_scope text default 'any',
  p_activity text default 'any',
  p_paid text default 'any',
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  email text,
  full_name text,
  joined_at timestamptz,
  last_active_at timestamptz,
  readiness integer,
  levels_done integer,
  levels_total integer,
  total_seconds integer,
  streak_days integer,
  signs_mastered integer,
  schools text[],
  paying boolean,
  ready boolean,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_list_learners(p_search, p_school, p_scope, p_activity, p_paid, p_sort, p_limit, p_offset);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (the private body checks)
-- Callers: the console's learner page (session)
create or replace function public.admin_learner_detail(p_user_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_learner_detail(p_user_id);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (the private body checks)
-- Callers: the console's Insights page and overview (session)
create or replace function public.admin_learning_metrics(p_days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_learning_metrics(p_days);
$$;

revoke all on function private.track_figures(uuid, uuid, timestamptz) from public;
revoke all on function private.admin_list_learners(text, uuid, text, text, text, text, integer, integer) from public;
revoke all on function private.admin_learner_detail(uuid) from public;
revoke all on function private.admin_learning_metrics(integer) from public;
revoke all on function private.progress_nightly(timestamptz, integer) from public;
revoke all on function public.admin_list_learners(text, uuid, text, text, text, text, integer, integer) from public;
revoke all on function public.admin_learner_detail(uuid) from public;
revoke all on function public.admin_learning_metrics(integer) from public;
grant execute on function private.track_figures(uuid, uuid, timestamptz) to service_role;
grant execute on function private.progress_nightly(timestamptz, integer) to service_role;

comment on function private.track_figures(uuid, uuid, timestamptz) is
  'One track''s figures (readiness, time, streak, mocks; signs and test from the own track).';
comment on function private.admin_list_learners(text, uuid, text, text, text, text, integer, integer) is
  'Staff: a page of learners, searched, filtered (school, activity, paying), sorted (guarded).';
comment on function private.admin_learner_detail(uuid) is
  'Staff: one learner in full: tracks with figures and detail, payments, free passes taken up (guarded).';
comment on function private.admin_learning_metrics(integer) is
  'Staff: activity, growth, funnel, outcomes, retention and schools for a period (guarded).';
comment on function private.progress_nightly(timestamptz, integer) is
  'Nightly: refresh stale summaries, prune raw events past 180 days, snapshot yesterday''s numbers.';
comment on function public.admin_list_learners(text, uuid, text, text, text, text, integer, integer) is
  'Staff: a page of learners with their progress.';
comment on function public.admin_learner_detail(uuid) is
  'Staff: one learner in full.';
comment on function public.admin_learning_metrics(integer) is
  'Staff: the learning numbers for a period, with the period before.';
