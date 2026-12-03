-- ===================================================
-- pgTAP: theory progress rolled up, Gonasi's way (owner, 2026-12-02)
-- ===================================================
-- A learner's theory blocks roll up into lesson, chapter and course rows
-- (private.refresh_theory_progress, from every summary refresh): a block
-- counts by its weight once answered on its words as they are now; a lesson
-- is 100 only once finished; a chapter and the course follow; the course
-- says where to carry on. The learner reads their own lessons
-- (my_theory_progress) and nobody else's; staff read the tables. now() is
-- fixed inside the transaction.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(19);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.ev(p_kind text, p_at timestamptz, p_fields jsonb default '{}')
returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'kind', p_kind,
                            'at', (extract(epoch from p_at) * 1000)::bigint) || p_fields
$$;
create function pg_temp.send(p_user text, p_events jsonb)
returns jsonb language sql as $$
  select private.ingest_learner_events(p_user::uuid, now(), p_events, now(), true)
$$;
create function pg_temp.own(p_user text) returns uuid language sql as $$ select private.ensure_own_track(p_user::uuid) $$;
create function pg_temp.answer(p_block text, p_score int, p_hash text default null)
returns jsonb language sql as $$
  select jsonb_build_object('level', 'stop-or-give-way', 'payload', jsonb_build_object(
    'block', p_block,
    'hash', coalesce(p_hash, (select content_hash from public.catalog_blocks
                               where level_id = 'stop-or-give-way' and id = p_block)),
    'score', p_score, 'tries', 1, 'revealed', false, 'seconds', 10, 'skills', '[]'::jsonb))
$$;
create function pg_temp.lesson(p_user text, p_level text)
returns public.learner_lesson_progress language sql as $$
  select * from public.learner_lesson_progress
   where track_id = pg_temp.own(p_user) and level_id = p_level
$$;
create function pg_temp.course(p_user text)
returns public.learner_course_progress language sql as $$
  select * from public.learner_course_progress
   where track_id = pg_temp.own(p_user) and course_id = 'theory'
$$;

-- ── Nothing begun, nothing written ─────────────────────────────────────
select private.refresh_track_summary(pg_temp.own(pg_temp.w('learner_free')));
select is((select count(*)::int from public.learner_lesson_progress
            where user_id = pg_temp.w('learner_free')::uuid), 0,
  'a learner who has not begun theory has no theory rows');

-- ── Two blocks of lesson 1 (weights 5 and 5, of its whole weight) ────────────────────
select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('block_answered', now() - interval '10 minutes', pg_temp.answer('hook', 0)),
  pg_temp.ev('block_answered', now() - interval '9 minutes', pg_temp.answer('give-way', 100))));
select is((pg_temp.lesson(pg_temp.w('learner_free'), 'stop-or-give-way')).completed_weight, 10,
  'the weight of the blocks answered is counted');
select is((pg_temp.lesson(pg_temp.w('learner_free'), 'stop-or-give-way')).total_weight,
  (select sum(weight)::int from public.catalog_blocks where level_id = 'stop-or-give-way' and retired_at is null),
  'of the lesson''s whole weight');
select is((pg_temp.lesson(pg_temp.w('learner_free'), 'stop-or-give-way')).progress_percentage::int,
  (select floor(1000.0 / sum(weight))::int from public.catalog_blocks
    where level_id = 'stop-or-give-way' and retired_at is null),
  'as a percentage, rounded down');
select is((pg_temp.lesson(pg_temp.w('learner_free'), 'stop-or-give-way')).is_completed, false,
  'and the lesson is not finished');
select is((select count(*)::int from public.learner_lesson_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free'))),
  (select count(*)::int from public.catalog_levels where course_id = 'theory' and kind = 'lesson' and retired_at is null),
  'every lesson of the course has a row once theory is begun');

-- ── An answer to older words does not count ────────────────────────────
select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('block_answered', now() - interval '8 minutes', pg_temp.answer('two-signs', 0, 'aaaaaaaaaaaa'))));
select is((pg_temp.lesson(pg_temp.w('learner_free'), 'stop-or-give-way')).completed_weight, 10,
  'a block answered on words since changed adds nothing');

-- ── The chapter and the course follow ──────────────────────────────────
select is((select completed_weight from public.learner_chapter_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')) and unit_id = 'reading-the-road'), 10,
  'the chapter adds up its lessons'' weight');
select ok((select progress_percentage from public.learner_chapter_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')) and unit_id = 'reading-the-road') between 1 and 27,
  'so its share is smaller than the lesson''s');
select is((pg_temp.course(pg_temp.w('learner_free'))).continue_level_id, 'stop-or-give-way',
  'the course carries on at the first lesson not finished');

-- ── Lesson 1 finished ──────────────────────────────────────────────────
select pg_temp.send(pg_temp.w('learner_free'), jsonb_build_array(
  pg_temp.ev('level_completed', now() - interval '5 minutes',
             '{"level": "stop-or-give-way", "payload": {"kind": "lesson"}}'::jsonb)));
select is((pg_temp.lesson(pg_temp.w('learner_free'), 'stop-or-give-way')).progress_percentage::int, 100,
  'a finished lesson is 100');
select ok((pg_temp.lesson(pg_temp.w('learner_free'), 'stop-or-give-way')).is_completed
          and (pg_temp.lesson(pg_temp.w('learner_free'), 'stop-or-give-way')).completed_at is not null,
  'finished, with when');
select is((select completed_lessons from public.learner_chapter_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')) and unit_id = 'reading-the-road'), 1,
  'the chapter counts it');
select is((pg_temp.course(pg_temp.w('learner_free'))).continue_level_id, 'red-amber-green',
  'and the course carries on at the next lesson');
select is((pg_temp.course(pg_temp.w('learner_free'))).completed_lessons, 1,
  'the course counts it too');

-- ── Who reads it ───────────────────────────────────────────────────────
select tests.become(pg_temp.w('learner_free'));
select is((select progress_percentage::int from public.my_theory_progress() where level_id = 'stop-or-give-way'), 100,
  'the learner reads their own lessons');
select tests.unbecome();
select tests.become(pg_temp.w('learner_b'));
select is((select count(*)::int from public.my_theory_progress() where progress_percentage > 0), 0,
  'and another learner reads none of them');
select is((select count(*)::int from public.learner_lesson_progress), 0,
  'nor the table itself');
select tests.unbecome();
select tests.become('anon');
select throws_ok('select * from public.my_theory_progress()', '42501', null,
  'a guest cannot ask');
select tests.unbecome();

select * from finish();
rollback;
