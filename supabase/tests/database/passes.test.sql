-- ===================================================
-- pgTAP: passes, tracks, school prices and earnings (owner, 2026-11-25/30)
-- ===================================================
-- A learner starts a payment (the amounts are worked out in the database),
-- the payment flow settles it once onto a track: their own track for their
-- own pass, a school's track for its pass (made as a copy of where they
-- were). Passes on different tracks run in parallel; on the same track they
-- follow back to back. Paying a school is how a learner joins it. A refund
-- stops the pass, and a school's team sees its earnings by branch. now() is
-- fixed inside the transaction, so dates compare exactly.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(55);

create temp table w as select tests.make_world() as j;
-- The plain split: the learners here pay by code, so the self-enrolment fee
-- (owner, 2026-12-05) is switched off for this file; self_enrolment.test.sql
-- covers it.
update public.plans set limits = limits - 'self_enrol_fee_kes' where code = 'school_pass';
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

-- Starts a payment as the learner and keeps it; returns our reference.
create function pg_temp.checkout(p_user text, p_plan text, p_code text default null, p_branch text default null, p_link text default null)
returns text language sql as $$
  select tests.run_as(p_user, format('select reference from public.start_pass_checkout(%L, %L, %L, %L)',
    p_plan, p_code, p_branch, p_link))
$$;
create function pg_temp.pay(p_ref text) returns public.payments
  language sql as $$ select * from public.payments where provider_ref = p_ref $$;
create function pg_temp.settle(p_ref text) returns text language sql as $$
  select tests.run_as('service', format('select public.settle_payment(%L, %s, 10.5, ''{}'')',
    p_ref, (pg_temp.pay(p_ref)).amount_kes))
$$;
create function pg_temp.sub(p_ref text) returns public.learner_subscriptions
  language sql as $$ select s.* from public.learner_subscriptions as s
                      join public.payments as p on p.id = s.payment_id where p.provider_ref = p_ref $$;
create function pg_temp.ent(p_user text, p_col text) returns text
  language sql as $$ select tests.value_as(p_user, format('select %I::text from public.my_entitlement()', p_col)) $$;
create function pg_temp.email(p_user text) returns text
  language sql as $$ select email::text from auth.users where id = p_user::uuid $$;

-- School A takes passes (KES 700) and is public; school B's payments are not set up yet.
insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label) values
  (pg_temp.w('school_a')::uuid, 'PASSA', 700, 'ACCT_pass_a', 'Equity ••4321'),
  (pg_temp.w('school_b')::uuid, 'PASSB', 600, null, null);
select tests.make_ready(pg_temp.w('school_a')::uuid);

-- ── A school's offer, from its code ────────────────────────────────────
select is(tests.value_as(pg_temp.w('learner_free'), $$select school_name from public.pass_school_by_code(' passa ')$$),
  'Test School A', 'a code finds its school, whatever the case and spaces');
select is(tests.value_as(pg_temp.w('learner_free'), $$select jsonb_array_length(branches) from public.pass_school_by_code('PASSA')$$),
  '2', 'with its active branches to choose from');
select is(tests.value_as(pg_temp.w('learner_free'), $$select count(*) from public.pass_school_by_code('PASSB')$$),
  '0', 'a school whose payments are not set up has no offer');

-- ── Starting a payment ─────────────────────────────────────────────────
create temp table refs (k text primary key, ref text);
insert into refs values ('public', pg_temp.checkout(pg_temp.w('learner_free'), 'learner_pass'));
-- Two more own passes started before the first is paid (two tabs): one for
-- the wrong amount, one paid after the first (a race).
insert into refs values ('short', pg_temp.checkout(pg_temp.w('learner_free'), 'learner_pass'));
insert into refs values ('race', pg_temp.checkout(pg_temp.w('learner_free'), 'learner_pass'));
create function pg_temp.r(k text) returns text language sql as $$ select ref from refs where refs.k = r.k $$;

select is((pg_temp.pay(pg_temp.r('public'))).amount_kes, 1200, 'a public pass is KES 1,200');
select is((pg_temp.pay(pg_temp.r('public'))).driverush_share_kes, 1200, 'all of it to DriveRush');
select is((pg_temp.pay(pg_temp.r('public'))).status, 'pending'::public.payment_status, 'pending until Paystack says so');
select ok(pg_temp.r('public') ~ '^dr_[0-9a-f]{32}$', 'with our own reference for Paystack');

insert into refs values ('school_b_to_a', pg_temp.checkout(pg_temp.w('learner_b'), 'school_pass', 'PASSA', pg_temp.w('a2')));
select is((pg_temp.pay(pg_temp.r('school_b_to_a'))).amount_kes, 700, 'a school pass is the school''s price');
select is((pg_temp.pay(pg_temp.r('school_b_to_a'))).school_share_kes, 420, 'the school keeps the price less DriveRush''s 40% (the default deal: KES 280 of 700)');
select is((pg_temp.pay(pg_temp.r('school_b_to_a'))).branch_id::text, pg_temp.w('a2'), 'for the branch the learner chose');

-- A school invites learner_free; the invite's checkout pays that school.
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), pg_temp.email(pg_temp.w('learner_free'))));
create temp table inv as select id from public.school_student_links
 where email = pg_temp.email(pg_temp.w('learner_free'))::extensions.citext and status = 'pending';
insert into refs values ('invite', pg_temp.checkout(pg_temp.w('learner_free'), 'school_pass', null, null, (select id::text from inv)));
select is((pg_temp.pay(pg_temp.r('invite'))).school_id::text, pg_temp.w('school_a'), 'an invite''s checkout pays its school');
select is((pg_temp.pay(pg_temp.r('invite'))).branch_id::text, pg_temp.w('a1'), 'for the invite''s branch');

select is(tests.sqlstate_as(pg_temp.w('learner_a2'), format($$select * from public.start_pass_checkout('school_pass', null, null, %L)$$, (select id from inv))),
  'P0001', 'nobody pays on someone else''s invite (bad_invite)');
select is(tests.sqlstate_as(pg_temp.w('learner_b'), $$select * from public.start_pass_checkout('school_pass')$$),
  'P0001', 'a school pass names its school: an invite or a code (bad_code)');
select is(tests.sqlstate_as(pg_temp.w('learner_b'), $$select * from public.start_pass_checkout('school_pass', 'PASSA')$$),
  'ok', 'a school with two branches takes a learner who did not pick one (the branch is optional; self_enrolment.test.sql)');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select * from public.start_pass_checkout('school_pass', 'NOPE')$$),
  'P0001', 'a wrong code is refused (bad_code)');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select * from public.start_pass_checkout('school_pass', 'PASSB')$$),
  'P0001', 'so is a school that cannot take payments yet');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format($$select * from public.start_pass_checkout('school_pass', 'PASSA', %L)$$, pg_temp.w('b1'))),
  'P0001', 'and a branch of another school (branch_inactive)');
select is(tests.sqlstate_as(pg_temp.w('learner_a2'), $$select * from public.start_pass_checkout('learner_extension')$$),
  'P0001', 'the 30-day extension is no longer sold (unknown_plan; owner, 2026-12-06)');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select * from public.start_pass_checkout('school_standard')$$),
  'P0001', 'only the passes on sale can be bought (unknown_plan)');

-- ── Settling onto the own track ────────────────────────────────────────
select isnt(pg_temp.settle(pg_temp.r('public')), '', 'the payment flow settles a verified payment');
select is((pg_temp.sub(pg_temp.r('public'))).ends_at, (pg_temp.sub(pg_temp.r('public'))).starts_at + interval '1 month',
  'a pass runs a calendar month (owner, 2026-12-06)');
select is((pg_temp.sub(pg_temp.r('public'))).track_id, private.ensure_own_track(pg_temp.w('learner_free')::uuid),
  'on the learner''s own track');
select is(pg_temp.settle(pg_temp.r('public')), (pg_temp.sub(pg_temp.r('public'))).id::text,
  'settling again returns the same pass');
select is((select count(*)::integer from public.learner_subscriptions where user_id = pg_temp.w('learner_free')::uuid), 1,
  'and adds nothing');
select is(pg_temp.ent(pg_temp.w('learner_free'), 'tier'), 'paid', 'the learner has full access, sponsor cars');

select is(tests.sqlstate_as('service', format($$select private.settle_payment(%L, 999, 0, '{}')$$, pg_temp.r('short'))),
  'P0001', 'a payment for the wrong amount is refused (amount_mismatch)');
select is(tests.sqlstate_as(pg_temp.w('learner_free'), format($$select private.settle_payment(%L, 1200, 0, '{}')$$, pg_temp.r('short'))),
  '42501', 'a learner cannot settle their own payment');

-- One pass at a time per track (owner, 2026-12-06).
select is(tests.sqlstate_as(pg_temp.w('learner_free'), $$select * from public.start_pass_checkout('learner_pass_3m')$$),
  'P0001', 'no new own pass while one runs on that track (pass_running)');
-- A checkout started before the first was paid is still honoured: money is
-- never refused. It queues behind the running pass, and the su sees it.
select is(pg_temp.settle(pg_temp.r('race')) <> '', true, 'a payment raced past the rule still settles');
select is((pg_temp.sub(pg_temp.r('race'))).starts_at, (pg_temp.sub(pg_temp.r('public'))).ends_at,
  'and starts when the running pass ends');
select is((select count(*)::integer from public.platform_audit_events
            where action = 'settled_while_running' and subject_user_id = pg_temp.w('learner_free')::uuid), 1,
  'recorded in DriveRush''s audit trail (settled_while_running)');

-- ── A school pass: a new track, in parallel; paying joins ──────────────
insert into public.learner_progress (user_id, track_id, store, data)
values (pg_temp.w('learner_b')::uuid, pg_temp.w('track_b')::uuid, 'board', '{"where": "school b"}');
select is(pg_temp.settle(pg_temp.r('school_b_to_a')) <> '', true, 'a school pass settles');
select is((select count(*)::int from public.school_student_links where user_id = pg_temp.w('learner_b')::uuid and status = 'active'), 2,
  'paying joins the new school, and the old enrolment stays (several schools at once)');
select is(pg_temp.ent(pg_temp.w('learner_b'), 'school_id'), pg_temp.w('school_a'), 'the new pass is chosen: the new school''s car');
select is((select data ->> 'where' from public.learner_progress as lp
             join public.learner_tracks as t on t.id = lp.track_id
            where t.user_id = pg_temp.w('learner_b')::uuid and t.school_id = pg_temp.w('school_a')::uuid and lp.store = 'board'),
  'school b', 'its track starts as a copy of the board they were on');
select is(pg_temp.ent(pg_temp.w('learner_b'), 'other_running'), 'true', 'their pass with school B still runs');

select is(pg_temp.settle(pg_temp.r('invite')) <> '', true, 'an invite''s pass settles');
select is((select status::text from public.school_student_links where id = (select id from inv)), 'active',
  'the invite becomes the enrolment');
select is((pg_temp.sub(pg_temp.r('invite'))).starts_at, now(),
  'and it starts now, alongside their own pass (parallel, not stacked)');

select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format($$select * from public.start_pass_checkout('school_pass', null, null, %L)$$, pg_temp.w('link_a1'))),
  'P0001', 'an enrolled learner cannot renew while their school pass runs (pass_running)');
update public.learner_subscriptions set starts_at = now() - interval '2 months', ends_at = now() - interval '1 day'
 where user_id = pg_temp.w('learner_a1')::uuid
   and track_id in (select id from public.learner_tracks where school_id = pg_temp.w('school_a')::uuid);
insert into refs values ('renew_a1', pg_temp.checkout(pg_temp.w('learner_a1'), 'school_pass', null, null, pg_temp.w('link_a1')));
select is(pg_temp.settle(pg_temp.r('renew_a1')) <> '' and (pg_temp.sub(pg_temp.r('renew_a1'))).starts_at = now(), true,
  'once it has ended they renew, from now');

-- ── Earnings ───────────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('owner_a'), format('select sum(school_share_kes) from public.school_earnings(%L)', pg_temp.w('school_a'))),
  '1260', 'the owner sees every branch''s earnings');

-- ── Failing and refunding ──────────────────────────────────────────────
select tests.run_as('service', format($$select private.fail_payment(%L, '{"why": "test"}')$$, pg_temp.r('short')));
select is((pg_temp.pay(pg_temp.r('short'))).status, 'failed'::public.payment_status, 'an abandoned payment fails');

select tests.run_as('service', format($$select private.refund_payment(%L, '{}')$$, pg_temp.r('school_b_to_a')));
select tests.run_as('service', format($$select private.refund_payment(%L, '{}')$$, pg_temp.r('school_b_to_a')));
select is(pg_temp.ent(pg_temp.w('learner_b'), 'full_access'), 'false', 'a refund stops the pass (refunding twice is harmless)');
select is(tests.sqlstate_as('service', format($$select private.settle_payment(%L, 700, 0, '{}')$$, pg_temp.r('school_b_to_a'))),
  'P0001', 'and a refunded payment cannot be settled again');

-- ── Offers without a code ──────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('learner_a2'), 'select string_agg(code || '':'' || price_kes || '':'' || linked, '','') from public.my_pass_offers()'),
  'PASSA:700:true', 'an enrolled learner is offered their school''s price, to renew');
select is(tests.value_as(pg_temp.w('owner_b'), 'select count(*) from public.my_pass_offers()'),
  '0', 'a learner with no school is offered none');
create temp table decl as select tests.make_persona('decliner', null, true, 'decliner@x.test') as id;
select tests.run_as(pg_temp.w('owner_a'), format($$select public.school_add_student(%L, 'decliner@x.test')$$, pg_temp.w('a1')));
select tests.run_as((select id::text from decl), format('select public.learner_decline_school_link(%L)',
  (select id from public.school_student_links where email = 'decliner@x.test')));
select is(tests.value_as((select id::text from decl), 'select count(*) from public.my_pass_offers()'),
  '0', 'a declined invite is not offered');
select is(tests.value_as(pg_temp.w('owner_a'), $$select status::text from public.school_student_links where email = 'decliner@x.test'$$),
  'pending', 'and the school still sees it waiting: it never learns of the no');

-- ── The owner's price ──────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_pass_price(%L, 99)', pg_temp.w('school_a'))),
  'P0001', 'a price below the lowest price every school shares (KES 100) is refused (price_out_of_range)');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_pass_price(%L, 100)', pg_temp.w('school_a'))),
  'ok', 'the minimum itself is allowed');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_set_pass_price(%L, 2500)', pg_temp.w('school_a'))),
  'ok', 'there is no ceiling (KES 2,500 is fine)');
select tests.run_as(pg_temp.w('owner_a'), format('select public.school_set_pass_price(%L, 800)', pg_temp.w('school_a')));
select is(tests.value_as(pg_temp.w('learner_free'), $$select price_kes from public.pass_school_by_code('PASSA')$$),
  '800', 'the owner sets their learners'' price');
select is(tests.value_as(pg_temp.w('admin_a1'), format('select coalesce(bank_label, ''hidden'') from public.school_pass_info(%L)', pg_temp.w('school_a'))),
  'hidden', 'a branch admin sees the code and price but not the bank');

select * from finish();
rollback;
