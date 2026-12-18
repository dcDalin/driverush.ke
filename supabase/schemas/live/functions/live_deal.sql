-- ===================================================
-- FUNCTIONS: the live deal and the weekly hours (owner, 2026-12-18)
-- ===================================================
-- docs/live/economics.md. A school that wants live classes opts in, and its
-- deal changes: DriveRush keeps its live percentage more of each school
-- pass (10 points to start, the su's setting), which pays for the video.
-- Opting in or out is a new deal (public.school_deals is append-only), so
-- it is told, accepted and audited like any deal, and it reaches Paystack
-- the same way: the new row marks the school for a sync
-- (private.paystack_sync_trigger) and private.paystack_school_details gives
-- the subaccount the deal plus the live percentage. The checkout fixes the
-- live part on each payment (payments.live_share_kes, inside
-- driverush_share_kes and so inside Paystack's exact transaction_charge).
--
-- Who switches it:
--   the owner       on their dashboard's Live classes page, at the su's
--                   default percentage; their own change, so accepted at
--                   once (school_set_live)
--   DriveRush staff on the console's Payments tab, any percentage in the
--                   su's range; the owner accepts it like any deal
--                   (admin_set_school_live)
-- Turning it on needs the school active, a bank DriveRush approved live on
-- Paystack (private.school_takes_payments: "only when the subaccount is
-- approved") and the deal plus the live percentage under the su's ceiling;
-- the owner also needs the deal in force accepted. Turning it off needs
-- none of the money checks: a school can always leave.
--
-- Live classes run (private.school_live_on) while a live deal is in force
-- and accepted, the school is active and it takes payments. A bank that
-- goes away pauses them; nothing else changes.
--
-- The hours: private.live_allowance, the only home of the formula
-- (economics.md, The weekly hours formula), and private.live_hours, its
-- arithmetic, mirrored by app/lib/live/allowance.ts (parity test
-- test/db/live-allowance.test.ts).

-- The su's settings: the one row, or the starting values should it be
-- missing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the live functions below
create or replace function private.live_settings()
returns public.live_settings
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- The live percentage of the school's deal in force, or null (no live
-- classes).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: live_cut_kes, school_live_on, live_allowance, start_pass_checkout, paystack_school_details, set_school_deal, set_live_deal, school_pass_info
create or replace function private.live_percent(p_school_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (private.current_deal(p_school_id)).live_percent::integer;
$$;

-- The live part of a pass at p_price_kes through this school today, in
-- whole shillings, rounded down like the deal's cut (0 without live).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: start_pass_checkout, school_pass_info, school_live_status
create or replace function private.live_cut_kes(p_school_id uuid, p_price_kes integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select private.percent_of(p_price_kes, coalesce(private.live_percent(p_school_id), 0));
$$;

-- Whether live classes run for a school now: a live deal in force and
-- accepted, the school active, and taking payments (an approved bank live).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: live_allowance, school_live_status, admin_live_schools
create or replace function private.school_live_on(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.live_percent(p_school_id) is not null
     and private.school_deal_accepted(p_school_id)
     and private.school_takes_payments(p_school_id)
     and exists (select 1 from public.schools as s where s.id = p_school_id and s.status = 'active');
$$;

-- The day the school's current run of live deals began (the first live
-- deal after the last deal without live), or null when live is off now.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: live_allowance, school_live_status, admin_live_schools
create or replace function private.live_since(p_school_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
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
$$;

-- The Monday (Nairobi) that starts the week holding p_at.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: live_allowance, school_live_status, admin_live_schools
create or replace function private.live_week_start(p_at timestamptz)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select date_trunc('week', p_at at time zone 'Africa/Nairobi')::date;
$$;

-- The formula's arithmetic (economics.md): from a week's live money L and
-- its active students N, the budget B = s × L, the learner-hours
-- S = B ÷ c, the seats min(N, cap), and the class-hours H = S ÷ seats, at
-- least the minimum once there is live money; H shown rounded down to the
-- half hour. Pure, so the app's mirror (app/lib/live/allowance.ts) can be
-- checked against it.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: live_allowance; the parity test (service role)
create or replace function private.live_hours(
  p_live_money_kes numeric,
  p_active integer,
  p_spend_share numeric,
  p_learner_hour_kes numeric,
  p_max_learners integer,
  p_min_hours numeric
)
returns table (
  budget_kes numeric,
  learner_hours numeric,
  seats integer,
  class_hours numeric,
  class_hours_shown numeric
)
language plpgsql
immutable
security definer
set search_path = ''
as $$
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
$$;

-- A school's live hours for the week starting p_week_start (a Monday,
-- Nairobi; this week when null), economics.md:
--   L   live money: each paid, unrefunded pass on the school's track that
--       runs in the week gives its live part (payments.live_share_kes) times
--       the share of its own length that falls in the week. In the first
--       weeks after the school opted in (live_settings.first_month_weeks), a
--       pass sold before, with no live part, counts as if it had one at
--       today's live percentage (DriveRush pays).
--   N   active students: learners with a pass running on the school's track
--       (this week: now; a later week: at its start). Free time counts here
--       and gives nothing to L.
--   then private.live_hours. Learner-hours used come from attendance once
--   classes run (docs/live/data-model.md); none are counted yet.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_live_status, admin_live_schools
create or replace function private.live_allowance(p_school_id uuid, p_week_start date default null)
returns table (
  week_start date,
  live_percent integer,
  live_on boolean,
  live_since date,
  first_month boolean,
  live_money_kes numeric,
  budget_kes numeric,
  learner_hours numeric,
  used_learner_hours numeric,
  left_learner_hours numeric,
  active_students integer,
  seats integer,
  class_hours numeric,
  class_hours_shown numeric,
  paid_until timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- Why live classes cannot be switched on for a school now, or null when
-- they can: school_in_setup, school_inactive, payments_not_ready (no bank
-- DriveRush approved live), deal_not_accepted (the owner only: accept the
-- deal in force first), live_over_ceiling (at p_live_percent).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: set_live_deal, school_live_status, admin_live_schools
create or replace function private.live_blocked(
  p_school_id uuid,
  p_live_percent integer,
  p_by_owner boolean
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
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
$$;

-- How long an owner's live classes stay on once they start (owner,
-- 2026-12-19: no switching on and off week to week). Mirrored by
-- LIVE_LOCK_DAYS in supabase/functions/_shared/emails/deal-words.ts
-- (parity test apps/web/test/db/live-allowance.test.ts).
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: private.live_locked_until
create or replace function private.live_lock_days()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 7;
$$;

-- Until when the owner may not switch live classes off: 7 days from the
-- moment they started, which is the owner's own switch-on, or their yes to
-- the deal staff switched on with (a switch-on still waiting for that yes
-- holds nothing: the owner may decline it). A change of percentage while
-- on does not start the days again. Null when off, or the days are over.
-- DriveRush staff are never held back (support).
--
-- Access:  service_role
-- Guard:   none (callers guard)
-- Callers: set_live_deal, school_live_status
create or replace function private.live_locked_until(p_school_id uuid)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event record;
  v_started timestamptz;
  v_until timestamptz;
begin
  if private.live_percent(p_school_id) is null then
    return null;
  end if;
  -- The latest switch-on from off: when this run of live classes began.
  select e.occurred_at, coalesce((e.detail ->> 'by_owner')::boolean, false) as by_owner,
         (e.detail ->> 'deal_id')::uuid as deal_id
    into v_event
    from public.school_audit_events as e
   where e.school_id = p_school_id and e.action = 'live_set'
     and (e.detail ->> 'on')::boolean
     and e.detail ->> 'from_live_percent' is null
   order by e.occurred_at desc
   limit 1;
  if v_event.occurred_at is null then
    return null;
  end if;
  if v_event.by_owner then
    v_started := v_event.occurred_at;
  else
    -- The owner's first yes to a live deal from that switch-on on (staff may
    -- have changed the percentage before they answered).
    select min(d.acknowledged_at) into v_started
      from public.school_deals as d
     where d.school_id = p_school_id and d.live_percent is not null
       and d.acknowledged_at is not null
       and d.created_at >= (select x.created_at from public.school_deals as x where x.id = v_event.deal_id);
  end if;
  v_until := v_started + make_interval(days => private.live_lock_days());
  return case when v_until > now() then v_until end;
end;
$$;

-- Switches live classes on (p_live_percent) or off (null) for a school, as
-- a new deal from today: the deal in force's percentage and end, with the
-- new live percentage. A deal set to start later gets the same change (a
-- copy, set later, wins on its day), so the change outlasts it. The owner's
-- own change is accepted at once (and on a later deal they had accepted);
-- staff switching on waits for the owner like any deal, and staff
-- switching off keeps the acceptance the deal had (it only lowers
-- DriveRush's share). Audited (`live_set`: the
-- owner hears of staff's, staff hear of the owner's) and the owner is
-- emailed the agreement. Returns the new deal.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; its callers check the caller)
-- Callers: school_set_live, admin_set_school_live
create or replace function private.set_live_deal(
  p_school_id uuid,
  p_live_percent integer,
  p_by_owner boolean,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
    -- Once on, an owner's live classes stay on 7 days (owner, 2026-12-19).
    if p_by_owner and private.live_locked_until(p_school_id) is not null then
      raise exception 'live_locked' using errcode = 'P0001';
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
$$;

-- The owner switches live classes on (at the su's default percentage) or
-- off. Their own change, so accepted at once. Returns the new deal.
--
-- Access:  authenticated (the school's owner)
-- Guard:   school (private.is_school_owner)
-- Callers: school dashboard Live classes page (session)
create or replace function private.school_set_live(p_school_id uuid, p_on boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- DriveRush staff switch a school's live classes on at p_live_percent (the
-- su's range), change it, or switch them off (null). The owner accepts it
-- like any deal. Returns the new deal.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console Payments tab (session)
create or replace function private.admin_set_school_live(
  p_school_id uuid,
  p_live_percent integer,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.set_live_deal(p_school_id, p_live_percent, false, p_note);
end;
$$;

-- A school's live classes for its dashboard and the console: whether they
-- are on, why not, the live percentage and what it comes to at the
-- school's price (owner and staff only; null to an admin), and this week's
-- and next week's hours.
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (is_school_member or is_staff; the money to owner and staff)
-- Callers: school dashboard Live classes page (session), console Payments tab (session)
create or replace function private.school_live_status(p_school_id uuid)
returns table (
  live_on boolean,
  live_percent integer,
  pending_acceptance boolean,
  deal_percent integer,
  default_live_percent integer,
  live_percent_min integer,
  live_percent_max integer,
  total_percent_max integer,
  price_kes integer,
  live_share_kes integer,
  blocked text,
  owner_blocked text,
  paused text,
  live_since date,
  first_month_until date,
  week_start date,
  active_students integer,
  class_hours numeric,
  class_hours_shown numeric,
  left_learner_hours numeric,
  next_week_class_hours_shown numeric,
  paid_until timestamptz,
  locked_until timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
    v_now.paid_until,
    private.live_locked_until(p_school_id);
end;
$$;

-- The su's settings, for the console.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console Live classes page (session)
create or replace function private.live_settings_read()
returns setof public.live_settings
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return next private.live_settings();
end;
$$;

-- The su changes the live settings. A change applies to new live deals
-- (the default and the range) and to the hours at once (s, c, the cap, the
-- minimum, the first month); deals and payments keep their percentages.
-- Recorded in platform_audit_events with what it was.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Live classes page (session)
create or replace function private.admin_set_live_settings(
  p_live_percent_default integer,
  p_live_percent_min integer,
  p_live_percent_max integer,
  p_total_percent_max integer,
  p_spend_share numeric,
  p_learner_hour_kes numeric,
  p_max_learners integer,
  p_min_weekly_class_hours numeric,
  p_first_month_weeks integer,
  p_recording_days integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- Every school with live classes on, waiting for its owner, or paused, for
-- the console's Live classes page: the deal, this week's hours and the
-- live money taken this month (Nairobi).
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console Live classes page (session)
create or replace function private.admin_live_schools()
returns table (
  school_id uuid,
  name text,
  status public.school_status,
  deal_percent integer,
  live_percent integer,
  live_on boolean,
  pending_acceptance boolean,
  takes_payments boolean,
  live_since date,
  first_month boolean,
  active_students integer,
  class_hours_shown numeric,
  live_money_week_kes numeric,
  live_kes_this_month bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- ── Public wrappers ─────────────────────────────────────────────────────

-- Access:  authenticated (the school's owner)
-- Guard:   school (the private body checks private.is_school_owner)
-- Callers: school dashboard Live classes page (session)
create or replace function public.school_set_live(p_school_id uuid, p_on boolean)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.school_set_live(p_school_id, p_on);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console Payments tab (session)
create or replace function public.admin_set_school_live(
  p_school_id uuid,
  p_live_percent integer,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_live(p_school_id, p_live_percent, p_note);
$$;

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body checks is_school_member or is_staff)
-- Callers: school dashboard Live classes page (session), console Payments tab (session)
create or replace function public.school_live_status(p_school_id uuid)
returns table (
  live_on boolean,
  live_percent integer,
  pending_acceptance boolean,
  deal_percent integer,
  default_live_percent integer,
  live_percent_min integer,
  live_percent_max integer,
  total_percent_max integer,
  price_kes integer,
  live_share_kes integer,
  blocked text,
  owner_blocked text,
  paused text,
  live_since date,
  first_month_until date,
  week_start date,
  active_students integer,
  class_hours numeric,
  class_hours_shown numeric,
  left_learner_hours numeric,
  next_week_class_hours_shown numeric,
  paid_until timestamptz,
  locked_until timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_live_status(p_school_id);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console Live classes page (session)
create or replace function public.live_settings_read()
returns setof public.live_settings
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.live_settings_read();
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Live classes page (session)
create or replace function public.admin_set_live_settings(
  p_live_percent_default integer,
  p_live_percent_min integer,
  p_live_percent_max integer,
  p_total_percent_max integer,
  p_spend_share numeric,
  p_learner_hour_kes numeric,
  p_max_learners integer,
  p_min_weekly_class_hours numeric,
  p_first_month_weeks integer,
  p_recording_days integer
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_live_settings(
    p_live_percent_default, p_live_percent_min, p_live_percent_max, p_total_percent_max,
    p_spend_share, p_learner_hour_kes, p_max_learners, p_min_weekly_class_hours,
    p_first_month_weeks, p_recording_days);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console Live classes page (session)
create or replace function public.admin_live_schools()
returns table (
  school_id uuid,
  name text,
  status public.school_status,
  deal_percent integer,
  live_percent integer,
  live_on boolean,
  pending_acceptance boolean,
  takes_payments boolean,
  live_since date,
  first_month boolean,
  active_students integer,
  class_hours_shown numeric,
  live_money_week_kes numeric,
  live_kes_this_month bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_live_schools();
$$;

revoke all on function private.live_settings() from public;
revoke all on function private.live_percent(uuid) from public;
revoke all on function private.live_cut_kes(uuid, integer) from public;
revoke all on function private.school_live_on(uuid) from public;
revoke all on function private.live_since(uuid) from public;
revoke all on function private.live_week_start(timestamptz) from public;
revoke all on function private.live_hours(numeric, integer, numeric, numeric, integer, numeric) from public;
revoke all on function private.live_allowance(uuid, date) from public;
revoke all on function private.live_blocked(uuid, integer, boolean) from public;
revoke all on function private.set_live_deal(uuid, integer, boolean, text) from public;
revoke all on function private.school_set_live(uuid, boolean) from public;
revoke all on function public.school_set_live(uuid, boolean) from public;
revoke all on function private.admin_set_school_live(uuid, integer, text) from public;
revoke all on function public.admin_set_school_live(uuid, integer, text) from public;
revoke all on function private.school_live_status(uuid) from public;
revoke all on function private.live_lock_days() from public;
revoke all on function private.live_locked_until(uuid) from public;
grant execute on function private.live_lock_days() to service_role;
grant execute on function private.live_locked_until(uuid) to service_role;
comment on function private.live_lock_days() is
  'Days an owner''s live classes stay on once they start (owner, 2026-12-19): 7.';
comment on function private.live_locked_until(uuid) is
  'Until when the owner may not switch live classes off (7 days from their switch-on or their yes); null when free.';
revoke all on function public.school_live_status(uuid) from public;
revoke all on function private.live_settings_read() from public;
revoke all on function public.live_settings_read() from public;
revoke all on function private.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) from public;
revoke all on function public.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) from public;
revoke all on function private.admin_live_schools() from public;
revoke all on function public.admin_live_schools() from public;
grant execute on function private.live_settings() to service_role;
grant execute on function private.live_percent(uuid) to service_role;
grant execute on function private.live_cut_kes(uuid, integer) to service_role;
grant execute on function private.school_live_on(uuid) to service_role;
grant execute on function private.live_since(uuid) to service_role;
grant execute on function private.live_week_start(timestamptz) to service_role;
grant execute on function private.live_hours(numeric, integer, numeric, numeric, integer, numeric) to service_role;
grant execute on function private.live_allowance(uuid, date) to service_role;
grant execute on function private.live_blocked(uuid, integer, boolean) to service_role;
grant execute on function private.set_live_deal(uuid, integer, boolean, text) to service_role;
grant execute on function private.school_set_live(uuid, boolean) to service_role;
grant execute on function public.school_set_live(uuid, boolean) to service_role;
grant execute on function private.admin_set_school_live(uuid, integer, text) to service_role;
grant execute on function public.admin_set_school_live(uuid, integer, text) to service_role;
grant execute on function private.school_live_status(uuid) to service_role;
grant execute on function public.school_live_status(uuid) to service_role;
grant execute on function private.live_settings_read() to service_role;
grant execute on function public.live_settings_read() to service_role;
grant execute on function private.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) to service_role;
grant execute on function public.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) to service_role;
grant execute on function private.admin_live_schools() to service_role;
grant execute on function public.admin_live_schools() to service_role;

comment on function private.live_settings() is
  'The su''s live settings (the one row, or the starting values).';
comment on function private.live_percent(uuid) is
  'The live percentage of the school''s deal in force, or null (no live classes).';
comment on function private.live_cut_kes(uuid, integer) is
  'The live part of a pass at this price through a school today, in whole shillings (rounded down).';
comment on function private.school_live_on(uuid) is
  'Whether live classes run for a school now: a live deal in force and accepted, the school active and taking payments.';
comment on function private.live_since(uuid) is
  'The day the school''s current run of live deals began, or null when live is off.';
comment on function private.live_week_start(timestamptz) is
  'The Monday (Nairobi) that starts the week holding this moment.';
comment on function private.live_hours(numeric, integer, numeric, numeric, integer, numeric) is
  'The weekly hours formula''s arithmetic (pure; mirrored by app/lib/live/allowance.ts).';
comment on function private.live_allowance(uuid, date) is
  'A school''s live hours for a week: live money, budget, learner-hours, active students, class-hours (docs/live/economics.md).';
comment on function private.live_blocked(uuid, integer, boolean) is
  'Why live classes cannot be switched on for a school now (school_in_setup, school_inactive, payments_not_ready, deal_not_accepted, live_over_ceiling), or null.';
comment on function private.set_live_deal(uuid, integer, boolean, text) is
  'Switches live classes on or off for a school as a new deal from today (later deals carry it too); audited (live_set), the owner emailed.';
comment on function private.school_set_live(uuid, boolean) is
  'School owner only: live classes on (at the su''s default percentage) or off; accepted at once.';
comment on function public.school_set_live(uuid, boolean) is
  'School owner only: live classes on (at the su''s default percentage) or off; accepted at once.';
comment on function private.admin_set_school_live(uuid, integer, text) is
  'Staff: a school''s live classes on at a percentage (the su''s range), changed, or off (null); the owner accepts it.';
comment on function public.admin_set_school_live(uuid, integer, text) is
  'Staff: a school''s live classes on at a percentage (the su''s range), changed, or off (null); the owner accepts it.';
comment on function private.school_live_status(uuid) is
  'A school''s live classes: on or why not, the live percentage (owner and staff), this week''s and next week''s hours.';
comment on function public.school_live_status(uuid) is
  'A school''s live classes: on or why not, the live percentage (owner and staff), this week''s and next week''s hours.';
comment on function private.live_settings_read() is
  'Staff: the su''s live settings.';
comment on function public.live_settings_read() is
  'Staff: the su''s live settings.';
comment on function private.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) is
  'The su: changes the live settings (platform_audit_events: live_settings_set).';
comment on function public.admin_set_live_settings(integer, integer, integer, integer, numeric, numeric, integer, numeric, integer, integer) is
  'The su: changes the live settings (platform_audit_events: live_settings_set).';
comment on function private.admin_live_schools() is
  'Staff: every school with a live deal in force, its hours this week and its live money this month.';
comment on function public.admin_live_schools() is
  'Staff: every school with a live deal in force, its hours this week and its live money this month.';
