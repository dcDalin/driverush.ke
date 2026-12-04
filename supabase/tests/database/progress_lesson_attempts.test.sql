-- ===================================================
-- pgTAP: goes at a theory lesson (attempts) and what schools see of them
-- ===================================================
-- The phone names each go at a lesson (`attempt`, a uuid) on its
-- level_started, block_answered and level_completed events (owner,
-- 2026-12-03). Each go becomes a row of learner_lesson_attempts, the same in
-- any order or sent twice; the lesson's row counts its goes and their
-- scores (first, latest, best, mean); a block keeps the sum of its scores.
-- Bad attempts, scores and stars are refused; events without an attempt
-- (older phones) still count. The learner reads their own goes; a school
-- reads its class lesson by lesson and block by block, another school
-- nothing. now() is fixed inside the transaction.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(32);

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
-- A lesson's events, as the phone sends them.
create function pg_temp.started(p_attempt uuid)
returns jsonb language sql as $$
  select jsonb_build_object('level', 'stop-or-give-way',
                            'payload', jsonb_build_object('kind', 'lesson', 'attempt', p_attempt))
$$;
create function pg_temp.answer(p_block text, p_score int, p_attempt uuid, p_revealed boolean default false)
returns jsonb language sql as $$
  select jsonb_build_object('level', 'stop-or-give-way', 'payload', jsonb_strip_nulls(jsonb_build_object(
    'attempt', p_attempt, 'block', p_block,
    'hash', (select content_hash from public.catalog_blocks where level_id = 'stop-or-give-way' and id = p_block),
    'score', p_score, 'tries', case when p_score = 100 then 1 else 2 end, 'revealed', p_revealed,
    'seconds', 10, 'skills', '[]'::jsonb)))
$$;
create function pg_temp.finished(p_attempt uuid, p_score int, p_stars int)
returns jsonb language sql as $$
  select jsonb_build_object('level', 'stop-or-give-way', 'payload', jsonb_build_object(
    'kind', 'lesson', 'attempt', p_attempt, 'score', p_score, 'stars', p_stars))
$$;
create function pg_temp.go(p_attempt uuid)
returns public.learner_lesson_attempts language sql as $$
  select * from public.learner_lesson_attempts where attempt_id = p_attempt
$$;
create function pg_temp.lesson(p_user text)
returns public.learner_lesson_progress language sql as $$
  select * from public.learner_lesson_progress
   where track_id = pg_temp.own(p_user) and level_id = 'stop-or-give-way'
$$;

create temp table ids as select gen_random_uuid() as a1, gen_random_uuid() as a2,
                                gen_random_uuid() as a3, gen_random_uuid() as b1,
                                gen_random_uuid() as dup;
create function pg_temp.id(k text) returns uuid language sql as $$ select (to_jsonb(ids) ->> k)::uuid from ids $$;

-- ── Two goes, the second sent backwards ─────────────────────────────────
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('level_started', now() - interval '30 minutes', pg_temp.started(pg_temp.id('a1'))),
  pg_temp.ev('block_answered', now() - interval '29 minutes', pg_temp.answer('give-way', 100, pg_temp.id('a1'))),
  pg_temp.ev('block_answered', now() - interval '28 minutes', pg_temp.answer('looks', 50, pg_temp.id('a1'), true)),
  pg_temp.ev('level_completed', now() - interval '25 minutes', pg_temp.finished(pg_temp.id('a1'), 60, 1))));
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('level_completed', now() - interval '10 minutes', pg_temp.finished(pg_temp.id('a2'), 90, 3), pg_temp.id('dup'))));
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('block_answered', now() - interval '14 minutes', pg_temp.answer('give-way', 100, pg_temp.id('a2'))),
  pg_temp.ev('level_started', now() - interval '15 minutes', pg_temp.started(pg_temp.id('a2')))));

select is((select count(*)::int from public.learner_lesson_attempts
            where track_id = pg_temp.own(pg_temp.w('learner_a1'))), 2,
  'each go at a lesson is a row, on the own track');
select is((pg_temp.go(pg_temp.id('a1'))).blocks_answered, 2, 'a go counts its blocks answered');
select is(((pg_temp.go(pg_temp.id('a1'))).revealed, (pg_temp.go(pg_temp.id('a1'))).seconds)::text, '(1,20)',
  'the answers it was shown and its seconds');
select is(((pg_temp.go(pg_temp.id('a1'))).score, (pg_temp.go(pg_temp.id('a1'))).stars)::text, '(60,1)',
  'and its end screen''s score and stars');
select ok(abs(extract(epoch from (pg_temp.go(pg_temp.id('a2'))).started_at - (now() - interval '15 minutes'))) < 1,
  'a go sent backwards starts at its earliest event');
select is(((pg_temp.go(pg_temp.id('a2'))).finished_at > (pg_temp.go(pg_temp.id('a2'))).started_at,
           (pg_temp.go(pg_temp.id('a2'))).score, (pg_temp.go(pg_temp.id('a2'))).stars,
           (pg_temp.go(pg_temp.id('a2'))).blocks_answered)::text,
  '(t,90,3,1)',
  'and finishes with its own score, whatever the order');

-- ── Sent twice, finished twice ──────────────────────────────────────────
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('level_completed', now() - interval '10 minutes', pg_temp.finished(pg_temp.id('a2'), 90, 3), pg_temp.id('dup')),
  pg_temp.ev('level_completed', now() - interval '5 minutes', pg_temp.finished(pg_temp.id('a2'), 10, 0))));
select is((abs(extract(epoch from (pg_temp.go(pg_temp.id('a2'))).finished_at - (now() - interval '10 minutes'))) < 1,
           (pg_temp.go(pg_temp.id('a2'))).score)::text,
  '(t,90)',
  'an event sent twice changes nothing, and a go''s first finish keeps its score');

-- ── The lesson counts its goes ─────────────────────────────────────────
select is(((pg_temp.lesson(pg_temp.w('learner_a1'))).attempts, (pg_temp.lesson(pg_temp.w('learner_a1'))).finished_attempts)::text,
  '(2,2)', 'the lesson counts its goes, begun and finished');
select is(((pg_temp.lesson(pg_temp.w('learner_a1'))).first_score, (pg_temp.lesson(pg_temp.w('learner_a1'))).last_score)::text,
  '(60,90)', 'the first finished go''s score and the latest''s');
select is(((pg_temp.lesson(pg_temp.w('learner_a1'))).best_score, (pg_temp.lesson(pg_temp.w('learner_a1'))).average_score)::text,
  '(90,75)', 'the best and the mean of the finished goes');
select pg_temp.send(pg_temp.w('learner_a1'), jsonb_build_array(
  pg_temp.ev('level_started', now() - interval '2 minutes', pg_temp.started(pg_temp.id('a3')))));
select is(((pg_temp.lesson(pg_temp.w('learner_a1'))).attempts, (pg_temp.lesson(pg_temp.w('learner_a1'))).finished_attempts,
           (pg_temp.lesson(pg_temp.w('learner_a1'))).average_score)::text,
  '(3,2,75)', 'a go only begun counts as begun, not in the scores');
select is((select (answers, score_sum)::text from public.learner_block_progress
            where track_id = pg_temp.own(pg_temp.w('learner_a1')) and block_id = 'give-way'),
  '(2,200)', 'a block adds up its scores, so its mean is score_sum / answers');

-- ── Older phones and bad events ────────────────────────────────────────
select pg_temp.send(pg_temp.w('learner_a2'), jsonb_build_array(
  pg_temp.ev('level_started', now() - interval '20 minutes', '{"level": "stop-or-give-way", "payload": {"kind": "lesson"}}'),
  pg_temp.ev('block_answered', now() - interval '19 minutes', pg_temp.answer('give-way', 0, null)),
  pg_temp.ev('block_answered', now() - interval '18 minutes', pg_temp.answer('looks', 100, pg_temp.id('b1')))));
select is((select count(*)::int from public.learner_lesson_attempts where user_id = pg_temp.w('learner_a2')::uuid), 1,
  'events without an attempt make no go (older phones), but still count');
select is((select answers from public.learner_block_progress
            where track_id = pg_temp.own(pg_temp.w('learner_a2')) and block_id = 'give-way'), 1,
  'their block answers count as before');
create temp table bad as select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('level_started', now(), '{"level": "stop-or-give-way", "payload": {"kind": "lesson", "attempt": "not-a-uuid"}}'),
  pg_temp.ev('block_answered', now(), '{"level": "stop-or-give-way", "payload": {"attempt": 12, "block": "looks", "score": 100, "tries": 1, "revealed": false}}'),
  pg_temp.ev('level_completed', now(), jsonb_build_object('level', 'stop-or-give-way', 'payload',
             jsonb_build_object('kind', 'lesson', 'attempt', gen_random_uuid(), 'score', 140, 'stars', 2))),
  pg_temp.ev('level_completed', now(), jsonb_build_object('level', 'stop-or-give-way', 'payload',
             jsonb_build_object('kind', 'lesson', 'attempt', gen_random_uuid(), 'score', 80, 'stars', 4))),
  pg_temp.ev('level_completed', now(), jsonb_build_object('level', 'stop-or-give-way', 'payload',
             jsonb_build_object('kind', 'lesson', 'attempt', upper(gen_random_uuid()::text), 'score', 80, 'stars', 2)))
)) as r;
select is((select jsonb_array_length(r -> 'rejected') from bad), 5,
  'a bad attempt, a score over 100 or 4 stars: refused');
select is((select count(*)::int from bad, jsonb_array_elements(r -> 'rejected') as x where x ->> 'reason' = 'bad_event'), 5,
  'as bad_event');

-- ── Who reads the goes ─────────────────────────────────────────────────
select tests.become(pg_temp.w('learner_a1'));
select is((select count(*)::int from public.learner_lesson_attempts), 3, 'the learner reads their own goes');
select is((select (attempts, best_score, first_score, last_score, average_score, finished_attempts)::text
             from public.my_theory_progress() where level_id = 'stop-or-give-way'),
  '(3,90,60,90,75,2)', 'and their lesson''s goes and scores');
select tests.unbecome();
select tests.become(pg_temp.w('learner_a2'));
select is((select count(*)::int from public.learner_lesson_attempts where user_id <> (select auth.uid())), 0,
  'another learner reads none of them, only their own');
select tests.unbecome();
select tests.become(pg_temp.w('owner_a'));
select is((select count(*)::int from public.learner_lesson_attempts), 0,
  'nor does a school, from the table');
select tests.unbecome();

-- ── What the school sees ───────────────────────────────────────────────
create temp table overview (
  level_id text, title text, unit_id text, unit_title text, learners_started integer,
  learners_finished integer, avg_best_score integer, avg_attempts numeric, avg_first_score integer,
  hardest jsonb);
insert into overview
  select * from jsonb_populate_recordset(null::overview, tests.value_as(pg_temp.w('owner_a'), format(
    $$select jsonb_agg(o)::text from public.school_theory_overview(%L) as o$$, pg_temp.w('school_a')))::jsonb);
select is((select level_id from overview limit 1),
  (select l.id from public.catalog_levels as l join public.catalog_units as u on u.id = l.unit_id
    where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null
    order by u.position, l.position limit 1),
  'the overview runs in course order');
-- The theory course's lessons: board lessons are kind 'lesson' too.
select is((select count(*)::int from overview),
  (select count(*)::int from public.catalog_levels
    where course_id = 'theory' and kind = 'lesson' and retired_at is null),
  'a row for every lesson');
select is((select (learners_started, learners_finished)::text from overview where level_id = 'stop-or-give-way'),
  '(2,1)', 'how many began and finished it');
select is((select (avg_best_score, avg_attempts, avg_first_score)::text from overview where level_id = 'stop-or-give-way'),
  '(90,3.0,60)', 'their mean best score, goes and first score');
select is((select hardest -> 0 from overview where level_id = 'stop-or-give-way'),
  '{"block_id": "give-way", "avg_first_score": 50, "answers": 2}'::jsonb,
  'its hardest block first: the lowest mean first score among two or more');
select is((select jsonb_array_length(hardest) from overview where level_id = 'stop-or-give-way'), 2,
  'only blocks two learners answered');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select (learners_started, learners_finished)::text from public.school_theory_overview(%L, %L) where level_id = 'stop-or-give-way'$$,
  pg_temp.w('school_a'), pg_temp.w('a2'))), '(1,0)',
  'a branch sees its own students');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select (learners_answered, avg_first_score, avg_best_score, avg_tries, revealed_count)::text
      from public.school_theory_lesson(%L, 'stop-or-give-way') where block_id = 'give-way'$$, pg_temp.w('school_a'))),
  '(2,50,50,1.5,0)', 'a lesson block by block: answered, first and best, tries');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select string_agg(block_id || ':' || revealed_count, ',' order by position)
      from public.school_theory_lesson(%L, 'stop-or-give-way') where learners_answered > 0$$, pg_temp.w('school_a'))),
  'give-way:0,looks:1', 'and how many were shown the answer');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_theory_overview(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner is refused');
select is(tests.value_as(pg_temp.w('staff'), format(
  $$select learners_finished::text from public.school_theory_overview(%L) where level_id = 'stop-or-give-way'$$, pg_temp.w('school_a'))),
  '1', 'DriveRush staff read it from the console');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select (select l -> 'attempts' from jsonb_array_elements(public.school_student_detail(%L, %L) -> 'theory' -> 'chapters' -> 0 -> 'lessons') as l
             where l ->> 'id' = 'stop-or-give-way')::text$$, pg_temp.w('school_a'), pg_temp.w('link_a1'))), '3',
  'the student''s page shows each lesson''s goes');

select * from finish();
rollback;
