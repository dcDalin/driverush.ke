-- ===================================================
-- pgTAP: points and leaderboards (owner, 2026-12-03)
-- ===================================================
-- Every 1% scored is 10 points (a task's best score to the percent, a
-- lesson's best go); a new best adds only the difference, to the week it
-- was driven in (Monday, Nairobi), whatever order the phones send it in; a
-- best is never taken back. A driving task's best time is the best drive's.
-- The boards list a rank, a name, a school and points, never an id;
-- learners who hid themselves, staff, guests and zero points are never
-- listed; a school's board is only its current students and only its
-- people may look. The points tables are no client's to read.
--
-- Everything runs in one rolled-back transaction; now() is fixed in it.
-- ===================================================
begin;

select plan(58);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

-- Only this file's learners on the boards (the demo seed may have points).
delete from public.learner_points_week;
delete from public.learner_points;

create function pg_temp.ev(p_kind text, p_at timestamptz, p_fields jsonb default '{}')
returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'kind', p_kind, 'at', (extract(epoch from p_at) * 1000)::bigint) || p_fields
$$;
create function pg_temp.send(p_user uuid, p_events jsonb, p_now timestamptz default now()) returns jsonb language sql as $$
  select private.ingest_learner_events(p_user, p_now, p_events, p_now, false)
$$;
create function pg_temp.drive(p_ch text, p_score int, p_ms int default 30000, p_outcome text default 'passed')
returns jsonb language sql as $$
  select jsonb_build_object('challenge', p_ch, 'payload', jsonb_build_object(
    'context', 'level', 'outcome', p_outcome, 'stars', case when p_outcome = 'passed' then 3 else 0 end,
    'score', case when p_outcome = 'passed' then p_score else 0 end, 'ms', p_ms,
    'clean', true, 'hinted', false, 'faults', '[]'::jsonb))
$$;
create function pg_temp.lesson_done(p_score int)
returns jsonb language sql as $$
  select jsonb_build_object('level', 'stop-or-give-way', 'payload', jsonb_build_object(
    'kind', 'lesson', 'attempt', gen_random_uuid(), 'score', p_score, 'stars', 2))
$$;
-- A moment this week, k minutes ago, never before Monday.
create function pg_temp.tw(k int) returns timestamptz language sql as $$
  select greatest(now() - make_interval(mins => k),
                  private.points_week_start(private.points_week(now())) + interval '1 second')
$$;
create function pg_temp.last_week() returns timestamptz language sql as $$ select now() - interval '7 days' $$;
create function pg_temp.person(p_label text) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := tests.make_persona(p_label, null, true, p_label || '@points.test');
  -- Old enough that last week's drives are not moved to when they joined.
  update auth.users set created_at = now() - interval '60 days' where id = v;
  return v;
end;
$$;
create temp table drives as
  select l.challenge_id, row_number() over (order by l.position) as k
    from public.catalog_levels as l where l.kind = 'drive' and l.retired_at is null;
create function pg_temp.task(p_k int) returns text language sql as $$ select challenge_id from drives where k = p_k $$;

create temp table p (k text primary key, id uuid);
insert into p values ('ann', pg_temp.person('ann')), ('ben', pg_temp.person('ben')), ('cat', pg_temp.person('cat')),
                     ('dan', pg_temp.person('dan')), ('eve', pg_temp.person('eve'));
create function pg_temp.p(k text) returns uuid language sql as $$ select id from p where p.k = $1 $$;
update auth.users set created_at = now() - interval '60 days'
 where id in (select (j ->> k)::uuid from w, unnest(array['learner_a1', 'learner_a2', 'learner_b', 'staff']) as k);

create function pg_temp.points(p_user uuid) returns public.learner_points language sql as $$
  select * from public.learner_points where user_id = p_user
$$;
create function pg_temp.week(p_user uuid, p_week date default private.points_week(now()))
returns public.learner_points_week language sql as $$
  select * from public.learner_points_week where user_id = p_user and week_start = p_week
$$;
create function pg_temp.board(p_who text, p_board text, p_period text, p_school text default null)
returns text language sql as $$
  select tests.value_as(p_who, format(
    $q$select coalesce(string_agg(rank || ':' || display_name || ':' || coalesce(school_name, '-') || ':' || points
                                  || case when is_me then ':me' else '' end, ' | ' order by rank, display_name), '')
         from public.leaderboard(%L, %L, %L)$q$, p_board, p_period, p_school))
$$;

-- ── A drive's points: its best, to the percent, times 10 ─────────────────
select pg_temp.send(pg_temp.p('ann'), jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(50), pg_temp.drive(pg_temp.task(1), 900, 30000)),
  pg_temp.ev('task_attempt', pg_temp.tw(40), pg_temp.drive(pg_temp.task(1), 950, 50000)),
  pg_temp.ev('task_attempt', pg_temp.tw(30), pg_temp.drive(pg_temp.task(1), 950, 40000)),
  pg_temp.ev('task_attempt', pg_temp.tw(20), pg_temp.drive(pg_temp.task(1), 600, 10000)),
  pg_temp.ev('task_attempt', pg_temp.tw(15), pg_temp.drive(pg_temp.task(1), 0, 5000, 'stopped')),
  pg_temp.ev('task_attempt', pg_temp.tw(10), pg_temp.drive(pg_temp.task(2), 905, 30000))));

select is((pg_temp.points(pg_temp.p('ann'))).board_points, 950 + 910,
  'board points are each task''s best score to the percent, times 10 (950 and 905 -> 910)');
select is((pg_temp.week(pg_temp.p('ann'))).board_gain, 1860, 'all of it was gained this week');
select is((select best_score::int from public.learner_task_progress
            where user_id = pg_temp.p('ann') and challenge_id = pg_temp.task(1)), 950,
  'the task''s best score is the best drive''s');
select is((select best_ms from public.learner_task_progress
            where user_id = pg_temp.p('ann') and challenge_id = pg_temp.task(1)), 40000,
  'its best time is the best-scoring drive''s, the quicker of a tie, never a quicker worse drive');

-- ── A lesson's points: its best go times 10 ────────────────────────────
select pg_temp.send(pg_temp.p('ann'), jsonb_build_array(
  pg_temp.ev('level_completed', pg_temp.tw(9), pg_temp.lesson_done(60)),
  pg_temp.ev('level_completed', pg_temp.tw(8), pg_temp.lesson_done(80))));
select is((pg_temp.points(pg_temp.p('ann'))).theory_points, 800, 'theory points are a lesson''s best go times 10');
select is((pg_temp.points(pg_temp.p('ann'))).total_points, 2660, 'all points are board and theory together');

-- ── A best is never taken back ─────────────────────────────────────────
select pg_temp.send(pg_temp.p('ann'), jsonb_build_array(
  pg_temp.ev('progress_reset', pg_temp.tw(7), jsonb_build_object('payload', jsonb_build_object('store', 'board')))));
select is((select best_score::int from public.learner_task_progress
            where user_id = pg_temp.p('ann') and challenge_id = pg_temp.task(1)), 0,
  'a reset clears the board''s bests');
select is((pg_temp.points(pg_temp.p('ann'))).board_points, 1860, 'but never the points earned');
select pg_temp.send(pg_temp.p('ann'), jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(6), pg_temp.drive(pg_temp.task(1), 950, 20000))));
select is((pg_temp.week(pg_temp.p('ann'))).board_gain, 1860, 'and driving the same best again after a reset earns nothing new');

-- ── The week: a new best adds the difference, by when it was driven ────
select pg_temp.send(pg_temp.p('ben'), jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.last_week() - interval '1 hour', pg_temp.drive(pg_temp.task(1), 800))),
  pg_temp.last_week());
select is((pg_temp.week(pg_temp.p('ben'), private.points_week(pg_temp.last_week()))).board_gain, 800,
  'last week, 800 points were gained');
select pg_temp.send(pg_temp.p('ben'), jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(10), pg_temp.drive(pg_temp.task(1), 900))));
select is((pg_temp.week(pg_temp.p('ben'))).board_gain, 100, 'a better drive this week adds only the difference');
select is((pg_temp.points(pg_temp.p('ben'))).board_points, 900, 'all time, the best');
select is((pg_temp.week(pg_temp.p('ben'), private.points_week(pg_temp.last_week()))).board_gain, 800,
  'last week''s row stays as it was (history)');

select pg_temp.send(pg_temp.p('cat'), jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.last_week(), pg_temp.drive(pg_temp.task(1), 700))));
select is(pg_temp.week(pg_temp.p('cat')) is null, true, 'a drive from last week synced today counts for last week, not this one');
select is((pg_temp.points(pg_temp.p('cat'))).board_points, 700, 'but counts all time');
select pg_temp.send(pg_temp.p('cat'), jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(5), pg_temp.drive(pg_temp.task(1), 750))));
select is((pg_temp.week(pg_temp.p('cat'))).board_gain, 50, 'then a better drive this week adds 50');

select pg_temp.send(pg_temp.p('dan'), jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(10), pg_temp.drive(pg_temp.task(1), 900))));
select pg_temp.send(pg_temp.p('dan'), jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.last_week(), pg_temp.drive(pg_temp.task(1), 800))));
select is((pg_temp.week(pg_temp.p('dan'))).board_gain, 100,
  'sent backwards (this week first, last week after), the week is the same: 100');

-- ── The next week: a new row, gains only from what rises ───────────────
select private.refresh_learner_points(pg_temp.p('ben'), now() + interval '7 days');
select is(pg_temp.week(pg_temp.p('ben'), private.points_week(now() + interval '7 days')) is null, true,
  'a new week starts with nothing gained');
select private.raise_points(pg_temp.p('ben'), 'board', pg_temp.task(1), 1000,
                            now() + interval '7 days', now() + interval '7 days');
select private.refresh_learner_points(pg_temp.p('ben'), now() + interval '7 days');
select is((pg_temp.week(pg_temp.p('ben'), private.points_week(now() + interval '7 days'))).board_gain, 100,
  'next week, a new best adds its difference over this week''s best');
select is((pg_temp.week(pg_temp.p('ben'))).board_gain, 100, 'and this week''s row keeps its own');
select private.raise_points(pg_temp.p('ben'), 'board', pg_temp.task(1), 900,
                            now() + interval '7 days', now() + interval '7 days');
select is((select best::int from public.learner_point_items
            where user_id = pg_temp.p('ben') and kind = 'board' and item_id = pg_temp.task(1)), 1000,
  'a lower score never lowers a best');
-- Put ben back in this week for the boards below.
delete from public.learner_points_week where user_id = pg_temp.p('ben') and week_start > private.points_week(now());
update public.learner_points set board_points = 900 where user_id = pg_temp.p('ben');

-- ── Who is on the boards ───────────────────────────────────────────────
select pg_temp.send(pg_temp.w('learner_a1')::uuid, jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(4), pg_temp.drive(pg_temp.task(1), 500))));
select pg_temp.send(pg_temp.w('learner_a2')::uuid, jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(4), pg_temp.drive(pg_temp.task(1), 300))));
select pg_temp.send(pg_temp.w('learner_b')::uuid, jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(4), pg_temp.drive(pg_temp.task(1), 400))));
select pg_temp.send(pg_temp.w('staff')::uuid, jsonb_build_array(
  pg_temp.ev('task_attempt', pg_temp.tw(4), pg_temp.drive(pg_temp.task(1), 1000))));
update public.profiles set full_name = 'Ann Wanjiru' where id = pg_temp.p('ann');

select is(pg_temp.board('anon', 'all', 'week'),
  '1:Ann W.:-:2660 | 2:Learner_a1:Test School A:500 | 3:Learner_b:Test School B:400 | 4:Learner_a2:Test School A:300 | 5:Ben:-:100 | 5:Dan:-:100 | 7:Cat:-:50',
  'everyone this week: names as "First L.", the school, ties share a rank; no staff, no one with nothing');
select is(pg_temp.board(pg_temp.p('ann')::text, 'theory', 'all'), '1:Ann W.:-:800:me',
  'theory all time: only learners with theory points; the caller''s row is marked');
select is(pg_temp.board(pg_temp.p('cat')::text, 'board', 'all'),
  '1:Ann W.:-:1860 | 2:Ben:-:900 | 2:Dan:-:900 | 4:Cat:-:750:me | 5:Learner_a1:Test School A:500 | 6:Learner_b:Test School B:400 | 7:Learner_a2:Test School A:300',
  'the board all time');
select is(pg_get_function_result('public.leaderboard(text, text, uuid, integer)'::regprocedure),
  'TABLE(rank integer, display_name text, school_name text, points integer, is_me boolean)',
  'a board row is a rank, a name, a school, points and whether it is me: no id, email or full name');
select is(tests.value_as('anon', $$select count(*) from public.leaderboard('all', 'all', null, 2)$$), '2',
  'a board shows at most the limit asked');
select is(tests.sqlstate_as('anon', $$select count(*) from public.leaderboard('signs', 'all')$$), 'P0001',
  'an unknown board is refused');

-- ── My rank ────────────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.p('cat')::text,
  $$select rank || ',' || points || ',' || points_to_next || ',' || next_rank || ',' || listed || ',' || entrants
      from public.my_leaderboard_rank('all', 'week')$$),
  '7,50,50,5,true,7', 'my rank: 7th with 50 points, 50 behind #5, of 7 listed');
select is(tests.value_as(pg_temp.p('ann')::text,
  $$select rank || ',' || points || ',' || coalesce(points_to_next::text, '-') from public.my_leaderboard_rank('all', 'week')$$),
  '1,2660,-', 'first has no one to catch');
select is(tests.value_as(pg_temp.p('eve')::text,
  $$select coalesce(rank::text, '-') || ',' || points || ',' || listed from public.my_leaderboard_rank('all', 'all')$$),
  '-,0,false', 'with no points: not listed, 0 points');
select is(tests.value_as(pg_temp.w('staff'),
  $$select coalesce(rank::text, '-') || ',' || listed from public.my_leaderboard_rank('board', 'all')$$),
  '-,false', 'staff are never listed, even with points');

-- ── Hiding ─────────────────────────────────────────────────────────────
select tests.run_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings(null, false)$$);
select is(pg_temp.board('anon', 'theory', 'all'), '', 'a learner who hides themselves leaves every board');
select is(tests.value_as(pg_temp.p('ann')::text,
  $$select coalesce(rank::text, '-') || ',' || points || ',' || listed from public.my_leaderboard_rank('all', 'all')$$),
  '-,2660,false', 'and sees their points, unlisted');
select is(tests.value_as(pg_temp.p('cat')::text, $$select rank from public.my_leaderboard_rank('all', 'week')$$),
  '6', 'everyone below moves up');
select tests.run_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings(null, true)$$);

-- ── Names ──────────────────────────────────────────────────────────────
select tests.run_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings('  Annie   the   Driver ', null)$$);
select is((select display_name from public.profiles where id = pg_temp.p('ann')), 'Annie the Driver',
  'a name is trimmed, its spaces made single');
select is(tests.value_as(pg_temp.p('ann')::text, 'select shown_name from public.my_leaderboard_settings()'),
  'Annie the Driver', 'and shown');
select is(pg_temp.board('anon', 'theory', 'all'), '1:Annie the Driver:-:800', 'on the boards');
select is(tests.sqlstate_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings('ann@mail.com')$$), 'P0001',
  'an email is refused as a name');
select is(tests.sqlstate_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings('visit www.example')$$), 'P0001',
  'a link is refused');
select is(tests.sqlstate_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings('Ann driverush.ke')$$), 'P0001',
  'a web address is refused');
select is(tests.sqlstate_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings('Call 0712 345 678')$$), 'P0001',
  'a phone number is refused');
select is(tests.sqlstate_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings('A')$$), 'P0001',
  'one letter is too short');
select is(tests.sqlstate_as(pg_temp.p('ann')::text, format('select public.set_my_leaderboard_settings(%L)', repeat('a', 41))), 'P0001',
  'over 40 is too long');
select tests.run_as(pg_temp.p('ann')::text, $$select public.set_my_leaderboard_settings('', null)$$);
select is(tests.value_as(pg_temp.p('ann')::text, 'select coalesce(display_name, ''-'') || '','' || shown_name from public.my_leaderboard_settings()'),
  '-,Ann W.', 'an empty name goes back to the first name and initial');
select is(tests.sqlstate_as(pg_temp.p('ann')::text, format($$update public.profiles set display_name = 'Hacker', leaderboard_visible = false where id = %L$$, pg_temp.p('ann'))), '42501',
  'a learner cannot write the name or the switch directly');

-- ── A school's board: its current students, its people ─────────────────
insert into public.school_student_links (school_id, branch_id, email, user_id)
values (pg_temp.w('school_a')::uuid, pg_temp.w('a1')::uuid, 'dan@points.test', pg_temp.p('dan'));
select is(pg_temp.board(pg_temp.w('owner_a'), 'all', 'week', pg_temp.w('school_a')),
  '1:Learner_a1:Test School A:500 | 2:Learner_a2:Test School A:300',
  'a school''s board lists only its students (not a pending invite, not another school''s)');
select is(pg_temp.board(pg_temp.w('learner_a1'), 'all', 'week', pg_temp.w('school_a')),
  '1:Learner_a1:Test School A:500:me | 2:Learner_a2:Test School A:300', 'its students look at it');
select is(pg_temp.board(pg_temp.w('admin_a1'), 'all', 'week', pg_temp.w('school_a')) <> '', true, 'so do its admins');
select is(pg_temp.board(pg_temp.w('staff'), 'all', 'week', pg_temp.w('school_a')) <> '', true, 'and DriveRush staff');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format($$select count(*) from public.leaderboard('all', 'week', %L)$$, pg_temp.w('school_a'))), '42501',
  'a learner of no school cannot look at it');
update public.school_student_links set pass_ends_at = now() - interval '31 days' where id = pg_temp.w('link_a2')::uuid;
select is(pg_temp.board(pg_temp.w('owner_a'), 'all', 'week', pg_temp.w('school_a')),
  '1:Learner_a1:Test School A:500', 'a past student leaves the school''s board');
select is(tests.sqlstate_as(pg_temp.w('learner_a2'), format($$select count(*) from public.leaderboard('all', 'week', %L)$$, pg_temp.w('school_a'))), '42501',
  'and can no longer look at it');
select is(tests.value_as(pg_temp.w('learner_a1'), 'select school_name from public.my_leaderboard_school()'),
  'Test School A', 'a student''s "My school" is their current school');

-- ── The name rule, on the app's examples (display-name.test.ts) ────────
select is(
  (select string_agg(coalesce(private.short_name(x), '<null>'), ' | ' order by n)
     from unnest(array['Mark Kamau', '  wanjiru  ', 'Achieng Atieno Otieno', 'mary wambui', '', null,
                       'a@b.com', 'J']) with ordinality as t(x, n)),
  'Mark K. | wanjiru | Achieng O. | mary W. | <null> | <null> | <null> | <null>',
  'a full name shows as first name and the surname''s initial, as the app does');
select is(
  (select bool_and(private.valid_display_name(x))
     from unnest(array['Mark K.', 'Achieng the Ace', 'Baraka M. (Kilimani)', 'Jo']) as x),
  true, 'the names the app allows are allowed');
select is(
  (select bool_or(private.valid_display_name(x))
     from unnest(array['A', 'ann@mail.com', 'visit www.example', 'Ann driverush.ke', 'Call 0712 345 678',
                       'https://x', '12', '  Mark', 'Mark  K.', repeat('a', 41)]) as x),
  false, 'the names the app refuses are refused');

-- ── The points tables are no client's ──────────────────────────────────
select is(tests.sqlstate_as(pg_temp.p('ann')::text, 'select count(*) from public.learner_points'), '42501',
  'a learner cannot read the points table, their own row included');
select is(tests.sqlstate_as('anon', 'select count(*) from public.learner_points_week'), '42501',
  'nor can a guest read the weeks');

select * from finish();
rollback;
