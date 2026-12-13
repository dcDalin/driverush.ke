SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.add_activity (
  p_track          uuid,
  p_user           uuid,
  p_at             timestamp with time zone,
  p_board_seconds  integer                  DEFAULT 0,
  p_sign_seconds   integer                  DEFAULT 0,
  p_attempts       integer                  DEFAULT 0,
  p_passes         integer                  DEFAULT 0,
  p_levels         integer                  DEFAULT 0,
  p_signs          integer                  DEFAULT 0,
  p_mocks          integer                  DEFAULT 0,
  p_theory_seconds integer                  DEFAULT 0,
  p_drill_seconds  integer                  DEFAULT 0,
  p_drill          integer                  DEFAULT 0
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_cap integer := (select day_seconds from private.progress_limits());
  v_used integer;
  v_board integer;
  v_sign integer;
  v_theory integer;
  v_drill integer;
begin
  select coalesce(board_seconds + sign_seconds + theory_seconds + drill_seconds, 0) into v_used
    from public.learner_daily_activity
   where track_id = p_track and day = private.nairobi_day(p_at);
  v_used := coalesce(v_used, 0);
  v_board := least(p_board_seconds, greatest(0, v_cap - v_used));
  v_sign := least(p_sign_seconds, greatest(0, v_cap - v_used - v_board));
  v_theory := least(p_theory_seconds, greatest(0, v_cap - v_used - v_board - v_sign));
  v_drill := least(p_drill_seconds, greatest(0, v_cap - v_used - v_board - v_sign - v_theory));

  insert into public.learner_daily_activity as d
    (track_id, user_id, day, board_seconds, sign_seconds, theory_seconds, drill_seconds, attempts,
     passes, levels_done, signs_graded, drill_answered, mocks, first_at, last_at)
  values (p_track, p_user, private.nairobi_day(p_at), v_board, v_sign, v_theory, v_drill, p_attempts,
          p_passes, p_levels, p_signs, p_drill, p_mocks, p_at, p_at)
  on conflict (track_id, day) do update
    set board_seconds = d.board_seconds + v_board,
        sign_seconds = d.sign_seconds + v_sign,
        theory_seconds = d.theory_seconds + v_theory,
        drill_seconds = d.drill_seconds + v_drill,
        attempts = d.attempts + p_attempts,
        passes = d.passes + p_passes,
        levels_done = d.levels_done + p_levels,
        signs_graded = d.signs_graded + p_signs,
        drill_answered = d.drill_answered + p_drill,
        mocks = d.mocks + p_mocks,
        first_at = least(d.first_at, p_at),
        last_at = greatest(d.last_at, p_at);
end;
$function$;

CREATE OR REPLACE FUNCTION private.apply_learner_event (
  p_event public.learner_events
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
  v_hash text;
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
    -- A theory lesson's go begun.
    if p ? 'attempt' then
      perform private.add_lesson_attempt(e.track_id, e.user_id, v_levels[1], (p ->> 'attempt')::uuid,
                                         e.occurred_at);
    end if;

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
    -- A theory lesson's go finished, with its end screen's score and stars.
    if p ? 'attempt' and cardinality(v_levels) > 0 then
      perform private.add_lesson_attempt(
        e.track_id, e.user_id, v_levels[1], (p ->> 'attempt')::uuid, e.occurred_at,
        p_finished => true,
        p_score => case when jsonb_typeof(p -> 'score') = 'number' then round((p ->> 'score')::numeric)::smallint end,
        p_stars => case when jsonb_typeof(p -> 'stars') = 'number' then round((p ->> 'stars')::numeric)::smallint end);
      -- Points: the lesson's score, when it was finished.
      if jsonb_typeof(p -> 'score') = 'number'
         and exists (select 1 from public.catalog_levels where id = v_levels[1] and kind = 'lesson') then
        perform private.raise_points(e.user_id, 'theory', v_levels[1],
                                     private.score_points('theory', (p ->> 'score')::numeric),
                                     e.occurred_at, e.received_at);
      end if;
    end if;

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
          -- The time of the best-scoring drive, the quicker on a tie (as
          -- `beats` in app/lib/board/score.ts), not the quickest ever.
          best_ms = case when t.reset_at is not null and e.occurred_at < t.reset_at then t.best_ms
                         when not v_passed then t.best_ms
                         when excluded.best_score > t.best_score then excluded.best_ms
                         when excluded.best_score = t.best_score then least(t.best_ms, excluded.best_ms)
                         else t.best_ms end,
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
    -- Points (leaderboards/functions/points.sql): the drive's score, when it was driven.
    if v_passed and jsonb_typeof(p -> 'score') = 'number' then
      perform private.raise_points(e.user_id, 'board', e.challenge_id,
                                   private.score_points('board', (p ->> 'score')::numeric),
                                   e.occurred_at, e.received_at);
    end if;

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

  when 'block_answered' then
    if not exists (select 1 from public.catalog_blocks
                    where level_id = e.level_id and id = p ->> 'block') then
      return;
    end if;
    -- A best counts for the block's words as they are now (its content
    -- hash, which the phone sends): an answer to the current words beats a
    -- best scored on older ones, whatever their order.
    select content_hash into v_hash from public.catalog_blocks
     where level_id = e.level_id and id = p ->> 'block';
    insert into public.learner_block_progress as b
      (track_id, user_id, level_id, block_id, answers, score_sum, first_score, best_score, best_hash,
       tries, revealed, seconds, first_at, last_at)
    values (e.track_id, e.user_id, e.level_id, p ->> 'block', 1, (p ->> 'score')::numeric::smallint,
            (p ->> 'score')::numeric::smallint, (p ->> 'score')::numeric::smallint,
            case when coalesce(p ->> 'hash', '') ~ '^[0-9a-f]{12}$' then p ->> 'hash' end,
            (p ->> 'tries')::numeric::integer,
            case when (p ->> 'revealed')::boolean then 1 else 0 end,
            coalesce((p ->> 'seconds')::numeric::integer, 0), e.occurred_at, e.occurred_at)
    on conflict (track_id, level_id, block_id) do update
      set answers = b.answers + 1,
          score_sum = b.score_sum + excluded.score_sum,
          first_score = case when e.occurred_at < b.first_at then excluded.first_score else b.first_score end,
          best_score = case
            when excluded.best_hash is not distinct from v_hash and b.best_hash is distinct from v_hash
              then excluded.best_score
            when b.best_hash is not distinct from v_hash and excluded.best_hash is distinct from v_hash
              then b.best_score
            else greatest(b.best_score, excluded.best_score) end,
          best_hash = case
            when excluded.best_hash is not distinct from v_hash and b.best_hash is distinct from v_hash
              then excluded.best_hash
            when b.best_hash is not distinct from v_hash and excluded.best_hash is distinct from v_hash
              then b.best_hash
            when excluded.best_score > b.best_score then excluded.best_hash
            else b.best_hash end,
          tries = b.tries + excluded.tries,
          revealed = b.revealed + excluded.revealed,
          seconds = b.seconds + excluded.seconds,
          first_at = least(b.first_at, e.occurred_at),
          last_at = greatest(b.last_at, e.occurred_at);

    -- Each skill it tests: the box the phone worked out (the latest wins).
    for v_fault in select * from jsonb_array_elements(coalesce(p -> 'skills', '[]')) loop
      if not exists (select 1 from public.catalog_skills where id = v_fault ->> 'id') then
        continue;
      end if;
      insert into public.learner_skill_progress as k
        (user_id, skill_id, box, box_at, answers, right_first, first_at, last_at)
      values (e.user_id, v_fault ->> 'id', (v_fault ->> 'box')::numeric::smallint, e.occurred_at, 1,
              case when (p ->> 'tries')::numeric <= 1 and (p ->> 'score')::numeric >= 100
                        and not (p ->> 'revealed')::boolean then 1 else 0 end,
              e.occurred_at, e.occurred_at)
      on conflict (user_id, skill_id) do update
        set box = case when k.box_at is null or e.occurred_at >= k.box_at then excluded.box else k.box end,
            box_at = greatest(k.box_at, e.occurred_at),
            answers = k.answers + 1,
            right_first = k.right_first + excluded.right_first,
            first_at = least(k.first_at, e.occurred_at),
            last_at = greatest(k.last_at, e.occurred_at);
    end loop;
    -- The go it was answered in.
    if p ? 'attempt' then
      perform private.add_lesson_attempt(
        e.track_id, e.user_id, e.level_id, (p ->> 'attempt')::uuid, e.occurred_at,
        p_blocks => 1,
        p_revealed => case when (p ->> 'revealed')::boolean then 1 else 0 end,
        p_seconds => coalesce((p ->> 'seconds')::numeric::integer, 0));
    end if;
    perform private.add_activity(e.track_id, e.user_id, e.occurred_at);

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
    elsif p ->> 'surface' = 'theory' then
      perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                   p_theory_seconds => (p ->> 'seconds')::integer);
    elsif p ->> 'surface' = 'drill' then
      perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                   p_drill_seconds => (p ->> 'seconds')::integer);
    else
      perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                   p_sign_seconds => (p ->> 'seconds')::integer);
    end if;

  -- A theory drill question graded (owner, 2026-12-13): counted, nothing
  -- more (the drill's boxes live in its saved store).
  when 'drill_graded' then
    perform private.add_activity(e.track_id, e.user_id, e.occurred_at, p_drill => 1);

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
    -- paywall_seen, offer_shown: kept raw, for the conversion numbers.
    null;
  end case;
end;
$function$;

CREATE OR REPLACE FUNCTION private.ingest_learner_events (
  p_user_id uuid,
  p_sent_at timestamp with time zone,
  p_events  jsonb,
  p_now     timestamp with time zone DEFAULT now(),
  p_caps    boolean                  DEFAULT true
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_lim record;
  v_created timestamptz;
  v_found uuid;
  v_own uuid;
  v_skew interval := interval '0';
  v_room integer;
  v_event jsonb;
  v_id uuid;
  v_kind public.learner_event_kind;
  v_at timestamptz;
  v_client_at timestamptz;
  v_track uuid;
  v_track_row public.learner_tracks;
  v_payload jsonb;
  v_level text;
  v_derived boolean;
  v_accepted uuid[] := '{}'::uuid[];
  v_rejected jsonb := '[]'::jsonb;
  v_new uuid[] := '{}'::uuid[];
  v_inserted uuid;
  v_retry integer;
  v_row public.learner_events;
  v_tracks uuid[] := '{}'::uuid[];
  v_t uuid;
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  select * into v_lim from private.progress_limits();
  if jsonb_typeof(p_events) is distinct from 'array'
     or jsonb_array_length(p_events) > v_lim.event_batch
     or pg_column_size(p_events) > v_lim.event_batch_bytes then
    raise exception 'batch_too_large' using errcode = 'P0001';
  end if;

  -- One learner's batches one at a time (two tabs, a retry racing the first try).
  perform pg_advisory_xact_lock(hashtextextended('learner_events:' || p_user_id::text, 0));

  select id, created_at into v_found, v_created from auth.users where id = p_user_id;
  if v_found is null then
    select coalesce(jsonb_agg(jsonb_build_object('id', e ->> 'id', 'reason', 'no_account')), '[]')
      into v_rejected from jsonb_array_elements(p_events) as e;
    return jsonb_build_object('accepted', '[]'::jsonb, 'rejected', v_rejected, 'retry_after_s', null);
  end if;
  v_own := private.ensure_own_track(p_user_id);

  -- The phone's clock, judged by when it says it sent the batch.
  if p_sent_at is not null and abs(extract(epoch from p_now - p_sent_at)) > 120 then
    v_skew := p_now - p_sent_at;
  end if;

  v_room := case when p_caps then v_lim.event_hourly - (
              select count(*) from public.learner_events
               where user_id = p_user_id and received_at > p_now - interval '1 hour')
            else 2147483647 end;

  for v_event in select * from jsonb_array_elements(p_events) loop
    -- The id first: without one, nothing can be answered.
    if v_event ->> 'id' is null or v_event ->> 'id' !~ uuid_re then
      continue;
    end if;
    v_id := (v_event ->> 'id')::uuid;

    if v_event ? 'user' and v_event ->> 'user' is distinct from p_user_id::text then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'wrong_user');
      continue;
    end if;

    begin
      v_kind := (v_event ->> 'kind')::public.learner_event_kind;
    exception when invalid_text_representation then
      v_kind := null;
    end;
    v_payload := coalesce(v_event -> 'payload', '{}'::jsonb);
    if v_kind is null or jsonb_typeof(v_event -> 'at') is distinct from 'number'
       or (v_event ? 'guest' and jsonb_typeof(v_event -> 'guest') not in ('boolean', 'null'))
       or (v_event ? 'rev' and jsonb_typeof(v_event -> 'rev') not in ('number', 'null'))
       or not private.valid_event_payload(v_kind, v_payload)
       or (v_event ? 'track' and v_event ->> 'track' is not null and v_event ->> 'track' !~ uuid_re)
       or (v_event ->> 'device' is not null and v_event ->> 'device' !~ uuid_re)
       or (v_event ->> 'session' is not null and v_event ->> 'session' !~ uuid_re)
       or (v_kind = 'task_attempt' and coalesce(v_event ->> 'challenge', '') = '')
       or (v_kind = 'sign_graded' and coalesce(v_event ->> 'sign', '') = '')
       or (v_kind in ('level_started', 'level_completed', 'block_answered') and coalesce(v_event ->> 'level', '') = '') then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'bad_event');
      continue;
    end if;

    -- Seen before: accepted again, changes nothing. Another learner's id is
    -- answered the same way, so nothing leaks.
    if exists (select 1 from public.learner_events where id = v_id) then
      v_accepted := v_accepted || v_id;
      continue;
    end if;

    if v_room <= 0 then
      v_retry := 600;
      continue;
    end if;

    -- When it happened, on the server's clock.
    v_client_at := to_timestamp((v_event ->> 'at')::double precision / 1000);
    v_at := v_client_at + v_skew;
    if v_at > p_now then v_at := p_now; end if;
    if v_at < p_now - v_lim.event_max_age then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'too_old');
      continue;
    end if;
    if v_created is not null and v_at < v_created - interval '2 days' then v_at := v_created; end if;

    -- Which track. Signs, theory, the drill, the paywall and offers, sign and theory practice and
    -- a guest's practice are the learner's own; board practice goes where
    -- the phone says, if the track is theirs and its pass ran when it
    -- happened. A board lesson is board practice: only the theory course's
    -- lessons and road tests are the learner's own.
    v_track := null;
    if v_kind in ('sign_graded', 'paywall_seen', 'offer_shown', 'block_answered', 'drill_graded')
       or (v_kind in ('level_started', 'level_completed')
           and exists (select 1 from public.catalog_levels
                        where id = v_event ->> 'level' and course_id = 'theory'
                          and kind in ('lesson', 'road_test')))
       or (v_kind = 'practice_time' and v_payload ->> 'surface' <> 'board')
       or (v_kind = 'progress_reset' and v_payload ->> 'store' <> 'board')
       or coalesce((v_event ->> 'guest')::boolean, false)
       or v_event ->> 'track' is null then
      v_track := v_own;
    else
      select * into v_track_row from public.learner_tracks where id = (v_event ->> 'track')::uuid;
      if v_track_row.id is null or v_track_row.user_id <> p_user_id then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'bad_track');
        continue;
      end if;
      if v_track_row.school_id is not null and not private.track_running_at(v_track_row.id, v_at) then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'track_ended');
        continue;
      end if;
      v_track := v_track_row.id;
    end if;

    v_level := nullif(v_event ->> 'level', '');
    v_derived := case
      when v_kind in ('level_started', 'level_completed') then cardinality(private.resolve_levels(v_level)) > 0
      when v_kind = 'task_attempt' then exists (select 1 from public.catalog_challenges where id = v_event ->> 'challenge')
      when v_kind = 'sign_graded' then exists (select 1 from public.catalog_signs where code = v_event ->> 'sign')
      when v_kind = 'block_answered' then exists (select 1 from public.catalog_blocks
                                                   where level_id = v_event ->> 'level'
                                                     and id = v_payload ->> 'block')
      else true end;

    insert into public.learner_events (
      id, user_id, track_id, kind, level_id, challenge_id, sign_code, level_revision, payload,
      occurred_at, client_occurred_at, received_at, app_version, device_id, session_id, from_guest, derived)
    values (
      v_id, p_user_id, v_track, v_kind, v_level, nullif(v_event ->> 'challenge', ''),
      nullif(v_event ->> 'sign', ''),
      case when private.json_num_in(v_event, 'rev', 1, 1000) then trunc((v_event ->> 'rev')::numeric)::smallint end,
      v_payload, v_at, v_client_at, p_now, left(v_event ->> 'app', 40),
      (v_event ->> 'device')::uuid, (v_event ->> 'session')::uuid,
      coalesce((v_event ->> 'guest')::boolean, false), v_derived)
    on conflict (id) do nothing
    returning id into v_inserted;

    v_accepted := v_accepted || v_id;
    if v_inserted is not null then
      v_room := v_room - 1;
      if v_derived then v_new := v_new || v_inserted; end if;
      if not v_track = any (v_tracks) then v_tracks := v_tracks || v_track; end if;
    end if;
  end loop;

  -- What is new, in the order it happened.
  for v_row in select * from public.learner_events where id = any (v_new) order by occurred_at, id loop
    perform private.apply_learner_event(v_row);
  end loop;

  -- Sign, theory and drill events count on every track's summary (a school
  -- sees signs, theory, the drill and their time too).
  if exists (select 1 from public.learner_events where id = any (v_new)
              and (kind in ('sign_graded', 'block_answered', 'drill_graded')
                   or (kind = 'practice_time' and payload ->> 'surface' <> 'board'))) then
    select coalesce(array_agg(id), '{}') into v_tracks from public.learner_tracks where user_id = p_user_id;
  end if;
  foreach v_t in array v_tracks loop
    perform private.refresh_track_summary(v_t, p_now);
  end loop;

  return jsonb_build_object(
    'accepted', to_jsonb(v_accepted),
    'rejected', v_rejected,
    'retry_after_s', v_retry
  );
end;
$function$;

CREATE OR REPLACE FUNCTION private.leaderboard (
  p_board     text,
  p_period    text,
  p_school_id uuid    DEFAULT NULL::uuid,
  p_limit     integer DEFAULT 50
)
  RETURNS TABLE (
    rank        integer,
    username    text,
    masked      boolean,
    is_private  boolean,
    full_name   text,
    school_name text,
    points      integer,
    is_me       boolean
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_sees_all boolean;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_board is null or p_board not in ('board', 'theory', 'all', 'practice')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  if p_school_id is not null and not private.can_read_school_board(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_sees_all := private.is_staff()
    or (p_school_id is not null and private.is_school_member(p_school_id));
  -- The top in points order straight off the index; ranked among
  -- themselves, which is their rank on the whole board, since everyone with
  -- more points comes before them (ties share a rank: 1, 2, 2, 4).
  return query
    with top as (
      select s.user_id, s.points, s.changed_at
        from private.leaderboard_scores as s
       where s.board = p_board and s.period = p_period
         and (p_period = 'all' or s.week_start = private.points_week(now()))
         and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, now()))
       order by s.points desc, s.changed_at, s.user_id
       limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ),
    ranked as (
      select t.user_id, t.points, t.changed_at,
             (rank() over (order by t.points desc))::integer as rank,
             pr.username::text as username, pr.is_private, pr.full_name,
             (pr.is_private and t.user_id <> auth.uid() and not v_sees_all) as masked
        from top as t
        join public.profiles as pr on pr.id = t.user_id
    )
    select r.rank,
           case when r.masked then private.mask_username(r.username) else r.username end,
           r.masked, r.is_private,
           case when v_sees_all then r.full_name end,
           (select x.school_name from private.leaderboard_school(r.user_id, p_school_id) as x),
           r.points, r.user_id = auth.uid()
      from ranked as r
     order by r.rank, r.changed_at, r.user_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.leaderboard_standing (
  p_user      uuid,
  p_board     text,
  p_period    text,
  p_school_id uuid                     DEFAULT NULL::uuid,
  p_now       timestamp with time zone DEFAULT now()
)
  RETURNS TABLE (
    listed      boolean,
    points      integer,
    rank        integer,
    next_points integer,
    next_rank   integer,
    entrants    integer
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_week date := private.points_week(p_now);
  v_points integer;
  v_above integer;
  v_next integer;
  v_next_above integer;
  v_entrants integer;
begin
  if p_board is null or p_board not in ('board', 'theory', 'all', 'practice')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  select s.points into v_points
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and s.user_id = p_user
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  select count(*)::integer into v_entrants
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  if v_points is null then
    return query select false, null::integer, null::integer, null::integer, null::integer, v_entrants;
    return;
  end if;
  select count(*)::integer, min(s.points) into v_above, v_next
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and s.points > v_points
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  if v_next is not null then
    select count(*)::integer into v_next_above
      from private.leaderboard_scores as s
     where s.board = p_board and s.period = p_period
       and (p_period = 'all' or s.week_start = v_week)
       and s.points > v_next
       and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  end if;
  return query select true, v_points, v_above + 1, v_next, v_next_above + 1, v_entrants;
end;
$function$;

CREATE OR REPLACE FUNCTION private.my_leaderboard_rank (
  p_board     text,
  p_period    text,
  p_school_id uuid DEFAULT NULL::uuid
)
  RETURNS TABLE (
    rank           integer,
    points         integer,
    points_to_next integer,
    next_rank      integer,
    listed         boolean,
    entrants       integer
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_user uuid := auth.uid();
  v_rank integer;
  v_points integer;
  v_next_points integer;
  v_next_rank integer;
  v_entrants integer;
begin
  if v_user is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_board is null or p_board not in ('board', 'theory', 'all', 'practice')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  if p_school_id is not null and not private.can_read_school_board(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select st.rank, st.points, st.next_points, st.next_rank, st.entrants
    into v_rank, v_points, v_next_points, v_next_rank, v_entrants
    from private.leaderboard_standing(v_user, p_board, p_period, p_school_id) as st;

  if v_rank is null then
    -- Not listed: their own points all the same.
    if p_period = 'all' then
      select case p_board when 'board' then p.board_points when 'theory' then p.theory_points
                          when 'practice' then p.practice_points else p.total_points end
        into v_points from public.learner_points as p where p.user_id = v_user;
    else
      select case p_board when 'board' then w.board_gain when 'theory' then w.theory_gain
                          when 'practice' then w.practice_gain else w.total_gain end
        into v_points from public.learner_points_week as w
       where w.user_id = v_user and w.week_start = private.points_week(now());
    end if;
    return query select null::integer, coalesce(v_points, 0), null::integer, null::integer, false, v_entrants;
    return;
  end if;

  return query select v_rank, v_points, v_next_points - v_points, v_next_rank, true, v_entrants;
end;
$function$;

CREATE OR REPLACE FUNCTION private.profile_by_username (
  p_username text
)
  RETURNS TABLE (
    username         text,
    is_private       boolean,
    visible          boolean,
    is_me            boolean,
    full_name        text,
    avatar_url       text,
    member_since     timestamp with time zone,
    points           integer,
    week_points      integer,
    rank             integer,
    week_rank        integer,
    school_name      text,
    practice_minutes integer,
    signs_graded     integer,
    drill_answered   integer
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_p public.profiles;
  v_visible boolean;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_p from public.profiles as p
   where p.username = lower(btrim(coalesce(p_username, '')))::extensions.citext
     and p.onboarded_at is not null;
  if v_p.id is null then
    return;
  end if;
  v_visible := not v_p.is_private or private.can_see_learner(v_p.id);
  if not v_visible then
    return query select private.mask_username(v_p.username::text), true, false, false,
                        null::text, null::text, null::timestamptz, null::integer, null::integer,
                        null::integer, null::integer, null::text, null::integer, null::integer,
                        null::integer;
    return;
  end if;
  return query
    select v_p.username::text, v_p.is_private, true, v_p.id = auth.uid(),
           v_p.full_name, v_p.avatar_url, v_p.created_at,
           coalesce((select lp.total_points from public.learner_points as lp where lp.user_id = v_p.id), 0),
           coalesce((select w.total_gain from public.learner_points_week as w
                      where w.user_id = v_p.id and w.week_start = private.points_week(now())), 0),
           (select st.rank from private.leaderboard_standing(v_p.id, 'all', 'all') as st),
           (select st.rank from private.leaderboard_standing(v_p.id, 'all', 'week') as st),
           (select x.school_name from private.leaderboard_school(v_p.id) as x),
           coalesce((select lp.practice_points from public.learner_points as lp where lp.user_id = v_p.id), 0),
           coalesce(os.signs_graded, 0), coalesce(os.drill_answered, 0)
      from (select 1) as one
      left join public.learner_tracks as t on t.user_id = v_p.id and t.school_id is null
      left join public.learner_track_summary as os on os.track_id = t.id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.refresh_learner_points (
  p_user uuid,
  p_now  timestamp with time zone DEFAULT now()
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.refresh_track_summary (
  p_track_id uuid,
  p_now      timestamp with time zone DEFAULT now()
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
  v_theory record;
  v_attempts record;
begin
  select * into v_track from public.learner_tracks where id = p_track_id;
  if v_track.id is null then return; end if;
  select * into v_lim from private.progress_limits();
  select * into v_old from public.learner_track_summary where track_id = p_track_id;
  select id into v_own from public.learner_tracks where user_id = v_track.user_id and school_id is null;

  -- Theory's lesson, chapter and course rows (own track only), Gonasi's way.
  perform private.refresh_theory_progress(p_track_id, p_now);

  select * into v_state from private.track_course_state(p_track_id);

  -- The days that count for this track: its own, plus sign practice on the
  -- own track (a school sees its learners' signs too). The own track counts
  -- every track of the learner.
  with days as (
    select d.day, sum(d.board_seconds + d.sign_seconds + d.theory_seconds + d.drill_seconds)::integer as seconds,
           max(d.last_at) as last_at
      from public.learner_daily_activity as d
     where d.user_id = v_track.user_id
       and (d.track_id = p_track_id
            or (v_track.school_id is null)
            or (d.track_id = v_own and (d.sign_seconds > 0 or d.signs_graded > 0
                                        or d.theory_seconds > 0 or d.drill_seconds > 0
                                        or d.drill_answered > 0)))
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
         coalesce(sum(board_seconds), 0)::integer as board, coalesce(sum(sign_seconds), 0)::integer as sign,
         coalesce(sum(theory_seconds), 0)::integer as theory,
         coalesce(sum(drill_seconds), 0)::integer as drill,
         coalesce(sum(signs_graded), 0)::integer as signs_graded,
         coalesce(sum(drill_answered), 0)::integer as drill_answered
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

  -- Theory, like signs, is counted on the own track only.
  select null::integer as done, null::integer as total, null::integer as score,
         null::integer as skills_strong, null::integer as skills_total,
         null::integer as road_tests_passed, null::integer as road_tests_total
    into v_theory;
  if v_track.school_id is null then
    select count(*)::integer into v_signs from public.learner_sign_progress
     where user_id = v_track.user_id and mastered;
    select * into v_theory from private.track_theory_state(p_track_id);
  end if;

  insert into public.learner_track_summary as ts (
    track_id, user_id, school_id, levels_done, levels_total, readiness, next_level_id, next_level_since,
    stuck_level_id, stuck_since, attempts, passes, board_seconds, sign_seconds, total_seconds,
    practice_days, streak_days, streak_last_day, best_streak, first_active_at, last_active_at,
    mock_count, mock_passes, mock_best_clean, mock_best_total, last_mock_at, signs_mastered,
    signs_graded, drill_answered, drill_seconds,
    theory_seconds, theory_done, theory_total, theory_score, skills_strong, skills_total,
    road_tests_passed, road_tests_total, ready_at, refreshed_at)
  values (
    p_track_id, v_track.user_id, v_track.school_id, v_state.levels_done, v_state.levels_total,
    v_state.readiness, v_state.next_level_id, v_next_since, v_stuck_level, v_stuck_since,
    v_attempts.attempts, v_attempts.passes, v_attempts.board, v_attempts.sign,
    v_days.seconds, v_days.days,
    coalesce(v_streak.current_len, 0), v_streak.current_last, v_streak.best,
    case when v_days.first_day is null then null else v_days.first_day::timestamptz end,
    v_days.last_at,
    v_mock.n, v_mock.passes, v_mock.best_clean, v_mock.best_total, v_mock.last_at, v_signs,
    -- Trainer practice, like signs, on the own track only.
    case when v_track.school_id is null then v_attempts.signs_graded end,
    case when v_track.school_id is null then v_attempts.drill_answered end,
    case when v_track.school_id is null then v_attempts.drill else 0 end,
    v_attempts.theory, v_theory.done, v_theory.total, v_theory.score, v_theory.skills_strong,
    v_theory.skills_total, v_theory.road_tests_passed, v_theory.road_tests_total,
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
    signs_graded = excluded.signs_graded, drill_answered = excluded.drill_answered,
    drill_seconds = excluded.drill_seconds,
    theory_seconds = excluded.theory_seconds, theory_done = excluded.theory_done,
    theory_total = excluded.theory_total, theory_score = excluded.theory_score,
    skills_strong = excluded.skills_strong, skills_total = excluded.skills_total,
    road_tests_passed = excluded.road_tests_passed, road_tests_total = excluded.road_tests_total,
    ready_at = coalesce(ts.ready_at, excluded.ready_at),
    refreshed_at = excluded.refreshed_at;

  -- The learner's points (leaderboards/functions/points.sql).
  perform private.refresh_learner_points(v_track.user_id, p_now);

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
$function$;

CREATE OR REPLACE FUNCTION private.school_progress_rows (
  p_school_id uuid,
  p_branch_id uuid                     DEFAULT NULL::uuid,
  p_now       timestamp with time zone DEFAULT now(),
  p_when      text                     DEFAULT 'all'::text,
  p_link_id   uuid                     DEFAULT NULL::uuid
)
  RETURNS TABLE (
    link_id                 uuid,
    branch_id               uuid,
    user_id                 uuid,
    email                   extensions.citext,
    full_name               text,
    joined_at               timestamp with time zone,
    track_id                uuid,
    own_track_id            uuid,
    pass_ends_at            timestamp with time zone,
    pass_running            boolean,
    levels_done             integer,
    levels_total            integer,
    readiness               integer,
    next_level_id           text,
    next_level_title        text,
    stuck_level_id          text,
    stuck_level_title       text,
    stuck_since             timestamp with time zone,
    signs_mastered          integer,
    streak_days             integer,
    best_streak             integer,
    practice_days           integer,
    last_active_at          timestamp with time zone,
    total_seconds           integer,
    attempts                integer,
    mock_count              integer,
    mock_best_clean         integer,
    mock_best_total         integer,
    ready                   boolean,
    test_date               date,
    test_result             text,
    source                  public.enrolment_source,
    added_by_name           text,
    theory_done             integer,
    theory_total            integer,
    theory_score            integer,
    skills_strong           integer,
    skills_total            integer,
    road_tests_passed       integer,
    road_tests_total        integer,
    school_enrolled_at      timestamp with time zone,
    school_enrolled_by_name text,
    branch_choice           public.branch_choice,
    signs_graded            integer,
    sign_seconds            integer,
    drill_answered          integer,
    drill_seconds           integer
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.school_report (
  p_school_id uuid,
  p_month     date
)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_now timestamptz := now();
  v_money boolean;
  v_month date := date_trunc('month', coalesce(p_month, private.nairobi_day(now())))::date;
  v_next date;
  v_start timestamptz;
  v_end timestamptz;
  v_upto timestamptz;
  v_ready integer := (select ready_readiness from private.progress_limits());
  v_result jsonb;
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_month > private.nairobi_day(v_now) then
    raise exception 'bad_month' using errcode = '22023';
  end if;
  v_money := private.is_staff() or private.is_school_owner(p_school_id);
  v_next := (v_month + interval '1 month')::date;
  v_start := v_month::timestamp at time zone 'Africa/Nairobi';
  v_end := v_next::timestamp at time zone 'Africa/Nairobi';
  -- The month's end, or now for this month: "still running", "stuck".
  v_upto := least(v_end, v_now);

  with enrolled as (
    -- One row a learner (a learner enrolled twice keeps the latest).
    select distinct on (l.user_id)
           l.id as link_id, l.branch_id, l.user_id,
           coalesce(nullif(btrim(p.full_name), ''), l.email::text) as name,
           l.starts_at >= v_start as joined,
           l.status = 'active' and l.pass_ends_at > v_upto as running,
           t.id as track_id, own.id as own_track_id
      from public.school_student_links as l
      left join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
      left join public.learner_tracks as own on own.user_id = l.user_id and own.school_id is null
      left join public.profiles as p on p.id = l.user_id
     where l.school_id = p_school_id
       and l.status in ('active', 'ended')
       and l.starts_at < v_end
       and coalesce(case when l.status = 'ended' then least(l.ended_at, coalesce(l.pass_ends_at, l.ended_at)) end,
                    l.pass_ends_at) > v_start
     order by l.user_id, l.starts_at desc
  ),
  practice as (
    select e.user_id, sum(d.board_seconds + d.sign_seconds + d.theory_seconds + d.drill_seconds) as seconds
      from enrolled as e
      join public.learner_daily_activity as d on d.track_id in (e.track_id, e.own_track_id)
     where d.day >= v_month and d.day < v_next
     group by e.user_id
  ),
  finished as (
    select e.user_id,
           count(*) filter (where c.kind = 'lesson') as lessons,
           count(*) filter (where c.kind = 'road_test') as road_tests
      from enrolled as e
      join public.learner_level_progress as lp on lp.track_id = e.own_track_id
      join public.catalog_levels as c on c.id = lp.level_id
     where lp.status = 'completed' and c.kind in ('lesson', 'road_test')
       and lp.first_completed_at >= v_start and lp.first_completed_at < v_end
     group by e.user_id
  ),
  gains as (
    select w.user_id, sum(w.total_gain) as gained
      from public.learner_points_week as w
     where w.user_id in (select user_id from enrolled)
       and w.week_start >= v_month and w.week_start < v_next
     group by w.user_id
  ),
  facts as (
    select e.*,
           coalesce(pr.seconds, 0) as seconds,
           coalesce(f.lessons, 0) as lessons,
           coalesce(f.road_tests, 0) as road_tests,
           coalesce(pt.gained, 0) as points,
           coalesce(s.readiness, 0)::integer as readiness,
           (s.ready_at is not null and s.ready_at < v_end)
             or (v_end > v_now and coalesce(s.readiness, 0) >= v_ready) as ready,
           case when e.running and v_end > v_now then sl.title end as stuck_on
      from enrolled as e
      left join practice as pr on pr.user_id = e.user_id
      left join finished as f on f.user_id = e.user_id
      left join gains as pt on pt.user_id = e.user_id
      left join public.learner_track_summary as s on s.track_id = e.track_id
      left join public.catalog_levels as sl on sl.id = s.stuck_level_id
  ),
  sold as (
    select p.branch_id, count(*) as passes, sum(p.amount_kes) as paid,
           sum(p.school_share_kes - coalesce(p.fee_kes, 0)) as earned,
           sum(coalesce(p.fee_kes, 0)) as fees
      from public.payments as p
     where p.school_id = p_school_id and p.status = 'succeeded'
       and p.settled_at >= v_start and p.settled_at < v_end
     group by p.branch_id
  )
  select jsonb_build_object(
    'month', v_month,
    'school_name', (select sc.name from public.schools as sc where sc.id = p_school_id),
    'this_month', v_end > v_now,
    'money_shown', v_money,
    'enrolled', (select count(*) from facts),
    'joined', (select count(*) from facts where joined),
    'active', (select count(*) from facts where seconds > 0),
    'minutes', (select coalesce(round(sum(seconds) / 60.0), 0) from facts),
    'ready', (select count(*) from facts where ready),
    'lessons', (select coalesce(sum(lessons), 0) from facts),
    'road_tests', (select coalesce(sum(road_tests), 0) from facts),
    'passes', (select coalesce(sum(passes), 0) from sold),
    'money', case when v_money then jsonb_build_object(
               'paid_kes', (select coalesce(sum(paid), 0) from sold),
               'fees_kes', (select coalesce(sum(fees), 0) from sold),
               'earned_kes', (select coalesce(sum(earned), 0) from sold)) end,
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('link_id', x.link_id, 'name', x.name, 'branch_id', x.branch_id,
               'points', x.points, 'readiness', x.readiness, 'minutes', round(x.seconds / 60.0)) order by x.n)
        from (select facts.*, row_number() over (order by points desc, readiness desc, seconds desc, name) as n
                from facts where points > 0 or seconds > 0) as x
       where x.n <= 5), '[]'::jsonb),
    'help', coalesce((
      select jsonb_agg(jsonb_build_object('link_id', x.link_id, 'name', x.name, 'branch_id', x.branch_id,
               'reason', case when x.stuck_on is not null then 'stuck'
                              when x.seconds = 0 then 'inactive' else 'little' end,
               'stuck_on', x.stuck_on, 'minutes', round(x.seconds / 60.0)) order by x.n)
        from (select facts.*, row_number() over (order by stuck_on is null, seconds, name) as n
                from facts
               where running and not ready and (stuck_on is not null or seconds < 3600)
                 -- Never on both lists: the top five are doing well.
                 and link_id not in (select t.link_id from facts as t
                                      where t.points > 0 or t.seconds > 0
                                      order by t.points desc, t.readiness desc, t.seconds desc, t.name
                                      limit 5)) as x
       where x.n <= 5), '[]'::jsonb),
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object('branch_id', b.id, 'name', b.name,
               'enrolled', coalesce(y.enrolled, 0), 'joined', coalesce(y.joined, 0),
               'active', coalesce(y.active, 0), 'minutes', coalesce(y.minutes, 0),
               'ready', coalesce(y.ready, 0), 'lessons', coalesce(y.lessons, 0),
               'passes', coalesce(z.passes, 0),
               'paid_kes', case when v_money then coalesce(z.paid, 0) end,
               'earned_kes', case when v_money then coalesce(z.earned, 0) end)
             order by b.name)
        from public.school_branches as b
        left join (select branch_id, count(*) as enrolled, count(*) filter (where joined) as joined,
                          count(*) filter (where seconds > 0) as active,
                          round(sum(seconds) / 60.0) as minutes,
                          count(*) filter (where ready) as ready, sum(lessons) as lessons
                     from facts group by branch_id) as y on y.branch_id = b.id
        left join sold as z on z.branch_id = b.id
       where b.school_id = p_school_id
         and (y.enrolled > 0 or z.passes > 0)), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_student_detail (
  p_school_id uuid,
  p_link_id   uuid
)
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.track_detail (
  p_track_id     uuid,
  p_own_track_id uuid,
  p_joined_at    timestamp with time zone DEFAULT NULL::timestamp WITH time zone,
  p_now          timestamp with time zone DEFAULT now()
)
  RETURNS jsonb
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.track_figures (
  p_track_id     uuid,
  p_own_track_id uuid,
  p_now          timestamp with time zone DEFAULT now()
)
  RETURNS jsonb
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

