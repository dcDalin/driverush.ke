-- ===================================================
-- FUNCTIONS: a school's pass code, price, bank and earnings
-- ===================================================
-- Owner, 2026-11-25: schools pay nothing and earn from every learner who pays
-- through them (price minus DriveRush's cut). Paystack settles the
-- school's share to its bank itself, so there is no balance to withdraw:
-- earnings are a read of the payments.
--
-- Owner, 2026-11-26: a school sets any price at or above
-- private.school_min_price(school). The owner asks for the bank; staff
-- approve it.
--
-- Owner, 2026-12-03: DriveRush's cut is the school's own deal
-- (school_deals.sql). Owner, 2026-12-06: the deal is a percentage of the
-- school's price (private.deal_percent, deal_cut_kes), and the lowest price
-- is one flat amount for every school (min_school_price_kes, KES 100).

-- The lowest price a school may set: the school_pass plan's
-- min_school_price_kes, the same for every school (the su sets it). Asked
-- per school, so a school-specific floor needs no change to its callers.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; reads the public plans)
-- Callers: school_pass_info, school_set_pass_price, school_request_bank, admin_set_school_payments, start_pass_checkout
create or replace function private.school_min_price(p_school_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (p.limits ->> 'min_school_price_kes')::integer
                      from public.plans as p where p.code = 'school_pass'), 100);
$$;

-- A free pass code from a school's short name: HELTZ, then HELTZ2, HELTZ3.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_request_bank
create or replace function private.new_pass_code(p_slug text)
returns extensions.citext
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_base text := left(upper(regexp_replace(coalesce(p_slug, ''), '[^A-Za-z0-9]', '', 'g')), 10);
  v_try text;
  v_n integer := 1;
begin
  if char_length(v_base) < 3 then
    v_base := rpad(v_base || 'DR', 3, 'X');
  end if;
  v_try := v_base;
  while exists (select 1 from public.school_payment_settings as ps where ps.code = v_try::extensions.citext) loop
    v_n := v_n + 1;
    v_try := v_base || v_n::text;
  end loop;
  return v_try::extensions.citext;
end;
$$;

-- The school's code and price, for its team to hand out, and (owner and
-- staff only) its bank and any bank waiting for DriveRush.
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (is_school_member or is_staff)
-- Callers: school dashboard (session), console (session)
create or replace function private.school_pass_info(p_school_id uuid)
returns table (
  code text,
  price_kes integer,
  driverush_percent integer,
  driverush_share_kes integer,
  min_price_kes integer,
  price_below_min boolean,
  ready boolean,
  bank_label text,
  account_name text,
  pending_bank_label text,
  pending_account_name text,
  requested_at timestamptz,
  reviewed_at timestamptz,
  review_note text,
  deal_accepted boolean,
  takes_students boolean,
  live_percent integer,
  live_share_kes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- The owner sets what their learners pay through the school: any price at or
-- above school_min_price(). Payments already started keep their price.
--
-- Access:  authenticated (the school owner, while the school is active)
-- Guard:   school (private.owns_open_school: never DriveRush staff)
-- Callers: school dashboard (session)
create or replace function private.school_set_pass_price(p_school_id uuid, p_price_kes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The price is the school's alone: its owner, never DriveRush staff.
  if not private.owns_open_school(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_price_kes is null or p_price_kes < private.school_min_price(p_school_id) or p_price_kes > 1000000 then
    raise exception 'price_out_of_range' using errcode = 'P0001';
  end if;
  update public.school_payment_settings
     set price_kes = p_price_kes, updated_by = auth.uid()
   where school_id = p_school_id;
  if not found then
    raise exception 'payments_not_set_up' using errcode = 'P0001';
  end if;
  perform private.audit(p_school_id, 'price_changed',
                        p_detail => jsonb_build_object('price_kes', p_price_kes));
end;
$$;

-- What the school earned: settled payments through it, newest first. Its
-- owner, its admins and staff all see every branch. A window on when they
-- settled (owner, 2026-12-06: reads never grow with the school's history):
-- from p_from, before p_to. The dashboard asks from the start of last month
-- (its two months' totals are whole) and is given the latest 50 as well, so
-- its list is never empty; a month's statement asks for that month. At most
-- 5,000 rows.
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (is_school_member or is_staff)
-- Callers: school dashboard (session), console (session)
create or replace function private.school_earnings(
  p_school_id uuid, p_branch_id uuid default null,
  p_from timestamptz default null, p_to timestamptz default null
)
returns table (
  payment_id uuid,
  paid_at timestamptz,
  learner_email text,
  branch_id uuid,
  branch_name text,
  price_kes integer,
  school_share_kes integer,
  status public.payment_status,
  driverush_share_kes integer,
  fee_kes numeric,
  net_kes numeric,
  self_enrol_fee_kes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- The school's owner, any of its admins (every branch: owner, 2026-11-30),
  -- or staff.
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    -- A learner who joined by themselves (owner, 2026-12-05) paid a
    -- self-enrolment fee on top: never the school's sale, so the school sees
    -- its own price, the deal's share, and Paystack's fee less the part of
    -- the fee DriveRush left with it.
    select p.id, p.settled_at, u.email::text, p.branch_id, b.name,
           p.amount_kes - p.self_enrol_fee_kes, p.school_share_kes, p.status,
           p.driverush_share_kes - p.self_enrol_fee_kes + p.self_enrol_cover_kes,
           coalesce(p.fee_kes, 0) - p.self_enrol_cover_kes,
           -- What reaches the school's bank: its share less Paystack's fee.
           p.school_share_kes - coalesce(p.fee_kes, 0),
           p.self_enrol_fee_kes
      from public.payments as p
      left join auth.users as u on u.id = p.payer_user_id
      left join public.school_branches as b on b.id = p.branch_id
     where p.school_id = p_school_id
       and p.status in ('succeeded', 'refunded')
       and (p_branch_id is null or p.branch_id = p_branch_id)
       and (p_to is null or p.settled_at < p_to)
       and (p_from is null or p.settled_at >= p_from
            or (p_to is null and p.id in (
                  select r.id from public.payments as r
                   where r.school_id = p_school_id
                     and r.status in ('succeeded', 'refunded')
                     and (p_branch_id is null or r.branch_id = p_branch_id)
                   order by r.settled_at desc
                   limit 50)))
     order by p.settled_at desc
     limit 5000;
end;
$$;

-- Records the bank an owner asked for, after the server made its Paystack
-- subaccount, as waiting for DriveRush. Makes the school's settings (code from
-- its short name, the usual first price) if it has none. A bank already
-- waiting is replaced (owner, 2026-12-11: the owner changes their mind
-- without asking anyone); since each one is a new Paystack subaccount, a
-- live bank stays 30 days and at most 3 are sent in 30 days
-- (`bank_too_soon`, `bank_limit`; bank_rules.sql). Every owner is emailed at once
-- (`bank_change`, owner 2026-12-15), so a bank sent from a stolen account is
-- seen before DriveRush approves it. Returns the subaccount it replaces
-- (null if none); the payments function switches it off, as it does every
-- subaccount that is no longer the school's live or waiting one.
--
-- Access:  service_role
-- Guard:   owner (p_actor must own the school: the server checks the owner
--          first, and the database again, so no caller of the service role
--          records a bank for someone else's school)
-- Callers: Edge Function payments (/bank-request, service role, after its owner check)
create or replace function private.school_request_bank(
  p_school_id uuid,
  p_actor uuid,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_replaced text;
  v_blocked text;
begin
  select s.slug into v_slug from public.schools as s
   where s.id = p_school_id and s.status in ('setup', 'active');
  if v_slug is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.school_members as m
                  where m.school_id = p_school_id and m.user_id = p_actor
                    and m.role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select ps.pending_subaccount_code into v_replaced
    from public.school_payment_settings as ps where ps.school_id = p_school_id for update;
  -- One bank waits for DriveRush's check at a time (a new one replaces it).
  -- A live bank stays 30 days and at most 3 are sent in 30 days, unless
  -- staff allowed an early change (owner, 2026-12-19; bank_rules.sql). The
  -- payments function asked the same before Paystack made the subaccount.
  v_blocked := private.bank_send_blocked(p_school_id);
  if v_blocked is not null then
    raise exception '%', v_blocked using errcode = 'P0001';
  end if;
  insert into public.school_payment_settings (
    school_id, code, price_kes, pending_subaccount_code, pending_bank_label,
    pending_account_name, requested_by, requested_at, updated_by
  ) values (
    p_school_id, private.new_pass_code(v_slug), greatest(700, private.school_min_price(p_school_id)),
    btrim(p_subaccount_code), btrim(p_bank_label), nullif(btrim(p_account_name), ''),
    p_actor, now(), p_actor
  )
  on conflict (school_id) do update
    set pending_subaccount_code = excluded.pending_subaccount_code,
        pending_bank_label = excluded.pending_bank_label,
        pending_account_name = excluded.pending_account_name,
        requested_by = excluded.requested_by,
        requested_at = excluded.requested_at,
        review_note = null,
        updated_by = excluded.updated_by;
  perform private.audit(p_school_id, 'bank_sent', p_actor => p_actor);
  perform private.email_bank_change(p_school_id, 'requested', btrim(p_bank_label),
                                    p_account_name);
  return v_replaced;
end;
$$;

-- The owner takes back the bank they sent, before DriveRush has checked it
-- (owner, 2026-12-11). The bank already live, if any, keeps being paid; the
-- payments function switches the withdrawn subaccount off on Paystack (the
-- settings trigger wakes it).
--
-- Access:  authenticated (the school's owner)
-- Guard:   school (private.is_school_owner: never an admin, never staff)
-- Callers: school dashboard (session)
create or replace function private.school_withdraw_bank(p_school_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.school_payment_settings;
begin
  if not private.is_school_owner(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_settings from public.school_payment_settings as ps
   where ps.school_id = p_school_id for update;
  if v_settings.pending_subaccount_code is null then
    raise exception 'nothing_to_review' using errcode = 'P0001';
  end if;
  update public.school_payment_settings
     set pending_subaccount_code = null, pending_bank_label = null,
         pending_account_name = null, requested_at = null,
         requested_by = null, updated_by = auth.uid()
   where school_id = p_school_id;
  perform private.audit(p_school_id, 'bank_withdrawn',
                        p_detail => jsonb_build_object('bank', v_settings.pending_bank_label));
end;
$$;

-- Staff approve or turn down the bank an owner asked for. Approving makes it
-- the live one and returns the subaccount it replaces; turning down clears it
-- (with a note the owner reads) and returns that one. Either way the returned
-- subaccount is for the server to switch off on Paystack.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_review_bank(
  p_school_id uuid,
  p_approve boolean,
  p_note text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.school_payment_settings;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_settings from public.school_payment_settings as ps
   where ps.school_id = p_school_id for update;
  if v_settings.pending_subaccount_code is null then
    raise exception 'nothing_to_review' using errcode = 'P0001';
  end if;
  if coalesce(p_approve, false) then
    update public.school_payment_settings
       set paystack_subaccount_code = v_settings.pending_subaccount_code,
           bank_label = v_settings.pending_bank_label,
           account_name = v_settings.pending_account_name,
           pending_subaccount_code = null, pending_bank_label = null,
           pending_account_name = null, requested_at = null,
           reviewed_by = auth.uid(), reviewed_at = now(), review_note = null,
           updated_by = auth.uid()
     where school_id = p_school_id;
    perform private.audit(p_school_id, 'bank_reviewed',
                          p_detail => jsonb_build_object('approved', true));
    perform private.queue_email('bank_decision', (select u.email::text from public.school_members as m join auth.users as u on u.id = m.user_id
        where m.school_id = p_school_id and m.role = 'owner' limit 1),
      jsonb_build_object('school', (select s.name from public.schools as s where s.id = p_school_id),
                         'approved', true, 'bank', v_settings.pending_bank_label, 'note', null),
      p_school_id);
    return v_settings.paystack_subaccount_code;
  end if;
  update public.school_payment_settings
     set pending_subaccount_code = null, pending_bank_label = null,
         pending_account_name = null, requested_at = null,
         reviewed_by = auth.uid(), reviewed_at = now(),
         review_note = coalesce(nullif(btrim(p_note), ''), 'Not approved. Call DriveRush.'),
         updated_by = auth.uid()
   where school_id = p_school_id;
  perform private.audit(p_school_id, 'bank_reviewed',
                        p_detail => jsonb_build_object('approved', false));
  perform private.queue_email('bank_decision', (select u.email::text from public.school_members as m join auth.users as u on u.id = m.user_id
        where m.school_id = p_school_id and m.role = 'owner' limit 1),
    jsonb_build_object('school', (select s.name from public.schools as s where s.id = p_school_id),
                       'approved', false, 'bank', v_settings.pending_bank_label,
                       'note', nullif(btrim(coalesce(p_note, '')), '')),
    p_school_id);
  return v_settings.pending_subaccount_code;
end;
$$;

-- DriveRush staff set a school's passes directly: its code, and (when given)
-- a bank already checked with the school, live at once. With no subaccount
-- the bank stays as it is (a code or on/off change). A new bank is emailed
-- to every owner (`bank_change`, owner 2026-12-15): money never moves to a
-- bank they were not told of. Returns the subaccount the new one replaces,
-- for the server to switch off on Paystack.
--
-- Access:  authenticated (DriveRush su or admin; a new bank: su only)
-- Guard:   admin (private.is_staff; private.is_su for a subaccount)
-- Callers: DriveRush console (session); the seed
create or replace function private.admin_set_school_payments(
  p_school_id uuid,
  p_code text,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text,
  p_is_active boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
  v_new text := nullif(btrim(coalesce(p_subaccount_code, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- A bank set by DriveRush itself, with no owner's request and no second
  -- look, is for su only (the pen test, 2026-11-28); admins review the
  -- owner's request instead. A code change is any staff's.
  if v_new is not null and not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.schools where id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select ps.paystack_subaccount_code into v_old
    from public.school_payment_settings as ps where ps.school_id = p_school_id for update;
  insert into public.school_payment_settings as ps (
    school_id, code, price_kes, paystack_subaccount_code, bank_label, account_name,
    is_active, updated_by, reviewed_by, reviewed_at
  ) values (
    p_school_id, upper(btrim(p_code)), greatest(700, private.school_min_price(p_school_id)), v_new,
    nullif(btrim(p_bank_label), ''), nullif(btrim(coalesce(p_account_name, '')), ''),
    coalesce(p_is_active, true), auth.uid(),
    case when v_new is not null then auth.uid() end,
    case when v_new is not null then now() end
  )
  on conflict (school_id) do update
    set code = excluded.code,
        paystack_subaccount_code = coalesce(v_new, ps.paystack_subaccount_code),
        bank_label = case when v_new is not null then excluded.bank_label
                          else ps.bank_label end,
        account_name = case when v_new is not null then excluded.account_name
                            else ps.account_name end,
        reviewed_by = coalesce(excluded.reviewed_by, ps.reviewed_by),
        reviewed_at = coalesce(excluded.reviewed_at, ps.reviewed_at),
        is_active = excluded.is_active,
        updated_by = excluded.updated_by;
  if v_new is not null and v_old is distinct from v_new then
    perform private.email_bank_change(p_school_id, 'set', p_bank_label, p_account_name);
  end if;
  return case when v_new is not null and v_old is distinct from v_new then v_old end;
end;
$$;

-- Banks owners asked for, waiting for DriveRush, oldest first.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_list_bank_requests()
returns table (
  school_id uuid,
  school_name text,
  pending_bank_label text,
  pending_account_name text,
  requested_at timestamptz,
  requested_by_email text,
  live_bank_label text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select ps.school_id, s.name, ps.pending_bank_label, ps.pending_account_name,
           ps.requested_at, u.email::text, ps.bank_label
      from public.school_payment_settings as ps
      join public.schools as s on s.id = ps.school_id
      left join auth.users as u on u.id = ps.requested_by
     where ps.pending_subaccount_code is not null
     order by ps.requested_at;
end;
$$;

-- One page of every payment, for staff: newest first, searched by the payer's
-- email, the school's name or the reference, filtered by status and school.
-- `total` is the count of every match (at most 10,001), on every row.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_list_payments(
  p_search text,
  p_status text,
  p_limit integer,
  p_offset integer,
  p_school_id uuid default null
)
returns table (
  id uuid,
  created_at timestamptz,
  settled_at timestamptz,
  status public.payment_status,
  payer_email text,
  school_id uuid,
  school_name text,
  plan_code text,
  amount_kes integer,
  driverush_share_kes integer,
  school_share_kes integer,
  fee_kes numeric,
  provider_ref text,
  total bigint,
  self_enrol_fee_kes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- The page's ids first (newest first, payments_created_idx), then the
  -- joins for those rows only. A search matches payers and schools by their
  -- own indexes (trigram on profiles, a school name) or the reference. The
  -- count stops at 10,000 (`total` 10001 means more).
  return query
    with matched as (
      select p.id, p.created_at
        from public.payments as p
       where (p_status is null or p_status = '' or p.status::text = p_status)
         and (p_school_id is null or p.school_id = p_school_id)
         and (v_q is null
              or p.provider_ref ilike '%' || v_q || '%'
              or p.payer_user_id in (select pr.id from public.profiles as pr
                                      where pr.email::text ilike '%' || v_q || '%')
              or p.school_id in (select sc.id from public.schools as sc
                                  where sc.name ilike '%' || v_q || '%'))
    ), counted as (
      select count(*) as n from (select 1 from matched limit 10001) as c
    ), page as (
      select m.id, m.created_at from matched as m
       order by m.created_at desc, m.id desc
       limit greatest(1, least(coalesce(p_limit, 20), 100))
      offset greatest(0, coalesce(p_offset, 0))
    )
    select p.id, p.created_at, p.settled_at, p.status, pr.email::text, p.school_id,
           s.name, pl.code, p.amount_kes, p.driverush_share_kes, p.school_share_kes,
           p.fee_kes, p.provider_ref, (select c.n from counted as c), p.self_enrol_fee_kes
      from page as g
      join public.payments as p on p.id = g.id
      left join public.profiles as pr on pr.id = p.payer_user_id
      left join public.schools as s on s.id = p.school_id
      left join public.plans as pl on pl.id = p.plan_id
     order by g.created_at desc, g.id desc;
end;
$$;

-- Money this month and last month (Kenyan calendar), for staff: settled
-- payments, what learners paid, DriveRush's and the schools' shares,
-- Paystack's fees, and the self-enrolment fees inside DriveRush's share.
-- Paystack's fees apart by who bears them (owner, 2026-12-15): DriveRush on
-- its own passes, the school on a school pass, so each share less its fees
-- is what reaches that bank.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_payment_totals()
returns table (
  month date,
  payments bigint,
  paid_kes bigint,
  driverush_kes bigint,
  schools_kes bigint,
  fees_kes numeric,
  refunded bigint,
  self_enrol_kes bigint,
  driverush_fees_kes numeric,
  school_fees_kes numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_this date := date_trunc('month', (now() at time zone 'Africa/Nairobi'))::date;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select m.month,
           count(p.id) filter (where p.status = 'succeeded'),
           coalesce(sum(p.amount_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.driverush_share_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.school_share_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.fee_kes) filter (where p.status = 'succeeded'), 0),
           count(p.id) filter (where p.status = 'refunded'),
           coalesce(sum(p.self_enrol_fee_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.fee_kes) filter (where p.status = 'succeeded' and p.school_id is null), 0),
           coalesce(sum(p.fee_kes) filter (where p.status = 'succeeded' and p.school_id is not null), 0)
      from (values (v_this), ((v_this - interval '1 month')::date)) as m (month)
      -- A range on settled_at (the Kenyan month's first and last instant),
      -- so the index answers it instead of a scan of every payment.
      left join public.payments as p
        on p.settled_at >= (m.month::timestamp at time zone 'Africa/Nairobi')
       and p.settled_at < ((m.month + interval '1 month')::timestamp at time zone 'Africa/Nairobi')
     group by m.month
     order by m.month desc;
end;
$$;

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body checks is_school_member or is_staff)
-- Callers: school dashboard (session), console (session)
create or replace function public.school_pass_info(p_school_id uuid)
returns table (
  code text,
  price_kes integer,
  driverush_percent integer,
  driverush_share_kes integer,
  min_price_kes integer,
  price_below_min boolean,
  ready boolean,
  bank_label text,
  account_name text,
  pending_bank_label text,
  pending_account_name text,
  requested_at timestamptz,
  reviewed_at timestamptz,
  review_note text,
  deal_accepted boolean,
  takes_students boolean,
  live_percent integer,
  live_share_kes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_pass_info(p_school_id);
$$;

-- Access:  authenticated (the school owner, while the school is active)
-- Guard:   school (the private body checks private.owns_open_school)
-- Callers: school dashboard (session)
create or replace function public.school_set_pass_price(p_school_id uuid, p_price_kes integer)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_set_pass_price(p_school_id, p_price_kes);
$$;

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body checks membership)
-- Callers: school dashboard (session), console (session)
create or replace function public.school_earnings(
  p_school_id uuid, p_branch_id uuid default null,
  p_from timestamptz default null, p_to timestamptz default null
)
returns table (
  payment_id uuid,
  paid_at timestamptz,
  learner_email text,
  branch_id uuid,
  branch_name text,
  price_kes integer,
  school_share_kes integer,
  status public.payment_status,
  driverush_share_kes integer,
  fee_kes numeric,
  net_kes numeric,
  self_enrol_fee_kes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_earnings(p_school_id, p_branch_id, p_from, p_to);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; the server checks the owner first)
-- Callers: Edge Function payments (/bank-request, service role, after its owner check)
create or replace function public.school_request_bank(
  p_school_id uuid,
  p_actor uuid,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text
)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.school_request_bank(p_school_id, p_actor, p_subaccount_code, p_bank_label, p_account_name);
$$;

-- Access:  authenticated (the school's owner)
-- Guard:   school (the private body checks private.is_school_owner)
-- Callers: school dashboard (session)
create or replace function public.school_withdraw_bank(p_school_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_withdraw_bank(p_school_id);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_review_bank(p_school_id uuid, p_approve boolean, p_note text)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.admin_review_bank(p_school_id, p_approve, p_note);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session); the seed
create or replace function public.admin_set_school_payments(
  p_school_id uuid,
  p_code text,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text,
  p_is_active boolean
)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_payments(
    p_school_id, p_code, p_subaccount_code, p_bank_label, p_account_name, p_is_active
  );
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_list_bank_requests()
returns table (
  school_id uuid,
  school_name text,
  pending_bank_label text,
  pending_account_name text,
  requested_at timestamptz,
  requested_by_email text,
  live_bank_label text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_list_bank_requests();
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_list_payments(
  p_search text,
  p_status text,
  p_limit integer,
  p_offset integer,
  p_school_id uuid default null
)
returns table (
  id uuid,
  created_at timestamptz,
  settled_at timestamptz,
  status public.payment_status,
  payer_email text,
  school_id uuid,
  school_name text,
  plan_code text,
  amount_kes integer,
  driverush_share_kes integer,
  school_share_kes integer,
  fee_kes numeric,
  provider_ref text,
  total bigint,
  self_enrol_fee_kes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_list_payments(p_search, p_status, p_limit, p_offset, p_school_id);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_payment_totals()
returns table (
  month date,
  payments bigint,
  paid_kes bigint,
  driverush_kes bigint,
  schools_kes bigint,
  fees_kes numeric,
  refunded bigint,
  self_enrol_kes bigint,
  driverush_fees_kes numeric,
  school_fees_kes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_payment_totals();
$$;

revoke all on function private.school_min_price(uuid) from public;
revoke all on function private.new_pass_code(text) from public;
revoke all on function private.school_pass_info(uuid) from public;
revoke all on function public.school_pass_info(uuid) from public;
revoke all on function private.school_set_pass_price(uuid, integer) from public;
revoke all on function public.school_set_pass_price(uuid, integer) from public;
revoke all on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) from public;
revoke all on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) from public;
revoke all on function private.school_request_bank(uuid, uuid, text, text, text) from public;
revoke all on function public.school_request_bank(uuid, uuid, text, text, text) from public;
revoke all on function private.school_withdraw_bank(uuid) from public;
revoke all on function public.school_withdraw_bank(uuid) from public;
revoke all on function private.admin_review_bank(uuid, boolean, text) from public;
revoke all on function public.admin_review_bank(uuid, boolean, text) from public;
revoke all on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) from public;
revoke all on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) from public;
revoke all on function private.admin_list_bank_requests() from public;
revoke all on function public.admin_list_bank_requests() from public;
revoke all on function private.admin_list_payments(text, text, integer, integer, uuid) from public;
revoke all on function public.admin_list_payments(text, text, integer, integer, uuid) from public;
revoke all on function private.admin_payment_totals() from public;
revoke all on function public.admin_payment_totals() from public;
grant execute on function private.school_min_price(uuid) to service_role;
grant execute on function private.new_pass_code(text) to service_role;
grant execute on function private.school_pass_info(uuid) to service_role;
grant execute on function public.school_pass_info(uuid) to service_role;
grant execute on function private.school_set_pass_price(uuid, integer) to service_role;
grant execute on function public.school_set_pass_price(uuid, integer) to service_role;
grant execute on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) to service_role;
grant execute on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) to service_role;
grant execute on function private.school_request_bank(uuid, uuid, text, text, text) to service_role;
grant execute on function public.school_request_bank(uuid, uuid, text, text, text) to service_role;
grant execute on function private.school_withdraw_bank(uuid) to service_role;
grant execute on function public.school_withdraw_bank(uuid) to service_role;
grant execute on function private.admin_review_bank(uuid, boolean, text) to service_role;
grant execute on function public.admin_review_bank(uuid, boolean, text) to service_role;
grant execute on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) to service_role;
grant execute on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) to service_role;
grant execute on function private.admin_list_bank_requests() to service_role;
grant execute on function public.admin_list_bank_requests() to service_role;
grant execute on function private.admin_list_payments(text, text, integer, integer, uuid) to service_role;
grant execute on function public.admin_list_payments(text, text, integer, integer, uuid) to service_role;
grant execute on function private.admin_payment_totals() to service_role;
grant execute on function public.admin_payment_totals() to service_role;

comment on function private.school_min_price(uuid) is
  'The lowest pass price for a school: the school_pass plan''s min_school_price_kes, the same for every school.';
comment on function private.new_pass_code(text) is
  'A free pass code made from a school''s short name.';
comment on function private.school_pass_info(uuid) is
  'School team: the school''s pass code, price, its deal''s percentage and cut at that price, the lowest price (and whether the price is below it), readiness; the bank to owner and staff.';
comment on function public.school_pass_info(uuid) is
  'School team: the school''s pass code, price, its deal''s percentage and cut at that price, the lowest price (and whether the price is below it), readiness; the bank to owner and staff.';
comment on function private.school_set_pass_price(uuid, integer) is
  'School owner only (never DriveRush staff): sets the school pass price (at least the school''s school_min_price, no ceiling).';
comment on function public.school_set_pass_price(uuid, integer) is
  'School owner only (never DriveRush staff): sets the school pass price (at least the school''s school_min_price, no ceiling).';
comment on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) is
  'School team: settled payments through the school, by branch for admins.';
comment on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) is
  'School team: settled payments through the school, by branch for admins.';
comment on function private.school_request_bank(uuid, uuid, text, text, text) is
  'Server (after its owner check): the bank an owner asked for, waiting for staff. Returns the request it replaces.';
comment on function public.school_request_bank(uuid, uuid, text, text, text) is
  'Server (after its owner check): the bank an owner asked for, waiting for staff. Returns the request it replaces.';
comment on function private.school_withdraw_bank(uuid) is
  'School owner only: takes back the bank waiting for DriveRush (the payments function switches its subaccount off).';
comment on function public.school_withdraw_bank(uuid) is
  'School owner only: takes back the bank waiting for DriveRush (the payments function switches its subaccount off).';
comment on function private.admin_review_bank(uuid, boolean, text) is
  'Staff: approve or turn down a bank an owner asked for. Returns the subaccount to switch off.';
comment on function public.admin_review_bank(uuid, boolean, text) is
  'Staff: approve or turn down a bank an owner asked for. Returns the subaccount to switch off.';
comment on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) is
  'Staff: a school''s pass code and (when given) its checked bank, live at once. Returns the subaccount replaced.';
comment on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) is
  'Staff: a school''s pass code and (when given) its checked bank, live at once. Returns the subaccount replaced.';
comment on function private.admin_list_bank_requests() is
  'Staff: banks owners asked for, waiting for approval.';
comment on function public.admin_list_bank_requests() is
  'Staff: banks owners asked for, waiting for approval.';
comment on function private.admin_list_payments(text, text, integer, integer, uuid) is
  'Staff: one page of every payment, searched and filtered.';
comment on function public.admin_list_payments(text, text, integer, integer, uuid) is
  'Staff: one page of every payment, searched and filtered.';
comment on function private.admin_payment_totals() is
  'Staff: this month''s and last month''s money (Kenyan calendar).';
comment on function public.admin_payment_totals() is
  'Staff: this month''s and last month''s money (Kenyan calendar).';
