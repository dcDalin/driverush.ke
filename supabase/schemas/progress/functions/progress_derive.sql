-- ===================================================
-- FUNCTIONS: turning events into progress (owner, 2026-11-30)
-- ===================================================
-- Every change raises or adds: bests take the best, firsts the earliest,
-- counts add up, a sign's box follows its latest grade. So the same events in
-- any order, or twice, give the same rows, which is what lets phones send
-- whenever they get a connection. A reset is a floor in time: nothing older
-- than it raises a best again.

-- The Nairobi day a moment falls in.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: progress functions
create or replace function private.nairobi_day(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_at at time zone 'Africa/Nairobi')::date;
$$;

-- A streak as it stands today: its days if its last day is today or
-- yesterday (Nairobi), else 0.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school and staff progress reads
create or replace function private.live_streak(p_days integer, p_last_day date, p_now timestamptz default now())
returns integer
language sql
stable
set search_path = ''
as $$
  select case when p_last_day is not null and p_last_day >= private.nairobi_day(p_now) - 1
              then coalesce(p_days, 0) else 0 end;
$$;

-- The catalog level(s) an id names now: itself, or what it was renamed or
-- split into. Empty when the catalog does not know it (yet).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.apply_learner_event, private.merge_progress_blob
create or replace function private.resolve_levels(p_level text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.catalog_levels where id = p_level) then array[p_level]
    else coalesce((select array_agg(a.level_id order by l.position)
                     from public.catalog_level_aliases as a
                     join public.catalog_levels as l on l.id = a.level_id
                    where a.alias = p_level), '{}')
  end;
$$;

-- Adds to one track's day of practice (Nairobi), keeping the day under the
-- daily cap of counted seconds.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.apply_learner_event
create or replace function private.add_activity(
  p_track uuid, p_user uuid, p_at timestamptz,
  p_board_seconds integer default 0, p_sign_seconds integer default 0,
  p_attempts integer default 0, p_passes integer default 0, p_levels integer default 0,
  p_signs integer default 0, p_mocks integer default 0
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cap integer := (select day_seconds from private.progress_limits());
begin
  insert into public.learner_daily_activity as d
    (track_id, user_id, day, board_seconds, sign_seconds, attempts, passes, levels_done,
     signs_graded, mocks, first_at, last_at)
  values (p_track, p_user, private.nairobi_day(p_at), least(p_board_seconds, v_cap),
          least(p_sign_seconds, v_cap - least(p_board_seconds, v_cap)), p_attempts, p_passes,
          p_levels, p_signs, p_mocks, p_at, p_at)
  on conflict (track_id, day) do update
    set board_seconds = d.board_seconds + least(p_board_seconds, greatest(0, v_cap - d.board_seconds - d.sign_seconds)),
        sign_seconds = d.sign_seconds + least(p_sign_seconds,
                         greatest(0, v_cap - d.board_seconds - d.sign_seconds
                                     - least(p_board_seconds, greatest(0, v_cap - d.board_seconds - d.sign_seconds)))),
        attempts = d.attempts + p_attempts,
        passes = d.passes + p_passes,
        levels_done = d.levels_done + p_levels,
        signs_graded = d.signs_graded + p_signs,
        mocks = d.mocks + p_mocks,
        first_at = least(d.first_at, p_at),
        last_at = greatest(d.last_at, p_at);
end;
$$;

-- Applies one stored event to the progress tables. Its level, task or sign
-- must be in the catalog (the caller checks; unknown ones wait, underived).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ingest_learner_events, private.catalog_sync (re-deriving)
create or replace function private.apply_learner_event(p_event public.learner_events)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.learner_events := p_event;
  p jsonb := p_event.payload;
  v_levels text[];
  v_level text;
  v_first boolean;
  v_outcome text;
  v_passed boolean;
  v_fault jsonb;
  v_trainer text;
  v_box smallint;
  v_lim record;
begin
  select * into v_lim from private.progress_limits();

  case e.kind
  when 'level_started' then
    v_levels := private.resolve_levels(e.level_id);
    if cardinality(v_levels) = 0 then return; end if;
    insert into public.learner_level_progress as lp
      (track_id, user_id, level_id, status, opens, first_started_at, last_revision, last_at)
    values (e.track_id, e.user_id, v_levels[1], 'started', 1, e.occurred_at, e.level_revision, e.occurred_at)
    on conflict (track_id, level_id) do update
      set opens = lp.opens + 1,
          first_started_at = least(lp.first_started_at, e.occurred_at),
          last_revision = greatest(lp.last_revision, e.level_revision),
          last_at = greatest(lp.last_at, e.occurred_at);

  when 'level_completed' then
    v_levels := private.resolve_levels(e.level_id);
    foreach v_level in array v_levels loop
      select lp.first_completed_at is null
        into v_first
        from public.learner_level_progress as lp
       where lp.track_id = e.track_id and lp.level_id = v_level;
      v_first := coalesce(v_first, true);
      insert into public.learner_level_progress as lp
        (track_id, user_id, level_id, status, completions, first_completed_at, last_completed_at,
         completed_revision, last_revision, last_at)
      values (e.track_id, e.user_id, v_level, 'completed', 1, e.occurred_at, e.occurred_at,
              e.level_revision, e.level_revision, e.occurred_at)
      on conflict (track_id, level_id) do update
        set status = case when lp.reset_at is not null and e.occurred_at < lp.reset_at
                          then lp.status else 'completed' end,
            completions = lp.completions + 1,
            first_completed_at = least(lp.first_completed_at, e.occurred_at),
            last_completed_at = greatest(lp.last_completed_at, e.occurred_at),
            completed_revision = coalesce(lp.completed_revision, e.level_revision),
            last_revision = greatest(lp.last_revision, e.level_revision),
            last_at = greatest(lp.last_at, e.occurred_at);
      if v_first then
        perform private.add_activity(e.track_id, e.user_id, e.occurred_at, p_levels => 1);
      end if;
    end loop;

  when 'task_attempt' then
    if not exists (select 1 from public.catalog_challenges where id = e.challenge_id) then return; end if;
    v_outcome := p ->> 'outcome';
    v_passed := v_outcome = 'passed';
    insert into public.learner_task_progress as t
      (track_id, user_id, challenge_id, attempts, passes, clean_passes, stopped, missed, abandoned,
       fails_since_pass, best_stars, best_score, best_ms, faults, serious_faults, hints,
       first_passed_at, last_at)
    values (
      e.track_id, e.user_id, e.challenge_id, 1,
      case when v_passed then 1 else 0 end,
      case when v_passed and (p ->> 'clean')::boolean then 1 else 0 end,
      case when v_outcome = 'stopped' then 1 else 0 end,
      case when v_outcome = 'missed' then 1 else 0 end,
      case when v_outcome = 'abandoned' then 1 else 0 end,
      case when v_outcome in ('stopped', 'missed') then 1 else 0 end,
      case when v_passed then (p ->> 'stars')::smallint else 0 end,
      case when v_passed then (p ->> 'score')::smallint else 0 end,
      case when v_passed then (p ->> 'ms')::integer end,
      jsonb_array_length(coalesce(p -> 'faults', '[]')),
      (select count(*) from jsonb_array_elements(coalesce(p -> 'faults', '[]')) as f where f ->> 'sev' = 'serious'),
      case when (p ->> 'hinted')::boolean then 1 else 0 end,
      case when v_passed then e.occurred_at end,
      e.occurred_at)
    on conflict (track_id, challenge_id) do update
      set attempts = t.attempts + 1,
          passes = t.passes + excluded.passes,
          clean_passes = t.clean_passes + excluded.clean_passes,
          stopped = t.stopped + excluded.stopped,
          missed = t.missed + excluded.missed,
          abandoned = t.abandoned + excluded.abandoned,
          fails_since_pass = case when v_passed and (t.last_at is null or e.occurred_at >= t.last_at) then 0
                                  else t.fails_since_pass + excluded.fails_since_pass end,
          -- A best counts unless a reset came after it.
          best_stars = case when t.reset_at is not null and e.occurred_at < t.reset_at then t.best_stars
                            else greatest(t.best_stars, excluded.best_stars) end,
          best_score = case when t.reset_at is not null and e.occurred_at < t.reset_at then t.best_score
                            else greatest(t.best_score, excluded.best_score) end,
          best_ms = case when t.reset_at is not null and e.occurred_at < t.reset_at then t.best_ms
                         else least(t.best_ms, excluded.best_ms) end,
          faults = t.faults + excluded.faults,
          serious_faults = t.serious_faults + excluded.serious_faults,
          hints = t.hints + excluded.hints,
          first_passed_at = least(t.first_passed_at, excluded.first_passed_at),
          last_at = greatest(t.last_at, e.occurred_at);

    for v_fault in select * from jsonb_array_elements(coalesce(p -> 'faults', '[]')) loop
      insert into public.learner_rule_faults as r
        (track_id, user_id, challenge_id, rule, count, serious_count, first_at, last_at)
      values (e.track_id, e.user_id, e.challenge_id, v_fault ->> 'rule', 1,
              case when v_fault ->> 'sev' = 'serious' then 1 else 0 end, e.occurred_at, e.occurred_at)
      on conflict (track_id, challenge_id, rule) do update
        set count = r.count + 1,
            serious_count = r.serious_count + excluded.serious_count,
            first_at = least(r.first_at, e.occurred_at),
            last_at = greatest(r.last_at, e.occurred_at);
    end loop;

    perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                 p_attempts => 1, p_passes => case when v_passed then 1 else 0 end);

  when 'mock_finished' then
    insert into public.learner_mock_results (id, track_id, user_id, clean, total, passed, fault_count,
                                             challenges, occurred_at)
    values (e.id, e.track_id, e.user_id, (p ->> 'clean')::smallint, (p ->> 'total')::smallint,
            (p ->> 'clean')::integer >= v_lim.mock_pass_clean,
            coalesce((p ->> 'fault_count')::integer, 0),
            coalesce(array(select jsonb_array_elements_text(p -> 'challenges')), '{}'),
            e.occurred_at)
    on conflict (id) do nothing;
    perform private.add_activity(e.track_id, e.user_id, e.occurred_at, p_mocks => 1);

  when 'sign_graded' then
    if not exists (select 1 from public.catalog_signs where code = e.sign_code) then return; end if;
    v_trainer := p ->> 'trainer';
    v_box := (p ->> 'box')::smallint;
    insert into public.learner_sign_progress as s
      (user_id, sign_code, pelican_box, signs3d_box, pelican_at, signs3d_at, seen, knew, missed,
       first_seen_at, mastered_at, last_at)
    values (e.user_id, e.sign_code,
            case when v_trainer = 'pelican' then v_box end,
            case when v_trainer = 'signs3d' then v_box end,
            case when v_trainer = 'pelican' then e.occurred_at end,
            case when v_trainer = 'signs3d' then e.occurred_at end,
            1,
            case when p ->> 'result' = 'knew' then 1 else 0 end,
            case when p ->> 'result' = 'missed' then 1 else 0 end,
            e.occurred_at,
            case when v_box >= 2 then e.occurred_at end,
            e.occurred_at)
    on conflict (user_id, sign_code) do update
      set pelican_box = case when v_trainer = 'pelican' and (s.pelican_at is null or e.occurred_at >= s.pelican_at)
                             then v_box else s.pelican_box end,
          pelican_at = case when v_trainer = 'pelican' then greatest(s.pelican_at, e.occurred_at) else s.pelican_at end,
          signs3d_box = case when v_trainer = 'signs3d' and (s.signs3d_at is null or e.occurred_at >= s.signs3d_at)
                             then v_box else s.signs3d_box end,
          signs3d_at = case when v_trainer = 'signs3d' then greatest(s.signs3d_at, e.occurred_at) else s.signs3d_at end,
          seen = s.seen + 1,
          knew = s.knew + excluded.knew,
          missed = s.missed + excluded.missed,
          first_seen_at = least(s.first_seen_at, e.occurred_at),
          mastered_at = coalesce(s.mastered_at, excluded.mastered_at),
          last_at = greatest(s.last_at, e.occurred_at);
    perform private.add_activity(e.track_id, e.user_id, e.occurred_at, p_signs => 1);

  when 'practice_time' then
    if p ->> 'surface' = 'board' then
      perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                   p_board_seconds => (p ->> 'seconds')::integer);
      v_levels := case when e.level_id is null then '{}' else private.resolve_levels(e.level_id) end;
      if cardinality(v_levels) > 0 then
        update public.learner_level_progress
           set seconds = seconds + (p ->> 'seconds')::integer,
               last_at = greatest(last_at, e.occurred_at)
         where track_id = e.track_id and level_id = v_levels[1];
      end if;
    else
      perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                   p_sign_seconds => (p ->> 'seconds')::integer);
    end if;

  when 'progress_reset' then
    if p ->> 'store' = 'board' then
      update public.learner_level_progress
         set status = 'reset', reset_at = e.occurred_at
       where track_id = e.track_id and (reset_at is null or reset_at < e.occurred_at)
         and (last_completed_at is null or last_completed_at <= e.occurred_at);
      update public.learner_task_progress
         set best_stars = 0, best_score = 0, best_ms = null, fails_since_pass = 0, reset_at = e.occurred_at
       where track_id = e.track_id and (reset_at is null or reset_at < e.occurred_at);
    elsif p ->> 'store' = 'pelican' then
      update public.learner_sign_progress
         set pelican_box = null, pelican_at = e.occurred_at
       where user_id = e.user_id and (pelican_at is null or pelican_at <= e.occurred_at);
    elsif p ->> 'store' = 'signs3d' then
      update public.learner_sign_progress
         set signs3d_box = null, signs3d_at = e.occurred_at
       where user_id = e.user_id and (signs3d_at is null or signs3d_at <= e.occurred_at);
    end if;
    insert into public.learner_track_summary as ts (track_id, user_id, resets)
    values (e.track_id, e.user_id, 1)
    on conflict (track_id) do update set resets = ts.resets + 1;

  else
    -- paywall_seen: kept raw, for the conversion numbers.
    null;
  end case;
end;
$$;

-- Where a track stands in its course, the same way the app works it out
-- (`levelDone`, `doneCount`, `readiness`, `nextLevel` in
-- app/lib/board/curriculum.ts; `test/db/progress-parity.test.ts` checks they
-- agree): over the course's levels in the catalog, not retired, without the
-- mock test. A driving level counts its best stars out of 3; any other level
-- counts once done. The warm-up is done once any task has a pass. With
-- every level done, the next is the course's last level (the mock test).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refresh_track_summary
create or replace function private.track_course_state(p_track_id uuid, p_course text default 'board')
returns table (levels_done integer, levels_total integer, readiness integer, next_level_id text)
language sql
stable
security definer
set search_path = ''
as $$
  with levels as (
    select l.id, l.kind, l.position,
           coalesce(t.best_stars, 0) as stars,
           lp.status = 'completed' as completed
      from public.catalog_levels as l
      left join public.learner_task_progress as t
        on t.track_id = p_track_id and t.challenge_id = l.challenge_id
      left join public.learner_level_progress as lp
        on lp.track_id = p_track_id and lp.level_id = l.id
     where l.course_id = p_course and l.retired_at is null and l.kind <> 'mock'
  ),
  any_pass as (
    select exists (select 1 from public.learner_task_progress
                    where track_id = p_track_id and best_stars > 0) as yes
  ),
  scored as (
    select l.id, l.position,
           case l.kind
             when 'drive' then l.stars > 0
             when 'warmup' then coalesce(l.completed, false) or (select yes from any_pass)
             else coalesce(l.completed, false)
           end as done,
           case when l.kind = 'drive' then least(3, l.stars)::numeric / 3
                when (case l.kind when 'warmup' then coalesce(l.completed, false) or (select yes from any_pass)
                                  else coalesce(l.completed, false) end) then 1
                else 0 end as points
      from levels as l
  )
  select count(*) filter (where done)::integer,
         count(*)::integer,
         case when count(*) = 0 then 0 else round(sum(points) / count(*) * 100)::integer end,
         -- Every level done: the mock test, as the app's nextLevel.
         coalesce((select id from scored where not done order by position limit 1),
                  (select id from public.catalog_levels
                    where course_id = p_course and retired_at is null order by position desc limit 1))
    from scored;
$$;

-- Recomputes one track's summary row from the progress tables. Keeps what the
-- saved-store merge wrote (the test, the blob floors) and the reset count.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ingest_learner_events, private.merge_progress_blob, the nightly job, tests
create or replace function private.refresh_track_summary(p_track_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_track public.learner_tracks;
  v_own uuid;
  v_state record;
  v_days record;
  v_streak record;
  v_mock record;
  v_old public.learner_track_summary;
  v_lim record;
  v_next_since timestamptz;
  v_stuck_level text;
  v_stuck_since timestamptz;
  v_signs integer;
  v_attempts record;
begin
  select * into v_track from public.learner_tracks where id = p_track_id;
  if v_track.id is null then return; end if;
  select * into v_lim from private.progress_limits();
  select * into v_old from public.learner_track_summary where track_id = p_track_id;
  select id into v_own from public.learner_tracks where user_id = v_track.user_id and school_id is null;

  select * into v_state from private.track_course_state(p_track_id);

  -- The days that count for this track: its own, plus sign practice on the
  -- own track (a school sees its learners' signs too). The own track counts
  -- every track of the learner.
  with days as (
    select d.day, sum(d.board_seconds + d.sign_seconds)::integer as seconds, max(d.last_at) as last_at
      from public.learner_daily_activity as d
     where d.user_id = v_track.user_id
       and (d.track_id = p_track_id
            or (v_track.school_id is null)
            or (d.track_id = v_own and (d.sign_seconds > 0 or d.signs_graded > 0)))
     group by d.day
  )
  select count(*)::integer as days, coalesce(sum(seconds), 0)::integer as seconds,
         max(last_at) as last_at, min(day) as first_day,
         coalesce(array_agg(day order by day), '{}'::date[]) as list
    into v_days from days;

  -- The latest run of days in a row, and the longest.
  with runs as (
    select x.day, x.day - (row_number() over (order by x.day))::integer as grp
      from unnest(v_days.list) as x(day)
  ), grouped as (
    select grp, count(*)::integer as len, max(day) as last_day from runs group by grp
  )
  select (select len from grouped order by last_day desc limit 1) as current_len,
         (select last_day from grouped order by last_day desc limit 1) as current_last,
         coalesce((select max(len) from grouped), 0) as best
    into v_streak;

  select count(*)::integer as n, count(*) filter (where passed)::integer as passes,
         max(occurred_at) as last_at,
         (array_agg(clean order by clean desc, total asc, occurred_at))[1] as best_clean,
         (array_agg(total order by clean desc, total asc, occurred_at))[1] as best_total
    into v_mock
    from public.learner_mock_results where track_id = p_track_id;

  select coalesce(sum(attempts), 0)::integer as attempts, coalesce(sum(passes), 0)::integer as passes,
         coalesce(sum(board_seconds), 0)::integer as board, coalesce(sum(sign_seconds), 0)::integer as sign
    into v_attempts
    from public.learner_daily_activity
   where track_id = p_track_id or (v_track.school_id is null and user_id = v_track.user_id);

  -- Stuck: three failed tries at the next driving task since its last pass,
  -- or the same next level over seven active days.
  v_next_since := case when v_old.next_level_id is not distinct from v_state.next_level_id
                       then coalesce(v_old.next_level_since, p_now) else p_now end;
  -- (Not at the mock test: a learner through the course is not stuck.)
  if v_state.next_level_id is not null
     and not exists (select 1 from public.catalog_levels where id = v_state.next_level_id and kind = 'mock') and (
       exists (select 1 from public.catalog_levels as l
                 join public.learner_task_progress as t
                   on t.track_id = p_track_id and t.challenge_id = l.challenge_id
                where l.id = v_state.next_level_id and l.kind = 'drive'
                  and t.fails_since_pass >= v_lim.stuck_attempts and t.best_stars = 0)
       or (select count(*) from unnest(v_days.list) as x(day) where x.day >= private.nairobi_day(v_next_since))
          >= v_lim.stuck_days) then
    v_stuck_level := v_state.next_level_id;
    v_stuck_since := case when v_old.stuck_level_id is not distinct from v_stuck_level
                          then coalesce(v_old.stuck_since, p_now) else p_now end;
  end if;

  if v_track.school_id is null then
    select count(*)::integer into v_signs from public.learner_sign_progress
     where user_id = v_track.user_id and mastered;
  end if;

  insert into public.learner_track_summary as ts (
    track_id, user_id, school_id, levels_done, levels_total, readiness, next_level_id, next_level_since,
    stuck_level_id, stuck_since, attempts, passes, board_seconds, sign_seconds, total_seconds,
    practice_days, streak_days, streak_last_day, best_streak, first_active_at, last_active_at,
    mock_count, mock_passes, mock_best_clean, mock_best_total, last_mock_at, signs_mastered,
    ready_at, refreshed_at)
  values (
    p_track_id, v_track.user_id, v_track.school_id, v_state.levels_done, v_state.levels_total,
    v_state.readiness, v_state.next_level_id, v_next_since, v_stuck_level, v_stuck_since,
    v_attempts.attempts, v_attempts.passes, v_attempts.board, v_attempts.sign,
    v_days.seconds, v_days.days,
    coalesce(v_streak.current_len, 0), v_streak.current_last, v_streak.best,
    case when v_days.first_day is null then null else v_days.first_day::timestamptz end,
    v_days.last_at,
    v_mock.n, v_mock.passes, v_mock.best_clean, v_mock.best_total, v_mock.last_at, v_signs,
    case when v_state.readiness >= v_lim.ready_readiness then p_now end,
    p_now)
  on conflict (track_id) do update set
    school_id = excluded.school_id,
    levels_done = excluded.levels_done, levels_total = excluded.levels_total,
    readiness = excluded.readiness, next_level_id = excluded.next_level_id,
    next_level_since = excluded.next_level_since,
    stuck_level_id = excluded.stuck_level_id, stuck_since = excluded.stuck_since,
    attempts = excluded.attempts, passes = excluded.passes,
    board_seconds = excluded.board_seconds, sign_seconds = excluded.sign_seconds,
    total_seconds = excluded.total_seconds, practice_days = excluded.practice_days,
    -- The phone's own streak is a floor: a streak kept before events existed counts.
    streak_days = case when ts.blob_streak_last_day is not null
                        and (excluded.streak_last_day is null or ts.blob_streak_last_day > excluded.streak_last_day
                             or (ts.blob_streak_last_day = excluded.streak_last_day and ts.blob_streak_days > excluded.streak_days))
                       then ts.blob_streak_days else excluded.streak_days end,
    streak_last_day = case when ts.blob_streak_last_day is not null
                            and (excluded.streak_last_day is null or ts.blob_streak_last_day > excluded.streak_last_day)
                           then ts.blob_streak_last_day else excluded.streak_last_day end,
    best_streak = greatest(excluded.best_streak, coalesce(ts.blob_best_streak, 0), ts.best_streak),
    first_active_at = excluded.first_active_at, last_active_at = excluded.last_active_at,
    mock_count = excluded.mock_count, mock_passes = excluded.mock_passes,
    mock_best_clean = case when ts.blob_mock_best_clean is not null
                            and (excluded.mock_best_clean is null or ts.blob_mock_best_clean > excluded.mock_best_clean)
                           then ts.blob_mock_best_clean else excluded.mock_best_clean end,
    mock_best_total = case when ts.blob_mock_best_clean is not null
                            and (excluded.mock_best_clean is null or ts.blob_mock_best_clean > excluded.mock_best_clean)
                           then ts.blob_mock_best_total else excluded.mock_best_total end,
    last_mock_at = excluded.last_mock_at, signs_mastered = excluded.signs_mastered,
    ready_at = coalesce(ts.ready_at, excluded.ready_at),
    refreshed_at = excluded.refreshed_at;

  -- Tell the school's dashboard (a data-free message on `school:<id>`) when
  -- something it shows changed: a level, readiness, a mock test, stuck. At
  -- most every 5 minutes for time alone. Never fails the write.
  if v_track.school_id is not null and (
       v_old.track_id is null
       or (v_old.levels_done, v_old.readiness, v_old.mock_count, v_old.stuck_level_id)
          is distinct from (v_state.levels_done, v_state.readiness, v_mock.n, v_stuck_level)
       or v_old.broadcast_at is null or v_old.broadcast_at < p_now - interval '5 minutes') then
    update public.learner_track_summary set broadcast_at = p_now where track_id = p_track_id;
    begin
      execute 'select realtime.send($1, $2, $3, $4)'
        using jsonb_build_object('table', 'learner_track_summary', 'op', 'UPDATE'), 'progress',
              'school:' || v_track.school_id::text, true;
    exception
      when others then
        raise warning '[progress-broadcast] %: % (sqlstate %)', p_track_id, sqlerrm, sqlstate;
    end;
  end if;
end;
$$;

revoke all on function private.nairobi_day(timestamptz) from public;
revoke all on function private.live_streak(integer, date, timestamptz) from public;
revoke all on function private.resolve_levels(text) from public;
revoke all on function private.add_activity(uuid, uuid, timestamptz, integer, integer, integer, integer, integer, integer, integer) from public;
revoke all on function private.apply_learner_event(public.learner_events) from public;
revoke all on function private.track_course_state(uuid, text) from public;
revoke all on function private.refresh_track_summary(uuid, timestamptz) from public;
grant execute on function private.nairobi_day(timestamptz) to service_role;
grant execute on function private.live_streak(integer, date, timestamptz) to service_role;
grant execute on function private.resolve_levels(text) to service_role;
grant execute on function private.add_activity(uuid, uuid, timestamptz, integer, integer, integer, integer, integer, integer, integer) to service_role;
grant execute on function private.apply_learner_event(public.learner_events) to service_role;
grant execute on function private.track_course_state(uuid, text) to service_role;
grant execute on function private.refresh_track_summary(uuid, timestamptz) to service_role;

comment on function private.nairobi_day(timestamptz) is 'The Nairobi day a moment falls in.';
comment on function private.live_streak(integer, date, timestamptz) is 'A streak as it stands today: its days if its last day is today or yesterday, else 0.';
comment on function private.resolve_levels(text) is 'The catalog levels an id names now (itself, or what it was renamed or split into).';
comment on function private.add_activity(uuid, uuid, timestamptz, integer, integer, integer, integer, integer, integer, integer) is 'Adds to one track''s Nairobi day of practice, under the daily cap.';
comment on function private.apply_learner_event(public.learner_events) is 'Applies one event to the progress tables: raises bests, adds counts, keeps firsts.';
comment on function private.track_course_state(uuid, text) is 'Levels done, total, readiness and next level of a track, as the app counts them.';
comment on function private.refresh_track_summary(uuid, timestamptz) is 'Recomputes one track''s summary row from the progress tables.';
