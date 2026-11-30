-- ===================================================
-- pgTAP: what DriveRush staff see of learning (owner, 2026-11-30)
-- ===================================================
-- Every learner, with or without a school; filters; one learner in full;
-- the platform's numbers; the nightly job (stale summaries, pruning, the
-- daily snapshot). Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(12);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.staff(p_sql text) returns text language sql as $$ select tests.value_as(pg_temp.w('staff'), p_sql) $$;

select private.ingest_learner_events(pg_temp.w('learner_free')::uuid, now(), jsonb_build_array(
  jsonb_build_object('id', gen_random_uuid(), 'kind', 'practice_time', 'at', (extract(epoch from now()) * 1000)::bigint,
                     'payload', '{"surface": "board", "seconds": 600}'::jsonb)), now(), false);

select ok(pg_temp.staff(format('select count(*) from public.admin_list_learners(p_search => %L) where user_id = %L',
  (select email from auth.users where id = pg_temp.w('learner_free')::uuid), pg_temp.w('learner_free')))::int = 1,
  'a learner with no school is listed');
select ok(pg_temp.staff(format('select count(*) from public.admin_list_learners(p_scope => ''none'') where user_id = %L', pg_temp.w('learner_a1')))::int = 0,
  'no school: a school''s learner is left out');
select ok(pg_temp.staff(format('select count(*) from public.admin_list_learners(p_school => %L) where user_id = %L', pg_temp.w('school_a'), pg_temp.w('learner_a1')))::int = 1,
  'one school: its learner is in');
select ok(pg_temp.staff(format('select count(*) from public.admin_list_learners(p_activity => ''active'', p_search => %L) where user_id = %L',
  (select email from auth.users where id = pg_temp.w('learner_free')::uuid), pg_temp.w('learner_free')))::int = 1,
  'practised this week: the one who practised is in');
-- Searched by email: on a seeded database a learner may be past the first page.
select is(pg_temp.staff(format('select string_agg(array_to_string(schools, ''|''), '','') from public.admin_list_learners(p_search => %L) where user_id = %L',
  (select email from auth.users where id = pg_temp.w('learner_a1')::uuid), pg_temp.w('learner_a1'))),
  (select name from public.schools where id = pg_temp.w('school_a')::uuid), 'each learner''s schools are named');

create temp table detail as select pg_temp.staff(format('select public.admin_learner_detail(%L)', pg_temp.w('learner_a1')))::jsonb as d;
select is((select jsonb_array_length(d -> 'tracks') from detail), 2, 'a learner in full: their own track and their school''s');
select is((select d #>> '{tracks,0,school_id}' from detail), null, 'their own track first');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select public.admin_learner_detail(gen_random_uuid())'), 'P0002',
  'an unknown learner is not found');

create temp table metrics as select pg_temp.staff('select public.admin_learning_metrics(30)')::jsonb as m;
select ok((select (m #>> '{activity,today}')::int >= 1 from metrics), 'today''s active learners count the practice');
select is((select jsonb_array_length(m -> 'daily') from metrics), 30, 'one point a day for the period');

-- The nightly job.
update public.learner_track_summary set refreshed_at = null
 where track_id = private.ensure_own_track(pg_temp.w('learner_free')::uuid);
update public.learner_events set received_at = now() - interval '181 days', derived = true
 where user_id = pg_temp.w('learner_free')::uuid;
select is((select format('%s/%s', r ->> 'refreshed', r ->> 'pruned') from (select private.progress_nightly() as r) as x),
  '1/1', 'nightly: a stale summary refreshed, an old event pruned');
select ok(exists (select 1 from public.platform_daily_stats where day = private.nairobi_day(now()) - 1),
  'and yesterday''s numbers are kept');

select * from finish();
rollback;
