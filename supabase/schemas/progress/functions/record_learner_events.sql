-- ===================================================
-- FUNCTIONS: receiving events from phones (owner, 2026-11-30)
-- ===================================================
-- A phone queues events while offline and sends them in batches whenever it
-- can (`app/lib/progress/events/`). Each event carries its own id, made on the
-- phone, so a batch sent twice (the answer lost on a bad connection) is
-- accepted twice and stored once. Each event is accepted or rejected on its
-- own, so one bad event never holds the rest back.
--
-- A batch event (jsonb), as the phone sends it:
--   {"id": uuid, "kind": learner_event_kind, "at": ms since 1970 (the phone's
--    clock), "track": uuid|null, "level": text?, "challenge": text?,
--    "sign": text?, "rev": int?, "payload": {...}, "app": text?,
--    "device": uuid?, "session": uuid?, "guest": bool?, "user": uuid?}
-- The answer: {"accepted": [ids], "rejected": [{"id", "reason"}],
--              "retry_after_s": int|null}
-- Rejections are for good (the phone drops them): bad_event, wrong_user,
-- too_old, bad_track, track_ended, no_account. Events left out of both lists
-- (over the hourly cap) are for later: retry_after_s says when.

-- Whether a jsonb field is a number within bounds (never an error: a CASE
-- guards the cast, since OR does not promise its order).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.valid_event_payload
create or replace function private.json_num_in(p jsonb, p_key text, p_lo numeric, p_hi numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p -> p_key) = 'number'
              then (p ->> p_key)::numeric between p_lo and p_hi
              else false end;
$$;

-- Whether an event's payload has the shape its kind needs (the same rules as
-- `app/schemas/learner-events.ts`).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ingest_learner_events
create or replace function private.valid_event_payload(p_kind public.learner_event_kind, p jsonb)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_fault jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' or pg_column_size(p) > 2048 then
    return false;
  end if;
  -- A theory lesson's go (owner, 2026-12-03): optional everywhere (older
  -- phones send none), a uuid when present.
  if p_kind in ('level_started', 'level_completed', 'block_answered') and p ? 'attempt'
     and (jsonb_typeof(p -> 'attempt') is distinct from 'string'
          or p ->> 'attempt' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    return false;
  end if;
  case p_kind
  when 'level_started', 'paywall_seen' then
    return true;
  when 'offer_shown' then
    -- A pass offer shown (owner, 2026-12-03): where, from the list in
    -- `OfferSurface` (app/lib/pass/offer.ts); `school` when a school's
    -- invite was offered first.
    return coalesce(p ->> 'surface', '') in ('board_wall', 'lesson_wall', 'signs_limit', 'level_done',
                                             'chapter_done', 'streak', 'invite')
       and (not p ? 'school' or jsonb_typeof(p -> 'school') = 'boolean');
  when 'level_completed' then
    if p ? 'right' and not private.json_num_in(p, 'right', 0, 100) then
      return false;
    end if;
    if p ? 'total' and not private.json_num_in(p, 'total', 1, 100) then
      return false;
    end if;
    -- A lesson's end screen: its score and stars.
    if (p ? 'score' and not private.json_num_in(p, 'score', 0, 100))
       or (p ? 'stars' and not private.json_num_in(p, 'stars', 0, 3)) then
      return false;
    end if;
    return coalesce(p ->> 'kind' in ('warmup', 'slides', 'lanes', 'watch', 'drive', 'mock', 'lesson', 'road_test'), true);
  when 'block_answered' then
    -- A block of a theory lesson: {block, hash, score, tries, revealed,
    -- seconds, skills: [{id, box}], attempt?} (`app/lib/lesson/theory-events.ts`).
    if coalesce(p ->> 'block', '') !~ '^[a-z0-9][a-z0-9-]{0,59}$'
       or not private.json_num_in(p, 'score', 0, 100)
       or not private.json_num_in(p, 'tries', 0, 50)
       or (p ? 'seconds' and not private.json_num_in(p, 'seconds', 0, 3600))
       or jsonb_typeof(p -> 'revealed') is distinct from 'boolean'
       or (p ? 'hash' and coalesce(p ->> 'hash', '') !~ '^[0-9a-f]{12}$') then
      return false;
    end if;
    if p ? 'skills' then
      if jsonb_typeof(p -> 'skills') <> 'array' or jsonb_array_length(p -> 'skills') > 10 then
        return false;
      end if;
      for v_fault in select * from jsonb_array_elements(p -> 'skills') loop
        if jsonb_typeof(v_fault) <> 'object'
           or coalesce(v_fault ->> 'id', '') !~ '^[a-z][a-z0-9-]{1,59}$'
           or not private.json_num_in(v_fault, 'box', 0, 5) then
          return false;
        end if;
      end loop;
    end if;
    return true;
  when 'task_attempt' then
    if coalesce(p ->> 'context', '') not in ('level', 'mock', 'drill', 'daily')
       or coalesce(p ->> 'outcome', '') not in ('passed', 'stopped', 'missed', 'abandoned') then
      return false;
    end if;
    if not private.json_num_in(p, 'stars', 0, 3) or not private.json_num_in(p, 'score', 0, 1000)
       or not private.json_num_in(p, 'ms', 0, 3600000) then
      return false;
    end if;
    if (p ? 'hinted' and jsonb_typeof(p -> 'hinted') <> 'boolean')
       or (p ? 'clean' and jsonb_typeof(p -> 'clean') <> 'boolean') then
      return false;
    end if;
    if p ? 'faults' then
      if jsonb_typeof(p -> 'faults') <> 'array' then
        return false;
      end if;
      if jsonb_array_length(p -> 'faults') > 30 then
        return false;
      end if;
      for v_fault in select * from jsonb_array_elements(p -> 'faults') loop
        if jsonb_typeof(v_fault) <> 'object'
           or coalesce(v_fault ->> 'rule', '') !~ '^[a-z_]{1,40}$'
           or coalesce(v_fault ->> 'sev', '') not in ('small', 'serious', 'route') then
          return false;
        end if;
      end loop;
    end if;
    return true;
  when 'mock_finished' then
    if not private.json_num_in(p, 'total', 1, 10) then
      return false;
    end if;
    if not private.json_num_in(p, 'clean', 0, (p ->> 'total')::numeric) then
      return false;
    end if;
    if p ? 'challenges' then
      if jsonb_typeof(p -> 'challenges') <> 'array' then
        return false;
      end if;
      return jsonb_array_length(p -> 'challenges') <= 10;
    end if;
    return true;
  when 'sign_graded' then
    return coalesce(p ->> 'trainer', '') in ('pelican', 'signs3d')
       and coalesce(p ->> 'result', '') in ('knew', 'missed')
       and private.json_num_in(p, 'box', 0, 5);
  when 'drill_graded' then
    -- A theory drill question graded (owner, 2026-12-13): {question,
    -- result, box} (`app/lib/theory-drill-store.ts`).
    return coalesce(p ->> 'question', '') ~ '^[a-z0-9][a-z0-9-]{0,59}$'
       and coalesce(p ->> 'result', '') in ('knew', 'missed')
       and private.json_num_in(p, 'box', 0, 5);
  when 'practice_time' then
    if coalesce(p ->> 'surface', '') not in ('board', 'pelican', 'signs3d', 'theory', 'drill')
       or not private.json_num_in(p, 'seconds', 1, 1800) then
      return false;
    end if;
    return (p ->> 'seconds')::numeric = trunc((p ->> 'seconds')::numeric);
  when 'progress_reset' then
    return coalesce(p ->> 'store', '') in ('board', 'pelican', 'signs3d');
  end case;
  return false;
end;
$$;

-- Receives a batch of events for one learner: checks each, corrects its time
-- for the phone's clock, puts it on the right track, stores it once, and
-- applies what is new to the progress tables (in the order it happened);
-- then refreshes the summaries of the tracks it touched. p_caps false (seeds
-- only) skips the hourly cap.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; private.record_learner_events passes auth.uid())
-- Callers: private.record_learner_events, the seeds, tests
create or replace function private.ingest_learner_events(
  p_user_id uuid,
  p_sent_at timestamptz,
  p_events jsonb,
  p_now timestamptz default now(),
  p_caps boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- A learner sends their own events (the phone's outbox).
--
-- Access:  authenticated (the learner)
-- Guard:   self (the events are stored as auth.uid()'s; a user field that is
--          anyone else's is rejected)
-- Callers: app/database/progress/events.ts (the phone), /api/me/events (the service worker)
create or replace function private.record_learner_events(p_sent_at timestamptz, p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.ingest_learner_events(auth.uid(), p_sent_at, p_events);
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body stores them as auth.uid()'s)
-- Callers: app/database/progress/events.ts
create or replace function public.record_learner_events(p_sent_at timestamptz, p_events jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.record_learner_events(p_sent_at, p_events);
$$;

revoke all on function private.json_num_in(jsonb, text, numeric, numeric) from public;
revoke all on function private.valid_event_payload(public.learner_event_kind, jsonb) from public;
revoke all on function private.ingest_learner_events(uuid, timestamptz, jsonb, timestamptz, boolean) from public;
revoke all on function private.record_learner_events(timestamptz, jsonb) from public;
revoke all on function public.record_learner_events(timestamptz, jsonb) from public;
grant execute on function private.json_num_in(jsonb, text, numeric, numeric) to service_role;
grant execute on function private.valid_event_payload(public.learner_event_kind, jsonb) to service_role;
grant execute on function private.ingest_learner_events(uuid, timestamptz, jsonb, timestamptz, boolean) to service_role;
grant execute on function private.record_learner_events(timestamptz, jsonb) to service_role;
grant execute on function public.record_learner_events(timestamptz, jsonb) to service_role;

comment on function private.json_num_in(jsonb, text, numeric, numeric) is
  'Whether a jsonb field is a number within bounds, never an error.';
comment on function private.valid_event_payload(public.learner_event_kind, jsonb) is
  'Whether an event''s payload has the shape its kind needs.';
comment on function private.ingest_learner_events(uuid, timestamptz, jsonb, timestamptz, boolean) is
  'Receives a batch of one learner''s events: checks, corrects time, picks the track, stores once, derives progress.';
comment on function private.record_learner_events(timestamptz, jsonb) is
  'Learner: sends a batch of their own events from the phone''s queue. Safe to send twice.';
comment on function public.record_learner_events(timestamptz, jsonb) is
  'Learner: sends a batch of their own events from the phone''s queue. Safe to send twice.';
