-- ===================================================
-- pgTAP: the follow-up emails (owner, 2026-12-08)
-- ===================================================
-- The daily follow-ups go to the right learner on the right day, once,
-- at most one every two days, never to staff or school people, and never
-- offer a pass to someone who has one; a school's owner hears about set-up
-- two days after taking it over, and every Monday about their week. Each
-- is email only (archived at once, never on the bell). Everything runs in
-- one rolled-back transaction.
-- ===================================================
begin;

select plan(20);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.got(p_user uuid, p_kind text) returns integer language sql as $$
  select count(*)::integer from public.notifications where recipient_id = p_user and kind = p_kind $$;
-- A learner's own track, with the summary the progress refresh would keep.
create function pg_temp.own(p_user uuid, p_next text, p_active timestamptz,
                            p_streak integer default 0, p_test date default null)
returns void language sql as $$
  insert into public.learner_track_summary
    (track_id, user_id, school_id, next_level_id, first_active_at, last_active_at, streak_days, test_date)
  select t.id, p_user, null, p_next, p_active - interval '20 days', p_active, p_streak, p_test
    from public.learner_tracks as t where t.user_id = p_user and t.school_id is null
  on conflict (track_id) do update
    set next_level_id = excluded.next_level_id, first_active_at = excluded.first_active_at,
        last_active_at = excluded.last_active_at, streak_days = excluded.streak_days,
        test_date = excluded.test_date;
$$;

create temp table lv as
select (select id from public.catalog_levels
         where course_id = 'board' and retired_at is null and private.board_level_free(id)
         order by position desc limit 1) as free_level,
       (select id from public.catalog_levels
         where course_id = 'board' and retired_at is null and kind <> 'mock'
           and not private.board_level_free(id)
         order by position limit 1) as paid_level;
create function pg_temp.lv(k text) returns text language sql as $$
  select case k when 'free' then free_level else paid_level end from lv $$;

-- The people.
create temp table p as select
  tests.make_persona('fresh') as fresh,
  tests.make_persona('roadie') as roadie,
  tests.make_persona('streaker') as streaker,
  tests.make_persona('quiet') as quiet,
  tests.make_persona('tester') as tester,
  tests.make_persona('busy') as busy,
  tests.make_persona('staffer', 'driverush_admin') as staffer;
create function pg_temp.p(k text) returns uuid language sql as $$ select (to_jsonb(p) ->> k)::uuid from p $$;

-- Onboarded a day and a half ago, nothing practised (the staffer too).
update public.profiles set onboarded_at = now() - interval '36 hours'
 where id in (pg_temp.p('fresh'), pg_temp.p('staffer'));
-- At the end of the free road yesterday.
select pg_temp.own(pg_temp.p('roadie'), pg_temp.lv('paid'), now() - interval '3 hours');
-- Three days in a row, still on the free road.
select pg_temp.own(pg_temp.p('streaker'), pg_temp.lv('free'), now() - interval '2 hours', 3);
-- Quiet for seven and a half days.
select pg_temp.own(pg_temp.p('quiet'), pg_temp.lv('free'), now() - interval '7 days 12 hours');
-- The NTSA test in a week, with a pass running.
select pg_temp.own(pg_temp.p('tester'), pg_temp.lv('free'), now() - interval '2 days', 0,
                   private.nairobi_day(now()) + 7);
select tests.give_school_pass(pg_temp.p('tester'), pg_temp.w('school_a')::uuid);
-- Both the free road and the test in a week: only one of them today.
select pg_temp.own(pg_temp.p('busy'), pg_temp.lv('paid'), now() - interval '1 hour', 0,
                   private.nairobi_day(now()) + 7);
-- A learner with a school pass at the end of the free road on their own track.
select pg_temp.own(pg_temp.w('learner_a1')::uuid, pg_temp.lv('paid'), now() - interval '1 hour');
-- School A's owner took it over two and a half days ago; it is not public.
update public.school_members set created_at = now() - interval '2 days 12 hours'
 where school_id = pg_temp.w('school_a')::uuid and role = 'owner';

select ok(pg_temp.lv('free') is not null and pg_temp.lv('paid') is not null,
  'the catalog has free and paid board levels');
select ok(private.notify_follow_ups() > 0, 'the follow-ups job makes notifications');

-- ── Who hears what ─────────────────────────────────────────────────────
select is(pg_temp.got(pg_temp.p('fresh'), 'first_drive'), 1,
  'a learner who never practised hears about their first drive the next day');
select is(pg_temp.got(pg_temp.p('staffer'), 'first_drive'), 0, '...but DriveRush staff never do');
select is(pg_temp.got(pg_temp.p('roadie'), 'free_road_done'), 1,
  'the end of the free road offers the pass');
select is((select (params ->> 'price')::integer from public.notifications
            where recipient_id = pg_temp.p('roadie') and kind = 'free_road_done'),
          (select price_kes from private.pass_prices() where code = 'learner_pass'),
  '...at today''s price');
select is((select params ->> 'code' from public.notifications
            where recipient_id = pg_temp.p('roadie') and kind = 'free_road_done'),
          (select invite_code from public.profiles where id = pg_temp.p('roadie')),
  '...with their invite code');
select is(pg_temp.got(pg_temp.w('learner_a1')::uuid, 'free_road_done'), 0,
  'someone with a pass running is never offered one');
select is(pg_temp.got(pg_temp.p('streaker'), 'invite_friends'), 1,
  'three days in a row asks them to invite friends');
select is(pg_temp.got(pg_temp.p('quiet'), 'come_back'), 1, 'a week quiet asks them back');
select is(pg_temp.got(pg_temp.p('tester'), 'test_countdown'), 1, 'a test in a week counts down');
select is((select params ->> 'full' from public.notifications
            where recipient_id = pg_temp.p('tester') and kind = 'test_countdown'), 'true',
  '...with no price for someone with a pass');
select is((select count(*)::integer from public.notifications
            where recipient_id = pg_temp.p('busy') and kind = any (private.follow_up_kinds())), 1,
  'one follow-up a day at most: the test first');
select is(pg_temp.got(pg_temp.w('owner_a')::uuid, 'school_setup_left'), 1,
  'a school''s owner hears what is left two days after taking it over');
-- Only this run's follow-ups (made at the transaction's now()): the local
-- stack's own daily job (15:00 UTC) makes and sends real ones beside them.
select is((select count(*)::integer from public.notifications
            where kind = any (private.follow_up_kinds()) and created_at >= now()
              and archived_at is null), 0,
  'follow-ups are email only, never on the bell');
select is((select count(*)::integer from public.notifications
            where kind = any (private.follow_up_kinds()) and created_at >= now()
              and email_state <> 'queued'), 0,
  '...and every one is queued to send');
select ok((select count(*) from public.notifications
            where kind = any (private.follow_up_kinds()) and created_at >= now()) > 0,
  '...of the ones this run made');

-- ── Once, and two days apart ───────────────────────────────────────────
select private.notify_follow_ups();
select is((select count(*)::integer from public.notifications where kind = any (private.follow_up_kinds())),
          (select count(distinct dedupe_key)::integer from public.notifications where kind = any (private.follow_up_kinds())),
  'running it again sends nothing twice');
-- Busy drives again tomorrow, still at the free road's end.
update public.learner_track_summary set last_active_at = now() + interval '20 hours'
 where user_id = pg_temp.p('busy') and school_id is null;
select private.notify_follow_ups(now() + interval '1 day');
select is(pg_temp.got(pg_temp.p('busy'), 'free_road_done'), 0,
  'the next day is still inside the two days');

-- ── The owners' week ───────────────────────────────────────────────────
update public.schools set status = 'active' where id = pg_temp.w('school_a')::uuid;
select private.notify_weekly();
select private.notify_weekly();
select is(pg_temp.got(pg_temp.w('owner_a')::uuid, 'school_week'), 1,
  'a school with students: its owner gets the week, once a week');

select * from finish();
rollback;
