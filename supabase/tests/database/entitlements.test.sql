-- ===================================================
-- pgTAP: tracks, passes and tiers, the token hook and school progress
-- ===================================================
-- Several passes at once, one progress track each (owner, 2026-11-30): the
-- chosen track decides tier, full access and whether progress may be saved;
-- a learner joins a school by paying it, never by saying yes alone; the
-- access token carries a console role only on a password or Google session;
-- a school reads only its own track of its enrolled learners, an admin only
-- in their branches. now() is fixed inside the transaction, so dates
-- compare exactly.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(33);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);
create function pg_temp.ent(p_user text, p_col text) returns text
  language sql as $$ select tests.value_as(p_user, format('select %I from public.my_entitlement()', p_col)) $$;
create function pg_temp.email(p_user text) returns extensions.citext
  language sql as $$ select email::extensions.citext from auth.users where id = p_user::uuid $$;

-- ── Own pass, then a school's (owner, 2026-11-30) ──────────────────────
insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
select pg_temp.w('learner_free')::uuid, private.ensure_own_track(pg_temp.w('learner_free')::uuid),
       p.id, now() - interval '5 days', now() + interval '55 days', 'grant'
  from public.plans as p where p.code = 'learner_pass';
select is(pg_temp.ent(pg_temp.w('learner_free'), 'tier'), 'paid', 'a learner with their own pass is paid');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'full_access'), 'true', 'and has full access');

select isnt(tests.run_as(pg_temp.w('owner_a'), format('select public.school_add_student(%L, %L)',
  pg_temp.w('a1'), pg_temp.email(pg_temp.w('learner_free')))), null,
  'a school invites them');
create temp table inv as
  select id from public.school_student_links
   where email = pg_temp.email(pg_temp.w('learner_free')) and status = 'pending';
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.learner_accept_school_link(%L)', (select id from inv))), 'P0001',
  'saying yes alone does not join: they pay the school''s pass (payment_required)');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'pending_invites'), '1', 'the invite waits for them');

-- They pay (as settle_payment leaves it: a school track, the invite enrolled).
create temp table t as select tests.give_school_pass(pg_temp.w('learner_free')::uuid, pg_temp.w('school_a')::uuid) as id;
select private.activate_link((select id from inv), pg_temp.w('learner_free')::uuid);
select is(pg_temp.ent(pg_temp.w('learner_free'), 'tier'), 'school', 'the new pass is the chosen one: the school car');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'chosen_track_id'), (select id::text from t), 'its track is chosen');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'other_running'), 'true', 'their own pass runs alongside');
select is((select ends_at from public.learner_subscriptions
            where track_id = private.ensure_own_track(pg_temp.w('learner_free')::uuid)), now() + interval '55 days',
  'the school pass does not move their own pass (parallel, not stacked)');
select is(tests.value_as(pg_temp.w('learner_free'), 'select count(*) from public.my_tracks()'), '2',
  'they have two tracks');

select is(tests.run_as(pg_temp.w('learner_free'), format('select public.choose_track(%L)',
  private.ensure_own_track(pg_temp.w('learner_free')::uuid))), '', 'they switch to their own progress');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'tier'), 'paid', 'and are paid again, sponsor cars');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'school_id'), '<null>', 'with no school on the own track');

-- The school pass ends; they go back to it.
update public.learner_subscriptions set starts_at = now() - interval '61 days', ends_at = now() - interval '1 day'
 where track_id = (select id from t);
select tests.run_as(pg_temp.w('learner_free'), format('select public.choose_track(%L)', (select id from t)));
select is(pg_temp.ent(pg_temp.w('learner_free'), 'tier'), 'free', 'an ended school pass is no tier');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'full_access'), 'false', 'and opens nothing');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'writable'), 'false', 'its progress is read-only');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'school_name'), 'Test School A', 'and says whose pass ended');

-- ── Tiers ──────────────────────────────────────────────────────────────
select is(pg_temp.ent(pg_temp.w('learner_a2'), 'tier'), 'school', 'a learner who paid a school is school');
select is(pg_temp.ent(pg_temp.w('learner_a2'), 'full_access'), 'true', 'with full access');
select is(pg_temp.ent(pg_temp.w('owner_b'), 'tier'), 'free', 'an account with nothing is free');

-- ── The access token ───────────────────────────────────────────────────
select is(tests.claims_for(pg_temp.w('staff')::uuid) ->> 'user_role', 'driverush_admin',
  'a DriveRush admin''s password session carries their role');
select is(tests.claims_for(pg_temp.w('staff')::uuid, 'otp') ->> 'user_role', 'user',
  'an emailed-code session carries only user');
select is(tests.claims_for(pg_temp.w('staff')::uuid, 'oauth') ->> 'user_role', 'driverush_admin',
  'a DriveRush admin''s Google session carries their role');
select is(tests.claims_for(pg_temp.w('su')::uuid) ->> 'user_role', 'driverush_su',
  'a su''s password session carries su');
select is(tests.value_as('otp:' || pg_temp.w('su'), 'select private.is_staff()'), 'false',
  'the database itself ignores console roles on an emailed-code session');

-- ── School progress: its own track, by branch ──────────────────────────
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_release_student(%L)', (select id from inv)));
insert into public.learner_progress (user_id, track_id, store, data)
values (pg_temp.w('learner_a1')::uuid, private.ensure_own_track(pg_temp.w('learner_a1')::uuid), 'board', '{"json": {"state": {"learned": ["lv:kerbs"]}}}'),
       (pg_temp.w('learner_a1')::uuid, pg_temp.w('track_a1')::uuid, 'board', '{"json": {"state": {"learned": ["lv:kerbs", "lv:stops"]}}}');
select is(tests.value_as(pg_temp.w('owner_a'), format('select count(*) from public.school_student_progress(%L)', pg_temp.w('school_a'))), '2',
  'the owner sees every enrolled learner''s progress');
select is(tests.value_as(pg_temp.w('admin_a1'), format('select count(*) from public.school_student_progress(%L)', pg_temp.w('school_a'))),
  '2', 'a branch admin sees every branch''s learners (an admin runs the whole school)');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select count(*) from public.school_student_progress(%L)', pg_temp.w('school_a'))),
  '42501', 'another school''s admin is refused');
select is(tests.value_as(pg_temp.w('admin_a1'), format('select levels_done from public.school_student_progress(%L) where user_id = %L', pg_temp.w('school_a'), pg_temp.w('learner_a1'))),
  '2', 'the board comes from the school''s own track, never the learner''s own');
select is(tests.value_as(pg_temp.w('admin_a1'), format('select string_agg(user_id::text, '','') from public.school_student_progress(%L, %L)', pg_temp.w('school_a'), pg_temp.w('a2'))),
  pg_temp.w('learner_a2'), 'asking for another branch filters to it');

update public.learner_subscriptions set starts_at = now() - interval '61 days', ends_at = now() - interval '1 day'
 where track_id = pg_temp.w('track_a2')::uuid;
select is(tests.value_as(pg_temp.w('owner_a'), format('select count(*) filter (where not pass_running) from public.school_student_progress(%L)', pg_temp.w('school_a'))), '1',
  'once a learner''s pass ends, the school still sees them, read-only');
select is(tests.run_as(pg_temp.w('owner_a'), format('select public.school_release_student(%L)', pg_temp.w('link_a2'))), '',
  'the school releases them');
select is(tests.value_as(pg_temp.w('owner_a'), format('select count(*) from public.school_student_progress(%L)', pg_temp.w('school_a'))), '1',
  'and no longer sees them');

select * from finish();
rollback;
