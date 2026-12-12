-- ===================================================
-- pgTAP: nudges, phase 3 (owner, 2026-12-12)
-- ===================================================
-- A friend who passed you (one you invited, or the one who invited you),
-- named as the boards name them; what each kind brought back, by day
-- (nudge_outcomes: practised within a day of it); and the weighted pick: a
-- kind that brings learners back moves ahead of one that doesn't, while the
-- urgent ones keep their places. One rolled-back transaction.
-- ===================================================
begin;

select plan(13);

create function pg_temp.got(p_user uuid, p_kind text) returns integer language sql as $$
  select count(*)::integer from public.notifications where recipient_id = p_user and kind = p_kind $$;
create function pg_temp.par(p_user uuid, p_kind text, p_key text) returns text language sql as $$
  select params ->> p_key from public.notifications where recipient_id = p_user and kind = p_kind
   order by created_at desc limit 1 $$;
create function pg_temp.today_kind(p_user uuid) returns text language sql as $$
  select kind from public.notifications
   where recipient_id = p_user and kind = any (private.nudge_kinds()) and created_at >= now() $$;
create function pg_temp.own_track(p_user uuid) returns uuid language sql as $$
  select private.ensure_own_track(p_user) $$;
-- An own track that practised yesterday: warm, not today.
create function pg_temp.summary(p_user uuid) returns void language sql as $$
  insert into public.learner_track_summary
    (track_id, user_id, school_id, first_active_at, last_active_at, levels_done, levels_total, readiness)
  values (pg_temp.own_track(p_user), p_user, null, now() - interval '10 days', now() - interval '1 day', 10, 56, 20)
  on conflict (track_id) do update set last_active_at = excluded.last_active_at;
$$;
create function pg_temp.points(p_user uuid, p_points integer) returns void language sql as $$
  insert into public.learner_points_week (user_id, week_start, board_gain, changed_at)
  values (p_user, private.points_week(now()), p_points, now())
  on conflict (user_id, week_start) do update set board_gain = excluded.board_gain;
$$;

-- Start from a clean slate: no nudges of the last days, no outcomes.
delete from public.notifications
 where kind = any (private.nudge_kinds()) and created_at >= now() - interval '5 days';
delete from public.nudge_outcomes;

create temp table d as select private.nairobi_day(now()) as today;
create function pg_temp.today() returns date language sql as $$ select today from d $$;
-- 19:00 Nairobi yesterday, when yesterday's nudges went.
create function pg_temp.last_night() returns timestamptz language sql as $$
  select ((pg_temp.today() - 1)::timestamp + interval '19 hours') at time zone 'Africa/Nairobi' $$;

create temp table p as select
  tests.make_persona('host') as host,
  tests.make_persona('pal') as pal,
  tests.make_persona('back') as back,
  tests.make_persona('gone') as gone,
  tests.make_persona('both') as both;
create function pg_temp.p(k text) returns uuid language sql as $$ select (to_jsonb(p) ->> k)::uuid from p $$;

-- ── A friend passed you ────────────────────────────────────────────────
-- host invited pal; host led the week, then pal drove past.
update public.profiles set referred_by = pg_temp.p('host'), referred_at = now() where id = pg_temp.p('pal');
select pg_temp.summary(pg_temp.p('host'));
select pg_temp.summary(pg_temp.p('pal'));
update public.learner_track_summary set last_active_at = now() where user_id = pg_temp.p('pal');
select pg_temp.points(pg_temp.p('host'), 80000000);
select pg_temp.points(pg_temp.p('pal'), 70000000);
select private.refresh_board_standings(now());
update public.learner_board_standings set ranked_on = ranked_on - 1;
select pg_temp.points(pg_temp.p('pal'), 90000000);

-- ── What came back ─────────────────────────────────────────────────────
-- Two nudges last night: back practised this morning, gone didn't.
insert into public.notifications (recipient_id, kind, params, path, dedupe_key, email_state, archived_at, created_at)
values (pg_temp.p('back'), 'fix_mistakes', '{}', '/theory/mistakes', 'test:back', 'sent', now(), pg_temp.last_night()),
       (pg_temp.p('gone'), 'fix_mistakes', '{}', '/theory/mistakes', 'test:gone', 'sent', now(), pg_temp.last_night());
insert into public.learner_daily_activity (track_id, user_id, day, board_seconds, first_at, last_at)
values (pg_temp.own_track(pg_temp.p('back')), pg_temp.p('back'), pg_temp.today(), 300,
        pg_temp.last_night() + interval '14 hours', pg_temp.last_night() + interval '15 hours');
-- gone practised the morning before the nudge: that does not count.
insert into public.learner_daily_activity (track_id, user_id, day, board_seconds, first_at, last_at)
values (pg_temp.own_track(pg_temp.p('gone')), pg_temp.p('gone'), pg_temp.today() - 1, 300,
        pg_temp.last_night() - interval '10 hours', pg_temp.last_night() - interval '9 hours');

-- ── The weighted pick ──────────────────────────────────────────────────
-- Past weeks: redo for points brought back 1 in 10, signs 6 in 10.
insert into public.nudge_outcomes (day, kind, sent, returned)
select pg_temp.today() - g, k.kind, 100, k.back
  from generate_series(5, 9) as g
  cross join (values ('redo_for_points', 10), ('signs_progress', 60)) as k(kind, back);
-- both qualifies for each: a passed drive at 400, and signs gone quiet.
select pg_temp.summary(pg_temp.p('both'));
insert into public.learner_task_progress (track_id, user_id, challenge_id, attempts, best_stars, best_score, last_at)
select pg_temp.own_track(pg_temp.p('both')), pg_temp.p('both'), l.challenge_id, 1, 1, 400, now() - interval '1 day'
  from public.catalog_levels as l
 where l.course_id = 'board' and l.kind = 'drive' and l.retired_at is null
 order by l.position limit 1;
update public.learner_track_summary set sign_seconds = 900, signs_mastered = 30
 where user_id = pg_temp.p('both') and school_id is null;
insert into public.learner_daily_activity (track_id, user_id, day, sign_seconds, signs_graded)
values (pg_temp.own_track(pg_temp.p('both')), pg_temp.p('both'), pg_temp.today() - 6, 600, 20);

-- ── The run ────────────────────────────────────────────────────────────
select ok(private.notify_nudges(now()) > 0, 'the nudge job makes notifications');

select is(pg_temp.today_kind(pg_temp.p('host')), 'friend_overtook',
  'a friend they invited passed them: friend overtook (before a stranger''s overtaken)');
select is(pg_temp.par(pg_temp.p('host'), 'friend_overtook', 'friend'),
          '@' || (select username::text from public.profiles where id = pg_temp.p('pal')),
  '...naming the friend as the board does');
select is(pg_temp.par(pg_temp.p('host'), 'friend_overtook', 'invited'), 'true', '...one they invited');
select is(pg_temp.par(pg_temp.p('host'), 'friend_overtook', 'was') || '>'
          || pg_temp.par(pg_temp.p('host'), 'friend_overtook', 'rank'), '1>2', '...from first to second');

select is((select sent from public.nudge_outcomes where day = pg_temp.today() - 1 and kind = 'fix_mistakes'), 2,
  'last night''s nudges are counted by day and kind');
select is((select returned from public.nudge_outcomes where day = pg_temp.today() - 1 and kind = 'fix_mistakes'), 1,
  '...and those who practised within a day after theirs');
select is((select count(*)::integer from public.nudge_outcomes where day = pg_temp.today() - 6), 2,
  'older days are kept as they were');

select is(pg_temp.today_kind(pg_temp.p('both')), 'signs_progress',
  'the kind that brings learners back wins over a nominally higher one');

-- Again, with the rates the other way round: the redo wins.
delete from public.notifications where recipient_id = pg_temp.p('both') and created_at >= now();
update public.nudge_outcomes set returned = case kind when 'redo_for_points' then 60 else 10 end
 where day <= pg_temp.today() - 5;
select private.notify_nudges(now());
select is(pg_temp.today_kind(pg_temp.p('both')), 'redo_for_points', '...and the other way round');

-- With no history every kind keeps its place.
delete from public.notifications where recipient_id = pg_temp.p('both') and created_at >= now();
delete from public.nudge_outcomes where day <= pg_temp.today() - 5;
select private.notify_nudges(now());
select is(pg_temp.today_kind(pg_temp.p('both')), 'redo_for_points', 'no history: the fixed order');

-- Recording twice changes nothing.
select is(private.record_nudge_outcomes(now()) >= 1, true, 'recording again rewrites the last days');
select is((select sent || '/' || returned from public.nudge_outcomes
            where day = pg_temp.today() - 1 and kind = 'fix_mistakes'), '2/1', '...with the same counts');

select * from finish();
rollback;
