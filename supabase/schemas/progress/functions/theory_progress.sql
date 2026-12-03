-- ===================================================
-- FUNCTIONS: theory progress, Gonasi's way (owner, 2026-12-02)
-- ===================================================
-- private.refresh_theory_progress rolls a track's theory blocks up into its
-- lesson, chapter and course rows (learner_theory_progress.sql), the way
-- Gonasi's complete_block and update_*_progress_for_user do, but from scratch
-- each time: the block and level rows are already commutative, so these are
-- too. public.my_theory_progress is the learner's own read of their lessons.

-- Recomputes one track's theory lesson, chapter and course rows. A block
-- counts once answered on its words as they are now (best_hash is its
-- content hash); a finished lesson counts whole and is the only one at 100.
-- School tracks are left alone (theory lives on the own track). Nothing is
-- written for a learner who has not begun theory.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refresh_track_summary, tests
create or replace function private.refresh_theory_progress(p_track_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_track public.learner_tracks;
begin
  select * into v_track from public.learner_tracks where id = p_track_id;
  if v_track.id is null or v_track.school_id is not null then return; end if;

  if not exists (select 1 from public.learner_block_progress where track_id = p_track_id)
     and not exists (select 1 from public.learner_level_progress as lp
                       join public.catalog_levels as l on l.id = lp.level_id
                      where lp.track_id = p_track_id and l.course_id = 'theory') then
    return;
  end if;

  -- Lessons.
  with lessons as (
    select l.id, l.unit_id
      from public.catalog_levels as l
     where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null
  ),
  blocks as (
    select b.level_id, b.weight, b.scored,
           coalesce(bp.best_hash = b.content_hash, false) as done,
           case when bp.best_hash = b.content_hash then bp.best_score else 0 end as best,
           bp.last_at
      from public.catalog_blocks as b
      join lessons on lessons.id = b.level_id
      left join public.learner_block_progress as bp
        on bp.track_id = p_track_id and bp.level_id = b.level_id and bp.block_id = b.id
     where b.retired_at is null
  ),
  per as (
    select lessons.id, lessons.unit_id,
           count(blocks.level_id)::integer as total_blocks,
           (count(*) filter (where blocks.done))::integer as completed_blocks,
           coalesce(sum(blocks.weight), 0)::integer as total_weight,
           coalesce(sum(blocks.weight) filter (where blocks.done), 0)::integer as done_weight,
           case when sum(blocks.weight) filter (where blocks.scored) > 0
                then round(sum(blocks.weight * blocks.best) filter (where blocks.scored)
                           / sum(blocks.weight) filter (where blocks.scored))::smallint end as score,
           max(blocks.last_at) as last_at
      from lessons
      left join blocks on blocks.level_id = lessons.id
     group by lessons.id, lessons.unit_id
  ),
  -- Its goes (attempts): begun, finished, and the finished ones' scores.
  tries as (
    select a.level_id,
           count(*)::integer as attempts,
           (count(*) filter (where a.finished_at is not null))::integer as finished_attempts,
           (array_agg(a.score order by a.finished_at, a.started_at, a.attempt_id)
              filter (where a.finished_at is not null and a.score is not null))[1] as first_score,
           (array_agg(a.score order by a.finished_at desc, a.started_at desc, a.attempt_id desc)
              filter (where a.finished_at is not null and a.score is not null))[1] as last_score,
           max(a.score) filter (where a.finished_at is not null) as best_score,
           round(avg(a.score) filter (where a.finished_at is not null))::smallint as average_score
      from public.learner_lesson_attempts as a
     where a.track_id = p_track_id
     group by a.level_id
  ),
  rows as (
    select per.*, coalesce(lp.status = 'completed', false) as finished,
           coalesce(lp.first_completed_at, lp.last_completed_at, lp.last_at) as finished_at,
           coalesce(tries.attempts, 0) as attempts,
           coalesce(tries.finished_attempts, 0) as finished_attempts,
           tries.first_score, tries.last_score, tries.best_score, tries.average_score
      from per
      left join public.learner_level_progress as lp
        on lp.track_id = p_track_id and lp.level_id = per.id
      left join tries on tries.level_id = per.id
  )
  insert into public.learner_lesson_progress as x
    (track_id, user_id, level_id, unit_id, total_blocks, completed_blocks, total_weight,
     completed_weight, progress_percentage, score, attempts, finished_attempts, first_score,
     last_score, best_score, average_score, is_completed, completed_at, last_at, updated_at)
  select p_track_id, v_track.user_id, rows.id, rows.unit_id, rows.total_blocks,
         case when rows.finished then rows.total_blocks else rows.completed_blocks end,
         rows.total_weight,
         case when rows.finished then rows.total_weight else rows.done_weight end,
         case when rows.finished then 100
              when rows.total_weight > 0 then least(99, floor(rows.done_weight * 100.0 / rows.total_weight))
              else 0 end,
         rows.score, rows.attempts, rows.finished_attempts, rows.first_score, rows.last_score,
         rows.best_score, rows.average_score, rows.finished,
         case when rows.finished then coalesce(rows.finished_at, p_now) end,
         rows.last_at, p_now
    from rows
  on conflict (track_id, level_id) do update
    set unit_id = excluded.unit_id,
        total_blocks = excluded.total_blocks,
        completed_blocks = excluded.completed_blocks,
        total_weight = excluded.total_weight,
        completed_weight = excluded.completed_weight,
        progress_percentage = excluded.progress_percentage,
        score = excluded.score,
        attempts = excluded.attempts,
        finished_attempts = excluded.finished_attempts,
        first_score = excluded.first_score,
        last_score = excluded.last_score,
        best_score = excluded.best_score,
        average_score = excluded.average_score,
        is_completed = excluded.is_completed,
        completed_at = case when excluded.is_completed
                            then coalesce(x.completed_at, excluded.completed_at) end,
        last_at = excluded.last_at,
        updated_at = excluded.updated_at;

  -- A lesson taken out of the course leaves the learner's rows.
  delete from public.learner_lesson_progress as x
   where x.track_id = p_track_id
     and not exists (select 1 from public.catalog_levels as l
                      where l.id = x.level_id and l.kind = 'lesson' and l.retired_at is null);

  -- Chapters.
  with units as (
    select u.id
      from public.catalog_units as u
     where u.course_id = 'theory' and u.retired_at is null
  ),
  per as (
    select units.id,
           count(x.level_id)::integer as total_lessons,
           (count(*) filter (where x.is_completed))::integer as completed_lessons,
           coalesce(sum(x.total_weight), 0)::integer as total_weight,
           coalesce(sum(x.completed_weight), 0)::integer as done_weight,
           max(x.completed_at) as last_done_at,
           exists (select 1 from public.learner_level_progress as lp
                     join public.catalog_levels as l on l.id = lp.level_id
                    where lp.track_id = p_track_id and l.unit_id = units.id
                      and l.kind = 'road_test' and l.retired_at is null
                      and lp.status = 'completed') as road_test_passed
      from units
      left join public.learner_lesson_progress as x
        on x.track_id = p_track_id and x.unit_id = units.id
     group by units.id
  )
  insert into public.learner_chapter_progress as c
    (track_id, user_id, unit_id, total_lessons, completed_lessons, total_weight, completed_weight,
     progress_percentage, road_test_passed, is_completed, completed_at, updated_at)
  select p_track_id, v_track.user_id, per.id, per.total_lessons, per.completed_lessons,
         per.total_weight, per.done_weight,
         case when per.total_lessons > 0 and per.completed_lessons = per.total_lessons then 100
              when per.total_weight > 0 then least(99, floor(per.done_weight * 100.0 / per.total_weight))
              else 0 end,
         per.road_test_passed,
         per.total_lessons > 0 and per.completed_lessons = per.total_lessons,
         case when per.total_lessons > 0 and per.completed_lessons = per.total_lessons
              then coalesce(per.last_done_at, p_now) end,
         p_now
    from per
  on conflict (track_id, unit_id) do update
    set total_lessons = excluded.total_lessons,
        completed_lessons = excluded.completed_lessons,
        total_weight = excluded.total_weight,
        completed_weight = excluded.completed_weight,
        progress_percentage = excluded.progress_percentage,
        road_test_passed = excluded.road_test_passed,
        is_completed = excluded.is_completed,
        completed_at = case when excluded.is_completed
                            then coalesce(c.completed_at, excluded.completed_at) end,
        updated_at = excluded.updated_at;

  delete from public.learner_chapter_progress as c
   where c.track_id = p_track_id
     and not exists (select 1 from public.catalog_units as u
                      where u.id = c.unit_id and u.course_id = 'theory' and u.retired_at is null);

  -- The course.
  insert into public.learner_course_progress as k
    (track_id, user_id, course_id, total_chapters, completed_chapters, total_lessons,
     completed_lessons, total_blocks, completed_blocks, total_weight, completed_weight,
     progress_percentage, road_tests_passed, road_tests_total, continue_level_id,
     is_completed, completed_at, updated_at)
  select p_track_id, v_track.user_id, 'theory',
         (select count(*)::integer from public.learner_chapter_progress where track_id = p_track_id),
         (select count(*)::integer from public.learner_chapter_progress
           where track_id = p_track_id and is_completed),
         count(x.level_id)::integer,
         (count(*) filter (where x.is_completed))::integer,
         coalesce(sum(x.total_blocks), 0)::integer,
         coalesce(sum(x.completed_blocks), 0)::integer,
         coalesce(sum(x.total_weight), 0)::integer,
         coalesce(sum(x.completed_weight), 0)::integer,
         case when count(x.level_id) > 0 and count(*) filter (where x.is_completed) = count(x.level_id) then 100
              when sum(x.total_weight) > 0 then least(99, floor(sum(x.completed_weight) * 100.0 / sum(x.total_weight)))
              else 0 end,
         (select count(*)::integer from public.learner_chapter_progress
           where track_id = p_track_id and road_test_passed),
         (select count(*)::integer from public.catalog_levels
           where course_id = 'theory' and kind = 'road_test' and retired_at is null),
         (select l.id from public.catalog_levels as l
            join public.catalog_units as u on u.id = l.unit_id
            left join public.learner_level_progress as lp
              on lp.track_id = p_track_id and lp.level_id = l.id
           where l.course_id = 'theory' and l.kind in ('lesson', 'road_test') and l.retired_at is null
             and coalesce(lp.status, 'started') <> 'completed'
           order by u.position, l.position
           limit 1),
         count(x.level_id) > 0 and count(*) filter (where x.is_completed) = count(x.level_id),
         case when count(x.level_id) > 0 and count(*) filter (where x.is_completed) = count(x.level_id)
              then coalesce(max(x.completed_at), p_now) end,
         p_now
    from public.learner_lesson_progress as x
   where x.track_id = p_track_id
  on conflict (track_id, course_id) do update
    set total_chapters = excluded.total_chapters,
        completed_chapters = excluded.completed_chapters,
        total_lessons = excluded.total_lessons,
        completed_lessons = excluded.completed_lessons,
        total_blocks = excluded.total_blocks,
        completed_blocks = excluded.completed_blocks,
        total_weight = excluded.total_weight,
        completed_weight = excluded.completed_weight,
        progress_percentage = excluded.progress_percentage,
        road_tests_passed = excluded.road_tests_passed,
        road_tests_total = excluded.road_tests_total,
        continue_level_id = excluded.continue_level_id,
        is_completed = excluded.is_completed,
        completed_at = case when excluded.is_completed
                            then coalesce(k.completed_at, excluded.completed_at) end,
        updated_at = excluded.updated_at;
end;
$$;

-- The signed-in learner's own theory lessons, as the database counts them:
-- one row per lesson once theory is begun, with its goes (attempts) and
-- their scores (first, latest, best, mean of the finished ones). The phone keeps the same
-- numbers offline and takes the higher of the two (`useTheoryProgress`).
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid()'s own track only)
-- Callers: web (learner session, `/api/me/theory-progress`)
create or replace function private.my_theory_progress()
returns table (
  level_id text,
  unit_id text,
  completed_weight integer,
  total_weight integer,
  progress_percentage smallint,
  score smallint,
  attempts integer,
  finished_attempts integer,
  first_score smallint,
  last_score smallint,
  best_score smallint,
  average_score smallint,
  is_completed boolean,
  completed_at timestamptz,
  last_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select x.level_id, x.unit_id, x.completed_weight, x.total_weight, x.progress_percentage,
         x.score, x.attempts, x.finished_attempts, x.first_score, x.last_score, x.best_score,
         x.average_score, x.is_completed, x.completed_at, x.last_at
    from public.learner_lesson_progress as x
    join public.learner_tracks as t on t.id = x.track_id
   where t.user_id = (select auth.uid()) and t.school_id is null
   order by x.level_id;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: web (learner session)
create or replace function public.my_theory_progress()
returns table (
  level_id text,
  unit_id text,
  completed_weight integer,
  total_weight integer,
  progress_percentage smallint,
  score smallint,
  attempts integer,
  finished_attempts integer,
  first_score smallint,
  last_score smallint,
  best_score smallint,
  average_score smallint,
  is_completed boolean,
  completed_at timestamptz,
  last_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_theory_progress();
$$;

revoke all on function private.refresh_theory_progress(uuid, timestamptz) from public;
revoke all on function private.my_theory_progress() from public;
revoke all on function public.my_theory_progress() from public;
grant execute on function private.refresh_theory_progress(uuid, timestamptz) to service_role;
grant execute on function private.my_theory_progress() to service_role;
grant execute on function public.my_theory_progress() to service_role;

comment on function private.refresh_theory_progress(uuid, timestamptz) is
  'Recomputes one own track''s theory lesson, chapter and course rows from its blocks and levels (Gonasi''s rollups).';
comment on function private.my_theory_progress() is
  'The signed-in learner''s own theory lessons: weight answered, of all, percentage, score, goes and their scores, finished.';
comment on function public.my_theory_progress() is
  'The signed-in learner''s own theory lessons: weight answered, of all, percentage, score, goes and their scores, finished.';
