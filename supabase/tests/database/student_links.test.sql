-- ===================================================
-- pgTAP: a school invites a learner by email; paying its pass enrols them
-- ===================================================
-- Owner, 2026-11-30: an invite never starts by itself (sign-up included);
-- the learner joins by paying; several schools at once; a no stays private
-- to the learner; release, leave, cancel, move, a free rejoin while the pass
-- runs, and a suspended school. now() is fixed inside the transaction, so
-- dates compare exactly.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(41);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);
create function pg_temp.link(p_email text, p_school text) returns public.school_student_links
  language sql as $$ select * from public.school_student_links
                     where email = p_email and school_id = pg_temp.w(p_school)::uuid
                     order by added_at desc, status limit 1 $$;
create function pg_temp.add(p_who text, p_branch text, p_email text) returns text
  language sql as $$ select tests.run_as(pg_temp.w(p_who),
                       format('select public.school_add_student(%L, %L)', pg_temp.w(p_branch), p_email)) $$;
create function pg_temp.tier(p_user uuid) returns text
  language sql as $$ select tests.value_as(p_user::text, 'select tier from public.my_entitlement()') $$;
-- The learner pays the school's pass, as the webhook leaves it.
create function pg_temp.paid(p_user uuid, p_school text, p_branch text) returns void
  language plpgsql as $$
declare
  v_ref text := 'dr_' || replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.payments (payer_user_id, school_id, branch_id, plan_id, amount_kes,
                               driverush_share_kes, school_share_kes, provider, provider_ref)
  select p_user, pg_temp.w(p_school)::uuid, pg_temp.w(p_branch)::uuid, p.id, 700, 300, 400, 'paystack', v_ref
    from public.plans as p where p.code = 'school_pass';
  perform private.settle_payment(v_ref, 700, 10.5, '{}');
end;
$$;

-- ── Students are the school's alone ────────────────────────────────────
select is(
  tests.sqlstate_as(pg_temp.w('staff'), format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), 'staffadd@example.test')),
  '42501',
  'DriveRush staff cannot add a student: only the school''s owner and admins');

-- ── Invited before the learner has an account ──────────────────────────
select isnt(pg_temp.add('admin_a1', 'a1', 'Wanjiru@Example.test'), null, 'a branch admin adds an email with no account');
select is((pg_temp.link('wanjiru@example.test', 'school_a')).status, 'pending', 'the invite waits (email matched case-insensitively)');
select is((pg_temp.link('wanjiru@example.test', 'school_a')).user_id, null, 'no account is attached');

create temp table wanjiru as select tests.make_persona('wanjiru', null, true, 'wanjiru@example.test') as id;
select is((pg_temp.link('wanjiru@example.test', 'school_a')).status, 'pending', 'signing up starts nothing: they are asked first');
select is(pg_temp.tier((select id from wanjiru)), 'free', 'so they are free');
select is(tests.value_as((select id::text from wanjiru), 'select pending_invites from public.my_entitlement()'), '1',
  'and see the invite');
select is(tests.sqlstate_as((select id::text from wanjiru),
  format('select public.learner_accept_school_link(%L)', (pg_temp.link('wanjiru@example.test', 'school_a')).id)), 'P0001',
  'a yes alone does not join (payment_required)');

select pg_temp.paid((select id from wanjiru), 'school_a', 'a1');
select is((pg_temp.link('wanjiru@example.test', 'school_a')).status, 'active', 'paying the school''s pass enrols them');
select is((pg_temp.link('wanjiru@example.test', 'school_a')).user_id, (select id from wanjiru), 'the enrolment carries their account');
select is(pg_temp.tier((select id from wanjiru)), 'school', 'their tier is school');
select is(
  tests.value_as((select id::text from wanjiru), 'select school_slug from public.my_entitlement()'),
  (select slug from public.schools where id = pg_temp.w('school_a')::uuid),
  'and they wear the school''s livery');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), $$select public.school_add_student($$ || quote_literal(pg_temp.w('a1')) || $$, 'wanjiru@example.test')$$),
  'P0001', 'adding an enrolled student is refused (already_linked): nothing to send');

-- ── Only a confirmed email finds an invite ─────────────────────────────
select isnt(pg_temp.add('owner_a', 'a2', 'otieno@example.test'), null, 'the owner adds another email');
create temp table otieno as select tests.make_persona('otieno', null, false, 'otieno@example.test') as id;
select is(tests.value_as((select id::text from otieno), 'select pending_invites from public.my_entitlement()'), '0',
  'an unconfirmed account sees no invite');
select is(tests.sqlstate_as(pg_temp.w('learner_free'),
  format('select public.learner_decline_school_link(%L)', (pg_temp.link('otieno@example.test', 'school_a')).id)), '42501',
  'nobody else can answer an invite meant for another email');

-- ── An existing account: invited, privately ────────────────────────────
create temp table kamau as select tests.make_persona('kamau', null, true, 'kamau@example.test') as id;
select isnt(pg_temp.add('admin_a1', 'a1', 'kamau@example.test'), null, 'adding a confirmed learner');
select is((pg_temp.link('kamau@example.test', 'school_a')).user_id, null,
  'has no account on it: the school cannot tell the email has an account');
select is(tests.value_as((select id::text from kamau), 'select count(*)::text from public.my_school_invites()'), '1',
  'the learner finds it by their confirmed email');
select is(tests.run_as((select id::text from kamau),
  format('select public.learner_decline_school_link(%L)', (pg_temp.link('kamau@example.test', 'school_a')).id)), '',
  'the learner says no thanks');
select is((pg_temp.link('kamau@example.test', 'school_a')).status, 'pending',
  'to the school the invite is still waiting: it never learns of the no');
select is(tests.value_as(pg_temp.w('owner_a'), format('select count(*) from public.school_invite_declines where link_id = %L',
  (pg_temp.link('kamau@example.test', 'school_a')).id)), '0', 'and cannot read the decline');
select is(tests.value_as((select id::text from kamau), 'select count(*)::text from public.my_school_invites()'), '0',
  'the learner no longer sees it');

-- ── Two schools: both, at once ─────────────────────────────────────────
select isnt(pg_temp.add('owner_a', 'a1', 'njeri@example.test'), null, 'school A adds an email');
select isnt(pg_temp.add('owner_b', 'b1', 'njeri@example.test'), null, 'school B adds the same email');
create temp table njeri as select tests.make_persona('njeri', null, true, 'njeri@example.test') as id;
select is(tests.value_as((select id::text from njeri), 'select pending_invites from public.my_entitlement()'), '2',
  'the learner sees two invites');
select pg_temp.paid((select id from njeri), 'school_b', 'b1');
select is((pg_temp.link('njeri@example.test', 'school_b')).status, 'active', 'paying B enrols them with B');
select is((pg_temp.link('njeri@example.test', 'school_a')).status, 'pending', 'A''s invite still waits');
select pg_temp.paid((select id from njeri), 'school_a', 'a1');
select is((select count(*)::int from public.school_student_links where email = 'njeri@example.test' and status = 'active'), 2,
  'paying A too: enrolled with both');
select is(tests.value_as((select id::text from njeri), 'select school_id::text from public.my_entitlement()'), pg_temp.w('school_a'),
  'the pass bought last is the one in use');

-- ── Cancel, move, release, rejoin, leave ───────────────────────────────
select isnt(pg_temp.add('owner_a', 'a1', 'later@example.test'), null, 'the owner adds an email');
select is(tests.run_as(pg_temp.w('admin_a1'), format('select public.school_cancel_student_invite(%L)', (pg_temp.link('later@example.test', 'school_a')).id)), '',
  'the branch admin withdraws it');
select is(tests.run_as(pg_temp.w('owner_a'), format('select public.school_move_student_branch(%L, %L)', pg_temp.w('link_a2'), pg_temp.w('a1'))), '',
  'the owner moves a student to another branch');
select is(tests.run_as(pg_temp.w('owner_a'), format('select public.school_release_student(%L)', pg_temp.w('link_a2'))), '',
  'the owner releases a student');
select is(pg_temp.tier(pg_temp.w('learner_a2')::uuid), 'school', 'a released learner keeps the pass they paid for, and its cars, until it ends');
select isnt(pg_temp.add('owner_a', 'a1', (select email from auth.users where id = pg_temp.w('learner_a2')::uuid)), null,
  'the school invites them back');
select is(tests.run_as(pg_temp.w('learner_a2'), format('select public.learner_accept_school_link(%L)',
  (pg_temp.link((select email from auth.users where id = pg_temp.w('learner_a2')::uuid), 'school_a')).id)), '',
  'with that pass still running, they rejoin without paying');

select is(tests.run_as((select id::text from wanjiru),
  format('select public.learner_leave_school(%L)', (pg_temp.link('wanjiru@example.test', 'school_a')).id)), '',
  'a learner leaves a school');
select is((pg_temp.link('wanjiru@example.test', 'school_a')).end_reason::text, 'left', 'the enrolment ends, marked left');
select is(tests.value_as(pg_temp.w('owner_a'),
  format($$select string_agg(email || ':' || outcome, ',') from public.school_add_students(%L, array['New1@Example.test', 'new1@example.test', 'nope', 'wanjiru@example.test'])$$, pg_temp.w('a1'))),
  'new1@example.test:invited,nope:bad_email,wanjiru@example.test:invited',
  'many at once: one answer each, repeats counted once');

-- ── A suspended school dresses nobody ──────────────────────────────────
update public.schools set status = 'suspended' where id = pg_temp.w('school_a')::uuid;
select is(pg_temp.tier((select id from njeri)), 'free', 'a suspended school''s learners lose its cars');

select * from finish();
rollback;
