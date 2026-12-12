-- ===================================================
-- pgTAP: web push (owner, 2026-12-12)
-- ===================================================
-- A phone that allowed notifications is saved for its person only (moved
-- if another account saves it, ten kept); a notification goes by push
-- instead of email when the person has one and the kind's push switch is
-- on; the claim hands the phones over; the ack keeps the phones honest
-- (ok, failed, gone) and falls back to email when no phone took it; the
-- nightly prune drops phones not seen for 60 days; the nudges go by push
-- the same way. One rolled-back transaction.
-- ===================================================
begin;

select plan(27);

create temp table p as select
  tests.make_persona('phone') as phone,
  tests.make_persona('other') as other,
  tests.make_persona('nophone') as nophone,
  tests.make_persona('nudged') as nudged;
create function pg_temp.p(k text) returns uuid language sql as $$ select (to_jsonb(p) ->> k)::uuid from p $$;
create function pg_temp.key(c text) returns text language sql as $$ select repeat(c, 87) $$;
create function pg_temp.save(p_who text, p_endpoint text, p_key text default 'a') returns void language sql as $$
  select tests.run_as(pg_temp.p(p_who)::text,
    format($q$select public.save_push_subscription(%L, %L, %L, 'test')$q$, p_endpoint, pg_temp.key(p_key), repeat('b', 22)));
$$;
create function pg_temp.phones(p_user uuid) returns integer language sql as $$
  select count(*)::integer from public.push_subscriptions where user_id = p_user $$;
create function pg_temp.states(p_id uuid) returns text language sql as $$
  select email_state || '/' || push_state from public.notifications where id = p_id $$;

select pgmq.purge_queue('notification_emails');

-- ── Saving and removing a phone ────────────────────────────────────────
select pg_temp.save('phone', 'https://push.example/one');
select is(pg_temp.phones(pg_temp.p('phone')), 1, 'a learner saves their phone');
select is(tests.sqlstate_as(pg_temp.p('phone')::text, 'select count(*) from public.push_subscriptions'), '42501',
  '...and cannot read the table');
select is(tests.sqlstate_as(pg_temp.p('phone')::text,
  format($$select public.save_push_subscription('http://push.example/x', %L, %L)$$, pg_temp.key('a'), repeat('b', 22))),
  '23514', 'an address that is not https is refused');
select pg_temp.save('other', 'https://push.example/shared');
select pg_temp.save('phone', 'https://push.example/shared');
select is(pg_temp.phones(pg_temp.p('other')), 0, 'a phone saved by another account moves to it');
select is(pg_temp.phones(pg_temp.p('phone')), 2, '...and is the new account''s');
select pg_temp.save('other', 'https://push.example/o' || g) from generate_series(1, 12) as g;
select is(pg_temp.phones(pg_temp.p('other')), 10, 'a person keeps their ten newest phones');
select tests.run_as(pg_temp.p('other')::text, $$select public.remove_push_subscription('https://push.example/one')$$);
select is(pg_temp.phones(pg_temp.p('phone')), 2, 'nobody removes another''s phone');
select tests.run_as(pg_temp.p('phone')::text, $$select public.remove_push_subscription('https://push.example/shared')$$);
select is(pg_temp.phones(pg_temp.p('phone')), 1, '...and their own goes');

-- ── Push or email ──────────────────────────────────────────────────────
create temp table n as select
  private.notify(pg_temp.p('phone'), 'pass_ending_soon', null, '{}', '/pass', 'push:1') as with_phone,
  private.notify(pg_temp.p('nophone'), 'pass_ending_soon', null, '{}', '/pass', 'push:2') as no_phone,
  private.notify(pg_temp.p('phone'), 'bank_to_check', null, '{}', '/console', 'push:3') as staff_kind;
select is(pg_temp.states((select with_phone from n)), 'none/queued', 'a learner kind to a person with a phone: push, not email');
select is(pg_temp.states((select no_phone from n)), 'queued/none', '...without a phone: email');
select is(pg_temp.states((select staff_kind from n)), 'queued/none', 'a kind that is not the learner''s stays an email');

select tests.run_as(pg_temp.p('phone')::text, $$select public.set_notification_push('pass_ending_soon', null, false)$$);
select is((select push::text || '/' || email::text || '/' || in_app::text from public.notification_preferences
            where user_id = pg_temp.p('phone') and kind = 'pass_ending_soon' and school_id is null),
          'false/true/true', 'push turned off keeps the other switches as they were');
select is(pg_temp.states(private.notify(pg_temp.p('phone'), 'pass_ending_soon', null, '{}', '/pass', 'push:4')),
  'queued/none', '...and the kind goes by email again');
select is(tests.value_as(pg_temp.p('phone')::text,
  $$select push::text from public.my_notification_settings() where kind = 'pass_ending_soon' and school_id is null$$),
  'false', 'the settings read the push switch');
select tests.run_as(pg_temp.p('phone')::text, $$select public.set_notification_push('pass_ending_soon', null, true)$$);

-- ── The claim and the ack ──────────────────────────────────────────────
create temp table claimed as select * from private.claim_notification_emails(100);
select is((select channel from claimed where notification_id = (select with_phone from n)), 'push',
  'the claim says push');
select is((select jsonb_array_length(subscriptions) from claimed where notification_id = (select with_phone from n)), 1,
  '...with the person''s phones');
select is((select channel || coalesce(subscriptions::text, '') from claimed where notification_id = (select no_phone from n)),
  'email', 'an email has no phones');

create temp table ph as select id from public.push_subscriptions where user_id = pg_temp.p('phone');
select private.ack_notification_push(
  (select msg_id from claimed where notification_id = (select with_phone from n)),
  (select with_phone from n), 'no_push', '{}', '{}', array[(select id from ph)]);
select is(pg_temp.phones(pg_temp.p('phone')), 0, 'a phone its push service calls gone is deleted');
select is(pg_temp.states((select with_phone from n)), 'queued/failed', 'no phone took it: by email instead');
select is((select channel from private.claim_notification_emails(100) where notification_id = (select with_phone from n)),
  'email', '...claimed again at once, as an email');

-- A phone that failed three times is not used; one that takes it is reset.
select pg_temp.save('phone', 'https://push.example/two');
create temp table two as select id from public.push_subscriptions where endpoint = 'https://push.example/two';
select private.ack_notification_push(0, gen_random_uuid(), 'retry', '{}', array[(select id from two)], '{}')
  from generate_series(1, 3);
select is(private.push_ready(pg_temp.p('phone')), false, 'three failures in a row: the phone is not used');
select pg_temp.save('phone', 'https://push.example/two', 'c');
select is(private.push_ready(pg_temp.p('phone')), true, 'saved again with new keys: used again');

create temp table sent as
  select private.notify(pg_temp.p('phone'), 'pass_ending_soon', null, '{}', '/pass', 'push:5') as id;
create temp table c2 as select * from private.claim_notification_emails(100) where notification_id = (select id from sent);
select private.ack_notification_push((select msg_id from c2), (select id from sent), 'sent', array[(select id from two)]);
select is(pg_temp.states((select id from sent)), 'none/sent', 'a push that went is sent');
select is((select count(*)::int from pgmq.q_notification_emails where msg_id = (select msg_id from c2)), 0,
  '...and leaves the queue');
select ok((select last_ok_at is not null and failures = 0 from public.push_subscriptions where id = (select id from two)),
  '...and the phone is marked as working');

-- ── The nudges by push ─────────────────────────────────────────────────
select private.ensure_own_track(pg_temp.p('nudged'));
insert into public.learner_track_summary (track_id, user_id, school_id, first_active_at, last_active_at,
                                          streak_days, streak_last_day, levels_done, levels_total, readiness)
select t.id, t.user_id, null, now() - interval '10 days', now() - interval '1 day', 4,
       private.nairobi_day(now()) - 1, 10, 50, 20
  from public.learner_tracks as t where t.user_id = pg_temp.p('nudged') and t.school_id is null;
select pg_temp.save('nudged', 'https://push.example/nudged');
select private.notify_nudges(now());
select is((select email_state || '/' || push_state from public.notifications
            where recipient_id = pg_temp.p('nudged') and kind = 'streak_at_risk'),
  'none/queued', 'a nudge to a learner with a phone goes by push only');

-- ── The prune ──────────────────────────────────────────────────────────
update public.push_subscriptions set seen_at = now() - interval '61 days', last_ok_at = null
 where endpoint = 'https://push.example/nudged';
select private.prune_notifications(now());
select is((select count(*)::int from public.push_subscriptions where endpoint = 'https://push.example/nudged'), 0,
  'a phone not seen for 60 days goes in the nightly prune');

select * from finish();
rollback;
