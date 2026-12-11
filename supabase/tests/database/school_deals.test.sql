-- ===================================================
-- pgTAP: a school's deal with DriveRush (owner, 2026-12-03; a percentage
-- since 2026-12-06)
-- ===================================================
-- Staff set the percentage of each pass's price DriveRush keeps through a
-- school (10% to 50%) for a term, never backdated. Deals are append-only;
-- the one in force is the latest that has started. Every checkout's split
-- comes from its deal, rounded down to the shilling. The lowest price is one
-- flat amount for every school (KES 100); a price below it is flagged to the
-- owner and refused at checkout. Only the owner says they read it.
-- The owner hears of a new deal, and the nightly job tells the owner and
-- staff once, 30 days before it ends.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(48);

create temp table w as select tests.make_world() as j;
-- The plain split: the learners here pay by code, so the self-enrolment fee
-- (owner, 2026-12-05) is switched off for this file; self_enrolment.test.sql
-- covers it.
update public.plans set limits = limits - 'self_enrol_fee_kes' where code = 'school_pass';
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.set_deal(p_school text, p_percent integer, p_starts date default null, p_months integer default null)
returns text language sql as $$
  select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, %s, %L, %L)',
    pg_temp.w(p_school), p_percent, p_starts, p_months))
$$;
create function pg_temp.info(p_col text) returns text language sql as $$
  select tests.value_as(pg_temp.w('owner_a'), format('select %I::text from public.school_pass_info(%L)', p_col, pg_temp.w('school_a')))
$$;
create function pg_temp.pay(p_ref text) returns public.payments
  language sql as $$ select * from public.payments where provider_ref = p_ref $$;

-- School A takes passes at KES 700 and is public.
insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
  (pg_temp.w('school_a')::uuid, 'DEALA', 700, 'ACCT_deal_a', 'Equity ••4321');
select tests.make_ready(pg_temp.w('school_a')::uuid);

-- ── With no deal: the plan's default ───────────────────────────────────
select is(private.deal_percent(pg_temp.w('school_a')::uuid), 40, 'a school with no deal pays the plan''s default 40%');
select is(pg_temp.info('driverush_share_kes'), '280', 'which is KES 280 of its KES 700');
select is(pg_temp.info('min_price_kes'), '100', 'its lowest price is the flat KES 100');

-- ── Who may set it, and the range ──────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_set_school_deal(%L, 20)', pg_temp.w('school_a'))),
  '42501', 'a school owner cannot set their deal');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.admin_set_school_deal(%L, 20)', pg_temp.w('school_a'))),
  '42501', 'nor an admin');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.admin_set_school_deal(%L, 20)', pg_temp.w('school_a'))),
  '42501', 'nor a learner');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 9)', pg_temp.w('school_a'))),
  'P0001', 'less than 10% is refused (percent_out_of_range)');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 51)', pg_temp.w('school_a'))),
  'P0001', 'more than 50% is refused');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 20, %L)',
  pg_temp.w('school_a'), private.kenya_today() - 1)), 'P0001', 'a deal is never backdated (deal_backdated)');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 20, null, 0)', pg_temp.w('school_a'))),
  'P0001', 'a term of no months is refused (bad_term)');
select is(tests.sqlstate_as('service', $$insert into public.school_deals (school_id, driverush_percent, starts_on, ends_on)
  select id, 60, current_date, current_date + 1 from public.schools limit 1$$), '23514', 'the table holds the range too');

-- ── A deal, its term, its trail ────────────────────────────────────────
create temp table d1 as select pg_temp.set_deal('school_a', 30)::uuid as id;
select is((select ends_on - starts_on > 180 and ends_on - starts_on < 185 from public.school_deals where id = (select id from d1)), true,
  'it runs six months by default');
select is((select starts_on from public.school_deals where id = (select id from d1)), private.kenya_today(), 'from today (Kenyan date)');
select is(private.deal_percent(pg_temp.w('school_a')::uuid), 30, 'it is in force at once');
select is(pg_temp.info('driverush_percent'), '30', 'the dashboard reads DriveRush''s percentage from it');
select is(pg_temp.info('driverush_share_kes'), '210', 'and its cut at the school''s price: 30% of KES 700');
select is(pg_temp.info('min_price_kes'), '100', 'the lowest price does not move with the deal');
select is(pg_temp.info('price_below_min'), 'false', 'KES 700 is above it');
select is((select detail ->> 'percent' from public.school_audit_events
            where school_id = pg_temp.w('school_a')::uuid and action = 'deal_set' order by occurred_at desc limit 1),
  '30', 'it is audited (deal_set)');
select is((select actor_role::text from public.school_audit_events
            where school_id = pg_temp.w('school_a')::uuid and action = 'deal_set' order by occurred_at desc limit 1),
  'staff', 'as done by staff');
select is((select params ->> 'percent' from public.notifications
            where recipient_id = pg_temp.w('owner_a')::uuid and kind = 'deal_changed'),
  '30', 'the owner is told (deal_changed)');
select is((select count(*)::int from public.notifications
            where recipient_id = pg_temp.w('admin_a1')::uuid and kind = 'deal_changed'),
  0, 'an admin is not');
select is(private.deal_percent(pg_temp.w('school_b')::uuid), 40, 'another school keeps its own (the default)');

-- ── Append-only ────────────────────────────────────────────────────────
select is(tests.sqlstate_as('service', format('update public.school_deals set driverush_percent = 35 where id = %L', (select id from d1))),
  'P0001', 'a deal is never changed (deal_immutable)');
select is(tests.sqlstate_as('service', format('delete from public.school_deals where id = %L', (select id from d1))),
  'P0001', 'nor removed');

-- ── The deal in force, by date ─────────────────────────────────────────
create temp table d2 as select pg_temp.set_deal('school_a', 50, private.kenya_today() + 10)::uuid as id;
select is(private.deal_percent(pg_temp.w('school_a')::uuid), 30, 'a deal that starts later is not in force yet');
select is((select count(*)::int from public.school_deals where school_id = pg_temp.w('school_a')::uuid), 2, 'both are kept: the history');
-- Ten days on: the trigger that keeps deals as they were is set aside to
-- move this one's dates (the transaction rolls back).
alter table public.school_deals disable trigger school_deals_append_only;
update public.school_deals set starts_on = private.kenya_today(), ends_on = private.kenya_today() + 180
 where id = (select id from d2);
alter table public.school_deals enable trigger school_deals_append_only;
select is(private.deal_percent(pg_temp.w('school_a')::uuid), 50, 'once it starts, the newer deal is the one in force');

-- ── Shillings, and the floor ───────────────────────────────────────────
select is(private.deal_cut_kes(pg_temp.w('school_a')::uuid, 699), 349,
  'the cut is rounded down: 50% of KES 699 is KES 349, the half shilling stays with the school');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_pass_price(%L, 99)', pg_temp.w('school_a'))),
  'P0001', 'the owner cannot set less than KES 100 (price_out_of_range)');
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_set_pass_price(%L, 100)', pg_temp.w('school_a')));
select is(pg_temp.info('price_kes'), '100', 'KES 100 itself is fine');
-- The su raises the floor past the school's price.
update public.plans set limits = limits || '{"min_school_price_kes": 800}'::jsonb where code = 'school_pass';
select is(pg_temp.info('price_below_min'), 'true', 'a floor raised past the school''s price: the owner sees it');
select is(tests.sqlstate_as(pg_temp.w('learner_b'), format($$select * from public.start_pass_checkout('school_pass', 'DEALA', %L)$$, pg_temp.w('a1'))),
  'P0001', 'and a checkout is refused until the owner sets a new price (price_below_min)');
update public.plans set limits = limits || '{"min_school_price_kes": 100}'::jsonb where code = 'school_pass';
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_set_pass_price(%L, 1000)', pg_temp.w('school_a')));

-- Its owner accepts the deal in force: until then the school sells only to
-- its own students (owner, 2026-12-11; paystack_sync.test.sql).
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)', (select id from d2)));

-- ── The checkout's split comes from the deal ───────────────────────────
create temp table ref as select tests.run_as(pg_temp.w('learner_b'),
  format($$select reference from public.start_pass_checkout('school_pass', 'DEALA', %L)$$, pg_temp.w('a1'))) as r;
select is((pg_temp.pay((select r from ref))).driverush_share_kes, 500, 'DriveRush keeps the deal''s 50% of KES 1,000');
select is((pg_temp.pay((select r from ref))).school_share_kes, 500, 'the school the rest');
select is((pg_temp.pay((select r from ref))).deal_percent::int, 50, 'the payment keeps the percentage it was sold at');
select is(tests.value_as(pg_temp.w('learner_free'), $$select driverush_percent from public.pass_school_by_code('DEALA')$$),
  '50', 'the learner''s offer says what share DriveRush keeps');

-- ── The owner reads it ─────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_acknowledge_deal(%L)', (select id from d2))),
  '42501', 'an admin cannot say the owner read it');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_acknowledge_deal(%L)', (select id from d2))),
  '42501', 'nor another school''s owner');
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)', (select id from d2)));
select is((select acknowledged_by::text from public.school_deals where id = (select id from d2)), pg_temp.w('owner_a'),
  'the owner says they read it: who');
create temp table ack as select acknowledged_at from public.school_deals where id = (select id from d2);
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)', (select id from d2)));
select is((select acknowledged_at from public.school_deals where id = (select id from d2)), (select acknowledged_at from ack),
  'and once: a second press changes nothing');

-- ── Staff mark the notice sent ─────────────────────────────────────────
select tests.run_as(pg_temp.w('staff'), format('select public.admin_mark_deal_notified(%L)', (select id from d2)));
select isnt((select notified_at from public.school_deals where id = (select id from d2)), null, 'staff mark the notice sent');

-- ── A new school comes with its deal ───────────────────────────────────
create temp table s1 as select tests.run_as(pg_temp.w('staff'),
  format($$select public.admin_create_school('Deal School', %L, null, 30, 3)$$, 'deal-school-' || nextval('tests.persona_seq')))::uuid as id;
select is((select driverush_percent::int from public.school_deals where school_id = (select id from s1)), 30,
  'a new school''s first deal is the cut staff chose');
create temp table s2 as select tests.run_as(pg_temp.w('staff'),
  format($$select public.admin_create_school('Plain School', %L, null)$$, 'plain-school-' || nextval('tests.persona_seq')))::uuid as id;
select is((select driverush_percent::int from public.school_deals where school_id = (select id from s2)), 40,
  'with no cut given, 40%');
select is(tests.sqlstate_as(pg_temp.w('staff'), $$select public.admin_create_school('Dear School', 'dear-school', null, 60)$$),
  'P0001', 'a cut out of range refuses the school too');

-- ── 30 days before it ends: the owner and staff, once ──────────────────
create temp table ending as select id, ends_on from public.school_deals where id = (select id from d2);
select private.notify_daily(now());
select is((select count(*)::int from public.notifications where dedupe_key = 'deal-ending:' || (select id from ending)), 0,
  'nothing while the end is months away');
select private.notify_daily(((select ends_on from ending) - 20)::timestamp at time zone 'Africa/Nairobi');
select private.notify_daily(((select ends_on from ending) - 19)::timestamp at time zone 'Africa/Nairobi');
select is((select count(*)::int from public.notifications
            where dedupe_key = 'deal-ending:' || (select id from ending) and kind = 'deal_ending'
              and recipient_id = pg_temp.w('owner_a')::uuid),
  1, 'within 30 days of the end, the owner hears once (deal_ending)');
select is((select count(*)::int from public.notifications
            where dedupe_key = 'deal-ending:' || (select id from ending) and kind = 'deal_ending_staff'
              and recipient_id = pg_temp.w('staff')::uuid),
  1, 'and each of staff, once (deal_ending_staff)');

select * from finish();
rollback;
