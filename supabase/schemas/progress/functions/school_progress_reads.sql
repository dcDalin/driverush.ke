-- ===================================================
-- FUNCTIONS: what a school sees of its students' practice (owner, 2026-11-30)
-- ===================================================
-- Read from the progress tables, never the saved stores. The board figures
-- are the school's own track (its pass); signs and the NTSA test come from
-- the learner's own track, as the learner was told before paying. A school
-- never sees another school's track, which pass the learner is using, or
-- the learner's payments. The owner sees every branch, an admin only their
-- branches, DriveRush staff everything (read-only, in the console).

-- Every enrolled student of a school (they paid it; the pass may have
-- ended), with the figures the lists show. No guard: the callable functions
-- below check the caller first and filter by branch.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_student_progress, private.school_roster, private.school_class_overview, private.school_student_detail,
--          private.school_theory_overview, private.school_theory_lesson
create or replace function private.school_progress_rows(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_now timestamptz default now(),
  -- current, past or all (private.link_is_current): the lists read current.
  p_when text default 'all',
  -- One student only (their page), without reading the rest.
  p_link_id uuid default null
)
returns table (
  link_id uuid,
  branch_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  joined_at timestamptz,
  track_id uuid,
  own_track_id uuid,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  next_level_id text,
  next_level_title text,
  stuck_level_id text,
  stuck_level_title text,
  stuck_since timestamptz,
  signs_mastered integer,
  streak_days integer,
  best_streak integer,
  practice_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  attempts integer,
  mock_count integer,
  mock_best_clean integer,
  mock_best_total integer,
  ready boolean,
  test_date date,
  test_result text,
  source public.enrolment_source,
  added_by_name text,
  theory_done integer,
  theory_total integer,
  theory_score integer,
  skills_strong integer,
  skills_total integer,
  road_tests_passed integer,
  road_tests_total integer,
  school_enrolled_at timestamptz,
  school_enrolled_by_name text,
  branch_choice public.branch_choice,
  -- Practice on the trainers, from the own track (owner, 2026-12-13).
  signs_graded integer,
  sign_seconds integer,
  drill_answered integer,
  drill_seconds integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.branch_id, l.user_id, l.email, p.full_name, l.starts_at, t.id, own.id,
         private.track_pass_ends_at(t.id),
         coalesce(private.track_running(t.id), false),
         coalesce(s.levels_done, 0),
         coalesce(s.levels_total, (select count(*)::integer from public.catalog_levels
                                    where course_id = 'board' and retired_at is null and kind <> 'mock')),
         coalesce(s.readiness, 0)::integer,
         s.next_level_id, nl.title,
         s.stuck_level_id, sl.title, s.stuck_since,
         coalesce(os.signs_mastered, 0),
         coalesce(private.live_streak(s.streak_days, s.streak_last_day, p_now), 0),
         coalesce(s.best_streak, 0),
         coalesce(s.practice_days, 0),
         s.last_active_at,
         coalesce(s.total_seconds, 0),
         coalesce(s.attempts, 0),
         coalesce(s.mock_count, 0),
         s.mock_best_clean::integer, s.mock_best_total::integer,
         coalesce(s.readiness, 0) >= (select ready_readiness from private.progress_limits()),
         os.test_date, os.test_result,
         l.source,
         -- Who enrolled them (owner, 2026-11-30): a school's own person, by
         -- name or email; nobody for a learner who came on their own.
         case when l.added_by is not null
              then coalesce(nullif(btrim(ap.full_name), ''), au.email::text) end,
         -- Theory, from the own track (as signs).
         coalesce(os.theory_done, 0),
         coalesce(os.theory_total, (select count(*)::integer from public.catalog_levels
                                     where course_id = 'theory' and kind = 'lesson' and retired_at is null)),
         os.theory_score::integer,
         coalesce(os.skills_strong, 0),
         coalesce(os.skills_total, (select count(*)::integer from public.catalog_skills where retired_at is null)),
         coalesce(os.road_tests_passed, 0),
         coalesce(os.road_tests_total, (select count(*)::integer from public.catalog_levels
                                         where kind = 'road_test' and retired_at is null)),
         -- A learner who joined by themselves, since enrolled by the school
         -- as its own (owner, 2026-12-05), and by whom.
         l.school_enrolled_at,
         case when l.school_enrolled_by is not null
              then coalesce(nullif(btrim(ep.full_name), ''), eu.email::text) end,
         -- A self-joined learner's branch: picked or assigned (owner,
         -- 2026-12-05).
         l.branch_choice,
         coalesce(os.signs_graded, 0), coalesce(os.sign_seconds, 0),
         coalesce(os.drill_answered, 0), coalesce(os.drill_seconds, 0)
    from public.school_student_links as l
    left join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
    left join public.learner_tracks as own on own.user_id = l.user_id and own.school_id is null
    left join public.learner_track_summary as s on s.track_id = t.id
    left join public.learner_track_summary as os on os.track_id = own.id
    left join public.catalog_levels as nl on nl.id = s.next_level_id
    left join public.catalog_levels as sl on sl.id = s.stuck_level_id
    left join public.profiles as p on p.id = l.user_id
    left join public.profiles as ap on ap.id = l.added_by
    left join auth.users as au on au.id = l.added_by
    left join public.profiles as ep on ep.id = l.school_enrolled_by
    left join auth.users as eu on eu.id = l.school_enrolled_by
   where l.school_id = p_school_id
     and l.status = 'active'
     and (p_branch_id is null or l.branch_id = p_branch_id)
     and (p_link_id is null or l.id = p_link_id)
     -- Spelled out (not a call) so the planner uses the partial index
     -- school_student_links_current_active_idx; the same rule as
     -- private.link_is_current for an active link.
     and case coalesce(p_when, 'all')
           when 'current' then l.pass_ends_at > p_now - private.past_after()
           when 'past' then l.pass_ends_at <= p_now - private.past_after()
           else true
         end;
$$;

-- A learner's theory in full (their own track): each chapter's lessons
-- (finished or not, the lesson's score, when, its goes and their scores),
-- and their weakest skills.
-- Used inside the student and learner pages.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.track_detail, private.school_student_detail
create or replace function private.theory_detail(p_own_track_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with lessons as (
    select l.unit_id, l.position, jsonb_build_object(
             'id', l.id, 'title', l.title,
             'status', case when lp.status = 'completed' then 'done'
                            when lp.status is not null or exists (
                              select 1 from public.learner_block_progress as bp
                               where bp.track_id = p_own_track_id and bp.level_id = l.id) then 'started'
                            else 'todo' end,
             'done_at', lp.first_completed_at,
             'score', (select case when sum(b.weight) > 0 then round(sum(b.weight * case
                                when bp.best_hash = b.content_hash then bp.best_score else 0 end)
                                / sum(b.weight)) end
                         from public.catalog_blocks as b
                         left join public.learner_block_progress as bp
                           on bp.track_id = p_own_track_id and bp.level_id = b.level_id and bp.block_id = b.id
                        where b.level_id = l.id and b.scored and b.retired_at is null),
             -- Its goes (owner, 2026-12-03): begun, finished, and the
             -- finished ones' best, mean and first scores.
             'attempts', coalesce(x.attempts, 0),
             'finished_attempts', coalesce(x.finished_attempts, 0),
             'best_score', x.best_score,
             'average_score', x.average_score,
             'first_score', x.first_score
           ) as lesson
      from public.catalog_levels as l
      left join public.learner_level_progress as lp on lp.track_id = p_own_track_id and lp.level_id = l.id
      left join public.learner_lesson_progress as x on x.track_id = p_own_track_id and x.level_id = l.id
     where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null
  )
  select jsonb_build_object(
    'chapters', coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'title', u.title,
               'lessons', (select jsonb_agg(x.lesson order by x.position) from lessons as x where x.unit_id = u.id),
               -- The chapter's road test: passed (and when), or not yet.
               'road_test', (select jsonb_build_object(
                                'passed', lp.status = 'completed', 'passed_at', lp.first_completed_at)
                               from public.catalog_levels as rt
                               left join public.learner_level_progress as lp
                                 on lp.track_id = p_own_track_id and lp.level_id = rt.id
                              where rt.unit_id = u.id and rt.kind = 'road_test' and rt.retired_at is null
                              limit 1))
             order by u.position)
        from public.catalog_units as u
       where u.course_id = 'theory' and u.retired_at is null
         and exists (select 1 from lessons as x where x.unit_id = u.id)), '[]'::jsonb),
    'weak_skills', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.skill_id, 'title', c.title, 'box', k.box,
                                          'answers', k.answers, 'right_first', k.right_first)
             order by k.box, k.right_first::numeric / greatest(k.answers, 1), c.title)
        from (select * from public.learner_skill_progress
               where user_id = (select user_id from public.learner_tracks where id = p_own_track_id)
                 and answers > 0 and box < 2
               order by box, right_first::numeric / greatest(answers, 1) limit 5) as k
        join public.catalog_skills as c on c.id = k.skill_id), '[]'::jsonb)
  );
$$;

-- One track in full, for a student's page (the school's) or a learner's
-- (the console): levels by unit, the weakest tasks, mistakes by road rule,
-- mock tests, signs by category, and twelve weeks of practice. Levels done
-- before `p_joined_at` (or with no date: copied at joining) say so.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_student_detail, the console's learner page
create or replace function private.track_detail(p_track_id uuid, p_own_track_id uuid, p_joined_at timestamptz default null, p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with lv as (
    select l.unit_id, l.position, jsonb_build_object(
             'id', l.id, 'n', l.n, 'kind', l.kind, 'title', l.title,
             'status', case
               when l.kind = 'drive' and coalesce(t.best_stars, 0) > 0 then 'done'
               when l.kind <> 'drive' and lp.status = 'completed' then 'done'
               when lp.status is not null or coalesce(t.attempts, 0) > 0 then 'started'
               else 'todo' end,
             'stars', t.best_stars, 'score', t.best_score, 'attempts', coalesce(t.attempts, 0),
             'seconds', coalesce(lp.seconds, 0),
             'done_at', coalesce(lp.first_completed_at, t.first_passed_at),
             'before_joining', (lp.status = 'completed' or coalesce(t.best_stars, 0) > 0)
                               and (coalesce(lp.first_completed_at, t.first_passed_at) is null
                                    or coalesce(lp.first_completed_at, t.first_passed_at) < p_joined_at),
             'updated', lp.completed_revision is not null and lp.completed_revision < l.revision
           ) as level
      from public.catalog_levels as l
      left join public.learner_level_progress as lp on lp.track_id = p_track_id and lp.level_id = l.id
      left join public.learner_task_progress as t on t.track_id = p_track_id and t.challenge_id = l.challenge_id
     where l.course_id = 'board' and l.retired_at is null and l.kind <> 'mock'
  ),
  days as (
    select d.day, sum(d.board_seconds + d.sign_seconds + d.theory_seconds + d.drill_seconds)::integer as seconds
      from public.learner_daily_activity as d
     where d.day >= private.nairobi_day(p_now) - 83
       and (d.track_id = p_track_id
            or (d.track_id = p_own_track_id and p_track_id <> p_own_track_id
                and (d.sign_seconds > 0 or d.signs_graded > 0 or d.theory_seconds > 0
                     or d.drill_seconds > 0 or d.drill_answered > 0)))
     group by d.day
  )
  select jsonb_build_object(
    'units', coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'title', u.title,
               'levels', (select jsonb_agg(lv.level order by lv.position) from lv where lv.unit_id = u.id))
             order by u.position)
        from public.catalog_units as u
       where u.course_id = 'board' and u.retired_at is null
         and exists (select 1 from lv where lv.unit_id = u.id)), '[]'::jsonb),
    'weakest', coalesce((
      select jsonb_agg(x order by (x ->> 'fails')::integer desc, (x ->> 'stars')::integer)
        from (select jsonb_build_object('challenge_id', t.challenge_id, 'title', c.title,
                       'attempts', t.attempts, 'passes', t.passes, 'stars', t.best_stars,
                       'fails', t.attempts - t.passes, 'fails_since_pass', t.fails_since_pass) as x
                from public.learner_task_progress as t
                join public.catalog_challenges as c on c.id = t.challenge_id
               where t.track_id = p_track_id and t.attempts > t.passes
               order by t.attempts - t.passes desc, t.best_stars limit 5) as w), '[]'::jsonb),
    'faults', coalesce((
      select jsonb_agg(jsonb_build_object('rule', rule, 'count', n, 'serious', serious) order by n desc, rule)
        from (select rule, sum(count)::integer as n, sum(serious_count)::integer as serious
                from public.learner_rule_faults where track_id = p_track_id
               group by rule order by n desc, rule limit 8) as f), '[]'::jsonb),
    'mocks', coalesce((
      select jsonb_agg(jsonb_build_object('at', occurred_at, 'clean', clean, 'total', total, 'passed', passed)
                       order by occurred_at desc)
        from (select * from public.learner_mock_results where track_id = p_track_id
               order by occurred_at desc limit 10) as m), '[]'::jsonb),
    'signs', coalesce((
      select jsonb_agg(jsonb_build_object('category', category, 'total', total, 'mastered', mastered)
                       order by category)
        from (select c.category, count(*)::integer as total,
                     count(*) filter (where sp.mastered)::integer as mastered
                from public.catalog_signs as c
                left join public.learner_sign_progress as sp
                  on sp.sign_code = c.code
                 and sp.user_id = (select user_id from public.learner_tracks where id = p_track_id)
               where c.retired_at is null
               group by c.category) as g), '[]'::jsonb),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'minutes', round(seconds / 60.0)) order by day)
                        from days), '[]'::jsonb),
    'theory', private.theory_detail(p_own_track_id)
  );
$$;

-- The enrolled students the caller may see, with their figures: the
-- dashboard frame's list (every student, no paging).
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; every branch of the school)
-- Callers: school dashboard (session)
create or replace function private.school_student_progress(p_school_id uuid, p_branch_id uuid default null, p_when text default 'current')
returns table (
  link_id uuid,
  branch_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  starts_at timestamptz,
  track_id uuid,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  signs_mastered integer,
  streak_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  stuck boolean,
  ready boolean,
  test_date date,
  test_result text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select r.link_id, r.branch_id, r.user_id, r.email, r.full_name, r.joined_at, r.track_id,
         r.pass_ends_at, r.pass_running, r.levels_done, r.levels_total, r.readiness,
         r.signs_mastered, r.streak_days, r.last_active_at, r.total_seconds,
         r.stuck_level_id is not null and r.pass_running, r.ready, r.test_date, r.test_result
    from private.school_progress_rows(p_school_id, p_branch_id, now(), p_when) as r
   order by r.joined_at desc nulls last, r.link_id;
end;
$$;

-- One page of a school's students, searched, filtered and sorted, with the
-- total that matched.
--   p_filter: all, inactive (no practice for a week), stuck, ready,
--             ending (pass ends within a week), ended, self_joined (came
--             on their own with the school's code), invited (an owner or
--             admin added them, alone or with a class)
--   p_sort:   recent (last practised), readiness, name, time
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's Students page, its CSV download, the console's school Students tab (session)
create or replace function private.school_roster(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_search text default null,
  p_filter text default 'all',
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0,
  -- current (the default), past or all: private.link_is_current.
  p_when text default 'current'
)
returns table (
  link_id uuid,
  branch_id uuid,
  email extensions.citext,
  full_name text,
  joined_at timestamptz,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  next_level_title text,
  stuck_level_title text,
  signs_mastered integer,
  streak_days integer,
  practice_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  mock_best_clean integer,
  mock_best_total integer,
  ready boolean,
  test_date date,
  test_result text,
  source public.enrolment_source,
  added_by_name text,
  school_enrolled_at timestamptz,
  branch_choice public.branch_choice,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_now timestamptz := now();
  v_inactive interval := make_interval(days => (select inactive_days from private.progress_limits()));
  v_pattern text;
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_filter, 'all') not in ('all', 'inactive', 'stuck', 'ready', 'ending', 'ended', 'self_joined', 'invited')
     or coalesce(p_sort, 'recent') not in ('recent', 'readiness', 'name', 'time')
     or coalesce(p_when, 'current') not in ('current', 'past', 'all') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  -- Searched as text: % and _ in a name or address are themselves.
  v_pattern := case when nullif(btrim(p_search), '') is null then null
                    else '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;

  return query
  with rows as (
    select r.* from private.school_progress_rows(p_school_id, p_branch_id, v_now, coalesce(p_when, 'current')) as r
     where (v_pattern is null or r.email::text ilike v_pattern or coalesce(r.full_name, '') ilike v_pattern)
       and case coalesce(p_filter, 'all')
             when 'all' then true
             when 'inactive' then r.pass_running and (r.last_active_at is null or r.last_active_at < v_now - v_inactive)
             when 'stuck' then r.pass_running and r.stuck_level_id is not null
             when 'ready' then r.ready
             when 'ending' then r.pass_running and r.pass_ends_at < v_now + interval '7 days'
             when 'ended' then not r.pass_running
             when 'self_joined' then r.source = 'school_code'
             when 'invited' then r.source <> 'school_code'
           end
  )
  select r.link_id, r.branch_id, r.email, r.full_name, r.joined_at, r.pass_ends_at, r.pass_running,
         r.levels_done, r.levels_total, r.readiness, r.next_level_title, r.stuck_level_title,
         r.signs_mastered, r.streak_days, r.practice_days, r.last_active_at, r.total_seconds,
         r.mock_best_clean, r.mock_best_total, r.ready, r.test_date, r.test_result,
         r.source, r.added_by_name, r.school_enrolled_at, r.branch_choice,
         count(*) over ()
    from rows as r
   order by
     case when coalesce(p_sort, 'recent') = 'recent' then r.last_active_at end desc nulls last,
     case when p_sort = 'readiness' then r.readiness end desc,
     case when p_sort = 'time' then r.total_seconds end desc,
     case when p_sort = 'name' then lower(coalesce(r.full_name, r.email::text)) end,
     r.joined_at desc nulls last, r.link_id
   -- Up to the API's max_rows: the CSV reads a big school in pages of it.
   limit least(greatest(coalesce(p_limit, 25), 1), 1000)
   offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- One student's page: who, their pass with this school, the figures and the
-- track in full. Anything outside the caller's branches, or not enrolled,
-- is not_found (never "forbidden": nothing is told about other schools).
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; the link must be in a branch the caller sees)
-- Callers: the school's student page, the console's school Students tab (session)
create or replace function private.school_student_detail(p_school_id uuid, p_link_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_row record;
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select r.*, b.name as branch_name into v_row
    from private.school_progress_rows(p_school_id, p_link_id => p_link_id) as r
    join public.school_branches as b on b.id = r.branch_id;
  if v_row.link_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'student', jsonb_build_object(
      'link_id', v_row.link_id, 'email', v_row.email, 'full_name', v_row.full_name,
      -- Their username, however private (owner, 2026-12-04: a school sees
      -- who its students are).
      'username', (select p.username::text from public.profiles as p where p.id = v_row.user_id),
      'branch_id', v_row.branch_id, 'branch_name', v_row.branch_name,
      'joined_at', v_row.joined_at, 'pass_ends_at', v_row.pass_ends_at,
      'pass_running', v_row.pass_running,
      'source', v_row.source, 'added_by_name', v_row.added_by_name,
      'school_enrolled_at', v_row.school_enrolled_at,
      'school_enrolled_by_name', v_row.school_enrolled_by_name,
      'branch_choice', v_row.branch_choice),
    'summary', jsonb_build_object(
      'levels_done', v_row.levels_done, 'levels_total', v_row.levels_total,
      'readiness', v_row.readiness, 'ready', v_row.ready,
      'next_level_title', v_row.next_level_title,
      'stuck_level_title', case when v_row.pass_running then v_row.stuck_level_title end,
      'stuck_since', case when v_row.pass_running then v_row.stuck_since end,
      'signs_mastered', v_row.signs_mastered, 'streak_days', v_row.streak_days,
      'best_streak', v_row.best_streak, 'practice_days', v_row.practice_days,
      'last_active_at', v_row.last_active_at, 'total_seconds', v_row.total_seconds,
      'attempts', v_row.attempts, 'mock_count', v_row.mock_count,
      'mock_best_clean', v_row.mock_best_clean, 'mock_best_total', v_row.mock_best_total,
      'test_date', v_row.test_date, 'test_result', v_row.test_result,
      'theory_done', v_row.theory_done, 'theory_total', v_row.theory_total,
      'theory_score', v_row.theory_score, 'skills_strong', v_row.skills_strong,
      'skills_total', v_row.skills_total, 'road_tests_passed', v_row.road_tests_passed,
      'road_tests_total', v_row.road_tests_total,
      'signs_graded', v_row.signs_graded, 'sign_seconds', v_row.sign_seconds,
      'drill_answered', v_row.drill_answered, 'drill_seconds', v_row.drill_seconds)
  ) || case when v_row.track_id is null
            then jsonb_build_object('units', '[]'::jsonb, 'weakest', '[]'::jsonb, 'faults', '[]'::jsonb,
                                    'mocks', '[]'::jsonb, 'signs', '[]'::jsonb, 'days', '[]'::jsonb,
                                    'theory', private.theory_detail(v_row.own_track_id))
            else private.track_detail(v_row.track_id, v_row.own_track_id, v_row.joined_at) end;
end;
$$;

-- The class at a glance for the overview: this week against last, branch
-- by branch, where students are stuck, the commonest mistakes, minutes a
-- week for eight weeks, and up to 20 students who need attention.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's overview, the console's school page (session)
create or replace function private.school_class_overview(p_school_id uuid, p_branch_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_now timestamptz := now();
  v_today date := private.nairobi_day(now());
  v_inactive interval := make_interval(days => (select inactive_days from private.progress_limits()));
  v_result jsonb;
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with rows as (
    select r.* from private.school_progress_rows(p_school_id, p_branch_id, v_now, 'current') as r
  ),
  live as (select * from rows where pass_running),
  week as (
    select d.track_id, d.day, d.board_seconds + d.sign_seconds as seconds
      from public.learner_daily_activity as d
     where d.track_id in (select track_id from rows where track_id is not null)
       and d.day > v_today - 56
  )
  select jsonb_build_object(
    'enrolled', (select count(*) from live),
    'ended', (select count(*) from rows where not pass_running),
    'practised_week', (select count(distinct track_id) from week where day > v_today - 7),
    'practised_last_week', (select count(distinct track_id) from week where day > v_today - 14 and day <= v_today - 7),
    'minutes_week', (select coalesce(round(sum(seconds) / 60.0), 0) from week where day > v_today - 7),
    'minutes_last_week', (select coalesce(round(sum(seconds) / 60.0), 0) from week where day > v_today - 14 and day <= v_today - 7),
    'avg_readiness', (select coalesce(round(avg(readiness)), 0) from live),
    'ready', (select count(*) from live where ready),
    'stuck', (select count(*) from live where stuck_level_id is not null),
    'inactive', (select count(*) from live where last_active_at is null or last_active_at < v_now - v_inactive),
    'ending', (select count(*) from live where pass_ends_at < v_now + interval '7 days'),
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object('branch_id', b.id, 'name', b.name,
               'students', x.students, 'avg_readiness', x.avg_readiness, 'practised_week', x.practised)
             order by b.name)
        from (select r.branch_id, count(*) as students, round(avg(r.readiness)) as avg_readiness,
                     count(*) filter (where r.last_active_at >= v_now - interval '7 days') as practised
                from live as r group by r.branch_id) as x
        join public.school_branches as b on b.id = x.branch_id), '[]'::jsonb),
    'stuck_levels', coalesce((
      select jsonb_agg(jsonb_build_object('title', title, 'count', n) order by n desc, title)
        from (select stuck_level_title as title, count(*) as n from live
               where stuck_level_id is not null group by stuck_level_title
               order by n desc, title limit 5) as s), '[]'::jsonb),
    'mistakes', coalesce((
      select jsonb_agg(jsonb_build_object('rule', rule, 'count', n, 'students', students) order by n desc, rule)
        from (select f.rule, sum(f.count)::integer as n, count(distinct f.track_id) as students
                from public.learner_rule_faults as f
               where f.track_id in (select track_id from live where track_id is not null)
               group by f.rule order by n desc, f.rule limit 6) as m), '[]'::jsonb),
    'weeks', (
      select jsonb_agg(jsonb_build_object('week', v_today - 7 * (7 - w) - 6,
               'minutes', coalesce((select round(sum(seconds) / 60.0) from week
                                     where day > v_today - 7 * (8 - w) and day <= v_today - 7 * (7 - w)), 0),
               'learners', (select count(distinct track_id) from week
                             where day > v_today - 7 * (8 - w) and day <= v_today - 7 * (7 - w)))
             order by w)
        from generate_series(0, 7) as w),
    'alerts', coalesce((
      select jsonb_agg(a order by (a ->> 'rank')::integer, a ->> 'at' desc nulls last)
        from (select jsonb_build_object('rank', rank, 'kind', kind, 'link_id', link_id,
                       'name', coalesce(full_name, email::text), 'detail', detail, 'at', at) as a
                from (
                  select 1 as rank, 'stuck' as kind, link_id, full_name, email,
                         stuck_level_title as detail, stuck_since as at
                    from live where stuck_level_id is not null
                  union all
                  select 2, 'inactive', link_id, full_name, email, null, last_active_at
                    from live where last_active_at is null or last_active_at < v_now - v_inactive
                  union all
                  select 3, 'ending', link_id, full_name, email, null, pass_ends_at
                    from live where pass_ends_at < v_now + interval '7 days'
                  union all
                  select 4, 'ready', link_id, full_name, email, null, null
                    from live where ready and (test_date is null or test_date >= v_today)
                ) as all_alerts
               order by rank, at desc nulls last
               limit 20) as x), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- Theory across the class (owner, 2026-12-03): for each lesson of the
-- course, in course order, how many current students began and finished
-- it, their mean best score (the lesson's goes; for a lesson finished
-- before phones sent goes, its block-best score), how many goes finishing
-- took, their mean first score, and the lesson's hardest blocks (up to 3
-- scored blocks with the lowest mean first score, answered by 2 or more).
-- Theory is the learner's own track, as on the student's page.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's theory page, the console's school page (session)
create or replace function private.school_theory_overview(p_school_id uuid, p_branch_id uuid default null)
returns table (
  level_id text,
  title text,
  unit_id text,
  unit_title text,
  learners_started integer,
  learners_finished integer,
  avg_best_score integer,
  avg_attempts numeric,
  avg_first_score integer,
  hardest jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with students as (
    select distinct r.own_track_id as track_id
      from private.school_progress_rows(p_school_id, p_branch_id, now(), 'current') as r
     where r.own_track_id is not null
  ),
  lessons as (
    select l.id, l.title, l.unit_id, u.title as unit_title, u.position as unit_position, l.position
      from public.catalog_levels as l
      join public.catalog_units as u on u.id = l.unit_id
     where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null
  ),
  -- A lesson is begun once opened, a block answered or a go sent.
  begun as (
    select lp.track_id, lp.level_id
      from public.learner_level_progress as lp
     where lp.track_id in (select s.track_id from students as s)
       and lp.level_id in (select x.id from lessons as x)
    union
    select bp.track_id, bp.level_id
      from public.learner_block_progress as bp
     where bp.track_id in (select s.track_id from students as s)
    union
    select a.track_id, a.level_id
      from public.learner_lesson_attempts as a
     where a.track_id in (select s.track_id from students as s)
  ),
  per as (
    select x.level_id,
           (count(*) filter (where x.is_completed))::integer as finished,
           round(avg(coalesce(x.best_score, x.score)) filter (where x.is_completed))::integer as best,
           round(avg(x.attempts) filter (where x.is_completed and x.attempts > 0), 1) as tries,
           round(avg(x.first_score) filter (where x.first_score is not null))::integer as first
      from public.learner_lesson_progress as x
     where x.track_id in (select s.track_id from students as s)
     group by x.level_id
  ),
  blocks as (
    select b.level_id, b.id, round(avg(bp.first_score))::integer as first, count(*)::integer as answers,
           row_number() over (partition by b.level_id order by avg(bp.first_score), b.position) as n
      from public.catalog_blocks as b
      join public.learner_block_progress as bp on bp.level_id = b.level_id and bp.block_id = b.id
     where b.scored and b.retired_at is null and bp.first_score is not null
       and bp.track_id in (select s.track_id from students as s)
     group by b.level_id, b.id, b.position
    having count(*) >= 2
  )
  select x.id, x.title, x.unit_id, x.unit_title,
         (select count(*)::integer from begun where begun.level_id = x.id),
         coalesce(per.finished, 0),
         per.best, per.tries, per.first,
         coalesce((select jsonb_agg(jsonb_build_object('block_id', b.id, 'avg_first_score', b.first,
                                                       'answers', b.answers) order by b.n)
                     from blocks as b where b.level_id = x.id and b.n <= 3), '[]'::jsonb)
    from lessons as x
    left join per on per.level_id = x.id
   order by x.unit_position, x.position;
end;
$$;

-- One theory lesson across the class: each of its scored blocks, in order,
-- with how many current students answered it, their mean first and best
-- scores, their mean tries an answer, and how many were shown the answer
-- at least once. A level that is not a theory lesson has no rows.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's theory page, the console's school page (session)
create or replace function private.school_theory_lesson(p_school_id uuid, p_level_id text, p_branch_id uuid default null)
returns table (
  block_id text,
  "position" integer,
  learners_answered integer,
  avg_first_score integer,
  avg_best_score integer,
  avg_tries numeric,
  revealed_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with students as (
    select distinct r.own_track_id as track_id
      from private.school_progress_rows(p_school_id, p_branch_id, now(), 'current') as r
     where r.own_track_id is not null
  )
  select b.id, b.position::integer,
         count(bp.track_id)::integer,
         round(avg(bp.first_score))::integer,
         round(avg(bp.best_score))::integer,
         round(avg(bp.tries::numeric / bp.answers), 1),
         (count(*) filter (where bp.revealed > 0))::integer
    from public.catalog_blocks as b
    join public.catalog_levels as l on l.id = b.level_id
    left join public.learner_block_progress as bp
      on bp.level_id = b.level_id and bp.block_id = b.id and bp.answers > 0
     and bp.track_id in (select s.track_id from students as s)
   where b.level_id = p_level_id and b.scored and b.retired_at is null
     and l.course_id = 'theory' and l.kind = 'lesson'
   group by b.id, b.position
   order by b.position;
end;
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and filters by branch)
-- Callers: school dashboard (session)
create or replace function public.school_student_progress(p_school_id uuid, p_branch_id uuid default null, p_when text default 'current')
returns table (
  link_id uuid,
  branch_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  starts_at timestamptz,
  track_id uuid,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  signs_mastered integer,
  streak_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  stuck boolean,
  ready boolean,
  test_date date,
  test_result text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_student_progress(p_school_id, p_branch_id, p_when);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and filters by branch)
-- Callers: the school's Students page and CSV, the console's school Students tab (session)
create or replace function public.school_roster(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_search text default null,
  p_filter text default 'all',
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0,
  p_when text default 'current'
)
returns table (
  link_id uuid,
  branch_id uuid,
  email extensions.citext,
  full_name text,
  joined_at timestamptz,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  next_level_title text,
  stuck_level_title text,
  signs_mastered integer,
  streak_days integer,
  practice_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  mock_best_clean integer,
  mock_best_total integer,
  ready boolean,
  test_date date,
  test_result text,
  source public.enrolment_source,
  added_by_name text,
  school_enrolled_at timestamptz,
  branch_choice public.branch_choice,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_roster(p_school_id, p_branch_id, p_search, p_filter, p_sort, p_limit, p_offset, p_when);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and branch)
-- Callers: the school's student page, the console (session)
create or replace function public.school_student_detail(p_school_id uuid, p_link_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.school_student_detail(p_school_id, p_link_id);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and filters by branch)
-- Callers: the school's overview, the console (session)
create or replace function public.school_class_overview(p_school_id uuid, p_branch_id uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.school_class_overview(p_school_id, p_branch_id);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership and filters by branch)
-- Callers: the school's theory page, the console's school page (session)
create or replace function public.school_theory_overview(p_school_id uuid, p_branch_id uuid default null)
returns table (
  level_id text,
  title text,
  unit_id text,
  unit_title text,
  learners_started integer,
  learners_finished integer,
  avg_best_score integer,
  avg_attempts numeric,
  avg_first_score integer,
  hardest jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_theory_overview(p_school_id, p_branch_id);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership and filters by branch)
-- Callers: the school's theory page, the console's school page (session)
create or replace function public.school_theory_lesson(p_school_id uuid, p_level_id text, p_branch_id uuid default null)
returns table (
  block_id text,
  "position" integer,
  learners_answered integer,
  avg_first_score integer,
  avg_best_score integer,
  avg_tries numeric,
  revealed_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_theory_lesson(p_school_id, p_level_id, p_branch_id);
$$;

revoke all on function private.school_progress_rows(uuid, uuid, timestamptz, text, uuid) from public;
revoke all on function private.track_detail(uuid, uuid, timestamptz, timestamptz) from public;
revoke all on function private.theory_detail(uuid) from public;
revoke all on function private.school_student_progress(uuid, uuid, text) from public;
revoke all on function private.school_roster(uuid, uuid, text, text, text, integer, integer, text) from public;
revoke all on function private.school_student_detail(uuid, uuid) from public;
revoke all on function private.school_class_overview(uuid, uuid) from public;
revoke all on function public.school_student_progress(uuid, uuid, text) from public;
revoke all on function public.school_roster(uuid, uuid, text, text, text, integer, integer, text) from public;
revoke all on function public.school_student_detail(uuid, uuid) from public;
revoke all on function public.school_class_overview(uuid, uuid) from public;
revoke all on function private.school_theory_overview(uuid, uuid) from public;
revoke all on function private.school_theory_lesson(uuid, text, uuid) from public;
revoke all on function public.school_theory_overview(uuid, uuid) from public;
revoke all on function public.school_theory_lesson(uuid, text, uuid) from public;
grant execute on function private.school_progress_rows(uuid, uuid, timestamptz, text, uuid) to service_role;
grant execute on function private.track_detail(uuid, uuid, timestamptz, timestamptz) to service_role;
grant execute on function private.theory_detail(uuid) to service_role;
grant execute on function private.school_theory_overview(uuid, uuid) to service_role;
grant execute on function private.school_theory_lesson(uuid, text, uuid) to service_role;
grant execute on function public.school_theory_overview(uuid, uuid) to service_role;
grant execute on function public.school_theory_lesson(uuid, text, uuid) to service_role;

comment on function private.school_progress_rows(uuid, uuid, timestamptz, text, uuid) is
  'Every enrolled student of a school with their figures (no guard; callers check).';
comment on function private.theory_detail(uuid) is
  'A learner''s theory: each chapter''s lessons (finished, score, when) and their weakest skills.';
comment on function private.track_detail(uuid, uuid, timestamptz, timestamptz) is
  'One track in full: levels by unit, weakest tasks, mistakes by rule, mocks, signs by category, 12 weeks of practice.';
comment on function private.school_student_progress(uuid, uuid, text) is
  'The enrolled students the caller may see, with their figures (guarded; rows by branch).';
comment on function private.school_roster(uuid, uuid, text, text, text, integer, integer, text) is
  'A page of a school''s students, searched, filtered and sorted (guarded; rows by branch).';
comment on function private.school_student_detail(uuid, uuid) is
  'One student''s track in full (guarded; not_found outside the caller''s branches).';
comment on function private.school_class_overview(uuid, uuid) is
  'The class at a glance (guarded; rows by branch).';
comment on function public.school_student_progress(uuid, uuid, text) is
  'The enrolled students the caller may see, with their progress figures.';
comment on function public.school_roster(uuid, uuid, text, text, text, integer, integer, text) is
  'A page of a school''s students: searched, filtered (inactive, stuck, ready, ending, ended), sorted, with the total.';
comment on function public.school_student_detail(uuid, uuid) is
  'One student''s progress on the school''s track, in full; not_found outside the caller''s branches.';
comment on function public.school_class_overview(uuid, uuid) is
  'The class at a glance: this week against last, branches, stuck levels, mistakes, weekly minutes, alerts.';
comment on function private.school_theory_overview(uuid, uuid) is
  'Theory across the class, lesson by lesson: begun, finished, mean best and first scores, goes to finish, hardest blocks (guarded; rows by branch).';
comment on function private.school_theory_lesson(uuid, text, uuid) is
  'One theory lesson across the class, block by block: answered, mean first and best scores, tries, answers shown (guarded; rows by branch).';
comment on function public.school_theory_overview(uuid, uuid) is
  'Theory across the class, lesson by lesson: begun, finished, mean best and first scores, goes to finish, hardest blocks.';
comment on function public.school_theory_lesson(uuid, text, uuid) is
  'One theory lesson across the class, block by block: answered, mean first and best scores, tries, answers shown.';
