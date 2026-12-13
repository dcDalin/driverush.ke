-- ===================================================
-- FUNCTIONS: keeping points (owner, 2026-12-03)
-- ===================================================
-- A best only rises, from two places:
--   - each event, when it is derived (private.apply_learner_event): a
--     driving task passed, a theory lesson finished with its score. It
--     knows when it happened, so a drive from last week synced today counts
--     for last week, not this one;
--   - the progress tables, after every refresh (private.refresh_track_summary
--     calls private.refresh_learner_points): the saved stores' floors and
--     lessons from phones that send no attempt. They count as learned now.
-- The same events in any order give the same bests and the same week.
-- The rule in words, and the app's copy of it: docs/leaderboards.md,
-- app/lib/leaderboard/points.ts.

-- The Monday (Nairobi) of the week a moment falls in.
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: points and leaderboard functions
create or replace function private.points_week(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('week', p_at at time zone 'Africa/Nairobi')::date;
$$;

-- When a points week begins: its Monday at 00:00 in Nairobi.
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: private.raise_points
create or replace function private.points_week_start(p_week date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select p_week::timestamp at time zone 'Africa/Nairobi';
$$;

-- A score as points: a task's 0 to 1,000 to the whole percent, times 10
-- (scorePercent in app/lib/board/score.ts); a lesson's 0 to 100 times 10.
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: private.apply_learner_event, private.refresh_learner_points
create or replace function private.score_points(p_kind text, p_score numeric)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
           when p_score is null or p_score <= 0 then 0
           when p_kind = 'board' then (round(least(p_score, 1000) / 10) * 10)::integer
           else (round(least(p_score, 100)) * 10)::integer
         end;
$$;

-- Raises one task's or lesson's best for a learner to p_points, earned at
-- p_at and learned at p_now. The week is p_now's (never earlier than the
-- row's): a row from an earlier week first rolls (what it had becomes its
-- base). Points earned before the week began raise the base too, so they
-- never count for this week. Nothing is written when nothing changes.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.apply_learner_event, private.refresh_learner_points, tests
create or replace function private.raise_points(
  p_user uuid, p_kind text, p_item text, p_points integer, p_at timestamptz, p_now timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week date := private.points_week(p_now);
  v_points smallint := least(1000, greatest(0, coalesce(p_points, 0)));
begin
  if p_user is null or p_item is null or v_points = 0 or p_kind not in ('board', 'theory') then
    return;
  end if;
  insert into public.learner_point_items as i
    (user_id, kind, item_id, best, week_start, week_base, best_at, updated_at)
  values (p_user, p_kind, p_item, v_points, v_week,
          case when p_at < private.points_week_start(v_week) then v_points else 0 end,
          p_at, p_now)
  on conflict (user_id, kind, item_id) do update
    set best = greatest(i.best, v_points),
        best_at = case when v_points > i.best then p_at else i.best_at end,
        week_start = greatest(i.week_start, v_week),
        week_base = greatest(
          case when i.week_start < v_week then i.best else i.week_base end,
          case when p_at < private.points_week_start(greatest(i.week_start, v_week)) then v_points else 0 end),
        updated_at = p_now
  where v_points > i.best
     or (p_at < private.points_week_start(greatest(i.week_start, v_week))
         and v_points > case when i.week_start < v_week then i.best else i.week_base end);
end;
$$;

-- Brings a learner's points up to date: raises the bests from the progress
-- tables (a task's best score on any of their tracks; a lesson's best go,
-- or its score once finished on a phone that sends no goes), then sums
-- them, all time and this week, over the tasks and lessons in the course
-- now. A learner with no points gets no row.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refresh_track_summary, tests
create or replace function private.refresh_learner_points(p_user uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week date := private.points_week(p_now);
  v_row record;
  v_practice record;
begin
  if p_user is null then return; end if;

  -- Practice (owner, 2026-12-13): whole minutes on the sign trainers and the
  -- theory drill, all time and since Monday, from the learner's days (the
  -- own track; time is already capped a gap, an event and a day).
  select coalesce(sum(d.sign_seconds + d.drill_seconds), 0)::bigint / 60 as total,
         coalesce(sum(d.sign_seconds + d.drill_seconds) filter (where d.day >= v_week), 0)::bigint / 60 as week
    into v_practice
    from public.learner_daily_activity as d
    join public.learner_tracks as t on t.id = d.track_id and t.school_id is null
   where d.user_id = p_user;

  for v_row in
    select 'board' as kind, t.challenge_id as item, private.score_points('board', max(t.best_score)) as points
      from public.learner_task_progress as t
     where t.user_id = p_user and t.best_score > 0
     group by t.challenge_id
    union all
    select 'theory', x.level_id,
           private.score_points('theory', max(coalesce(x.best_score, case when x.is_completed then x.score end)))
      from public.learner_lesson_progress as x
     where x.user_id = p_user
     group by x.level_id
  loop
    if v_row.points > 0 then
      perform private.raise_points(p_user, v_row.kind, v_row.item, v_row.points, p_now, p_now);
    end if;
  end loop;

  with items as (
    select i.kind, i.best, case when i.week_start = v_week then i.best - i.week_base else 0 end as gain
      from public.learner_point_items as i
     where i.user_id = p_user
       and case i.kind
             when 'board' then exists (select 1 from public.catalog_challenges as c
                                        where c.id = i.item_id and c.retired_at is null)
             else exists (select 1 from public.catalog_levels as l
                           where l.id = i.item_id and l.kind = 'lesson' and l.retired_at is null)
           end
  )
  select coalesce(sum(best) filter (where kind = 'board'), 0)::integer as board,
         coalesce(sum(best) filter (where kind = 'theory'), 0)::integer as theory,
         coalesce(sum(gain) filter (where kind = 'board'), 0)::integer as board_gain,
         coalesce(sum(gain) filter (where kind = 'theory'), 0)::integer as theory_gain
    into v_row
    from items;

  if v_row.board + v_row.theory + v_practice.total > 0
     or exists (select 1 from public.learner_points where user_id = p_user) then
    insert into public.learner_points as p (user_id, board_points, theory_points, practice_points, changed_at)
    values (p_user, v_row.board, v_row.theory, v_practice.total, p_now)
    on conflict (user_id) do update
      set board_points = excluded.board_points,
          theory_points = excluded.theory_points,
          practice_points = excluded.practice_points,
          changed_at = excluded.changed_at
    where (p.board_points, p.theory_points, p.practice_points)
          is distinct from (excluded.board_points, excluded.theory_points, excluded.practice_points);
  end if;

  if v_row.board_gain + v_row.theory_gain + v_practice.week > 0
     or exists (select 1 from public.learner_points_week where user_id = p_user and week_start = v_week) then
    insert into public.learner_points_week as w (user_id, week_start, board_gain, theory_gain, practice_gain,
                                                 changed_at)
    values (p_user, v_week, v_row.board_gain, v_row.theory_gain, v_practice.week, p_now)
    on conflict (user_id, week_start) do update
      set board_gain = excluded.board_gain,
          theory_gain = excluded.theory_gain,
          practice_gain = excluded.practice_gain,
          changed_at = excluded.changed_at
    where (w.board_gain, w.theory_gain, w.practice_gain)
          is distinct from (excluded.board_gain, excluded.theory_gain, excluded.practice_gain);
  end if;
end;
$$;

revoke all on function private.points_week(timestamptz) from public;
revoke all on function private.points_week_start(date) from public;
revoke all on function private.score_points(text, numeric) from public;
revoke all on function private.raise_points(uuid, text, text, integer, timestamptz, timestamptz) from public;
revoke all on function private.refresh_learner_points(uuid, timestamptz) from public;
grant execute on function private.points_week(timestamptz) to service_role;
grant execute on function private.points_week_start(date) to service_role;
grant execute on function private.score_points(text, numeric) to service_role;
grant execute on function private.raise_points(uuid, text, text, integer, timestamptz, timestamptz) to service_role;
grant execute on function private.refresh_learner_points(uuid, timestamptz) to service_role;

comment on function private.points_week(timestamptz) is
  'The Monday (Nairobi) of the points week a moment falls in.';
comment on function private.points_week_start(date) is
  'When a points week begins: its Monday at 00:00 in Nairobi.';
comment on function private.score_points(text, numeric) is
  'A score as points: every 1% is 10 (a task''s 0 to 1,000 to the percent, a lesson''s 0 to 100).';
comment on function private.raise_points(uuid, text, text, integer, timestamptz, timestamptz) is
  'Raises one task''s or lesson''s best in points for a learner, keeping what it was before the week.';
comment on function private.refresh_learner_points(uuid, timestamptz) is
  'Raises a learner''s bests from the progress tables and sums their points, all time and this week.';
