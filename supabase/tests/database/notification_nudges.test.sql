-- ===================================================
-- pgTAP: the nudges (owner, 2026-12-12)
-- ===================================================
-- One nudge a day at most, the most useful one, while a learner is in their
-- month before the test: the pace to the test date, the streak (at risk,
-- saved by a freeze, lost, a milestone), a rival who passed them on the
-- week's board (named as the board names them, masked when private), one
-- drive from the next place, the pass left idle; the window's closing words
-- (`graduated`, `test_result_ask`); the backoff, the variety rule, the
-- switches; never staff. Everything runs in one rolled-back transaction,
-- beside the local stack's demo learners, so every check is per persona.
-- ===================================================
begin;

select plan(31);

create function pg_temp.got(p_user uuid, p_kind text) returns integer language sql as $$
  select count(*)::integer from public.notifications where recipient_id = p_user and kind = p_kind $$;
create function pg_temp.nudges(p_user uuid) returns integer language sql as $$
  select count(*)::integer from public.notifications
   where recipient_id = p_user and kind = any (private.nudge_kinds()) $$;
create function pg_temp.par(p_user uuid, p_kind text, p_key text) returns text language sql as $$
  select params ->> p_key from public.notifications where recipient_id = p_user and kind = p_kind
   order by created_at desc limit 1 $$;

-- A learner's own track summary, as the progress refresh would keep it.
create function pg_temp.own(
  p_user uuid, p_active timestamptz, p_streak integer default 0, p_streak_last date default null,
  p_done integer default 10, p_total integer default 50, p_ready smallint default 20,
  p_test date default null
) returns void language sql as $$
  insert into public.learner_track_summary
    (track_id, user_id, school_id, first_active_at, last_active_at, streak_days, streak_last_day,
     levels_done, levels_total, readiness, test_date)
  select t.id, p_user, null, p_active - interval '10 days', p_active, p_streak, p_streak_last,
         p_done, p_total, p_ready, p_test
    from public.learner_tracks as t where t.user_id = p_user and t.school_id is null
  on conflict (track_id) do update
    set first_active_at = excluded.first_active_at, last_active_at = excluded.last_active_at,
        streak_days = excluded.streak_days, streak_last_day = excluded.streak_last_day,
        levels_done = excluded.levels_done, levels_total = excluded.levels_total,
        readiness = excluded.readiness, test_date = excluded.test_date;
$$;
-- This week's points for a learner.
create function pg_temp.points(p_user uuid, p_points integer) returns void language sql as $$
  insert into public.learner_points_week (user_id, week_start, board_gain, changed_at)
  values (p_user, private.points_week(now()), p_points, now())
  on conflict (user_id, week_start) do update set board_gain = excluded.board_gain;
$$;
-- An earlier nudge, made some days ago.
create function pg_temp.sent(p_user uuid, p_kind text, p_ago interval) returns void language sql as $$
  insert into public.notifications (recipient_id, kind, params, path, dedupe_key, email_state, archived_at, created_at)
  values (p_user, p_kind, '{}', '/go/drive', 'test:' || p_kind || ':' || p_ago::text, 'sent', now(), now() - p_ago);
$$;

-- A month's own pass, running.
create function pg_temp.give_pass(p_user uuid) returns void language sql as $$
  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
  select p_user, private.ensure_own_track(p_user), pl.id, now() - interval '10 days', now() + interval '20 days', 'grant'
    from public.plans as pl where pl.code = 'learner_pass';
$$;

create temp table d as select private.nairobi_day(now()) as today;
create function pg_temp.today() returns date language sql as $$ select today from d $$;

-- The people.
create temp table p as select
  tests.make_persona('pacer') as pacer,
  tests.make_persona('streaker') as streaker,
  tests.make_persona('frozen') as frozen,
  tests.make_persona('lost') as lost,
  tests.make_persona('mile') as mile,
  tests.make_persona('grad') as grad,
  tests.make_persona('asker') as asker,
  tests.make_persona('staffer', 'driverush_admin') as staffer,
  tests.make_persona('told') as told,
  tests.make_persona('backed') as backed,
  tests.make_persona('idler') as idler,
  tests.make_persona('both') as both,
  tests.make_persona('varied') as varied,
  tests.make_persona('old') as old,
  tests.make_persona('muted') as muted,
  tests.make_persona('victim') as victim,
  tests.make_persona('rival') as rival,
  tests.make_persona('chaser') as chaser;
create function pg_temp.p(k text) returns uuid language sql as $$ select (to_jsonb(p) ->> k)::uuid from p $$;
-- Every one has an own track (made at sign-up in the app).
select private.ensure_own_track(u)
  from unnest(array[pg_temp.p('pacer'), pg_temp.p('streaker'), pg_temp.p('frozen'), pg_temp.p('lost'),
                    pg_temp.p('mile'), pg_temp.p('grad'), pg_temp.p('asker'), pg_temp.p('staffer'),
                    pg_temp.p('told'), pg_temp.p('backed'), pg_temp.p('idler'), pg_temp.p('both'),
                    pg_temp.p('varied'), pg_temp.p('old'), pg_temp.p('muted'), pg_temp.p('victim'),
                    pg_temp.p('rival'), pg_temp.p('chaser')]) as u;

-- Test in ten days, 10 of 50 levels done, quiet three days: 3 levels a day.
select pg_temp.own(pg_temp.p('pacer'), now() - interval '3 days', 0, null, 10, 50, 20::smallint,
                   pg_temp.today() + 10);
-- Four days in a row up to yesterday, no freeze.
select pg_temp.own(pg_temp.p('streaker'), now() - interval '1 day', 4, pg_temp.today() - 1);
-- The phone: eight days up to the day before yesterday, one freeze saved
-- (synced through the streak store, as the phone does).
select pg_temp.own(pg_temp.p('frozen'), now() - interval '2 days');
insert into public.learner_progress (user_id, track_id, store, data)
select pg_temp.p('frozen'), t.id, 'streak',
       jsonb_build_object('json', jsonb_build_object('state', jsonb_build_object(
         'days', 8, 'best', 8, 'lastDay', (pg_temp.today() - 2)::text, 'freezes', 1)))
  from public.learner_tracks as t where t.user_id = pg_temp.p('frozen') and t.school_id is null;
-- Six days up to the day before yesterday, no freeze: died last night.
select pg_temp.own(pg_temp.p('lost'), now() - interval '2 days', 6, pg_temp.today() - 2);
-- Six days up to yesterday: today makes seven.
select pg_temp.own(pg_temp.p('mile'), now() - interval '1 day', 6, pg_temp.today() - 1);
-- Passed the NTSA test yesterday, a streak going too.
select pg_temp.own(pg_temp.p('grad'), now() - interval '1 day', 4, pg_temp.today() - 1);
update public.learner_track_summary set test_result = 'passed', test_result_day = pg_temp.today() - 1,
       test_date = pg_temp.today() - 1
 where user_id = pg_temp.p('grad') and school_id is null;
-- The test was four days ago, no result.
select pg_temp.own(pg_temp.p('asker'), now() - interval '5 days', 0, null, 10, 50, 20::smallint,
                   pg_temp.today() - 4);
-- Staff with a streak going.
select pg_temp.own(pg_temp.p('staffer'), now() - interval '1 day', 4, pg_temp.today() - 1);
-- A streak going, but the follow-ups already wrote to them today (this
-- moment: a minute ago is yesterday in the first minute after midnight).
select pg_temp.own(pg_temp.p('told'), now() - interval '1 day', 4, pg_temp.today() - 1);
select pg_temp.sent(pg_temp.p('told'), 'come_back', interval '0 seconds');
-- A pass running, quiet five days: one with three unanswered nudges, one without.
select pg_temp.own(pg_temp.p('backed'), now() - interval '5 days');
select pg_temp.give_pass(pg_temp.p('backed'));
select pg_temp.sent(pg_temp.p('backed'), 'so_close', interval '4 days');
select pg_temp.sent(pg_temp.p('backed'), 'test_pace', interval '3 days');
select pg_temp.sent(pg_temp.p('backed'), 'ready_set_date', interval '2 days');
select pg_temp.own(pg_temp.p('idler'), now() - interval '5 days');
select pg_temp.give_pass(pg_temp.p('idler'));
-- A test in twenty days and a week-long streak: the test pace first.
select pg_temp.own(pg_temp.p('both'), now() - interval '1 day', 8, pg_temp.today() - 1, 5, 50, 10::smallint,
                   pg_temp.today() + 20);
-- A short streak and no test date (joined a week ago), told about the
-- streak two days ago: the other thing this time.
update public.profiles set onboarded_at = now() - interval '7 days' where id = pg_temp.p('varied');
select pg_temp.own(pg_temp.p('varied'), now() - interval '1 day', 3, pg_temp.today() - 1);
select pg_temp.sent(pg_temp.p('varied'), 'streak_at_risk', interval '2 days');
-- Joined two months ago, nothing running: their month is over.
update public.profiles set onboarded_at = now() - interval '60 days' where id = pg_temp.p('old');
select pg_temp.own(pg_temp.p('old'), now() - interval '2 days', 6, pg_temp.today() - 2);
-- A streak going, but they turned the reminder off.
select pg_temp.own(pg_temp.p('muted'), now() - interval '1 day', 4, pg_temp.today() - 1);
insert into public.notification_preferences (user_id, kind, school_id, in_app, email)
values (pg_temp.p('muted'), 'streak_at_risk', null, false, false);

-- The week's board: the victim first, the rival second (a private
-- profile); yesterday's places kept, then the rival drives past.
update public.profiles set is_private = true where id = pg_temp.p('rival');
select pg_temp.own(pg_temp.p('victim'), now() - interval '1 day');
select pg_temp.own(pg_temp.p('rival'), now() - interval '1 hour');
select pg_temp.own(pg_temp.p('chaser'), now() - interval '1 day');
select pg_temp.points(pg_temp.p('victim'), 5000000);
select pg_temp.points(pg_temp.p('rival'), 4000000);
select private.refresh_board_standings(now());
update public.learner_board_standings set ranked_on = ranked_on - 1;
select pg_temp.points(pg_temp.p('rival'), 6000000);
-- New on the board today, 500 points behind the victim.
select pg_temp.points(pg_temp.p('chaser'), 4999500);

-- ── The run ────────────────────────────────────────────────────────────
select ok(private.notify_nudges(now()) > 0, 'the nudge job makes notifications');

select is((select prev_rank from public.learner_board_standings
            where user_id = pg_temp.p('victim') and scope = 'kenya'), 1,
  'the standings keep yesterday''s place');
select is((select rank from public.learner_board_standings
            where user_id = pg_temp.p('victim') and scope = 'kenya'),
          (select st.rank from private.leaderboard_standing(pg_temp.p('victim'), 'all', 'week') as st),
  '...and today''s is the leaderboard''s');

select is(pg_temp.got(pg_temp.p('victim'), 'overtaken'), 1, 'passed on the week''s board: overtaken');
select is(pg_temp.par(pg_temp.p('victim'), 'overtaken', 'rival'),
          '@' || private.mask_username((select username::text from public.profiles where id = pg_temp.p('rival'))),
  '...naming the rival as the board does, masked when private');
select is(pg_temp.par(pg_temp.p('victim'), 'overtaken', 'was') || '>' || pg_temp.par(pg_temp.p('victim'), 'overtaken', 'rank'),
          '1>2', '...from first to second');
select is(pg_temp.nudges(pg_temp.p('rival')), 0, 'the one who drove today hears nothing');
select is(pg_temp.got(pg_temp.p('chaser'), 'so_close'), 1, 'a drive from the next place: so close');
select is(pg_temp.par(pg_temp.p('chaser'), 'so_close', 'gap'), '500', '...with the points to go');

select is(pg_temp.got(pg_temp.p('pacer'), 'test_pace'), 1, 'behind the pace to the test: test_pace');
select is(pg_temp.par(pg_temp.p('pacer'), 'test_pace', 'perDay'), '3', '...three levels a day');
select is(pg_temp.got(pg_temp.p('streaker'), 'streak_at_risk'), 1, 'practised yesterday, not today: the streak at risk');
select is(pg_temp.par(pg_temp.p('streaker'), 'streak_at_risk', 'days'), '4', '...its length');
select is((select blob_streak_freezes from public.learner_track_summary
            where user_id = pg_temp.p('frozen') and school_id is null), 1::smallint,
  'the phone''s freezes reach the summary');
select is(pg_temp.got(pg_temp.p('frozen'), 'streak_saved'), 1, 'a freeze covered yesterday: streak saved');
select is(pg_temp.par(pg_temp.p('frozen'), 'streak_saved', 'freezes'), '0', '...none left');
select is(pg_temp.got(pg_temp.p('lost'), 'streak_lost'), 1, 'the streak died last night: streak lost');
select is(pg_temp.got(pg_temp.p('mile'), 'streak_milestone_next'), 1, 'one drive from seven days: the milestone');
select is(pg_temp.got(pg_temp.p('grad'), 'graduated'), 1, 'passed the test: graduated, once');
select is(pg_temp.nudges(pg_temp.p('grad')) - pg_temp.got(pg_temp.p('grad'), 'graduated'), 0, '...and nothing else');
select is(pg_temp.got(pg_temp.p('asker'), 'test_result_ask'), 1, 'days after the test with no result: how did it go');
select is(pg_temp.nudges(pg_temp.p('staffer')), 0, 'never DriveRush staff');
select is(pg_temp.nudges(pg_temp.p('told')), 0, 'nothing when the follow-ups already wrote today');
select is(pg_temp.nudges(pg_temp.p('backed')) - 3, 0, 'three unanswered in a row: we stop');
select is(pg_temp.got(pg_temp.p('idler'), 'pass_idle'), 1, 'a pass running and quiet: pass idle');
select is((select kind from public.notifications where recipient_id = pg_temp.p('both')
            and kind = any (private.nudge_kinds())), 'test_pace', 'the most useful one wins: the test before the streak');
select is((select kind from public.notifications where recipient_id = pg_temp.p('varied')
            and kind = any (private.nudge_kinds()) and created_at >= now()), 'ready_set_date',
  'a kind sent lately goes behind the others');
select is(pg_temp.nudges(pg_temp.p('old')), 0, 'past their month: nothing');
select is(pg_temp.nudges(pg_temp.p('muted')), 0, 'a kind switched off is not sent');
select is((select count(*)::integer from public.notifications
            where kind = any (private.nudge_kinds()) and created_at >= now()
              and (archived_at is null or email_state <> 'queued')), 0,
  'every nudge is email only and queued to send');

-- ── Once a day ─────────────────────────────────────────────────────────
select private.notify_nudges(now());
select is((select count(*)::integer from public.notifications
            where recipient_id in (select (jsonb_each_text(to_jsonb(p))).value::uuid from p)
              and kind = any (private.nudge_kinds()) and created_at >= now()),
          (select count(distinct recipient_id)::integer from public.notifications
            where recipient_id in (select (jsonb_each_text(to_jsonb(p))).value::uuid from p)
              and kind = any (private.nudge_kinds()) and created_at >= now()),
  'running it again the same day sends nothing more');

select * from finish();
rollback;
