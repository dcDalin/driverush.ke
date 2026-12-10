-- ===================================================
-- pgTAP: unit economics for the su (owner, 2026-12-10)
-- ===================================================
-- The raw figures the console's Unit economics page works its ratios from,
-- per customer category (direct learners, driving schools), on a known
-- fixture set in early 2020 so the full demo (2026) never falls in the
-- window. Then the spend, categories and targets: su only, validated,
-- audited.
--
-- The fixture (times are noon in Nairobi):
--   L1  Meta ad    own pass 1 Jan to 1 Feb (KES 1,200, fee 30), renewed
--                  1 Feb to 1 Mar (KES 1,200, fee 30), then gone
--   L2  direct     the KES 10 offer (list 1,200) 10 Jan to 10 Feb, never
--                  renewed, passed the test (a graduate)
--   L3  direct     the 3-month pass 15 Jan to 15 Apr (KES 3,000, fee 75)
--   L4  direct     paid 20 Jan, refunded
--   L5  TikTok ad  signed up 18 Feb, own pass 20 Feb to 20 Mar (KES 1,200)
--   school A       A1 paid 5 Jan to 5 Feb (DriveRush 300 of 700); A2 joined
--                  by itself 3 Feb to 3 Mar (DriveRush 474 of 900: the cut
--                  plus the KES 200 fee less 6)
--   spend          Meta 3,000 over 15 Jan to 13 Feb (30 days), TikTok
--                  2,900 over February, school sales 580, shared brand
--                  1,000, shared hosting 290 (all February)
-- The window is February 2020.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(46);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.as_(p_who text, p_sql text) returns text language sql as $$
  select tests.value_as(pg_temp.w(p_who), p_sql)
$$;
create function pg_temp.at(p_day date) returns timestamptz language sql as $$
  select p_day::timestamp at time zone 'Africa/Nairobi' + interval '12 hours'
$$;

-- A paid pass: the payment and the pass it bought, on the learner's own
-- track or the school's.
create function pg_temp.paid(
  p_user uuid, p_school uuid, p_plan text, p_amount integer, p_dr integer, p_fee numeric,
  p_from date, p_to date, p_offer uuid default null, p_list integer default null,
  p_self_enrol integer default 0, p_cover integer default 0
) returns uuid language plpgsql as $$
declare
  v_payment uuid;
  v_track uuid;
begin
  insert into public.payments (payer_user_id, school_id, plan_id, amount_kes, driverush_share_kes,
                               school_share_kes, fee_kes, self_enrol_fee_kes, self_enrol_cover_kes,
                               list_price_kes, price_offer_id, provider, provider_ref, status,
                               created_at, settled_at)
  select p_user, p_school, p.id, p_amount, p_dr, p_amount - p_dr, p_fee, p_self_enrol, p_cover,
         p_list, p_offer, 'paystack', 'dr_ue_' || gen_random_uuid(), 'succeeded',
         pg_temp.at(p_from) - interval '5 minutes', pg_temp.at(p_from)
    from public.plans as p where p.code = p_plan
  returning id into v_payment;
  if p_school is null then
    v_track := private.ensure_own_track(p_user);
  else
    insert into public.learner_tracks (user_id, school_id, copied_from)
    values (p_user, p_school, private.ensure_own_track(p_user))
    on conflict (user_id, school_id) where school_id is not null do update set chosen_at = now()
    returning id into v_track;
  end if;
  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source, payment_id)
  select p_user, v_track, p.id, pg_temp.at(p_from), pg_temp.at(p_to), 'payment', v_payment
    from public.plans as p where p.code = p_plan;
  return v_payment;
end;
$$;

create temp table ppl as
  select tests.make_persona('ue_l1') as l1, tests.make_persona('ue_l2') as l2,
         tests.make_persona('ue_l3') as l3, tests.make_persona('ue_l4') as l4,
         tests.make_persona('ue_l5') as l5;
update auth.users set created_at = pg_temp.at('2020-01-01') where id = (select l1 from ppl);
update auth.users set created_at = pg_temp.at('2020-01-08') where id = (select l2 from ppl);
update auth.users set created_at = pg_temp.at('2020-01-14') where id = (select l3 from ppl);
update auth.users set created_at = pg_temp.at('2020-01-19') where id = (select l4 from ppl);
update auth.users set created_at = pg_temp.at('2020-02-18') where id = (select l5 from ppl);
insert into public.learner_acquisition (user_id, utm_source, utm_medium, click_id, first_seen_at)
values ((select l1 from ppl), 'facebook', 'paid', 'fbclid', pg_temp.at('2020-01-01')),
       ((select l5 from ppl), 'tiktok', 'paid', 'ttclid', pg_temp.at('2020-02-18'));

create temp table offer as
  with o as (
    insert into public.price_offers (plan_id, price_kes, label, starts_at, ends_at)
    select p.id, 10, 'Test offer', pg_temp.at('2020-01-01'), pg_temp.at('2020-01-31')
      from public.plans as p where p.code = 'learner_pass'
    returning id
  ) select id from o;

select pg_temp.paid((select l1 from ppl), null, 'learner_pass', 1200, 1200, 30, '2020-01-01', '2020-02-01');
select pg_temp.paid((select l1 from ppl), null, 'learner_pass', 1200, 1200, 30, '2020-02-01', '2020-03-01');
select pg_temp.paid((select l2 from ppl), null, 'learner_pass', 10, 10, 0, '2020-01-10', '2020-02-10',
                    (select id from offer), 1200);
select pg_temp.paid((select l3 from ppl), null, 'learner_pass_3m', 3000, 3000, 75, '2020-01-15', '2020-04-15');
create temp table refunded as
  select pg_temp.paid((select l4 from ppl), null, 'learner_pass', 1200, 1200, 30, '2020-01-20', '2020-02-20') as id;
update public.payments set status = 'refunded' where id = (select id from refunded);
update public.learner_subscriptions set status = 'cancelled' where payment_id = (select id from refunded);
select pg_temp.paid((select l5 from ppl), null, 'learner_pass', 1200, 1200, 0, '2020-02-20', '2020-03-20');
select pg_temp.paid(pg_temp.w('learner_a1')::uuid, pg_temp.w('school_a')::uuid, 'school_pass', 700, 300, 10,
                    '2020-01-05', '2020-02-05');
select pg_temp.paid(pg_temp.w('learner_a2')::uuid, pg_temp.w('school_a')::uuid, 'school_pass', 900, 474, 12,
                    '2020-02-03', '2020-03-03', null, null, 200, 6);
-- L2 passed the NTSA test.
insert into public.learner_track_summary (track_id, user_id, test_result, test_result_day)
values (private.ensure_own_track((select l2 from ppl)), (select l2 from ppl), 'passed', '2020-02-12')
on conflict (track_id) do update set test_result = 'passed', test_result_day = '2020-02-12';

-- ── Spend, through the su's own functions ──────────────────────────────
create temp table cat as
  select tests.run_as(pg_temp.w('su'), $$select public.su_save_cost_category(null, 'UE Meta', 'acquisition', 'learners', 'ads_meta')$$)::uuid as meta,
         tests.run_as(pg_temp.w('su'), $$select public.su_save_cost_category(null, 'UE TikTok', 'acquisition', 'learners', 'ads_tiktok')$$)::uuid as tiktok,
         tests.run_as(pg_temp.w('su'), $$select public.su_save_cost_category(null, 'UE School sales', 'acquisition', 'schools')$$)::uuid as schools,
         tests.run_as(pg_temp.w('su'), $$select public.su_save_cost_category(null, 'UE Brand', 'acquisition', 'shared')$$)::uuid as brand,
         tests.run_as(pg_temp.w('su'), $$select public.su_save_cost_category(null, 'UE Hosting', 'running', 'shared')$$)::uuid as hosting;
select tests.run_as(pg_temp.w('su'), format($$select public.su_save_cost_entry(null, %L, '2020-01-15', '2020-02-13', 3000, 'launch')$$, (select meta from cat)));
select tests.run_as(pg_temp.w('su'), format($$select public.su_save_cost_entry(null, %L, '2020-02-01', '2020-02-29', 2900)$$, (select tiktok from cat)));
select tests.run_as(pg_temp.w('su'), format($$select public.su_save_cost_entry(null, %L, '2020-02-01', '2020-02-29', 580)$$, (select schools from cat)));
select tests.run_as(pg_temp.w('su'), format($$select public.su_save_cost_entry(null, %L, '2020-02-01', '2020-02-29', 1000)$$, (select brand from cat)));
select tests.run_as(pg_temp.w('su'), format($$select public.su_save_cost_entry(null, %L, '2020-02-01', '2020-02-29', 290)$$, (select hosting from cat)));

create temp table ue as
  select pg_temp.as_('su', $$select public.su_unit_economics('2020-02-01', '2020-02-29')::text$$)::jsonb as j;
create temp table l as select j -> 'now' -> 'learners' as j from ue;
create temp table s as select j -> 'now' -> 'schools' as j from ue;

-- ── Direct learners ────────────────────────────────────────────────────
select is((select j ->> 'mrr_start' from l)::numeric, 2210.00::numeric,
  'learner MRR before February: L1 1,200 + L2 10 + L3 3,000 / 3 (the refund counts nowhere)');
select is((select j ->> 'mrr_end' from l)::numeric, 3400.00::numeric,
  'learner MRR at its end: L1 renewed, L3, and L5 new');
select is((select format('%s/%s', j ->> 'accounts_start', j ->> 'accounts_end') from l), '3/3',
  'three paying learners at each end');
select is((select j -> 'movements' ->> 'new' from l)::numeric, 1200.00::numeric, 'new MRR: L5');
select is((select j -> 'movements' ->> 'churned' from l)::numeric, 10.00::numeric, 'churned MRR: L2''s offer month');
select is((select j -> 'movements' ->> 'expansion' from l)::numeric, 0.00::numeric, 'no expansion');
select is((select j ->> 'revenue' from l)::numeric,
  round(1200 + 10 * 9 / 31.0 + 3000 * 29 / 91.0 + 1200 * 10 / 29.0, 2),
  'revenue earned in February: each pass''s money spread over its days');
select is((select j ->> 'fees' from l)::numeric, round(30 + 75 * 29 / 91.0, 2),
  'Paystack fees DriveRush paid, spread the same way');
select is((select format('%s/%s/%s', j ->> 'passes_sold', j ->> 'new_accounts', j ->> 'paid_new_accounts') from l), '2/1/1',
  'two passes sold, one new paying learner, who came by a paid ad');
select is((select (j ->> 'signups')::int from l), 1, 'one sign-up in February (L5)');
select is((select j -> 'endings' from l),
  '{"decided": 2, "pending": 0, "decided_months": 2, "renewed": 1, "renewed_list": 1, "churned": 1, "graduated": 1, "offer_decided": 1, "offer_renewed_list": 0}'::jsonb,
  'two passes ended: L1 renewed at list, L2 left after passing (graduated churn)');
select is((select format('%s/%s', j ->> 'acq_own', j ->> 'paid_spend') from l), '4200.00/4200.00',
  'learner acquisition: 13 of Meta''s 30 days (1,300) and TikTok''s 2,900; all of it paid ads');
select is((select j ->> 'acq_shared' from l)::numeric, 500.00::numeric,
  'half the shared brand spend: one new paying learner each side');
select is((select j -> 'cash' from l),
  '{"at_list": 2400, "offer_lost": 0, "paid": 2400, "school_share": 0, "refunds": 0, "refund_count": 0, "fees": 30}'::jsonb,
  'February''s cash: L1''s renewal and L5, at list price');

-- ── Driving schools ────────────────────────────────────────────────────
select is((select format('%s/%s', j ->> 'mrr_start', j ->> 'mrr_end') from s), '300.00/474.00',
  'school A''s MRR: A1''s cut before, A2''s (with the self-enrolment fee) at the end');
select is((select j -> 'movements' ->> 'expansion' from s)::numeric, 174.00::numeric, 'the school grew by 174');
select is((select format('%s/%s/%s', j ->> 'accounts_start', j ->> 'lost_accounts', j ->> 'retained_mrr') from s), '1/0/474.00',
  'one school, none lost, all its MRR kept');
select is((select j ->> 'revenue' from s)::numeric, round(300 * 4 / 31.0 + 474 * 27 / 29.0, 2),
  'DriveRush''s school revenue earned in February');
select is((select format('%s/%s/%s', j ->> 'passes_sold', j ->> 'new_accounts', j ->> 'new_learners') from s), '1/0/1',
  'one school pass sold, no new school, one new paying learner through a school');
select is((select (j ->> 'self_enrol_kes')::int from s), 194, 'the self-enrolment fee DriveRush kept');
select is((select format('%s/%s', j ->> 'acq_own', j ->> 'acq_shared') from s), '580.00/500.00',
  'school acquisition: school sales and the other half of the brand spend');
select is((select (j ->> 'run_shared')::numeric + (select (j ->> 'run_shared')::numeric from l) from s), 290.00::numeric,
  'the shared hosting is split in full between the two');
select is((select j -> 'cash' ->> 'school_share' from s)::int, 426, 'the school''s share of February''s pass');

-- ── The window before, the months, the targets ─────────────────────────
select is((select j -> 'before' ->> 'from' from ue), '2020-01-03', 'the window before has the same 29 days');
select is((select jsonb_array_length(j -> 'months') from ue), 12, 'twelve months');
select is((select j -> 'months' -> 11 ->> 'month' from ue), '2020-02-01', 'the last month is the window''s');
select is((select j -> 'months' -> 10 -> 'learners' ->> 'new_accounts' from ue)::int, 3,
  'January: three new paying learners (L1, L2, L3; L4 was refunded)');
select is((select jsonb_array_length(j -> 'targets') from ue), 12, 'the twelve targets');
select is(pg_temp.as_('su', $$select (public.su_unit_economics('2020-02-01', '2020-02-29', p_alloc => 'none') -> 'now' -> 'learners' ->> 'acq_shared')$$),
  '0.00', 'split by none: shared spend stays out of each side');
select is(pg_temp.as_('su', $$select (public.su_unit_economics('2020-02-01', '2020-02-29', p_channel => 'ads_tiktok') -> 'now' -> 'learners' ->> 'acq_own')$$),
  '2900.00', 'one channel: only its spend');
select is(pg_temp.as_('su', $$select (public.su_unit_economics('2020-01-01', '2020-01-31', p_pricing => 'list') -> 'now' -> 'learners' ->> 'new_accounts')$$),
  '2', 'list price only: L2''s offer pass is left out');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.su_unit_economics('2020-02-01', '2020-01-01')$$), '22023',
  'a window that ends before it starts is refused');

-- ── Breakdown and personas ─────────────────────────────────────────────
create temp table bd as
  select pg_temp.as_('su', $$select public.su_unit_economics_breakdown('2020-02-01', '2020-02-29')::text$$)::jsonb as j;
select is((select c -> 'spend' from bd, jsonb_array_elements(j -> 'channels') as c where c ->> 'channel' = 'ads_tiktok')::numeric,
  2900.00::numeric, 'TikTok''s spend');
select is((select format('%s/%s', c ->> 'signups', c ->> 'new_accounts') from bd, jsonb_array_elements(j -> 'channels') as c
            where c ->> 'channel' = 'ads_tiktok'), '1/1', 'TikTok brought one sign-up who paid');
select is((select c ->> 'size' from bd, jsonb_array_elements(j -> 'cohorts' -> 'learners') as c where c ->> 'month' = '2020-01-01'),
  '3', 'January''s learner cohort');
select is((select c -> 'retained' -> 1 from bd, jsonb_array_elements(j -> 'cohorts' -> 'learners') as c where c ->> 'month' = '2020-01-01'),
  '2'::jsonb, 'a month on, L1 (renewed) and L3 (three months) still pay');
select is((select r ->> 'self_enrol_kes' from bd, jsonb_array_elements(j -> 'schools') as r
            where r ->> 'school_id' = pg_temp.w('school_a')), '194', 'school A in the ranking');
create temp table pe as
  select pg_temp.as_('su', $$select public.su_customer_personas('2020-01-01', '2020-02-29')::text$$)::jsonb as j;
select is((select (x ->> 'accounts')::int from pe, jsonb_array_elements(j -> 'personas') as x where x ->> 'persona' = 'graduate'),
  1, 'L2 is a graduate');
select is((select (x ->> 'accounts')::int from pe, jsonb_array_elements(j -> 'personas') as x where x ->> 'persona' = 'lapsed'),
  3, 'L1, L3 and L5 have lapsed');
select is((select (x ->> 'accounts')::int from pe, jsonb_array_elements(j -> 'personas') as x where x ->> 'persona' = 'shopper'),
  1, 'L4 (refunded) opened a checkout and never kept a pass');

-- ── Spend, categories and targets: rules and the audit ─────────────────
select is(tests.sqlstate_as(pg_temp.w('su'), format($$select public.su_save_cost_entry(null, %L, '2020-02-10', '2020-02-01', 100)$$, (select meta from cat))), 'P0001',
  'a range that ends before it starts is refused');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.su_save_cost_category(null, 'UE Meta', 'acquisition', 'learners')$$), 'P0001',
  'a second category with the same name is refused');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.su_save_cost_category(null, 'UE Visits', 'acquisition', 'schools', 'ads_meta')$$), 'P0001',
  'a channel on a schools category is refused');
select tests.run_as(pg_temp.w('su'), format('select public.su_archive_cost_category(%L, true)', (select tiktok from cat)));
select is(tests.sqlstate_as(pg_temp.w('su'), format($$select public.su_save_cost_entry(null, %L, '2020-03-01', '2020-03-31', 100)$$, (select tiktok from cat))), 'P0001',
  'an archived category takes no new spend');
select is(tests.sqlstate_as(pg_temp.w('su'), $$select public.su_save_economics_target('learners', 'ltv_cac', 3, 6)$$), 'P0001',
  'a "higher is better" target with its floor above it is refused');
select is((select count(*)::int from public.platform_audit_events
            where action in ('cost_category_added', 'cost_entry_added', 'cost_category_archived')
              and actor_id = pg_temp.w('su')::uuid), 11,
  'every category, entry and archive is in the audit trail');

select * from finish();
rollback;
