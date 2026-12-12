-- ===================================================
-- FUNCTIONS: the saved stores as a floor (owner, 2026-11-30)
-- ===================================================
-- Each phone still saves its stores whole (`learner_progress`, the device's
-- copy for a new phone). Whatever a saved store shows as done or best is
-- also folded into the progress tables, raising and never lowering. That
-- keeps the tables right for an app built before events, fills them from
-- progress saved before events existed (the backfill), and fills a school's
-- track when the learner's board is copied to it on joining ("done before
-- joining": no completion date). Only what changed between the old and new
-- copy is read, so the phone's save every few seconds costs little.

-- Folds what changed in one saved store into the progress tables, then
-- refreshes its track's summary.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on learner_progress (insert, update of data); private.backfill_progress_tables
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

-- Folds every saved store into the progress tables, as if each had just been
-- saved: the one-time backfill on a database that had progress before
-- events. Safe to run again (the merge only raises).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: a migration or an operator, once, on a hosted database
create or replace function private.backfill_progress_tables()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
begin
  -- Touching each row runs the merge with nothing before it.
  update public.learner_progress set data = jsonb_set(data, '{backfilled}', 'true'::jsonb)
   where not (data ? 'backfilled');
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Tells the learner's other phones that progress was saved (a data-free
-- message on their private `user:<id>` topic); they pull and merge. Never
-- fails the save.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on learner_progress (insert, update of data)
create or replace function private.broadcast_progress_saved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.data is not distinct from old.data then
    return null;
  end if;
  begin
    execute 'select realtime.send($1, $2, $3, $4)'
      using jsonb_build_object('store', new.store), 'progress', 'user:' || new.user_id::text, true;
  exception
    when others then
      raise warning '[progress-saved] %: % (sqlstate %)', new.user_id, sqlerrm, sqlstate;
  end;
  return null;
end;
$$;

revoke all on function private.broadcast_progress_saved() from public;
grant execute on function private.broadcast_progress_saved() to service_role;
comment on function private.broadcast_progress_saved() is
  'Trigger: a data-free message to the learner''s other phones that a store was saved.';

revoke all on function private.merge_progress_blob() from public;
revoke all on function private.backfill_progress_tables() from public;
grant execute on function private.merge_progress_blob() to service_role;
grant execute on function private.backfill_progress_tables() to service_role;

comment on function private.merge_progress_blob() is
  'Trigger: folds what changed in a saved store into the progress tables, raising and never lowering.';
comment on function private.backfill_progress_tables() is
  'Folds every saved store into the progress tables once (a database with progress from before events).';
