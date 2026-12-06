-- ===================================================
-- pgTAP: current and past students (owner, 2026-11-30)
-- ===================================================
-- Most learners finish and fade away while new ones join every month. A
-- link's pass_ends_at follows its passes (paid, renewed, refunded), the
-- daily lists read current students only, past ones are a page away, and
-- nobody is told about a past student going quiet.
-- (private.link_is_current's edges are checked against the app's mirror in
-- test/db/current-students.test.ts.)
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(20);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.ends() returns timestamptz language sql as $$
  select pass_ends_at from public.school_student_links where id = pg_temp.w('link_a1')::uuid
$$;
create function pg_temp.roster(p_when text) returns text language sql as $$
  select tests.value_as(pg_temp.w('owner_a'), format(
    'select coalesce(string_agg(link_id::text, '',''), '''') from public.school_roster(%L, p_when => %L)',
    pg_temp.w('school_a'), p_when))
$$;
create function pg_temp.has(p_list text, p_key text) returns boolean language sql as $$
  select pg_temp.w(p_key) = any(string_to_array(p_list, ','))
$$;
create function pg_temp.settle(p_ref text) returns text language sql as $$
  select tests.run_as('service', format('select public.settle_payment(%L, %s, 10.5, ''{}'')',
    p_ref, (select amount_kes from public.payments where provider_ref = p_ref)))
$$;

insert into public.school_payment_settings (school_id, code, price_kes, paystack_subaccount_code, bank_label)
values (pg_temp.w('school_a')::uuid, 'LIFE', 700, 'ACCT_life_a', 'Equity ••3333');
select tests.make_ready(pg_temp.w('school_a')::uuid);

-- ── The link follows its passes ────────────────────────────────────────
select is(pg_temp.ends(),
  (select max(ends_at) from public.learner_subscriptions
    where track_id = pg_temp.w('track_a1')::uuid and status = 'active'),
  'an enrolment carries the end of its pass from the start');

update public.learner_subscriptions set ends_at = now() + interval '3 days'
 where track_id = pg_temp.w('track_a1')::uuid;
select is(pg_temp.ends(), now() + interval '3 days', 'a changed pass moves it');

-- One pass at a time (owner, 2026-12-06): the learner renews once it ends.
update public.learner_subscriptions set starts_at = now() - interval '1 month', ends_at = now() - interval '1 day'
 where track_id = pg_temp.w('track_a1')::uuid;
create temp table renewal as
  select tests.run_as(pg_temp.w('learner_a1'),
    'select reference from public.start_pass_checkout(''school_pass'', ''LIFE'', null, null)') as ref;
select isnt(pg_temp.settle((select ref from renewal)), '', 'the learner renews');
select is(pg_temp.ends(), now() + interval '1 month', 'a renewal runs a calendar month from today');

select tests.run_as('service', format($$select public.refund_payment(%L, '{}')$$, (select ref from renewal)));
select is(pg_temp.ends(), now() - interval '1 day', 'a refund takes the renewal back off');
update public.learner_subscriptions set ends_at = now() + interval '3 days'
 where track_id = pg_temp.w('track_a1')::uuid and status = 'active';

-- ── Current and past in the lists ──────────────────────────────────────
select ok(pg_temp.has(pg_temp.roster('current'), 'link_a1'), 'a running pass is a current student');
select ok(not pg_temp.has(pg_temp.roster('past'), 'link_a1'), '...and not a past one');

update public.learner_subscriptions set starts_at = now() - interval '100 days', ends_at = now() - interval '29 days'
 where track_id = pg_temp.w('track_a1')::uuid;
select ok(pg_temp.has(pg_temp.roster('current'), 'link_a1'), 'a pass ended within the month is still current');

update public.learner_subscriptions set starts_at = now() - interval '100 days', ends_at = now() - interval '40 days'
 where track_id = pg_temp.w('track_a1')::uuid;
select ok(not pg_temp.has(pg_temp.roster('current'), 'link_a1'), 'a pass ended over a month ago is not current...');
select ok(pg_temp.has(pg_temp.roster('past'), 'link_a1'), '...it is a past student');
select ok(pg_temp.has(pg_temp.roster('all'), 'link_a1'), '...and "all" has both');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  'select count(*) from public.school_student_progress(%L) where link_id = %L',
  pg_temp.w('school_a'), pg_temp.w('link_a1'))), '0',
  'the dashboard''s progress list reads current students only');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  'select count(*) from public.school_student_progress(%L, p_when => ''past'') where link_id = %L',
  pg_temp.w('school_a'), pg_temp.w('link_a1'))), '1', '...past ones when asked');
select ok(tests.value_as(pg_temp.w('owner_a'), format(
  'select public.school_student_detail(%L, %L) is not null', pg_temp.w('school_a'), pg_temp.w('link_a1'))) = 'true',
  'a past student''s own page still opens');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format(
  'select count(*) from public.school_roster(%L, p_when => ''someday'')', pg_temp.w('school_a'))), '22023',
  'an unknown "when" is refused');

-- ── Past students make no noise ────────────────────────────────────────
update public.learner_track_summary
   set last_active_at = now() - make_interval(days => (select inactive_days from private.progress_limits()), hours => 12)
 where track_id = pg_temp.w('track_a1')::uuid;
select private.notify_daily();
select is((select count(*)::int from public.notifications
            where kind = 'student_inactive' and student_link_id = pg_temp.w('link_a1')::uuid), 0,
  'a past student going quiet tells nobody');
select is((select count(*)::int from public.notifications
            where kind in ('pass_ending_soon', 'pass_ending_soon_school')
              and recipient_id = pg_temp.w('learner_a1')::uuid), 0,
  'an ended pass is not "ending soon"');

-- ── Waiting invites lapse into the past too ────────────────────────────
create temp table inv as
  select tests.run_as(pg_temp.w('owner_a'), format('select public.school_add_student(%L, %L)',
    pg_temp.w('a1'), 'lapsing@lifecycle.test'))::uuid as id;
select ok(private.link_is_current('pending', (select expires_at from public.school_student_links where id = (select id from inv)), null, now()),
  'a new invite is current');
update public.school_student_links set expires_at = now() - interval '31 days' where id = (select id from inv);
select ok(not private.link_is_current('pending', (select expires_at from public.school_student_links where id = (select id from inv)), null, now()),
  'an invite lapsed over a month ago is past');

-- ── Coming back makes them current again ───────────────────────────────
create temp table back as
  select tests.run_as(pg_temp.w('learner_a1'),
    'select reference from public.start_pass_checkout(''school_pass'', ''LIFE'', null, null)') as ref;
select pg_temp.settle((select ref from back));
select ok(pg_temp.has(pg_temp.roster('current'), 'link_a1'), 'a past student who pays again is current again');

select * from finish();
rollback;
