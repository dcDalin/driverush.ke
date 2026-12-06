-- ===================================================
-- pgTAP: joining a school by yourself (owner, 2026-12-05)
-- ===================================================
-- A learner the school did not bring pays a KES 200 self-enrolment fee on
-- top of the school's price, on every pass, until the school enrols them as
-- its own. DriveRush keeps 194 of it and leaves 6 with the school for
-- Paystack's fee, so the school's share is untouched. The fee is earned at
-- the sale; the deal's cut over the pass's days. The school search finds
-- only schools that take payments.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(72);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.email(p_user text) returns text language sql as $$
  select email::text from auth.users where id = p_user::uuid
$$;
create function pg_temp.checkout(p_user text, p_code text, p_branch text default null)
returns text language sql as $$
  select tests.run_as(p_user, format('select reference from public.start_pass_checkout(%L, %L, %L)',
    'school_pass', p_code, p_branch))
$$;
create function pg_temp.pay(p_ref text) returns public.payments
  language sql as $$ select * from public.payments where provider_ref = p_ref $$;
create function pg_temp.settle(p_ref text, p_fee numeric) returns text language sql as $$
  select tests.run_as('service', format('select public.settle_payment(%L, %s, %s, ''{}'')',
    p_ref, (pg_temp.pay(p_ref)).amount_kes, p_fee))
$$;
create function pg_temp.line(p_book uuid, p_ref text, p_code text, p_side text) returns numeric
  language sql as $$
  select coalesce(sum(case when p_side = 'debit' then l.debit_kes else l.credit_kes end), 0)
    from public.journal_lines as l
    join public.ledger_accounts as a on a.id = l.account_id
   where l.book_id = p_book and a.code = p_code and l.payment_id = (pg_temp.pay(p_ref)).id
$$;
create function pg_temp.balanced(p_book uuid) returns boolean language sql as $$
  select sum(debit_kes) = sum(credit_kes) from public.journal_lines where book_id = p_book
$$;
create function pg_temp.fee_by_code(p_user text) returns integer language sql as $$
  select tests.run_as(p_user, $q$select self_enrol_fee_kes from public.pass_school_by_code('SELFA')$q$)::integer
$$;

insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
  (pg_temp.w('school_a')::uuid, 'SELFA', 700, 'ACCT_self_a', 'Equity ••4321');
select tests.make_ready(pg_temp.w('school_a')::uuid);
update public.school_branches set town = 'Thika' where id = pg_temp.w('a1')::uuid;

-- ── The search ──────────────────────────────────────────────────────────
select is(tests.run_as(pg_temp.w('learner_free'), $$select code from public.pass_school_search('self')$$),
  'SELFA', 'a learner finds a paying school by the start of its code');
select is(tests.run_as(pg_temp.w('learner_free'), $$select code from public.pass_school_search('school a')$$),
  'SELFA', 'and by its name');
select is(tests.run_as(pg_temp.w('learner_free'), $$select towns::text from public.pass_school_search('selfa')$$),
  '{Thika}', 'with the towns of its open branches');
select ok(tests.run_as(pg_temp.w('learner_free'), $$select logo from public.pass_school_search('selfa')$$)
          like '%/logo/%', 'and its logo');
select ok(tests.run_as(pg_temp.w('learner_free'), $$select count(*) from public.pass_school_search('')$$)::int
          between 1 and 8, 'nothing typed lists paying schools, at most 8');
select ok(tests.run_as(pg_temp.w('learner_free'), $$select bool_or(code = 'SELFA') from public.pass_school_search('s')$$)::boolean,
  'one letter already searches');
select is(tests.run_as(pg_temp.w('learner_free'), $$select count(*) from public.pass_school_search('%%')$$),
  '0', 'a wildcard is only itself');
select is(tests.run_as(pg_temp.w('learner_free'), $$select count(*) from public.pass_school_search('test school b')$$),
  '0', 'a school that takes no payments is not found');
select is(tests.sqlstate_as('anon', $$select count(*) from public.pass_school_search('self')$$),
  '42501', 'a guest cannot search');

-- ── Who pays the fee ────────────────────────────────────────────────────
select is(pg_temp.fee_by_code(pg_temp.w('learner_free')), 200, 'a learner with no link pays the fee');
select is(pg_temp.fee_by_code(pg_temp.w('learner_a1')), 0, 'a student the school enrolled does not');

-- ── A first join by the code ────────────────────────────────────────────
create temp table refs (k text primary key, ref text);
insert into refs values ('join', pg_temp.checkout(pg_temp.w('learner_free'), 'SELFA', pg_temp.w('a1')));
create function pg_temp.r(k text) returns text language sql as $$ select ref from refs where refs.k = r.k $$;

select is((pg_temp.pay(pg_temp.r('join'))).amount_kes, 900, 'the learner pays the price plus KES 200');
select is((pg_temp.pay(pg_temp.r('join'))).self_enrol_fee_kes, 200, 'the fee is on the payment');
select is((pg_temp.pay(pg_temp.r('join'))).self_enrol_cover_kes, 6, 'with the 6 left for Paystack''s fee');
select is((pg_temp.pay(pg_temp.r('join'))).driverush_share_kes, 369, 'DriveRush gets the deal''s 25% (KES 175) and 194 of the fee');
select is((pg_temp.pay(pg_temp.r('join'))).school_share_kes, 531, 'the school its 525 and the 6');

select isnt(pg_temp.settle(pg_temp.r('join'), 13.50), null, 'it settles (Paystack''s fee 13.50)');
create temp table link as
  select * from public.school_student_links
   where school_id = pg_temp.w('school_a')::uuid and user_id = pg_temp.w('learner_free')::uuid;
select is((select source::text from link), 'school_code', 'they joined by themselves');
select is((pg_temp.pay(pg_temp.r('join'))).branch_picked, true, 'the payment says they picked their branch');
select is((select branch_id::text || '/' || branch_choice::text from link), pg_temp.w('a1') || '/picked',
  'the link keeps the branch they picked, and that they picked it');
select is((select detail ->> 'branch_choice' from public.school_audit_events
            where student_link_id = (select id from link) and action = 'learner_joined'),
  'picked', 'the audit trail records that they picked it');
select is((select params ? 'assigned' from public.notifications
            where recipient_id = pg_temp.w('owner_a')::uuid and kind = 'learner_self_joined'
              and student_link_id = (select id from link)),
  false, 'the owner is not told to move a learner who picked');
select is((select (detail ->> 'self_enrol_fee_kes')::int from public.school_audit_events
            where student_link_id = (select id from link) and action = 'learner_joined'),
  200, 'the audit trail records the fee');
select is((select (params ->> 'fee')::int from public.notifications
            where recipient_id = pg_temp.w('owner_a')::uuid and kind = 'learner_self_joined'
              and student_link_id = (select id from link)),
  200, 'the owner hears they joined on their own, with the fee');
select is((select params ->> 'price' || '+' || (params ->> 'fee') from public.notifications
            where recipient_id = pg_temp.w('learner_free')::uuid and kind = 'pass_started'),
  '700+200', 'the learner''s receipt says the price and the fee');

-- ── The books ───────────────────────────────────────────────────────────
create temp table b as select private.ledger_platform_book() as dr, private.ledger_school_book(pg_temp.w('school_a')::uuid) as sa;
select is(pg_temp.line((select dr from b), pg_temp.r('join'), '1020', 'debit'), 369.00, 'DriveRush: 369 at Paystack');
select is(pg_temp.line((select dr from b), pg_temp.r('join'), '5010', 'debit'), 6.00, 'the 6 left for Paystack''s fee is our cost');
select is(pg_temp.line((select dr from b), pg_temp.r('join'), '2010', 'credit'), 175.00, 'the deal''s 175 is unearned');
select is(pg_temp.line((select dr from b), pg_temp.r('join'), '4030', 'credit'), 200.00, 'the self-enrolment fee is earned now');
select is(pg_temp.line((select sa from b), pg_temp.r('join'), '4010', 'credit'), 700.00, 'the school''s sale is its price, not the fee');
select is(pg_temp.line((select sa from b), pg_temp.r('join'), '4020', 'credit'), 6.00, 'with the 6 DriveRush covered');
select is(pg_temp.line((select sa from b), pg_temp.r('join'), '5010', 'debit'), 175.00, 'DriveRush''s fee is the deal');
select is(pg_temp.line((select sa from b), pg_temp.r('join'), '1020', 'debit'), 517.50, 'and 517.50 due to the school');
select ok(pg_temp.balanced((select dr from b)), 'DriveRush''s book balances');
select ok(pg_temp.balanced((select sa from b)), 'the school''s book balances');
select is((select amount_kes from public.revenue_schedules where payment_id = (pg_temp.pay(pg_temp.r('join'))).id),
  175.00, 'only the deal''s cut is earned over the pass''s days');

select is(tests.run_as(pg_temp.w('owner_a'), format(
  $$select price_kes || '/' || driverush_share_kes || '/' || fee_kes || '/' || net_kes || '/' || self_enrol_fee_kes
      from public.school_earnings(%L) where payment_id = %L$$,
  pg_temp.w('school_a'), (pg_temp.pay(pg_temp.r('join'))).id)),
  '700/175/7.50/517.50/200', 'the owner sees their price, the deal, Paystack''s fee less the 6, and the fee apart');
select is(tests.run_as(pg_temp.w('staff'), $$select self_enrol_kes from public.admin_payment_totals() order by month desc limit 1$$),
  (select sum(self_enrol_fee_kes)::text from public.payments
    where status = 'succeeded'
      and date_trunc('month', settled_at at time zone 'Africa/Nairobi')
          = date_trunc('month', now() at time zone 'Africa/Nairobi')),
  'staff see the month''s self-enrolment fees');

-- ── Renewing: the fee again ─────────────────────────────────────────────
select is(pg_temp.fee_by_code(pg_temp.w('learner_free')), 200, 'a self-joined learner pays the fee again');
select is(tests.run_as(pg_temp.w('learner_free'), $$select self_enrol_fee_kes from public.my_pass_offers()$$),
  '200', 'and their renewal offer says so');
-- One pass at a time per track (owner, 2026-12-06): they renew once it ends.
update public.learner_subscriptions set starts_at = now() - interval '2 months', ends_at = now() - interval '1 day'
 where user_id = pg_temp.w('learner_free')::uuid
   and track_id in (select id from public.learner_tracks where school_id = pg_temp.w('school_a')::uuid);
insert into refs values ('renew', pg_temp.checkout(pg_temp.w('learner_free'), 'SELFA'));
select is((pg_temp.pay(pg_temp.r('renew'))).amount_kes, 900, 'the renewal is the price plus the fee');

-- ── The school enrols them as its own ───────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format('select public.school_enrol_self_joined(%L)', (select id from link))),
  '42501', 'the learner cannot waive their own fee');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select public.school_enrol_self_joined(%L)', (select id from link))),
  '42501', 'nor can DriveRush staff');
-- The school's admin enrols them (sqlstate_as rolls its call back).
select tests.run_as(pg_temp.w('admin_a1'), format('select public.school_enrol_self_joined(%L)', (select id from link)));
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select public.school_enrol_self_joined(%L)', (select id from link))),
  'P0001', 'once only');
select is((select source::text || '/' || (school_enrolled_by = pg_temp.w('admin_a1')::uuid)::text
             from public.school_student_links where id = (select id from link)),
  'school_code/true', 'how they came is kept, with who enrolled them');
select is(tests.run_as(pg_temp.w('owner_a'), format(
  $$select (public.school_student_detail(%L, %L) -> 'student' ->> 'school_enrolled_at') is not null$$,
  pg_temp.w('school_a'), (select id from link))), 'true', 'the student page shows it');
select is((select count(*)::int from public.notifications
            where recipient_id = pg_temp.w('learner_free')::uuid and kind = 'enrolled_by_school'),
  1, 'the learner is told');
select is(pg_temp.fee_by_code(pg_temp.w('learner_free')), 0, 'no fee from their next pass');
insert into refs values ('after', pg_temp.checkout(pg_temp.w('learner_free'), 'SELFA'));
select is((pg_temp.pay(pg_temp.r('after'))).amount_kes, 700, 'they pay the school''s price');
select is((pg_temp.pay(pg_temp.r('after'))).driverush_share_kes, 175, 'DriveRush keeps the deal only');

-- ── An invite (even a lapsed one) means the school brought them ─────────
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_add_student(%L, %L)',
  pg_temp.w('a1'), pg_temp.email(pg_temp.w('learner_b'))));
select is(pg_temp.fee_by_code(pg_temp.w('learner_b')), 0, 'a learner the school invited pays no fee by the code');
update public.school_student_links set expires_at = now() - interval '1 day'
 where school_id = pg_temp.w('school_a')::uuid and email = pg_temp.email(pg_temp.w('learner_b'))::extensions.citext;
select is(pg_temp.fee_by_code(pg_temp.w('learner_b')), 0, 'nor with the invite lapsed (paying takes it up)');

-- ── Released, then back by the code ─────────────────────────────────────
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_release_student(%L)', pg_temp.w('link_a2')));
select is(pg_temp.fee_by_code(pg_temp.w('learner_a2')), 200, 'a released learner coming back by the code pays the fee');

-- ── The floor is the school's price alone ───────────────────────────────
update public.school_payment_settings set price_kes = 350 where school_id = pg_temp.w('school_a')::uuid;
update public.learner_subscriptions set starts_at = now() - interval '2 months', ends_at = now() - interval '1 day'
 where user_id = pg_temp.w('learner_a2')::uuid
   and track_id in (select id from public.learner_tracks where school_id = pg_temp.w('school_a')::uuid);
insert into refs values ('floor', pg_temp.checkout(pg_temp.w('learner_a2'), 'SELFA', pg_temp.w('a1')));
select is((pg_temp.pay(pg_temp.r('floor'))).amount_kes, 550, 'a price at the floor sells, the fee on top');

-- ── No branch picked (owner, 2026-12-05: the branch is optional) ────────
-- School A has two open branches, made in the same moment: the first is
-- the oldest, then by name (Branch A1).
create temp table nopick as select tests.make_persona('nopick') as id;
insert into refs values ('nopick', pg_temp.checkout((select id::text from nopick), 'SELFA'));
select is((pg_temp.pay(pg_temp.r('nopick'))).branch_id::text, pg_temp.w('a1'),
  'a learner who leaves the branch is put in the school''s first open branch');
select is((pg_temp.pay(pg_temp.r('nopick'))).branch_picked, false, 'and the payment says they did not pick it');
select is((pg_temp.pay(pg_temp.r('nopick'))).self_enrol_fee_kes, 200, 'the fee is the same either way');
-- Paystack's page for that try, as the server keeps it.
update public.payments set checkout_url = 'https://checkout.paystack.com/nopick'
 where provider_ref = pg_temp.r('nopick');
select isnt(pg_temp.checkout((select id::text from nopick), 'SELFA', pg_temp.w('a1')), pg_temp.r('nopick'),
  'picking that branch afterwards is a new try, not the unpicked one');
select is(pg_temp.checkout((select id::text from nopick), 'SELFA'), pg_temp.r('nopick'),
  'leaving it again answers the unpicked try');
update public.school_branches set is_active = false where id = pg_temp.w('a1')::uuid;
select is((pg_temp.pay(pg_temp.checkout((select id::text from nopick), 'SELFA'))).branch_id::text, pg_temp.w('a2'),
  'a closed branch is never the first: the next open one is');
update public.school_branches set is_active = true where id = pg_temp.w('a1')::uuid;

select isnt(pg_temp.settle(pg_temp.r('nopick'), 6), null, 'it settles');
create temp table nolink as
  select * from public.school_student_links
   where school_id = pg_temp.w('school_a')::uuid and user_id = (select id from nopick);
select is((select branch_id::text || '/' || source::text || '/' || branch_choice::text from nolink),
  pg_temp.w('a1') || '/school_code/assigned', 'they join the first branch, assigned, not picked');
select is((select detail ->> 'branch_choice' from public.school_audit_events
            where student_link_id = (select id from nolink) and action = 'learner_joined'),
  'assigned', 'the audit trail records it');
select is((select (params ->> 'assigned')::boolean from public.notifications
            where recipient_id = pg_temp.w('owner_a')::uuid and kind = 'learner_self_joined'
              and student_link_id = (select id from nolink)),
  true, 'the owner hears they did not pick a branch');
select is(tests.run_as(pg_temp.w('admin_a1'), format(
  $$select branch_choice::text from public.school_roster(%L, p_filter => 'self_joined') where link_id = %L$$,
  pg_temp.w('school_a'), (select id from nolink))),
  'assigned', 'an admin''s roster shows it');
select is(tests.run_as(pg_temp.w('admin_a1'), format(
  $$select public.school_student_detail(%L, %L) -> 'student' ->> 'branch_choice'$$,
  pg_temp.w('school_a'), (select id from nolink))),
  'assigned', 'and so does the student''s page');
select is(tests.run_as(pg_temp.w('admin_a1'), format(
  $$select branch_choice::text from public.school_student_links where id = %L$$, (select id from nolink))),
  'assigned', 'the dashboard reads it from the link');

-- The school moves them: the school chose, so no pick is shown any more.
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_move_student_branch(%L, %L)',
  (select id from nolink), pg_temp.w('a2')));
select is((select branch_id::text || '/' || coalesce(branch_choice::text, 'none')
             from public.school_student_links where id = (select id from nolink)),
  pg_temp.w('a2') || '/none', 'moving them clears the choice: the school placed them');
select is((select source::text from public.school_student_links where id = (select id from nolink)),
  'school_code', 'how they came is kept');

-- Only a self-joined link has a choice.
select throws_ok(format($$update public.school_student_links set branch_choice = 'picked' where id = %L$$,
                        pg_temp.w('link_a1')),
  '23514', null, 'a learner the school brought never has a branch choice');

-- ── A dispute takes the fee back off ────────────────────────────────────
select tests.run_as('service', format($$select private.refund_payment(%L, '{}')$$, pg_temp.r('join')));
select is(pg_temp.line((select dr from b), pg_temp.r('join'), '4090', 'debit'), 194.00,
  'the fee DriveRush kept comes back off as a refund');
select ok(pg_temp.balanced((select dr from b)), 'and the book still balances');

select * from finish();
rollback;
