-- ===================================================
-- pgTAP: every invite expires in 7 days, and says where it stands (owner, 2026-12-01)
-- ===================================================
-- Student invites and team invites alike stay open private.invite_lifetime()
-- (7 days) after they were last sent. The Invites page (school_invites,
-- school_invite_counts) gives each one status: waiting, expired, accepted,
-- declined or withdrawn. The owner and staff see the team's invites too; an
-- admin sees the students' only; nobody outside the school sees any.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(19);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);
-- The status the owner's Invites page shows for an email.
create function pg_temp.status(p_email text) returns text language sql as $$
  select tests.value_as(pg_temp.w('owner_a'), format(
    'select status from public.school_invites(%L, p_limit => 200) where email = %L', pg_temp.w('school_a'), p_email))
$$;

-- ── Seven days, for every kind of invite ───────────────────────────────
select is(private.invite_lifetime(), interval '7 days', 'an invite stays open 7 days');
create temp table s as
  select tests.run_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'wait@inv.test')$$, pg_temp.w('a1')))::uuid as id;
select is((select expires_at from public.school_student_links where id = (select id from s)), now() + interval '7 days',
  'a student invite lapses 7 days after it is sent');
select tests.run_as(pg_temp.w('owner_a'), format($$select public.school_add_admin(%L, 'team@inv.test', array[%L]::uuid[])$$,
  pg_temp.w('school_a'), pg_temp.w('a1')));
select is((select expires_at from public.school_member_invites where email = 'team@inv.test'), now() + interval '7 days',
  'and so does a team invite');

-- ── Each status ────────────────────────────────────────────────────────
select is(pg_temp.status('wait@inv.test'), 'waiting', 'sent and open: waiting');
select is(pg_temp.status('team@inv.test'), 'waiting', 'a team invite too');

select tests.run_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'late@inv.test')$$, pg_temp.w('a1')));
update public.school_student_links set expires_at = now() - interval '1 minute' where email = 'late@inv.test';
select is(pg_temp.status('late@inv.test'), 'expired', 'past its 7 days: expired');

create temp table gone as
  select tests.run_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'gone@inv.test')$$, pg_temp.w('a1')))::uuid as id;
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_cancel_student_invite(%L)', (select id from gone)));
select is(pg_temp.status('gone@inv.test'), 'withdrawn', 'taken back: withdrawn');

select is(pg_temp.status((select email::text from public.school_student_links where id = pg_temp.w('link_a1')::uuid)), 'accepted',
  'a student who paid and joined: accepted');

-- Someone with an account says no to a team invite.
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])',
  pg_temp.w('school_a'), (select email from auth.users where id = pg_temp.w('learner_free')::uuid), pg_temp.w('a1')));
select tests.run_as(pg_temp.w('learner_free'), format('select public.school_decline_member_invite(%L)',
  (select id from public.school_member_invites
    where email = (select email from auth.users where id = pg_temp.w('learner_free')::uuid)
      and school_id = pg_temp.w('school_a')::uuid and status = 'pending')));
select is(pg_temp.status((select email::text from auth.users where id = pg_temp.w('learner_free')::uuid)), 'declined',
  'said no: declined');

-- Sending an expired invite again opens it again.
update public.school_student_links set last_sent_at = now() - interval '11 minutes' where email = 'late@inv.test';
select tests.run_as(pg_temp.w('owner_a'), format('select email from public.school_resend_student_invite(%L)',
  (select id from public.school_student_links where email = 'late@inv.test')));
select is(pg_temp.status('late@inv.test'), 'waiting', 'sent again: waiting, for another 7 days');

-- ── Filters and counts ─────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select count(*) from public.school_invites(%L, p_status => 'withdrawn', p_limit => 200)$$, pg_temp.w('school_a'))), '1',
  'the status filter keeps only that status');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select (select sum(invites) from public.school_invite_counts(%L))::int = (select max(total_count) from public.school_invites(%L, p_limit => 1))::int$$,
  pg_temp.w('school_a'), pg_temp.w('school_a'))), 'true',
  'the counts add up to the whole list');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select count(*) from public.school_invites(%L, p_status => 'sent; drop table')$$,
  pg_temp.w('school_a'))), '22023', 'an unknown status is refused');

-- ── Who sees which ─────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('admin_a1'), format(
  $$select count(*) from public.school_invites(%L, p_kind => 'team', p_limit => 200)$$, pg_temp.w('school_a'))), '0',
  'an admin sees no team invites');
select ok(tests.value_as(pg_temp.w('admin_a1'), format(
  $$select count(*) from public.school_invites(%L, p_kind => 'student', p_limit => 200)$$, pg_temp.w('school_a')))::int >= 4,
  'but every student invite of the school');
select ok(tests.value_as(pg_temp.w('staff'), format(
  $$select count(*) from public.school_invites(%L, p_kind => 'team', p_limit => 200)$$, pg_temp.w('school_a')))::int >= 2,
  'staff see the team''s invites');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select count(*) from public.school_invites(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s admin sees none');
select is(tests.sqlstate_as(pg_temp.w('admin_ab'), format(
  $$select count(*) from public.school_invites(%L, p_kind => 'team')$$, pg_temp.w('school_b'))), 'ok',
  'a two-school admin reads school B''s list as B''s admin...');
select is(tests.value_as(pg_temp.w('admin_ab'), format(
  $$select count(*) from public.school_invites(%L, p_kind => 'team')$$, pg_temp.w('school_b'))), '0',
  '...with no team invites in it');

select * from finish();
rollback;
