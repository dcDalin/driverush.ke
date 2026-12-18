-- ===================================================
-- pgTAP: how often a school's bank may change (owner, 2026-12-19)
-- ===================================================
-- A live bank stays 30 days, at most 3 banks are sent in 30 days, staff may
-- allow an early change for 7 days (with a reason the owner reads), and the
-- payments function asks before Paystack makes a subaccount. su's own bank
-- is never held back and starts the 30 days.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(24);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.a() returns uuid language sql as $$ select pg_temp.w('school_a')::uuid $$;
create function pg_temp.rule(p_who text, p_col text) returns text language sql as $$
  select tests.value_as(p_who, format('select %I::text from public.school_bank_rules(%L)', p_col, pg_temp.a()))
$$;
create function pg_temp.send(p_code text) returns text language sql as $$
  select tests.sqlstate_as('service', format($q$select public.school_request_bank(%L, %L, %L, 'Coop ••0001', null)$q$,
    pg_temp.a(), pg_temp.w('owner_a'), p_code))
$$;
-- A live bank, live long enough to change (make_paying backdates it).
select tests.make_paying(pg_temp.a());

-- ── Reading the rules ──────────────────────────────────────────────────
select is(pg_temp.rule(pg_temp.w('owner_a'), 'blocked'), '<null>', 'a bank live 60 days may change');
select is(pg_temp.rule(pg_temp.w('owner_a'), 'sends_left'), '3', 'three sends in 30 days');
select is(pg_temp.rule(pg_temp.w('admin_a1'), 'keep_days'), '30', 'its admins read the rules too');
select is(pg_temp.rule(pg_temp.w('staff'), 'max_sends'), '3', 'and staff');
select is(pg_temp.rule(pg_temp.w('learner_a1'), 'blocked'), 'ERROR 42501', 'a learner does not');
select is(pg_temp.rule(pg_temp.w('owner_b'), 'blocked'), 'ERROR 42501', 'nor another school''s owner');

-- ── su sets a bank: never held back, and it starts the 30 days ─────────
select is(tests.sqlstate_as(pg_temp.w('su'), format($$select public.admin_set_school_payments(%L, %L, 'ACCT_su_set', 'KCB ••7777', 'School A Ltd', true)$$,
  pg_temp.a(), (select code::text from public.school_payment_settings where school_id = pg_temp.a()))),
  'ok', 'su sets a bank they checked');
select tests.run_as(pg_temp.w('su'), format($$select public.admin_set_school_payments(%L, %L, 'ACCT_su_set', 'KCB ••7777', 'School A Ltd', true)$$,
  pg_temp.a(), (select code::text from public.school_payment_settings where school_id = pg_temp.a())));
select is(pg_temp.rule(pg_temp.w('owner_a'), 'blocked'), 'bank_too_soon', 'the owner may not change it for 30 days');
select ok(pg_temp.rule(pg_temp.w('owner_a'), 'next_send_at')::timestamptz > now() + interval '29 days',
  '...and reads from when they may');
select is(tests.value_as('service', format('select public.school_bank_send_blocked(%L)', pg_temp.a())),
  'bank_too_soon', 'the payments function asks the same before Paystack is asked');
select is(pg_temp.send('ACCT_early'), 'P0001', 'the database refuses it too');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_bank_send_blocked(%L)', pg_temp.a())),
  '42501', 'only the payments function asks school_bank_send_blocked');

-- ── Staff allow an early change ────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('staff'), format($$select public.admin_allow_bank_change(%L, '  ')$$, pg_temp.a())),
  'P0001', 'only with a reason (bad_note)');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.admin_allow_bank_change(%L, 'Mine')$$, pg_temp.a())),
  '42501', 'an owner cannot allow it themselves');
select tests.run_as(pg_temp.w('staff'), format($$select public.admin_allow_bank_change(%L, 'Wrong account approved.')$$, pg_temp.a()));
select is(pg_temp.rule(pg_temp.w('owner_a'), 'blocked'), '<null>', 'allowed: the owner may send one');
select is((select detail ->> 'note' from public.school_audit_events
            where school_id = pg_temp.a() and action = 'bank_change_allowed'),
  'Wrong account approved.', 'recorded with the reason');
select ok(exists (select 1 from public.notifications
                   where kind = 'bank_change_allowed' and recipient_id = pg_temp.w('owner_a')::uuid),
  'the owner hears of it');

-- ── Three sends in 30 days ─────────────────────────────────────────────
select is(pg_temp.send('ACCT_one'), 'ok', 'a first send');
select tests.run_as('service', format($q$select public.school_request_bank(%L, %L, 'ACCT_one', 'Coop ••0001', null)$q$,
  pg_temp.a(), pg_temp.w('owner_a')));
select tests.run_as('service', format($q$select public.school_request_bank(%L, %L, 'ACCT_two', 'Coop ••0002', null)$q$,
  pg_temp.a(), pg_temp.w('owner_a')));
select tests.run_as('service', format($q$select public.school_request_bank(%L, %L, 'ACCT_three', 'Coop ••0003', null)$q$,
  pg_temp.a(), pg_temp.w('owner_a')));
select is(pg_temp.rule(pg_temp.w('owner_a'), 'sends_left'), '0', 'three sent: none left');
select is(pg_temp.send('ACCT_four'), 'ok', 'staff''s early change still lets a fourth through');
-- Without it, the fourth waits for the first of the three to leave the window.
update public.school_payment_settings set bank_change_allowed_until = null, bank_live_since = now() - interval '60 days'
 where school_id = pg_temp.a();
select is(pg_temp.rule(pg_temp.w('owner_a'), 'blocked'), 'bank_limit', 'otherwise a fourth is refused (bank_limit)');
select ok(pg_temp.rule(pg_temp.w('owner_a'), 'next_send_at')::timestamptz > now() + interval '29 days',
  '...until the oldest of the three is 30 days old');

-- ── Paystack's Verify, in one list ─────────────────────────────────────
select tests.run_as('service', format($$select public.record_school_subaccount(%L, 'ACCT_su_set', 'bank-set')$$, pg_temp.a()));
select is(tests.value_as(pg_temp.w('staff'), format('select role from public.admin_subaccounts_to_verify() where code = %L', 'ACCT_su_set')),
  'live', 'a live bank Paystack has not verified is on staff''s list');
select tests.run_as('service', $$select public.record_paystack_state('ACCT_su_set', 30, true, true, 'h', '{}')$$);
select is(tests.value_as(pg_temp.w('staff'), format('select count(*)::text from public.admin_subaccounts_to_verify() where code = %L', 'ACCT_su_set')),
  '0', 'once Paystack says it is verified, it leaves the list');

select * from finish();
rollback;
