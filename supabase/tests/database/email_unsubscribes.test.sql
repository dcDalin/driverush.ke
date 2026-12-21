-- ===================================================
-- pgTAP: unsubscribe from all emails (owner, 2026-12-21)
-- ===================================================
-- One switch in settings and one signed link in every email stop every
-- email to an address: notifications (switches kept as they were), and
-- DriveRush's own emails, a school's invites to someone with no account
-- included. A school's deal and bank emails still go. Turning emails back
-- on starts them again. Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(20);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
select tests.make_paying(pg_temp.w('school_a')::uuid);
create function pg_temp.owner_email() returns text language sql as $$
  select u.email::text from auth.users as u where u.id = pg_temp.w('owner_a')::uuid $$;
-- The newest student_invited notification to the owner: its email state.
create function pg_temp.last_state() returns text language sql as $$
  select email_state from public.notifications
   where recipient_id = pg_temp.w('owner_a')::uuid and kind = 'student_invited'
   order by created_at desc, id desc limit 1 $$;
create function pg_temp.add(p_email text) returns uuid language sql as $$
  select tests.run_as(pg_temp.w('admin_a1'), format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), p_email))::uuid $$;
create function pg_temp.state_to(p_to text) returns text language sql as $$
  select state from public.outbound_emails where to_email = p_to::extensions.citext order by created_at desc, id desc limit 1 $$;

-- ── The settings switch ────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('owner_a'), 'select public.my_emails_off()'), 'false', 'emails start on');
-- The owner wants "Students added" by email too.
select tests.run_as(pg_temp.w('owner_a'), $$select public.set_notification_preference('student_invited', null, true, true)$$);
select pg_temp.add('u-1@x.test');
select is(pg_temp.last_state(), 'queued', 'with emails on, the kind''s email is queued');

select tests.run_as(pg_temp.w('owner_a'), 'select public.set_my_emails(false)');
select is(tests.value_as(pg_temp.w('owner_a'), 'select public.my_emails_off()'), 'true', 'the switch turns every email off');
select is((select source from public.email_unsubscribes where email = pg_temp.owner_email()::extensions.citext), 'settings',
  '...recorded against their address, from settings');
select pg_temp.add('u-2@x.test');
select is(pg_temp.last_state(), 'none', 'a notification is no longer emailed');
select is((select archived_at is null from public.notifications
            where recipient_id = pg_temp.w('owner_a')::uuid and kind = 'student_invited'
            order by created_at desc, id desc limit 1), true,
  '...but still on the bell');
select is((select email from public.notification_preferences
            where user_id = pg_temp.w('owner_a')::uuid and kind = 'student_invited' and school_id is null), true,
  'the kind''s own email switch is kept for later');
select is(tests.value_as(pg_temp.w('learner_free'), 'select public.my_emails_off()'), 'false',
  'it is the owner''s alone: another person''s emails stay on');

select tests.run_as(pg_temp.w('owner_a'), 'select public.set_my_emails(true)');
select pg_temp.add('u-3@x.test');
select is(pg_temp.last_state(), 'queued', 'turned back on, emails go again');

-- ── DriveRush's own emails ─────────────────────────────────────────────
insert into public.email_unsubscribes (email, source) values ('no-account@x.test', 'link');
select pg_temp.add('No-Account@x.test');
select is(pg_temp.state_to('no-account@x.test'), 'unsubscribed',
  'a school''s invite to an address that unsubscribed is never sent');
select is((select count(*)::integer from pgmq.q_outbound_emails as q
            join public.outbound_emails as e on e.id = (q.message ->> 'email_id')::uuid
           where e.to_email = 'no-account@x.test'), 0,
  '...nothing is queued for it');
select private.queue_email('bank_decision', 'no-account@x.test',
  jsonb_build_object('school', 'A', 'approved', true, 'bank', 'KCB', 'note', null));
select is(pg_temp.state_to('no-account@x.test'), 'queued', 'a school''s bank decision still goes');

-- Unsubscribed after it was queued: the claim drops it. The claim reads at
-- most 100, so the queue starts empty (a seeded stack holds hundreds).
select pgmq.purge_queue('outbound_emails') >= 0;
select pg_temp.add('later@x.test');
insert into public.email_unsubscribes (email, source) values ('later@x.test', 'mail_app');
create temp table claimed as select * from private.claim_outbound_emails(100);
select is((select count(*)::integer from claimed where to_email = 'later@x.test'), 0,
  'an email queued before the unsubscribe is not handed to the sender');
select is(pg_temp.state_to('later@x.test'), 'unsubscribed', '...and is marked so');

-- ── The signed link (the server, after the token) ──────────────────────
create temp table invite as
  select id from public.outbound_emails where to_email = 'u-1@x.test' limit 1;
select is(public.link_emails_off(null, (select id from invite)), false, 'a link to one of our emails names its address');
select is(public.set_link_emails(null, (select id from invite), true, 'link'), true, 'the link unsubscribes it');
select ok(private.email_address_unsubscribed('U-1@x.test'), '...whatever the case of the address');
select is(public.set_link_emails(pg_temp.w('learner_free')::uuid, null, true, 'mail_app'), true,
  'a notification''s link unsubscribes the person''s address');
select is(public.set_link_emails(null, (select id from invite), false, 'link'), false, '"Turn emails back on" undoes it');
select is(public.link_emails_off(gen_random_uuid(), null), null::boolean, 'a link to no one we know is nothing');

select * from finish();
rollback;
