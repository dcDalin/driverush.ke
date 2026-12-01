-- ===================================================
-- pgTAP: notification emails and jobs (owner, 2026-11-30)
-- ===================================================
-- An email goes into the queue only when its switch is on; the Edge
-- Function claims, sends and acknowledges it; one read five times is given
-- up; a signed "stop these emails" turns that kind off. The daily job tells
-- a learner their pass ends, once however often it runs; the nightly prune
-- keeps the table small; the minute job calls nothing when nothing waits.
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(17);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.queued() returns bigint language sql as $$
  select queue_length from pgmq.metrics('notification_emails') $$;

-- Empty the queue the seed may have filled, so counts start at nothing.
select pgmq.purge_queue('notification_emails');

-- ── Only when email is on ──────────────────────────────────────────────
select private.notify(pg_temp.w('owner_a')::uuid, 'student_invited', pg_temp.w('school_a')::uuid, '{}', '/school', 'no-email');
select is(pg_temp.queued(), 0::bigint, 'a kind whose email is off (by default) queues nothing');
select private.notify(pg_temp.w('owner_a')::uuid, 'learner_joined', pg_temp.w('school_a')::uuid,
  '{"student": "Amina"}', '/school', 'with-email');
select is(pg_temp.queued(), 1::bigint, 'a kind whose email is on queues one email');

-- ── Claim, send, acknowledge ───────────────────────────────────────────
create temp table claimed as select * from private.claim_notification_emails(10);
select is((select count(*)::int from claimed), 1, 'the function claims it');
select is((select kind from claimed), 'learner_joined', '...with its kind');
select is((select email from claimed), (select email::text from auth.users where id = pg_temp.w('owner_a')::uuid),
  '...and the recipient''s address');
select is((select count(*)::int from private.claim_notification_emails(10)), 0,
  'claimed, it is hidden from a second claim');
select private.ack_notification_email((select msg_id from claimed), (select notification_id from claimed), 'sent');
select is((select email_state from public.notifications where id = (select notification_id from claimed)), 'sent',
  'sent: the notification says so');
select is((select count(*)::int from pgmq.q_notification_emails where msg_id = (select msg_id from claimed)), 0,
  '...and the message is gone');
select is(tests.sqlstate_as('service', format($$select private.ack_notification_email(1, %L, 'drop table')$$, gen_random_uuid())), '22023',
  'an unknown state is refused');

-- ── Given up after five tries ──────────────────────────────────────────
select private.notify(pg_temp.w('owner_a')::uuid, 'learner_joined', pg_temp.w('school_a')::uuid, '{}', '/school', 'bad-address');
update pgmq.q_notification_emails set read_ct = 6, vt = now() - interval '1 second';
select is((select count(*)::int from private.claim_notification_emails(10)), 0, 'a message read five times is not sent again');
select is((select email_state from public.notifications where dedupe_key = 'bad-address'), 'failed',
  '...it is marked failed');

-- ── Stop these emails ──────────────────────────────────────────────────
select private.stop_notification_email(pg_temp.w('owner_a')::uuid, 'learner_joined');
select is((select email from private.notification_switches(pg_temp.w('owner_a')::uuid, 'learner_joined', pg_temp.w('school_a')::uuid)), false,
  'a signed stop turns that kind''s email off, the school''s too');
select is((select in_app from private.notification_switches(pg_temp.w('owner_a')::uuid, 'learner_joined', null)), true,
  '...and leaves the bell on');

-- ── The daily job: a pass ending, told once ────────────────────────────
update public.learner_subscriptions
   set ends_at = now() + interval '6 days 12 hours'
 where track_id = pg_temp.w('track_a1')::uuid;
select ok(private.notify_daily() > 0, 'the daily job makes notifications');
select is((select count(*)::int from public.notifications
            where recipient_id = pg_temp.w('learner_a1')::uuid and kind = 'pass_ending_soon'), 1,
  'the learner hears their pass ends in a week');
select private.notify_daily();
select is((select count(*)::int from public.notifications
            where recipient_id = pg_temp.w('learner_a1')::uuid and kind = 'pass_ending_soon'), 1,
  'running it again tells them nothing new');

-- ── The nightly prune ──────────────────────────────────────────────────
update public.notifications set read_at = now() - interval '100 days', created_at = now() - interval '100 days'
 where recipient_id = pg_temp.w('owner_a')::uuid;
select ok(private.prune_notifications(now(), 2) > 0, 'read notifications older than 90 days go, in batches');

select * from finish();
rollback;
