-- ===================================================
-- pgTAP: the school's deal needs its owner's yes (owner, 2026-12-11)
-- ===================================================
-- DriveRush sets the deal and it applies from its first day; until the
-- owner accepts the deal in force, the school takes no new students: no
-- add (one or many), no learner paying to join (an invite or the code),
-- not found by "Find my school". Its own students still renew. A deal set
-- to start later closes the gate on its first day unless accepted ahead.
-- The daily job reminds the owner at three and seven days, and staff at
-- seven. A change Paystack shows marks the school for the payments
-- function, once it has a subaccount.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(30);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.info(p_col text) returns text language sql as $$
  select tests.value_as(pg_temp.w('owner_a'), format('select %I::text from public.school_pass_info(%L)', p_col, pg_temp.w('school_a')))
$$;
create function pg_temp.accepted() returns boolean language sql as $$
  select private.school_deal_accepted(pg_temp.w('school_a')::uuid)
$$;
-- Deals made in one transaction share their created_at: each is named.
create temp table deals (k text primary key, id uuid);
create function pg_temp.set_deal(p_k text, p_percent integer, p_starts date default null) returns uuid
language sql as $$
  insert into deals values (p_k, tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, %s, %L)',
    pg_temp.w('school_a'), p_percent, p_starts))::uuid) returning id
$$;
create function pg_temp.deal(p_k text) returns uuid language sql as $$ select id from deals where k = p_k $$;
-- Moves a deal's dates (the append-only trigger aside; all rolled back).
create function pg_temp.age_deal(p_k text, p_set text) returns void language plpgsql as $$
begin
  alter table public.school_deals disable trigger school_deals_append_only;
  execute format('update public.school_deals set %s where id = %L', p_set, pg_temp.deal(p_k));
  alter table public.school_deals enable trigger school_deals_append_only;
end $$;
create function pg_temp.code() returns text language sql as $$
  select code::text from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid
$$;

select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_ready(pg_temp.w('school_a')::uuid);

-- ── No deal yet, or one accepted: open ─────────────────────────────────
select is(pg_temp.accepted(), true, 'a school with no deal yet takes students');
select is(pg_temp.info('takes_students'), 'true', '...and its dashboard says so');

-- ── A new deal, not accepted: closed to new students ───────────────────
select pg_temp.set_deal('first', 30);
select is(pg_temp.accepted(), false, 'a new deal waits for the owner''s yes');
select is(pg_temp.info('deal_accepted'), 'false', 'the dashboard reads it');
select is(pg_temp.info('takes_students'), 'false', '...and takes no students');
select is(pg_temp.info('ready'), 'true', 'though its bank is live');
select throws_ok(format('select private.assert_school_takes_students(%L)', pg_temp.w('school_a')),
  'P0001', 'deal_not_accepted', 'the gate says why');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'wait@deal.test')$$, pg_temp.w('a1'))),
  'P0001', 'the owner adds no student');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format($$select count(*) from public.school_add_students(%L, array['x@deal.test'])$$, pg_temp.w('a1'))),
  'P0001', 'an admin adds no class');
select is(tests.value_as(pg_temp.w('learner_free'), format('select count(*)::text from public.pass_school_search(%L)', pg_temp.code())),
  '0', '"Find my school" does not find it');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format($$select count(*) from public.start_pass_checkout('school_pass', %L)$$, pg_temp.code())),
  'P0001', 'a learner cannot join by its code (school_not_taking_students)');
-- Its own student's pass ended: they renew.
update public.learner_subscriptions set ends_at = now() - interval '1 minute'
 where track_id = pg_temp.w('track_a1')::uuid;
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format($$select count(*) from public.start_pass_checkout('school_pass', %L)$$, pg_temp.code())),
  'ok', 'its own student still renews');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.school_acknowledge_deal(%L)', pg_temp.deal('first'))),
  '42501', 'staff cannot accept for the owner');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_acknowledge_deal(%L)', pg_temp.deal('first'))),
  '42501', 'nor can an admin');

-- ── The owner accepts: open again ──────────────────────────────────────
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)', pg_temp.deal('first')));
select is(pg_temp.accepted(), true, 'accepted, the school takes students again');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'now@deal.test')$$, pg_temp.w('a1'))),
  'ok', 'the owner adds a student');
select is(tests.value_as(pg_temp.w('learner_free'), format('select count(*)::text from public.pass_school_search(%L)', pg_temp.code())),
  '1', 'and learners find it');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format($$select count(*) from public.start_pass_checkout('school_pass', %L)$$, pg_temp.code())),
  'ok', '...and join it');

-- ── A deal set to start later ──────────────────────────────────────────
select pg_temp.set_deal('later', 25, private.kenya_today() + 5);
select is(pg_temp.accepted(), true, 'a deal that starts later leaves today''s gate as it is');
select pg_temp.age_deal('first', $$created_at = now() - interval '20 days', starts_on = private.kenya_today() - 20$$);
select pg_temp.age_deal('later', $$created_at = now() - interval '10 days', starts_on = private.kenya_today()$$);
select is(pg_temp.accepted(), false, 'on its first day, not accepted, it closes the gate');
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)', pg_temp.deal('later')));
select is(pg_temp.accepted(), true, 'the owner''s yes opens it');

-- ── Reminders ──────────────────────────────────────────────────────────
select pg_temp.set_deal('reminded', 20);
select pg_temp.age_deal('reminded', $$notified_at = now() - interval '4 days', created_at = now() - interval '4 days'$$);
select private.notify_daily();
select is((select count(*)::int from public.notifications
            where kind = 'deal_to_accept' and recipient_id = pg_temp.w('owner_a')::uuid),
  1, 'three days on, the owner is reminded');
select is((select count(*)::int from public.notifications where kind = 'deal_not_accepted_staff' and school_id = pg_temp.w('school_a')::uuid),
  0, '...staff not yet');
select private.notify_daily();
select is((select count(*)::int from public.notifications
            where kind = 'deal_to_accept' and recipient_id = pg_temp.w('owner_a')::uuid),
  1, 'once (a second run the same day says nothing)');
select private.notify_daily(now() + interval '4 days');
select is((select count(*)::int from public.notifications
            where kind = 'deal_to_accept' and recipient_id = pg_temp.w('owner_a')::uuid),
  2, 'at seven days, again');
select ok((select count(*) from public.notifications where kind = 'deal_not_accepted_staff' and school_id = pg_temp.w('school_a')::uuid) > 0,
  '...and DriveRush staff hear of it');

-- ── Paystack hears of changes, once the school has a subaccount ────────
update public.school_payment_settings set paystack_sync_requested_at = null where school_id = pg_temp.w('school_a')::uuid;
update public.schools set name = 'Test School A Renamed' where id = pg_temp.w('school_a')::uuid;
select is((select paystack_sync_requested_at from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid),
  null, 'without a subaccount recorded, nothing is marked');
select private.record_school_subaccount(pg_temp.w('school_a')::uuid, 'ACCT_accept_live', 'bank-set');
update public.schools set name = 'Test School A' where id = pg_temp.w('school_a')::uuid;
select isnt((select paystack_sync_requested_at from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid),
  null, 'with one, a new name marks the school');
update public.school_payment_settings set paystack_sync_requested_at = null where school_id = pg_temp.w('school_a')::uuid;
update public.profiles set full_name = 'Owner A Renamed' where id = pg_temp.w('owner_a')::uuid;
select isnt((select paystack_sync_requested_at from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid),
  null, 'so does the owner''s new name (Paystack''s contact)');
update public.school_payment_settings set paystack_sync_requested_at = null where school_id = pg_temp.w('school_a')::uuid;
select pg_temp.set_deal('last', 35);
select isnt((select paystack_sync_requested_at from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid),
  null, 'and a new deal');

select * from finish();
rollback;
