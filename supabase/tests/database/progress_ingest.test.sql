-- ===================================================
-- pgTAP: receiving events from phones (owner, 2026-11-30)
-- ===================================================
-- Offline first: a batch sent twice is stored once; one bad event never
-- holds the rest back; the phone's wrong clock is corrected; old and future
-- times are handled; events land on the right track (signs and guests on the
-- own track, a school track only while its pass ran); caps hold; levels
-- renamed or unknown to the catalog are handled; a deleted account is told.
-- now() is fixed inside the transaction, so times compare exactly.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(32);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

-- One event, as a phone sends it.
create function pg_temp.ev(p_kind text, p_at timestamptz, p_fields jsonb default '{}', p_id uuid default gen_random_uuid())
returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'kind', p_kind, 'at', (extract(epoch from p_at) * 1000)::bigint) || p_fields
$$;
create function pg_temp.send(p_user text, p_events jsonb, p_sent timestamptz default now(), p_caps boolean default true)
returns jsonb language sql as $$
  select private.ingest_learner_events(p_user::uuid, p_sent, p_events, now(), p_caps)
$$;
create function pg_temp.attempt(p_challenge text, p_outcome text default 'passed', p_stars int default 2)
returns jsonb language sql as $$
  select jsonb_build_object('challenge', p_challenge, 'payload', jsonb_build_object(
    'context', 'drill', 'outcome', p_outcome, 'stars', p_stars, 'score', 700, 'ms', 40000,
    'clean', false, 'hinted', false, 'faults', '[]'::jsonb))
$$;
create temp table ch as select id from public.catalog_challenges order by id limit 1;
create function pg_temp.ch() returns text language sql as $$ select id from ch $$;
create function pg_temp.own(p_user text) returns uuid language sql as $$ select private.ensure_own_track(p_user::uuid) $$;

-- When the first batch happened: an hour ago, or yesterday's midday in
-- Nairobi when an hour ago was yesterday (a run between 00:00 and 02:00).
-- Its three events then fall on one Kenyan day whenever the suite runs, so
-- the day's activity is one row.
create function pg_temp.t0() returns timestamptz language sql as $$
  select case
    when (now() at time zone 'Africa/Nairobi')::time < time '02:00'
      then ((now() at time zone 'Africa/Nairobi')::date - 1 + time '12:00') at time zone 'Africa/Nairobi'
    else now() - interval '1 hour'
  end
$$;

-- ── Idempotent: the same batch twice ───────────────────────────────────
create temp table batch as select jsonb_build_array(
  pg_temp.ev('level_completed', pg_temp.t0(), '{"level": "kerbs"}'),
  pg_temp.ev('task_attempt', pg_temp.t0() + interval '10 minutes', pg_temp.attempt(pg_temp.ch())),
  pg_temp.ev('practice_time', pg_temp.t0() + interval '20 minutes', '{"payload": {"surface": "board", "seconds": 300}}')
) as b;
select is(jsonb_array_length(pg_temp.send(pg_temp.w('learner_free'), (select b from batch)) -> 'accepted'), 3,
  'a batch of three good events is accepted');
select is(jsonb_array_length(pg_temp.send(pg_temp.w('learner_free'), (select b from batch)) -> 'accepted'), 3,
  'the same batch again (the answer was lost) is accepted again');
select is((select count(*)::int from public.learner_events where user_id = pg_temp.w('learner_free')::uuid), 3,
  'but stored once');
select is((select attempts from public.learner_task_progress where track_id = pg_temp.own(pg_temp.w('learner_free'))), 1,
  'and counted once');
select is((select board_seconds from public.learner_daily_activity where track_id = pg_temp.own(pg_temp.w('learner_free'))), 300,
  'practice time is counted once');

-- ── One bad event never holds the rest back ────────────────────────────
create temp table mixed as select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('task_attempt', now(), '{"challenge": "x", "payload": {"outcome": "flew"}}', '00000000-0000-4000-8000-000000000001'),
  pg_temp.ev('sign_graded', now(), '{"sign": "W.1", "payload": {"trainer": "pelican", "result": "knew", "box": 9}}', '00000000-0000-4000-8000-000000000002'),
  pg_temp.ev('practice_time', now(), '{"payload": {"surface": "board", "seconds": "lots"}}', '00000000-0000-4000-8000-000000000003'),
  pg_temp.ev('no_such_kind', now(), '{}', '00000000-0000-4000-8000-000000000004'),
  jsonb_build_object('kind', 'level_started', 'at', 1),
  pg_temp.ev('sign_graded', now(), '{"sign": "W.1", "payload": {"trainer": "pelican", "result": "knew", "box": 2}}', '00000000-0000-4000-8000-000000000005')
)) as r;
select is((select jsonb_array_length(r -> 'rejected') from mixed), 4, 'four malformed events are refused, each with a reason');
select is((select r -> 'rejected' -> 0 ->> 'reason' from mixed), 'bad_event', 'the reason is bad_event');
select is((select r -> 'accepted' ->> 0 from mixed), '00000000-0000-4000-8000-000000000005', 'and the good one in the same batch is kept');
select is((select count(*)::int from public.learner_events where id = '00000000-0000-4000-8000-000000000004'), 0,
  'nothing of a refused event is stored');

-- ── Batch and hourly caps ──────────────────────────────────────────────
select is(tests.sqlstate_as('service', format('select private.ingest_learner_events(%L, now(), %L)',
  pg_temp.w('learner_free'), (select jsonb_agg(pg_temp.ev('paywall_seen', now())) from generate_series(1, 201)))), 'P0001',
  'a batch of more than 200 events is refused whole (batch_too_large: the phone halves it)');
insert into public.learner_events (id, user_id, track_id, kind, occurred_at, client_occurred_at, received_at)
select gen_random_uuid(), pg_temp.w('learner_b')::uuid, pg_temp.own(pg_temp.w('learner_b')), 'paywall_seen', now(), now(), now()
  from generate_series(1, 3000);
create temp table capped as select pg_temp.send(pg_temp.w('learner_b'), jsonb_build_array(pg_temp.ev('paywall_seen', now()))) as r;
select is((select r ->> 'retry_after_s' from capped), '600', 'over 3,000 events in an hour: told to come back later');
select is((select jsonb_array_length(r -> 'accepted') + jsonb_array_length(r -> 'rejected') from capped), 0,
  'and the event is neither accepted nor refused, so the phone keeps it');
select is((select jsonb_array_length(pg_temp.send(pg_temp.w('learner_b'), jsonb_build_array(pg_temp.ev('paywall_seen', now())), now(), false) -> 'accepted')), 1,
  'the seeds may pass the cap');

-- ── Time ───────────────────────────────────────────────────────────────
-- The phone's clock is three hours fast: it says it sent the batch three hours from now.
create temp table skew as select '00000000-0000-4000-8000-0000000000a1'::uuid as id;
select pg_temp.send(pg_temp.w('learner_free'),
  jsonb_build_array(pg_temp.ev('paywall_seen', now() + interval '3 hours' - interval '10 minutes', '{}', (select id from skew))),
  now() + interval '3 hours');
select ok((select abs(extract(epoch from occurred_at - (now() - interval '10 minutes'))) < 0.002
             from public.learner_events where id = (select id from skew)),
  'a phone''s wrong clock is corrected from when it says it sent the batch');
select ok((select abs(extract(epoch from client_occurred_at - (now() + interval '3 hours' - interval '10 minutes'))) < 0.002
             from public.learner_events where id = (select id from skew)),
  'and what it said is kept');
select pg_temp.send(pg_temp.w('learner_free'),
  jsonb_build_array(pg_temp.ev('paywall_seen', now() + interval '2 days', '{}', '00000000-0000-4000-8000-0000000000a2')), null);
select is((select occurred_at from public.learner_events where id = '00000000-0000-4000-8000-0000000000a2'), now(),
  'a time in the future is brought back to now');
select is(pg_temp.send(pg_temp.w('learner_free'),
  jsonb_build_array(pg_temp.ev('paywall_seen', now() - interval '61 days', '{}', '00000000-0000-4000-8000-0000000000a3'))) -> 'rejected' -> 0 ->> 'reason',
  'too_old', 'practice older than a pass (60 days) is refused');

-- ── Tracks ─────────────────────────────────────────────────────────────
select is(pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('task_attempt', now(), pg_temp.attempt(pg_temp.ch()) || jsonb_build_object('track', pg_temp.w('track_a1'))))) -> 'rejected' -> 0 ->> 'reason',
  'bad_track', 'nobody records practice on someone else''s track');
select is(pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('task_attempt', now(), pg_temp.attempt(pg_temp.ch()) || jsonb_build_object('track', pg_temp.w('track_a1'))))) -> 'accepted' ->> 0 is not null,
  true, 'board practice goes on the school track while its pass runs');
select is((select count(*)::int from public.learner_events where track_id = pg_temp.w('track_a1')::uuid and kind = 'task_attempt'), 1,
  'and is stored there');
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('sign_graded', now(), jsonb_build_object('sign', 'W.2', 'track', pg_temp.w('track_a1'),
    'payload', '{"trainer": "signs3d", "result": "missed", "box": 0}'::jsonb), '00000000-0000-4000-8000-0000000000b1')));
select is((select track_id from public.learner_events where id = '00000000-0000-4000-8000-0000000000b1'), pg_temp.own(pg_temp.w('learner_a1')),
  'a sign graded on a school pass is the learner''s own (signs are not per pass)');

-- The pass ended yesterday: practice from before still counts, from after does not.
update public.learner_subscriptions set starts_at = now() - interval '61 days', ends_at = now() - interval '1 day'
 where track_id = pg_temp.w('track_a2')::uuid;
select is(pg_temp.send(pg_temp.w('learner_a2'), jsonb_build_array(
  pg_temp.ev('task_attempt', now() - interval '2 days', pg_temp.attempt(pg_temp.ch()) || jsonb_build_object('track', pg_temp.w('track_a2'))))) -> 'accepted' ->> 0 is not null,
  true, 'practice done offline while the school pass still ran is accepted after it ended');
select is(pg_temp.send(pg_temp.w('learner_a2'), jsonb_build_array(
  pg_temp.ev('task_attempt', now() - interval '1 hour', pg_temp.attempt(pg_temp.ch()) || jsonb_build_object('track', pg_temp.w('track_a2'))))) -> 'rejected' -> 0 ->> 'reason',
  'track_ended', 'practice from after the pass ended is refused');

select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('practice_time', now(), jsonb_build_object('guest', true, 'track', pg_temp.w('track_a1'),
    'payload', '{"surface": "board", "seconds": 60}'::jsonb), '00000000-0000-4000-8000-0000000000b2')));
select is((select track_id from public.learner_events where id = '00000000-0000-4000-8000-0000000000b2'), pg_temp.own(pg_temp.w('learner_a1')),
  'a guest''s practice claimed at sign-in lands on the own track, never a school''s');

-- ── Who may send what ──────────────────────────────────────────────────
select is(pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('paywall_seen', now(), jsonb_build_object('user', pg_temp.w('learner_b'))))) -> 'rejected' -> 0 ->> 'reason',
  'wrong_user', 'an event naming another learner is refused');
select pg_temp.send(pg_temp.w('learner_b'), jsonb_build_array(pg_temp.ev('paywall_seen', now(), '{}', (select id from skew))), now(), false);
select is((select user_id from public.learner_events where id = (select id from skew)), pg_temp.w('learner_free')::uuid,
  'someone else''s id sent again changes nothing (and the answer gives nothing away)');
select is(tests.value_as(pg_temp.w('learner_free'), $$select (public.record_learner_events(now(), '[]'::jsonb) ->> 'accepted')$$), '[]',
  'a learner sends through the public function, as themselves');
select is(tests.value_as(pg_temp.w('learner_free'), 'select count(*)::text from public.learner_events'), '0',
  'and cannot read the events table');

-- ── The catalog: renamed and unknown levels ────────────────────────────
select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('level_completed', now(), '{"level": "four-lane"}')));
select is((select count(*)::int from public.learner_level_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')) and level_id in ('four-lane-1-3', 'four-lane-4') and status = 'completed'), 2,
  'finishing a level since split in two completes both parts');
select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('level_completed', now(), '{"level": "a-level-from-the-future"}', '00000000-0000-4000-8000-0000000000c1')));
select is((select derived from public.learner_events where id = '00000000-0000-4000-8000-0000000000c1'), false,
  'a level the catalog does not know yet is kept, not yet counted');
select private.catalog_sync(jsonb_set(
  (select jsonb_build_object('hash', 'x', 'courses', '[]'::jsonb, 'units', '[]'::jsonb, 'challenges', '[]'::jsonb,
          'signs', '[]'::jsonb, 'aliases', '[{"alias": "a-level-from-the-future", "level": "kerbs"}]'::jsonb,
          'levels', '[]'::jsonb)), '{levels}', '[]'));
select is((select derived from public.learner_events where id = '00000000-0000-4000-8000-0000000000c1'), true,
  'once the catalog knows it, it is counted');

-- ── A deleted account ──────────────────────────────────────────────────
create temp table gone as select tests.make_persona('gone') as id;
delete from auth.users where id = (select id from gone);
select is(pg_temp.send((select id::text from gone), jsonb_build_array(pg_temp.ev('paywall_seen', now()))) -> 'rejected' -> 0 ->> 'reason',
  'no_account', 'events from a deleted account are refused for good');

select * from finish();
rollback;
