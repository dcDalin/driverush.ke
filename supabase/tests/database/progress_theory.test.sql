-- ===================================================
-- pgTAP: theory lessons in the progress tables (owner, 2026-12-01)
-- ===================================================
-- The theory course is in the catalog (lessons, blocks, skills); a block
-- answered lands on the learner's own track whatever track the phone names;
-- a block's best counts for its words as they are now (an answer to older
-- words, in any order, never beats one to the current words); skills keep
-- the latest box; a finished lesson fills the summary; theory time counts;
-- the saved theory store is a floor; a school and staff see it; bad block
-- events are refused. now() is fixed inside the transaction.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(31);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.ev(p_kind text, p_at timestamptz, p_fields jsonb default '{}', p_id uuid default gen_random_uuid())
returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'kind', p_kind, 'at', (extract(epoch from p_at) * 1000)::bigint) || p_fields
$$;
create function pg_temp.send(p_user text, p_events jsonb)
returns jsonb language sql as $$
  select private.ingest_learner_events(p_user::uuid, now(), p_events, now(), true)
$$;
create function pg_temp.own(p_user text) returns uuid language sql as $$ select private.ensure_own_track(p_user::uuid) $$;
create function pg_temp.hash(p_level text, p_block text) returns text language sql as $$
  select content_hash from public.catalog_blocks where level_id = p_level and id = p_block
$$;
-- A block answered, as the phone sends it.
create function pg_temp.answer(p_level text, p_block text, p_score int, p_hash text default null,
                               p_skills jsonb default '[]', p_track text default null)
returns jsonb language sql as $$
  select jsonb_build_object('level', p_level, 'track', p_track, 'payload', jsonb_build_object(
    'block', p_block, 'hash', coalesce(p_hash, pg_temp.hash(p_level, p_block)), 'score', p_score,
    'tries', case when p_score = 100 then 1 else 2 end, 'revealed', false, 'seconds', 20,
    'skills', p_skills))
$$;

-- ── The catalog ─────────────────────────────────────────────────────────
select ok((select count(*) from public.catalog_levels where course_id = 'theory' and kind = 'lesson') >= 4,
  'db:reset loads the theory lessons as levels of kind lesson');
select ok((select count(*) from public.catalog_blocks) > 20 and (select count(*) from public.catalog_skills) > 5,
  'with their blocks and the skills they test');
select is((select count(*)::int from public.catalog_blocks where scored and cardinality(skills) = 0), 0,
  'every scored block names its skills');

-- ── A lesson played ────────────────────────────────────────────────────
-- learner_a1 has a school track; the phone names it, theory still goes home.
create temp table school_track as
  select id from public.learner_tracks where user_id = pg_temp.w('learner_a1')::uuid and school_id is not null limit 1;
create temp table played as select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('level_started', now() - interval '20 minutes',
             jsonb_build_object('level', 'stop-or-give-way', 'track', (select id from school_track))),
  pg_temp.ev('block_answered', now() - interval '19 minutes',
             pg_temp.answer('stop-or-give-way', 'give-way', 100, null, '[{"id": "give-way-sign", "box": 1}]',
                            (select id::text from school_track))),
  pg_temp.ev('block_answered', now() - interval '18 minutes',
             pg_temp.answer('stop-or-give-way', 'looks', 50, null, '[{"id": "look-right-left-right", "box": 0}]')),
  pg_temp.ev('practice_time', now() - interval '10 minutes', '{"payload": {"surface": "theory", "seconds": 240}}'),
  pg_temp.ev('level_completed', now() - interval '9 minutes', '{"level": "stop-or-give-way", "payload": {"kind": "lesson"}}')
)) as r;
select is((select jsonb_array_length(r -> 'accepted') from played), 5, 'a lesson''s events are accepted');
select is((select count(*)::int from public.learner_events
            where user_id = pg_temp.w('learner_a1')::uuid and track_id <> pg_temp.own(pg_temp.w('learner_a1'))), 0,
  'and every one is on the learner''s own track, even where the phone named a school track');
select is((select best_score::int from public.learner_block_progress
            where user_id = pg_temp.w('learner_a1')::uuid and block_id = 'give-way'), 100,
  'a block answered keeps its best');
select is((select box::int from public.learner_skill_progress
            where user_id = pg_temp.w('learner_a1')::uuid and skill_id = 'give-way-sign'), 1,
  'a skill keeps the box the phone worked out');
select is((select theory_seconds from public.learner_daily_activity
            where track_id = pg_temp.own(pg_temp.w('learner_a1')) and theory_seconds > 0), 240,
  'theory time is counted on the day');
select is((select theory_done from public.learner_track_summary where track_id = pg_temp.own(pg_temp.w('learner_a1'))), 1,
  'a finished lesson counts on the summary');
select is((select theory_total::int from public.learner_track_summary where track_id = pg_temp.own(pg_temp.w('learner_a1'))),
  (select count(*)::int from public.catalog_levels where course_id = 'theory' and kind = 'lesson'),
  'out of the course''s lessons');
select ok((select theory_score from public.learner_track_summary where track_id = pg_temp.own(pg_temp.w('learner_a1'))) between 1 and 99,
  'and its score is the weighted best of its scored blocks (unanswered ones count 0)');

-- ── A block's words change: older bests stop counting, in any order ────
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('block_answered', now() - interval '5 minutes',
             pg_temp.answer('stop-or-give-way', 'looks', 100, 'aaaaaaaaaaaa'))));
select is((select best_score::int from public.learner_block_progress
            where user_id = pg_temp.w('learner_a1')::uuid and block_id = 'looks'), 50,
  'a higher score on older words does not beat one on the current words');
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('block_answered', now() - interval '30 minutes',
             pg_temp.answer('stop-or-give-way', 'looks', 75))));
select is((select best_score::int from public.learner_block_progress
            where user_id = pg_temp.w('learner_a1')::uuid and block_id = 'looks'), 75,
  'a better score on the current words counts, even arriving late');
select is((select first_score::int from public.learner_block_progress
            where user_id = pg_temp.w('learner_a1')::uuid and block_id = 'looks'), 75,
  'and the first score is the earliest answer''s');
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('block_answered', now() - interval '40 minutes',
             pg_temp.answer('stop-or-give-way', 'give-way', 0, null, '[{"id": "give-way-sign", "box": 4}]'))));
select is((select box::int from public.learner_skill_progress
            where user_id = pg_temp.w('learner_a1')::uuid and skill_id = 'give-way-sign'), 1,
  'a skill''s older box arriving late does not replace the latest');

-- ── Refused and waiting ─────────────────────────────────────────────────
create temp table bad as select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('block_answered', now(), '{"level": "stop-or-give-way", "payload": {"block": "looks", "score": 140, "tries": 1, "revealed": false}}'),
  pg_temp.ev('block_answered', now(), '{"level": "stop-or-give-way", "payload": {"block": "looks", "score": 100, "tries": 1}}'),
  pg_temp.ev('block_answered', now(), '{"payload": {"block": "looks", "score": 100, "tries": 1, "revealed": false}}'),
  pg_temp.ev('block_answered', now(), '{"level": "stop-or-give-way", "payload": {"block": "looks", "score": 100, "tries": 1, "revealed": false, "hash": "NOT-A-HASH"}}')
)) as r;
select is((select jsonb_array_length(r -> 'rejected') from bad), 4,
  'a score over 100, no revealed, no lesson or a bad hash: refused as bad_event');
select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('block_answered', now(), '{"level": "a-lesson-not-shipped", "payload": {"block": "q1", "score": 100, "tries": 1, "revealed": false}}')));
select is((select derived from public.learner_events
            where user_id = pg_temp.w('learner_free')::uuid and level_id = 'a-lesson-not-shipped'), false,
  'a block the catalog does not know yet is kept, waiting (underived)');
select is((select practice_days from public.learner_track_summary where track_id = pg_temp.own(pg_temp.w('learner_a1'))) >= 1, true,
  'theory practice makes a practice day');

-- ── The saved store is a floor ─────────────────────────────────────────
insert into public.learner_progress (user_id, track_id, store, data)
values (pg_temp.w('learner_free')::uuid, pg_temp.own(pg_temp.w('learner_free')), 'theory',
        jsonb_build_object('json', jsonb_build_object('state', jsonb_build_object(
          'lessons', jsonb_build_object('stopping-distance', jsonb_build_object(
            'doneAt', 1764500000000,
            'blocks', jsonb_build_object(
              'formula', jsonb_build_object('score', 100, 'hash', pg_temp.hash('stopping-distance', 'formula')),
              'test-sum', jsonb_build_object('score', 100, 'hash', 'bbbbbbbbbbbb')))),
          'skills', jsonb_build_object('stopping-distance', jsonb_build_object('box', 3, 'lastAt', 1764500000000))))));
select is((select status from public.learner_level_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')) and level_id = 'stopping-distance'), 'completed',
  'a lesson finished on the phone counts from the saved store');
select is((select best_score::int from public.learner_block_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')) and block_id = 'formula'), 100,
  'with each block''s best for its current words');
select is((select count(*)::int from public.learner_block_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')) and block_id = 'test-sum'), 0,
  'and none for words that have since changed');
select is((select box::int from public.learner_skill_progress
            where user_id = pg_temp.w('learner_free')::uuid and skill_id = 'stopping-distance'), 3,
  'and each skill''s box');

-- ── Road tests ──────────────────────────────────────────────────────────
select is((select count(*)::int from public.catalog_levels where kind = 'road_test'),
  (select count(distinct unit_id)::int from public.catalog_levels where course_id = 'theory' and kind <> 'road_test' and retired_at is null),
  'each chapter ends in its road test');
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('level_completed', now() - interval '2 minutes',
             jsonb_build_object('level', 'road-test-reading-the-road', 'track', (select id from school_track),
                                'payload', jsonb_build_object('kind', 'road_test', 'right', 6, 'total', 7)))));
select is((select track_id from public.learner_level_progress
            where user_id = pg_temp.w('learner_a1')::uuid and level_id = 'road-test-reading-the-road'),
  pg_temp.own(pg_temp.w('learner_a1')),
  'a road test passed lands on the own track, even where the phone named a school track');
select is((select road_tests_passed from public.learner_track_summary where track_id = pg_temp.own(pg_temp.w('learner_a1'))), 1,
  'it counts as passed on the summary');
select is((select road_tests_total from public.learner_track_summary where track_id = pg_temp.own(pg_temp.w('learner_a1'))),
  (select count(*)::int from public.catalog_levels where kind = 'road_test'),
  'out of the course''s road tests');
create temp table bad_rt as select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('level_completed', now(), '{"level": "road-test-speed-and-space", "payload": {"kind": "road_test", "right": 500, "total": 7}}'))) as r;
select is((select r -> 'rejected' -> 0 ->> 'reason' from bad_rt), 'bad_event',
  'a road test with an impossible score is refused');
update public.learner_progress set data = jsonb_set(data, '{json,state,roadTests}',
  '{"speed-and-space": {"best": 88, "tries": 1, "passedAt": 1764500000000, "lastAt": 1764500000000}}')
 where user_id = pg_temp.w('learner_free')::uuid and store = 'theory';
select is((select status from public.learner_level_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')) and level_id = 'road-test-speed-and-space'), 'completed',
  'a road test passed on the phone counts from the saved store');

-- ── Who sees it ─────────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select public.school_student_detail(%L, %L) -> 'summary' ->> 'theory_done'$$, pg_temp.w('school_a'), pg_temp.w('link_a1'))), '1',
  'the school sees its student''s theory lessons finished');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select jsonb_array_length(public.school_student_detail(%L, %L) -> 'theory' -> 'chapters')::text$$,
  pg_temp.w('school_a'), pg_temp.w('link_a1'))),
  (select count(*)::text from public.catalog_levels where kind = 'road_test'),
  'and each chapter''s lessons on the student''s page');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select public.school_student_detail(%L, %L) -> 'theory' -> 'chapters' -> 0 -> 'road_test' ->> 'passed'$$,
  pg_temp.w('school_a'), pg_temp.w('link_a1'))), 'true',
  'with each chapter''s road test, passed or not');

select * from finish();
rollback;
