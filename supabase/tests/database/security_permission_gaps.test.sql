-- ===================================================
-- pgTAP: who may read and change money, books, promotions and invites
-- (2026-12-05, the permission audit before going live)
-- ===================================================
-- The refusals the other suites prove only as the allowed role:
--   - payments: the payer, their school's owner and staff read a row; no
--     other learner, no other owner, no branch admin;
--   - learner subscriptions: each learner reads only their own; school
--     subscriptions only the school's owner and staff;
--   - a school's book (trial balance, monthly, accounts, settlements): its
--     owner and staff only; DriveRush's own periods and revenue schedules
--     staff only;
--   - the books are reopened by su only, never by staff;
--   - promotions, their places and advertisers are written by staff only;
--   - a student's invite is withdrawn or emailed again by the school's own
--     people, never by DriveRush staff (owner, 2026-11-28);
--   - a staff role counts only on a password or Google session: an emailed
--     code session carries no staff role (custom_access_token_hook).
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(57);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);
grant select on w to authenticated;

-- ── Payments ───────────────────────────────────────────────────────────
-- A school pass through school A (learner_a1) and DriveRush's own pass
-- (learner_free), as the payment flow writes them.
create temp table pay as
with a as (
  insert into public.payments (payer_user_id, school_id, amount_kes, driverush_share_kes,
                               school_share_kes, provider, provider_ref, status, settled_at)
  values (pg_temp.w('learner_a1')::uuid, pg_temp.w('school_a')::uuid, 700, 300, 400,
          'paystack', 'dr_gap_school_a', 'succeeded', now())
  returning id
), own as (
  insert into public.payments (payer_user_id, amount_kes, driverush_share_kes, provider,
                               provider_ref, status, settled_at)
  values (pg_temp.w('learner_free')::uuid, 1200, 1200, 'paystack', 'dr_gap_own', 'succeeded', now())
  returning id
)
select (select id from a) as school_pay, (select id from own) as own_pay;
grant select on pay to authenticated;

create function pg_temp.sees(p_who text, p_column text) returns text language sql as $$
  select tests.value_as(pg_temp.w(p_who),
    format('select count(*) from public.payments where id = (select %I from pay)', p_column))
$$;

select is(pg_temp.sees('learner_a1', 'school_pay'), '1', 'payments: the payer reads their payment');
select is(pg_temp.sees('owner_a', 'school_pay'), '1', '...the owner of the school it went through reads it');
select is(pg_temp.sees('staff', 'school_pay'), '1', '...staff read it');
select is(pg_temp.sees('learner_a2', 'school_pay'), '0', '...another learner of the same school does not');
select is(pg_temp.sees('owner_b', 'school_pay'), '0', '...another school''s owner does not');
select is(pg_temp.sees('admin_a1', 'school_pay'), '0', '...the school''s own branch admin does not (earnings only)');
select is(pg_temp.sees('learner_a1', 'own_pay'), '0', '...one learner never reads another''s own pass');
select is(pg_temp.sees('owner_a', 'own_pay'), '0', '...no school owner reads DriveRush''s own pass');
select is(pg_temp.sees('staff', 'own_pay'), '1', '...staff read DriveRush''s own pass');

-- ── Subscriptions ──────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('learner_a2'),
  format($$select count(*) from public.learner_subscriptions where user_id = %L$$, pg_temp.w('learner_a1'))),
  '0', 'learner subscriptions: another learner reads none of them');
select is(tests.value_as(pg_temp.w('learner_a1'),
  format($$select count(*) from public.learner_subscriptions where user_id = %L$$, pg_temp.w('learner_a1'))),
  '1', '...the learner reads their own');
select is(tests.value_as(pg_temp.w('admin_a1'),
  format($$select count(*) from public.learner_subscriptions where user_id = %L$$, pg_temp.w('learner_a1'))),
  '0', '...their school''s branch admin reads none');

insert into public.school_subscriptions (school_id, plan_id, ends_at)
select pg_temp.w('school_a')::uuid, p.id, now() + interval '30 days'
  from public.plans as p order by p.code limit 1;
select is(tests.value_as(pg_temp.w('owner_b'),
  format($$select count(*) from public.school_subscriptions where school_id = %L$$, pg_temp.w('school_a'))),
  '0', 'school subscriptions: another school''s owner reads none');
select is(tests.value_as(pg_temp.w('admin_a1'),
  format($$select count(*) from public.school_subscriptions where school_id = %L$$, pg_temp.w('school_a'))),
  '0', '...the school''s branch admin reads none');
select is(tests.value_as(pg_temp.w('owner_a'),
  format($$select count(*) from public.school_subscriptions where school_id = %L$$, pg_temp.w('school_a'))),
  '1', '...the school''s owner reads it');

-- ── A school's book ────────────────────────────────────────────────────
create temp table book as select private.ledger_school_book(pg_temp.w('school_a')::uuid) as id;
grant select on book to authenticated;
create function pg_temp.reads_book(p_who text, p_sql text) returns text language sql as $$
  select tests.value_as(pg_temp.w(p_who), p_sql)
$$;

select is(pg_temp.reads_book('owner_a',
  $$select (count(*) > 0)::text from public.ledger_trial_balance((select id from book), current_date)$$),
  'true', 'the trial balance: the school''s owner reads their book');
select is(pg_temp.reads_book('staff',
  $$select (count(*) > 0)::text from public.ledger_trial_balance((select id from book), current_date)$$),
  'true', '...staff read it');
select is(pg_temp.reads_book('owner_b',
  $$select count(*) from public.ledger_trial_balance((select id from book), current_date)$$),
  '0', '...another school''s owner reads nothing of it');
select is(pg_temp.reads_book('admin_a1',
  $$select count(*) from public.ledger_trial_balance((select id from book), current_date)$$),
  '0', '...the school''s branch admin reads nothing of it (no money)');
select is(pg_temp.reads_book('learner_a1',
  $$select count(*) from public.ledger_trial_balance((select id from book), current_date)$$),
  '0', '...a learner reads nothing of it');
select is(pg_temp.reads_book('owner_b',
  $$select count(*) from public.ledger_monthly((select id from book), current_date - 365, current_date)$$),
  '0', 'the monthly book: another school''s owner reads nothing of it');
select is(pg_temp.reads_book('admin_a1',
  $$select count(*) from public.ledger_monthly((select id from book), current_date - 365, current_date)$$),
  '0', '...nor the branch admin');
select is(pg_temp.reads_book('owner_b',
  $$select count(*) from public.ledger_accounts where book_id = (select id from book)$$),
  '0', 'the book''s accounts: another school''s owner reads none');
select is(pg_temp.reads_book('admin_a1',
  $$select count(*) from public.ledger_books where id = (select id from book)$$),
  '0', 'the book itself: the branch admin reads nothing');
select is(pg_temp.reads_book('owner_a',
  $$select count(*) from public.ledger_periods$$),
  '0', 'DriveRush''s closed months: no school owner reads them');
select is(pg_temp.reads_book('owner_a',
  $$select count(*) from public.revenue_schedules$$),
  '0', 'DriveRush''s revenue schedules: no school owner reads them');
select is(pg_temp.reads_book('learner_a1',
  $$select count(*) from public.paystack_settlements$$),
  '0', 'Paystack''s settlements: no learner reads them');

-- ── Reopening the books ────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('staff'),
  $$select public.admin_reopen_period(date_trunc('month', current_date)::date - 31, 'a staff try')$$),
  '42501', 'reopening a month: staff are refused (su only)');
select is(tests.sqlstate_as(pg_temp.w('owner_a'),
  $$select public.admin_reopen_period(date_trunc('month', current_date)::date - 31, 'an owner try')$$),
  '42501', '...a school owner is refused');

-- ── Promotions ─────────────────────────────────────────────────────────
create temp table promo (id uuid, advertiser_id uuid);
with adv as (
  insert into public.advertisers (name, kind) values ('Gap Test Tyres', 'company') returning id
), made as (
  insert into public.promos (advertiser_id, kind, slug, title)
  select id, 'ad', 'gap-test-' || nextval('tests.persona_seq'), 'Gap test ad' from adv
  returning id, advertiser_id
)
insert into promo select id, advertiser_id from made;
grant select on promo to authenticated;

select is(tests.value_as(pg_temp.w('owner_a'),
  $$with u as (update public.promos set title = 'Taken over' where id = (select id from promo) returning 1)
    select count(*) from u$$),
  '0', 'promotions: a school owner changes none');
select is(tests.value_as(pg_temp.w('learner_free'),
  $$with u as (update public.promos set active = true where id = (select id from promo) returning 1)
    select count(*) from u$$),
  '0', '...a learner switches none on');
select is(tests.value_as(pg_temp.w('owner_a'),
  $$with d as (delete from public.promos where id = (select id from promo) returning 1)
    select count(*) from d$$),
  '0', '...a school owner deletes none');
select isnt(tests.sqlstate_as(pg_temp.w('owner_a'),
  $$insert into public.promo_placements (promo_id, slot) values ((select id from promo), 'billboard')$$),
  'ok', 'a promotion''s places: a school owner adds none');
select is(tests.value_as(pg_temp.w('learner_free'),
  $$with u as (update public.advertisers set name = 'Not yours' where id = (select advertiser_id from promo) returning 1)
    select count(*) from u$$),
  '0', 'advertisers: a learner changes none');
select is(tests.value_as(pg_temp.w('staff'),
  $$with u as (update public.promos set title = 'Staff edit' where id = (select id from promo) returning 1)
    select count(*) from u$$),
  '1', '...staff change a promotion');

-- ── A student's invite ─────────────────────────────────────────────────
create temp table inv as select tests.run_as(pg_temp.w('owner_a'),
  format($$select public.school_add_student(%L, 'gap-invite@x.test')$$, pg_temp.w('a1')))::uuid as id;
grant select on inv to authenticated;

select is(tests.sqlstate_as(pg_temp.w('staff'),
  $$select public.school_cancel_student_invite((select id from inv))$$),
  '42501', 'a student''s invite: staff never withdraw it');
select is(tests.sqlstate_as(pg_temp.w('staff'),
  $$select * from public.school_resend_student_invite((select id from inv))$$),
  '42501', '...nor email it again');
select is(tests.sqlstate_as(pg_temp.w('owner_b'),
  $$select public.school_cancel_student_invite((select id from inv))$$),
  '42501', '...nor does another school''s owner');
select is(tests.sqlstate_as(pg_temp.w('admin_a2'),
  $$select public.school_cancel_student_invite((select id from inv))$$),
  'ok', '...the school''s own admin, of any branch, does');

-- ── Refunds: the database decides, su read live ─────────────────────────
select is(tests.sqlstate_as(pg_temp.w('staff'),
  $$select public.admin_refund_reference((select own_pay from pay))$$),
  '42501', 'a refund''s reference: staff are refused (su only)');
select is(tests.sqlstate_as(pg_temp.w('owner_a'),
  $$select public.admin_refund_reference((select school_pay from pay))$$),
  '42501', '...a school owner is refused, even for their own school''s pass');
select is(tests.value_as(pg_temp.w('su'),
  $$select public.admin_refund_reference((select own_pay from pay))$$),
  'dr_gap_own', '...su gets Paystack''s reference for DriveRush''s own pass');
select is(tests.sqlstate_as(pg_temp.w('su'),
  $$select public.admin_refund_reference((select school_pay from pay))$$),
  'P0001', '...but never for a pass bought through a school');
create temp table su2 as select tests.make_persona('su_revoked', 'driverush_su')::text as id;
select is(tests.value_as((select id from su2),
  $$select public.admin_refund_reference((select own_pay from pay))$$),
  'dr_gap_own', '...a second su is asked the same');
delete from public.user_roles where user_id = (select id from su2)::uuid;
select is(tests.sqlstate_as((select id from su2),
  $$select public.admin_refund_reference((select own_pay from pay))$$),
  '42501', '...and once their role is taken away, refused at once');

-- ── A school's bank: only its owner, even through the service role ────
select is(tests.sqlstate_as('service',
  format($$select public.school_request_bank(%L, %L, 'ACCT_gap_x', 'Equity ••0000', 'Someone Else Ltd')$$,
         pg_temp.w('school_a'), pg_temp.w('admin_a1'))),
  '42501', 'a school''s bank: recorded for its owner only, not its branch admin');
select is(tests.sqlstate_as('service',
  format($$select public.school_request_bank(%L, %L, 'ACCT_gap_y', 'Equity ••0000', 'Someone Else Ltd')$$,
         pg_temp.w('school_a'), pg_temp.w('owner_b'))),
  '42501', '...nor another school''s owner');
select is(tests.sqlstate_as('service',
  format($$select public.school_request_bank(%L, %L, 'ACCT_gap_z', 'Equity ••0000', 'School A Ltd')$$,
         pg_temp.w('school_a'), pg_temp.w('owner_a'))),
  'ok', '...its owner''s is recorded');

-- ── Staff on an emailed-code session ───────────────────────────────────
select is(tests.claims_for(pg_temp.w('su')::uuid, 'password') ->> 'user_role', 'driverush_su',
  'a staff role: su on a password session is su');
select is(tests.claims_for(pg_temp.w('su')::uuid, 'oauth') ->> 'user_role', 'driverush_su',
  '...and on a Google session');
select isnt(tests.claims_for(pg_temp.w('su')::uuid, 'otp') ->> 'user_role', 'driverush_su',
  '...but not on an emailed-code session');

-- ── Two-step sign-in (owner, 2026-12-06) ───────────────────────────────
select is(tests.claims_for(pg_temp.w('su')::uuid, 'password', 'aal1') ->> 'user_role', 'user',
  'staff on a password session before their authenticator code are a plain user');
select is(tests.claims_for(pg_temp.w('su')::uuid, 'oauth', 'aal1') ->> 'user_role', 'user',
  '...as on a Google session before it');
select is(tests.claims_for(pg_temp.w('su')::uuid, 'otp', 'aal2') ->> 'user_role', 'user',
  '...and an emailed code is never a first step, even with a second');
select is(tests.value_as('aal1:' || pg_temp.w('su'), 'select private.is_staff()::text'), 'false',
  'the database does not count su as staff before the code');
select is(tests.value_as(pg_temp.w('su'), 'select private.is_staff()::text'), 'true',
  '...and does after it');
select is(tests.sqlstate_as('aal1:' || pg_temp.w('su'),
  $$select public.admin_set_plan_price('learner_pass', 1000)$$),
  '42501', 'a price change is refused before the code');

select * from finish();
rollback;
