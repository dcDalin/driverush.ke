-- ===================================================
-- FUNCTIONS: a school's deal with DriveRush (owner, 2026-12-03)
-- ===================================================
-- DriveRush keeps a flat share of each pass a learner buys through a school.
-- The share is a deal DriveRush staff set per school (KES 50 to 800), for a
-- term (6 months by default), subject to change: every change is a new deal
-- (public.school_deals, append-only), audited (`deal_set`) and told to the
-- owner (the `deal_changed` notification, and the server's email with the
-- agreement as a PDF). The owner reads it on the dashboard's Agreement page
-- and says they have read it (school_acknowledge_deal).
--
-- The deal in force is the latest that has started, by Kenyan date
-- (current_deal); a school without one pays the plan's default_share_kes.
-- The checkout, the school's minimum price and what the dashboard shows all
-- read it here (deal_share).

-- The deal in force for a school today: the latest that has started (by
-- Kenyan date), even past its end until a new one is set. A row of nulls
-- when the school has none.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: deal_share
create or replace function private.current_deal(p_school_id uuid)
returns public.school_deals
language sql
stable
security definer
set search_path = ''
as $$
  select d.* from public.school_deals as d
   where d.school_id = p_school_id
     and d.starts_on <= private.kenya_today()
   order by d.starts_on desc, d.created_at desc
   limit 1;
$$;

-- What DriveRush keeps of each pass through this school today: its deal's
-- share, or the plan's default for a school with no deal.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_min_price, start_pass_checkout, school_pass_info, pass_school_by_code, my_pass_offers, set_school_deal
create or replace function private.deal_share(p_school_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (private.current_deal(p_school_id)).driverush_share_kes::integer,
    (select (p.limits ->> 'default_share_kes')::integer from public.plans as p where p.code = 'school_pass'),
    300
  );
$$;

-- Records a new deal and audits it (`deal_set`, which tells the owner).
-- The share is KES 50 to 800; it starts today or later (never backdated),
-- within a year, and runs p_months (1 to 24) months. Returns the deal.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; its callers check the caller)
-- Callers: admin_set_school_deal, admin_create_school
create or replace function private.set_school_deal(
  p_school_id uuid,
  p_share_kes integer,
  p_starts_on date,
  p_months integer,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.kenya_today();
  v_starts date := coalesce(p_starts_on, private.kenya_today());
  v_months integer := coalesce(
    p_months,
    (select (p.limits ->> 'deal_months')::integer from public.plans as p where p.code = 'school_pass'),
    6
  );
  v_from integer := private.deal_share(p_school_id);
  v_id uuid;
  v_ends date;
begin
  if p_share_kes is null or p_share_kes < 50 or p_share_kes > 800 then
    raise exception 'share_out_of_range' using errcode = 'P0001';
  end if;
  if v_months < 1 or v_months > 24 then
    raise exception 'bad_term' using errcode = 'P0001';
  end if;
  -- A deal is never backdated: payments already made keep their split.
  if v_starts < v_today or v_starts > v_today + 365 then
    raise exception 'deal_backdated' using errcode = 'P0001';
  end if;
  v_ends := (v_starts + make_interval(months => v_months))::date;
  insert into public.school_deals (school_id, driverush_share_kes, starts_on, ends_on, note, created_by)
  values (p_school_id, p_share_kes, v_starts, v_ends, nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  perform private.audit(p_school_id, 'deal_set', p_detail => jsonb_build_object(
    'deal_id', v_id, 'share_kes', p_share_kes, 'from_share_kes', v_from,
    'starts_on', v_starts, 'ends_on', v_ends));
  return v_id;
end;
$$;

-- DriveRush staff set a school's deal: what DriveRush keeps of each pass
-- (KES 50 to 800), from p_starts_on (today when null, never earlier) for
-- p_months months (the plan's deal_months when null). A new row every time;
-- the owner is told (deal_changed) and the server emails the agreement.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session); the seed
create or replace function private.admin_set_school_deal(
  p_school_id uuid,
  p_share_kes integer,
  p_starts_on date default null,
  p_months integer default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.school_status;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select s.status into v_status from public.schools as s where s.id = p_school_id;
  if v_status is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status = 'archived' then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  return private.set_school_deal(p_school_id, p_share_kes, p_starts_on, p_months, p_note);
end;
$$;

-- The server sent a deal's notice (the email with the agreement): marks it
-- once. Staff only, since staff make the changes that send it.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session, after the email)
create or replace function private.admin_mark_deal_notified(p_deal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_deals set notified_at = now()
   where id = p_deal_id and notified_at is null;
end;
$$;

-- The owner says they have read their school's deal: recorded once, with
-- who and when. Only the school's owner (never an admin, never staff).
--
-- Access:  authenticated (the school's owner)
-- Guard:   school (private.is_school_owner)
-- Callers: school dashboard Agreement page (session)
create or replace function private.school_acknowledge_deal(p_deal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.school_deals;
begin
  select * into v_deal from public.school_deals as d where d.id = p_deal_id;
  if v_deal.id is null or not private.is_school_owner(v_deal.school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_deal.acknowledged_at is not null then
    return;
  end if;
  update public.school_deals
     set acknowledged_at = now(), acknowledged_by = auth.uid()
   where id = p_deal_id;
  perform private.audit(v_deal.school_id, 'deal_acknowledged',
                        p_detail => jsonb_build_object('deal_id', p_deal_id));
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session); the seed
create or replace function public.admin_set_school_deal(
  p_school_id uuid,
  p_share_kes integer,
  p_starts_on date default null,
  p_months integer default null,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_deal(p_school_id, p_share_kes, p_starts_on, p_months, p_note);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session, after the email)
create or replace function public.admin_mark_deal_notified(p_deal_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_mark_deal_notified(p_deal_id);
$$;

-- Access:  authenticated (the school's owner)
-- Guard:   school (the private body checks private.is_school_owner)
-- Callers: school dashboard Agreement page (session)
create or replace function public.school_acknowledge_deal(p_deal_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_acknowledge_deal(p_deal_id);
$$;

revoke all on function private.current_deal(uuid) from public;
revoke all on function private.deal_share(uuid) from public;
revoke all on function private.set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function private.admin_set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function public.admin_set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function private.admin_mark_deal_notified(uuid) from public;
revoke all on function public.admin_mark_deal_notified(uuid) from public;
revoke all on function private.school_acknowledge_deal(uuid) from public;
revoke all on function public.school_acknowledge_deal(uuid) from public;
grant execute on function private.current_deal(uuid) to service_role;
grant execute on function private.deal_share(uuid) to service_role;
grant execute on function private.set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function private.admin_set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function public.admin_set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function private.admin_mark_deal_notified(uuid) to service_role;
grant execute on function public.admin_mark_deal_notified(uuid) to service_role;
grant execute on function private.school_acknowledge_deal(uuid) to service_role;
grant execute on function public.school_acknowledge_deal(uuid) to service_role;

comment on function private.current_deal(uuid) is
  'The deal in force for a school today: the latest that has started (Kenyan date).';
comment on function private.deal_share(uuid) is
  'What DriveRush keeps of each pass through a school today: its deal''s share, else the plan default.';
comment on function private.set_school_deal(uuid, integer, date, integer, text) is
  'Records a new deal (KES 50 to 800, never backdated) and audits it (deal_set).';
comment on function private.admin_set_school_deal(uuid, integer, date, integer, text) is
  'Staff: a new deal for a school (DriveRush''s share of each pass, for a term). Returns the deal.';
comment on function public.admin_set_school_deal(uuid, integer, date, integer, text) is
  'Staff: a new deal for a school (DriveRush''s share of each pass, for a term). Returns the deal.';
comment on function private.admin_mark_deal_notified(uuid) is
  'Staff (the server, after the email): the deal''s notice went to the owner.';
comment on function public.admin_mark_deal_notified(uuid) is
  'Staff (the server, after the email): the deal''s notice went to the owner.';
comment on function private.school_acknowledge_deal(uuid) is
  'School owner only: they have read the deal (recorded once).';
comment on function public.school_acknowledge_deal(uuid) is
  'School owner only: they have read the deal (recorded once).';
