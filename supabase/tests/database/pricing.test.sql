-- ===================================================
-- pgTAP: prices the su runs (owner, 2026-12-06)
-- ===================================================
-- Every pass is a calendar month (or three). The su sets the own passes'
-- list prices and the school pass's terms, runs price offers on the own
-- passes only (the launch's KES 10), and gives learners free time. Checkout
-- charges the price now and fixes it, the offer and the length on the
-- payment. Every change is in DriveRush's audit trail.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(38);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
update public.plans set limits = limits - 'self_enrol_fee_kes' where code = 'school_pass';
insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
  (pg_temp.w('school_a')::uuid, 'PRICEA', 700, 'ACCT_price_a', 'Equity ••4321');
select tests.make_ready(pg_temp.w('school_a')::uuid);

create function pg_temp.checkout(p_user text, p_plan text, p_code text default null, p_branch text default null)
returns text language sql as $$
  select tests.run_as(p_user, format('select reference from public.start_pass_checkout(%L, %L, %L)',
    p_plan, p_code, p_branch))
$$;
create function pg_temp.pay(p_ref text) returns public.payments
  language sql as $$ select * from public.payments where provider_ref = p_ref $$;
create function pg_temp.settle(p_ref text) returns text language sql as $$
  select tests.run_as('service', format('select public.settle_payment(%L, %s, 0.15, ''{}'')',
    p_ref, (pg_temp.pay(p_ref)).amount_kes))
$$;
create function pg_temp.price(p_code text, p_col text) returns text language sql as $$
  select tests.value_as('anon', format('select %I::text from public.pass_prices() where code = %L', p_col, p_code))
$$;
-- This test's offer's rows only: the database may hold others from before
-- (the demo seed's own offers).
create function pg_temp.audits(p_action text) returns integer language sql as $$
  select count(*)::integer from public.platform_audit_events
   where action = p_action
     and detail ->> 'offer_id' in (select id::text from public.price_offers where label = 'Launch month')
$$;

-- ── A calendar month ────────────────────────────────────────────────────
select is(('2027-01-31'::timestamptz + (select period from public.plans where code = 'learner_pass'))::date,
  '2027-02-28'::date, 'a month from 31 January is 28 February (a calendar month, not 30 days)');
select is((select period from public.plans where code = 'school_pass'), interval '1 month',
  'a school pass is a month too');
select is(pg_temp.price('learner_pass_3m', 'months'), '3', 'the 3-month pass is three months');

-- ── Today's prices, for anyone ──────────────────────────────────────────
select is(pg_temp.price('learner_pass', 'price_kes'), '1200', 'a guest sees the month at its list price');
select is(tests.value_as('anon', 'select count(*) from public.pass_prices()'), '2',
  'only DriveRush''s own passes are listed (never a school''s)');

-- ── The su's price offer ────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_create_price_offer('school_pass', 10, 'Launch')$$),
  'P0001', 'never on a school''s pass (unknown_plan): its price is the owner''s');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_create_price_offer('learner_pass', 1200, 'Launch')$$),
  'P0001', 'an offer is below the list price (bad_price)');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_create_price_offer('learner_pass', 10, 'L')$$),
  'P0001', 'and has a label (bad_label)');
select tests.run_as(pg_temp.w('su'), $$select public.admin_create_price_offer('learner_pass', 10, 'Launch month', null, now() + interval '25 days')$$);
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_create_price_offer('learner_pass', 20, 'Another', now() + interval '10 days', null)$$),
  'P0001', 'two offers on one pass never overlap (offer_overlaps)');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_create_price_offer('learner_pass', 600, 'January', now() + interval '25 days', null)$$),
  'ok', 'the next can be scheduled for when it ends');
select is(pg_temp.price('learner_pass', 'price_kes') || '/' || pg_temp.price('learner_pass', 'list_price_kes')
          || '/' || pg_temp.price('learner_pass', 'offer_label'),
  '10/1200/Launch month', 'everyone sees KES 10, the list price and the offer''s name');
select is(pg_temp.audits('price_offer_created'), 1, 'the offer is in DriveRush''s audit trail');

-- ── Checkout charges it, and fixes it ───────────────────────────────────
create temp table refs (k text primary key, ref text);
insert into refs values ('launch', pg_temp.checkout(pg_temp.w('learner_free'), 'learner_pass'));
create function pg_temp.r(k text) returns text language sql as $$ select ref from refs where refs.k = r.k $$;
select is((pg_temp.pay(pg_temp.r('launch'))).amount_kes, 10, 'a learner pays KES 10 for the month');
select is((pg_temp.pay(pg_temp.r('launch'))).list_price_kes || '/' || ((pg_temp.pay(pg_temp.r('launch'))).price_offer_id is not null)::text,
  '1200/true', 'the payment keeps the list price and the offer');
select is((pg_temp.pay(pg_temp.r('launch'))).period, interval '1 month', 'and the length bought');
-- The su lengthens the plan while the learner is on Paystack: what they
-- bought does not change.
update public.plans set period = interval '2 months' where code = 'learner_pass';
select isnt(pg_temp.settle(pg_temp.r('launch')), '', 'it settles');
select is((select ends_at = starts_at + interval '1 month' from public.learner_subscriptions
            where payment_id = (pg_temp.pay(pg_temp.r('launch'))).id), true,
  'for the month fixed at checkout, not the plan''s length today');
update public.plans set period = interval '1 month' where code = 'learner_pass';

insert into refs values ('school', pg_temp.checkout(pg_temp.w('learner_b'), 'school_pass', 'PRICEA', pg_temp.w('a1')));
select is((pg_temp.pay(pg_temp.r('school'))).amount_kes, 700, 'a school''s pass is its own price during the offer');

-- ── Stopping it ─────────────────────────────────────────────────────────
select tests.run_as(pg_temp.w('su'), $$select public.admin_stop_price_offer(
  (select id from public.price_offers where label = 'Launch month'))$$);
select is(pg_temp.price('learner_pass', 'price_kes'), '1200', 'a stopped offer ends now: the list price is back');
select is(pg_temp.audits('price_offer_stopped'), 1, 'and the su''s audit trail says so');

-- ── List price and terms ────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.admin_set_plan_price('school_pass', 900)$$),
  'P0001', 'the su never prices a school''s pass (unknown_plan)');
select tests.run_as(pg_temp.w('su'), $$select public.admin_set_plan_price('learner_pass_3m', 2800)$$);
select is(pg_temp.price('learner_pass_3m', 'price_kes'), '2800', 'the su sets the 3-month price');
select is((select detail ->> 'from' || '>' || (detail ->> 'to') from public.platform_audit_events
            where action = 'plan_price_set'), '3000>2800', 'with the old and new price recorded');
select is(tests.sqlstate_as(pg_temp.w('su'), 'select public.admin_set_school_pass_terms(200, 300, 25, 100, 6)'),
  'P0001', 'the fee''s cover is never more than the fee (bad_terms)');
select is(tests.sqlstate_as(pg_temp.w('su'), 'select public.admin_set_school_pass_terms(200, 6, 55, 100, 6)'),
  'P0001', 'a new school''s deal is 10% to 50% (bad_terms)');
select tests.run_as(pg_temp.w('su'), 'select public.admin_set_school_pass_terms(250, 8, 30, 150, 6)');
select is(private.school_min_price(pg_temp.w('school_b')::uuid), 150,
  'every school''s lowest price is the su''s new floor');
select is(private.deal_percent(pg_temp.w('school_b')::uuid), 30,
  'and a school with no deal of its own pays the new default percentage');
select is(private.self_enrol_fee(), 250, 'and the self-enrolment fee is the su''s');

-- ── Free time ───────────────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('su'), format($$select public.admin_grant_time(%L, 0, 0, 'Nothing')$$, pg_temp.w('learner_free'))),
  'P0001', 'free time is at least a day (bad_length)');
select tests.run_as(pg_temp.w('su'), format($$select public.admin_grant_time(%L, 1, 0, 'Won the TikTok giveaway')$$, pg_temp.w('learner_free')));
select is(private.track_pass_ends_at(private.ensure_own_track(pg_temp.w('learner_free')::uuid)), now() + interval '2 months',
  'free time follows the pass that runs (a month, then a month free)');
select is((select source from public.learner_subscriptions
            where user_id = pg_temp.w('learner_free')::uuid order by ends_at desc limit 1), 'grant',
  'as a grant, never a sale');
select is((select detail ->> 'note' from public.platform_audit_events where action = 'time_granted'),
  'Won the TikTok giveaway', 'the audit trail keeps why');
select is(tests.value_as(pg_temp.w('staff'), 'select count(*) from public.platform_audit_events'), '0',
  'only the su reads DriveRush''s audit trail');

-- ── The day a pass ends ─────────────────────────────────────────────────
insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
select pg_temp.w('learner_b')::uuid, private.ensure_own_track(pg_temp.w('learner_b')::uuid), p.id,
       now() - interval '1 month', now() - interval '2 hours', 'grant'
  from public.plans as p where p.code = 'staff_grant';
select private.notify_daily(now());
select private.notify_daily(now());
select is((select count(*)::integer from public.notifications
            where recipient_id = pg_temp.w('learner_b')::uuid and kind = 'pass_ended'), 1,
  'the learner hears their pass ended, once, so they can renew');
select is((select count(*)::integer from public.notifications
            where recipient_id = pg_temp.w('learner_free')::uuid and kind = 'pass_ended'), 0,
  'not while their pass carries on');

-- ── Which ad brought them (owner, 2026-12-06) ───────────────────────────
-- Auth stamps an account's creation; the test personas have none.
update auth.users set created_at = now() where id = pg_temp.w('learner_free')::uuid;
-- The growth page counts every learner: a seeded database has buyers of its
-- own, so the test counts what this learner adds.
create temp table tiktok_before as
select coalesce(tests.value_as(pg_temp.w('staff'), $$select c ->> 'buyers' from jsonb_array_elements(public.admin_conversion(30) -> 'channels') as c
                                                     where c ->> 'channel' = 'ads_tiktok'$$)::integer, 0) as buyers;
select tests.run_as(pg_temp.w('learner_free'),
  $$select public.record_acquisition('tiktok', 'paid', 'launch-dec', null, 'ttclid', '/start')$$);
select tests.run_as(pg_temp.w('learner_free'),
  $$select public.record_acquisition('facebook', 'paid', 'later')$$);
select is((select utm_campaign from public.learner_acquisition where user_id = pg_temp.w('learner_free')::uuid),
  'launch-dec', 'the first tagged visit is kept; a later one never replaces it');
select is(tests.value_as(pg_temp.w('staff'), $$select c ->> 'buyers' from jsonb_array_elements(public.admin_conversion(30) -> 'channels') as c
                                                where c ->> 'channel' = 'ads_tiktok'$$)::integer,
  (select buyers + 1 from tiktok_before),
  'the growth page counts them as a TikTok ad''s buyer');
select is(tests.value_as(pg_temp.w('staff'), $$select c ->> 'buyers' from jsonb_array_elements(public.admin_conversion(30) -> 'campaigns') as c
                                                where c ->> 'source' = 'tiktok' and c ->> 'campaign' = 'launch-dec'$$), '1',
  'with their campaign');

select * from finish();
rollback;
