-- ===================================================
-- pgTAP: the live deal and the weekly hours (owner, 2026-12-18)
-- ===================================================
-- docs/live/economics.md. A school opts into live classes and DriveRush
-- keeps its live percentage more of each pass: a new deal, told, accepted,
-- audited and sent to Paystack like any. Only a school that is active and
-- takes payments (a bank DriveRush approved, live) may switch it on; the
-- owner's own change is accepted at once, staff's waits for the owner;
-- switching off is always allowed and keeps the deal's acceptance. The
-- checkout fixes the live part on each payment, inside DriveRush's share.
-- The hours: the formula on worked examples, the minimum, the first month,
-- and who may read them. The su's settings: who may change them, what they
-- refuse, the audit row.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(79);

create temp table w as select tests.make_world() as j;
-- The plain split at a 30% deal (self-enrolment is self_enrolment.test.sql's).
update public.plans set limits = (limits - 'self_enrol_fee_kes') || '{"default_percent": 30}' where code = 'school_pass';
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.a() returns uuid language sql as $$ select pg_temp.w('school_a')::uuid $$;
create function pg_temp.live() returns integer language sql as $$ select private.live_percent(pg_temp.a()) $$;
create function pg_temp.status(p_who text, p_col text) returns text language sql as $$
  select tests.value_as(p_who, format('select %I::text from public.school_live_status(%L)', p_col, pg_temp.a()))
$$;
create function pg_temp.code() returns text language sql as $$
  select code::text from public.school_payment_settings where school_id = pg_temp.a()
$$;
create function pg_temp.checkout(p_user text) returns text language sql as $$
  select tests.run_as(p_user, format($q$select reference from public.start_pass_checkout('school_pass', %L)$q$, pg_temp.code()))
$$;
create function pg_temp.pay(p_ref text) returns public.payments
  language sql as $$ select * from public.payments where provider_ref = p_ref $$;
create function pg_temp.settle(p_ref text) returns text language sql as $$
  select tests.run_as('service', format('select public.settle_payment(%L, %s, 10, ''{}'')',
    p_ref, (pg_temp.pay(p_ref)).amount_kes))
$$;
-- The su changes the settings (kept: run_as); 'set' once done (never
-- 'ok', which a bare select would print as a TAP line).
create function pg_temp.set_settings(p_default integer, p_total integer, p_first integer) returns text
language sql as $$
  select tests.run_as(pg_temp.w('su'), format(
    'select public.admin_set_live_settings(%s, 1, 20, %s, 0.50, 1.50, 200, 1.0, %s, 30)',
    p_default, p_total, p_first));
  select 'set';
$$;

select tests.make_paying(pg_temp.a());
select tests.make_ready(pg_temp.a());
select private.record_school_subaccount(pg_temp.a(), 'ACCT_live_deal_a', 'bank-set');

-- ── The formula (economics.md, worked examples) ────────────────────────
select is((select class_hours_shown from private.live_hours(60 * 70 / 4.345, 60, 0.50, 1.50, 200, 1.0)),
  5.0::numeric, '60 students on KES 700 at 10%: 5 class-hours a week');
select is((select class_hours_shown from private.live_hours(350 * 100 / 4.345, 350, 0.50, 1.50, 200, 1.0)),
  13.0::numeric, '350 students on KES 1,000: 13 hours (the class is capped at 200)');
select is((select seats from private.live_hours(350 * 100 / 4.345, 350, 0.50, 1.50, 200, 1.0)),
  200, '...the seats are the cap');
select is((select class_hours_shown from private.live_hours(10, 60, 0.50, 1.50, 200, 1.0)),
  1.0::numeric, 'a little live money still gives the minimum hour');
select is((select learner_hours from private.live_hours(10, 60, 0.50, 1.50, 200, 1.0)),
  60.00::numeric, '...which is one hour for every seat');
select is((select class_hours_shown from private.live_hours(0, 60, 0.50, 1.50, 200, 1.0)),
  0.0::numeric, 'no live money, no hours');
select is((select class_hours_shown from private.live_hours(500, 0, 0.50, 1.50, 200, 1.0)),
  0.0::numeric, 'no students, no hours');
select is(extract(isodow from private.live_week_start(now()))::integer, 1, 'the week starts on a Monday');

-- ── The su's settings ──────────────────────────────────────────────────
select is((select live_percent_default from public.live_settings), 10::smallint, 'the migration made the row: 10 points to start');
select is(tests.value_as(pg_temp.w('staff'), 'select live_percent_default::text from public.live_settings_read()'),
  '10', 'staff read the settings');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select * from public.live_settings_read()'),
  '42501', 'an owner does not');
select is(tests.sqlstate_as(pg_temp.w('staff'),
  'select public.admin_set_live_settings(12, 1, 20, 60, 0.50, 1.50, 200, 1.0, 4, 30)'),
  '42501', 'only the su changes them');
select is(tests.sqlstate_as(pg_temp.w('su'),
  'select public.admin_set_live_settings(25, 1, 20, 60, 0.50, 1.50, 200, 1.0, 4, 30)'),
  'P0001', 'a default outside the range is refused');
select is(tests.sqlstate_as(pg_temp.w('su'),
  'select public.admin_set_live_settings(10, 1, 20, 70, 0.50, 1.50, 200, 1.0, 4, 30)'),
  'P0001', 'so is a ceiling past 60');
select is(pg_temp.set_settings(10, 60, 4), 'set', 'the su sets them');
select is((select count(*)::integer from public.platform_audit_events where action = 'live_settings_set'),
  1, '...recorded in DriveRush''s audit trail');

-- ── Who may switch it ──────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_set_live(%L, true)', pg_temp.a())),
  '42501', 'an admin cannot switch live classes on');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_set_live(%L, true)', pg_temp.a())),
  '42501', 'nor another school''s owner');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.admin_set_school_live(%L, 10)', pg_temp.a())),
  '42501', 'an owner cannot use the console''s switch');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, 25)', pg_temp.a())),
  'P0001', 'staff stay in the su''s range');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_live(%L, false)', pg_temp.a())),
  'P0001', 'live classes that are off cannot be switched off (live_already_off)');

-- ── What stops it ──────────────────────────────────────────────────────
select is(private.live_blocked(pg_temp.w('school_b')::uuid, 10, true), 'payments_not_ready',
  'a school with no approved bank live cannot have live classes');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select public.school_set_live(%L, true)', pg_temp.w('school_b'))),
  'P0001', '...its owner is refused');
update public.schools set status = 'setup' where id = pg_temp.w('school_b')::uuid;
select is(private.live_blocked(pg_temp.w('school_b')::uuid, 10, false), 'school_in_setup',
  'nor a school still being set up');
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 30)', pg_temp.a()));
select is(private.live_blocked(pg_temp.a(), 10, true), 'deal_not_accepted',
  'the owner accepts the deal in force first');
select is(private.live_blocked(pg_temp.a(), 10, false), null, '...staff need not wait for that');
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)',
  (private.current_deal(pg_temp.a())).id));
select is(pg_temp.set_settings(10, 35, 4), 'set', '(the su lowers the ceiling to 35)');
select is(private.live_blocked(pg_temp.a(), 10, true), 'live_over_ceiling',
  'a deal plus live past the su''s ceiling is refused');
select is(pg_temp.status(pg_temp.w('owner_a'), 'owner_blocked'), 'live_over_ceiling', '...and the owner''s page says why');
select pg_temp.set_settings(10, 60, 4);
select is(pg_temp.status(pg_temp.w('owner_a'), 'owner_blocked'), '<null>', 'with the ceiling back, nothing stops it');

-- ── A pass sold before live classes ────────────────────────────────────
select pg_temp.settle(pg_temp.checkout(pg_temp.w('learner_free')));
select is((select count(*)::integer from public.payments where school_id = pg_temp.a() and live_share_kes > 0),
  0, 'a pass sold before live classes has no live part');

-- ── The owner switches it on ───────────────────────────────────────────
update public.school_payment_settings set paystack_sync_requested_at = null where school_id = pg_temp.a();
select isnt(tests.run_as(pg_temp.w('owner_a'), format('select public.school_set_live(%L, true)', pg_temp.a())),
  '', 'the owner switches live classes on');
select is(pg_temp.live(), 10, 'at the su''s default, 10 points');
select is(private.deal_percent(pg_temp.a()), 30, 'the deal''s own percentage is unchanged');
select is(private.school_deal_accepted(pg_temp.a()), true, 'their own change is accepted at once');
select is(private.school_live_on(pg_temp.a()), true, 'live classes run');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_live(%L, true)', pg_temp.a())),
  'P0001', 'switching on again is refused (live_unchanged)');
select is((select count(*)::integer from public.school_audit_events
            where school_id = pg_temp.a() and action = 'live_set' and (detail ->> 'by_owner')::boolean),
  1, 'audited as the owner''s');
select ok((select count(*) from public.notifications where kind = 'live_school_changed' and school_id = pg_temp.a()) > 0,
  'DriveRush staff hear of it');
select is((select (params ->> 'livePercent')::integer from public.outbound_emails
            where kind = 'deal_notice' and school_id = pg_temp.a() order by created_at desc limit 1),
  10, 'the owner is emailed the agreement with its live percentage');
select isnt((select paystack_sync_requested_at from public.school_payment_settings where school_id = pg_temp.a()),
  null, 'Paystack is to hear of it');
select is((select percent from private.paystack_school_details(pg_temp.a())), 40,
  'the subaccount''s split is the deal plus live, 40%');
select is(tests.value_as(pg_temp.w('owner_a'), format('select live_share_kes::text from public.school_pass_info(%L)', pg_temp.a())),
  '70', 'the owner''s price page shows the live part at KES 700');
select is(pg_temp.status(pg_temp.w('owner_a'), 'live_percent'), '10', 'the owner reads the live percentage');
select is(pg_temp.status(pg_temp.w('admin_a1'), 'live_percent'), '<null>', 'an admin does not');
select is(pg_temp.status(pg_temp.w('admin_a1'), 'live_on'), 'true', '...but sees live classes are on');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select * from public.school_live_status(%L)', pg_temp.a())),
  '42501', 'a learner reads none of it');

-- ── The checkout fixes the live part ───────────────────────────────────
update public.learner_subscriptions set ends_at = now() - interval '1 minute'
 where track_id = pg_temp.w('track_a1')::uuid;
create temp table paid as select pg_temp.checkout(pg_temp.w('learner_a1')) as ref;
select is((pg_temp.pay((select ref from paid))).live_share_kes, 70, 'a pass at KES 700 carries KES 70 for live classes');
select is((pg_temp.pay((select ref from paid))).live_percent::integer, 10, '...and the percentage it came from');
select is((pg_temp.pay((select ref from paid))).driverush_share_kes, 280, 'inside DriveRush''s share: 210 + 70');
select is((pg_temp.pay((select ref from paid))).school_share_kes, 420, 'the school''s part is the rest');
select pg_temp.settle((select ref from paid));

-- ── The hours ──────────────────────────────────────────────────────────
select is((select first_month from private.live_allowance(pg_temp.a())), true, 'just opted in: the first month');
select ok((select live_money_kes from private.live_allowance(pg_temp.a())) > 0, 'this week has live money');
select ok((select class_hours_shown from private.live_allowance(pg_temp.a())) >= 1, '...so at least the minimum hour');
select is((select active_students from private.live_allowance(pg_temp.a())), 3,
  'three active students (free time counts as a seat)');
create temp table before_first as select live_money_kes as money from private.live_allowance(pg_temp.a());
select pg_temp.set_settings(10, 60, 0);
select ok((select live_money_kes from private.live_allowance(pg_temp.a())) < (select money from before_first),
  'without the first month, the pass sold before gives nothing');
select pg_temp.set_settings(10, 60, 4);

-- ── A new deal keeps live classes, under the ceiling ───────────────────
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 35)', pg_temp.a()));
select is(pg_temp.live(), 10, 'staff''s new deal carries the live percentage');
select pg_temp.set_settings(10, 45, 4);
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 40)', pg_temp.a())),
  'P0001', 'a deal that would pass the ceiling with live is refused');
select pg_temp.set_settings(10, 60, 4);
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)',
  (private.current_deal(pg_temp.a())).id));
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 33, %L)',
  pg_temp.a(), private.kenya_today() + 5));

-- ── Once on, the owner's stay on 7 days (owner, 2026-12-19) ────────────
select ok(pg_temp.status(pg_temp.w('owner_a'), 'locked_until')::timestamptz
            between now() + interval '6 days 23 hours' and now() + interval '7 days 1 minute',
  'the owner reads until when they stay on: 7 days from switching on');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_live(%L, false)', pg_temp.a())),
  'P0001', 'switching off inside the 7 days is refused (live_locked)');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, 11)', pg_temp.a())),
  'ok', 'DriveRush staff are never held back');
select is(private.live_lock_days(), 7, 'seven days');
-- The 7 days pass (in this transaction only).
create or replace function private.live_lock_days() returns integer
  language sql immutable set search_path = '' as $$ select -1 $$;
select is(pg_temp.status(pg_temp.w('owner_a'), 'locked_until'), '<null>', 'after them, nothing holds it');

-- ── The owner switches it off ──────────────────────────────────────────
select isnt(tests.run_as(pg_temp.w('owner_a'), format('select public.school_set_live(%L, false)', pg_temp.a())),
  '', 'the owner switches live classes off');
select is(pg_temp.live(), null, 'no live percentage now');
select is((select d.live_percent from public.school_deals as d
            where d.school_id = pg_temp.a() and d.starts_on = private.kenya_today() + 5
            order by d.created_at desc limit 1), null,
  'the deal set to start later is off too');
select ok((select paid_until from private.live_allowance(pg_temp.a())) > now(),
  'hours already paid for stay until the passes that paid them end');

-- ── Staff switch it on: the owner accepts ──────────────────────────────
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, 12)', pg_temp.a()));
select is(pg_temp.status(pg_temp.w('owner_a'), 'pending_acceptance'), 'true', 'staff''s switch waits for the owner');
select is(pg_temp.status(pg_temp.w('owner_a'), 'paused'), 'deal_not_accepted', '...so classes do not run yet');
select ok((select count(*) from public.notifications where kind = 'live_changed'
            and recipient_id = pg_temp.w('owner_a')::uuid) > 0, 'the owner hears of it');
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_acknowledge_deal(%L)',
  (private.current_deal(pg_temp.a())).id));
select is(private.school_live_on(pg_temp.a()), true, 'accepted, they run');
create or replace function private.live_lock_days() returns integer
  language sql immutable set search_path = '' as $$ select 7 $$;
select isnt(pg_temp.status(pg_temp.w('owner_a'), 'locked_until'), '<null>',
  'the owner''s yes to staff''s switch starts the 7 days');

-- ── A bank that goes away pauses them; staff switching off ─────────────
update public.school_payment_settings set is_active = false where school_id = pg_temp.a();
select is(pg_temp.status(pg_temp.w('staff'), 'paused'), 'payments_not_ready', 'no live bank: paused');
update public.school_payment_settings set is_active = true where school_id = pg_temp.a();
select is(tests.value_as(pg_temp.w('staff'), 'select count(*)::text from public.admin_live_schools()'),
  '1', 'the console lists the school');
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, null)', pg_temp.a()));
select is(private.school_deal_accepted(pg_temp.a()), true, 'staff switching off keeps the deal accepted');

-- ── Switching off a switch-on the owner never accepted ─────────────────
-- Staff switch it on again; before the owner answers, it goes off again.
-- The deal the owner accepted kept at least as much, so the school still
-- takes students (it never had to accept less).
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, 10)', pg_temp.a()));
select is(private.school_deal_accepted(pg_temp.a()), false, '(waiting for the owner)');
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, null)', pg_temp.a()));
select is(private.school_deal_accepted(pg_temp.a()), true,
  'staff switching off a switch-on still waiting leaves the school taking students');
-- The owner may decline staff's switch by switching off themselves.
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, 10)', pg_temp.a()));
select isnt(tests.run_as(pg_temp.w('owner_a'), format('select public.school_set_live(%L, false)', pg_temp.a())),
  '', 'the owner switches off a switch-on they never accepted');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_set_school_live(%L, 25)', pg_temp.a())),
  'P0001', 'a live percentage outside the su''s range is refused (live_percent_out_of_range)');

select * from finish();
rollback;
