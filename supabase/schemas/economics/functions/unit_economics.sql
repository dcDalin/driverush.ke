-- ===================================================
-- FUNCTIONS: unit economics for the su (owner, 2026-12-10)
-- ===================================================
-- The console's Unit economics page reads these. They return the raw
-- ingredients (shillings, accounts, counts) per customer category; the
-- ratios (ARPA, churn, LTV, CAC, payback ...) are worked out from them in
-- one place, app/lib/console/unit-economics.ts, which also says how.
--
-- Two customer categories, never only blended (owner, 2026-12-10):
--   learners  a learner on DriveRush's own pass (payments.school_id null):
--             the learner is the account
--   schools   a driving school: the school is the account, its revenue is
--             DriveRush's share of every pass its learners pay (the deal's
--             cut, plus the self-enrolment fee of a learner who joined by
--             its code)
--
-- Money is DriveRush's share (payments.driverush_share_kes) of succeeded
-- payments; refunded ones count nowhere but the refunds. Grants and
-- referral days are not revenue. A pass's money is earned evenly over its
-- days (Nairobi); MRR is a snapshot: each pass running at the moment counts
-- its money divided by its months.
--
-- Filters (every function):
--   p_channel  how a learner first came (friend, ads_meta, ads_tiktok,
--              campaign, direct): learners only
--   p_school   one school: schools only
--   p_pricing  all, list (no offer passes) or offer (only offer passes):
--              learners only (a school's price is never discounted)
--   p_grace    days after a pass ends in which a new one counts as a renewal
--   p_alloc    how shared spend is split between the two: accounts (new
--              paying learners each side), revenue, or none (shared spend
--              stays in the blended figures only)

-- Every paid pass with what it earned DriveRush, under the filters.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ue_window, su_unit_economics_breakdown, su_customer_personas
create or replace function private.ue_passes(p_channel text, p_school uuid, p_pricing text)
returns table (
  pass_id uuid,
  payment_id uuid,
  user_id uuid,
  school_id uuid,
  segment text,
  starts_at timestamptz,
  ends_at timestamptz,
  start_day date,
  end_day date,
  days integer,
  months integer,
  net numeric,
  fee numeric,
  amount integer,
  school_share integer,
  list_lost integer,
  offer boolean,
  self_enrol_kes integer,
  code_joined boolean,
  channel text,
  settled_at timestamptz,
  refunded boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select s.id as pass_id, p.id as payment_id, s.user_id, p.school_id,
           case when p.school_id is null then 'learners' else 'schools' end as segment,
           s.starts_at, s.ends_at,
           private.nairobi_day(s.starts_at) as start_day,
           private.nairobi_day(s.ends_at) as end_day,
           p.driverush_share_kes::numeric as net,
           case when p.school_id is null then coalesce(p.fee_kes, 0) else 0 end::numeric as fee,
           p.amount_kes as amount, p.school_share_kes as school_share,
           case when p.price_offer_id is not null
                then greatest(coalesce(p.list_price_kes, p.amount_kes) - p.amount_kes, 0) else 0 end as list_lost,
           p.price_offer_id is not null as offer,
           p.self_enrol_fee_kes - p.self_enrol_cover_kes as self_enrol_kes,
           p.settled_at, p.status = 'refunded' as refunded,
           case
             when p.school_id is not null then
               coalesce((select 'school_' || l.source::text
                           from public.school_student_links as l
                          where l.school_id = p.school_id and l.user_id = s.user_id
                          order by l.starts_at desc nulls last limit 1), 'school_invite')
             when pr.referred_by is not null then 'friend'
             else private.acquisition_channel(ac)
           end as channel
      from public.learner_subscriptions as s
      join public.payments as p on p.id = s.payment_id
      left join public.profiles as pr on pr.id = s.user_id
      left join public.learner_acquisition as ac on ac.user_id = s.user_id
     where s.source = 'payment' and p.status in ('succeeded', 'refunded')
  )
  select b.pass_id, b.payment_id, b.user_id, b.school_id, b.segment, b.starts_at, b.ends_at,
         b.start_day, b.end_day,
         greatest(b.end_day - b.start_day, 1),
         greatest(round((b.end_day - b.start_day) / 30.4375)::integer, 1),
         b.net, b.fee, b.amount, b.school_share, b.list_lost, b.offer, b.self_enrol_kes,
         b.channel = 'school_school_code', b.channel, b.settled_at, b.refunded
    from base as b
   where (b.segment = 'learners' or p_school is null or b.school_id = p_school)
     and (b.segment = 'schools' or p_channel is null or b.channel = p_channel)
     and (b.segment = 'schools' or coalesce(p_pricing, 'all') = 'all'
          or (p_pricing = 'list' and not b.offer) or (p_pricing = 'offer' and b.offer));
$$;

-- One window of Nairobi days (both ends included), per customer category:
-- MRR and accounts at its start and end, MRR movements between them, money
-- earned in it, new accounts, pass endings and renewals (learners), schools
-- lost and kept (schools), spend, the cash bridge from list price to what
-- DriveRush keeps, and the leaks. Raw figures; the ratios are the app's.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; the su reads call it)
-- Callers: su_unit_economics
create or replace function private.ue_window(
  p_from date,
  p_to date,
  p_channel text,
  p_school uuid,
  p_pricing text,
  p_grace integer,
  p_alloc text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_start timestamptz := p_from::timestamp at time zone 'Africa/Nairobi';
  v_endx timestamptz := (p_to + 1)::timestamp at time zone 'Africa/Nairobi';
  v_end timestamptz;
  v_snap_start timestamptz;
  v_snap_end timestamptz;
  v_grace interval := make_interval(days => least(greatest(coalesce(p_grace, 14), 0), 90));
  v_result jsonb;
begin
  v_end := least(v_now, v_endx);
  v_snap_start := v_start - interval '1 second';
  v_snap_end := greatest(v_end, v_start) - interval '1 second';

  with ps as (
    select * from private.ue_passes(p_channel, p_school, p_pricing)
  ),
  live as (
    select * from ps where not ps.refunded
  ),
  -- Each account's MRR just before the window and at its end.
  acc as (
    select l.segment,
           case when l.segment = 'learners' then l.user_id else l.school_id end as acct,
           coalesce(sum(l.net / l.months) filter (where l.starts_at <= v_snap_start and l.ends_at > v_snap_start), 0) as mrr_start,
           coalesce(sum(l.net / l.months) filter (where l.starts_at <= v_snap_end and l.ends_at > v_snap_end), 0) as mrr_end,
           bool_or(l.starts_at <= v_snap_start) as had_before,
           min(l.settled_at) as first_paid_at
      from live as l
     group by 1, 2
  ),
  seg as (
    select a.segment,
           sum(a.mrr_start) as mrr_start, sum(a.mrr_end) as mrr_end,
           count(*) filter (where a.mrr_start > 0) as accounts_start,
           count(*) filter (where a.mrr_end > 0) as accounts_end,
           coalesce(sum(a.mrr_end) filter (where a.mrr_start = 0 and a.mrr_end > 0 and not a.had_before), 0) as mv_new,
           coalesce(sum(a.mrr_end) filter (where a.mrr_start = 0 and a.mrr_end > 0 and a.had_before), 0) as mv_reactivated,
           coalesce(sum(a.mrr_end - a.mrr_start) filter (where a.mrr_start > 0 and a.mrr_end > a.mrr_start), 0) as mv_expansion,
           coalesce(sum(a.mrr_start - a.mrr_end) filter (where a.mrr_end > 0 and a.mrr_start > a.mrr_end), 0) as mv_contraction,
           coalesce(sum(a.mrr_start) filter (where a.mrr_start > 0 and a.mrr_end = 0), 0) as mv_churned,
           count(*) filter (where a.mrr_start > 0 and a.mrr_end = 0) as lost_accounts,
           coalesce(sum(a.mrr_end) filter (where a.mrr_start > 0), 0) as retained_mrr,
           count(*) filter (where a.first_paid_at >= v_start and a.first_paid_at < v_endx) as new_accounts
      from acc as a
     group by a.segment
  ),
  earned as (
    select l.segment,
           sum(l.net * greatest(least(l.end_day, p_to + 1) - greatest(l.start_day, p_from), 0) / l.days) as revenue,
           sum(l.fee * greatest(least(l.end_day, p_to + 1) - greatest(l.start_day, p_from), 0) / l.days) as fees,
           count(*) filter (where l.settled_at >= v_start and l.settled_at < v_endx) as passes_sold,
           count(*) filter (where l.settled_at >= v_start and l.settled_at < v_endx and l.offer) as offer_passes,
           count(*) filter (where l.settled_at >= v_start and l.settled_at < v_endx and l.code_joined) as code_joined_passes,
           coalesce(sum(l.self_enrol_kes) filter (where l.settled_at >= v_start and l.settled_at < v_endx), 0) as self_enrol_kes,
           count(*) filter (where l.months > 1 and l.settled_at >= v_start and l.settled_at < v_endx) as long_passes
      from live as l
     group by l.segment
  ),
  -- Learners first paying through a school in the window (the school side's
  -- new paying learners, for splitting shared spend by accounts).
  school_learners as (
    select count(*) as n from (
      select l.user_id from live as l where l.segment = 'schools'
       group by l.user_id having min(l.settled_at) >= v_start and min(l.settled_at) < v_endx) as x
  ),
  -- Own passes that ended in the window, and what came after.
  endings as (
    select l.pass_id, l.user_id, l.months, l.offer,
           l.ends_at + v_grace <= v_now as decided,
           nxt.offer_id, nxt.pass_id as next_id,
           exists (select 1 from public.learner_track_summary as t
                    where t.user_id = l.user_id
                      and (t.test_result = 'passed'
                           or (t.ready_at is not null and t.ready_at <= l.ends_at + v_grace))) as graduated
      from live as l
      left join lateral (
        select s2.id as pass_id, p2.price_offer_id as offer_id
          from public.learner_subscriptions as s2
          join public.payments as p2 on p2.id = s2.payment_id
         where s2.user_id = l.user_id and s2.id <> l.pass_id and p2.status = 'succeeded'
           and s2.starts_at > l.starts_at and s2.starts_at <= l.ends_at + v_grace
         order by s2.starts_at limit 1
      ) as nxt on true
     where l.segment = 'learners' and l.ends_at >= v_start and l.ends_at < v_end
  ),
  ending_figures as (
    select count(*) filter (where e.decided) as decided,
           count(*) filter (where not e.decided) as pending,
           coalesce(sum(e.months) filter (where e.decided), 0) as decided_months,
           count(*) filter (where e.decided and e.next_id is not null) as renewed,
           count(*) filter (where e.decided and e.next_id is not null and e.offer_id is null) as renewed_list,
           count(*) filter (where e.decided and e.next_id is null) as churned,
           count(*) filter (where e.decided and e.next_id is null and e.graduated) as graduated,
           count(*) filter (where e.decided and e.offer) as offer_decided,
           count(*) filter (where e.decided and e.offer and e.next_id is not null and e.offer_id is null) as offer_renewed_list
      from endings as e
  ),
  spend as (
    select coalesce(sum(s.amount_kes) filter (where s.kind = 'acquisition' and (
             (s.segment = 'learners' and (p_channel is null or s.channel = p_channel))
             or (p_channel is not null and s.segment = 'shared' and s.channel = p_channel))), 0) as acq_learners,
           coalesce(sum(s.amount_kes) filter (where s.kind = 'acquisition' and s.segment = 'schools'), 0) as acq_schools,
           coalesce(sum(s.amount_kes) filter (where s.kind = 'acquisition' and s.segment = 'shared'
                                                 and p_channel is null), 0) as acq_shared,
           coalesce(sum(s.amount_kes) filter (where s.kind = 'acquisition' and s.segment <> 'schools'
                                                 and s.channel in ('ads_meta', 'ads_tiktok')
                                                 and (p_channel is null or s.channel = p_channel)), 0) as paid_learners,
           coalesce(sum(s.amount_kes) filter (where s.kind = 'running' and s.segment = 'learners'), 0) as run_learners,
           coalesce(sum(s.amount_kes) filter (where s.kind = 'running' and s.segment = 'schools'), 0) as run_schools,
           coalesce(sum(s.amount_kes) filter (where s.kind = 'running' and s.segment = 'shared'), 0) as run_shared
      from private.ue_spend(p_from, p_to) as s
  ),
  paid_new as (
    select count(*) as n from acc as a
      join (select distinct on (l.user_id) l.user_id, l.channel from live as l
             where l.segment = 'learners' order by l.user_id, l.settled_at) as f on f.user_id = a.acct
     where a.segment = 'learners' and a.first_paid_at >= v_start and a.first_paid_at < v_endx
       and f.channel in ('ads_meta', 'ads_tiktok')
  ),
  signups as (
    select count(*) as n
      from auth.users as u
      left join public.profiles as pr on pr.id = u.id
      left join public.learner_acquisition as ac on ac.user_id = u.id
     where u.created_at >= v_start and u.created_at < v_endx
       and exists (select 1 from public.learner_tracks as t where t.user_id = u.id and t.school_id is null)
       and (p_channel is null
            or (case when pr.referred_by is not null then 'friend' else private.acquisition_channel(ac) end) = p_channel)
  ),
  -- Cash in the window (by the day each payment settled).
  cash as (
    select p.segment,
           coalesce(sum(p.amount + p.list_lost), 0) as at_list,
           coalesce(sum(p.list_lost), 0) as offer_lost,
           coalesce(sum(p.amount), 0) as paid,
           coalesce(sum(p.school_share), 0) as school_share,
           coalesce(sum(p.net) filter (where p.refunded), 0) as refunds,
           count(*) filter (where p.refunded) as refund_count,
           coalesce(sum(p.fee) filter (where not p.refunded), 0) as fees
      from ps as p
     where p.settled_at >= v_start and p.settled_at < v_endx
     group by p.segment
  ),
  abandoned as (
    select p.school_id is not null as school, count(distinct p.payer_user_id) as people,
           count(*) as checkouts, coalesce(sum(p.amount_kes), 0) as kes
      from public.payments as p
     where p.created_at >= v_start and p.created_at < v_endx
       and p.status in ('pending', 'failed') and p.created_at < v_now - interval '1 hour'
       and (p_school is null or p.school_id is null or p.school_id = p_school)
       and not exists (select 1 from public.payments as q
                        where q.payer_user_id = p.payer_user_id and q.status = 'succeeded'
                          and q.created_at >= p.created_at)
     group by 1
  ),
  shares as (
    select coalesce((select se.new_accounts from seg as se where se.segment = 'learners'), 0) as new_l,
           (select n from school_learners) as new_s,
           coalesce((select e.revenue from earned as e where e.segment = 'learners'), 0) as rev_l,
           coalesce((select e.revenue from earned as e where e.segment = 'schools'), 0) as rev_s
  ),
  split as (
    select case coalesce(p_alloc, 'accounts')
             when 'none' then null
             when 'revenue' then case when sh.rev_l + sh.rev_s > 0 then sh.rev_l / (sh.rev_l + sh.rev_s) else 0.5 end
             else case when sh.new_l + sh.new_s > 0 then sh.new_l::numeric / (sh.new_l + sh.new_s) else 0.5 end
           end as acq_l,
           case when coalesce(p_alloc, 'accounts') = 'none' then null
                when sh.rev_l + sh.rev_s > 0 then sh.rev_l / (sh.rev_l + sh.rev_s) else 0.5 end as run_l
      from shares as sh
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'days', (p_to - p_from + 1),
    'elapsed_days', greatest(round(extract(epoch from (v_end - v_start)) / 86400)::integer, 0),
    'split', (select jsonb_build_object('by', coalesce(p_alloc, 'accounts'),
                                         'acquisition_learners', round(sp.acq_l, 4),
                                         'running_learners', round(sp.run_l, 4)) from split as sp),
    'learners', (
      select jsonb_build_object(
        'mrr_start', round(coalesce(se.mrr_start, 0), 2), 'mrr_end', round(coalesce(se.mrr_end, 0), 2),
        'accounts_start', coalesce(se.accounts_start, 0), 'accounts_end', coalesce(se.accounts_end, 0),
        'movements', jsonb_build_object('new', round(coalesce(se.mv_new, 0), 2),
                                        'reactivated', round(coalesce(se.mv_reactivated, 0), 2),
                                        'expansion', round(coalesce(se.mv_expansion, 0), 2),
                                        'contraction', round(coalesce(se.mv_contraction, 0), 2),
                                        'churned', round(coalesce(se.mv_churned, 0), 2)),
        'revenue', round(coalesce(er.revenue, 0), 2), 'fees', round(coalesce(er.fees, 0), 2),
        'passes_sold', coalesce(er.passes_sold, 0), 'offer_passes', coalesce(er.offer_passes, 0),
        'long_passes', coalesce(er.long_passes, 0),
        'new_accounts', coalesce(se.new_accounts, 0),
        'paid_new_accounts', (select n from paid_new),
        'signups', (select n from signups),
        'endings', (select to_jsonb(f) from ending_figures as f),
        'acq_own', round(sp.acq_learners, 2), 'acq_shared', round(sp.acq_shared * coalesce(sl.acq_l, 0), 2),
        'paid_spend', round(sp.paid_learners, 2),
        'run_own', round(sp.run_learners, 2), 'run_shared', round(sp.run_shared * coalesce(sl.run_l, 0), 2),
        'cash', coalesce((select to_jsonb(c) - 'segment' from cash as c where c.segment = 'learners'), '{}'::jsonb),
        'abandoned', coalesce((select to_jsonb(ab) - 'school' from abandoned as ab where not ab.school), '{}'::jsonb))
        from spend as sp cross join split as sl
        left join seg as se on se.segment = 'learners'
        left join earned as er on er.segment = 'learners'),
    'schools', (
      select jsonb_build_object(
        'mrr_start', round(coalesce(se.mrr_start, 0), 2), 'mrr_end', round(coalesce(se.mrr_end, 0), 2),
        'accounts_start', coalesce(se.accounts_start, 0), 'accounts_end', coalesce(se.accounts_end, 0),
        'movements', jsonb_build_object('new', round(coalesce(se.mv_new, 0), 2),
                                        'reactivated', round(coalesce(se.mv_reactivated, 0), 2),
                                        'expansion', round(coalesce(se.mv_expansion, 0), 2),
                                        'contraction', round(coalesce(se.mv_contraction, 0), 2),
                                        'churned', round(coalesce(se.mv_churned, 0), 2)),
        'lost_accounts', coalesce(se.lost_accounts, 0),
        'retained_mrr', round(coalesce(se.retained_mrr, 0), 2),
        'revenue', round(coalesce(er.revenue, 0), 2),
        'passes_sold', coalesce(er.passes_sold, 0),
        'code_joined_passes', coalesce(er.code_joined_passes, 0),
        'self_enrol_kes', coalesce(er.self_enrol_kes, 0),
        'new_accounts', coalesce(se.new_accounts, 0),
        'new_learners', (select n from school_learners),
        'handed_over', (select count(*) from public.schools as sc
                         where sc.status <> 'setup' and sc.created_at >= v_start and sc.created_at < v_endx
                           and (p_school is null or sc.id = p_school)),
        'acq_own', round(sp.acq_schools, 2),
        'acq_shared', round(sp.acq_shared * (1 - coalesce(sl.acq_l, 1)), 2),
        'run_own', round(sp.run_schools, 2),
        'run_shared', round(sp.run_shared * (1 - coalesce(sl.run_l, 1)), 2),
        'cash', coalesce((select to_jsonb(c) - 'segment' from cash as c where c.segment = 'schools'), '{}'::jsonb),
        'abandoned', coalesce((select to_jsonb(ab) - 'school' from abandoned as ab where ab.school), '{}'::jsonb),
        'lost', coalesce((select jsonb_agg(jsonb_build_object('school_id', sc.id, 'name', sc.name,
                                                              'mrr_start', round(a.mrr_start, 2))
                                           order by a.mrr_start desc)
                            from acc as a join public.schools as sc on sc.id = a.acct
                           where a.segment = 'schools' and a.mrr_start > 0 and a.mrr_end = 0), '[]'::jsonb))
        from spend as sp cross join split as sl
        left join seg as se on se.segment = 'schools'
        left join earned as er on er.segment = 'schools'),
    'shared', (select jsonb_build_object('acquisition', round(sp.acq_shared, 2), 'running', round(sp.run_shared, 2))
                 from spend as sp)
  ) into v_result;
  return v_result;
end;
$$;

-- The page's headline read: the window and the one before it (same length),
-- twelve months up to the window's last month, and the targets.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_unit_economics(
  p_from date,
  p_to date,
  p_channel text default null,
  p_school uuid default null,
  p_pricing text default 'all',
  p_grace integer default 14,
  p_alloc text default 'accounts'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer;
  v_first date;
  v_months jsonb := '[]'::jsonb;
  v_m date;
  v_today date := private.nairobi_day(now());
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3660 then
    raise exception 'bad_window' using errcode = '22023';
  end if;
  if coalesce(p_pricing, 'all') not in ('all', 'list', 'offer')
     or coalesce(p_alloc, 'accounts') not in ('accounts', 'revenue', 'none')
     or (p_channel is not null and p_channel not in ('friend', 'ads_meta', 'ads_tiktok', 'campaign', 'direct')) then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_days := p_to - p_from + 1;
  v_first := (date_trunc('month', least(p_to, v_today)) - interval '11 months')::date;

  for i in 0..11 loop
    v_m := (v_first + make_interval(months => i))::date;
    v_months := v_months || jsonb_build_array(
      private.ue_window(v_m, least((v_m + interval '1 month')::date - 1, p_to),
                        p_channel, p_school, p_pricing, p_grace, p_alloc)
      || jsonb_build_object('month', v_m));
  end loop;

  return jsonb_build_object(
    'now', private.ue_window(p_from, p_to, p_channel, p_school, p_pricing, p_grace, p_alloc),
    'before', private.ue_window(p_from - v_days, p_from - 1, p_channel, p_school, p_pricing, p_grace, p_alloc),
    'months', v_months,
    'targets', coalesce((select jsonb_agg(to_jsonb(t) - 'updated_by' order by t.segment, t.metric)
                           from public.economics_targets as t), '[]'::jsonb),
    'first_paid_at', (select min(p.settled_at) from public.payments as p where p.status = 'succeeded')
  );
end;
$$;

-- The deeper cuts for a window: learners by how they first came (with that
-- channel's spend), every school ranked, and cohorts (learners by the month
-- they first paid, schools by the month they first earned): how many still
-- pay 0 to 5 months on, and what they have brought in so far.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_unit_economics_breakdown(
  p_from date,
  p_to date,
  p_school uuid default null,
  p_pricing text default 'all',
  p_grace integer default 14
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_start timestamptz;
  v_endx timestamptz;
  v_end timestamptz;
  v_snap_start timestamptz;
  v_snap_end timestamptz;
  v_grace interval := make_interval(days => least(greatest(coalesce(p_grace, 14), 0), 90));
  v_this_month date := date_trunc('month', private.nairobi_day(now()))::date;
  v_first_cohort date;
  v_result jsonb;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3660 then
    raise exception 'bad_window' using errcode = '22023';
  end if;
  if coalesce(p_pricing, 'all') not in ('all', 'list', 'offer') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_start := p_from::timestamp at time zone 'Africa/Nairobi';
  v_endx := (p_to + 1)::timestamp at time zone 'Africa/Nairobi';
  v_end := least(v_now, v_endx);
  v_snap_start := v_start - interval '1 second';
  v_snap_end := greatest(v_end, v_start) - interval '1 second';
  v_first_cohort := (date_trunc('month', least(p_to, private.nairobi_day(v_now))) - interval '11 months')::date;

  with live as (
    select * from private.ue_passes(null, p_school, p_pricing) as x where not x.refunded
  ),
  own as (
    select * from live where live.segment = 'learners'
  ),
  firsts as (
    select distinct on (o.user_id) o.user_id, o.channel, o.settled_at as first_paid_at
      from own as o order by o.user_id, o.settled_at
  ),
  chan_users as (
    select u.id as user_id, u.created_at,
           case when pr.referred_by is not null then 'friend' else private.acquisition_channel(ac) end as channel
      from auth.users as u
      left join public.profiles as pr on pr.id = u.id
      left join public.learner_acquisition as ac on ac.user_id = u.id
     where u.created_at >= v_start and u.created_at < v_endx
       and exists (select 1 from public.learner_tracks as t where t.user_id = u.id and t.school_id is null)
  ),
  ends as (
    select o.channel, o.ends_at + v_grace <= v_now as decided,
           exists (select 1 from public.learner_subscriptions as s2
                     join public.payments as p2 on p2.id = s2.payment_id
                    where s2.user_id = o.user_id and s2.id <> o.pass_id and p2.status = 'succeeded'
                      and s2.starts_at > o.starts_at and s2.starts_at <= o.ends_at + v_grace) as renewed,
           exists (select 1 from public.learner_track_summary as t
                    where t.user_id = o.user_id
                      and (t.test_result = 'passed' or (t.ready_at is not null and t.ready_at <= o.ends_at + v_grace))) as graduated,
           o.months
      from own as o where o.ends_at >= v_start and o.ends_at < v_end
  ),
  chan_spend as (
    select s.channel, sum(s.amount_kes) as spend
      from private.ue_spend(p_from, p_to) as s
     where s.kind = 'acquisition' and s.segment <> 'schools' and s.channel is not null
     group by s.channel
  ),
  school_rows as (
    select sc.id, sc.name, sc.slug, sc.status,
           coalesce(sum(l.net / l.months) filter (where l.starts_at <= v_snap_start and l.ends_at > v_snap_start), 0) as mrr_start,
           coalesce(sum(l.net / l.months) filter (where l.starts_at <= v_snap_end and l.ends_at > v_snap_end), 0) as mrr_end,
           coalesce(sum(l.net * greatest(least(l.end_day, p_to + 1) - greatest(l.start_day, p_from), 0) / l.days), 0) as revenue,
           count(l.pass_id) filter (where l.settled_at >= v_start and l.settled_at < v_endx) as passes,
           count(distinct l.user_id) filter (where l.settled_at >= v_start and l.settled_at < v_endx) as payers,
           count(l.pass_id) filter (where l.settled_at >= v_start and l.settled_at < v_endx and l.code_joined) as code_joined,
           coalesce(sum(l.self_enrol_kes) filter (where l.settled_at >= v_start and l.settled_at < v_endx), 0) as self_enrol_kes,
           coalesce(sum(l.net), 0) as lifetime_kes,
           min(l.settled_at) as first_earned_at,
           count(distinct date_trunc('month', l.start_day)) as months_earning
      from public.schools as sc
      left join live as l on l.school_id = sc.id
     where sc.status <> 'setup' and (p_school is null or sc.id = p_school)
     group by sc.id, sc.name, sc.slug, sc.status
  ),
  cohort_l as (
    select date_trunc('month', private.nairobi_day(f.first_paid_at))::date as cohort, f.user_id, f.first_paid_at
      from firsts as f
     where f.first_paid_at >= v_first_cohort::timestamp at time zone 'Africa/Nairobi'
  ),
  cohort_s as (
    select date_trunc('month', private.nairobi_day(min(l.settled_at)))::date as cohort, l.school_id
      from live as l where l.segment = 'schools'
     group by l.school_id
    having min(l.settled_at) >= v_first_cohort::timestamp at time zone 'Africa/Nairobi'
  )
  select jsonb_build_object(
    'channels', (
      select jsonb_agg(jsonb_build_object(
               'channel', k.channel,
               'spend', round(coalesce((select cs.spend from chan_spend as cs where cs.channel = k.channel), 0), 2),
               'signups', (select count(*) from chan_users as cu where cu.channel = k.channel),
               'new_accounts', (select count(*) from firsts as f where f.channel = k.channel
                                 and f.first_paid_at >= v_start and f.first_paid_at < v_endx),
               'accounts_end', (select count(distinct o.user_id) from own as o where o.channel = k.channel
                                 and o.starts_at <= v_snap_end and o.ends_at > v_snap_end),
               'mrr_end', round(coalesce((select sum(o.net / o.months) from own as o where o.channel = k.channel
                                 and o.starts_at <= v_snap_end and o.ends_at > v_snap_end), 0), 2),
               'revenue', round(coalesce((select sum(o.net * greatest(least(o.end_day, p_to + 1) - greatest(o.start_day, p_from), 0) / o.days)
                                            from own as o where o.channel = k.channel), 0), 2),
               'fees', round(coalesce((select sum(o.fee * greatest(least(o.end_day, p_to + 1) - greatest(o.start_day, p_from), 0) / o.days)
                                         from own as o where o.channel = k.channel), 0), 2),
               'decided', (select count(*) from ends as e where e.channel = k.channel and e.decided),
               'decided_months', (select coalesce(sum(e.months), 0) from ends as e where e.channel = k.channel and e.decided),
               'churned', (select count(*) from ends as e where e.channel = k.channel and e.decided and not e.renewed),
               'graduated', (select count(*) from ends as e where e.channel = k.channel and e.decided
                              and not e.renewed and e.graduated))
             order by k.ord)
        from unnest(array['ads_meta', 'ads_tiktok', 'campaign', 'friend', 'direct']) with ordinality as k(channel, ord)),
    'schools', coalesce((
      select jsonb_agg(jsonb_build_object(
               'school_id', r.id, 'name', r.name, 'slug', r.slug, 'status', r.status,
               'mrr_start', round(r.mrr_start, 2), 'mrr_end', round(r.mrr_end, 2),
               'revenue', round(r.revenue, 2), 'passes', r.passes, 'payers', r.payers,
               'code_joined', r.code_joined, 'self_enrol_kes', r.self_enrol_kes,
               'lifetime_kes', round(r.lifetime_kes, 2), 'first_earned_at', r.first_earned_at,
               'months_earning', r.months_earning, 'deal_percent', private.deal_percent(r.id))
             order by r.mrr_end desc, r.revenue desc, r.name)
        from school_rows as r), '[]'::jsonb),
    'cohorts', jsonb_build_object(
      'learners', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'month', c.cohort, 'size', c.size, 'revenue', round(c.revenue, 2),
                 'retained', (select jsonb_agg(
                                case when k = 0 then c.size
                                     when (c.cohort + make_interval(months => k + 1, days => 2))::timestamp
                                            at time zone 'Africa/Nairobi' > v_now then null
                                     else (select count(*) from cohort_l as cl
                                            where cl.cohort = c.cohort
                                              and exists (select 1 from own as o
                                                           where o.user_id = cl.user_id
                                                             and o.starts_at <= cl.first_paid_at + make_interval(months => k, days => 2)
                                                             and o.ends_at > cl.first_paid_at + make_interval(months => k, days => 2))) end
                                order by k)
                                from generate_series(0, 5) as k))
               order by c.cohort)
          from (select cl.cohort, count(distinct cl.user_id) as size,
                       (select coalesce(sum(o.net), 0) from own as o
                         where o.user_id in (select x.user_id from cohort_l as x where x.cohort = cl.cohort)) as revenue
                  from cohort_l as cl group by cl.cohort) as c), '[]'::jsonb),
      'schools', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'month', c.cohort, 'size', c.size, 'revenue', round(c.revenue, 2),
                 'retained', (select jsonb_agg(
                                case when (c.cohort + make_interval(months => k)) > v_this_month then null
                                     else (select count(distinct cs.school_id) from cohort_s as cs
                                             join live as l on l.school_id = cs.school_id and l.segment = 'schools'
                                            where cs.cohort = c.cohort
                                              and l.start_day < (c.cohort + make_interval(months => k + 1))::date
                                              and l.end_day > (c.cohort + make_interval(months => k))::date) end
                                order by k)
                                from generate_series(0, 5) as k))
               order by c.cohort)
          from (select cs.cohort, count(*) as size,
                       (select coalesce(sum(l.net), 0) from live as l
                         where l.segment = 'schools'
                           and l.school_id in (select x.school_id from cohort_s as x where x.cohort = cs.cohort)) as revenue
                  from cohort_s as cs group by cs.cohort) as c), '[]'::jsonb))
  ) into v_result;
  return v_result;
end;
$$;

-- Who the direct learners are, by what they do (owner, 2026-12-10:
-- behaviour only, no questions). Every learner who signed up or held an
-- own pass in the window gets one persona, the first rule that fits:
--   crammer    test date within 30 days of their first payment, or 80% of
--              their practice in one 14-day stretch
--   graduate   passed the test or got ready, and no pass running now
--   bargain    paid, but only ever at an offer price
--   steady     8 or more practice days a month, and renewed
--   lapsed     paid, no pass now, quiet 30 days, not ready
--   other      every other payer
--   shopper    never paid, but saw an offer or a wall or opened a checkout
--   browser    never paid and never saw an offer
-- Per persona: accounts, money, pass months, renewers, days to pay, time
-- per course, how they came, the test results.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Unit economics page (session)
create or replace function private.su_customer_personas(
  p_from date,
  p_to date,
  p_channel text default null,
  p_pricing text default 'all'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_start timestamptz;
  v_endx timestamptz;
  v_result jsonb;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 3660 then
    raise exception 'bad_window' using errcode = '22023';
  end if;
  if coalesce(p_pricing, 'all') not in ('all', 'list', 'offer')
     or (p_channel is not null and p_channel not in ('friend', 'ads_meta', 'ads_tiktok', 'campaign', 'direct')) then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_start := p_from::timestamp at time zone 'Africa/Nairobi';
  v_endx := (p_to + 1)::timestamp at time zone 'Africa/Nairobi';

  with own as (
    select * from private.ue_passes(p_channel, null, p_pricing) as x
     where x.segment = 'learners' and not x.refunded
  ),
  people as (
    select u.id as user_id, u.created_at,
           case when pr.referred_by is not null then 'friend' else private.acquisition_channel(ac) end as channel
      from auth.users as u
      left join public.profiles as pr on pr.id = u.id
      left join public.learner_acquisition as ac on ac.user_id = u.id
     where exists (select 1 from public.learner_tracks as t where t.user_id = u.id and t.school_id is null)
       and not exists (select 1 from public.user_roles as r
                        where r.user_id = u.id and r.role in ('driverush_su', 'driverush_admin'))
       and not exists (select 1 from public.payments as p
                        where p.payer_user_id = u.id and p.school_id is not null and p.status = 'succeeded')
       and ((u.created_at >= v_start and u.created_at < v_endx)
            or exists (select 1 from own as o where o.user_id = u.id
                        and o.starts_at < v_endx and o.ends_at > v_start))
  ),
  facts as (
    select pe.user_id, pe.channel, pe.created_at,
           m.first_paid_at, coalesce(m.passes, 0) as passes, coalesce(m.pass_months, 0) as pass_months,
           coalesce(m.revenue, 0) as revenue, coalesce(m.all_offer, false) as all_offer,
           coalesce(m.running, false) as running,
           sm.test_date, sm.test_passed, sm.test_failed, sm.ready, sm.last_active_at,
           coalesce(sm.board_s, 0) as board_s, coalesce(sm.sign_s, 0) as sign_s, coalesce(sm.theory_s, 0) as theory_s,
           coalesce(sm.practice_days, 0) as practice_days, sm.first_active_at,
           coalesce(bu.burst, 0) as burst, coalesce(bu.total, 0) as total_s,
           exists (select 1 from public.learner_events as e
                    where e.user_id = pe.user_id and e.kind in ('paywall_seen', 'offer_shown'))
             or exists (select 1 from public.payments as p where p.payer_user_id = pe.user_id) as offered
      from people as pe
      left join lateral (
        select min(o.settled_at) as first_paid_at, count(*) as passes, sum(o.months) as pass_months,
               sum(o.net) as revenue, bool_and(o.offer) as all_offer,
               bool_or(o.starts_at <= v_now and o.ends_at > v_now) as running
          from own as o where o.user_id = pe.user_id
      ) as m on true
      left join lateral (
        select max(t.test_date) filter (where t.school_id is null) as test_date,
               bool_or(t.test_result = 'passed') as test_passed,
               bool_or(t.test_result = 'failed') as test_failed,
               bool_or(t.ready_at is not null) as ready,
               max(t.last_active_at) as last_active_at, min(t.first_active_at) as first_active_at,
               sum(t.board_seconds) as board_s, sum(t.sign_seconds) as sign_s, sum(t.theory_seconds) as theory_s,
               sum(t.practice_days) as practice_days
          from public.learner_track_summary as t where t.user_id = pe.user_id
      ) as sm on true
      left join lateral (
        select max(w.s) as burst, sum(d.secs) as total
          from (select da.day, sum(da.board_seconds + da.sign_seconds + da.theory_seconds) as secs
                  from public.learner_daily_activity as da where da.user_id = pe.user_id
                 group by da.day) as d
          cross join lateral (
            select sum(d2.board_seconds + d2.sign_seconds + d2.theory_seconds) as s
              from public.learner_daily_activity as d2
             where d2.user_id = pe.user_id and d2.day between d.day - 13 and d.day
          ) as w
      ) as bu on true
  ),
  tagged as (
    select f.*,
           case
             when f.first_paid_at is not null and (
                    (f.test_date is not null
                      and f.test_date between private.nairobi_day(f.first_paid_at) and private.nairobi_day(f.first_paid_at) + 30)
                    or (f.total_s >= 1800 and f.burst >= 0.8 * f.total_s)) then 'crammer'
             when f.first_paid_at is not null and not f.running and (f.test_passed or f.ready) then 'graduate'
             when f.first_paid_at is not null and f.all_offer then 'bargain'
             when f.first_paid_at is not null and f.passes >= 2
                  and f.practice_days >= 8 * greatest(1, ceil(extract(epoch from v_now - coalesce(f.first_active_at, f.created_at)) / (30.4375 * 86400))) then 'steady'
             when f.first_paid_at is not null and not f.running and not coalesce(f.ready, false)
                  and (f.last_active_at is null or f.last_active_at < v_now - interval '30 days') then 'lapsed'
             when f.first_paid_at is not null then 'other'
             when f.offered then 'shopper'
             else 'browser'
           end as persona
      from facts as f
  )
  select jsonb_build_object(
    'people', (select count(*) from tagged),
    'personas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'persona', k.persona,
               'accounts', (select count(*) from tagged as t where t.persona = k.persona),
               'payers', (select count(*) from tagged as t where t.persona = k.persona and t.first_paid_at is not null),
               'running', (select count(*) from tagged as t where t.persona = k.persona and t.running),
               'revenue', (select round(coalesce(sum(t.revenue), 0), 2) from tagged as t where t.persona = k.persona),
               'pass_months', (select coalesce(sum(t.pass_months), 0) from tagged as t where t.persona = k.persona),
               'renewers', (select count(*) from tagged as t where t.persona = k.persona and t.passes >= 2),
               'median_days_to_pay', (select round((percentile_cont(0.5) within group (
                                        order by extract(epoch from t.first_paid_at - t.created_at) / 86400))::numeric, 1)
                                        from tagged as t where t.persona = k.persona and t.first_paid_at is not null),
               'board_s', (select coalesce(sum(t.board_s), 0) from tagged as t where t.persona = k.persona),
               'sign_s', (select coalesce(sum(t.sign_s), 0) from tagged as t where t.persona = k.persona),
               'theory_s', (select coalesce(sum(t.theory_s), 0) from tagged as t where t.persona = k.persona),
               'test_passed', (select count(*) from tagged as t where t.persona = k.persona and t.test_passed),
               'test_failed', (select count(*) from tagged as t where t.persona = k.persona and t.test_failed and not t.test_passed),
               'channels', (select coalesce(jsonb_object_agg(c.channel, c.n), '{}'::jsonb)
                              from (select t.channel, count(*) as n from tagged as t
                                     where t.persona = k.persona group by t.channel) as c))
             order by k.ord)
        from unnest(array['crammer', 'graduate', 'bargain', 'steady', 'lapsed', 'other', 'shopper', 'browser'])
             with ordinality as k(persona, ord)), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- ── Data API wrappers (security invoker; the private body guards) ────────

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_unit_economics(
  p_from date,
  p_to date,
  p_channel text default null,
  p_school uuid default null,
  p_pricing text default 'all',
  p_grace integer default 14,
  p_alloc text default 'accounts'
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.su_unit_economics(p_from, p_to, p_channel, p_school, p_pricing, p_grace, p_alloc);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_unit_economics_breakdown(
  p_from date,
  p_to date,
  p_school uuid default null,
  p_pricing text default 'all',
  p_grace integer default 14
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.su_unit_economics_breakdown(p_from, p_to, p_school, p_pricing, p_grace);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks)
-- Callers: DriveRush console Unit economics page (session)
create or replace function public.su_customer_personas(
  p_from date,
  p_to date,
  p_channel text default null,
  p_pricing text default 'all'
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.su_customer_personas(p_from, p_to, p_channel, p_pricing);
$$;

revoke all on function private.ue_passes(text, uuid, text) from public;
revoke all on function private.ue_window(date, date, text, uuid, text, integer, text) from public;
revoke all on function private.su_unit_economics(date, date, text, uuid, text, integer, text) from public;
revoke all on function private.su_unit_economics_breakdown(date, date, uuid, text, integer) from public;
revoke all on function private.su_customer_personas(date, date, text, text) from public;
revoke all on function public.su_unit_economics(date, date, text, uuid, text, integer, text) from public;
revoke all on function public.su_unit_economics_breakdown(date, date, uuid, text, integer) from public;
revoke all on function public.su_customer_personas(date, date, text, text) from public;
grant execute on function private.ue_passes(text, uuid, text) to service_role;
grant execute on function private.ue_window(date, date, text, uuid, text, integer, text) to service_role;

comment on function private.ue_passes(text, uuid, text) is
  'Every paid pass with DriveRush''s money on it, its days, months, offer, channel and customer category, under the filters.';
comment on function private.ue_window(date, date, text, uuid, text, integer, text) is
  'One window''s raw unit economics per customer category: MRR, movements, revenue, endings, spend, cash, leaks.';
comment on function private.su_unit_economics(date, date, text, uuid, text, integer, text) is
  'su: a window, the one before and twelve months of raw unit economics, with the targets (guarded).';
comment on function private.su_unit_economics_breakdown(date, date, uuid, text, integer) is
  'su: learners by channel, schools ranked, and cohorts for a window (guarded).';
comment on function private.su_customer_personas(date, date, text, text) is
  'su: direct learners grouped into behaviour personas with their money and habits (guarded).';
comment on function public.su_unit_economics(date, date, text, uuid, text, integer, text) is
  'su: unit economics for a window, the one before and twelve months.';
comment on function public.su_unit_economics_breakdown(date, date, uuid, text, integer) is
  'su: unit economics by channel, school and cohort.';
comment on function public.su_customer_personas(date, date, text, text) is
  'su: who the direct learners are, by behaviour.';
