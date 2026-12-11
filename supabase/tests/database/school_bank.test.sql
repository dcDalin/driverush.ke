-- ===================================================
-- pgTAP: a school's bank, its price and its owner changing (owner, 2026-11-26)
-- ===================================================
-- The owner asks for a bank (the server records it), it waits for staff, the
-- live bank keeps being paid until staff approve; turning it down leaves a
-- note. Prices have no ceiling and a floor from the plan. Staff see every
-- payment and the month's totals. A new owner can keep the old one on as an
-- admin of every branch.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(36);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.settings() returns public.school_payment_settings
  language sql as $$ select * from public.school_payment_settings where school_id = pg_temp.w('school_a')::uuid $$;

-- ── The owner asks for a bank ──────────────────────────────────────────
select is(
  tests.run_as('service', format($$select coalesce(public.school_request_bank(%L, %L, 'ACCT_first', 'Equity ••1111', 'Test School A Ltd'), 'none')$$,
    pg_temp.w('school_a'), pg_temp.w('owner_a'))),
  'none', 'a first request replaces nothing');
select ok((pg_temp.settings()).code::text ~ '^TESTA[0-9]+$', 'the school gets a pass code from its short name');
select is((pg_temp.settings()).paystack_subaccount_code, null, 'the bank waits: nothing is paid to it yet');
select is(tests.value_as(pg_temp.w('owner_a'), format('select ready::text from public.school_pass_info(%L)', pg_temp.w('school_a'))),
  'false', 'so the school does not take payments yet');
select is(tests.value_as(pg_temp.w('owner_a'), format('select pending_bank_label from public.school_pass_info(%L)', pg_temp.w('school_a'))),
  'Equity ••1111', 'the owner sees the bank waiting');
select is(tests.value_as(pg_temp.w('admin_a1'), format('select coalesce(pending_bank_label, ''hidden'') from public.school_pass_info(%L)', pg_temp.w('school_a'))),
  'hidden', 'a branch admin does not');

-- ── No students before it takes payments (owner, 2026-12-11) ───────────
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'early@bank.test')$$, pg_temp.w('a1'))),
  'P0001', 'with its bank waiting, the owner adds no student (payments_not_ready)');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format($$select public.school_add_student(%L, 'early@bank.test')$$, pg_temp.w('a1'))),
  'P0001', 'nor does an admin');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select count(*) from public.school_add_students(%L, array['a@bank.test', 'b@bank.test'])$$, pg_temp.w('a1'))),
  'P0001', 'a class is refused once, as a whole');
select is((select count(*)::int from public.school_student_links where school_id = pg_temp.w('school_a')::uuid and email like '%@bank.test'),
  0, 'nobody was invited');

-- Only this school's row: a seeded database has the demo's own request too.
select is(tests.value_as(pg_temp.w('staff'), format('select string_agg(pending_bank_label, '','') from public.admin_list_bank_requests() where school_id = %L', pg_temp.w('school_a'))),
  'Equity ••1111', 'staff see it in their list');

select is(
  tests.sqlstate_as('service', format($$select public.school_request_bank(%L, %L, 'ACCT_second', 'KCB ••2222', 'Test School A Ltd')$$,
    pg_temp.w('school_a'), pg_temp.w('owner_a'))),
  'P0001', 'asking again within the hour is refused (bank_waiting): each try is a Paystack subaccount');
update public.school_payment_settings set requested_at = now() - interval '2 hours'
 where school_id = pg_temp.w('school_a')::uuid;
select is(
  tests.run_as('service', format($$select public.school_request_bank(%L, %L, 'ACCT_second', 'KCB ••2222', 'Test School A Ltd')$$,
    pg_temp.w('school_a'), pg_temp.w('owner_a'))),
  'ACCT_first', 'after the hour, asking again replaces the waiting request (for the server to switch it off)');

-- ── Staff approve ──────────────────────────────────────────────────────
select is(tests.run_as(pg_temp.w('staff'), format('select coalesce(public.admin_review_bank(%L, true, null), ''none'')', pg_temp.w('school_a'))),
  'none', 'approving the first bank replaces no live one');
select is((pg_temp.settings()).paystack_subaccount_code, 'ACCT_second', 'the approved bank is live');
select is((pg_temp.settings()).account_name, 'Test School A Ltd', 'with its account name');
select is((pg_temp.settings()).pending_subaccount_code, null, 'and nothing waits');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format($$select public.school_add_student(%L, 'now@bank.test')$$, pg_temp.w('a1'))),
  'ok', 'with a bank approved, the school adds students');

-- ── The split on Paystack (owner, 2026-12-11) ──────────────────────────
select is((pg_temp.settings()).split_percent, null, 'a bank just gone live: its split is not known yet');
select is(tests.value_as('service', format('select percent::text from public.paystack_splits_due(%L)', pg_temp.w('school_a'))),
  tests.value_as('service', format('select public.school_deal_percent(%L)::text', pg_temp.w('school_a'))),
  'so it is due, at the school''s deal');
select is(tests.value_as('service', format($$select public.record_paystack_split(%L, 'ACCT_first', 25)::text$$, pg_temp.w('school_a'))),
  'false', 'a split for a subaccount that is not live is not recorded');
select is(tests.run_as('service', format($$select public.record_paystack_split(%L, 'ACCT_second', private.deal_percent(%L))::text$$, pg_temp.w('school_a'), pg_temp.w('school_a'))),
  'true', 'Paystack''s answer for the live one is');
select is(tests.value_as('service', format('select count(*)::text from public.paystack_splits_due(%L)', pg_temp.w('school_a'))),
  '0', 'and nothing is due');
select tests.run_as(pg_temp.w('staff'), format('select public.admin_set_school_deal(%L, 15)', pg_temp.w('school_a')));
select is(tests.value_as('service', format('select percent::text from public.paystack_splits_due(%L)', pg_temp.w('school_a'))),
  '15', 'a new deal makes it due again, at the new percentage');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.paystack_splits_due(null)'),
  '42501', 'only the payments function asks');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.record_paystack_split(%L, 'ACCT_second', 0)$$, pg_temp.w('school_a'))),
  '42501', 'and only it records');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.admin_review_bank(%L, true, null)', pg_temp.w('school_a'))),
  'P0001', 'there is nothing more to review (nothing_to_review)');

-- ── A change, turned down ──────────────────────────────────────────────
select tests.run_as('service', format($$select public.school_request_bank(%L, %L, 'ACCT_third', 'Coop ••3333', null)$$,
  pg_temp.w('school_a'), pg_temp.w('owner_a')));
select is((pg_temp.settings()).paystack_subaccount_code, 'ACCT_second', 'while a change waits, the live bank keeps being paid');
select is(tests.run_as(pg_temp.w('staff'), format($$select public.admin_review_bank(%L, false, 'The account name does not match.')$$, pg_temp.w('school_a'))),
  'ACCT_third', 'turning it down hands back the request to switch off');
select is(tests.value_as(pg_temp.w('owner_a'), format('select review_note from public.school_pass_info(%L)', pg_temp.w('school_a'))),
  'The account name does not match.', 'the owner reads why');

-- ── Prices: a floor from the plan, no ceiling ──────────────────────────
select is(tests.value_as(pg_temp.w('owner_a'), format('select min_price_kes::text from public.school_pass_info(%L)', pg_temp.w('school_a'))),
  '100', 'the minimum is the flat KES 100 every school shares');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_pass_price(%L, 5000)', pg_temp.w('school_a'))),
  'ok', 'any price above it, however high');

-- ── Staff see the money ────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('staff'), 'select count(*)::text from public.admin_payment_totals()'),
  '2', 'this month and last month');

-- ── A new owner keeps the old one as an admin ──────────────────────────
select tests.run_as(pg_temp.w('staff'), format('select public.admin_hand_over_school(%L, %L, true)',
  pg_temp.w('school_a'), (select email from auth.users where id = pg_temp.w('learner_free')::uuid)));
-- The new owner says yes (owner, 2026-11-30).
select tests.run_as(pg_temp.w('learner_free'),
  format('select public.school_accept_member_invite(%L)',
         (select id from public.school_member_invites where school_id = pg_temp.w('school_a')::uuid and role = 'owner' and status = 'pending')));
select is((select role::text from public.school_members
            where school_id = pg_temp.w('school_a')::uuid and user_id = pg_temp.w('owner_a')::uuid),
  'admin', 'the old owner stays on as an admin');
select is((select count(*)::int from public.school_member_branches as mb
             join public.school_members as m on m.id = mb.member_id
            where m.school_id = pg_temp.w('school_a')::uuid and m.user_id = pg_temp.w('owner_a')::uuid),
  (select count(*)::int from public.school_branches where school_id = pg_temp.w('school_a')::uuid and is_active),
  'of every open branch');
select is((select user_id::text from public.school_members
            where school_id = pg_temp.w('school_a')::uuid and role = 'owner'),
  pg_temp.w('learner_free'), 'and the new owner owns it');

select * from finish();
rollback;
