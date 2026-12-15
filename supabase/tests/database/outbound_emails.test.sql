-- ===================================================
-- pgTAP: DriveRush's own emails are queued by the change (owner, 2026-12-09)
-- ===================================================
-- Each change worth an email queues exactly its email in its own
-- transaction (public.outbound_emails and the pgmq queue): a student's
-- invite (not to a learner who said no), a release, a withdrawn invite, a
-- team invite (held while the school is set up, sent at its hand-over with
-- what is done and left), an admin removed, a deal, a bank decision, a bank
-- change (sent by an owner, or set by the su) to every owner, the welcomes
-- (once each). The email function claims and acknowledges them.
-- No client reads them. Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(36);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);
create function pg_temp.mail(p_to text) returns setof public.outbound_emails language sql as $$
  select * from public.outbound_emails where to_email = p_to::extensions.citext order by created_at, id $$;
-- The kinds an address was sent, in alphabetical order (one transaction:
-- they share a time).
create function pg_temp.kinds(p_to text) returns text[] language sql as $$
  select coalesce(array_agg(kind order by kind), '{}') from public.outbound_emails where to_email = p_to::extensions.citext $$;

-- ── Students ───────────────────────────────────────────────────────────
create temp table s1 as
  select tests.run_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'mail-s1@out.test')$$, pg_temp.w('a1')))::uuid as id;
select is(pg_temp.kinds('mail-s1@out.test'), array['student_invite'], 'adding a student queues their invite');
select is((select params ->> 'linkId' from pg_temp.mail('mail-s1@out.test')), (select id::text from s1),
  '...with the link they join by');
select is((select params ->> 'branch' from pg_temp.mail('mail-s1@out.test')), 'Branch A1', '...and the branch');
select is((select count(*)::integer from pgmq.q_outbound_emails as q
            where q.message ->> 'email_id' = (select id::text from pg_temp.mail('mail-s1@out.test'))), 1,
  '...on the queue the email function reads');

-- The learner says no: sending again emails nothing (the school never knows).
insert into public.school_invite_declines (link_id, user_id)
  values ((select id from s1), pg_temp.w('learner_free')::uuid);
update public.school_student_links set last_sent_at = now() - interval '1 hour' where id = (select id from s1);
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_resend_student_invite(%L)', (select id from s1)));
select is(pg_temp.kinds('mail-s1@out.test'), array['student_invite'], 'a learner who said no is not emailed again');

create temp table s2 as
  select tests.run_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'mail-s2@out.test')$$, pg_temp.w('a1')))::uuid as id;
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_cancel_student_invite(%L)', (select id from s2)));
select is(pg_temp.kinds('mail-s2@out.test'), array['invite_withdrawn', 'student_invite'], 'a withdrawn invite is told');

select tests.run_as(pg_temp.w('owner_a'), format('select public.school_release_student(%L)', pg_temp.w('link_a1')));
select is((select kind from public.outbound_emails
            where to_email = (select email from public.school_student_links where id = pg_temp.w('link_a1')::uuid)
            order by created_at desc limit 1), 'student_released', 'a released student is told');

-- A refused change emails nothing.
select throws_ok(format('select tests.run_as(%L, %L)', pg_temp.w('owner_b'),
                        format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), 'mail-no@out.test')),
                 '42501', null, 'a refused change...');
select is(pg_temp.kinds('mail-no@out.test'), '{}'::text[], '...queues nothing');

-- ── The team ───────────────────────────────────────────────────────────
select tests.run_as(pg_temp.w('owner_a'), format($$select public.school_add_admin(%L, 'mail-ad@out.test', array[%L, %L]::uuid[])$$,
  pg_temp.w('school_a'), pg_temp.w('a2'), pg_temp.w('a1')));
select is(pg_temp.kinds('mail-ad@out.test'), array['admin_invite'], 'an admin''s invite is queued');
select is((select params -> 'branches' from pg_temp.mail('mail-ad@out.test')), '["Branch A1", "Branch A2"]'::jsonb,
  '...naming their branches');
select is((select email_member_invite is not null from (select private.email_member_invite(i.id) as email_member_invite
             from public.school_member_invites as i where i.email = 'mail-ad@out.test') as x), true,
  'the invite can be sent again');

select tests.run_as(pg_temp.w('owner_a'), format('select public.school_remove_admin(%L)', pg_temp.w('member_a2')));
select is((select kind from public.outbound_emails
            where to_email = (select email from auth.users where id = pg_temp.w('admin_a2')::uuid)), 'admin_removed',
  'a removed admin is told');

-- ── A school set up by staff, then handed over ─────────────────────────
create temp table setup_school as
  select tests.run_as(pg_temp.w('staff'), $$select public.admin_create_school('Mail Academy', 'mail-academy-' || floor(random() * 1e6)::text, null)$$)::uuid as id;
select is((select status::text from public.schools where id = (select id from setup_school)), 'setup', 'a school with no owner is in set-up');
insert into public.school_branches (school_id, name) values ((select id from setup_school), 'Mail Branch');
select tests.run_as(pg_temp.w('staff'), format($$select public.school_add_admin(%L, 'mail-held@out.test', array[%L]::uuid[])$$,
  (select id from setup_school), (select id from public.school_branches where school_id = (select id from setup_school))));
select is(pg_temp.kinds('mail-held@out.test'), '{}'::text[], 'an admin added during set-up is not emailed yet');

select tests.run_as(pg_temp.w('staff'), format($$select public.admin_hand_over_school(%L, 'mail-owner@out.test')$$, (select id from setup_school)));
select is(pg_temp.kinds('mail-held@out.test'), array['admin_invite'], 'at the hand-over the held admin is emailed');
select is(pg_temp.kinds('mail-owner@out.test'), array['deal_notice', 'owner_invite'], 'the owner gets their invite, then the deal');
select is((select params -> 'setup' from pg_temp.mail('mail-owner@out.test') where kind = 'owner_invite'),
  '{"logo": false, "profile": false, "branches": 1, "admins": 1, "livery": "none"}'::jsonb,
  '...saying what was set up');
select is((select (params ->> 'first')::boolean from pg_temp.mail('mail-owner@out.test') where kind = 'deal_notice'), true,
  '...and the deal is their first');

-- A deal changed later goes to the waiting owner.
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 30)', (select id from setup_school)));
select is(pg_temp.kinds('mail-owner@out.test'), array['deal_notice', 'deal_notice', 'owner_invite'], 'a new deal is emailed');

-- ── A bank decision ────────────────────────────────────────────────────
insert into public.school_payment_settings (school_id, code, pending_subaccount_code, pending_bank_label, requested_at)
values (pg_temp.w('school_a')::uuid, 'MAILTEST', 'ACCT_mail', 'Equity Bank ••6789', now())
on conflict (school_id) do update set pending_subaccount_code = excluded.pending_subaccount_code,
  pending_bank_label = excluded.pending_bank_label, requested_at = now();
select tests.run_as(pg_temp.w('staff'), format($$select public.admin_review_bank(%L, false, 'Wrong branch code')$$, pg_temp.w('school_a')));
select is((select params from public.outbound_emails where kind = 'bank_decision'
            and to_email = (select email from auth.users where id = pg_temp.w('owner_a')::uuid)),
  '{"school": "Test School A", "approved": false, "bank": "Equity Bank ••6789", "note": "Wrong branch code"}'::jsonb,
  'the owner hears the bank decision');

-- ── A bank change, to every owner (owner, 2026-12-15) ─────────────────
create function pg_temp.bank_changes() returns setof public.outbound_emails language sql as $$
  select * from public.outbound_emails where kind = 'bank_change'
     and to_email = (select email from auth.users where id = pg_temp.w('owner_a')::uuid)
   order by created_at, id $$;
select tests.run_as('service', format($$select public.school_request_bank(%L, %L, 'ACCT_change1', 'Equity Bank Kenya Ltd ••3868', 'Test School A Ltd')$$,
  pg_temp.w('school_a'), pg_temp.w('owner_a')));
select is((select count(*)::integer from pg_temp.bank_changes()), 1, 'an owner sending a bank emails the owner at once');
select is((select params ->> 'state' from pg_temp.bank_changes()), 'requested', '...saying it was sent, not yet live');
select is((select params ->> 'bank' from pg_temp.bank_changes()), 'Equity Bank Kenya Ltd ••3868',
  '...naming the bank by its masked label');
select is((select (params ->> 'accountName') || ' ' || (params ->> 'schoolId') from pg_temp.bank_changes()),
  'Test School A Ltd ' || pg_temp.w('school_a'), '...with the account name and the school');
select is((select school_id::text from pg_temp.bank_changes()), pg_temp.w('school_a'), '...on the school''s trail');

-- A code change by staff moves no money: no email.
select tests.run_as(pg_temp.w('staff'), format($$select public.admin_set_school_payments(%L, %L, null, null, null, true)$$,
  pg_temp.w('school_a'), (select code from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid)));
select is((select count(*)::integer from pg_temp.bank_changes()), 1, 'a code-only change queues no bank email');

-- The su sets a bank directly: live at once, every owner is told.
select tests.run_as(pg_temp.w('su'), format($$select public.admin_set_school_payments(%L, %L, 'ACCT_su_set', 'KCB Bank ••4321', 'Test School A Ltd', true)$$,
  pg_temp.w('school_a'), (select code from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid)));
select is((select array_agg(params ->> 'state' order by created_at, id) from pg_temp.bank_changes()),
  array['requested', 'set'], 'a bank set by the su emails the owner');
select is((select params ->> 'bank' from pg_temp.bank_changes() offset 1), 'KCB Bank ••4321', '...naming the new bank');

-- The same bank set again changes nothing: no email.
select tests.run_as(pg_temp.w('su'), format($$select public.admin_set_school_payments(%L, %L, 'ACCT_su_set', 'KCB Bank ••4321', 'Test School A Ltd', true)$$,
  pg_temp.w('school_a'), (select code from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid)));
select is((select count(*)::integer from pg_temp.bank_changes()), 2, 'the same bank set again queues nothing');

-- ── Welcomes, once each ────────────────────────────────────────────────
create temp table newbie as select tests.make_persona('mail_newbie', null, true, 'mail-new@out.test', false) as id;
select tests.run_as((select id::text from newbie), $$select public.complete_onboarding('Wanjiku Kamau', 'wanjikumail', false)$$);
select is(pg_temp.kinds('mail-new@out.test'), array['welcome_learner'], 'a new learner is welcomed');
select is((select dedupe_key from pg_temp.mail('mail-new@out.test')), 'welcome-learner/' || (select id from newbie),
  '...once ever');

create temp table joiner as select tests.make_persona('mail_joiner', null, true, 'mail-ad@out.test') as id;
select tests.run_as((select id::text from joiner), format('select public.school_accept_member_invite(%L)',
  (select id from public.school_member_invites where email = 'mail-ad@out.test' and status = 'pending')));
select is(pg_temp.kinds('mail-ad@out.test'), array['admin_invite', 'admin_invite', 'welcome_admin'], 'a new admin gets the team''s welcome');

-- ── The email function's side ──────────────────────────────────────────
-- Only this file's emails are waiting.
select pgmq.purge_queue('outbound_emails') >= 0;
select pgmq.send('outbound_emails', jsonb_build_object('email_id', id)) from pg_temp.mail('mail-new@out.test');
create temp table claimed as select * from private.claim_outbound_emails(10);
select is((select kind from claimed), 'welcome_learner', 'the function claims a waiting email');
select private.ack_outbound_email((select msg_id from claimed), (select email_id from claimed), 'sent');
select is((select state from pg_temp.mail('mail-new@out.test')), 'sent', '...and marks it sent');

select throws_ok($$ set local role authenticated; select * from public.claim_outbound_emails(1) $$, '42501', null,
  'no client may claim them');

select * from finish();
rollback;
