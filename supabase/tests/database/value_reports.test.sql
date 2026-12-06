-- ===================================================
-- pgTAP: the value dashboards (owner, 2026-12-03)
-- ===================================================
-- A school's new students a week, the owner's money by month, branches side
-- by side and a month's report; staff's conversion and money by month; and
-- the offer_shown learner event. Who may read what (an admin sees learning,
-- never money; another school nothing; staff everything), then the figures
-- on a known fixture. Global figures (staff's) are checked as changes, since
-- the database may hold the full demo too.
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(50);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.as_(p_who text, p_sql text) returns text language sql as $$
  select tests.value_as(pg_temp.w(p_who), p_sql)
$$;
create function pg_temp.ev(p_kind text, p_fields jsonb) returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'kind', p_kind,
                            'at', (extract(epoch from now()) * 1000)::bigint, 'track', null) || p_fields
$$;
-- A school pass paid at school A's branch, settled at p_at (its books post then).
create function pg_temp.school_paid(p_user text, p_branch text, p_at timestamptz) returns void language sql as $$
  insert into public.payments (payer_user_id, school_id, branch_id, plan_id, amount_kes, driverush_share_kes,
                               school_share_kes, fee_kes, provider, provider_ref, status, created_at, settled_at)
  select pg_temp.w(p_user)::uuid, pg_temp.w('school_a')::uuid, pg_temp.w(p_branch)::uuid, p.id, 700, 300, 400, 10.5,
         'paystack', 'dr_value_' || gen_random_uuid(), 'succeeded', p_at - interval '3 minutes', p_at
    from public.plans as p where p.code = 'school_pass';
$$;
-- The first day of the month before this one, in Nairobi, at noon.
create temp table cal as
  select (date_trunc('month', private.nairobi_day(now())) - interval '1 month')::date as last_month,
         date_trunc('month', private.nairobi_day(now()))::date as this_month;

-- ── offer_shown, a new learner event ───────────────────────────────────
select ok(private.valid_event_payload('offer_shown', '{"surface": "board_wall"}'),
  'offer_shown: a known surface is accepted');
select ok(private.valid_event_payload('offer_shown', '{"surface": "invite", "school": true}'),
  'offer_shown: with whether a school''s invite was offered');
select ok(not private.valid_event_payload('offer_shown', '{"surface": "billboard"}'),
  'offer_shown: an unknown surface is refused');
select ok(not private.valid_event_payload('offer_shown', '{"surface": "streak", "school": "yes"}'),
  'offer_shown: school must be true or false');
select ok(not private.valid_event_payload('offer_shown', '{}'),
  'offer_shown: a surface is needed');

-- ── Guards ─────────────────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_enrolment_weeks(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner cannot read its new students');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select count(*) from public.school_enrolment_weeks(%L)', pg_temp.w('school_a'))), '42501',
  'nor can a learner');
select is(tests.sqlstate_as(pg_temp.w('admin_a2'), format('select count(*) from public.school_enrolment_weeks(%L)', pg_temp.w('school_a'))), 'ok',
  'an admin reads the school''s new students');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), format('select count(*) from public.school_revenue_months(%L)', pg_temp.w('school_a'))), '42501',
  'an admin is refused the money by month (money is the owner''s)');
select is(tests.sqlstate_as(pg_temp.w('owner_b'), format('select count(*) from public.school_revenue_months(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s owner is refused it');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select count(*) from public.school_revenue_months(%L)', pg_temp.w('school_a'))), 'ok',
  'the owner reads it');
select is(tests.sqlstate_as(pg_temp.w('staff'), format('select count(*) from public.school_revenue_months(%L)', pg_temp.w('school_a'))), 'ok',
  'staff read it (the console)');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select count(*) from public.school_branch_compare(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s admin cannot compare its branches');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select count(*) from public.school_branch_compare(%L, 'someday')$$, pg_temp.w('school_a'))), '22023',
  'an unknown "when" is refused');
select is(tests.sqlstate_as(pg_temp.w('learner_a1'), format('select public.school_report(%L, current_date)', pg_temp.w('school_a'))), '42501',
  'a learner cannot read a school''s report');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select public.school_report(%L, current_date + 40)$$, pg_temp.w('school_a'))), '22023',
  'a month that has not begun is refused');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select public.admin_conversion(30)'), '42501',
  'a school owner cannot read DriveRush''s conversion');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), 'select count(*) from public.admin_revenue_months(6)'), '42501',
  'nor its money by month');
select is(tests.sqlstate_as('otp:' || pg_temp.w('su'), 'select public.admin_conversion(30)'), '42501',
  'nor can staff on an emailed-code session');
select is(tests.sqlstate_as(pg_temp.w('staff'), 'select count(*) from public.admin_revenue_months(6)'), 'ok',
  'staff read the money by month');

-- ── The school's figures ───────────────────────────────────────────────
-- The three learners signed up today (test personas have no sign-up time).
update auth.users set created_at = now()
 where id in (pg_temp.w('learner_a1')::uuid, pg_temp.w('learner_a2')::uuid, pg_temp.w('learner_free')::uuid);
-- Staff's numbers before anything below happens (they are global).
create temp table before as
  select tests.value_as(pg_temp.w('staff'), 'select public.admin_conversion(30)')::jsonb as c,
         tests.value_as(pg_temp.w('staff'),
           'select row_to_json(m)::text from public.admin_revenue_months(1) as m')::jsonb as m;

-- A third learner joins school A at branch A2 and never practises.
create temp table a3 as select tests.make_persona('learner_a3') as id;
create temp table a3_link as
  with l as (
    insert into public.school_student_links (school_id, branch_id, email, user_id)
    select pg_temp.w('school_a')::uuid, pg_temp.w('a2')::uuid, u.email, u.id
      from auth.users as u where u.id = (select id from a3)
    returning id
  ) select id from l;
select tests.give_school_pass((select id from a3), pg_temp.w('school_a')::uuid);
select private.activate_link((select id from a3_link), (select id from a3));
-- The A learners joined this week (make_world); A2 is released now: ended.
select private.end_link(pg_temp.w('link_a2')::uuid, 'released');
-- Learner A1 paid at branch A1 now; learner A2 at A2 early last month.
select pg_temp.school_paid('learner_a1', 'a1', now());
select pg_temp.school_paid('learner_a2', 'a2', ((select last_month from cal) + 1)::timestamp at time zone 'Africa/Nairobi' + interval '12 hours');
-- Learner A1 practised 15 minutes on the school's track.
select private.ingest_learner_events(pg_temp.w('learner_a1')::uuid, now(),
  jsonb_build_array(pg_temp.ev('practice_time', jsonb_build_object('track', pg_temp.w('track_a1'),
                                'payload', '{"surface": "board", "seconds": 900}'::jsonb))),
  now(), false);

create temp table weeks as
  select * from public.school_enrolment_weeks(pg_temp.w('school_a')::uuid) limit 0;
insert into weeks
  select (r ->> 'week')::date, (r ->> 'joined')::int, (r ->> 'ended')::int
    from jsonb_array_elements(tests.value_as(pg_temp.w('admin_a1'),
           format('select jsonb_agg(x)::text from public.school_enrolment_weeks(%L) as x', pg_temp.w('school_a')))::jsonb) as r;
select is((select count(*)::int from weeks), 12, 'twelve weeks by default');
select is((select format('%s/%s', joined, ended) from weeks order by week desc limit 1), '3/1',
  'this week: three joined, one ended (released)');
select is((select week from weeks order by week desc limit 1),
  date_trunc('week', private.nairobi_day(now()))::date, 'weeks start on Monday, this one last');
select is(pg_temp.as_('owner_a', format('select sum(joined)::text from public.school_enrolment_weeks(%L, %L)', pg_temp.w('school_a'), pg_temp.w('a1'))),
  '1', 'one branch: only its students');
select is(pg_temp.as_('owner_a', format('select count(*)::text from public.school_enrolment_weeks(%L, p_weeks => 4)', pg_temp.w('school_a'))),
  '4', 'as many weeks as asked');

select is(pg_temp.as_('owner_a', format('select format(''%%s/%%s/%%s/%%s'', passes, paid_kes, fees_kes, earned_kes) from public.school_revenue_months(%L) order by month desc limit 1', pg_temp.w('school_a'))),
  '1/700/10.50/389.50', 'this month: one pass, KES 700 paid, the school earned 700 - 300 - 10.50');
select is(pg_temp.as_('owner_a', format('select format(''%%s/%%s'', month, passes) from public.school_revenue_months(%L) order by month desc offset 1 limit 1', pg_temp.w('school_a'))),
  format('%s/1', (select last_month from cal)), 'last month: the other pass');
select is(pg_temp.as_('owner_a', format('select count(*)::text from public.school_revenue_months(%L)', pg_temp.w('school_a'))),
  '6', 'six months by default');

select is(pg_temp.as_('owner_a', format($$select format('%%s/%%s/%%s/%%s', students, active_week, passes, earned_kes) from public.school_branch_compare(%L) where branch_id = %L$$,
  pg_temp.w('school_a'), pg_temp.w('a1'))),
  '1/1/1/389.50', 'branch A1: one student who practised this week, one pass sold, what it earned');
select is(pg_temp.as_('owner_a', format($$select students::text from public.school_branch_compare(%L) where branch_id = %L$$,
  pg_temp.w('school_a'), pg_temp.w('a2'))),
  '1', 'branch A2: one student left, the other was released');
select is(pg_temp.as_('admin_a1', format($$select format('%%s/%%s/%%s', passes, coalesce(sold_kes::text, 'none'), coalesce(earned_kes::text, 'none')) from public.school_branch_compare(%L) where branch_id = %L$$,
  pg_temp.w('school_a'), pg_temp.w('a1'))),
  '1/none/none', 'an admin compares every branch, passes but never money');
select is(pg_temp.as_('admin_a1', format('select count(*)::text from public.school_branch_compare(%L)', pg_temp.w('school_a'))),
  '2', 'an admin sees every branch of the school');
select is(pg_temp.as_('staff', format($$select earned_kes::text from public.school_branch_compare(%L) where branch_id = %L$$,
  pg_temp.w('school_a'), pg_temp.w('a1'))),
  '389.50', 'staff see the money (the console)');

create temp table report as
  select tests.value_as(pg_temp.w('owner_a'), format('select public.school_report(%L, current_date)', pg_temp.w('school_a')))::jsonb as r;
select is((select format('%s/%s/%s/%s/%s', r ->> 'enrolled', r ->> 'joined', r ->> 'active', r ->> 'minutes', r ->> 'passes') from report),
  '3/3/1/15/1', 'this month: three enrolled and joined, one practised 15 minutes, one pass sold');
select is((select r #>> '{money,earned_kes}' from report), '389.50', 'the owner''s report has the money');
select is((select r ->> 'this_month' from report), 'true', 'and says the month is still running');
select is((select format('%s/%s', r #>> '{help,0,link_id}', r #>> '{help,0,reason}') from report),
  format('%s/inactive', (select id from a3_link)), 'who needs help: the one who has not practised');
select is((select r #>> '{top,0,link_id}' from report), pg_temp.w('link_a1'), 'the top learner practised');
select is((select count(*)::int from report, jsonb_array_elements(r -> 'help') as h where h ->> 'link_id' = pg_temp.w('link_a1')), 0,
  'and is not also on who needs help (under an hour)');
select is((select jsonb_array_length(r -> 'branches') from report), 2, 'branch by branch');
select is(pg_temp.as_('admin_a1', format($$select coalesce(public.school_report(%L, current_date) ->> 'money', 'none')$$, pg_temp.w('school_a'))),
  'none', 'an admin''s report has no money');
select is(pg_temp.as_('admin_a1', format($$select public.school_report(%L, current_date) #>> '{branches,0,earned_kes}'$$, pg_temp.w('school_a'))),
  '<null>', 'nor any branch''s');
select is(pg_temp.as_('owner_a', format($$select public.school_report(%L, %L) ->> 'passes'$$, pg_temp.w('school_a'), (select last_month from cal))),
  '1', 'last month''s report: the pass sold then');

-- ── Staff: conversion and money by month ───────────────────────────────
-- Learner free (made now, nothing done yet) sees an offer, opens Paystack's
-- checkout, then pays for their own pass.
select private.ingest_learner_events(pg_temp.w('learner_free')::uuid, now(),
  jsonb_build_array(pg_temp.ev('offer_shown', '{"payload": {"surface": "board_wall"}}')), now(), false);
select ok(exists (select 1 from public.learner_events
                   where user_id = pg_temp.w('learner_free')::uuid and kind = 'offer_shown'
                     and track_id = private.ensure_own_track(pg_temp.w('learner_free')::uuid)),
  'offer_shown is stored, on the learner''s own track');
insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, provider, provider_ref, status, created_at)
select pg_temp.w('learner_free')::uuid, p.id, 1200, 1200, 'paystack', 'dr_value_pending', 'failed', now() - interval '1 minute'
  from public.plans as p where p.code = 'learner_pass';
insert into public.payments (payer_user_id, plan_id, amount_kes, driverush_share_kes, fee_kes, provider, provider_ref,
                             status, created_at, settled_at)
select pg_temp.w('learner_free')::uuid, p.id, 1200, 1200, 18, 'paystack', 'dr_value_paid', 'succeeded', now(), now()
  from public.plans as p where p.code = 'learner_pass';

create temp table after as
  select tests.value_as(pg_temp.w('staff'), 'select public.admin_conversion(30)')::jsonb as c,
         tests.value_as(pg_temp.w('staff'),
           'select row_to_json(m)::text from public.admin_revenue_months(1) as m')::jsonb as m;
create function pg_temp.grew(p_path text[]) returns int language sql as $$
  select ((select c #>> p_path from after)::numeric - (select c #>> p_path from before)::numeric)::int
$$;
create function pg_temp.in_list(p_list text, p_key text, p_value text, p_field text) returns int language sql as $$
  select ((select (x ->> p_field)::numeric from after, jsonb_array_elements(c -> p_list) as x where x ->> p_key = p_value)
        - (select (x ->> p_field)::numeric from before, jsonb_array_elements(c -> p_list) as x where x ->> p_key = p_value))::int
$$;
select is(format('%s/%s/%s/%s', pg_temp.grew('{funnel,started}'), pg_temp.grew('{funnel,offered}'),
                 pg_temp.grew('{funnel,checkout}'), pg_temp.grew('{funnel,paid}')),
  '3/3/3/3', 'the funnel: learner free (offer, checkout, paid) and learners A1 and A2 (paid the school) each reach every step');
select is(pg_temp.in_list('surfaces', 'surface', 'board_wall', 'shown') || '/' || pg_temp.in_list('surfaces', 'surface', 'board_wall', 'bought_7d'),
  '1/1', 'by surface: one shown the board wall, and they bought within 7 days');
-- Learner A2's pass, early last month, is in the last 30 days only early in a month.
create temp table recent as
  select count(*) filter (where school_id is not null and settled_at >= now() - interval '30 days')::int as school_sales,
         count(*) filter (where created_at >= now() - interval '30 days')::int as started
    from public.payments where provider_ref like 'dr_value_%';
select is(pg_temp.in_list('channels', 'channel', 'direct', 'passes') || '/' || pg_temp.in_list('channels', 'channel', 'school_invite', 'passes'),
  '1/' || (select school_sales from recent), 'by channel: one direct pass, the school''s in the period through its invite');
select is(pg_temp.grew('{checkouts,started}') || '/' || pg_temp.grew('{checkouts,failed}'), (select started from recent) || '/1',
  'checkouts: every payment started in the period, one failed');
select is((select format('%s/%s/%s',
                (m ->> 'own_passes')::int - (select (m ->> 'own_passes')::int from before),
                (m ->> 'school_passes')::int - (select (m ->> 'school_passes')::int from before),
                (m ->> 'driverush_kes')::numeric - (select (m ->> 'driverush_kes')::numeric from before))
             from after),
  '1/1/1482.00', 'this month: one own pass, one school pass; DriveRush earned 1200 - 18 + 300');
select ok((select x ->> 'deal_percent' is not null
             from after, jsonb_array_elements(c -> 'schools') as x where x ->> 'school_id' = pg_temp.w('school_a')),
  'every live school, with the deal in force');

select * from finish();
rollback;
