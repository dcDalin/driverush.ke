-- ===================================================
-- pgTAP: practice on the trainers (owner, 2026-12-13)
-- ===================================================
-- The theory drill's questions (`drill_graded`) and time (`practice_time`
-- on `drill`) count on the own track beside the signs': in the day, in the
-- summary a school and staff read, and on the practice board, which ranks
-- whole minutes on the sign trainers and the drill and never adds to the
-- points total. A learner's profile shows them too.
--
-- Everything runs in one rolled-back transaction; now() is fixed in it.
-- ===================================================
begin;

select plan(16);

-- Only this file's learners on the boards (the demo seed may have points).
delete from public.learner_points_week;
delete from public.learner_points;

create function pg_temp.ev(p_kind text, p_at timestamptz, p_fields jsonb default '{}')
returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'kind', p_kind, 'at', (extract(epoch from p_at) * 1000)::bigint) || p_fields
$$;
create function pg_temp.send(p_user uuid, p_events jsonb) returns jsonb language sql as $$
  select private.ingest_learner_events(p_user, now(), p_events, now(), false)
$$;
create function pg_temp.drill(p_question text, p_result text default 'knew') returns jsonb language sql as $$
  select jsonb_build_object('payload', jsonb_build_object('question', p_question, 'result', p_result, 'box', 2))
$$;
create function pg_temp.person(p_label text) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := tests.make_persona(p_label, null, true, p_label || '@practice.test');
  update public.profiles set username = username || '_demo' where username = p_label;
  update public.profiles set username = p_label where id = v;
  return v;
end;
$$;
-- A moment this week, k minutes ago, never before Monday (Nairobi).
create function pg_temp.tw(k int) returns timestamptz language sql as $$
  select greatest(now() - make_interval(mins => k),
                  private.points_week_start(private.points_week(now())) + interval '1 second')
$$;

create temp table people as
  select pg_temp.person('practice_amy') as amy, pg_temp.person('practice_ben') as ben;
create function pg_temp.amy() returns uuid language sql as $$ select amy from people $$;
create function pg_temp.ben() returns uuid language sql as $$ select ben from people $$;
create function pg_temp.own(p_user uuid) returns uuid language sql as $$ select private.ensure_own_track(p_user) $$;

-- Amy: three drill questions and ten minutes in the drill, two signs and
-- five minutes on the Pelican chart, all this week.
select is(jsonb_array_length(pg_temp.send(pg_temp.amy(), jsonb_build_array(
  pg_temp.ev('drill_graded', pg_temp.tw(30), pg_temp.drill('pdl-age')),
  pg_temp.ev('drill_graded', pg_temp.tw(29), pg_temp.drill('pdl-valid', 'missed')),
  pg_temp.ev('drill_graded', pg_temp.tw(28), pg_temp.drill('l-plates')),
  pg_temp.ev('practice_time', pg_temp.tw(27), '{"payload": {"surface": "drill", "seconds": 600}}'),
  pg_temp.ev('sign_graded', pg_temp.tw(20), '{"sign": "W.1", "payload": {"trainer": "pelican", "result": "knew", "box": 3}}'),
  pg_temp.ev('sign_graded', pg_temp.tw(19), '{"sign": "W.1", "payload": {"trainer": "pelican", "result": "missed", "box": 0}}'),
  pg_temp.ev('practice_time', pg_temp.tw(18), '{"payload": {"surface": "pelican", "seconds": 300}}')
)) -> 'accepted'), 7, 'drill questions, drill time and sign practice are all accepted');

select is(
  (select jsonb_build_object('answered', sum(drill_answered), 'drill', sum(drill_seconds),
                             'signs', sum(signs_graded), 'sign', sum(sign_seconds))
     from public.learner_daily_activity where user_id = pg_temp.amy() and track_id = pg_temp.own(pg_temp.amy())),
  '{"answered": 3, "drill": 600, "signs": 2, "sign": 300}'::jsonb,
  'the days on the own track count drill questions and time beside the signs');

select is(
  (select jsonb_build_object('answered', drill_answered, 'drill', drill_seconds, 'signs', signs_graded,
                             'sign', sign_seconds, 'total', total_seconds)
     from public.learner_track_summary where track_id = pg_temp.own(pg_temp.amy())),
  '{"answered": 3, "drill": 600, "signs": 2, "sign": 300, "total": 900}'::jsonb,
  'the summary holds the practice, and the drill''s time is in the total');

select ok(
  private.track_figures(pg_temp.own(pg_temp.amy()), pg_temp.own(pg_temp.amy()))
    @> '{"signs_graded": 2, "sign_seconds": 300, "drill_answered": 3, "drill_seconds": 600}'::jsonb,
  'staff read the practice figures (track_figures)');

select is(
  (select jsonb_build_object('practice', practice_points, 'total', total_points)
     from public.learner_points where user_id = pg_temp.amy()),
  '{"practice": 15, "total": 0}'::jsonb,
  'fifteen minutes on the practice board, nothing on the points total');

select is((select practice_gain from public.learner_points_week
            where user_id = pg_temp.amy() and week_start = private.points_week(now())),
  15, 'and fifteen this week');

-- Ben: two minutes and a bit on the 3D signs (the bit is not a minute).
select is(jsonb_array_length(pg_temp.send(pg_temp.ben(), jsonb_build_array(
  pg_temp.ev('practice_time', pg_temp.tw(10), '{"payload": {"surface": "signs3d", "seconds": 150}}')
)) -> 'accepted'), 1, 'sign time from the 3D signs is accepted');
select is((select practice_points from public.learner_points where user_id = pg_temp.ben()),
  2, 'only whole minutes count');

select is(
  (select jsonb_build_object('rank', rank, 'points', points)
     from private.leaderboard_standing(pg_temp.amy(), 'practice', 'week')),
  '{"rank": 1, "points": 15}'::jsonb, 'Amy leads the practice board this week');
select is(
  (select jsonb_build_object('rank', rank, 'points', points)
     from private.leaderboard_standing(pg_temp.ben(), 'practice', 'all')),
  '{"rank": 2, "points": 2}'::jsonb, 'Ben is second of all time');
select is(tests.value_as(pg_temp.ben()::text,
  $$select string_agg(username || ':' || points, ',' order by rank) from public.leaderboard('practice', 'all')$$),
  'practice_amy:15,practice_ben:2', 'the practice board lists them by minutes');
select is(tests.value_as(pg_temp.ben()::text,
  $$select points_to_next from public.my_leaderboard_rank('practice', 'week')$$),
  '13', 'Ben is told the minutes to the next place');
select is(tests.value_as(pg_temp.ben()::text,
  $$select count(*) from public.leaderboard('all', 'all')$$),
  '0', 'practice puts nobody on the points board');

select is(tests.value_as(pg_temp.ben()::text,
  $$select practice_minutes || '/' || signs_graded || '/' || drill_answered from public.profile_by_username('practice_amy')$$),
  '15/2/3', 'a profile shows minutes, signs named and drill answers');

-- What a phone may not send.
select is(jsonb_array_length(pg_temp.send(pg_temp.amy(), jsonb_build_array(
  pg_temp.ev('drill_graded', now(), pg_temp.drill('Not An Id')),
  pg_temp.ev('drill_graded', now(), pg_temp.drill('pdl-age', 'maybe')),
  pg_temp.ev('drill_graded', now(), '{"payload": {"question": "pdl-age", "result": "knew", "box": 9}}'),
  pg_temp.ev('practice_time', now(), '{"payload": {"surface": "drill", "seconds": 5000}}')
)) -> 'rejected'), 4, 'a bad question id, result, box or a too-long time is refused');

-- A drill event that names a school track still lands on the own track.
select is((pg_temp.send(pg_temp.amy(), jsonb_build_array(
  pg_temp.ev('drill_graded', now(), pg_temp.drill('pdl-age') || jsonb_build_object('track', gen_random_uuid()))
)) -> 'rejected'), '[]'::jsonb, 'a drill question is always the learner''s own, whatever track the phone names');

select * from finish();
rollback;
