-- ===================================================
-- pgTAP: free passes the su gives by email (owner, 2026-12-18)
-- ===================================================
-- The su emails one person a free pass (3 months by default). Only an
-- account with that confirmed email takes it up, and the months go on their
-- own track as free time, after any pass running there: never a sale. One
-- waiting free pass per email; it lapses after 7 days, can be sent again
-- and withdrawn. Every step is in DriveRush's audit trail.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(27);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.email(k text) returns text language sql as $$
  select email::text from auth.users where id = pg_temp.w(k)::uuid $$;
-- This invite's rows only: the database may hold others from before.
create function pg_temp.audits(p_action text, p_invite uuid) returns integer language sql as $$
  select count(*)::integer from public.platform_audit_events
   where action = p_action and detail ->> 'invite_id' = p_invite::text $$;
create function pg_temp.mails(p_to text) returns integer language sql as $$
  select count(*)::integer from public.outbound_emails
   where kind = 'free_pass_invite' and to_email = p_to::extensions.citext $$;
create function pg_temp.invite(p_email text) returns public.free_pass_invites language sql as $$
  select * from public.free_pass_invites where email = p_email::extensions.citext
   order by created_at desc limit 1 $$;

-- ── The su sends it ─────────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_send_free_pass('not-an-email', null, 3, 'Agent')$$),
  'P0001', 'an email that is not one is refused (bad_email)');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_send_free_pass('a@b.test', null, 0, 'Agent')$$),
  'P0001', 'a free pass is 1 to 12 months (bad_length)');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_send_free_pass('a@b.test', null, 3, ' ')$$),
  'P0001', 'and says why (bad_note)');
select isnt(tests.run_as(pg_temp.w('su'),
  $$select public.admin_send_free_pass(' Tester.One@Example.test ', 'Wanjiku Mwangi', 3, 'Faras agent, Kisumu schools')$$),
  '', 'the su sends a free pass to an email with no account yet');
select is((pg_temp.invite('tester.one@example.test')).email::text, 'tester.one@example.test',
  'the email is kept trimmed and in lower case');
select is(pg_temp.mails('tester.one@example.test'), 1, 'DriveRush emails it');
select is((select params ->> 'months' from public.outbound_emails where kind = 'free_pass_invite'
            and to_email = 'tester.one@example.test'), '3', 'the email says how many months');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_send_free_pass('TESTER.ONE@example.test', null, 3, 'Again')$$),
  'P0001', 'one waiting free pass per email (already_invited)');
select is(pg_temp.audits('free_pass_sent', (pg_temp.invite('tester.one@example.test')).id), 1, 'sending it is in DriveRush''s audit trail');
select is(tests.value_as(pg_temp.w('su'), 'select state from public.admin_free_passes() limit 1'), 'waiting',
  'the console lists it as waiting');

-- ── Sent again, withdrawn ───────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('su'), format('select public.admin_resend_free_pass(%L)',
  (pg_temp.invite('tester.one@example.test')).id)), 'P0001', 'not again within 10 minutes (resend_too_soon)');
update public.free_pass_invites set last_sent_at = now() - interval '1 hour', expires_at = now() - interval '1 minute'
 where email = 'tester.one@example.test';
select is(tests.value_as(pg_temp.w('su'), 'select state from public.admin_free_passes() limit 1'), 'expired',
  'after 7 days it shows as expired');
select is(tests.run_as(pg_temp.w('su'), format('select public.admin_resend_free_pass(%L)',
  (pg_temp.invite('tester.one@example.test')).id)), '', 'the su sends it again');
select ok((pg_temp.invite('tester.one@example.test')).expires_at > now() + interval '6 days',
  'which opens it for another 7 days');
select is(pg_temp.mails('tester.one@example.test'), 2, 'with a second email');

select tests.run_as(pg_temp.w('su'), $$select public.admin_send_free_pass('gone@example.test', null, 3, 'Changed my mind')$$);
select is(tests.run_as(pg_temp.w('su'), format('select public.admin_withdraw_free_pass(%L)',
  (pg_temp.invite('gone@example.test')).id)), '', 'the su withdraws one still waiting');
select is((pg_temp.invite('gone@example.test')).status::text, 'cancelled', 'it is closed');

-- ── Only that email takes it up ─────────────────────────────────────────
select tests.run_as(pg_temp.w('su'),
  format($$select public.admin_send_free_pass(%L, null, 3, 'Owner of a school, deciding')$$, pg_temp.email('learner_a1')));
create temp table inv as select (pg_temp.invite(pg_temp.email('learner_a1'))).id as id;

select is(tests.value_as(pg_temp.w('learner_free'), format('select for_me::text from public.free_pass_for_me(%L)', (select id from inv))),
  'false', 'someone else signed in sees it is not theirs');
select is(tests.value_as(pg_temp.w('learner_free'), format('select coalesce(full_name, ''-'') || ''/'' || (email_hint like ''%%****@security.test'')::text from public.free_pass_for_me(%L)', (select id from inv))),
  '-/true', 'and only a masked hint of the email it went to');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.accept_free_pass(%L)', (select id from inv))),
  '42501', 'and cannot take it up');

select is(tests.value_as(pg_temp.w('learner_a1'), format('select for_me::text || ''/'' || months || ''/'' || state from public.free_pass_for_me(%L)', (select id from inv))),
  'true/3/waiting', 'the person it is for sees their 3 months waiting');
select isnt(tests.run_as(pg_temp.w('learner_a1'), format('select subscription_id from public.accept_free_pass(%L)', (select id from inv))),
  '', 'and takes it up');
select is((select source || '/' || (ends_at::date - starts_at::date between 89 and 92)::text
             from public.learner_subscriptions
            where id = (select subscription_id from public.free_pass_invites where id = (select id from inv))),
  'grant/true', 'three months of free time, never a sale');
select ok((select track_id = private.ensure_own_track(pg_temp.w('learner_a1')::uuid)
             from public.learner_subscriptions
            where id = (select subscription_id from public.free_pass_invites where id = (select id from inv))),
  'on their own track');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select public.accept_free_pass(%L)', (select id from inv))),
  'P0001', 'only once (not_pending)');
select is(pg_temp.audits('free_pass_accepted', (select id from inv)), 1, 'taking it up is in DriveRush''s audit trail');
select is(tests.value_as(pg_temp.w('staff'), format($$select jsonb_array_length(public.admin_learner_detail(%L) -> 'free_passes')$$, pg_temp.w('learner_a1'))),
  '1', 'staff see the learner took up a free pass (their tester tag)');

select * from finish();
rollback;
