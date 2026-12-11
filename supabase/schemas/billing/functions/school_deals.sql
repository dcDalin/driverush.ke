-- ===================================================
-- FUNCTIONS: a school's deal with DriveRush (owner, 2026-12-03)
-- ===================================================
-- DriveRush keeps a percentage of the price of each pass a learner buys
-- through a school (owner, 2026-12-06; a flat KES share before). The
-- percentage is a deal DriveRush staff set per school (10% to 50%), for a
-- term (6 months by default), subject to change: every change is a new deal
-- (public.school_deals, append-only), audited (`deal_set`) and told to the
-- owner (the `deal_changed` notification, and the server's email with the
-- agreement as a PDF). The owner reads it on the dashboard's Agreement page
-- and says they have read it (school_acknowledge_deal). The deal in force is
-- also the split on the school's Paystack subaccount (owner, 2026-12-11):
-- the payments function sets it when the subaccount is made, once a bank
-- goes live, after a deal change (split-sync) and daily for deals that
-- start later (paystack_splits_due, record_paystack_split).
--
-- The deal in force is the latest that has started, by Kenyan date
-- (current_deal); a school without one pays the plan's default_percent.
-- The checkout and what the dashboard shows read it here (deal_percent), and
-- turn it into shillings in one place (deal_cut_kes: rounded down, so any
-- part of a shilling stays with the school).

-- The deal in force for a school today: the latest that has started (by
-- Kenyan date), even past its end until a new one is set. A row of nulls
-- when the school has none.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: deal_percent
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

-- The percentage of each pass's price DriveRush keeps through this school
-- today: its deal's, or the plan's default for a school with no deal.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: deal_cut_kes, school_pass_info, pass_school_by_code, my_pass_offers, start_pass_checkout, set_school_deal, admin_conversion, paystack_splits_due, school_deal_percent
create or replace function private.deal_percent(p_school_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (private.current_deal(p_school_id)).driverush_percent::integer,
    (select (p.limits ->> 'default_percent')::integer from public.plans as p where p.code = 'school_pass'),
    40
  );
$$;

-- p_percent per cent of p_price_kes, rounded down to the shilling.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: deal_cut_kes
create or replace function private.percent_of(p_price_kes integer, p_percent integer)
returns integer
language sql
immutable
security definer
set search_path = ''
as $$
  select (p_price_kes * p_percent) / 100;
$$;

-- What DriveRush keeps, in whole shillings, of a pass at p_price_kes
-- through this school today: its deal's percentage of the price, rounded
-- down (the part of a shilling stays with the school). The one place the
-- sum is done; the app's cutOf (deal-words.ts) mirrors it (parity test).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: start_pass_checkout, school_pass_info, the seed's history
create or replace function private.deal_cut_kes(p_school_id uuid, p_price_kes integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select private.percent_of(p_price_kes, private.deal_percent(p_school_id));
$$;

-- Whether a school takes students and their payments now (owner,
-- 2026-12-11): its passes are on and a bank DriveRush approved is live. The
-- bank's Paystack subaccount is made with the school's deal as its split
-- (the payments function keeps it in step), so until then the school adds,
-- invites and enrols no one (`payments_not_ready`).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_add_student, school_add_students, school_resend_student_invite, school_enrol_self_joined
create or replace function private.school_takes_payments(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.school_payment_settings as ps
     where ps.school_id = p_school_id
       and ps.is_active
       and ps.paystack_subaccount_code is not null
  );
$$;

-- The live subaccounts whose split on Paystack is not the school's deal
-- today (owner, 2026-12-11): a new live bank (split unknown), a deal that
-- changed or started. The payments function sets each one's
-- percentage_charge to the deal's percentage and records it
-- (record_paystack_split). One school, or every school when null.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (bank-set, bank-review, split-sync, /jobs daily)
create or replace function private.paystack_splits_due(p_school_id uuid default null)
returns table (school_id uuid, subaccount_code text, percent integer)
language sql
stable
security definer
set search_path = ''
as $$
  select ps.school_id, ps.paystack_subaccount_code, private.deal_percent(ps.school_id)
    from public.school_payment_settings as ps
   where ps.paystack_subaccount_code is not null
     and (p_school_id is null or ps.school_id = p_school_id)
     and ps.split_percent is distinct from private.deal_percent(ps.school_id)
   order by ps.school_id;
$$;

-- Paystack now holds p_percent as this subaccount's split: recorded, if it
-- is still the school's live one (a bank replaced meanwhile is not).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (after Paystack said yes)
create or replace function private.record_paystack_split(
  p_school_id uuid,
  p_subaccount_code text,
  p_percent integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.school_payment_settings
     set split_percent = p_percent, split_set_at = now()
   where school_id = p_school_id
     and paystack_subaccount_code = p_subaccount_code;
  return found;
end;
$$;

-- Records a new deal and audits it (`deal_set`, which tells the owner).
-- The percentage is 10 to 50; it starts today or later (never backdated),
-- within a year, and runs p_months (1 to 24) months. Returns the deal.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; its callers check the caller)
-- Callers: admin_set_school_deal, admin_create_school
create or replace function private.set_school_deal(
  p_school_id uuid,
  p_percent integer,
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
  v_from integer := private.deal_percent(p_school_id);
  v_id uuid;
  v_ends date;
begin
  if p_percent is null or p_percent < 10 or p_percent > 50 then
    raise exception 'percent_out_of_range' using errcode = 'P0001';
  end if;
  if v_months < 1 or v_months > 24 then
    raise exception 'bad_term' using errcode = 'P0001';
  end if;
  -- A deal is never backdated: payments already made keep their split.
  if v_starts < v_today or v_starts > v_today + 365 then
    raise exception 'deal_backdated' using errcode = 'P0001';
  end if;
  v_ends := (v_starts + make_interval(months => v_months))::date;
  insert into public.school_deals (school_id, driverush_percent, starts_on, ends_on, note, created_by)
  values (p_school_id, p_percent, v_starts, v_ends, nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  perform private.audit(p_school_id, 'deal_set', p_detail => jsonb_build_object(
    'deal_id', v_id, 'percent', p_percent, 'from_percent', v_from,
    'starts_on', v_starts, 'ends_on', v_ends));
  return v_id;
end;
$$;

-- DriveRush staff set a school's deal: the percentage of each pass's price
-- DriveRush keeps (10 to 50), from p_starts_on (today when null, never earlier) for
-- p_months months (the plan's deal_months when null). A new row every time;
-- the owner is told (deal_changed) and the server emails the agreement.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session); the seed
create or replace function private.admin_set_school_deal(
  p_school_id uuid,
  p_percent integer,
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
  v_deal_id uuid;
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
  v_deal_id := private.set_school_deal(p_school_id, p_percent, p_starts_on, p_months, p_note);
  -- The owner gets the new deal with its agreement; a school still being
  -- set up gets its newest deal at the hand-over instead.
  if v_status <> 'setup' then
    perform private.email_deal_notice(v_deal_id, coalesce(
      (select u.email::text from public.school_members as m join auth.users as u on u.id = m.user_id
        where m.school_id = p_school_id and m.role = 'owner' limit 1),
      (select i.email::text from public.school_member_invites as i
        where i.school_id = p_school_id and i.role = 'owner' and i.status = 'pending' and i.expires_at > now()
        order by i.last_sent_at desc limit 1)), false);
  end if;
  return v_deal_id;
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
  p_percent integer,
  p_starts_on date default null,
  p_months integer default null,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_deal(p_school_id, p_percent, p_starts_on, p_months, p_note);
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

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (a new subaccount's split)
create or replace function public.school_deal_percent(p_school_id uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select private.deal_percent(p_school_id);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (bank-set, bank-review, split-sync, /jobs daily)
create or replace function public.paystack_splits_due(p_school_id uuid default null)
returns table (school_id uuid, subaccount_code text, percent integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.paystack_splits_due(p_school_id);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (after Paystack said yes)
create or replace function public.record_paystack_split(
  p_school_id uuid,
  p_subaccount_code text,
  p_percent integer
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.record_paystack_split(p_school_id, p_subaccount_code, p_percent);
$$;

revoke all on function private.school_takes_payments(uuid) from public;
revoke all on function private.paystack_splits_due(uuid) from public;
revoke all on function private.record_paystack_split(uuid, text, integer) from public;
revoke all on function public.school_deal_percent(uuid) from public;
revoke all on function public.paystack_splits_due(uuid) from public;
revoke all on function public.record_paystack_split(uuid, text, integer) from public;
revoke all on function private.current_deal(uuid) from public;
revoke all on function private.deal_percent(uuid) from public;
revoke all on function private.deal_cut_kes(uuid, integer) from public;
revoke all on function private.percent_of(integer, integer) from public;
revoke all on function private.set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function private.admin_set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function public.admin_set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function private.admin_mark_deal_notified(uuid) from public;
revoke all on function public.admin_mark_deal_notified(uuid) from public;
revoke all on function private.school_acknowledge_deal(uuid) from public;
revoke all on function public.school_acknowledge_deal(uuid) from public;
grant execute on function private.school_takes_payments(uuid) to service_role;
grant execute on function private.paystack_splits_due(uuid) to service_role;
grant execute on function private.record_paystack_split(uuid, text, integer) to service_role;
grant execute on function public.school_deal_percent(uuid) to service_role;
grant execute on function public.paystack_splits_due(uuid) to service_role;
grant execute on function public.record_paystack_split(uuid, text, integer) to service_role;
grant execute on function private.current_deal(uuid) to service_role;
grant execute on function private.deal_percent(uuid) to service_role;
grant execute on function private.deal_cut_kes(uuid, integer) to service_role;
grant execute on function private.percent_of(integer, integer) to service_role;
grant execute on function private.set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function private.admin_set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function public.admin_set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function private.admin_mark_deal_notified(uuid) to service_role;
grant execute on function public.admin_mark_deal_notified(uuid) to service_role;
grant execute on function private.school_acknowledge_deal(uuid) to service_role;
grant execute on function public.school_acknowledge_deal(uuid) to service_role;

comment on function private.current_deal(uuid) is
  'The deal in force for a school today: the latest that has started (Kenyan date).';
comment on function private.deal_percent(uuid) is
  'The percentage of each pass''s price DriveRush keeps through a school today: its deal''s, else the plan default.';
comment on function private.deal_cut_kes(uuid, integer) is
  'What DriveRush keeps, in whole shillings (rounded down), of a pass at this price through a school today.';
comment on function private.percent_of(integer, integer) is
  'A percentage of a price in shillings, rounded down to the shilling.';
comment on function private.set_school_deal(uuid, integer, date, integer, text) is
  'Records a new deal (10% to 50% of each pass, never backdated) and audits it (deal_set).';
comment on function private.admin_set_school_deal(uuid, integer, date, integer, text) is
  'Staff: a new deal for a school (the percentage of each pass DriveRush keeps, for a term). Returns the deal.';
comment on function public.admin_set_school_deal(uuid, integer, date, integer, text) is
  'Staff: a new deal for a school (the percentage of each pass DriveRush keeps, for a term). Returns the deal.';
comment on function private.admin_mark_deal_notified(uuid) is
  'Staff (the server, after the email): the deal''s notice went to the owner.';
comment on function public.admin_mark_deal_notified(uuid) is
  'Staff (the server, after the email): the deal''s notice went to the owner.';
comment on function private.school_acknowledge_deal(uuid) is
  'School owner only: they have read the deal (recorded once).';
comment on function public.school_acknowledge_deal(uuid) is
  'School owner only: they have read the deal (recorded once).';
comment on function private.school_takes_payments(uuid) is
  'Whether a school takes students and payments: passes on and a bank DriveRush approved live.';
comment on function private.paystack_splits_due(uuid) is
  'Live subaccounts whose split on Paystack is not the school''s deal today.';
comment on function private.record_paystack_split(uuid, text, integer) is
  'Records the split Paystack now holds for a school''s live subaccount.';
comment on function public.school_deal_percent(uuid) is
  'The Edge Function''s way in to deal_percent (service role only).';
comment on function public.paystack_splits_due(uuid) is
  'The Edge Function''s way in to paystack_splits_due (service role only).';
comment on function public.record_paystack_split(uuid, text, integer) is
  'The Edge Function''s way in to record_paystack_split (service role only).';
