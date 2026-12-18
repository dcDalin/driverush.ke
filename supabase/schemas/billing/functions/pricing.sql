-- ===================================================
-- FUNCTIONS: prices the DriveRush su runs (owner, 2026-12-06)
-- ===================================================
-- The su changes DriveRush's own pass prices, the school pass's terms (the
-- self-enrolment fee, a new school's deal, the school's margin), runs price
-- offers on the own passes (the launch's KES 10 month), and gives learners
-- free time, all from the console's Pricing page, never by a release. Every
-- change is a row in platform_audit_events. A school's own price is never
-- touched here: it is its owner's (school_set_pass_price).
--
-- Checkout reads the price through private.current_price, so a change
-- applies to the next checkout; a payment already started keeps its amount
-- and length (payments.amount_kes, payments.period).

-- DriveRush's own passes: the plans the su prices and runs offers on.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: current_price, pass_prices, start_pass_checkout, admin_set_plan_price, admin_create_price_offer
create or replace function private.own_pass_codes()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['learner_pass', 'learner_pass_3m'];
$$;

-- The price of a plan right now: its live offer's, else its own. With the
-- list price and the offer, so checkout keeps both on the payment.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: start_pass_checkout, pass_prices
create or replace function private.current_price(p_plan_id uuid)
returns table (price_kes integer, list_price_kes integer, offer_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(o.price_kes, p.price_kes), p.price_kes, o.id
    from public.plans as p
    left join lateral (
      select po.id, po.price_kes from public.price_offers as po
       where po.plan_id = p.id and po.stopped_at is null
         and po.starts_at <= now() and (po.ends_at is null or po.ends_at > now())
       order by po.starts_at desc
       limit 1
    ) as o on true
   where p.id = p_plan_id;
$$;

-- DriveRush's own passes on sale now, for anyone (the /pass page, the offer
-- banner, the ad landing page): each with its length, list price, the price
-- today and the live offer if any.
--
-- Access:  anon (public prices)
-- Guard:   public (prices only)
-- Callers: /pass, /api/pass-offer, /start (server)
create or replace function private.pass_prices()
returns table (
  code text,
  name text,
  months integer,
  list_price_kes integer,
  price_kes integer,
  offer_id uuid,
  offer_label text,
  offer_starts_at timestamptz,
  offer_ends_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.code, p.name,
         (extract(year from p.period) * 12 + extract(month from p.period))::integer,
         c.list_price_kes, c.price_kes, c.offer_id, o.label, o.starts_at, o.ends_at
    from public.plans as p
    cross join lateral private.current_price(p.id) as c
    left join public.price_offers as o on o.id = c.offer_id
   where p.code = any (private.own_pass_codes()) and p.is_active
   order by p.period;
$$;

-- The su sets the list price of one of DriveRush's own passes (KES 1 to
-- 100,000). A live offer keeps its own price.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function private.admin_set_plan_price(p_code text, p_price_kes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_plan from public.plans as p
   where p.code = p_code and p.code = any (private.own_pass_codes())
   for update;
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;
  if p_price_kes is null or p_price_kes not between 1 and 100000 then
    raise exception 'bad_price' using errcode = 'P0001';
  end if;
  if p_price_kes = v_plan.price_kes then
    return;
  end if;
  update public.plans set price_kes = p_price_kes where id = v_plan.id;
  perform private.platform_audit('plan_price_set', jsonb_build_object(
    'plan', v_plan.code, 'from', v_plan.price_kes, 'to', p_price_kes));
end;
$$;

-- The su sets the school pass's terms: the self-enrolment fee and the part of
-- it left with the school for Paystack's fee, a new school's first deal (the
-- percentage of each pass DriveRush keeps, 10 to 50), the lowest price any
-- school may set, and a deal's term in months. A school priced under a new
-- floor stops selling until its owner sets a new price.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function private.admin_set_school_pass_terms(
  p_self_enrol_fee_kes integer,
  p_self_enrol_cover_kes integer,
  p_default_percent integer,
  p_min_school_price_kes integer,
  p_deal_months integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_limits jsonb;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_self_enrol_fee_kes is null or p_self_enrol_fee_kes not between 0 and 5000
     or p_self_enrol_cover_kes is null or p_self_enrol_cover_kes not between 0 and p_self_enrol_fee_kes
     or p_default_percent is null or p_default_percent not between 10 and 50
     or p_min_school_price_kes is null or p_min_school_price_kes not between 50 and 5000
     or p_deal_months is null or p_deal_months not between 1 and 24 then
    raise exception 'bad_terms' using errcode = 'P0001';
  end if;
  select * into v_plan from public.plans as p where p.code = 'school_pass' for update;
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;
  v_limits := v_plan.limits || jsonb_build_object(
    'self_enrol_fee_kes', p_self_enrol_fee_kes,
    'self_enrol_paystack_cover_kes', p_self_enrol_cover_kes,
    'default_percent', p_default_percent,
    'min_school_price_kes', p_min_school_price_kes,
    'deal_months', p_deal_months);
  if v_limits = v_plan.limits then
    return;
  end if;
  update public.plans set limits = v_limits where id = v_plan.id;
  perform private.platform_audit('school_pass_terms_set', jsonb_build_object(
    'from', v_plan.limits, 'to', v_limits));
end;
$$;

-- The su runs a price on one of DriveRush's own passes, from p_starts_at
-- (now when null) to p_ends_at (until stopped when null). Below the list
-- price, and never overlapping another offer on the same pass that has not
-- ended or been stopped. Returns the offer.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function private.admin_create_price_offer(
  p_plan_code text,
  p_price_kes integer,
  p_label text,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_start timestamptz := greatest(coalesce(p_starts_at, now()), now());
  v_label text := btrim(p_label);
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_plan from public.plans as p
   where p.code = p_plan_code and p.code = any (private.own_pass_codes()) and p.is_active
   for update;
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;
  if p_price_kes is null or p_price_kes < 1 or p_price_kes >= v_plan.price_kes then
    raise exception 'bad_price' using errcode = 'P0001';
  end if;
  if v_label is null or char_length(v_label) not between 2 and 40 then
    raise exception 'bad_label' using errcode = 'P0001';
  end if;
  if p_ends_at is not null and p_ends_at <= v_start then
    raise exception 'bad_window' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.price_offers as o
     where o.plan_id = v_plan.id and o.stopped_at is null
       and (o.ends_at is null or o.ends_at > now())
       and tstzrange(o.starts_at, o.ends_at) && tstzrange(v_start, p_ends_at)
  ) then
    raise exception 'offer_overlaps' using errcode = 'P0001';
  end if;

  insert into public.price_offers (plan_id, price_kes, label, starts_at, ends_at, created_by)
  values (v_plan.id, p_price_kes, v_label, v_start, p_ends_at, auth.uid())
  returning id into v_id;
  perform private.platform_audit('price_offer_created', jsonb_build_object(
    'offer_id', v_id, 'plan', v_plan.code, 'price_kes', p_price_kes,
    'list_price_kes', v_plan.price_kes, 'starts_at', v_start, 'ends_at', p_ends_at));
  return v_id;
end;
$$;

-- The su stops an offer now (a scheduled one never starts). Stopping twice
-- changes nothing.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function private.admin_stop_price_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.price_offers;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_offer from public.price_offers where id = p_offer_id for update;
  if v_offer.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_offer.stopped_at is not null or (v_offer.ends_at is not null and v_offer.ends_at <= now()) then
    return;
  end if;
  update public.price_offers set stopped_at = now(), stopped_by = auth.uid() where id = p_offer_id;
  perform private.platform_audit('price_offer_stopped', jsonb_build_object(
    'offer_id', p_offer_id, 'price_kes', v_offer.price_kes,
    'started', v_offer.starts_at <= now()));
end;
$$;

-- Free time on a learner's own track (p_months and p_days), added after
-- any time already running there: a pass like any other (source grant,
-- plan staff_grant) that never counts as a sale. If the learner's chosen
-- track has nothing running, their own track is chosen, so the time is
-- used. Returns the pass.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.admin_grant_time, private.accept_free_pass
create or replace function private.add_free_time(
  p_user_id uuid,
  p_months integer,
  p_days integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_track uuid;
  v_chosen uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_sub uuid;
begin
  v_track := private.ensure_own_track(p_user_id);
  -- One grant at a time per track queues behind what runs.
  perform 1 from public.learner_tracks where id = v_track for update;
  select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.learner_subscriptions as s
   where s.track_id = v_track and s.status = 'active' and s.ends_at > now();
  v_end := v_start + make_interval(months => coalesce(p_months, 0), days => coalesce(p_days, 0));

  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
  select p_user_id, v_track, p.id, v_start, v_end, 'grant'
    from public.plans as p where p.code = 'staff_grant'
  returning id into v_sub;
  if v_sub is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;

  v_chosen := private.chosen_track_id(p_user_id);
  if v_chosen is distinct from v_track and not private.track_running(v_chosen) then
    update public.learner_tracks set chosen_at = clock_timestamp() where id = v_track;
  end if;
  return v_sub;
end;
$$;

-- The su gives a learner free time on their own track (influencers, an ad's
-- winners, a support fix): p_months and p_days, added after any time already
-- running there (private.add_free_time), with a note saying why. Returns
-- the pass.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console learner page (session)
create or replace function private.admin_grant_time(
  p_user_id uuid,
  p_months integer,
  p_days integer,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := btrim(p_note);
  v_sub public.learner_subscriptions;
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_months, 0) not between 0 and 12 or coalesce(p_days, 0) not between 0 and 90
     or coalesce(p_months, 0) + coalesce(p_days, 0) = 0 then
    raise exception 'bad_length' using errcode = 'P0001';
  end if;
  if v_note is null or char_length(v_note) not between 2 and 200 then
    raise exception 'bad_note' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles as p where p.id = p_user_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  v_id := private.add_free_time(p_user_id, p_months, p_days);
  select * into v_sub from public.learner_subscriptions where id = v_id;

  perform private.platform_audit('time_granted', jsonb_build_object(
    'subscription_id', v_sub.id, 'months', coalesce(p_months, 0), 'days', coalesce(p_days, 0),
    'starts_at', v_sub.starts_at, 'ends_at', v_sub.ends_at, 'note', v_note), p_user_id);
  return v_sub.id;
end;
$$;

-- ── public wrappers ──────────────────────────────────────────────────────

-- Access:  anon (public prices)
-- Guard:   public (the private body returns prices only)
-- Callers: /pass, /api/pass-offer, /start (server)
create or replace function public.pass_prices()
returns table (
  code text,
  name text,
  months integer,
  list_price_kes integer,
  price_kes integer,
  offer_id uuid,
  offer_label text,
  offer_starts_at timestamptz,
  offer_ends_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.pass_prices();
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function public.admin_set_plan_price(p_code text, p_price_kes integer)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_plan_price(p_code, p_price_kes);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function public.admin_set_school_pass_terms(
  p_self_enrol_fee_kes integer,
  p_self_enrol_cover_kes integer,
  p_default_percent integer,
  p_min_school_price_kes integer,
  p_deal_months integer
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_pass_terms(p_self_enrol_fee_kes, p_self_enrol_cover_kes,
    p_default_percent, p_min_school_price_kes, p_deal_months);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function public.admin_create_price_offer(
  p_plan_code text,
  p_price_kes integer,
  p_label text,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_create_price_offer(p_plan_code, p_price_kes, p_label, p_starts_at, p_ends_at);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function public.admin_stop_price_offer(p_offer_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_stop_price_offer(p_offer_id);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console learner page (session)
create or replace function public.admin_grant_time(
  p_user_id uuid,
  p_months integer,
  p_days integer,
  p_note text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_grant_time(p_user_id, p_months, p_days, p_note);
$$;

revoke all on function private.own_pass_codes() from public;
revoke all on function private.current_price(uuid) from public;
revoke all on function private.pass_prices() from public;
revoke all on function public.pass_prices() from public;
revoke all on function private.admin_set_plan_price(text, integer) from public;
revoke all on function public.admin_set_plan_price(text, integer) from public;
revoke all on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) from public;
revoke all on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) from public;
revoke all on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) from public;
revoke all on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) from public;
revoke all on function private.admin_stop_price_offer(uuid) from public;
revoke all on function public.admin_stop_price_offer(uuid) from public;
revoke all on function private.add_free_time(uuid, integer, integer) from public;
revoke all on function private.admin_grant_time(uuid, integer, integer, text) from public;
revoke all on function public.admin_grant_time(uuid, integer, integer, text) from public;
grant execute on function private.own_pass_codes() to service_role;
grant execute on function private.current_price(uuid) to service_role;
grant execute on function private.pass_prices() to service_role;
grant execute on function public.pass_prices() to service_role;
grant execute on function private.admin_set_plan_price(text, integer) to service_role;
grant execute on function public.admin_set_plan_price(text, integer) to service_role;
grant execute on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to service_role;
grant execute on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to service_role;
grant execute on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to service_role;
grant execute on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to service_role;
grant execute on function private.admin_stop_price_offer(uuid) to service_role;
grant execute on function public.admin_stop_price_offer(uuid) to service_role;
grant execute on function private.add_free_time(uuid, integer, integer) to service_role;
grant execute on function private.admin_grant_time(uuid, integer, integer, text) to service_role;
grant execute on function public.admin_grant_time(uuid, integer, integer, text) to service_role;

comment on function private.own_pass_codes() is
  'The plan codes of DriveRush''s own passes (priced by the su, open to price offers).';
comment on function private.current_price(uuid) is
  'A plan''s price now: its live offer''s, else its own; with the list price and the offer.';
comment on function private.pass_prices() is
  'DriveRush''s own passes on sale: length, list price, today''s price and the live offer.';
comment on function public.pass_prices() is
  'DriveRush''s own passes on sale: length, list price, today''s price and the live offer.';
comment on function private.admin_set_plan_price(text, integer) is
  'su: sets the list price of one of DriveRush''s own passes.';
comment on function public.admin_set_plan_price(text, integer) is
  'su: sets the list price of one of DriveRush''s own passes.';
comment on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) is
  'su: sets the school pass''s terms (self-enrolment fee and cover, a new school''s deal percentage, the lowest school price, deal months).';
comment on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) is
  'su: sets the school pass''s terms (self-enrolment fee and cover, a new school''s deal percentage, the lowest school price, deal months).';
comment on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) is
  'su: runs a price offer on an own pass for a window; no overlaps.';
comment on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) is
  'su: runs a price offer on an own pass for a window; no overlaps.';
comment on function private.admin_stop_price_offer(uuid) is
  'su: stops a price offer now.';
comment on function public.admin_stop_price_offer(uuid) is
  'su: stops a price offer now.';
comment on function private.add_free_time(uuid, integer, integer) is
  'Free time on a learner''s own track after what runs (a grant, never a sale); returns the pass.';
comment on function private.admin_grant_time(uuid, integer, integer, text) is
  'su: gives a learner free time on their own track, after what runs.';
comment on function public.admin_grant_time(uuid, integer, integer, text) is
  'su: gives a learner free time on their own track, after what runs.';
