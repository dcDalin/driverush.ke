-- ===================================================
-- pgTAP: turning events into progress (owner, 2026-11-30)
-- ===================================================
-- Counts add up and bests only rise; the same events in another order give
-- the same rows; a reset is a floor in time; a sign follows its latest grade
-- per trainer; streaks count Nairobi days; readiness matches the app's rule;
-- stuck and the daily cap; and the saved stores raise the tables, never
-- lower them, and fill a school's track as "done before joining".
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(39);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.ev(p_kind text, p_at timestamptz, p_fields jsonb default '{}')
returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'kind', p_kind, 'at', (extract(epoch from p_at) * 1000)::bigint) || p_fields
$$;
create function pg_temp.send(p_user uuid, p_events jsonb) returns jsonb language sql as $$
  select private.ingest_learner_events(p_user, now(), p_events, now(), false)
$$;
create function pg_temp.attempt(p_ch text, p_outcome text, p_stars int, p_score int, p_ms int, p_faults jsonb default '[]')
returns jsonb language sql as $$
  select jsonb_build_object('challenge', p_ch, 'payload', jsonb_build_object(
    'context', 'level', 'outcome', p_outcome, 'stars', p_stars, 'score', p_score, 'ms', p_ms,
    'clean', p_faults = '[]'::jsonb, 'hinted', false, 'faults', p_faults))
$$;
create function pg_temp.person(p_label text) returns uuid language sql as $$
  select tests.make_persona(p_label, null, true, p_label || '@derive.test')
$$;
create function pg_temp.own(p_user uuid) returns uuid language sql as $$ select private.ensure_own_track(p_user) $$;
create function pg_temp.summary(p_user uuid) returns public.learner_track_summary language sql as $$
  select * from public.learner_track_summary where track_id = private.ensure_own_track(p_user)
$$;
-- The first two driving levels' tasks, in course order.
create temp table drives as
  select l.id as level_id, l.challenge_id, row_number() over (order by l.position) as k
    from public.catalog_levels as l where l.kind = 'drive' and l.retired_at is null;
create function pg_temp.task(p_k int) returns text language sql as $$ select challenge_id from drives where k = p_k $$;

create temp table p (k text primary key, id uuid);
insert into p values ('ann', pg_temp.person('ann')), ('ben', pg_temp.person('ben')), ('cat', pg_temp.person('cat')),
                     ('dan', pg_temp.person('dan')), ('eve', pg_temp.person('eve'));
create function pg_temp.p(k text) returns uuid language sql as $$ select id from p where p.k = $1 $$;

-- ── Counts add up; bests only rise ─────────────────────────────────────
create temp table seq as select jsonb_build_array(
  pg_temp.ev('task_attempt', now() - interval '3 hours', pg_temp.attempt(pg_temp.task(1), 'stopped', 0, 0, 20000,
    '[{"rule": "solid_line", "sev": "serious"}]')),
  pg_temp.ev('task_attempt', now() - interval '2 hours', pg_temp.attempt(pg_temp.task(1), 'passed', 3, 900, 30000)),
  pg_temp.ev('task_attempt', now() - interval '1 hour', pg_temp.attempt(pg_temp.task(1), 'passed', 1, 400, 50000,
    '[{"rule": "signal_late", "sev": "small"}]')),
  pg_temp.ev('level_completed', now() - interval '2 hours', jsonb_build_object('level', (select level_id from drives where k = 1), 'rev', 1)),
  pg_temp.ev('level_completed', now() - interval '1 hour', jsonb_build_object('level', (select level_id from drives where k = 1), 'rev', 2))
) as s;
select pg_temp.send(pg_temp.p('ann'), (select s from seq));
create function pg_temp.t(p_user uuid, p_k int) returns public.learner_task_progress language sql as $$
  select * from public.learner_task_progress where track_id = private.ensure_own_track(p_user) and challenge_id = pg_temp.task(p_k)
$$;
select is((pg_temp.t(pg_temp.p('ann'), 1)).attempts, 3, 'every attempt counts');
select is((pg_temp.t(pg_temp.p('ann'), 1)).passes, 2, 'passes count');
select is((pg_temp.t(pg_temp.p('ann'), 1)).best_stars, 3::smallint, 'the best stars stay after a worse pass');
select is((pg_temp.t(pg_temp.p('ann'), 1)).best_score, 900::smallint, 'and the best score');
select is((pg_temp.t(pg_temp.p('ann'), 1)).best_ms, 30000, 'and the quickest time of a pass');
select ok(abs(extract(epoch from (pg_temp.t(pg_temp.p('ann'), 1)).first_passed_at - (now() - interval '2 hours'))) < 0.002,
  'the first pass is remembered');
select is((select string_agg(rule || ':' || count, ',' order by rule) from public.learner_rule_faults
            where track_id = pg_temp.own(pg_temp.p('ann'))), 'signal_late:1,solid_line:1', 'mistakes are counted by road rule');
select is((select completions from public.learner_level_progress
            where track_id = pg_temp.own(pg_temp.p('ann')) and level_id = (select level_id from drives where k = 1)), 2,
  'finishing a level twice counts two completions');
select is((select abs(extract(epoch from first_completed_at - (now() - interval '2 hours'))) < 0.002 and completed_revision = 1 and last_revision = 2
             from public.learner_level_progress
            where track_id = pg_temp.own(pg_temp.p('ann')) and level_id = (select level_id from drives where k = 1)), true,
  'it keeps the first completion and its revision, and the latest revision seen');
select is((select sum(levels_done)::int from public.learner_daily_activity where track_id = pg_temp.own(pg_temp.p('ann'))), 1,
  'a level counts as newly done on one day only');

-- ── The same events in any order give the same rows ────────────────────
select pg_temp.send(pg_temp.p('ben'), (select jsonb_agg(jsonb_set(x, '{id}', to_jsonb(gen_random_uuid())) order by random())
   from jsonb_array_elements((select s from seq)) as x));
select is((select row(attempts, passes, best_stars, best_score, best_ms, faults, first_passed_at)::text from pg_temp.t(pg_temp.p('ben'), 1)),
          (select row(attempts, passes, best_stars, best_score, best_ms, faults, first_passed_at)::text from pg_temp.t(pg_temp.p('ann'), 1)),
  'events arriving in another order (two phones, a late queue) give the same task row');
select is((select levels_done from pg_temp.summary(pg_temp.p('ben'))), (select levels_done from pg_temp.summary(pg_temp.p('ann'))),
  'and the same summary');

-- ── A reset is a floor in time ─────────────────────────────────────────
select pg_temp.send(pg_temp.p('ann'), jsonb_build_array(
  pg_temp.ev('progress_reset', now() - interval '30 minutes', '{"payload": {"store": "board"}}')));
select is((pg_temp.t(pg_temp.p('ann'), 1)).best_stars, 0::smallint, 'a board reset clears the bests');
select is((pg_temp.t(pg_temp.p('ann'), 1)).attempts, 3, 'but keeps the history of attempts');
select pg_temp.send(pg_temp.p('ann'), jsonb_build_array(
  pg_temp.ev('task_attempt', now() - interval '45 minutes', pg_temp.attempt(pg_temp.task(1), 'passed', 3, 950, 20000))));
select is((pg_temp.t(pg_temp.p('ann'), 1)).best_stars, 0::smallint,
  'an older pass arriving late (another phone was offline) does not undo the reset');
select pg_temp.send(pg_temp.p('ann'), jsonb_build_array(
  pg_temp.ev('task_attempt', now() - interval '5 minutes', pg_temp.attempt(pg_temp.task(1), 'passed', 2, 600, 40000))));
select is((pg_temp.t(pg_temp.p('ann'), 1)).best_stars, 2::smallint, 'a pass after the reset counts');
select is((select resets from pg_temp.summary(pg_temp.p('ann'))), 1, 'and the reset is counted (a struggle sign)');

-- ── Signs: the latest grade per trainer ────────────────────────────────
select pg_temp.send(pg_temp.p('cat'), jsonb_build_array(
  pg_temp.ev('sign_graded', now() - interval '1 hour', '{"sign": "W.1", "payload": {"trainer": "pelican", "result": "knew", "box": 3}}'),
  pg_temp.ev('sign_graded', now() - interval '2 hours', '{"sign": "W.1", "payload": {"trainer": "pelican", "result": "missed", "box": 0}}'),
  pg_temp.ev('sign_graded', now() - interval '3 hours', '{"sign": "W.1", "payload": {"trainer": "signs3d", "result": "knew", "box": 1}}')));
select is((select pelican_box from public.learner_sign_progress where user_id = pg_temp.p('cat') and sign_code = 'W.1'), 3::smallint,
  'a sign follows its latest grade in each trainer, whatever order they arrive in');
select is((select mastered from public.learner_sign_progress where user_id = pg_temp.p('cat') and sign_code = 'W.1'), true,
  'mastered in either trainer is mastered');
select is((select seen || '/' || knew || '/' || missed from public.learner_sign_progress where user_id = pg_temp.p('cat') and sign_code = 'W.1'),
  '3/2/1', 'each grade is counted');
select is((select signs_mastered from pg_temp.summary(pg_temp.p('cat'))), 1, 'one sign mastered, counted once across both trainers');
select pg_temp.send(pg_temp.p('cat'), jsonb_build_array(
  pg_temp.ev('progress_reset', now() - interval '10 minutes', '{"payload": {"store": "pelican"}}')));
select is((select mastered from public.learner_sign_progress where user_id = pg_temp.p('cat') and sign_code = 'W.1'), false,
  'resetting one trainer clears its boxes');

-- ── Streaks count Nairobi days ─────────────────────────────────────────
-- 21:30 UTC is 00:30 the next day in Nairobi.
select pg_temp.send(pg_temp.p('dan'), jsonb_build_array(
  pg_temp.ev('practice_time', date_trunc('day', now()) - interval '2 hours 30 minutes', '{"payload": {"surface": "board", "seconds": 120}}'),
  pg_temp.ev('practice_time', date_trunc('day', now()) - interval '1 day 2 hours 30 minutes', '{"payload": {"surface": "board", "seconds": 120}}'),
  pg_temp.ev('practice_time', date_trunc('day', now()) - interval '2 days 2 hours 30 minutes', '{"payload": {"surface": "pelican", "seconds": 120}}'),
  pg_temp.ev('practice_time', date_trunc('day', now()) - interval '5 days', '{"payload": {"surface": "board", "seconds": 120}}')));
select is((select count(*)::int from public.learner_daily_activity where track_id = pg_temp.own(pg_temp.p('dan'))), 4,
  'practice is grouped by Nairobi day');
select is((select day from public.learner_daily_activity where track_id = pg_temp.own(pg_temp.p('dan')) order by day desc limit 1),
  private.nairobi_day(date_trunc('day', now()) - interval '2 hours 30 minutes'),
  'half past nine at night UTC is the next day in Nairobi');
select is((select streak_days from pg_temp.summary(pg_temp.p('dan'))), 3, 'three days in a row make a streak of 3');
select is((select best_streak from pg_temp.summary(pg_temp.p('dan'))), 3, 'and the best streak');
select is(private.live_streak(3, private.nairobi_day(now()) - 2), 0, 'a streak whose last day was two days ago has ended');
select is(private.live_streak(3, private.nairobi_day(now()) - 1), 3, 'one that ended yesterday still stands today');

-- ── The daily cap on counted practice ──────────────────────────────────
-- At noon yesterday in Nairobi, so the twenty sessions are always one day,
-- whatever the hour the test runs (a run just after midnight split them).
select pg_temp.send(pg_temp.p('dan'), (select jsonb_agg(pg_temp.ev('practice_time',
  ((private.nairobi_day(now()) - 1)::timestamp + interval '12 hours') at time zone 'Africa/Nairobi' - make_interval(mins => g),
  '{"payload": {"surface": "board", "seconds": 1800}}')) from generate_series(1, 20) as g));
select is((select board_seconds + sign_seconds from public.learner_daily_activity
            where track_id = pg_temp.own(pg_temp.p('dan')) and day = private.nairobi_day(now()) - 1), 28800,
  'no more than 8 hours of practice count in one day');

-- ── Readiness, as the app counts it ────────────────────────────────────
select pg_temp.send(pg_temp.p('eve'), jsonb_build_array(
  pg_temp.ev('task_attempt', now(), pg_temp.attempt(pg_temp.task(1), 'passed', 2, 500, 40000))));
select is((select levels_done from pg_temp.summary(pg_temp.p('eve'))), 2,
  'one driving pass is two levels done: its level and the warm-up (anyone who passed has had a first drive)');
select is((select readiness from pg_temp.summary(pg_temp.p('eve'))),
  -- Over the board's own levels: the theory course's lessons are not in it.
  round((1 + 2.0 / 3) / (select count(*) from public.catalog_levels where course_id = 'board' and retired_at is null and kind <> 'mock') * 100)::smallint,
  'readiness counts a drive by its stars out of 3 and every other level in full');
select is((select next_level_id from pg_temp.summary(pg_temp.p('eve'))),
  (select id from public.catalog_levels where course_id = 'board' and retired_at is null and kind <> 'mock' and id <> 'first-drive' order by position limit 1),
  'the next level is the first not done');

-- ── Stuck ──────────────────────────────────────────────────────────────
-- Make Eve's next level a driving one: every level before the second drive done.
select pg_temp.send(pg_temp.p('eve'), (select jsonb_agg(pg_temp.ev('level_completed', now(), jsonb_build_object('level', l.id)))
   from public.catalog_levels as l
  where l.retired_at is null and l.kind not in ('mock', 'drive')
    and l.position < (select position from public.catalog_levels where id = (select level_id from drives where k = 2))));
select pg_temp.send(pg_temp.p('eve'), (select jsonb_agg(pg_temp.ev('task_attempt', now() - make_interval(mins => g),
  pg_temp.attempt(pg_temp.task(2), 'missed', 0, 0, 30000))) from generate_series(1, 3) as g));
select is((select next_level_id from pg_temp.summary(pg_temp.p('eve'))), (select level_id from drives where k = 2),
  'her next level is the second driving task');
select is((select stuck_level_id from pg_temp.summary(pg_temp.p('eve'))), (select level_id from drives where k = 2),
  'three failed tries at it since her last pass: stuck there');

-- ── The saved stores: a floor, never lowered ───────────────────────────
insert into public.learner_progress (user_id, track_id, store, data)
values (pg_temp.w('learner_free')::uuid, pg_temp.own(pg_temp.w('learner_free')::uuid), 'board',
        jsonb_build_object('json', jsonb_build_object('state', jsonb_build_object(
          'learned', jsonb_build_array('lv:roads', 'lv:four-lane'),
          'bestStars', jsonb_build_object(pg_temp.task(1), 2),
          'mockBest', '{"clean": 4, "total": 5, "day": "2026-11-20"}'::jsonb), 'version', 1)));
select is((select count(*)::int from public.learner_level_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')::uuid) and status = 'completed' and source = 'blob'), 3,
  'a saved board fills the tables: a slides level and an old level split in two');
select is((select first_completed_at from public.learner_level_progress
            where track_id = pg_temp.own(pg_temp.w('learner_free')::uuid) and level_id = 'roads'), null,
  'with no completion date (done before events)');
update public.learner_progress
   set data = jsonb_set(data, '{json,state,bestStars}', jsonb_build_object(pg_temp.task(1), 1))
 where track_id = pg_temp.own(pg_temp.w('learner_free')::uuid) and store = 'board';
select is((pg_temp.t(pg_temp.w('learner_free')::uuid, 1)).best_stars, 2::smallint,
  'an older copy with fewer stars never lowers them');
select is((select mock_best_clean from pg_temp.summary(pg_temp.w('learner_free')::uuid)), 4::smallint,
  'the saved best mock test counts');

-- A school track copied at joining: done before joining.
select private.copy_track_progress(pg_temp.own(pg_temp.w('learner_free')::uuid),
  (select tests.give_school_pass(pg_temp.w('learner_free')::uuid, pg_temp.w('school_a')::uuid)));
select is((select count(*)::int from public.learner_level_progress as lp
             join public.learner_tracks as t on t.id = lp.track_id
            where t.user_id = pg_temp.w('learner_free')::uuid and t.school_id is not null
              and lp.status = 'completed' and lp.first_completed_at is null), 3,
  'the board copied to a school''s track arrives as done before joining');

select * from finish();
rollback;
