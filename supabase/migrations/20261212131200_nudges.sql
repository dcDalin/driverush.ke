-- The nudges (owner, 2026-12-12): one message a day at most, the most
-- useful one, while a learner is in their month before the NTSA test (the
-- pace to the test date, a streak about to die, a rival who passed them on
-- the week's board, the pass's last day), at 19:00 Nairobi; the week's recap
-- on Monday. Where everyone stands on this week's boards is kept, one row a
-- learner, for "someone passed you"; the phone's streak freezes reach the
-- server. Written by hand from the schema files (the CLI's db diff ignores
-- them: migrations-after-live).
-- ── supabase/schemas/leaderboards/tables/learner_board_standings.sql
create table public.learner_board_standings (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'kenya': everyone listed this week; 'school': the learner's school's board.
  scope text not null check (scope in ('kenya', 'school')),
  -- The school of a 'school' row; the nil uuid on a 'kenya' one (a key part).
  school_key uuid not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  rank integer not null check (rank >= 1),
  points integer not null check (points >= 0),
  -- The place and points the last run saw (another day of the same week).
  prev_rank integer check (prev_rank is null or prev_rank >= 1),
  prev_points integer,
  ranked_on date not null,
  primary key (user_id, scope)
);
-- The rival and the next place up: walk one board by rank.
create index learner_board_standings_board_idx
  on public.learner_board_standings (scope, school_key, rank);

comment on table public.learner_board_standings is
  'Leaderboards: each learner''s place this week (Kenya, their school) and at the last run, for the nudges.';

-- ── supabase/schemas/leaderboards/rls/points_rls.sql (learner_board_standings)
alter table public.learner_board_standings enable row level security;

create policy "learner_board_standings: clients no access"
  on public.learner_board_standings for all to anon, authenticated
  using (false) with check (false);

-- ── supabase/schemas/progress/tables/learner_derived.sql (blob_streak_freezes)
alter table public.learner_track_summary
  add column blob_streak_freezes smallint
    check (blob_streak_freezes is null or blob_streak_freezes between 0 and 10);

-- ── supabase/schemas/progress/functions/progress_blob_merge.sql (private.merge_progress_blob)
create or replace function private.merge_progress_blob()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new jsonb;
  v_old jsonb;
  v_reset timestamptz;
  v_item text;
  v_levels text[];
  v_level text;
  v_key text;
  v_value jsonb;
  v_changed boolean := false;
  v_column text;
  v_at timestamptz;
  v_box smallint;
begin
  if tg_op = 'UPDATE' and new.data is not distinct from old.data then
    return new;
  end if;
  v_new := new.data -> 'json';
  -- An update that marks the row backfilled reads it whole, as new.
  v_old := case when tg_op = 'UPDATE'
                 and not (new.data ? 'backfilled' and not (old.data ? 'backfilled'))
                then old.data -> 'json' end;
  -- Zustand stores keep their fields under "state".
  if v_new ? 'state' then v_new := v_new -> 'state'; end if;
  if v_old ? 'state' then v_old := v_old -> 'state'; end if;
  if jsonb_typeof(v_new) is distinct from 'object' then
    return new;
  end if;
  v_reset := case when jsonb_typeof(v_new -> 'resetAt') = 'number'
                  then to_timestamp((v_new ->> 'resetAt')::double precision / 1000) end;

  if new.store = 'board' then
    -- Levels read, watched or finished, new in this copy.
    for v_item in
      select x from jsonb_array_elements_text(
        case when jsonb_typeof(v_new -> 'learned') = 'array' then v_new -> 'learned' else '[]' end) as x
      except
      select x from jsonb_array_elements_text(
        case when jsonb_typeof(v_old -> 'learned') = 'array' then v_old -> 'learned' else '[]' end) as x
    loop
      if v_item like 'lv:%' then
        v_levels := private.resolve_levels(substr(v_item, 4));
      else
        -- A watch level is saved by its lesson's id.
        select coalesce(array_agg(id), '{}') into v_levels
          from public.catalog_levels where kind = 'watch' and lesson_id = v_item;
      end if;
      foreach v_level in array v_levels loop
        insert into public.learner_level_progress as lp (track_id, user_id, level_id, status, source)
        values (new.track_id, new.user_id, v_level, 'completed', 'blob')
        on conflict (track_id, level_id) do update
          set status = 'completed'
        where lp.status <> 'completed'
          and (lp.reset_at is null or (v_reset is not null and v_reset >= lp.reset_at));
        v_changed := true;
      end loop;
    end loop;

    -- Best stars and scores that changed.
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'bestStars') = 'object' then v_new -> 'bestStars' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'number' or v_value is not distinct from (v_old -> 'bestStars' -> v_key)
         or not exists (select 1 from public.catalog_challenges where id = v_key) then
        continue;
      end if;
      insert into public.learner_task_progress as t (track_id, user_id, challenge_id, best_stars)
      values (new.track_id, new.user_id, v_key, least(3, greatest(0, (v_value)::text::numeric))::smallint)
      on conflict (track_id, challenge_id) do update
        set best_stars = greatest(t.best_stars, excluded.best_stars)
      where t.reset_at is null or (v_reset is not null and v_reset >= t.reset_at);
      v_changed := true;
    end loop;
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'bestScores') = 'object' then v_new -> 'bestScores' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or jsonb_typeof(v_value -> 'score') <> 'number'
         or v_value is not distinct from (v_old -> 'bestScores' -> v_key)
         or not exists (select 1 from public.catalog_challenges where id = v_key) then
        continue;
      end if;
      insert into public.learner_task_progress as t (track_id, user_id, challenge_id, best_score, best_ms)
      values (new.track_id, new.user_id, v_key,
              least(1000, greatest(0, (v_value ->> 'score')::numeric))::smallint,
              case when jsonb_typeof(v_value -> 'ms') = 'number' then (v_value ->> 'ms')::numeric::integer end)
      on conflict (track_id, challenge_id) do update
        set best_score = greatest(t.best_score, excluded.best_score),
            -- The best drive's time, the quicker on a tie (`beats`).
            best_ms = case when excluded.best_score > t.best_score then excluded.best_ms
                           when excluded.best_score = t.best_score then least(t.best_ms, excluded.best_ms)
                           else t.best_ms end
      where t.reset_at is null or (v_reset is not null and v_reset >= t.reset_at);
      v_changed := true;
    end loop;

    -- The best mock test, as the phone kept it.
    if jsonb_typeof(v_new -> 'mockBest') = 'object' and private.json_num_in(v_new -> 'mockBest', 'clean', 0, 10)
       and private.json_num_in(v_new -> 'mockBest', 'total', 1, 10)
       and (v_new -> 'mockBest') is distinct from (v_old -> 'mockBest') then
      insert into public.learner_track_summary as ts (track_id, user_id, blob_mock_best_clean, blob_mock_best_total)
      values (new.track_id, new.user_id, (v_new -> 'mockBest' ->> 'clean')::smallint,
              (v_new -> 'mockBest' ->> 'total')::smallint)
      on conflict (track_id) do update
        set blob_mock_best_clean = excluded.blob_mock_best_clean,
            blob_mock_best_total = excluded.blob_mock_best_total
      where ts.blob_mock_best_clean is null or excluded.blob_mock_best_clean > ts.blob_mock_best_clean;
      v_changed := true;
    end if;

  elsif new.store in ('pelican', 'signs3d') then
    v_column := case new.store when 'pelican' then 'pelican' else 'signs3d' end;
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'progress') = 'object' then v_new -> 'progress' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or not private.json_num_in(v_value, 'box', 0, 5)
         or v_value is not distinct from (v_old -> 'progress' -> v_key) then
        continue;
      end if;
      v_at := case when jsonb_typeof(v_value -> 'lastAt') = 'number'
                   then to_timestamp((v_value ->> 'lastAt')::double precision / 1000) end;
      v_box := (v_value ->> 'box')::numeric::smallint;
      if v_column = 'pelican' then
        insert into public.learner_sign_progress as s (user_id, sign_code, pelican_box, pelican_at, seen, mastered_at, first_seen_at, last_at)
        select new.user_id, c.code, v_box, v_at,
               case when jsonb_typeof(v_value -> 'seen') = 'number' then (v_value ->> 'seen')::numeric::integer else 0 end,
               case when v_box >= 2 then coalesce(v_at, now()) end, v_at, v_at
          from public.catalog_signs as c where c.pelican_id = v_key
        on conflict (user_id, sign_code) do update
          set pelican_box = case when s.pelican_at is null or (excluded.pelican_at is not null and excluded.pelican_at >= s.pelican_at)
                                 then excluded.pelican_box else s.pelican_box end,
              pelican_at = greatest(s.pelican_at, excluded.pelican_at),
              seen = greatest(s.seen, excluded.seen),
              mastered_at = coalesce(s.mastered_at, excluded.mastered_at),
              first_seen_at = least(s.first_seen_at, excluded.first_seen_at),
              last_at = greatest(s.last_at, excluded.last_at);
      else
        insert into public.learner_sign_progress as s (user_id, sign_code, signs3d_box, signs3d_at, seen, mastered_at, first_seen_at, last_at)
        select new.user_id, c.code, v_box, v_at,
               case when jsonb_typeof(v_value -> 'seen') = 'number' then (v_value ->> 'seen')::numeric::integer else 0 end,
               case when v_box >= 2 then coalesce(v_at, now()) end, v_at, v_at
          from public.catalog_signs as c where c.signs3d_id = v_key
        on conflict (user_id, sign_code) do update
          set signs3d_box = case when s.signs3d_at is null or (excluded.signs3d_at is not null and excluded.signs3d_at >= s.signs3d_at)
                                 then excluded.signs3d_box else s.signs3d_box end,
              signs3d_at = greatest(s.signs3d_at, excluded.signs3d_at),
              seen = greatest(s.seen, excluded.seen),
              mastered_at = coalesce(s.mastered_at, excluded.mastered_at),
              first_seen_at = least(s.first_seen_at, excluded.first_seen_at),
              last_at = greatest(s.last_at, excluded.last_at);
      end if;
      v_changed := true;
    end loop;

  elsif new.store = 'streak' then
    if private.json_num_in(v_new, 'days', 0, 100000)
       and coalesce(v_new ->> 'lastDay', '') ~ '^\d{4}-\d{2}-\d{2}$' then
      insert into public.learner_track_summary as ts
        (track_id, user_id, blob_streak_days, blob_streak_last_day, blob_best_streak, blob_streak_freezes)
      values (new.track_id, new.user_id, (v_new ->> 'days')::numeric::integer, (v_new ->> 'lastDay')::date,
              case when private.json_num_in(v_new, 'best', 0, 100000) then (v_new ->> 'best')::numeric::integer end,
              -- The freezes saved (the nudges: a missed day a freeze covers keeps the streak).
              case when private.json_num_in(v_new, 'freezes', 0, 10) then (v_new ->> 'freezes')::numeric::integer
                   else 0 end)
      on conflict (track_id) do update
        set blob_streak_days = excluded.blob_streak_days,
            blob_streak_last_day = excluded.blob_streak_last_day,
            blob_streak_freezes = excluded.blob_streak_freezes,
            blob_best_streak = greatest(ts.blob_best_streak, excluded.blob_best_streak)
      where ts.blob_streak_last_day is null or excluded.blob_streak_last_day >= ts.blob_streak_last_day;
      v_changed := true;
    end if;

  elsif new.store = 'theory' then
    -- Theory (`app/lib/lesson/theory-store.ts`): lessons finished, each
    -- block's best for its words as they are now, each skill's box.
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'lessons') = 'object' then v_new -> 'lessons' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or v_value is not distinct from (v_old -> 'lessons' -> v_key)
         or not exists (select 1 from public.catalog_levels where id = v_key and kind = 'lesson') then
        continue;
      end if;
      if jsonb_typeof(v_value -> 'doneAt') = 'number' then
        insert into public.learner_level_progress as lp (track_id, user_id, level_id, status, source)
        values (new.track_id, new.user_id, v_key, 'completed', 'blob')
        on conflict (track_id, level_id) do update set status = 'completed'
        where lp.status <> 'completed';
      end if;
      insert into public.learner_block_progress as b
        (track_id, user_id, level_id, block_id, best_score, best_hash)
      select new.track_id, new.user_id, v_key, cb.id,
             least(100, greatest(0, (x.value ->> 'score')::numeric))::smallint, cb.content_hash
        from jsonb_each(case when jsonb_typeof(v_value -> 'blocks') = 'object' then v_value -> 'blocks' else '{}' end) as x
        join public.catalog_blocks as cb on cb.level_id = v_key and cb.id = x.key
       where jsonb_typeof(x.value) = 'object'
         and x.value ->> 'hash' = cb.content_hash
         and private.json_num_in(x.value, 'score', 0, 100)
      on conflict (track_id, level_id, block_id) do update
        set best_score = case when b.best_hash is distinct from excluded.best_hash then excluded.best_score
                              else greatest(b.best_score, excluded.best_score) end,
            best_hash = excluded.best_hash
      where b.best_hash is distinct from excluded.best_hash or excluded.best_score > b.best_score;
      v_changed := true;
    end loop;

    -- Each chapter's road test passed (by the chapter's id).
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'roadTests') = 'object' then v_new -> 'roadTests' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or jsonb_typeof(v_value -> 'passedAt') <> 'number'
         or v_value is not distinct from (v_old -> 'roadTests' -> v_key)
         or not exists (select 1 from public.catalog_levels where id = 'road-test-' || v_key and kind = 'road_test') then
        continue;
      end if;
      insert into public.learner_level_progress as lp (track_id, user_id, level_id, status, source)
      values (new.track_id, new.user_id, 'road-test-' || v_key, 'completed', 'blob')
      on conflict (track_id, level_id) do update set status = 'completed'
      where lp.status <> 'completed';
      v_changed := true;
    end loop;

    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'skills') = 'object' then v_new -> 'skills' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or v_value is not distinct from (v_old -> 'skills' -> v_key)
         or not private.json_num_in(v_value, 'box', 0, 5)
         or not exists (select 1 from public.catalog_skills where id = v_key) then
        continue;
      end if;
      v_at := case when jsonb_typeof(v_value -> 'lastAt') = 'number'
                   then to_timestamp((v_value ->> 'lastAt')::double precision / 1000) end;
      insert into public.learner_skill_progress as k (user_id, skill_id, box, box_at, first_at, last_at)
      values (new.user_id, v_key, (v_value ->> 'box')::numeric::smallint, v_at, v_at, v_at)
      on conflict (user_id, skill_id) do update
        set box = excluded.box, box_at = excluded.box_at,
            first_at = least(k.first_at, excluded.first_at),
            last_at = greatest(k.last_at, excluded.last_at)
      where k.box_at is null or (excluded.box_at is not null and excluded.box_at >= k.box_at);
      v_changed := true;
    end loop;

  elsif new.store = 'test' then
    insert into public.learner_track_summary as ts (track_id, user_id, test_date, test_result, test_result_day)
    values (new.track_id, new.user_id,
            case when coalesce(v_new ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then (v_new ->> 'date')::date end,
            case when v_new ->> 'result' in ('passed', 'failed', 'not_yet') then v_new ->> 'result' end,
            case when coalesce(v_new ->> 'resultDay', '') ~ '^\d{4}-\d{2}-\d{2}$' then (v_new ->> 'resultDay')::date end)
    on conflict (track_id) do update
      set test_date = excluded.test_date, test_result = excluded.test_result,
          test_result_day = excluded.test_result_day;
    v_changed := true;
  end if;

  if v_changed then
    perform private.refresh_track_summary(new.track_id);
  end if;
  return new;
end;
$$;


-- ── supabase/schemas/notifications/functions/notification_nudges.sql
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
-- in_app, email} (switches already applied by the caller), one per learner
-- (the dedupe key is the day, so a second nudge the same day is nothing),
-- then one pgmq.send_batch for the emails and one wake of the Edge Function.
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
      (recipient_id, kind, school_id, params, path, dedupe_key, email_state, archived_at)
    select r.user_id, r.kind, null, coalesce(r.params, '{}'::jsonb), r.path,
           'nudge:' || r.user_id::text || ':' || p_today::text,
           case when r.email then 'queued' else 'none' end,
           case when r.in_app then null else clock_timestamp() end
      from jsonb_to_recordset(p_rows) as r(user_id uuid, kind text, params jsonb, path text,
                                           in_app boolean, email boolean)
     where r.in_app or r.email
    on conflict (recipient_id, dedupe_key) do nothing
    returning id, email_state
  )
  select count(*)::integer,
         array_agg(jsonb_build_object('notification_id', m.id)) filter (where m.email_state = 'queued')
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
  ), switched as (
    -- Each kind's switch for them (everywhere, else the kind's default).
    select c.*, coalesce(pg.in_app, k.default_in_app) as in_app,
           coalesce(pg.email, k.default_email) as email
      from cands as c
      join public.notification_kinds as k on k.key = c.kind and k.retired_at is null
      left join public.notification_preferences as pg
        on pg.user_id = c.user_id and pg.kind = c.kind and pg.school_id is null
  ), pick as (
    select distinct on (c.user_id) c.user_id, c.kind, c.params, c.path, c.in_app, c.email
      from switched as c
      join gate as g on g.user_id = c.user_id
      left join ignored as i on i.user_id = c.user_id
     where (c.in_app or c.email)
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
           'path', p.path, 'in_app', p.in_app, 'email', p.email))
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

-- ── supabase/schemas/notifications/functions/notification_follow_ups.sql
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
    -- The day after sign-up is first_drive's; the day after practice with a
    -- streak going is the nudges' (streak_at_risk at 19:00, notification_nudges.sql).
    continue when v_step is null or (not v_row.started and v_step = 1)
               or (v_step = 1 and v_row.streak >= 2);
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
  -- The learners' Monday first (owner, 2026-12-12): where they finished
  -- last week, and a fresh board (notification_nudges.sql).
  v_count := private.notify_week_recap(p_now);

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


comment on function private.notify_weekly(timestamptz) is 'Every Monday: the learners'' week recap, and the school owners'' weekly report.';

-- ── supabase/schemas/notifications/functions/notification_jobs.sql (private.setup_jobs)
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
  perform cron.schedule('payment-daily', '40 2 * * *', 'select private.kick_payment_jobs(''daily'')');
  perform cron.schedule('ledger-recognise', '50 2 * * *', 'select private.ledger_recognise(private.nairobi_date(now()))');
  perform cron.schedule('progress-nightly', '10 3 * * *', 'select private.progress_nightly()');
  perform cron.schedule('prune-job-history', '20 3 * * *', 'select private.prune_job_history()');
end;
$$;


-- ── supabase/schemas/notifications/functions/notification_jobs.sql (private.prune_notifications)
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
                          and n.created_at < p_now - interval '60 days')
                   limit p_batch);
    get diagnostics v_gone = row_count;
    v_total := v_total + v_gone;
    exit when v_gone < p_batch;
  end loop;
  return v_total;
end;
$$;


-- Data, not schema (scripts/db-diff-check.ts leaves it out): the jobs.
select private.setup_jobs();
