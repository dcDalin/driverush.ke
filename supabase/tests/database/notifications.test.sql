-- ===================================================
-- pgTAP: notifications (owner, 2026-11-30)
-- ===================================================
-- Who hears what: a school's people by role and scope (all, mine, none),
-- the admin who enrolled a student, the learner, staff; never the person
-- who did it. Preferences per kind, everywhere and per school; one
-- notification per thing (dedupe), a class counted as one; a live message
-- on the person's own topic; each person reads and marks only their own.
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(34);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);
create function pg_temp.n(p_user text, p_kind text) returns integer language sql as $$
  select count(*)::int from public.notifications
   where recipient_id = pg_temp.w(p_user)::uuid and kind = p_kind and archived_at is null $$;
create function pg_temp.add(p_who text, p_branch text, p_email text) returns uuid language sql as $$
  select tests.run_as(pg_temp.w(p_who), format('select public.school_add_student(%L, %L)', pg_temp.w(p_branch), p_email))::uuid $$;

-- ── Who hears that a student was added ─────────────────────────────────
-- admin_a1 adds a student to branch A2 (not theirs).
select pg_temp.add('admin_a1', 'a2', 'n-1@x.test');
select is(pg_temp.n('owner_a', 'student_invited'), 1, 'the owner hears (owners hear all)');
select is(pg_temp.n('admin_a2', 'student_invited'), 1, 'the admin of that branch hears (mine)');
select is(pg_temp.n('admin_ab', 'student_invited'), 0, 'an admin of another branch does not (mine)');
select is(pg_temp.n('admin_a1', 'student_invited'), 0, 'the admin who did it is never told');
select is(pg_temp.n('owner_b', 'student_invited'), 0, 'another school hears nothing');

-- Scope all: admin_ab hears every branch from now on.
select tests.run_as(pg_temp.w('admin_ab'), format($$select public.set_notification_scope(%L, 'all')$$, pg_temp.w('school_a')));
select pg_temp.add('admin_a1', 'a2', 'n-2@x.test');
select is(pg_temp.n('admin_ab', 'student_invited'), 1, 'an admin who chose all hears every branch');
-- Scope none: the owner hears nothing from the school.
select tests.run_as(pg_temp.w('owner_a'), format($$select public.set_notification_scope(%L, 'none')$$, pg_temp.w('school_a')));
select pg_temp.add('admin_a1', 'a2', 'n-3@x.test');
select is(pg_temp.n('owner_a', 'student_invited'), 2, 'an owner who chose none hears no more');
select tests.run_as(pg_temp.w('owner_a'), format($$select public.set_notification_scope(%L, 'all')$$, pg_temp.w('school_a')));

-- ── The admin who enrolled a student hears about them ─────────────────
-- admin_a2 adds a student to A1 (not admin_a2's branch), then the owner
-- moves them: admin_a2 hears because they enrolled them.
create temp table enrolled as select pg_temp.add('admin_a2', 'a1', 'n-mine@x.test') as id;
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_move_student_branch(%L, %L)', (select id from enrolled), pg_temp.w('a1')));
select is(pg_temp.n('admin_a2', 'student_moved'), 1, 'the admin who enrolled a student hears it moved, even in another branch');

-- ── Preferences ────────────────────────────────────────────────────────
select tests.run_as(pg_temp.w('admin_a2'), format($$select public.set_notification_preference('student_invited', %L, false, false)$$, pg_temp.w('school_a')));
select pg_temp.add('admin_a1', 'a2', 'n-4@x.test');
select is(pg_temp.n('admin_a2', 'student_invited'), 3, 'a kind switched off for a school is not sent there (still the three before)');
select tests.run_as(pg_temp.w('admin_a2'), $$select public.set_notification_preference('student_invited', null, false, true)$$);
select pg_temp.add('admin_a1', 'a2', 'n-5@x.test');
select is(pg_temp.n('admin_a2', 'student_invited'), 3, 'the school''s own switch wins over everywhere');
select tests.run_as(pg_temp.w('admin_a2'), format($$select public.set_notification_preference('student_invited', %L, false, true)$$, pg_temp.w('school_a')));
select pg_temp.add('admin_a1', 'a2', 'n-6@x.test');
select is((select count(*)::int from public.notifications
            where recipient_id = pg_temp.w('admin_a2')::uuid and kind = 'student_invited' and archived_at is not null
              and email_state = 'queued'), 1,
  'email only: kept off the bell, queued for email');
select is(tests.sqlstate_as(pg_temp.w('admin_a2'), $$select public.set_notification_preference('no_such_kind', null, true, true)$$), 'P0002',
  'an unknown kind cannot be switched');

-- ── A class added at once is one notification, counted ─────────────────
select tests.run_as(pg_temp.w('admin_a1'), format($$select count(*) from public.school_add_students(%L, array['c1@x.test', 'c2@x.test', 'c3@x.test'])$$, pg_temp.w('a2')));
select is((select count(*)::int from public.notifications
            where recipient_id = pg_temp.w('owner_a')::uuid and kind = 'student_invited' and dedupe_key like 'bulk:%'), 1,
  'a class of three is one notification for the owner');
select is((select (params ->> 'count')::int from public.notifications
            where recipient_id = pg_temp.w('owner_a')::uuid and dedupe_key like 'bulk:%'), 3,
  '...that says three');

-- ── Live, on the person's own topic ────────────────────────────────────
select ok(exists (select 1 from realtime.messages
                   where topic = 'user:' || pg_temp.w('owner_a') and event = 'notification'),
  'a live message goes to user:<owner>');
select is((select count(*)::int from realtime.messages
            where topic = 'user:' || pg_temp.w('admin_a1') and event = 'notification'
              and payload ->> 'kind' = 'student_invited'),
  pg_temp.n('admin_a1', 'student_invited'),
  'live messages only for real notifications (none for what they did themselves)');

-- ── Learners and staff ─────────────────────────────────────────────────
-- A learner with an account is invited: they hear in the app too.
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_add_student(%L, %L)', pg_temp.w('a1'),
  (select email from auth.users where id = pg_temp.w('learner_free')::uuid)));
select is(pg_temp.n('learner_free', 'school_invited_you'), 1, 'a learner with an account hears a school invited them');
select tests.run_as(pg_temp.w('admin_a1'), format('select public.school_release_student(%L)', pg_temp.w('link_a1')));
select is(pg_temp.n('learner_a1', 'released_by_school'), 1, 'a released learner hears');
select is(pg_temp.n('owner_a', 'student_released'), 1, 'and so does the owner');
-- A team invite to someone with an account.
select tests.run_as(pg_temp.w('owner_b'), format('select public.school_add_admin(%L, %L, array[%L]::uuid[])',
  pg_temp.w('school_b'), (select email from auth.users where id = pg_temp.w('learner_free')::uuid), pg_temp.w('b1')));
select is(pg_temp.n('learner_free', 'team_invite'), 1, 'someone with an account hears a school invites them onto its team');
-- Who in the school did it is never told to a learner or an invitee (their
-- name may be their email; owner, 2026-12-01); the school's own people see it.
select is((select count(*)::int from public.notifications
            where recipient_id in (pg_temp.w('learner_free')::uuid, pg_temp.w('learner_a1')::uuid)
              and (params ? 'actor' or actor_id is not null)), 0,
  'a learner''s and an invitee''s notifications carry no actor, by name or id');
select ok((select bool_and(params ? 'actor') from public.notifications
            where recipient_id = pg_temp.w('owner_a')::uuid and kind = 'student_released'),
  'the owner''s say who released them');
select is(tests.value_as(pg_temp.w('learner_a1'),
  $$select count(*) from public.my_notifications() where params ? 'actor'$$), '0',
  'and the learner''s own read has none either');
-- A bank sent: staff hear.
select private.audit(pg_temp.w('school_a')::uuid, 'bank_sent', p_actor => pg_temp.w('owner_a')::uuid);
select is(pg_temp.n('staff', 'bank_to_check'), 1, 'staff hear a bank to check');
select is(pg_temp.n('su', 'bank_to_check'), 1, 'su too');
select is(pg_temp.n('owner_a', 'bank_to_check'), 0, 'the owner who sent it does not');

-- ── Dedupe ─────────────────────────────────────────────────────────────
create temp table once as
  select private.notify(pg_temp.w('owner_a')::uuid, 'student_ready', pg_temp.w('school_a')::uuid, '{}', '/school', 'once') as id;
select ok((select id from once) is not null, 'a notification is made');
select is(private.notify(pg_temp.w('owner_a')::uuid, 'student_ready', pg_temp.w('school_a')::uuid, '{}', '/school', 'once'), null,
  'the same thing again is not made twice');
select throws_ok(
  format($$insert into public.notifications (recipient_id, kind, dedupe_key, path) values (%L, 'student_ready', 'x', '//evil.test')$$, pg_temp.w('owner_a')),
  '23514', null, 'a link to another site is refused');

-- ── Each reads and marks only their own ────────────────────────────────
select is(tests.value_as(pg_temp.w('admin_a2'), 'select count(*) from public.notifications where recipient_id <> auth.uid()'), '0',
  'no one reads another person''s notifications');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$insert into public.notifications (recipient_id, kind, dedupe_key) values (%L, 'student_ready', 'fake')$$, pg_temp.w('admin_a2'))), '42501',
  'no client writes a notification');
select is(tests.run_as(pg_temp.w('admin_a2'),
  format('select public.mark_notifications_read(array(select id from public.notifications where recipient_id = %L))', pg_temp.w('owner_a'))), '0',
  'marking another person''s notifications read changes nothing');
select ok(tests.run_as(pg_temp.w('owner_a'), format('select public.mark_notifications_read(null, %L)', pg_temp.w('school_a')))::int > 0,
  'the owner marks all of the school''s read');
select is(tests.value_as(pg_temp.w('owner_a'), format('select coalesce(sum(unread), 0) from public.my_unread_counts() where school_id = %L', pg_temp.w('school_a'))), '0',
  'and nothing is unread there');

select * from finish();
rollback;
