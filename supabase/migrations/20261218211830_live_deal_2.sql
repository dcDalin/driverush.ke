SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION private.admin_live_schools()
  RETURNS TABLE (
    school_id           uuid,
    name                text,
    status              public.school_status,
    deal_percent        integer,
    live_percent        integer,
    live_on             boolean,
    pending_acceptance  boolean,
    takes_payments      boolean,
    live_since          date,
    first_month         boolean,
    active_students     integer,
    class_hours_shown   numeric,
    live_money_week_kes numeric,
    live_kes_this_month bigint
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_month timestamptz := date_trunc('month', now() at time zone 'Africa/Nairobi')
                         at time zone 'Africa/Nairobi';
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select s.id, s.name, s.status,
           private.deal_percent(s.id),
           a.live_percent,
           a.live_on,
           not private.school_deal_accepted(s.id),
           private.school_takes_payments(s.id),
           a.live_since,
           a.first_month,
           a.active_students,
           a.class_hours_shown,
           a.live_money_kes,
           (select coalesce(sum(p.live_share_kes), 0)::bigint from public.payments as p
             where p.school_id = s.id and p.status = 'succeeded' and p.settled_at >= v_month)
      from public.schools as s
     cross join lateral private.live_allowance(s.id, null) as a
     where private.live_percent(s.id) is not null
     order by s.name;
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_set_live_settings (
  p_live_percent_default   integer,
  p_live_percent_min       integer,
  p_live_percent_max       integer,
  p_total_percent_max      integer,
  p_spend_share            numeric,
  p_learner_hour_kes       numeric,
  p_max_learners           integer,
  p_min_weekly_class_hours numeric,
  p_first_month_weeks      integer,
  p_recording_days         integer
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_before public.live_settings := private.live_settings();
  v_after public.live_settings;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  begin
    insert into public.live_settings (
      id, live_percent_default, live_percent_min, live_percent_max, total_percent_max,
      spend_share, learner_hour_kes, max_learners, min_weekly_class_hours,
      first_month_weeks, recording_days, updated_by, updated_at
    ) values (
      true, p_live_percent_default, p_live_percent_min, p_live_percent_max, p_total_percent_max,
      p_spend_share, p_learner_hour_kes, p_max_learners, p_min_weekly_class_hours,
      p_first_month_weeks, p_recording_days, auth.uid(), now()
    )
    on conflict (id) do update set
      live_percent_default = excluded.live_percent_default,
      live_percent_min = excluded.live_percent_min,
      live_percent_max = excluded.live_percent_max,
      total_percent_max = excluded.total_percent_max,
      spend_share = excluded.spend_share,
      learner_hour_kes = excluded.learner_hour_kes,
      max_learners = excluded.max_learners,
      min_weekly_class_hours = excluded.min_weekly_class_hours,
      first_month_weeks = excluded.first_month_weeks,
      recording_days = excluded.recording_days,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
    returning * into v_after;
  exception
    when check_violation or not_null_violation then
      raise exception 'bad_live_settings' using errcode = 'P0001';
  end;
  perform private.platform_audit('live_settings_set', jsonb_build_object(
    'from', to_jsonb(v_before) - array['id', 'updated_by', 'updated_at'],
    'to', to_jsonb(v_after) - array['id', 'updated_by', 'updated_at']));
end;
$function$;

CREATE OR REPLACE FUNCTION private.admin_set_school_live (
  p_school_id    uuid,
  p_live_percent integer,
  p_note         text    DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.set_live_deal(p_school_id, p_live_percent, false, p_note);
end;
$function$;

CREATE OR REPLACE FUNCTION private.email_deal_notice (
  p_deal_id uuid,
  p_to      text,
  p_first   boolean
)
  RETURNS uuid
  LANGUAGE sql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select private.queue_email(
    'deal_notice', p_to,
    jsonb_build_object(
      'dealId', d.id, 'schoolId', s.id, 'school', s.name, 'slug', s.slug,
      'percent', d.driverush_percent, 'livePercent', d.live_percent,
      'startsOn', d.starts_on, 'endsOn', d.ends_on,
      'note', d.note, 'createdAt', d.created_at, 'first', p_first,
      'minPriceKes', private.school_min_price(s.id),
      'priceKes', (select ps.price_kes from public.school_payment_settings as ps where ps.school_id = s.id)),
    s.id)
    from public.school_deals as d
    join public.schools as s on s.id = d.school_id
   where d.id = p_deal_id;
$function$;

CREATE OR REPLACE FUNCTION private.live_allowance (
  p_school_id  uuid,
  p_week_start date DEFAULT NULL::date
)
  RETURNS TABLE (
    week_start         date,
    live_percent       integer,
    live_on            boolean,
    live_since         date,
    first_month        boolean,
    live_money_kes     numeric,
    budget_kes         numeric,
    learner_hours      numeric,
    used_learner_hours numeric,
    left_learner_hours numeric,
    active_students    integer,
    seats              integer,
    class_hours        numeric,
    class_hours_shown  numeric,
    paid_until         timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_s public.live_settings := private.live_settings();
  v_week date := private.live_week_start(
    coalesce((p_week_start::timestamp at time zone 'Africa/Nairobi'), now()));
  v_from timestamptz;
  v_to timestamptz;
  v_at timestamptz;
  v_live integer := private.live_percent(p_school_id);
  v_since date := private.live_since(p_school_id);
  v_first boolean;
  v_money numeric;
  v_until timestamptz;
  v_active integer;
  v_h record;
begin
  v_from := v_week::timestamp at time zone 'Africa/Nairobi';
  v_to := v_from + interval '7 days';
  v_at := greatest(v_from, least(now(), v_to - interval '1 second'));
  v_first := v_live is not null and v_since is not null and v_s.first_month_weeks > 0
             and v_week < v_since + v_s.first_month_weeks * 7;

  select coalesce(sum(
           (case when p.live_share_kes > 0 then p.live_share_kes
                 when v_first then private.percent_of(p.amount_kes - p.self_enrol_fee_kes, v_live)
                 else 0 end)::numeric
           * extract(epoch from (least(ls.ends_at, v_to) - greatest(ls.starts_at, v_from)))
           / extract(epoch from (ls.ends_at - ls.starts_at))), 0),
         max(ls.ends_at) filter (where p.live_share_kes > 0)
    into v_money, v_until
    from public.learner_subscriptions as ls
    join public.learner_tracks as t on t.id = ls.track_id
    join public.payments as p on p.id = ls.payment_id
   where t.school_id = p_school_id
     and p.school_id = p_school_id
     and p.status = 'succeeded'
     and ls.status = 'active'
     and ls.starts_at < v_to
     and ls.ends_at > v_from;

  select count(distinct ls.user_id)::integer into v_active
    from public.learner_subscriptions as ls
    join public.learner_tracks as t on t.id = ls.track_id
   where t.school_id = p_school_id
     and ls.status = 'active'
     and ls.starts_at <= v_at
     and ls.ends_at > v_at;

  select * into v_h from private.live_hours(
    v_money, v_active, v_s.spend_share, v_s.learner_hour_kes, v_s.max_learners,
    v_s.min_weekly_class_hours);

  return query select v_week, v_live, private.school_live_on(p_school_id), v_since, v_first,
                      round(v_money, 2), v_h.budget_kes, v_h.learner_hours,
                      0::numeric, v_h.learner_hours,
                      v_active, v_h.seats, v_h.class_hours, v_h.class_hours_shown, v_until;
end;
$function$;

CREATE OR REPLACE FUNCTION private.live_blocked (
  p_school_id    uuid,
  p_live_percent integer,
  p_by_owner     boolean
)
  RETURNS text
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select case
    when s.status = 'setup' then 'school_in_setup'
    when s.status <> 'active' then 'school_inactive'
    when not private.school_takes_payments(s.id) then 'payments_not_ready'
    when p_by_owner and not private.school_deal_accepted(s.id) then 'deal_not_accepted'
    when private.deal_percent(s.id) + coalesce(p_live_percent, 0)
         > least((private.live_settings()).total_percent_max, 60) then 'live_over_ceiling'
  end
    from public.schools as s
   where s.id = p_school_id;
$function$;

CREATE OR REPLACE FUNCTION private.live_cut_kes (
  p_school_id uuid,
  p_price_kes integer
)
  RETURNS integer
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select private.percent_of(p_price_kes, coalesce(private.live_percent(p_school_id), 0));
$function$;

CREATE OR REPLACE FUNCTION private.live_hours (
  p_live_money_kes   numeric,
  p_active           integer,
  p_spend_share      numeric,
  p_learner_hour_kes numeric,
  p_max_learners     integer,
  p_min_hours        numeric
)
  RETURNS TABLE (
    budget_kes        numeric,
    learner_hours     numeric,
    seats             integer,
    class_hours       numeric,
    class_hours_shown numeric
  )
  LANGUAGE plpgsql
  IMMUTABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_money numeric := greatest(coalesce(p_live_money_kes, 0), 0);
  v_seats integer := least(greatest(coalesce(p_active, 0), 0), p_max_learners);
  v_budget numeric;
  v_hours numeric;
  v_class numeric;
begin
  v_budget := round(p_spend_share * v_money, 2);
  v_hours := v_budget / p_learner_hour_kes;
  v_class := case when v_seats = 0 then 0 else v_hours / v_seats end;
  if v_money > 0 and v_seats > 0 and v_class < p_min_hours then
    v_class := p_min_hours;
    v_hours := p_min_hours * v_seats;
  end if;
  return query select v_budget,
                      round(v_hours, 2),
                      v_seats,
                      round(v_class, 2),
                      (floor(v_class * 2) / 2)::numeric(6, 1);
end;
$function$;

CREATE OR REPLACE FUNCTION private.live_percent (
  p_school_id uuid
)
  RETURNS integer
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select (private.current_deal(p_school_id)).live_percent::integer;
$function$;

CREATE OR REPLACE FUNCTION private.live_settings()
  RETURNS public.live_settings
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v public.live_settings;
begin
  select * into v from public.live_settings as l where l.id;
  if v.id is null then
    v.id := true;
    v.live_percent_default := 10;
    v.live_percent_min := 1;
    v.live_percent_max := 20;
    v.total_percent_max := 60;
    v.spend_share := 0.50;
    v.learner_hour_kes := 1.50;
    v.max_learners := 200;
    v.min_weekly_class_hours := 1.0;
    v.first_month_weeks := 4;
    v.recording_days := 30;
    v.updated_at := now();
  end if;
  return v;
end;
$function$;

CREATE OR REPLACE FUNCTION private.live_settings_read()
  RETURNS SETOF public.live_settings
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return next private.live_settings();
end;
$function$;

CREATE OR REPLACE FUNCTION private.live_since (
  p_school_id uuid
)
  RETURNS date
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select case when private.live_percent(p_school_id) is null then null else (
    select min(d.starts_on) from public.school_deals as d
     where d.school_id = p_school_id
       and d.starts_on <= private.kenya_today()
       and d.live_percent is not null
       -- No deal without live came after it.
       and not exists (
         select 1 from public.school_deals as o
          where o.school_id = p_school_id
            and o.starts_on <= private.kenya_today()
            and o.live_percent is null
            and (o.starts_on > d.starts_on
                 or (o.starts_on = d.starts_on and o.created_at > d.created_at)))
  ) end;
$function$;

CREATE OR REPLACE FUNCTION private.live_week_start (
  p_at timestamp with time zone
)
  RETURNS date
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select date_trunc('week', p_at at time zone 'Africa/Nairobi')::date;
$function$;

CREATE OR REPLACE FUNCTION private.notify_daily (
  p_now timestamp with time zone DEFAULT now()
)
  RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_count integer := 0;
  v_row record;
  v_day text := private.nairobi_day(p_now)::text;
  v_inactive integer := (select inactive_days from private.progress_limits());
begin
  -- A pass ending in seven days, and in one.
  for v_row in
    select s.id, s.user_id, s.ends_at, t.school_id, sc.name as school_name,
           case when s.ends_at < p_now + interval '2 days' then 1 else 7 end as days_left
      from public.learner_subscriptions as s
      join public.learner_tracks as t on t.id = s.track_id
      left join public.schools as sc on sc.id = t.school_id
     where s.status = 'active'
       and ((s.ends_at >= p_now + interval '6 days' and s.ends_at < p_now + interval '7 days')
         or (s.ends_at >= p_now and s.ends_at < p_now + interval '1 day'))
       -- Not if another pass carries on after it.
       and not exists (select 1 from public.learner_subscriptions as later
                        where later.track_id = s.track_id and later.status = 'active'
                          and later.starts_at >= s.ends_at - interval '1 minute')
  loop
    if private.notify(v_row.user_id, 'pass_ending_soon', null,
                      jsonb_strip_nulls(jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_at)),
                      '/pass', 'pass-end:' || v_row.id::text || ':' || v_row.days_left) is not null then
      v_count := v_count + 1;
    end if;
    if v_row.school_id is not null and v_row.days_left = 7 then
      select count(*)::integer + v_count into v_count
        from (select private.notify(p.user_id, 'pass_ending_soon_school', v_row.school_id,
                       jsonb_strip_nulls(jsonb_build_object(
                         'school', v_row.school_name, 'ends', v_row.ends_at,
                         'student', private.person_name(v_row.user_id))),
                       '/school/' || v_row.school_id::text || '/students/' || l.id::text,
                       'pass-end:' || v_row.id::text || ':school', null, null, l.id) as made
                from public.school_student_links as l
                cross join lateral private.notify_school_people(l.school_id, l.branch_id, l.id,
                                     array['owner', 'admin']::public.school_role[]) as p
               where l.school_id = v_row.school_id and l.user_id = v_row.user_id and l.status = 'active') as x
       where x.made is not null;
    end if;
  end loop;

  -- A pass that ended in the last day (owner, 2026-12-06: one pass at a
  -- time, so the learner renews once it ends): told once, unless another
  -- pass carries on after it.
  for v_row in
    select s.id, s.user_id, s.ends_at, sc.name as school_name
      from public.learner_subscriptions as s
      join public.learner_tracks as t on t.id = s.track_id
      left join public.schools as sc on sc.id = t.school_id
     where s.status = 'active'
       and s.ends_at >= p_now - interval '1 day' and s.ends_at < p_now
       and not exists (select 1 from public.learner_subscriptions as later
                        where later.track_id = s.track_id and later.status = 'active'
                          and later.ends_at > s.ends_at)
  loop
    if private.notify(v_row.user_id, 'pass_ended', null,
                      jsonb_strip_nulls(jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_at)),
                      '/pass', 'pass-ended:' || v_row.id::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- A deal the owner has not accepted (owner, 2026-12-11): until they do,
  -- the school takes no new students. The school's newest deal only, once
  -- it is three days old and again at seven (when DriveRush staff hear of
  -- it too); counted from the notice (or from when it was set).
  for v_row in
    -- What DriveRush keeps in all: the deal and any live classes.
    select d.id, d.school_id, d.driverush_percent + coalesce(d.live_percent, 0) as driverush_percent,
           d.starts_on, sc.name as school_name,
           p_now - coalesce(d.notified_at, d.created_at) as age
      from public.school_deals as d
      join public.schools as sc on sc.id = d.school_id and sc.status = 'active'
     where d.acknowledged_at is null
       and coalesce(d.notified_at, d.created_at) <= p_now - interval '3 days'
       and not exists (select 1 from public.school_deals as later
                        where later.school_id = d.school_id
                          and later.created_at > d.created_at)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, null, null, array['owner']::public.school_role[]) as p
     where private.notify(p.user_id, 'deal_to_accept', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'percent', v_row.driverush_percent,
                                'starts', v_row.starts_on),
             '/school/' || v_row.school_id::text || '/agreement',
             'deal-accept:' || v_row.id::text || case when v_row.age >= interval '7 days' then ':7' else ':3' end) is not null;
    if v_row.age >= interval '7 days' then
      select count(*)::integer + v_count into v_count
        from private.staff_people() as st
       where private.notify(st.user_id, 'deal_not_accepted_staff', v_row.school_id,
               jsonb_build_object('school', v_row.school_name, 'percent', v_row.driverush_percent),
               '/console/schools/' || v_row.school_id::text || '/payments',
               'deal-accept:' || v_row.id::text) is not null;
    end if;
  end loop;

  -- A school's deal ending within 30 days (owner, 2026-12-03): its owner
  -- and DriveRush staff, once per deal, while it is the school's latest (a
  -- newer deal already set says nothing). Only deals ending in the window.
  for v_row in
    select d.id, d.school_id, d.ends_on, sc.name as school_name
      from public.school_deals as d
      join public.schools as sc on sc.id = d.school_id and sc.status <> 'archived'
     where d.ends_on > private.nairobi_day(p_now)
       and d.ends_on <= private.nairobi_day(p_now) + 30
       and not exists (select 1 from public.school_deals as later
                        where later.school_id = d.school_id
                          and later.created_at > d.created_at)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, null, null, array['owner']::public.school_role[]) as p
     where private.notify(p.user_id, 'deal_ending', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_on),
             '/school/' || v_row.school_id::text || '/agreement',
             'deal-ending:' || v_row.id::text) is not null;
    select count(*)::integer + v_count into v_count
      from private.staff_people() as st
     where private.notify(st.user_id, 'deal_ending_staff', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_on),
             '/console/schools/' || v_row.school_id::text || '/payments',
             'deal-ending:' || v_row.id::text) is not null;
  end loop;

  -- Quiet for a week, with a running pass: told once, on the day it crosses.
  for v_row in
    select l.id as link_id, l.school_id, l.branch_id, l.user_id, sc.name as school_name
      from public.learner_track_summary as ts
      join public.learner_tracks as t on t.id = ts.track_id
      join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = t.user_id and l.status = 'active'
      join public.schools as sc on sc.id = l.school_id
     where ts.school_id is not null
       and ts.last_active_at >= p_now - make_interval(days => v_inactive + 1)
       and ts.last_active_at < p_now - make_interval(days => v_inactive)
       and private.track_running(t.id)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, v_row.branch_id, v_row.link_id,
                                        array['owner', 'admin']::public.school_role[]) as p
     where private.notify(p.user_id, 'student_inactive', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'student', private.person_name(v_row.user_id),
                                'days', v_inactive),
             '/school/' || v_row.school_id::text || '/students/' || v_row.link_id::text,
             'inactive:' || v_row.link_id::text || ':' || v_day, null, null, v_row.link_id) is not null;
  end loop;

  -- Ready for the test since yesterday.
  for v_row in
    select l.id as link_id, l.school_id, l.branch_id, l.user_id, sc.name as school_name
      from public.learner_track_summary as ts
      join public.learner_tracks as t on t.id = ts.track_id
      join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = t.user_id and l.status = 'active'
      join public.schools as sc on sc.id = l.school_id
     where ts.school_id is not null
       and ts.ready_at >= p_now - interval '1 day' and ts.ready_at < p_now
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, v_row.branch_id, v_row.link_id,
                                        array['owner', 'admin']::public.school_role[]) as p
     where private.notify(p.user_id, 'student_ready', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'student', private.person_name(v_row.user_id)),
             '/school/' || v_row.school_id::text || '/students/' || v_row.link_id::text,
             'ready:' || v_row.link_id::text) is not null;
  end loop;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION private.paystack_school_details (
  p_school_id uuid
)
  RETURNS TABLE (
    business_name text,
    contact_email text,
    contact_name  text,
    contact_phone text,
    school_code   text,
    percent       integer
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select s.name,
         coalesce(op.email, sp.email::text),
         op.full_name,
         nullif(regexp_replace(coalesce(sp.phone, ''), '\s', '', 'g'), ''),
         ps.code::text,
         -- The deal plus live classes' percentage (owner, 2026-12-18).
         private.deal_percent(s.id) + coalesce(private.live_percent(s.id), 0)
    from public.schools as s
    left join public.school_payment_settings as ps on ps.school_id = s.id
    left join public.school_profiles as sp on sp.school_id = s.id
    left join lateral (
      select p.email::text as email, p.full_name
        from public.school_members as m
        join public.profiles as p on p.id = m.user_id
       where m.school_id = s.id and m.role = 'owner'
       order by m.created_at
       limit 1
    ) as op on true
   where s.id = p_school_id;
$function$;

CREATE OR REPLACE FUNCTION private.route_audit_event()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_school text;
  v_link public.school_student_links;
  v_student text;
  v_branch text;
  v_actor text;
  v_subject text;
  v_params jsonb;
  -- What a learner (or someone invited onto a team) is told: never who in
  -- the school did it, whose name may be their email (owner, 2026-12-01).
  v_learner_params jsonb;
  v_base text := '/school/' || new.school_id::text;
  v_dedupe text := 'ev:' || new.id::text;
  v_kind text;
  v_learner uuid;
  v_school_people public.school_role[] := array['owner', 'admin']::public.school_role[];
begin
  select s.name into v_school from public.schools as s where s.id = new.school_id;
  if new.student_link_id is not null then
    select * into v_link from public.school_student_links where id = new.student_link_id;
    v_student := coalesce(private.person_name(v_link.user_id), v_link.email::text);
  end if;
  select b.name into v_branch from public.school_branches as b where b.id = new.branch_id;
  v_actor := case when new.actor_role = 'staff' then 'DriveRush'
                  else private.person_name(new.actor_id) end;
  v_subject := coalesce(private.person_name(new.subject_user_id), new.detail ->> 'email');
  v_params := jsonb_strip_nulls(jsonb_build_object(
    'school', v_school, 'student', v_student, 'branch', v_branch, 'actor', v_actor,
    'admin', v_subject, 'ends', new.detail ->> 'ends_at',
    'price', (new.detail ->> 'price_kes')::integer, 'role', new.detail ->> 'role',
    'fee', nullif((new.detail ->> 'self_enrol_fee_kes')::integer, 0),
    -- A self-joined learner who left the branch: given the school's first.
    'assigned', nullif(new.detail ->> 'branch_choice' = 'assigned', false)));
  v_learner_params := v_params - 'actor';

  case new.action
    when 'student_invited' then
      perform private.notify(p.user_id, 'student_invited', new.school_id, v_params,
                             v_base || '/students?tab=manage',
                             coalesce('bulk:' || (new.detail ->> 'bulk'), v_dedupe),
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      -- A learner who already has an account with that email hears in the
      -- app too (they get the invite email in any case). Like the email, it
      -- opens the school's pay page (owner, 2026-12-11).
      select u.id into v_learner from auth.users as u
       where u.email::extensions.citext = v_link.email and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'school_invited_you', null, v_learner_params,
                             '/pass?invite=' || new.student_link_id::text,
                             'invite:' || new.student_link_id::text,
                             null, new.id, new.student_link_id);
    when 'learner_joined', 'pass_renewed' then
      v_kind := case when new.action = 'pass_renewed' then 'pass_renewed'
                     when new.detail ->> 'source' = 'school_code' then 'learner_self_joined'
                     else 'learner_joined' end;
      perform private.notify(p.user_id, v_kind, new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'pass_started', null, v_learner_params,
                             '/model-town-board/levels', v_dedupe, null, new.id, new.student_link_id);
    when 'student_enrolled' then
      -- A learner who joined by themselves, taken on as the school's own
      -- (owner, 2026-12-05): their next pass has no self-enrolment fee.
      perform private.notify(new.subject_user_id, 'enrolled_by_school', null, v_learner_params,
                             '/pass', v_dedupe, null, new.id, new.student_link_id);
    when 'student_moved' then
      perform private.notify(p.user_id, 'student_moved', new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'moved_branch', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'student_released' then
      perform private.notify(p.user_id, 'student_released', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'released_by_school', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'learner_left' then
      perform private.notify(p.user_id, 'learner_left', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
    when 'admin_invited' then
      -- Someone with an account sees the invite on the bell too.
      select u.id into v_learner from auth.users as u
       where u.email::text = new.detail ->> 'email' and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'team_invite', null,
                             v_learner_params || jsonb_build_object('role', 'admin'),
                             '/school?all', v_dedupe, null, new.id);
    when 'admin_joined', 'admin_declined', 'admin_left' then
      perform private.notify(p.user_id, new.action::text, new.school_id, v_params,
                             v_base || '/team', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'owner_changed' then
      perform private.notify(s.user_id, 'school_handed_over', new.school_id, v_params,
                             '/console/schools/' || new.school_id::text, v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_sent' then
      perform private.notify(s.user_id, 'bank_to_check', new.school_id, v_params,
                             '/console/payments', v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_reviewed' then
      perform private.notify(p.user_id,
                             case when (new.detail ->> 'approved')::boolean then 'bank_approved' else 'bank_refused' end,
                             new.school_id, v_params, v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'deal_set' then
      -- DriveRush set what it keeps of each pass (owner, 2026-12-03; a
      -- percentage since 2026-12-06): the owner hears, and reads it on the
      -- Agreement page.
      perform private.notify(p.user_id, 'deal_changed', new.school_id,
                             jsonb_strip_nulls(jsonb_build_object(
                               'school', v_school, 'actor', v_actor,
                               -- What DriveRush keeps in all: the deal and any live classes.
                               'percent', (new.detail ->> 'percent')::integer
                                          + coalesce((new.detail ->> 'live_percent')::integer, 0),
                               'starts', new.detail ->> 'starts_on', 'ends', new.detail ->> 'ends_on')),
                             v_base || '/agreement', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'live_set' then
      -- Live classes switched on or off (owner, 2026-12-18): staff's change
      -- goes to the owner, who accepts it on the Agreement page; the
      -- owner's own goes to DriveRush staff.
      if coalesce((new.detail ->> 'by_owner')::boolean, false) then
        perform private.notify(s.user_id, 'live_school_changed', new.school_id,
                               jsonb_strip_nulls(jsonb_build_object(
                                 'school', v_school, 'actor', v_actor,
                                 'on', (new.detail ->> 'on')::boolean,
                                 'live', (new.detail ->> 'live_percent')::integer)),
                               '/console/schools/' || new.school_id::text || '/payments',
                               v_dedupe, new.actor_id, new.id)
           from private.staff_people() as s;
      else
        perform private.notify(p.user_id, 'live_changed', new.school_id,
                               jsonb_strip_nulls(jsonb_build_object(
                                 'school', v_school, 'actor', v_actor,
                                 'on', (new.detail ->> 'on')::boolean,
                                 'live', (new.detail ->> 'live_percent')::integer,
                                 'percent', (new.detail ->> 'percent')::integer
                                            + coalesce((new.detail ->> 'live_percent')::integer, 0))),
                               v_base || '/live', v_dedupe, new.actor_id, new.id)
           from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
      end if;
    when 'price_changed' then
      perform private.notify(p.user_id, 'price_changed', new.school_id, v_params,
                             v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    when 'branch_created', 'branch_updated' then
      perform private.notify(p.user_id, 'branch_changed', new.school_id, v_params,
                             v_base || '/branches', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    else
      null;
  end case;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_live_on (
  p_school_id uuid
)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select private.live_percent(p_school_id) is not null
     and private.school_deal_accepted(p_school_id)
     and private.school_takes_payments(p_school_id)
     and exists (select 1 from public.schools as s where s.id = p_school_id and s.status = 'active');
$function$;

CREATE OR REPLACE FUNCTION private.school_live_status (
  p_school_id uuid
)
  RETURNS TABLE (
    live_on                     boolean,
    live_percent                integer,
    pending_acceptance          boolean,
    deal_percent                integer,
    default_live_percent        integer,
    live_percent_min            integer,
    live_percent_max            integer,
    total_percent_max           integer,
    price_kes                   integer,
    live_share_kes              integer,
    blocked                     text,
    owner_blocked               text,
    paused                      text,
    live_since                  date,
    first_month_until           date,
    week_start                  date,
    active_students             integer,
    class_hours                 numeric,
    class_hours_shown           numeric,
    left_learner_hours          numeric,
    next_week_class_hours_shown numeric,
    paid_until                  timestamp with time zone
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_s public.live_settings;
  v_money boolean;
  v_live integer;
  v_now record;
  v_next record;
  v_price integer;
  v_since date;
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_s := private.live_settings();
  v_money := private.is_school_owner(p_school_id) or private.is_staff();
  v_live := private.live_percent(p_school_id);
  v_since := private.live_since(p_school_id);
  select ps.price_kes into v_price from public.school_payment_settings as ps where ps.school_id = p_school_id;
  select * into v_now from private.live_allowance(p_school_id, null);
  select * into v_next from private.live_allowance(p_school_id, v_now.week_start + 7);
  return query select
    v_now.live_on,
    case when v_money then v_live end,
    v_live is not null and not private.school_deal_accepted(p_school_id),
    case when v_money then private.deal_percent(p_school_id) end,
    case when v_money then v_s.live_percent_default::integer end,
    case when v_money then v_s.live_percent_min::integer end,
    case when v_money then v_s.live_percent_max::integer end,
    case when v_money then least(v_s.total_percent_max, 60)::integer end,
    case when v_money then v_price end,
    case when v_money and v_price is not null
         then private.percent_of(v_price, coalesce(v_live, v_s.live_percent_default::integer)) end,
    private.live_blocked(p_school_id, coalesce(v_live, v_s.live_percent_default::integer), false),
    private.live_blocked(p_school_id, v_s.live_percent_default::integer, true),
    -- On, but not running now: why.
    case when v_live is null or v_now.live_on then null
         when not private.school_deal_accepted(p_school_id) then 'deal_not_accepted'
         when not private.school_takes_payments(p_school_id) then 'payments_not_ready'
         else 'school_inactive' end,
    v_since,
    case when v_since is not null and v_s.first_month_weeks > 0
         then v_since + v_s.first_month_weeks * 7 end,
    v_now.week_start,
    v_now.active_students,
    v_now.class_hours,
    v_now.class_hours_shown,
    v_now.left_learner_hours,
    v_next.class_hours_shown,
    v_now.paid_until;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_pass_info (
  p_school_id uuid
)
  RETURNS TABLE (
    code                 text,
    price_kes            integer,
    driverush_percent    integer,
    driverush_share_kes  integer,
    min_price_kes        integer,
    price_below_min      boolean,
    ready                boolean,
    bank_label           text,
    account_name         text,
    pending_bank_label   text,
    pending_account_name text,
    requested_at         timestamp with time zone,
    reviewed_at          timestamp with time zone,
    review_note          text,
    deal_accepted        boolean,
    takes_students       boolean,
    live_percent         integer,
    live_share_kes       integer
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_owner_view boolean;
  v_min integer;
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_owner_view := private.is_school_owner(p_school_id) or private.is_staff();
  v_min := private.school_min_price(p_school_id);
  return query
    select ps.code::text,
           ps.price_kes,
           private.deal_percent(p_school_id),
           -- DriveRush's cut at the school's price today, in shillings.
           private.deal_cut_kes(p_school_id, ps.price_kes),
           v_min,
           -- A floor the su raised past the school's price: checkout refuses
           -- (price_below_min) until the owner sets a new price.
           ps.price_kes < v_min,
           ps.is_active and ps.paystack_subaccount_code is not null,
           case when v_owner_view then ps.bank_label end,
           case when v_owner_view then ps.account_name end,
           case when v_owner_view then ps.pending_bank_label end,
           case when v_owner_view then ps.pending_account_name end,
           case when v_owner_view then ps.requested_at end,
           case when v_owner_view then ps.reviewed_at end,
           case when v_owner_view then ps.review_note end,
           -- Whether the owner accepted the deal in force, and so whether
           -- the school takes new students now (owner, 2026-12-11).
           private.school_deal_accepted(p_school_id),
           ps.is_active and ps.paystack_subaccount_code is not null
             and private.school_deal_accepted(p_school_id),
           -- Live classes (owner, 2026-12-18): their percentage and what it
           -- comes to at the school's price, on top of the deal's cut.
           private.live_percent(p_school_id),
           private.live_cut_kes(p_school_id, ps.price_kes)
      from public.school_payment_settings as ps
     where ps.school_id = p_school_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.school_set_live (
  p_school_id uuid,
  p_on        boolean
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
begin
  if not private.is_school_owner(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.set_live_deal(
    p_school_id,
    case when p_on then (private.live_settings()).live_percent_default::integer end,
    true,
    null);
end;
$function$;

CREATE OR REPLACE FUNCTION private.set_live_deal (
  p_school_id    uuid,
  p_live_percent integer,
  p_by_owner     boolean,
  p_note         text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_s public.live_settings := private.live_settings();
  v_today date := private.kenya_today();
  v_school public.schools;
  v_now public.school_deals;
  v_from integer;
  v_percent integer;
  v_ends date;
  v_id uuid;
  v_blocked text;
  v_later public.school_deals;
  v_cover public.school_deals;
  v_owner_email text;
begin
  -- One change at a time per school.
  select * into v_school from public.schools as s where s.id = p_school_id for update;
  if v_school.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_now := private.current_deal(p_school_id);
  v_from := v_now.live_percent;
  v_percent := private.deal_percent(p_school_id);

  if p_live_percent is null then
    if v_from is null then
      raise exception 'live_already_off' using errcode = 'P0001';
    end if;
    if v_school.status = 'archived' then
      raise exception 'school_inactive' using errcode = 'P0001';
    end if;
    -- Switching off leaves the deal's percentage alone and drops live, so
    -- DriveRush keeps less. When the deal in force waits for the owner
    -- (staff switched live on, say), the latest deal the owner accepted
    -- that kept at least as much covers it: switching off never leaves a
    -- school unable to take students.
    if v_now.acknowledged_at is null then
      select * into v_cover
        from public.school_deals as d
       where d.school_id = p_school_id
         and d.acknowledged_at is not null
         and d.driverush_percent + coalesce(d.live_percent, 0) >= v_percent
       order by d.acknowledged_at desc
       limit 1;
    end if;
    -- The owner may not pass a higher deal they have not accepted by
    -- switching off.
    if p_by_owner and not private.school_deal_accepted(p_school_id) and v_cover.id is null then
      raise exception 'deal_not_accepted' using errcode = 'P0001';
    end if;
  else
    if p_live_percent < v_s.live_percent_min or p_live_percent > v_s.live_percent_max then
      raise exception 'live_percent_out_of_range' using errcode = 'P0001';
    end if;
    if v_from is not distinct from p_live_percent then
      raise exception 'live_unchanged' using errcode = 'P0001';
    end if;
    v_blocked := private.live_blocked(p_school_id, p_live_percent, p_by_owner);
    if v_blocked is not null then
      raise exception '%', v_blocked using errcode = 'P0001';
    end if;
  end if;

  v_ends := case
    when v_now.id is not null and v_now.ends_on > v_today then v_now.ends_on
    else (v_today + make_interval(months => coalesce(
      (select (p.limits ->> 'deal_months')::integer from public.plans as p where p.code = 'school_pass'),
      6)))::date
  end;
  insert into public.school_deals (
    school_id, driverush_percent, live_percent, starts_on, ends_on, note, created_by,
    acknowledged_at, acknowledged_by
  ) values (
    p_school_id, v_percent, p_live_percent, v_today, v_ends,
    nullif(btrim(coalesce(p_note, '')), ''), auth.uid(),
    -- The owner's own change is accepted. Switching off only lowers
    -- DriveRush's share, so staff's keeps the deal in force's acceptance
    -- (or stands on the accepted deal that covers it, above); staff
    -- switching on waits for the owner like any deal.
    case when p_by_owner then now()
         when p_live_percent is null and v_now.acknowledged_at is not null then v_now.acknowledged_at
         when p_live_percent is null and v_cover.id is not null then now() end,
    case when p_by_owner then auth.uid()
         when p_live_percent is null and v_now.acknowledged_at is not null then v_now.acknowledged_by
         when p_live_percent is null and v_cover.id is not null then v_cover.acknowledged_by end
  )
  returning id into v_id;

  -- Each later deal (the one that will be in force on its day) carries the
  -- change too.
  for v_later in
    select distinct on (d.starts_on) d.*
      from public.school_deals as d
     where d.school_id = p_school_id and d.starts_on > v_today
     order by d.starts_on, d.created_at desc
  loop
    if v_later.live_percent is not distinct from p_live_percent then
      continue;
    end if;
    if p_live_percent is not null
       and v_later.driverush_percent + p_live_percent > least(v_s.total_percent_max, 60) then
      raise exception 'live_over_ceiling' using errcode = 'P0001';
    end if;
    insert into public.school_deals (
      school_id, driverush_percent, live_percent, starts_on, ends_on, note, created_by,
      acknowledged_at, acknowledged_by
    ) values (
      p_school_id, v_later.driverush_percent, p_live_percent, v_later.starts_on, v_later.ends_on,
      v_later.note, auth.uid(),
      case when v_later.acknowledged_at is null then null
           when p_by_owner then now()
           when p_live_percent is null then v_later.acknowledged_at end,
      case when v_later.acknowledged_at is null then null
           when p_by_owner then auth.uid()
           when p_live_percent is null then v_later.acknowledged_by end
    );
  end loop;

  perform private.audit(p_school_id, 'live_set', p_detail => jsonb_build_object(
    'deal_id', v_id, 'on', p_live_percent is not null, 'live_percent', p_live_percent,
    'from_live_percent', v_from, 'percent', v_percent, 'by_owner', p_by_owner,
    'starts_on', v_today, 'ends_on', v_ends));

  -- The owner gets the agreement with the change (a record of their own).
  select u.email::text into v_owner_email
    from public.school_members as m join auth.users as u on u.id = m.user_id
   where m.school_id = p_school_id and m.role = 'owner'
   order by m.created_at
   limit 1;
  if v_owner_email is not null then
    perform private.email_deal_notice(v_id, v_owner_email, false);
  end if;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.set_school_deal (
  p_school_id uuid,
  p_percent   integer,
  p_starts_on date,
  p_months    integer,
  p_note      text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_today date := private.kenya_today();
  v_starts date := coalesce(p_starts_on, private.kenya_today());
  v_months integer := coalesce(
    p_months,
    (select (p.limits ->> 'deal_months')::integer from public.plans as p where p.code = 'school_pass'),
    6
  );
  v_from integer := private.deal_percent(p_school_id);
  v_live integer := private.live_percent(p_school_id);
  v_id uuid;
  v_ends date;
begin
  if p_percent is null or p_percent < 10 or p_percent > 50 then
    raise exception 'percent_out_of_range' using errcode = 'P0001';
  end if;
  if v_live is not null
     and p_percent + v_live > least((private.live_settings()).total_percent_max, 60) then
    raise exception 'live_over_ceiling' using errcode = 'P0001';
  end if;
  if v_months < 1 or v_months > 24 then
    raise exception 'bad_term' using errcode = 'P0001';
  end if;
  -- A deal is never backdated: payments already made keep their split.
  if v_starts < v_today or v_starts > v_today + 365 then
    raise exception 'deal_backdated' using errcode = 'P0001';
  end if;
  v_ends := (v_starts + make_interval(months => v_months))::date;
  insert into public.school_deals (school_id, driverush_percent, live_percent, starts_on, ends_on, note, created_by)
  values (p_school_id, p_percent, v_live, v_starts, v_ends, nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  perform private.audit(p_school_id, 'deal_set', p_detail => jsonb_build_object(
    'deal_id', v_id, 'percent', p_percent, 'from_percent', v_from, 'live_percent', v_live,
    'starts_on', v_starts, 'ends_on', v_ends));
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.start_pass_checkout (
  p_plan_code   text,
  p_school_code text DEFAULT NULL::text,
  p_branch_id   uuid DEFAULT NULL::uuid,
  p_link_id     uuid DEFAULT NULL::uuid
)
  RETURNS TABLE (
    payment_id   uuid,
    reference    text,
    amount_kes   integer,
    email        text,
    school_id    uuid,
    school_name  text,
    checkout_url text
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
declare
  v_uid uuid := auth.uid();
  v_again public.payments;
  v_email extensions.citext;
  v_plan public.plans;
  v_settings public.school_payment_settings;
  v_school public.schools;
  v_branch_id uuid;
  v_branch_picked boolean := false;
  v_link public.school_student_links;
  v_amount integer;
  v_share integer;
  v_percent integer;
  v_fee integer := 0;
  v_cover integer := 0;
  v_live integer := 0;
  v_live_percent integer;
  v_ref text := 'dr_' || replace(gen_random_uuid()::text, '-', '');
  v_payment_id uuid;
  v_list integer;
  v_offer uuid;
  v_track uuid;
  v_ends timestamptz;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select u.email::extensions.citext into v_email
    from auth.users as u where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'email_unconfirmed' using errcode = 'P0001';
  end if;

  select * into v_plan from public.plans as p
   where p.code = p_plan_code and p.is_active and p.audience = 'learner'
     and (p.code = 'school_pass' or p.code = any (private.own_pass_codes()));
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;

  if v_plan.code = 'school_pass' then
    if p_link_id is not null then
      -- The learner's own invite (by confirmed email, not lapsed) or
      -- enrolment.
      select * into v_link from public.school_student_links as l
       where l.id = p_link_id
         and ((l.status = 'pending' and l.expires_at > now()
               and (l.user_id = v_uid or (l.user_id is null and l.email = v_email)))
              or (l.status = 'active' and l.user_id = v_uid));
      if v_link.id is null then
        raise exception 'bad_invite' using errcode = 'P0001';
      end if;
      select * into v_settings from public.school_payment_settings as ps
       where ps.school_id = v_link.school_id;
    elsif nullif(btrim(p_school_code), '') is not null then
      select * into v_settings from public.school_payment_settings as ps
       where ps.code = upper(btrim(p_school_code))::extensions.citext;
    end if;
    if v_settings.school_id is not null then
      select * into v_school from public.schools as s
       where s.id = v_settings.school_id and s.status = 'active';
    end if;
    -- Only a school that is public (its owner made it ready) and takes
    -- payments sells a pass: a learner never pays into a half-made school.
    if v_school.id is null or not v_settings.is_active
       or v_settings.paystack_subaccount_code is null
       or not private.is_active_school(v_school.id) then
      raise exception 'bad_code' using errcode = 'P0001';
    end if;
    -- A school whose owner has not accepted its deal in force takes no new
    -- students (owner, 2026-12-11): whoever is already its student renews,
    -- anyone else (an invite, the code, "Find my school") waits.
    if not private.school_deal_accepted(v_school.id)
       and not exists (select 1 from public.school_student_links as l
                        where l.school_id = v_school.id and l.user_id = v_uid
                          and l.status = 'active') then
      raise exception 'school_not_taking_students' using errcode = 'P0001';
    end if;

    if p_branch_id is not null then
      select b.id into v_branch_id from public.school_branches as b
       where b.id = p_branch_id and b.school_id = v_school.id and b.is_active;
      if v_branch_id is null then
        raise exception 'branch_inactive' using errcode = 'P0001';
      end if;
      v_branch_picked := true;
    else
      select l.branch_id into v_branch_id
        from public.school_student_links as l
        join public.school_branches as b on b.id = l.branch_id and b.is_active
       where l.school_id = v_school.id and l.email = v_email and l.status in ('active', 'pending')
       order by l.id = v_link.id desc nulls last, l.status = 'active' desc
       limit 1;
      -- No pick and no link (owner, 2026-12-05: the branch is optional):
      -- the school's first open branch. A public school has one.
      if v_branch_id is null then
        select b.id into v_branch_id from public.school_branches as b
         where b.school_id = v_school.id and b.is_active
         order by b.created_at, b.name
         limit 1;
      end if;
      if v_branch_id is null then
        raise exception 'branch_required' using errcode = 'P0001';
      end if;
    end if;

    v_amount := v_settings.price_kes;
    -- A school price under the floor (the su raised it since) is refused,
    -- not raised behind the learner's back: the school sets a new price.
    if v_amount < private.school_min_price(v_school.id) then
      raise exception 'price_below_min' using errcode = 'P0001';
    end if;
    -- DriveRush's cut is the school's deal in force today, a percentage of
    -- its price (owner, 2026-12-06), fixed on the payment now with the
    -- percentage it came from.
    v_percent := private.deal_percent(v_school.id);
    v_share := private.deal_cut_kes(v_school.id, v_amount);
    -- A school with live classes gives its live percentage more (owner,
    -- 2026-12-18; docs/live/economics.md), fixed here like the cut and
    -- part of DriveRush's share, so Paystack's exact transaction_charge
    -- carries it.
    v_live_percent := private.live_percent(v_school.id);
    v_live := private.live_cut_kes(v_school.id, v_amount);
    v_share := v_share + v_live;
    if v_share is null or v_share <= 0 or v_share >= v_amount then
      raise exception 'price_below_min' using errcode = 'P0001';
    end if;
    -- A learner the school did not bring pays the self-enrolment fee on top
    -- (owner, 2026-12-05): DriveRush's, less the part left with the school
    -- for Paystack's fee on it, so the school's part is untouched.
    v_fee := private.self_enrol_fee_for(v_school.id, v_uid, v_email);
    if v_fee > 0 then
      v_cover := private.self_enrol_cover();
      v_amount := v_amount + v_fee;
      v_share := v_share + v_fee - v_cover;
    end if;
  else
    select c.price_kes, c.list_price_kes, c.offer_id into v_amount, v_list, v_offer
      from private.current_price(v_plan.id) as c;
    v_share := v_amount;
  end if;

  -- One pass at a time per track (owner, 2026-12-06): the learner renews
  -- once what runs on that track has ended.
  select t.id into v_track from public.learner_tracks as t
   where t.user_id = v_uid and t.school_id is not distinct from v_school.id;
  if v_track is not null then
    v_ends := private.track_pass_ends_at(v_track);
    if v_ends > now() then
      raise exception 'pass_running' using errcode = 'P0001',
        detail = to_char(v_ends at time zone 'Africa/Nairobi', 'YYYY-MM-DD"T"HH24:MI:SS');
    end if;
  end if;

  select * into v_again from public.payments as p
   where p.payer_user_id = v_uid and p.status = 'pending'
     and p.plan_id = v_plan.id and p.amount_kes = v_amount
     and p.school_id is not distinct from v_school.id
     and p.branch_id is not distinct from v_branch_id
     and p.branch_picked = v_branch_picked
     and p.checkout_url is not null
     and p.created_at > now() - interval '30 minutes'
   order by p.created_at desc
   limit 1;
  if v_again.id is not null then
    return query select v_again.id, v_again.provider_ref, v_amount, v_email::text,
                        v_school.id, v_school.name, v_again.checkout_url;
    return;
  end if;

  if (select count(*) from public.payments as p
       where p.payer_user_id = v_uid and p.created_at > now() - interval '1 hour')
     >= private.checkout_hourly_cap() then
    raise exception 'too_many_tries' using errcode = 'P0001';
  end if;

  insert into public.payments (
    payer_user_id, school_id, branch_id, plan_id, amount_kes,
    driverush_share_kes, school_share_kes, self_enrol_fee_kes, self_enrol_cover_kes, deal_percent,
    live_percent, live_share_kes,
    branch_picked, period, list_price_kes, price_offer_id, provider, provider_ref
  ) values (
    v_uid, v_school.id, v_branch_id, v_plan.id, v_amount,
    v_share, v_amount - v_share, v_fee, v_cover, v_percent,
    v_live_percent, v_live, v_branch_picked,
    v_plan.period, v_list, v_offer, 'paystack', v_ref
  )
  returning id into v_payment_id;

  return query select v_payment_id, v_ref, v_amount, v_email::text, v_school.id, v_school.name,
                      null::text;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_live_schools()
  RETURNS TABLE (
    school_id           uuid,
    name                text,
    status              public.school_status,
    deal_percent        integer,
    live_percent        integer,
    live_on             boolean,
    pending_acceptance  boolean,
    takes_payments      boolean,
    live_since          date,
    first_month         boolean,
    active_students     integer,
    class_hours_shown   numeric,
    live_money_week_kes numeric,
    live_kes_this_month bigint
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.admin_live_schools();
$function$;

REVOKE ALL ON FUNCTION "public"."admin_live_schools"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_set_live_settings (
  p_live_percent_default   integer,
  p_live_percent_min       integer,
  p_live_percent_max       integer,
  p_total_percent_max      integer,
  p_spend_share            numeric,
  p_learner_hour_kes       numeric,
  p_max_learners           integer,
  p_min_weekly_class_hours numeric,
  p_first_month_weeks      integer,
  p_recording_days         integer
)
  RETURNS void
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.admin_set_live_settings(
    p_live_percent_default, p_live_percent_min, p_live_percent_max, p_total_percent_max,
    p_spend_share, p_learner_hour_kes, p_max_learners, p_min_weekly_class_hours,
    p_first_month_weeks, p_recording_days);
$function$;

REVOKE ALL ON FUNCTION "public"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.admin_set_school_live (
  p_school_id    uuid,
  p_live_percent integer,
  p_note         text    DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.admin_set_school_live(p_school_id, p_live_percent, p_note);
$function$;

REVOKE ALL ON FUNCTION "public"."admin_set_school_live"(uuid, integer, text) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.live_settings_read()
  RETURNS SETOF public.live_settings
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.live_settings_read();
$function$;

REVOKE ALL ON FUNCTION "public"."live_settings_read"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.school_live_status (
  p_school_id uuid
)
  RETURNS TABLE (
    live_on                     boolean,
    live_percent                integer,
    pending_acceptance          boolean,
    deal_percent                integer,
    default_live_percent        integer,
    live_percent_min            integer,
    live_percent_max            integer,
    total_percent_max           integer,
    price_kes                   integer,
    live_share_kes              integer,
    blocked                     text,
    owner_blocked               text,
    paused                      text,
    live_since                  date,
    first_month_until           date,
    week_start                  date,
    active_students             integer,
    class_hours                 numeric,
    class_hours_shown           numeric,
    left_learner_hours          numeric,
    next_week_class_hours_shown numeric,
    paid_until                  timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.school_live_status(p_school_id);
$function$;

REVOKE ALL ON FUNCTION "public"."school_live_status"(uuid) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.school_pass_info (
  p_school_id uuid
)
  RETURNS TABLE (
    code                 text,
    price_kes            integer,
    driverush_percent    integer,
    driverush_share_kes  integer,
    min_price_kes        integer,
    price_below_min      boolean,
    ready                boolean,
    bank_label           text,
    account_name         text,
    pending_bank_label   text,
    pending_account_name text,
    requested_at         timestamp with time zone,
    reviewed_at          timestamp with time zone,
    review_note          text,
    deal_accepted        boolean,
    takes_students       boolean,
    live_percent         integer,
    live_share_kes       integer
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select * from private.school_pass_info(p_school_id);
$function$;

REVOKE ALL ON FUNCTION "public"."school_pass_info"(uuid) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.school_set_live (
  p_school_id uuid,
  p_on        boolean
)
  RETURNS uuid
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  select private.school_set_live(p_school_id, p_on);
$function$;

REVOKE ALL ON FUNCTION "public"."school_set_live"(uuid, boolean) FROM PUBLIC, "anon";

ALTER TABLE "public"."live_settings"
  ADD CONSTRAINT "live_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."payments"
  ADD CONSTRAINT "payments_check4" CHECK ((live_share_kes <= driverush_share_kes));

ALTER TABLE "public"."payments"
  ADD CONSTRAINT "payments_check5" CHECK (((live_share_kes = 0) OR (school_id IS NOT NULL)));

ALTER TABLE "public"."payments"
  ADD CONSTRAINT "payments_check6" CHECK (((live_share_kes = 0) OR (live_percent IS NOT NULL)));

ALTER TABLE "public"."payments"
  ADD CONSTRAINT "payments_check7" CHECK (((status = ANY (ARRAY['succeeded'::public.payment_status, 'refunded'::public.payment_status])) = (settled_at IS NOT NULL)));

ALTER TABLE "public"."payments"
  ADD CONSTRAINT "payments_live_percent_check" CHECK (((live_percent IS NULL) OR ((live_percent >= 1) AND (live_percent <= 20))));

ALTER TABLE "public"."payments"
  ADD CONSTRAINT "payments_live_share_kes_check" CHECK ((live_share_kes >= 0));

ALTER TABLE "public"."school_deals"
  ADD CONSTRAINT "school_deals_check1" CHECK (((driverush_percent + COALESCE((live_percent)::integer, 0)) <= 60));

ALTER TABLE "public"."school_deals"
  ADD CONSTRAINT "school_deals_check2" CHECK (((acknowledged_by IS NULL) OR (acknowledged_at IS NOT NULL)));

ALTER TABLE "public"."school_deals"
  ADD CONSTRAINT "school_deals_live_percent_check" CHECK (((live_percent IS NULL) OR ((live_percent >= 1) AND (live_percent <= 20))));

CREATE INDEX live_settings_updated_by_idx ON public.live_settings USING btree (updated_by)
  WHERE (updated_by IS NOT NULL);

CREATE POLICY "live_settings: clients no access" ON "public"."live_settings"
  FOR ALL
  TO "anon", "authenticated"
  USING (false)
  WITH CHECK (false);

COMMENT ON COLUMN "public"."school_deals"."live_percent" IS 'Live classes: the extra percentage of each pass DriveRush keeps while the school has live classes (null: none). Part of DriveRush''s cut at checkout (private.live_cut_kes) and of the Paystack split.';

COMMENT ON FUNCTION "private"."admin_live_schools"() IS 'Staff: every school with a live deal in force, its hours this week and its live money this month.';

COMMENT ON FUNCTION "private"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) IS 'The su: changes the live settings (platform_audit_events: live_settings_set).';

COMMENT ON FUNCTION "private"."admin_set_school_live"(uuid, integer, text) IS 'Staff: a school''s live classes on at a percentage (the su''s range), changed, or off (null); the owner accepts it.';

COMMENT ON FUNCTION "private"."live_allowance"(uuid, date) IS 'A school''s live hours for a week: live money, budget, learner-hours, active students, class-hours (docs/live/economics.md).';

COMMENT ON FUNCTION "private"."live_blocked"(uuid, integer, boolean) IS 'Why live classes cannot be switched on for a school now (school_in_setup, school_inactive, payments_not_ready, deal_not_accepted, live_over_ceiling), or null.';

COMMENT ON FUNCTION "private"."live_cut_kes"(uuid, integer) IS 'The live part of a pass at this price through a school today, in whole shillings (rounded down).';

COMMENT ON FUNCTION "private"."live_hours"(numeric, integer, numeric, numeric, integer, numeric) IS 'The weekly hours formula''s arithmetic (pure; mirrored by app/lib/live/allowance.ts).';

COMMENT ON FUNCTION "private"."live_percent"(uuid) IS 'The live percentage of the school''s deal in force, or null (no live classes).';

COMMENT ON FUNCTION "private"."live_settings"() IS 'The su''s live settings (the one row, or the starting values).';

COMMENT ON FUNCTION "private"."live_settings_read"() IS 'Staff: the su''s live settings.';

COMMENT ON FUNCTION "private"."live_since"(uuid) IS 'The day the school''s current run of live deals began, or null when live is off.';

COMMENT ON FUNCTION "private"."live_week_start"(timestamp with time zone) IS 'The Monday (Nairobi) that starts the week holding this moment.';

COMMENT ON FUNCTION "private"."school_live_on"(uuid) IS 'Whether live classes run for a school now: a live deal in force and accepted, the school active and taking payments.';

COMMENT ON FUNCTION "private"."school_live_status"(uuid) IS 'A school''s live classes: on or why not, the live percentage (owner and staff), this week''s and next week''s hours.';

COMMENT ON FUNCTION "private"."school_pass_info"(uuid) IS 'School team: the school''s pass code, price, its deal''s percentage and cut at that price, the lowest price (and whether the price is below it), readiness; the bank to owner and staff.';

COMMENT ON FUNCTION "private"."school_set_live"(uuid, boolean) IS 'School owner only: live classes on (at the su''s default percentage) or off; accepted at once.';

COMMENT ON FUNCTION "private"."set_live_deal"(uuid, integer, boolean, text) IS 'Switches live classes on or off for a school as a new deal from today (later deals carry it too); audited (live_set), the owner emailed.';

COMMENT ON FUNCTION "public"."admin_live_schools"() IS 'Staff: every school with a live deal in force, its hours this week and its live money this month.';

COMMENT ON FUNCTION "public"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) IS 'The su: changes the live settings (platform_audit_events: live_settings_set).';

COMMENT ON FUNCTION "public"."admin_set_school_live"(uuid, integer, text) IS 'Staff: a school''s live classes on at a percentage (the su''s range), changed, or off (null); the owner accepts it.';

COMMENT ON FUNCTION "public"."live_settings_read"() IS 'Staff: the su''s live settings.';

COMMENT ON FUNCTION "public"."school_live_status"(uuid) IS 'A school''s live classes: on or why not, the live percentage (owner and staff), this week''s and next week''s hours.';

COMMENT ON FUNCTION "public"."school_pass_info"(uuid) IS 'School team: the school''s pass code, price, its deal''s percentage and cut at that price, the lowest price (and whether the price is below it), readiness; the bank to owner and staff.';

COMMENT ON FUNCTION "public"."school_set_live"(uuid, boolean) IS 'School owner only: live classes on (at the su''s default percentage) or off; accepted at once.';

COMMENT ON TABLE "public"."live_settings" IS 'The su''s settings for live classes: the live deal''s percentage, range and ceiling, and the weekly hours formula (docs/live/economics.md). One row; admin_set_live_settings.';

REVOKE ALL ON FUNCTION "private"."admin_live_schools"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_live_schools"() TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_live_schools"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_live_schools"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_live_schools"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) TO "service_role";

REVOKE ALL ON FUNCTION "private"."admin_set_school_live"(uuid, integer, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."admin_set_school_live"(uuid, integer, text) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."admin_set_school_live"(uuid, integer, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_set_school_live"(uuid, integer, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."admin_set_school_live"(uuid, integer, text) TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_allowance"(uuid, date) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_allowance"(uuid, date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_allowance"(uuid, date) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_allowance"(uuid, date) TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_blocked"(uuid, integer, boolean) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_blocked"(uuid, integer, boolean) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_blocked"(uuid, integer, boolean) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_blocked"(uuid, integer, boolean) TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_cut_kes"(uuid, integer) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_cut_kes"(uuid, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_cut_kes"(uuid, integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_cut_kes"(uuid, integer) TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_hours"(numeric, integer, numeric, numeric, integer, numeric) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_hours"(numeric, integer, numeric, numeric, integer, numeric) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_hours"(numeric, integer, numeric, numeric, integer, numeric) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_hours"(numeric, integer, numeric, numeric, integer, numeric) TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_percent"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_percent"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_percent"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_percent"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_settings"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_settings"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_settings"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_settings"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_settings_read"() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."live_settings_read"() TO "authenticated";

REVOKE ALL ON FUNCTION "private"."live_settings_read"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_settings_read"() TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_settings_read"() TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_since"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_since"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_since"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_since"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."live_week_start"(timestamp WITH time zone) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."live_week_start"(timestamp WITH time zone) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_week_start"(timestamp WITH time zone) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."live_week_start"(timestamp WITH time zone) TO "service_role";

REVOKE ALL ON FUNCTION "private"."school_live_on"(uuid) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."school_live_on"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_live_on"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_live_on"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."school_live_status"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."school_live_status"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."school_live_status"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_live_status"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_live_status"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."school_pass_info"(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."school_pass_info"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."school_pass_info"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_pass_info"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_pass_info"(uuid) TO "service_role";

REVOKE ALL ON FUNCTION "private"."school_set_live"(uuid, boolean) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "private"."school_set_live"(uuid, boolean) TO "authenticated";

REVOKE ALL ON FUNCTION "private"."school_set_live"(uuid, boolean) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_set_live"(uuid, boolean) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."school_set_live"(uuid, boolean) TO "service_role";

REVOKE ALL ON FUNCTION "private"."set_live_deal"(uuid, integer, boolean, text) FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."set_live_deal"(uuid, integer, boolean, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "private"."set_live_deal"(uuid, integer, boolean, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "private"."set_live_deal"(uuid, integer, boolean, text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_live_schools"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_live_schools"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_live_schools"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_live_schools"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_set_live_settings"(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."admin_set_school_live"(uuid, integer, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."admin_set_school_live"(uuid, integer, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_set_school_live"(uuid, integer, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."admin_set_school_live"(uuid, integer, text) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."live_settings_read"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."live_settings_read"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."live_settings_read"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."live_settings_read"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."school_live_status"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."school_live_status"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_live_status"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_live_status"(uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."school_pass_info"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."school_pass_info"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_pass_info"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_pass_info"(uuid) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."school_set_live"(uuid, boolean) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."school_set_live"(uuid, boolean) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_set_live"(uuid, boolean) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."school_set_live"(uuid, boolean) TO "service_role";

REVOKE ALL ON TABLE "public"."live_settings" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."live_settings" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."live_settings" TO "service_role";

REVOKE ALL ("live_percent") ON TABLE "public"."payments" FROM "authenticated";

GRANT SELECT ("live_percent") ON TABLE "public"."payments" TO "authenticated";

REVOKE ALL ("live_share_kes") ON TABLE "public"."payments" FROM "authenticated";

GRANT SELECT ("live_share_kes") ON TABLE "public"."payments" TO "authenticated";

-- The su's live settings start at their defaults (docs/live/economics.md);
-- the one row, changed only by admin_set_live_settings.
INSERT INTO "public"."live_settings" ("id") VALUES (true) ON CONFLICT ("id") DO NOTHING;
