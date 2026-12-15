-- ===================================================
-- pgTAP: a school's audit trail and how each learner joined (owner, 2026-11-30)
-- ===================================================
-- Every change to a school's students writes exactly one row, by whom, as
-- they were then, in the same transaction; payments record who joined,
-- renewed or came on their own; the rows are append-only for everyone; the
-- owner reads all of their school, an admin what they did, staff
-- everything; a student's history is for anyone who runs the school.
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(39);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);
create function pg_temp.last() returns public.school_audit_events language sql as $$
  select * from public.school_audit_events order by occurred_at desc, id desc limit 1 $$;
create function pg_temp.count() returns integer language sql as $$
  select count(*)::int from public.school_audit_events $$;
create temp table mark (n integer);
create function pg_temp.mark() returns void language sql as $$
  delete from mark; insert into mark select pg_temp.count() $$;
create function pg_temp.added() returns integer language sql as $$
  select pg_temp.count() - (select n from mark) $$;

-- ── Students: one row per change, by whom, as they were ────────────────
select pg_temp.mark();
create temp table inv as select tests.run_as(pg_temp.w('admin_a1'),
  format($$select public.school_add_student(%L, 'aud-1@x.test')$$, pg_temp.w('a2')))::uuid as id;
select is(pg_temp.added(), 1, 'adding a student writes one row');
select is(((pg_temp.last()).action)::text, 'student_invited', '...student_invited');
select is((pg_temp.last()).actor_id::text, pg_temp.w('admin_a1'), '...by the admin who added them');
select is(((pg_temp.last()).actor_role)::text, 'admin', '...as an admin');
select is((pg_temp.last()).branch_id::text, pg_temp.w('a2'), '...in the branch they were added to');
select is((pg_temp.last()).student_link_id, (select id from inv), '...about that student');
select is((select source::text from public.school_student_links where id = (select id from inv)), 'invite',
  'an invited student''s source is invite');
select is((select added_by::text from public.school_student_links where id = (select id from inv)), pg_temp.w('admin_a1'),
  '...and added_by is the admin who enrolled them');

update public.school_student_links set last_sent_at = now() - interval '1 hour' where id = (select id from inv);
select pg_temp.mark();
select tests.run_as(pg_temp.w('owner_a'), format('select 1 from public.school_resend_student_invite(%L)', (select id from inv)));
select is(pg_temp.added(), 1, 'emailing again writes one row');
select is(((pg_temp.last()).action)::text || ':' || ((pg_temp.last()).actor_role)::text, 'invite_resent:owner', '...invite_resent by the owner');

select pg_temp.mark();
select tests.run_as(pg_temp.w('admin_a2'), format('select public.school_cancel_student_invite(%L)', (select id from inv)));
select is(pg_temp.added(), 1, 'withdrawing writes one row');
select is(((pg_temp.last()).action)::text, 'invite_withdrawn', '...invite_withdrawn');

select pg_temp.mark();
select tests.run_as(pg_temp.w('admin_a1'), format('select public.school_move_student_branch(%L, %L)', pg_temp.w('link_a2'), pg_temp.w('a1')));
select is(pg_temp.added(), 1, 'moving writes one row');
select is(((pg_temp.last()).action)::text, 'student_moved', '...student_moved');
select is((pg_temp.last()).detail ->> 'from_branch_id', pg_temp.w('a2'), '...from the old branch');
select is((pg_temp.last()).detail ->> 'to_branch_id', pg_temp.w('a1'), '...to the new one');
select is((pg_temp.last()).subject_user_id::text, pg_temp.w('learner_a2'), '...about that learner');

select pg_temp.mark();
select tests.run_as(pg_temp.w('admin_a1'), format('select public.school_release_student(%L)', pg_temp.w('link_a2')));
select is(pg_temp.added(), 1, 'releasing writes one row');
select is(((pg_temp.last()).action)::text, 'student_released', '...student_released');

-- A refused change leaves no trace.
select pg_temp.mark();
select tests.sqlstate_as(pg_temp.w('admin_b1'), format('select public.school_release_student(%L)', pg_temp.w('link_a1')));
select is(pg_temp.added(), 0, 'a refused change writes nothing');

-- A class at once: one row per student, each marked with the batch.
select pg_temp.mark();
select tests.run_as(pg_temp.w('admin_a1'), format($$select count(*) from public.school_add_students(%L, array['b1@x.test', 'b2@x.test'])$$, pg_temp.w('a1')));
select is(pg_temp.added(), 2, 'a class of two writes two rows');
select is((select count(distinct e.detail ->> 'bulk')::int from public.school_audit_events as e
            join public.school_student_links as l on l.id = e.student_link_id
            where e.action = 'student_invited' and e.detail ? 'bulk'
              and l.email in ('b1@x.test', 'b2@x.test')), 1, '...sharing one batch');
select is((select string_agg(distinct source::text, ',') from public.school_student_links where email in ('b1@x.test', 'b2@x.test')),
  'bulk', '...and their source is bulk');
select tests.run_as(pg_temp.w('admin_a1'), format($$select public.school_add_student(%L, 'after@x.test')$$, pg_temp.w('a1')));
select is((pg_temp.last()).detail ? 'bulk', false, 'a student added alone afterwards is not in the batch');

-- ── Payments: joined from an invite, on their own, renewed ─────────────
update public.school_payment_settings
   set code = 'AUDA', price_kes = 700, paystack_subaccount_code = 'ACCT_aud_a', bank_label = 'Equity ••4321'
 where school_id = pg_temp.w('school_a')::uuid;
select tests.make_ready(pg_temp.w('school_a')::uuid);
create function pg_temp.pay_as(p_user text, p_code text, p_branch text, p_link text default null) returns void language plpgsql as $$
declare v_ref text;
begin
  v_ref := tests.run_as(p_user, format('select reference from public.start_pass_checkout(%L, %L, %L, %L)',
    'school_pass', p_code, p_branch, p_link));
  perform tests.run_as('service', format('select public.settle_payment(%L, %s, 10.5, ''{}'')',
    v_ref, (select amount_kes from public.payments where provider_ref = v_ref)));
end;
$$;

-- Self-onboarded: no invite, the school's code.
create temp table solo as select tests.make_persona('solo') as id;
select pg_temp.mark();
select pg_temp.pay_as((select id::text from solo), 'AUDA', pg_temp.w('a2'));
select is(pg_temp.added(), 1, 'a learner who pays on their own writes one row');
select is(((pg_temp.last()).action)::text || ':' || ((pg_temp.last()).actor_role)::text, 'learner_joined:learner',
  '...learner_joined, by the learner');
select is((pg_temp.last()).detail ->> 'source', 'school_code', '...who came with the school''s code');
select is((select source::text || ':' || coalesce(added_by::text, 'nobody') from public.school_student_links
            where user_id = (select id from solo)), 'school_code:nobody',
  'their link says school_code, and no one added them');

-- Renewing: one row, pass_renewed (once the pass has ended: one at a time).
update public.learner_subscriptions set starts_at = now() - interval '2 months', ends_at = now() - interval '1 day'
 where user_id = (select id from solo) and track_id in (select id from public.learner_tracks where school_id = pg_temp.w('school_a')::uuid);
select pg_temp.mark();
select pg_temp.pay_as((select id::text from solo), 'AUDA', pg_temp.w('a2'));
select is(((pg_temp.last()).action)::text, 'pass_renewed', 'paying again is pass_renewed');

-- ── Append-only, for everyone ──────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'update public.school_audit_events set detail = ''{}'''), '42501',
  'the owner cannot change the trail');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'delete from public.school_audit_events'), '42501',
  'the owner cannot delete the trail');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'delete from public.school_audit_events'), '42501',
  'staff cannot delete the trail');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$insert into public.school_audit_events (school_id, actor_role, action)
  values (%L, 'owner', 'price_changed')$$, pg_temp.w('school_a'))), '42501',
  'no one writes the trail directly');

-- ── Who reads what ─────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.w('owner_a'), format('select count(*) from public.school_audit_events where school_id = %L', pg_temp.w('school_a'))),
  (select count(*)::text from public.school_audit_events where school_id = pg_temp.w('school_a')::uuid),
  'the owner reads every row of their school');
select is(tests.value_as(pg_temp.w('admin_a2'), 'select count(*) from public.school_audit_events where actor_id <> auth.uid()'), '0',
  'an admin reads only what they did themselves');
select is(tests.value_as(pg_temp.w('admin_a2'), format('select count(*) from public.school_activity(%L) where actor_id <> auth.uid()', pg_temp.w('school_a'))), '0',
  '...and the activity page shows them only their own');
select ok(tests.value_as(pg_temp.w('admin_a2'), format('select count(*) from public.school_student_history(%L, %L)', pg_temp.w('school_a'), (select id from inv)))::int >= 3,
  'any admin reads a student''s whole history (who added, emailed again, withdrew)');
select is(tests.value_as(pg_temp.w('admin_a2'), format($$
  select string_agg(h.action::text, ',' order by h.n)
    from public.school_student_history(%L, %L)
         with ordinality as h (event_id, action, actor_role, actor_name, branch_name, detail, occurred_at, n)
   where h.action::text in ('student_invited', 'invite_resent', 'invite_withdrawn')$$,
  pg_temp.w('school_a'), (select id from inv))),
  'invite_withdrawn,invite_resent,student_invited',
  '...newest first: the latest change at the top');
select is(tests.value_as(pg_temp.w('owner_b'), format('select count(*) from public.school_audit_events where school_id = %L', pg_temp.w('school_a'))), '0',
  'another school''s owner reads none of it');

select * from finish();
rollback;
