-- ===================================================
-- FUNCTIONS: the value a school and DriveRush see (owner, 2026-12-03)
-- ===================================================
-- "All stakeholders need to see the value in our software": a school's
-- owner and admins see students joining week by week, branch by branch and
-- a month's report they can print; the owner (and staff) also see the money
-- (admins see learning, never money). DriveRush staff see how learners turn
-- into paying ones: the funnel, where offers work, how buyers came, money
-- by month and school by school.
--
-- Dates are Nairobi's: a week starts on Monday, a month on the 1st.
-- Money is from public.payments (what was paid, the school's share less
-- Paystack's fee): the same figures as the Passes page and the books.

-- New students a week, and students whose pass ended (or who left) that
-- week, for the last p_weeks weeks (this week last, partly done). A student
-- joins when they pay (owner, 2026-11-30: pay to join).
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's overview (session)
create or replace function private.school_enrolment_weeks(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_weeks integer default 12
)
returns table (week date, joined integer, ended integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_weeks integer := least(greatest(coalesce(p_weeks, 12), 1), 52);
  v_now timestamptz := now();
  v_first date;
  v_from timestamptz;
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_first := date_trunc('week', private.nairobi_day(v_now))::date - 7 * (v_weeks - 1);
  v_from := v_first::timestamp at time zone 'Africa/Nairobi';

  return query
  with links as (
    select private.nairobi_day(l.starts_at) as joined_day,
           case when l.status = 'ended'
                  then private.nairobi_day(least(l.ended_at, coalesce(l.pass_ends_at, l.ended_at)))
                when l.pass_ends_at <= v_now
                  then private.nairobi_day(l.pass_ends_at) end as ended_day
      from public.school_student_links as l
     where l.school_id = p_school_id
       and l.status in ('active', 'ended')
       and (p_branch_id is null or l.branch_id = p_branch_id)
       and (l.starts_at >= v_from or l.pass_ends_at >= v_from or l.ended_at >= v_from)
  )
  select w.week,
         (select count(*)::integer from links as x where x.joined_day >= w.week and x.joined_day < w.week + 7),
         (select count(*)::integer from links as x where x.ended_day >= w.week and x.ended_day < w.week + 7)
    from (select v_first + 7 * g as week from generate_series(0, v_weeks - 1) as g) as w
   order by w.week;
end;
$$;

-- Passes sold through the school a month, what learners paid and what the
-- school earned (its share less Paystack's fee), for the last p_months
-- months (this month last). Money is the owner's (owner, 2026-11-30):
-- admins are refused.
--
-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   school (private.is_school_owner or is_staff; admins refused)
-- Callers: the school's overview, its report (session)
create or replace function private.school_revenue_months(p_school_id uuid, p_months integer default 6)
returns table (month date, passes integer, paid_kes integer, fees_kes numeric, earned_kes numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months integer := least(greatest(coalesce(p_months, 6), 1), 24);
  v_first date;
begin
  if not private.is_staff() and not private.is_school_owner(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_first := (date_trunc('month', private.nairobi_day(now())) - make_interval(months => v_months - 1))::date;

  return query
  with sold as (
    select date_trunc('month', private.nairobi_day(p.settled_at))::date as m,
           p.amount_kes, coalesce(p.fee_kes, 0) as fee, p.school_share_kes - coalesce(p.fee_kes, 0) as net
      from public.payments as p
     where p.school_id = p_school_id
       and p.status = 'succeeded'
       and p.settled_at >= v_first::timestamp at time zone 'Africa/Nairobi'
  )
  select g.m,
         (select count(*)::integer from sold where sold.m = g.m),
         (select coalesce(sum(sold.amount_kes), 0)::integer from sold where sold.m = g.m),
         (select coalesce(sum(sold.fee), 0)::numeric from sold where sold.m = g.m),
         (select coalesce(sum(sold.net), 0)::numeric from sold where sold.m = g.m)
    from (select (v_first + make_interval(months => i))::date as m from generate_series(0, v_months - 1) as i) as g
   order by g.m;
end;
$$;

-- Branch by branch, side by side: current (or past, or all) students,
-- practised this week, average readiness, the average theory score, ready
-- for the test, and passes sold in the last 30 days. What learners paid and
-- what the school earned only for the owner and staff (null for an admin,
-- who sees every branch: owner, 2026-11-30). Open branches, and closed ones
-- that still have students or sales.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; money: is_school_owner or is_staff)
-- Callers: the school's Branches page, the console's school Branches tab (session)
create or replace function private.school_branch_compare(p_school_id uuid, p_when text default 'current')
returns table (
  branch_id uuid,
  name text,
  is_active boolean,
  students integer,
  active_week integer,
  avg_readiness integer,
  theory_score integer,
  ready integer,
  passes integer,
  sold_kes integer,
  earned_kes numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_money boolean;
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_when, 'current') not in ('current', 'past', 'all') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_money := private.is_staff() or private.is_school_owner(p_school_id);

  return query
  with rows as (
    select * from private.school_progress_rows(p_school_id, null, v_now, coalesce(p_when, 'current'))
  ),
  per as (
    select r.branch_id,
           count(*)::integer as students,
           (count(*) filter (where r.last_active_at >= v_now - interval '7 days'))::integer as active_week,
           round(avg(r.readiness))::integer as avg_readiness,
           round(avg(r.theory_score) filter (where r.theory_score is not null))::integer as theory_score,
           (count(*) filter (where r.ready))::integer as ready
      from rows as r
     group by r.branch_id
  ),
  sold as (
    select p.branch_id, count(*)::integer as passes, sum(p.amount_kes)::integer as paid,
           sum(p.school_share_kes - coalesce(p.fee_kes, 0))::numeric as net
      from public.payments as p
     where p.school_id = p_school_id and p.status = 'succeeded'
       and p.settled_at >= v_now - interval '30 days'
     group by p.branch_id
  )
  select b.id, b.name, b.is_active,
         coalesce(per.students, 0), coalesce(per.active_week, 0), coalesce(per.avg_readiness, 0),
         per.theory_score, coalesce(per.ready, 0), coalesce(sold.passes, 0),
         case when v_money then coalesce(sold.paid, 0) end,
         case when v_money then coalesce(sold.net, 0) end
    from public.school_branches as b
    left join per on per.branch_id = b.id
    left join sold on sold.branch_id = b.id
   where b.school_id = p_school_id
     and (b.is_active or per.students > 0 or sold.passes > 0)
   order by b.name, b.id;
end;
$$;

-- One month of the school, as a report to keep (most schools keep no
-- records: owner, 2026-12-03): students enrolled in the month (a pass ran
-- at some time in it), who joined, who practised and for how long, who was
-- ready for the test by its end, theory lessons and road tests finished,
-- passes sold (and, for the owner and staff, the money), the five who
-- gained most points (then readiness), five who need help (stuck on a level,
-- or under an hour of practice in the month, their pass still running; never
-- one of the top five), and branch by branch (branches with students or
-- sales in the month). A month that has not begun is refused.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; money: is_school_owner or is_staff)
-- Callers: the school's Reports page and its CSV, the console's school Reports tab (session)
create or replace function private.school_report(p_school_id uuid, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_money boolean;
  v_month date := date_trunc('month', coalesce(p_month, private.nairobi_day(now())))::date;
  v_next date;
  v_start timestamptz;
  v_end timestamptz;
  v_upto timestamptz;
  v_ready integer := (select ready_readiness from private.progress_limits());
  v_result jsonb;
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_month > private.nairobi_day(v_now) then
    raise exception 'bad_month' using errcode = '22023';
  end if;
  v_money := private.is_staff() or private.is_school_owner(p_school_id);
  v_next := (v_month + interval '1 month')::date;
  v_start := v_month::timestamp at time zone 'Africa/Nairobi';
  v_end := v_next::timestamp at time zone 'Africa/Nairobi';
  -- The month's end, or now for this month: "still running", "stuck".
  v_upto := least(v_end, v_now);

  with enrolled as (
    -- One row a learner (a learner enrolled twice keeps the latest).
    select distinct on (l.user_id)
           l.id as link_id, l.branch_id, l.user_id,
           coalesce(nullif(btrim(p.full_name), ''), l.email::text) as name,
           l.starts_at >= v_start as joined,
           l.status = 'active' and l.pass_ends_at > v_upto as running,
           t.id as track_id, own.id as own_track_id
      from public.school_student_links as l
      left join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
      left join public.learner_tracks as own on own.user_id = l.user_id and own.school_id is null
      left join public.profiles as p on p.id = l.user_id
     where l.school_id = p_school_id
       and l.status in ('active', 'ended')
       and l.starts_at < v_end
       and coalesce(case when l.status = 'ended' then least(l.ended_at, coalesce(l.pass_ends_at, l.ended_at)) end,
                    l.pass_ends_at) > v_start
     order by l.user_id, l.starts_at desc
  ),
  practice as (
    select e.user_id, sum(d.board_seconds + d.sign_seconds + d.theory_seconds + d.drill_seconds) as seconds
      from enrolled as e
      join public.learner_daily_activity as d on d.track_id in (e.track_id, e.own_track_id)
     where d.day >= v_month and d.day < v_next
     group by e.user_id
  ),
  finished as (
    select e.user_id,
           count(*) filter (where c.kind = 'lesson') as lessons,
           count(*) filter (where c.kind = 'road_test') as road_tests
      from enrolled as e
      join public.learner_level_progress as lp on lp.track_id = e.own_track_id
      join public.catalog_levels as c on c.id = lp.level_id
     where lp.status = 'completed' and c.kind in ('lesson', 'road_test')
       and lp.first_completed_at >= v_start and lp.first_completed_at < v_end
     group by e.user_id
  ),
  gains as (
    select w.user_id, sum(w.total_gain) as gained
      from public.learner_points_week as w
     where w.user_id in (select user_id from enrolled)
       and w.week_start >= v_month and w.week_start < v_next
     group by w.user_id
  ),
  facts as (
    select e.*,
           coalesce(pr.seconds, 0) as seconds,
           coalesce(f.lessons, 0) as lessons,
           coalesce(f.road_tests, 0) as road_tests,
           coalesce(pt.gained, 0) as points,
           coalesce(s.readiness, 0)::integer as readiness,
           (s.ready_at is not null and s.ready_at < v_end)
             or (v_end > v_now and coalesce(s.readiness, 0) >= v_ready) as ready,
           case when e.running and v_end > v_now then sl.title end as stuck_on
      from enrolled as e
      left join practice as pr on pr.user_id = e.user_id
      left join finished as f on f.user_id = e.user_id
      left join gains as pt on pt.user_id = e.user_id
      left join public.learner_track_summary as s on s.track_id = e.track_id
      left join public.catalog_levels as sl on sl.id = s.stuck_level_id
  ),
  sold as (
    select p.branch_id, count(*) as passes, sum(p.amount_kes) as paid,
           sum(p.school_share_kes - coalesce(p.fee_kes, 0)) as earned,
           sum(coalesce(p.fee_kes, 0)) as fees
      from public.payments as p
     where p.school_id = p_school_id and p.status = 'succeeded'
       and p.settled_at >= v_start and p.settled_at < v_end
     group by p.branch_id
  )
  select jsonb_build_object(
    'month', v_month,
    'school_name', (select sc.name from public.schools as sc where sc.id = p_school_id),
    'this_month', v_end > v_now,
    'money_shown', v_money,
    'enrolled', (select count(*) from facts),
    'joined', (select count(*) from facts where joined),
    'active', (select count(*) from facts where seconds > 0),
    'minutes', (select coalesce(round(sum(seconds) / 60.0), 0) from facts),
    'ready', (select count(*) from facts where ready),
    'lessons', (select coalesce(sum(lessons), 0) from facts),
    'road_tests', (select coalesce(sum(road_tests), 0) from facts),
    'passes', (select coalesce(sum(passes), 0) from sold),
    'money', case when v_money then jsonb_build_object(
               'paid_kes', (select coalesce(sum(paid), 0) from sold),
               'fees_kes', (select coalesce(sum(fees), 0) from sold),
               'earned_kes', (select coalesce(sum(earned), 0) from sold)) end,
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('link_id', x.link_id, 'name', x.name, 'branch_id', x.branch_id,
               'points', x.points, 'readiness', x.readiness, 'minutes', round(x.seconds / 60.0)) order by x.n)
        from (select facts.*, row_number() over (order by points desc, readiness desc, seconds desc, name) as n
                from facts where points > 0 or seconds > 0) as x
       where x.n <= 5), '[]'::jsonb),
    'help', coalesce((
      select jsonb_agg(jsonb_build_object('link_id', x.link_id, 'name', x.name, 'branch_id', x.branch_id,
               'reason', case when x.stuck_on is not null then 'stuck'
                              when x.seconds = 0 then 'inactive' else 'little' end,
               'stuck_on', x.stuck_on, 'minutes', round(x.seconds / 60.0)) order by x.n)
        from (select facts.*, row_number() over (order by stuck_on is null, seconds, name) as n
                from facts
               where running and not ready and (stuck_on is not null or seconds < 3600)
                 -- Never on both lists: the top five are doing well.
                 and link_id not in (select t.link_id from facts as t
                                      where t.points > 0 or t.seconds > 0
                                      order by t.points desc, t.readiness desc, t.seconds desc, t.name
                                      limit 5)) as x
       where x.n <= 5), '[]'::jsonb),
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object('branch_id', b.id, 'name', b.name,
               'enrolled', coalesce(y.enrolled, 0), 'joined', coalesce(y.joined, 0),
               'active', coalesce(y.active, 0), 'minutes', coalesce(y.minutes, 0),
               'ready', coalesce(y.ready, 0), 'lessons', coalesce(y.lessons, 0),
               'passes', coalesce(z.passes, 0),
               'paid_kes', case when v_money then coalesce(z.paid, 0) end,
               'earned_kes', case when v_money then coalesce(z.earned, 0) end)
             order by b.name)
        from public.school_branches as b
        left join (select branch_id, count(*) as enrolled, count(*) filter (where joined) as joined,
                          count(*) filter (where seconds > 0) as active,
                          round(sum(seconds) / 60.0) as minutes,
                          count(*) filter (where ready) as ready, sum(lessons) as lessons
                     from facts group by branch_id) as y on y.branch_id = b.id
        left join sold as z on z.branch_id = b.id
       where b.school_id = p_school_id
         and (y.enrolled > 0 or z.passes > 0)), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- Which ad or campaign first brought a learner (owner, 2026-12-06), from
-- their learner_acquisition row. The tags decide first (2026-12-11): a paid
-- medium on Meta or TikTok is that network's ad, any other tag a campaign
-- (the Page and bio links, the TikTok redirect). Without tags, a TikTok click
-- id is its ad (TikTok adds it to ad clicks only); Facebook adds fbclid to
-- every outbound click, posts and bios too, so an untagged one is direct.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: admin_conversion
create or replace function private.acquisition_channel(p_row public.learner_acquisition)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_row.user_id is null then 'direct'
    when p_row.utm_source in ('facebook', 'instagram', 'meta', 'fb', 'ig')
      and p_row.utm_medium ~ '(paid|cpc|ads|ppc)' then 'ads_meta'
    when p_row.utm_source = 'tiktok'
      and p_row.utm_medium ~ '(paid|cpc|ads|ppc)' then 'ads_tiktok'
    when p_row.utm_source is not null then 'campaign'
    when p_row.click_id = 'ttclid' then 'ads_tiktok'
    else 'direct'
  end;
$$;

revoke all on function private.acquisition_channel(public.learner_acquisition) from public;
grant execute on function private.acquisition_channel(public.learner_acquisition) to service_role;
comment on function private.acquisition_channel(public.learner_acquisition) is
  'The channel a learner''s first tagged visit names: ads_meta, ads_tiktok, campaign or direct.';

-- How learners become paying ones, for staff, over the last p_days days:
--   funnel    this period's new learners, and how far each got: started a
--             level or lesson, saw an offer (a wall or an offer card:
--             paywall_seen, offer_shown), started a checkout (a payment
--             row), paid. Each step counts who got at least that far (a
--             school's learner may pay without an offer), and the median
--             days from sign-up to their first payment.
--   surfaces  per offer surface: learners shown it in the period, and of
--             them who paid within 7 days of first seeing it
--   channels  passes paid in the period by how the buyer came: a school
--             (invite, a class, its code), a friend's invite (referred_by),
--             or direct
--   checkouts payments started in the period, by how they ended
--   schools   per school (not in set-up): current students, passes and
--             money in the period, DriveRush's cut, the deal in force and
--             when a student last practised; best sellers first
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (private.is_staff)
-- Callers: the console's Growth page and overview (session)
create or replace function private.admin_conversion(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  v_now timestamptz := now();
  v_from timestamptz;
  v_result jsonb;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_from := v_now - make_interval(days => v_days);

  with learners as (
    -- The same learners as Insights' sign-ups: an account with an own track.
    select u.id, u.created_at from auth.users as u
     where u.created_at >= v_from
       and exists (select 1 from public.learner_tracks as t where t.user_id = u.id and t.school_id is null)
  ),
  steps as (
    select l.id, l.created_at,
           exists (select 1 from public.learner_level_progress as lp where lp.user_id = l.id)
             or exists (select 1 from public.learner_daily_activity as d where d.user_id = l.id) as started,
           exists (select 1 from public.learner_events as e
                    where e.user_id = l.id and e.kind in ('paywall_seen', 'offer_shown')) as offered,
           exists (select 1 from public.payments as py where py.payer_user_id = l.id) as checkout,
           (select min(py.settled_at) from public.payments as py
             where py.payer_user_id = l.id and py.status in ('succeeded', 'refunded')) as paid_at
      from learners as l
  ),
  reach as (
    select s.*,
           s.paid_at is not null as paid,
           s.checkout or s.paid_at is not null as checkout_r,
           s.offered or s.checkout or s.paid_at is not null as offered_r,
           s.started or s.offered or s.checkout or s.paid_at is not null as started_r
      from steps as s
  ),
  shown as (
    select e.payload ->> 'surface' as surface, e.user_id, min(e.occurred_at) as first_at
      from public.learner_events as e
     where e.kind = 'offer_shown' and e.occurred_at >= v_from
     group by 1, 2
  ),
  sales as (
    select py.id, py.payer_user_id, py.amount_kes, py.driverush_share_kes,
           case
             when py.school_id is not null then
               coalesce((select case l.source when 'invite' then 'school_invite'
                                              when 'bulk' then 'school_bulk'
                                              else 'school_code' end
                           from public.school_student_links as l
                          where l.school_id = py.school_id and l.user_id = py.payer_user_id
                            and l.status in ('active', 'ended')
                          order by l.starts_at desc nulls last limit 1), 'school_invite')
             when pr.referred_by is not null then 'friend'
             else private.acquisition_channel(ac)
           end as channel
      from public.payments as py
      left join public.profiles as pr on pr.id = py.payer_user_id
      left join public.learner_acquisition as ac on ac.user_id = py.payer_user_id
     where py.status = 'succeeded' and py.settled_at >= v_from
  ),
  -- Sign-ups and buyers by the campaign that first brought them (owner,
  -- 2026-12-06: which ad is worth its money).
  tagged as (
    select ac.utm_source, ac.utm_campaign, private.acquisition_channel(ac) as channel, l.id,
           exists (select 1 from public.payments as py
                    where py.payer_user_id = l.id and py.status in ('succeeded', 'refunded')) as paid
      from learners as l
      join public.learner_acquisition as ac on ac.user_id = l.id
  )
  select jsonb_build_object(
    'days', v_days,
    'funnel', jsonb_build_object(
      'signups', (select count(*) from reach),
      'started', (select count(*) from reach where started_r),
      'offered', (select count(*) from reach where offered_r),
      'checkout', (select count(*) from reach where checkout_r),
      'paid', (select count(*) from reach where paid),
      'median_days_to_pay', (select round((percentile_cont(0.5) within group (
                                order by extract(epoch from paid_at - created_at) / 86400))::numeric, 1)
                               from reach where paid)
    ),
    'surfaces', (
      select jsonb_agg(jsonb_build_object('surface', k.surface,
               'shown', (select count(*) from shown where shown.surface = k.surface),
               'bought_7d', (select count(*) from shown
                              where shown.surface = k.surface
                                and exists (select 1 from public.payments as py
                                             where py.payer_user_id = shown.user_id
                                               and py.status in ('succeeded', 'refunded')
                                               and py.settled_at >= shown.first_at
                                               and py.settled_at <= shown.first_at + interval '7 days')))
             order by k.ord)
        from unnest(array['board_wall', 'lesson_wall', 'signs_limit', 'level_done', 'chapter_done', 'streak', 'invite'])
             with ordinality as k(surface, ord)),
    'channels', (
      select jsonb_agg(jsonb_build_object('channel', k.channel,
               'buyers', (select count(distinct payer_user_id) from sales where sales.channel = k.channel),
               'passes', (select count(*) from sales where sales.channel = k.channel),
               'revenue_kes', (select coalesce(sum(amount_kes), 0) from sales where sales.channel = k.channel))
             order by k.ord)
        from unnest(array['school_invite', 'school_bulk', 'school_code', 'friend',
                           'ads_meta', 'ads_tiktok', 'campaign', 'direct'])
             with ordinality as k(channel, ord)),
    'campaigns', coalesce((
      select jsonb_agg(x order by (x ->> 'signups')::integer desc, x ->> 'source', x ->> 'campaign')
        from (select jsonb_build_object('source', coalesce(t.utm_source, '(none)'),
                       'campaign', coalesce(t.utm_campaign, '(none)'), 'channel', min(t.channel),
                       'signups', count(*), 'buyers', count(*) filter (where t.paid)) as x
                from tagged as t
               group by t.utm_source, t.utm_campaign
               limit 30) as c), '[]'::jsonb),
    'checkouts', (
      select jsonb_build_object(
               'started', count(*),
               'paid', count(*) filter (where py.status in ('succeeded', 'refunded')),
               'waiting', count(*) filter (where py.status = 'pending'),
               'failed', count(*) filter (where py.status = 'failed'))
        from public.payments as py where py.created_at >= v_from),
    'schools', coalesce((
      select jsonb_agg(x order by (x ->> 'revenue_kes')::integer desc, (x ->> 'students')::integer desc, x ->> 'name')
        from (
          select jsonb_build_object('school_id', sc.id, 'name', sc.name, 'slug', sc.slug, 'status', sc.status,
                   'students', (select count(*) from public.school_student_links as l
                                 where l.school_id = sc.id and l.status = 'active'
                                   and l.pass_ends_at > v_now - private.past_after()),
                   'passes', coalesce(m.passes, 0),
                   'revenue_kes', coalesce(m.revenue, 0),
                   'driverush_kes', coalesce(m.cut, 0),
                   'deal_percent', private.deal_percent(sc.id),
                   'last_active_at', (select max(s.last_active_at) from public.learner_track_summary as s
                                       where s.school_id = sc.id)) as x
            from public.schools as sc
            left join (select py.school_id, count(*) as passes, sum(py.amount_kes) as revenue,
                              sum(py.driverush_share_kes) as cut
                         from public.payments as py
                        where py.status = 'succeeded' and py.settled_at >= v_from and py.school_id is not null
                        group by py.school_id) as m on m.school_id = sc.id
           where sc.status <> 'setup'
        ) as s), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- Money by month for staff, the last p_months months (this month last):
-- passes sold on DriveRush's own (a pass or 30 more days) and through
-- schools, what learners paid, what DriveRush earned (its own passes less
-- Paystack's fee on them, plus its cut of each school pass), what schools
-- earned (their share less the fee they pay), and the average cut a school
-- pass gave DriveRush (each school's deal at the time).
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (private.is_staff)
-- Callers: the console's Growth page (session)
create or replace function private.admin_revenue_months(p_months integer default 6)
returns table (
  month date,
  own_passes integer,
  school_passes integer,
  revenue_kes integer,
  driverush_kes numeric,
  schools_kes numeric,
  avg_school_cut integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months integer := least(greatest(coalesce(p_months, 6), 1), 24);
  v_first date;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_first := (date_trunc('month', private.nairobi_day(now())) - make_interval(months => v_months - 1))::date;

  return query
  with sold as (
    select date_trunc('month', private.nairobi_day(p.settled_at))::date as m,
           p.school_id is not null as school, p.amount_kes, p.driverush_share_kes,
           p.school_share_kes, coalesce(p.fee_kes, 0) as fee
      from public.payments as p
     where p.status = 'succeeded'
       and p.settled_at >= v_first::timestamp at time zone 'Africa/Nairobi'
  )
  select g.m,
         (select count(*)::integer from sold where sold.m = g.m and not sold.school),
         (select count(*)::integer from sold where sold.m = g.m and sold.school),
         (select coalesce(sum(sold.amount_kes), 0)::integer from sold where sold.m = g.m),
         (select coalesce(sum(sold.driverush_share_kes - case when sold.school then 0 else sold.fee end), 0)::numeric
            from sold where sold.m = g.m),
         (select coalesce(sum(sold.school_share_kes - sold.fee), 0)::numeric from sold where sold.m = g.m and sold.school),
         (select round(avg(sold.driverush_share_kes))::integer from sold where sold.m = g.m and sold.school)
    from (select (v_first + make_interval(months => i))::date as m from generate_series(0, v_months - 1) as i) as g
   order by g.m;
end;
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership)
-- Callers: the school's overview (session)
create or replace function public.school_enrolment_weeks(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_weeks integer default 12
)
returns table (week date, joined integer, ended integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_enrolment_weeks(p_school_id, p_branch_id, p_weeks);
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   school (the private body checks the owner; admins refused)
-- Callers: the school's overview, its report (session)
create or replace function public.school_revenue_months(p_school_id uuid, p_months integer default 6)
returns table (month date, passes integer, paid_kes integer, fees_kes numeric, earned_kes numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_revenue_months(p_school_id, p_months);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership; money for the owner and staff)
-- Callers: the school's Branches page, the console (session)
create or replace function public.school_branch_compare(p_school_id uuid, p_when text default 'current')
returns table (
  branch_id uuid,
  name text,
  is_active boolean,
  students integer,
  active_week integer,
  avg_readiness integer,
  theory_score integer,
  ready integer,
  passes integer,
  sold_kes integer,
  earned_kes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_branch_compare(p_school_id, p_when);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership; money for the owner and staff)
-- Callers: the school's Reports page and CSV, the console (session)
create or replace function public.school_report(p_school_id uuid, p_month date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.school_report(p_school_id, p_month);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (the private body checks)
-- Callers: the console's Growth page and overview (session)
create or replace function public.admin_conversion(p_days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_conversion(p_days);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (the private body checks)
-- Callers: the console's Growth page (session)
create or replace function public.admin_revenue_months(p_months integer default 6)
returns table (
  month date,
  own_passes integer,
  school_passes integer,
  revenue_kes integer,
  driverush_kes numeric,
  schools_kes numeric,
  avg_school_cut integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_revenue_months(p_months);
$$;

revoke all on function private.school_enrolment_weeks(uuid, uuid, integer) from public;
revoke all on function private.school_revenue_months(uuid, integer) from public;
revoke all on function private.school_branch_compare(uuid, text) from public;
revoke all on function private.school_report(uuid, date) from public;
revoke all on function private.admin_conversion(integer) from public;
revoke all on function private.admin_revenue_months(integer) from public;
revoke all on function public.school_enrolment_weeks(uuid, uuid, integer) from public;
revoke all on function public.school_revenue_months(uuid, integer) from public;
revoke all on function public.school_branch_compare(uuid, text) from public;
revoke all on function public.school_report(uuid, date) from public;
revoke all on function public.admin_conversion(integer) from public;
revoke all on function public.admin_revenue_months(integer) from public;

comment on function private.school_enrolment_weeks(uuid, uuid, integer) is
  'New students a week and students whose pass ended or who left, Monday weeks (guarded; school members and staff).';
comment on function private.school_revenue_months(uuid, integer) is
  'Passes sold through the school a month, paid and earned after fees (guarded; the owner and staff only).';
comment on function private.school_branch_compare(uuid, text) is
  'Branch by branch: students, practised this week, readiness, theory, ready, passes; money for the owner and staff (guarded).';
comment on function private.school_report(uuid, date) is
  'One month of a school: enrolled, joined, practice, ready, theory, passes (money for the owner and staff), top 5, 5 to help, branches (guarded).';
comment on function private.admin_conversion(integer) is
  'Staff: the sign-up to paid funnel, offers by surface, buyers by channel, checkouts, schools for a period (guarded).';
comment on function private.admin_revenue_months(integer) is
  'Staff: passes, revenue, DriveRush''s and schools'' earnings and the average school cut, by month (guarded).';
comment on function public.school_enrolment_weeks(uuid, uuid, integer) is
  'New students a week, and those whose pass ended or who left, for the last weeks.';
comment on function public.school_revenue_months(uuid, integer) is
  'The owner''s money by month: passes sold, what learners paid, what the school earned after fees.';
comment on function public.school_branch_compare(uuid, text) is
  'The school''s branches side by side; money only for the owner.';
comment on function public.school_report(uuid, date) is
  'One month of the school, in plain figures; money only for the owner.';
comment on function public.admin_conversion(integer) is
  'Staff: how learners turn into paying ones over a period.';
comment on function public.admin_revenue_months(integer) is
  'Staff: money by month, own passes and school passes.';
