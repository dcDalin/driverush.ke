-- ===================================================
-- pgTAP: more nudges (owner, 2026-12-12)
-- ===================================================
-- The classmates (three practised today and you didn't; classmates are
-- test-ready), a level that beat them, redo a level for points, the mock,
-- the next theory chapter, the mistakes, the signs and the other course.
-- Each fires only on its own condition, the more useful one wins, and a
-- kind sent lately waits. One rolled-back transaction, per persona.
-- ===================================================
begin;

select plan(24);

create function pg_temp.got(p_user uuid, p_kind text) returns integer language sql as $$
  select count(*)::integer from public.notifications where recipient_id = p_user and kind = p_kind $$;
create function pg_temp.nudges(p_user uuid) returns integer language sql as $$
  select count(*)::integer from public.notifications
   where recipient_id = p_user and kind = any (private.nudge_kinds()) $$;
create function pg_temp.par(p_user uuid, p_kind text, p_key text) returns text language sql as $$
  select params ->> p_key from public.notifications where recipient_id = p_user and kind = p_kind
   order by created_at desc limit 1 $$;
create function pg_temp.path(p_user uuid, p_kind text) returns text language sql as $$
  select path from public.notifications where recipient_id = p_user and kind = p_kind
   order by created_at desc limit 1 $$;
create function pg_temp.own_track(p_user uuid) returns uuid language sql as $$
  select private.ensure_own_track(p_user) $$;

-- A track's summary: practised yesterday (warm, not today), no streak, no
-- test date, 10 of 56 levels.
create function pg_temp.summary(p_user uuid, p_track uuid, p_school uuid default null) returns void language sql as $$
  insert into public.learner_track_summary
    (track_id, user_id, school_id, first_active_at, last_active_at, levels_done, levels_total, readiness)
  values (p_track, p_user, p_school, now() - interval '10 days', now() - interval '1 day', 10, 56, 20)
  on conflict (track_id) do update set last_active_at = excluded.last_active_at;
$$;
-- An earlier nudge.
create function pg_temp.sent(p_user uuid, p_kind text, p_ago interval) returns void language sql as $$
  insert into public.notifications (recipient_id, kind, params, path, dedupe_key, email_state, archived_at, created_at)
  values (p_user, p_kind, '{}', '/go/drive', 'test:' || p_kind || ':' || p_ago::text, 'sent', now(), now() - p_ago);
$$;
-- A task driven on a track.
create function pg_temp.task(p_user uuid, p_track uuid, p_level text, p_stars integer, p_score integer,
                             p_fails integer default 0) returns void language sql as $$
  insert into public.learner_task_progress (track_id, user_id, challenge_id, attempts, best_stars, best_score,
                                            fails_since_pass, last_at)
  select p_track, p_user, l.challenge_id, p_fails + 1, p_stars, p_score, p_fails, now() - interval '1 day'
    from public.catalog_levels as l where l.id = p_level;
$$;
-- A school's student, enrolled and practising on its track.
create function pg_temp.enrol(p_user uuid, p_school uuid, p_branch uuid) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.school_student_links (school_id, branch_id, email, user_id)
  select p_school, p_branch, u.email, u.id from auth.users as u where u.id = p_user returning id into v;
  perform private.activate_link(v, p_user);
  return tests.give_school_pass(p_user, p_school);
end;
$$;
create function pg_temp.practised_today(p_user uuid, p_track uuid) returns void language sql as $$
  insert into public.learner_daily_activity (track_id, user_id, day, board_seconds, first_at, last_at)
  values (p_track, p_user, private.nairobi_day(now()), 300, now(), now())
  on conflict (track_id, day) do nothing;
  update public.learner_track_summary set last_active_at = now() where track_id = p_track;
$$;

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns uuid language sql as $$ select (j ->> k)::uuid from w $$;

create temp table p as select
  tests.make_persona('stuck') as stuck,
  tests.make_persona('redoer') as redoer,
  tests.make_persona('redone') as redone,
  tests.make_persona('mocker') as mocker,
  tests.make_persona('chapter') as chapter,
  tests.make_persona('weak') as weak,
  tests.make_persona('signer') as signer,
  tests.make_persona('boardonly') as boardonly,
  tests.make_persona('classy') as classy,
  tests.make_persona('mate3') as mate3,
  tests.make_persona('slow') as slow,
  tests.make_persona('ready2') as ready2,
  tests.make_persona('quiet') as quiet;
create function pg_temp.p(k text) returns uuid language sql as $$ select (to_jsonb(p) ->> k)::uuid from p $$;

create temp table lv as select
  (select id from public.catalog_levels where course_id = 'board' and kind = 'drive' and retired_at is null
    order by position limit 1) as first_drive,
  (select id from public.catalog_levels where course_id = 'board' and kind = 'drive' and retired_at is null
    order by position offset 1 limit 1) as second_drive;
create function pg_temp.lv(k text) returns text language sql as $$ select to_jsonb(lv) ->> k from lv $$;

-- Stuck on the second drive four tries running for three days, and the
-- first passed with a low score: the level that beat them wins.
select pg_temp.summary(pg_temp.p('stuck'), pg_temp.own_track(pg_temp.p('stuck')));
update public.learner_track_summary set stuck_level_id = pg_temp.lv('second_drive'), stuck_since = now() - interval '3 days'
 where user_id = pg_temp.p('stuck');
select pg_temp.task(pg_temp.p('stuck'), pg_temp.own_track(pg_temp.p('stuck')), pg_temp.lv('second_drive'), 0, 0, 4);
select pg_temp.task(pg_temp.p('stuck'), pg_temp.own_track(pg_temp.p('stuck')), pg_temp.lv('first_drive'), 1, 400);

-- Passed the first drive with 400 of 1,000: 600 points to win.
select pg_temp.summary(pg_temp.p('redoer'), pg_temp.own_track(pg_temp.p('redoer')));
select pg_temp.task(pg_temp.p('redoer'), pg_temp.own_track(pg_temp.p('redoer')), pg_temp.lv('first_drive'), 1, 400);
-- The same, but told two days ago.
select pg_temp.summary(pg_temp.p('redone'), pg_temp.own_track(pg_temp.p('redone')));
select pg_temp.task(pg_temp.p('redone'), pg_temp.own_track(pg_temp.p('redone')), pg_temp.lv('first_drive'), 1, 400);
select pg_temp.sent(pg_temp.p('redone'), 'redo_for_points', interval '2 days');

-- Every level done, a pass running, never sat the mock.
select pg_temp.summary(pg_temp.p('mocker'), pg_temp.own_track(pg_temp.p('mocker')));
update public.learner_track_summary set levels_done = 56, readiness = 70 where user_id = pg_temp.p('mocker');
insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
select pg_temp.p('mocker'), pg_temp.own_track(pg_temp.p('mocker')), pl.id, now() - interval '5 days',
       now() + interval '20 days', 'grant'
  from public.plans as pl where pl.code = 'learner_pass';

-- Finished the first theory chapter yesterday; the second not started.
select pg_temp.summary(pg_temp.p('chapter'), pg_temp.own_track(pg_temp.p('chapter')));
insert into public.learner_chapter_progress (track_id, user_id, unit_id, total_lessons, completed_lessons,
                                             is_completed, completed_at)
values (pg_temp.own_track(pg_temp.p('chapter')), pg_temp.p('chapter'), 'reading-the-road', 6, 6, true,
        now() - interval '1 day');

-- Three theory questions still weak.
select pg_temp.summary(pg_temp.p('weak'), pg_temp.own_track(pg_temp.p('weak')));
insert into public.learner_skill_progress (user_id, skill_id, box, answers, right_first, first_at, last_at)
select pg_temp.p('weak'), s.id, 1, 2, 0, now() - interval '3 days', now() - interval '1 day'
  from (select id from public.catalog_skills order by id limit 3) as s;

-- 41 signs, the last sign practice five days ago.
select pg_temp.summary(pg_temp.p('signer'), pg_temp.own_track(pg_temp.p('signer')));
update public.learner_track_summary set sign_seconds = 900, signs_mastered = 41 where user_id = pg_temp.p('signer');
insert into public.learner_daily_activity (track_id, user_id, day, sign_seconds, signs_graded)
values (pg_temp.own_track(pg_temp.p('signer')), pg_temp.p('signer'), private.nairobi_day(now()) - 5, 600, 20);

-- Four days on the board, never the theory.
select pg_temp.summary(pg_temp.p('boardonly'), pg_temp.own_track(pg_temp.p('boardonly')));
update public.learner_track_summary set board_seconds = 1200, practice_days = 4 where user_id = pg_temp.p('boardonly');

-- School A: three classmates practised today, classy didn't.
select pg_temp.enrol(pg_temp.p('mate3'), pg_temp.w('school_a'), pg_temp.w('a1'));
select pg_temp.enrol(pg_temp.p('classy'), pg_temp.w('school_a'), pg_temp.w('a1'));
select pg_temp.summary(pg_temp.p('classy'), pg_temp.own_track(pg_temp.p('classy')));
select pg_temp.summary(u, t, pg_temp.w('school_a'))
  from (values (pg_temp.w('learner_a1'), pg_temp.w('track_a1')), (pg_temp.w('learner_a2'), pg_temp.w('track_a2')),
               (pg_temp.p('mate3'), (select id from public.learner_tracks
                                      where user_id = pg_temp.p('mate3') and school_id = pg_temp.w('school_a')))) as x(u, t);
select pg_temp.practised_today(pg_temp.w('learner_a1'), pg_temp.w('track_a1'));
select pg_temp.practised_today(pg_temp.w('learner_a2'), pg_temp.w('track_a2'));
select pg_temp.practised_today(pg_temp.p('mate3'), (select id from public.learner_tracks
                                                     where user_id = pg_temp.p('mate3') and school_id = pg_temp.w('school_a')));

-- School B: two test-ready classmates, slow at 30%.
select pg_temp.enrol(pg_temp.p('ready2'), pg_temp.w('school_b'), pg_temp.w('b1'));
select pg_temp.enrol(pg_temp.p('slow'), pg_temp.w('school_b'), pg_temp.w('b1'));
select pg_temp.summary(pg_temp.p('slow'), pg_temp.own_track(pg_temp.p('slow')));
update public.learner_track_summary set readiness = 30 where user_id = pg_temp.p('slow');
select pg_temp.summary(u, t, pg_temp.w('school_b'))
  from (values (pg_temp.w('learner_b'), pg_temp.w('track_b')),
               (pg_temp.p('ready2'), (select id from public.learner_tracks
                                       where user_id = pg_temp.p('ready2') and school_id = pg_temp.w('school_b')))) as x(u, t);
update public.learner_track_summary set ready_at = now() - interval '2 days', readiness = 85, last_active_at = now()
 where school_id = pg_temp.w('school_b') and user_id in (pg_temp.w('learner_b'), pg_temp.p('ready2'));

-- Practised yesterday and nothing else: no reason to write.
select pg_temp.summary(pg_temp.p('quiet'), pg_temp.own_track(pg_temp.p('quiet')));

-- ── The run ────────────────────────────────────────────────────────────
select ok(private.notify_nudges(now()) > 0, 'the nudge job makes notifications');

select is(pg_temp.got(pg_temp.p('stuck'), 'stuck_level'), 1, 'a level beat them for days: stuck level');
select is(pg_temp.par(pg_temp.p('stuck'), 'stuck_level', 'tries'), '4', '...how many tries');
select is(pg_temp.path(pg_temp.p('stuck'), 'stuck_level'),
          '/go/redo?id=' || pg_temp.lv('second_drive') || '&nudge=stuck_level', '...pinned to that level');
select is(pg_temp.got(pg_temp.p('stuck'), 'redo_for_points'), 0, '...before a redo for points');

select is(pg_temp.got(pg_temp.p('redoer'), 'redo_for_points'), 1, 'a low score on a passed level: redo for points');
select is(pg_temp.par(pg_temp.p('redoer'), 'redo_for_points', 'gap'), '600', '...the points left to win');
select is(pg_temp.path(pg_temp.p('redoer'), 'redo_for_points'),
          '/go/redo?id=' || pg_temp.lv('first_drive') || '&nudge=redo_for_points', '...pinned to that level');
select is(pg_temp.nudges(pg_temp.p('redone')) - 1, 0, 'told about it two days ago: nothing new');

select is(pg_temp.got(pg_temp.p('mocker'), 'mock_ready'), 1, 'every level done, a pass running: the mock');
select is(pg_temp.par(pg_temp.p('mocker'), 'mock_ready', 'tries'), null, '...never sat');

select is(pg_temp.got(pg_temp.p('chapter'), 'unit_next'), 1, 'a chapter finished, the next not started: unit next');
select is(pg_temp.par(pg_temp.p('chapter'), 'unit_next', 'next'),
          (select title from public.catalog_units where id = 'signs-and-signals'), '...naming the next');
select is(pg_temp.path(pg_temp.p('chapter'), 'unit_next'),
          '/theory/signs-and-signals/' || (select id from public.catalog_levels where unit_id = 'signs-and-signals'
                                             and retired_at is null order by position limit 1) || '?nudge=unit_next',
  '...its first lesson');

select is(pg_temp.got(pg_temp.p('weak'), 'fix_mistakes'), 1, 'weak theory questions: fix mistakes');
select is(pg_temp.par(pg_temp.p('weak'), 'fix_mistakes', 'count'), '3', '...how many');

select is(pg_temp.got(pg_temp.p('signer'), 'signs_progress'), 1, 'signs left and quiet on them: signs');
select is(pg_temp.par(pg_temp.p('signer'), 'signs_progress', 'count'), '41', '...how many they know');

select is(pg_temp.got(pg_temp.p('boardonly'), 'other_course'), 1, 'the board, never the theory: the other course');
select is(pg_temp.path(pg_temp.p('boardonly'), 'other_course'), '/theory?nudge=other_course', '...the theory');

select is(pg_temp.got(pg_temp.p('classy'), 'classmates_ahead'), 1, 'three classmates practised today: classmates');
select is(pg_temp.par(pg_temp.p('classy'), 'classmates_ahead', 'count') || ' at '
          || pg_temp.par(pg_temp.p('classy'), 'classmates_ahead', 'school'), '3 at Test School A',
  '...how many, at which school');

select is(pg_temp.got(pg_temp.p('slow'), 'class_ready'), 1, 'classmates test-ready: class ready');

select is(pg_temp.nudges(pg_temp.p('quiet')), 0, 'no reason, no nudge');

select * from finish();
rollback;
