-- ===================================================
-- pgTAP: school owners, admins and branches
-- ===================================================
-- One owner per school; at most 50 admins (pending invites count); admins
-- tied to branches of their own school; invites taken up on sign-up; staff
-- create schools and hand them to a new owner.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(36);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.add_admin(p_email text, p_branch text) returns text
  language sql as $$ select tests.run_as(pg_temp.w('owner_a'), format(
    'select public.school_add_admin(%L, %L, array[%L]::uuid[])', pg_temp.w('school_a'), p_email, pg_temp.w(p_branch))) $$;
create function pg_temp.admins() returns integer language sql as $$
  select (select count(*) from public.school_members where school_id = pg_temp.w('school_a')::uuid and role = 'admin')::int
       + (select count(*) from public.school_member_invites
           where school_id = pg_temp.w('school_a')::uuid and role = 'admin' and status = 'pending')::int $$;

-- ── An invite becomes a membership only when the person accepts ──────
select is(pg_temp.add_admin('mwangi@example.test', 'a2'), 'invited', 'an admin email with no account is invited');
create temp table mwangi as select tests.make_persona('mwangi', null, true, 'mwangi@example.test') as id;
select is(
  (select count(*)::int from public.school_members where user_id = (select id from mwangi)), 0,
  'signing up joins no school (owner, 2026-11-30)');
select is(tests.value_as((select id::text from mwangi), 'select count(*) from public.my_member_invites()'), '1',
  'they see the invite waiting for them');
select is(tests.sqlstate_as(pg_temp.w('learner_free'),
  format('select public.school_accept_member_invite(%L)',
         (select id from public.school_member_invites where email = 'mwangi@example.test' and status = 'pending'))), '42501',
  'someone else cannot accept their invite');
select is(tests.run_as((select id::text from mwangi),
  format('select public.school_accept_member_invite(%L)',
         (select id from public.school_member_invites where email = 'mwangi@example.test' and status = 'pending'))),
  pg_temp.w('school_a'), 'they accept it, and land in the school');
select is(
  (select role::text from public.school_members where user_id = (select id from mwangi)), 'admin',
  'accepting makes them an admin');
select is(
  (select array_agg(mb.branch_id)::text from public.school_member_branches as mb
     join public.school_members as m on m.id = mb.member_id where m.user_id = (select id from mwangi)),
  format('{%s}', pg_temp.w('a2')),
  'tied to the branch they were invited to');
select is(tests.value_as((select id::text from mwangi),
  format('select count(*) from public.school_student_links where school_id = %L', pg_temp.w('school_a'))), '2',
  'and they see every branch''s students (their branch is only their default)');

-- ── Admins only on their own school's branches ─────────────────────────
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])',
  pg_temp.w('school_a'), 'x@example.test', pg_temp.w('b1'))), 'P0001',
  'an admin cannot be tied to another school''s branch');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_add_admin(%L, %L, %L::uuid[])',
  pg_temp.w('school_a'), 'x@example.test', '{}')), 'P0001',
  'an admin needs at least one branch');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])',
  pg_temp.w('school_a'), (select email from auth.users where id = pg_temp.w('owner_a')::uuid), pg_temp.w('a1'))), 'P0001',
  'the owner cannot also be an admin');
select throws_ok(
  format('insert into public.school_member_branches (member_id, branch_id, school_id) values (%L, %L, %L)',
    pg_temp.w('member_a1'), pg_temp.w('b1'), pg_temp.w('school_a')),
  '23503', null, 'the database refuses a branch from another school (foreign key on the pair)');

-- ── A person can be an admin of several schools, on their yes ──────────
select is(tests.run_as(pg_temp.w('owner_b'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])',
  pg_temp.w('school_b'), (select email from auth.users where id = pg_temp.w('admin_a1')::uuid), pg_temp.w('b1'))), 'invited',
  'school A''s admin is invited to school B (the owner is not told they have an account)');
select is(tests.value_as(pg_temp.w('admin_a1'), 'select count(*) from public.my_schools()'), '1',
  'they are not in school B until they say yes');
create temp table b_invite as
  select id from public.school_member_invites
   where school_id = pg_temp.w('school_b')::uuid and status = 'pending'
     and email = (select email from auth.users where id = pg_temp.w('admin_a1')::uuid);
select is(tests.sqlstate_as(pg_temp.w('admin_a2'), format('select public.school_decline_member_invite(%L)', (select id from b_invite))), '42501',
  'no one else can decline it for them');
select is(tests.run_as(pg_temp.w('admin_a1'), format('select public.school_accept_member_invite(%L)', (select id from b_invite))),
  pg_temp.w('school_b'), 'they accept');
select is(tests.value_as(pg_temp.w('admin_a1'), 'select string_agg(role::text, '','' order by name) from public.my_schools()'), 'admin,admin',
  'and run both schools, each as an admin');
select is(tests.value_as(pg_temp.w('admin_a1'), 'select count(distinct school_id) from public.school_members'), '2',
  'and see both schools'' teams');

-- A third school's invite, declined: the school sees it declined.
select is(tests.run_as(pg_temp.w('owner_b'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])',
  pg_temp.w('school_b'), 'decliner@example.test', pg_temp.w('b1'))), 'invited', 'an invite to someone else');
create temp table decliner as select tests.make_persona('decliner', null, true, 'decliner@example.test') as id;
select is(tests.run_as((select id::text from decliner),
  format('select public.school_decline_member_invite(%L)',
         (select id from public.school_member_invites where email = 'decliner@example.test' and status = 'pending'))), '',
  'they decline it');
select is((select status::text from public.school_member_invites where email = 'decliner@example.test'), 'declined',
  'the school sees it declined');
select is(tests.sqlstate_as((select id::text from decliner),
  format('select public.school_accept_member_invite(%L)',
         (select id from public.school_member_invites where email = 'decliner@example.test'))), 'P0001',
  'a declined invite can no longer be accepted');

-- ── At most 50 admins, pending invites included ────────────────────────
select is(pg_temp.admins(), 4, 'school A starts with four admins (one of them an admin of school B too)');
select lives_ok(
  $$ select pg_temp.add_admin(format('filler%s@example.test', n), 'a1') from generate_series(1, 46) as n $$,
  'the owner fills the school to 50 admins (most of them invites)');
select is(pg_temp.admins(), 50, 'fifty admins');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])',
  pg_temp.w('school_a'), 'one-too-many@example.test', pg_temp.w('a1'))), 'P0001',
  'the 51st is refused (admin_limit)');
select is(tests.run_as(pg_temp.w('owner_a'), format('select public.school_remove_admin(%L)', pg_temp.w('member_a1'))), '',
  'removing an admin');
select is(pg_temp.add_admin('one-more@example.test', 'a1'), 'invited', 'makes room for another');

-- ── One owner per school ───────────────────────────────────────────────
select throws_ok(
  format('insert into public.school_members (school_id, user_id, role) values (%L, %L, %L)',
    pg_temp.w('school_a'), pg_temp.w('learner_free'), 'owner'),
  '23505', null, 'a second owner row is refused');

-- ── Staff create schools and set owners ────────────────────────────────
create temp table new_school as select tests.run_as(pg_temp.w('staff'),
  $$select public.admin_create_school('Fresh School', 'fresh-school', 'founder@example.test')$$)::uuid as id;
select is(
  (select role::text from public.school_member_invites where school_id = (select id from new_school) and status = 'pending'),
  'owner', 'a school created for an email with no account waits on an owner invite');
create temp table founder as select tests.make_persona('founder', null, true, 'founder@example.test') as id;
select is(tests.run_as((select id::text from founder),
  format('select public.school_accept_member_invite(%L)',
         (select id from public.school_member_invites where school_id = (select id from new_school) and status = 'pending'))),
  (select id::text from new_school), 'the founder accepts');
select ok(
  exists (select 1 from public.school_members where school_id = (select id from new_school)
           and user_id = (select id from founder) and role = 'owner'),
  'and is the owner');

select is(tests.run_as(pg_temp.w('staff'), format('select public.admin_hand_over_school(%L, %L)',
  pg_temp.w('school_b'), (select email from auth.users where id = pg_temp.w('learner_free')::uuid))), 'invited',
  'staff hand school B to an existing account: an invite, never a change on its own');
select is(
  (select user_id::text from public.school_members where school_id = pg_temp.w('school_b')::uuid and role = 'owner'),
  pg_temp.w('owner_b'), 'the old owner stays until the new one accepts');
select is(tests.run_as(pg_temp.w('learner_free'),
  format('select public.school_accept_member_invite(%L)',
         (select id from public.school_member_invites where school_id = pg_temp.w('school_b')::uuid and role = 'owner' and status = 'pending'))),
  pg_temp.w('school_b'), 'they accept');
select is(
  (select user_id::text from public.school_members where school_id = pg_temp.w('school_b')::uuid and role = 'owner'),
  pg_temp.w('learner_free'), 'and replace the old owner');

select * from finish();
rollback;
