-- The school's deal needs its owner's yes, and Paystack follows DriveRush
-- (owner, 2026-12-11). DriveRush sets the deal and it applies from its
-- first day; until the owner accepts the deal in force the school takes no
-- new students (assert_school_takes_students, start_pass_checkout,
-- pass_school_search) and the daily job reminds them. Every subaccount
-- made for a school is recorded (school_subaccounts) and kept as the
-- database says by the payments function: woken after each change that
-- Paystack shows (the paystack_sync triggers), and every quarter hour.
-- The owner may replace or withdraw a bank still waiting for DriveRush.

-- ── supabase/schemas/audit/enums/audit_enums.sql
alter type public.school_audit_action add value if not exists 'bank_withdrawn' after 'bank_reviewed';

-- ── supabase/schemas/billing/tables/school_subaccounts.sql
create table public.school_subaccounts (
  code text primary key check (code ~ '^ACCT_[A-Za-z0-9_]+$'),
  school_id uuid not null references public.schools (id) on delete cascade,
  -- How it came: the owner's request, su's bank, an older bank recorded
  -- when this table began, or found on Paystack with a school's id on it.
  source text not null check (source in ('bank-request', 'bank-set', 'existing', 'found')),
  made_by uuid references auth.users (id) on delete set null,
  made_at timestamptz not null default now(),
  -- What Paystack holds, as it last answered: DriveRush's percentage
  -- (percentage_charge), active, and whether someone verified it on
  -- Paystack's dashboard (its first payout waits for that; no API can).
  split_percent integer check (split_percent is null or split_percent between 0 and 100),
  active boolean,
  is_verified boolean,
  -- A digest of the details last sent and confirmed (name, contact,
  -- metadata, split, active): a change of any of them is sent again.
  applied_hash text,
  checked_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 500),
  -- The last time Paystack held something else and was put right, and what.
  fixed_at timestamptz,
  fixed text[]
);

create index school_subaccounts_school_idx on public.school_subaccounts (school_id, made_at desc);
create index school_subaccounts_made_by_idx on public.school_subaccounts (made_by);
create index school_subaccounts_checked_idx on public.school_subaccounts (checked_at);

comment on table public.school_subaccounts is
  'Every Paystack subaccount made for a school and what Paystack last said of it; kept in step by the payments function (DriveRush is the source of truth).';
comment on column public.school_subaccounts.split_percent is
  'Paystack''s percentage_charge as it last answered: DriveRush''s percentage of each payment (Paystack''s dashboard lists the school''s, 100 minus this).';

alter table public.school_subaccounts enable row level security;

create policy "school_subaccounts: clients no access"
  on public.school_subaccounts for all to anon, authenticated
  using (false) with check (false);

-- ── supabase/schemas/billing/tables/school_payment_settings.sql
drop function if exists public.paystack_splits_due(uuid);
drop function if exists public.record_paystack_split(uuid, text, integer);
drop function if exists public.school_deal_percent(uuid);
drop function if exists private.paystack_splits_due(uuid);
drop function if exists private.record_paystack_split(uuid, text, integer);

alter table public.school_payment_settings
  drop column split_percent,
  drop column split_set_at,
  add column paystack_sync_requested_at timestamptz;

create index school_payment_settings_sync_idx
  on public.school_payment_settings (paystack_sync_requested_at)
  where paystack_sync_requested_at is not null;

-- ── supabase/schemas/billing/functions/school_deals.sql
create or replace function private.school_deal_accepted(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select d.acknowledged_at is not null
      from public.school_deals as d
     where d.school_id = p_school_id
       and d.starts_on <= private.kenya_today()
     order by d.starts_on desc, d.created_at desc
     limit 1
  ), true);
$$;

create or replace function private.assert_school_takes_students(p_school_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.school_takes_payments(p_school_id) then
    raise exception 'payments_not_ready' using errcode = 'P0001';
  end if;
  if not private.school_deal_accepted(p_school_id) then
    raise exception 'deal_not_accepted' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function private.school_deal_accepted(uuid) from public;
revoke all on function private.assert_school_takes_students(uuid) from public;
grant execute on function private.school_deal_accepted(uuid) to service_role;
grant execute on function private.assert_school_takes_students(uuid) to service_role;
comment on function private.school_acknowledge_deal(uuid) is
  'School owner only: they accept the deal (recorded once); a school takes new students only once its deal in force is accepted.';
comment on function public.school_acknowledge_deal(uuid) is
  'School owner only: they accept the deal (recorded once); a school takes new students only once its deal in force is accepted.';
comment on function private.school_deal_accepted(uuid) is
  'Whether the school''s owner accepted its deal in force (true when it has none).';
comment on function private.assert_school_takes_students(uuid) is
  'Raises payments_not_ready (no approved bank live) or deal_not_accepted (the owner has not accepted the deal in force).';

-- ── supabase/schemas/billing/functions/paystack_sync.sql
create or replace function private.request_paystack_sync(p_school_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_school_id is null
     or not exists (select 1 from public.school_subaccounts as sa where sa.school_id = p_school_id) then
    return;
  end if;
  update public.school_payment_settings
     set paystack_sync_requested_at = clock_timestamp()
   where school_id = p_school_id;
  if coalesce(current_setting('driverush.paystack_woken', true), '') = '' then
    perform set_config('driverush.paystack_woken', 'yes', true);
    perform private.kick_payment_jobs('paystack');
  end if;
end;
$$;

-- Records a subaccount Paystack just made for a school, before the bank is
-- recorded (the change that records it wakes the sync; one the database
-- then refuses is switched off by the function that made it, or by the
-- sweep once it is ten minutes old). One found on Paystack carrying a
-- DriveRush school's id is recorded as `found` and synced at once (it is
-- no school's bank, so it is switched off). False when it was known.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (right after Paystack makes one; the sweep, for one it finds)
create or replace function private.record_school_subaccount(
  p_school_id uuid,
  p_code text,
  p_source text,
  p_by uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new boolean;
begin
  insert into public.school_subaccounts (code, school_id, source, made_by)
  select btrim(p_code), p_school_id, p_source, p_by
   where exists (select 1 from public.schools as s where s.id = p_school_id)
  on conflict (code) do nothing;
  v_new := found;
  if v_new and p_source = 'found' then
    perform private.request_paystack_sync(p_school_id);
  end if;
  return v_new;
end;
$$;

-- What Paystack's dashboard shows for a school's subaccounts: the school's
-- name, its owner's email and name (else the school's email), the school's
-- phone (no spaces), its pass code, and the deal in force (DriveRush's
-- percentage). For a new subaccount, and for every one already made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: paystack_expected; Edge Function payments (a new subaccount)
create or replace function private.paystack_school_details(p_school_id uuid)
returns table (
  business_name text,
  contact_email text,
  contact_name text,
  contact_phone text,
  school_code text,
  percent integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.name,
         coalesce(op.email, sp.email::text),
         op.full_name,
         nullif(regexp_replace(coalesce(sp.phone, ''), '\s', '', 'g'), ''),
         ps.code::text,
         private.deal_percent(s.id)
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
$$;

-- What each of a school's subaccounts should be on Paystack (one school, or
-- every school when null), with what Paystack last said of it:
--   role         live, pending (waiting for DriveRush's check) or retired
--   want_active  live and pending ones stay on; every other is switched off
--   percent      the school's deal in force (DriveRush's percentage)
--   the name, contact and pass code Paystack's dashboard shows.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (paystack-sync.ts), admin_school_subaccounts
create or replace function private.paystack_expected(p_school_id uuid default null)
returns table (
  code text,
  school_id uuid,
  role text,
  want_active boolean,
  percent integer,
  business_name text,
  contact_email text,
  contact_name text,
  contact_phone text,
  school_code text,
  split_percent integer,
  active boolean,
  is_verified boolean,
  applied_hash text,
  checked_at timestamptz,
  made_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select sa.code,
         sa.school_id,
         case when sa.code = ps.paystack_subaccount_code then 'live'
              when sa.code = ps.pending_subaccount_code then 'pending'
              else 'retired' end,
         coalesce(sa.code = ps.paystack_subaccount_code or sa.code = ps.pending_subaccount_code, false),
         d.percent,
         d.business_name,
         d.contact_email,
         d.contact_name,
         d.contact_phone,
         d.school_code,
         sa.split_percent,
         sa.active,
         sa.is_verified,
         sa.applied_hash,
         sa.checked_at,
         sa.made_at
    from public.school_subaccounts as sa
    left join public.school_payment_settings as ps on ps.school_id = sa.school_id
    cross join lateral private.paystack_school_details(sa.school_id) as d
   where p_school_id is null or sa.school_id = p_school_id
   order by sa.school_id, sa.made_at;
$$;

-- What Paystack answered for a subaccount, recorded: its split, whether it
-- is on, whether it is verified (null: not asked this time, kept), the
-- digest of the details it now holds, and what had to be put right. With
-- an error only the error and the time are kept: a failed try never wipes
-- what Paystack last said.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (paystack-sync.ts)
create or replace function private.record_paystack_state(
  p_code text,
  p_percent integer default null,
  p_active boolean default null,
  p_verified boolean default null,
  p_applied_hash text default null,
  p_fixed text[] default '{}',
  p_error text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_error is not null then
    update public.school_subaccounts
       set last_error = left(p_error, 500), checked_at = now()
     where code = p_code;
    return found;
  end if;
  update public.school_subaccounts
     set split_percent = p_percent,
         active = p_active,
         is_verified = coalesce(p_verified, is_verified),
         applied_hash = coalesce(p_applied_hash, applied_hash),
         checked_at = now(),
         last_error = null,
         fixed_at = case when cardinality(coalesce(p_fixed, '{}')) > 0 then now() else fixed_at end,
         fixed = case when cardinality(coalesce(p_fixed, '{}')) > 0 then p_fixed else fixed end
   where code = p_code;
  return found;
end;
$$;

-- The schools marked for the payments function, oldest first, with the
-- mark itself (cleared only if no newer change marked it again).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs paystack and reconcile)
create or replace function private.paystack_sync_requested()
returns table (school_id uuid, requested_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select ps.school_id, ps.paystack_sync_requested_at
    from public.school_payment_settings as ps
   where ps.paystack_sync_requested_at is not null
   order by ps.paystack_sync_requested_at;
$$;

-- Paystack holds what the school's mark asked for: the mark is cleared,
-- unless a change since marked it again (then the next run takes it).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs paystack and reconcile)
create or replace function private.paystack_sync_done(p_school_id uuid, p_requested_at timestamptz)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.school_payment_settings
     set paystack_sync_requested_at = null
   where school_id = p_school_id and paystack_sync_requested_at = p_requested_at;
  return found;
end;
$$;

-- Whether the quarter-hour sweep has work: a school marked, or a subaccount
-- that is (or should be) on and not checked for fourteen minutes.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: kick_payment_jobs
create or replace function private.paystack_sweep_due()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.school_payment_settings as ps
            where ps.paystack_sync_requested_at is not null)
      or exists (
           select 1
             from public.school_subaccounts as sa
             left join public.school_payment_settings as ps on ps.school_id = sa.school_id
            where (sa.active is distinct from false
                   or sa.code = ps.paystack_subaccount_code
                   or sa.code = ps.pending_subaccount_code)
              and (sa.checked_at is null or sa.checked_at < now() - interval '14 minutes'));
$$;

-- Staff: a school's subaccounts as Paystack holds them against what
-- DriveRush says, for the console's Payments tab.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_school_subaccounts(p_school_id uuid)
returns table (
  code text,
  role text,
  source text,
  made_at timestamptz,
  want_active boolean,
  percent integer,
  split_percent integer,
  active boolean,
  is_verified boolean,
  checked_at timestamptz,
  last_error text,
  fixed_at timestamptz,
  fixed text[],
  sync_requested_at timestamptz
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
    select e.code, e.role, sa.source, e.made_at, e.want_active, e.percent,
           e.split_percent, e.active, e.is_verified, e.checked_at,
           sa.last_error, sa.fixed_at, sa.fixed, ps.paystack_sync_requested_at
      from private.paystack_expected(p_school_id) as e
      join public.school_subaccounts as sa on sa.code = e.code
      left join public.school_payment_settings as ps on ps.school_id = e.school_id
     order by case e.role when 'live' then 0 when 'pending' then 1 else 2 end, e.made_at desc;
end;
$$;

-- ── Ways in (public wrappers) ──────────────────────────────────────────

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (right after Paystack makes one; the sweep, for one it finds)
create or replace function public.record_school_subaccount(
  p_school_id uuid,
  p_code text,
  p_source text,
  p_by uuid default null
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.record_school_subaccount(p_school_id, p_code, p_source, p_by);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (a new subaccount)
create or replace function public.paystack_school_details(p_school_id uuid)
returns table (
  business_name text,
  contact_email text,
  contact_name text,
  contact_phone text,
  school_code text,
  percent integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.paystack_school_details(p_school_id);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (paystack-sync.ts)
create or replace function public.paystack_expected(p_school_id uuid default null)
returns table (
  code text,
  school_id uuid,
  role text,
  want_active boolean,
  percent integer,
  business_name text,
  contact_email text,
  contact_name text,
  contact_phone text,
  school_code text,
  split_percent integer,
  active boolean,
  is_verified boolean,
  applied_hash text,
  checked_at timestamptz,
  made_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.paystack_expected(p_school_id);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (paystack-sync.ts)
create or replace function public.record_paystack_state(
  p_code text,
  p_percent integer default null,
  p_active boolean default null,
  p_verified boolean default null,
  p_applied_hash text default null,
  p_fixed text[] default '{}',
  p_error text default null
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.record_paystack_state(p_code, p_percent, p_active, p_verified, p_applied_hash, p_fixed, p_error);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs paystack and reconcile)
create or replace function public.paystack_sync_requested()
returns table (school_id uuid, requested_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.paystack_sync_requested();
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function payments (/jobs paystack and reconcile)
create or replace function public.paystack_sync_done(p_school_id uuid, p_requested_at timestamptz)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.paystack_sync_done(p_school_id, p_requested_at);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_school_subaccounts(p_school_id uuid)
returns table (
  code text,
  role text,
  source text,
  made_at timestamptz,
  want_active boolean,
  percent integer,
  split_percent integer,
  active boolean,
  is_verified boolean,
  checked_at timestamptz,
  last_error text,
  fixed_at timestamptz,
  fixed text[],
  sync_requested_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_school_subaccounts(p_school_id);
$$;

revoke all on function private.request_paystack_sync(uuid) from public;
revoke all on function private.record_school_subaccount(uuid, text, text, uuid) from public;
revoke all on function private.paystack_school_details(uuid) from public;
revoke all on function public.paystack_school_details(uuid) from public;
revoke all on function private.paystack_expected(uuid) from public;
revoke all on function private.record_paystack_state(text, integer, boolean, boolean, text, text[], text) from public;
revoke all on function private.paystack_sync_requested() from public;
revoke all on function private.paystack_sync_done(uuid, timestamptz) from public;
revoke all on function private.paystack_sweep_due() from public;
revoke all on function private.admin_school_subaccounts(uuid) from public;
revoke all on function public.record_school_subaccount(uuid, text, text, uuid) from public;
revoke all on function public.paystack_expected(uuid) from public;
revoke all on function public.record_paystack_state(text, integer, boolean, boolean, text, text[], text) from public;
revoke all on function public.paystack_sync_requested() from public;
revoke all on function public.paystack_sync_done(uuid, timestamptz) from public;
revoke all on function public.admin_school_subaccounts(uuid) from public;
grant execute on function private.request_paystack_sync(uuid) to service_role;
grant execute on function private.record_school_subaccount(uuid, text, text, uuid) to service_role;
grant execute on function private.paystack_school_details(uuid) to service_role;
grant execute on function public.paystack_school_details(uuid) to service_role;
grant execute on function private.paystack_expected(uuid) to service_role;
grant execute on function private.record_paystack_state(text, integer, boolean, boolean, text, text[], text) to service_role;
grant execute on function private.paystack_sync_requested() to service_role;
grant execute on function private.paystack_sync_done(uuid, timestamptz) to service_role;
grant execute on function private.paystack_sweep_due() to service_role;
grant execute on function private.admin_school_subaccounts(uuid) to service_role;
grant execute on function public.record_school_subaccount(uuid, text, text, uuid) to service_role;
grant execute on function public.paystack_expected(uuid) to service_role;
grant execute on function public.record_paystack_state(text, integer, boolean, boolean, text, text[], text) to service_role;
grant execute on function public.paystack_sync_requested() to service_role;
grant execute on function public.paystack_sync_done(uuid, timestamptz) to service_role;
grant execute on function public.admin_school_subaccounts(uuid) to service_role;

comment on function private.request_paystack_sync(uuid) is
  'Marks a school with subaccounts for the payments function and wakes it once the transaction commits.';
comment on function private.record_school_subaccount(uuid, text, text, uuid) is
  'Records a subaccount Paystack made (or one found carrying a school''s id); false when already known.';
comment on function private.paystack_school_details(uuid) is
  'What Paystack''s dashboard shows for a school''s subaccounts: name, owner''s contact, phone, pass code, the deal''s percentage.';
comment on function public.paystack_school_details(uuid) is
  'The Edge Function''s way in to paystack_school_details (service role only).';
comment on function private.paystack_expected(uuid) is
  'What each school subaccount should be on Paystack (role, on or off, the deal''s split, name, contact) and what Paystack last said.';
comment on function private.record_paystack_state(text, integer, boolean, boolean, text, text[], text) is
  'Records what Paystack answered for a subaccount (or the error, keeping what it last said).';
comment on function private.paystack_sync_requested() is
  'The schools marked for the payments function, oldest first.';
comment on function private.paystack_sync_done(uuid, timestamptz) is
  'Clears a school''s mark, unless a newer change marked it again.';
comment on function private.paystack_sweep_due() is
  'Whether the quarter-hour sweep has work (a mark, or a subaccount not checked for 14 minutes).';
comment on function private.admin_school_subaccounts(uuid) is
  'Staff: a school''s Paystack subaccounts, as Paystack holds them against what DriveRush says.';
comment on function public.record_school_subaccount(uuid, text, text, uuid) is
  'The Edge Function''s way in to record_school_subaccount (service role only).';
comment on function public.paystack_expected(uuid) is
  'The Edge Function''s way in to paystack_expected (service role only).';
comment on function public.record_paystack_state(text, integer, boolean, boolean, text, text[], text) is
  'The Edge Function''s way in to record_paystack_state (service role only).';
comment on function public.paystack_sync_requested() is
  'The Edge Function''s way in to paystack_sync_requested (service role only).';
comment on function public.paystack_sync_done(uuid, timestamptz) is
  'The Edge Function''s way in to paystack_sync_done (service role only).';
comment on function public.admin_school_subaccounts(uuid) is
  'Staff: a school''s Paystack subaccounts, as Paystack holds them against what DriveRush says.';

-- ── supabase/schemas/billing/functions/school_passes.sql
drop function if exists public.school_pass_info(uuid);
drop function if exists private.school_pass_info(uuid);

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
  takes_students boolean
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
             and private.school_deal_accepted(p_school_id)
      from public.school_payment_settings as ps
     where ps.school_id = p_school_id;
end;
$$;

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
  takes_students boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_pass_info(p_school_id);
$$;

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
  -- One bank waits for DriveRush's check at a time (a new one replaces it),
  -- and at most five are sent a day.
  if (select count(*) from public.school_audit_events as e
       where e.school_id = p_school_id and e.action = 'bank_sent'
         and e.occurred_at > now() - interval '1 day') >= 5 then
    raise exception 'bank_limit' using errcode = 'P0001';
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
  return v_replaced;
end;
$$;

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

create or replace function public.school_withdraw_bank(p_school_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_withdraw_bank(p_school_id);
$$;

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
  return case when v_new is not null and v_old is distinct from v_new then v_old end;
end;
$$;

revoke all on function private.school_pass_info(uuid) from public;
revoke all on function public.school_pass_info(uuid) from public;
revoke all on function private.school_withdraw_bank(uuid) from public;
revoke all on function public.school_withdraw_bank(uuid) from public;
grant execute on function private.school_pass_info(uuid) to service_role;
grant execute on function public.school_pass_info(uuid) to service_role;
grant execute on function private.school_withdraw_bank(uuid) to service_role;
grant execute on function public.school_withdraw_bank(uuid) to service_role;
comment on function private.school_pass_info(uuid) is
  'School team: the school''s pass code, price, its deal''s percentage and cut at that price, the lowest price (and whether the price is below it), readiness; the bank to owner and staff.';
comment on function public.school_pass_info(uuid) is
  'School team: the school''s pass code, price, its deal''s percentage and cut at that price, the lowest price (and whether the price is below it), readiness; the bank to owner and staff.';
comment on function private.school_withdraw_bank(uuid) is
  'School owner only: takes back the bank waiting for DriveRush (the payments function switches its subaccount off).';
comment on function public.school_withdraw_bank(uuid) is
  'School owner only: takes back the bank waiting for DriveRush (the payments function switches its subaccount off).';

-- ── supabase/schemas/students/functions/school_students.sql
create or replace function private.school_add_student(p_branch_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := lower(btrim(p_email))::extensions.citext;
  v_branch public.school_branches;
  v_link_id uuid;
  v_open public.school_student_links;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_branch from public.school_branches where id = p_branch_id;
  if v_branch.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not v_branch.is_active then
    raise exception 'branch_inactive' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools where id = v_branch.school_id and status = 'active') then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  -- No students before the school takes payments and its owner accepted
  -- the deal in force (owner, 2026-12-11).
  perform private.assert_school_takes_students(v_branch.school_id);

  -- Already open with this school: an enrolment is refused (nothing to
  -- send); a waiting invite is sent again, within the limits, and renewed.
  select * into v_open from public.school_student_links
   where school_id = v_branch.school_id and email = v_email and status in ('pending', 'active')
   for update;
  if v_open.status = 'active' then
    raise exception 'already_linked' using errcode = 'P0001';
  end if;
  if v_open.id is not null then
    perform private.invite_resend(v_open.last_sent_at, v_open.sent_count);
    update public.school_student_links
       set expires_at = now() + private.invite_lifetime(),
           sent_count = sent_count + 1,
           last_sent_at = now()
     where id = v_open.id;
    perform private.audit(v_branch.school_id, 'invite_resent', v_open.branch_id, v_open.id);
    perform private.email_student_invite(v_open.id);
    return v_open.id;
  end if;

  -- A school invites at most so many new students a day (each one is an
  -- email to any address): the pen test, 2026-11-28.
  if (select count(*) from public.school_student_links as l
       where l.school_id = v_branch.school_id
         and l.added_at >= private.nairobi_day_start(now()))
     >= private.student_invite_daily_cap() then
    raise exception 'invite_limit' using errcode = 'P0001';
  end if;

  -- Always an invite, never an enrolment that starts by itself (owner,
  -- 2026-11-28/30): the learner says yes by paying before the school sees
  -- their progress, and the school is never told whether an email has an
  -- account (no user_id until the learner pays).
  -- Added in a class at once (school_add_students sets the batch) or alone.
  insert into public.school_student_links (school_id, branch_id, email, added_by, source)
  values (v_branch.school_id, p_branch_id, v_email, auth.uid(),
          case when coalesce(current_setting('driverush.audit_bulk', true), '') <> ''
               then 'bulk'::public.enrolment_source else 'invite' end)
  returning id into v_link_id;
  perform private.audit(v_branch.school_id, 'student_invited', p_branch_id, v_link_id);
  perform private.email_student_invite(v_link_id);

  return v_link_id;
end;
$$;

-- ── supabase/schemas/students/functions/student_months.sql
create or replace function private.school_add_students(p_branch_id uuid, p_emails text[])
returns table (email text, link_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_link uuid;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(array_length(p_emails, 1), 0) = 0 then
    raise exception 'no_emails' using errcode = 'P0001';
  end if;
  if array_length(p_emails, 1) > 200 then
    raise exception 'too_many_emails' using errcode = 'P0001';
  end if;
  -- Said once for the whole list, not once an email (owner, 2026-12-11).
  perform private.assert_school_takes_students(
    (select b.school_id from public.school_branches as b where b.id = p_branch_id));
  -- One batch (owner, 2026-11-30): each link's source is 'bulk', and each
  -- student's audit row carries the batch, so a notification can stand for
  -- the whole class. Local to this transaction.
  perform set_config('driverush.audit_bulk', gen_random_uuid()::text, true);
  -- In the order they were given, each email once.
  for v_email in
    select x.e
      from (select lower(btrim(u.e)) as e, min(u.n) as first
              from unnest(p_emails) with ordinality as u(e, n)
             where btrim(u.e) <> ''
             group by lower(btrim(u.e))) as x
     order by x.first
  loop
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      email := v_email; link_id := null; outcome := 'bad_email';
      return next;
      continue;
    end if;
    begin
      v_link := private.school_add_student(p_branch_id, v_email);
      email := v_email; link_id := v_link; outcome := 'invited';
    exception when sqlstate 'P0001' then
      email := v_email; link_id := null; outcome := sqlerrm;
    end;
    return next;
  end loop;
  perform set_config('driverush.audit_bulk', '', true);
end;
$$;

-- ── supabase/schemas/students/functions/invite_resend.sql
create or replace function private.school_resend_student_invite(p_link_id uuid)
returns table (email text, branch_name text, school_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  -- An invite asks them to pay: not while the school takes no payments,
  -- nor while its owner has not accepted the deal in force.
  perform private.assert_school_takes_students(v_link.school_id);
  perform private.invite_resend(v_link.last_sent_at, v_link.sent_count);
  update public.school_student_links
     set expires_at = now() + private.invite_lifetime(),
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = p_link_id;
  perform private.audit(v_link.school_id, 'invite_resent', v_link.branch_id, p_link_id);
  perform private.email_student_invite(p_link_id);
  return query
    select v_link.email::text, b.name, s.name
      from public.school_branches as b
      join public.schools as s on s.id = b.school_id
     where b.id = v_link.branch_id;
end;
$$;

-- ── supabase/schemas/billing/functions/self_enrolment.sql
create or replace function private.pass_school_search(p_query text)
returns table (
  school_id uuid,
  school_name text,
  code text,
  towns text[],
  logo text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_like text;
begin
  if char_length(v_q) > 60 then
    return;
  end if;
  v_like := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select s.id, s.name, ps.code::text,
           coalesce((select array_agg(distinct b.town order by b.town)
                       from public.school_branches as b
                      where b.school_id = s.id and b.is_active and b.town is not null), '{}'::text[]),
           p.logo ->> 'path'
      from public.school_payment_settings as ps
      join public.schools as s on s.id = ps.school_id and s.status = 'active'
      left join public.school_profiles as p on p.school_id = s.id
     where ps.is_active
       and ps.paystack_subaccount_code is not null
       and (ps.code::text ilike v_like || '%' or s.name ilike '%' || v_like || '%')
       and private.is_active_school(s.id)
       -- A school whose owner has not accepted its deal in force takes no
       -- new students (owner, 2026-12-11): not offered.
       and private.school_deal_accepted(s.id)
     order by upper(ps.code::text) = upper(v_q) desc,
              s.name ilike v_like || '%' desc,
              s.name
     limit 8;
end;
$$;

create or replace function private.school_enrol_self_joined(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'active' or v_link.source <> 'school_code'
     or v_link.school_enrolled_at is not null then
    raise exception 'not_self_joined' using errcode = 'P0001';
  end if;
  perform private.assert_school_takes_students(v_link.school_id);
  update public.school_student_links
     set school_enrolled_at = now(), school_enrolled_by = auth.uid()
   where id = p_link_id;
  perform private.audit(v_link.school_id, 'student_enrolled', v_link.branch_id, p_link_id,
                        p_subject_user_id => v_link.user_id,
                        p_detail => jsonb_build_object('price_kes',
                          (select ps.price_kes from public.school_payment_settings as ps
                            where ps.school_id = v_link.school_id)));
end;
$$;


-- ── supabase/schemas/billing/functions/passes.sql
create or replace function private.start_pass_checkout(
  p_plan_code text,
  p_school_code text default null,
  p_branch_id uuid default null,
  p_link_id uuid default null
)
returns table (
  payment_id uuid,
  reference text,
  amount_kes integer,
  email text,
  school_id uuid,
  school_name text,
  checkout_url text
)
language plpgsql
security definer
set search_path = ''
as $$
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
    branch_picked, period, list_price_kes, price_offer_id, provider, provider_ref
  ) values (
    v_uid, v_school.id, v_branch_id, v_plan.id, v_amount,
    v_share, v_amount - v_share, v_fee, v_cover, v_percent, v_branch_picked,
    v_plan.period, v_list, v_offer, 'paystack', v_ref
  )
  returning id into v_payment_id;

  return query select v_payment_id, v_ref, v_amount, v_email::text, v_school.id, v_school.name,
                      null::text;
end;
$$;

-- ── supabase/schemas/billing/functions/payment_jobs.sql
create or replace function private.kick_payment_jobs(p_task text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if p_task is null or p_task not in ('reconcile', 'daily', 'paystack') then
    raise exception 'bad_task' using errcode = '22023';
  end if;
  if p_task = 'reconcile' and not (private.payment_check_due() or private.paystack_sweep_due()) then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'payment_jobs_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/payments/jobs',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := jsonb_build_object('task', p_task),
    timeout_milliseconds := 120000
  );
end;
$$;

-- ── supabase/schemas/notifications/functions/notification_jobs.sql
create or replace function private.notify_daily(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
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
    select d.id, d.school_id, d.driverush_percent, d.starts_on, sc.name as school_name,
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
$$;

-- ── supabase/schemas/billing/triggers/billing_triggers.sql
create or replace function private.paystack_sync_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  case tg_table_name
    when 'school_deals' then
      perform private.request_paystack_sync(new.school_id);
    when 'school_payment_settings' then
      perform private.request_paystack_sync(new.school_id);
    when 'schools' then
      perform private.request_paystack_sync(new.id);
    when 'school_profiles' then
      perform private.request_paystack_sync(new.school_id);
    when 'school_members' then
      if tg_op <> 'DELETE' and new.role = 'owner' then
        perform private.request_paystack_sync(new.school_id);
      end if;
      if tg_op <> 'INSERT' and old.role = 'owner' then
        perform private.request_paystack_sync(old.school_id);
      end if;
    when 'profiles' then
      for v_school in
        select m.school_id from public.school_members as m
         where m.user_id = new.id and m.role = 'owner'
      loop
        perform private.request_paystack_sync(v_school);
      end loop;
    else
      null;
  end case;
  return null;
end;
$$;

revoke all on function private.paystack_sync_trigger() from public;
grant execute on function private.paystack_sync_trigger() to service_role;

comment on function private.paystack_sync_trigger() is
  'Trigger: a change Paystack shows (deal, bank, school name, owner, contact) marks the school for the payments function.';

create or replace trigger school_deals_paystack_sync
  after insert on public.school_deals
  for each row execute function private.paystack_sync_trigger();

create or replace trigger school_payment_settings_paystack_sync
  after insert or update of paystack_subaccount_code, pending_subaccount_code on public.school_payment_settings
  for each row execute function private.paystack_sync_trigger();

create or replace trigger schools_paystack_sync
  after update of name on public.schools
  for each row when (old.name is distinct from new.name)
  execute function private.paystack_sync_trigger();

create or replace trigger school_profiles_paystack_sync
  after insert or update of phone, email on public.school_profiles
  for each row execute function private.paystack_sync_trigger();

create or replace trigger school_members_paystack_sync
  after insert or update of role, user_id or delete on public.school_members
  for each row execute function private.paystack_sync_trigger();

create or replace trigger profiles_paystack_sync
  after update of full_name, email on public.profiles
  for each row when (old.full_name is distinct from new.full_name or old.email is distinct from new.email)
  execute function private.paystack_sync_trigger();

-- ── supabase/schemas/_grants/function_privileges.sql
grant execute on function public.school_pass_info(uuid) to authenticated;
grant execute on function private.school_pass_info(uuid) to authenticated;
grant execute on function public.school_withdraw_bank(uuid) to authenticated;
grant execute on function private.school_withdraw_bank(uuid) to authenticated;
grant execute on function public.admin_school_subaccounts(uuid) to authenticated;
grant execute on function private.admin_school_subaccounts(uuid) to authenticated;

-- ── The subaccounts made before this: recorded, and every school with one
-- marked, so the first sweep puts each in step (the deal's split, the
-- school's details, our ids in Paystack's metadata).
insert into public.school_subaccounts (code, school_id, source, made_at)
select c.code, c.school_id, 'existing', coalesce(c.at, now())
  from (
    select ps.paystack_subaccount_code as code, ps.school_id, ps.reviewed_at as at
      from public.school_payment_settings as ps where ps.paystack_subaccount_code is not null
    union all
    select ps.pending_subaccount_code, ps.school_id, ps.requested_at
      from public.school_payment_settings as ps where ps.pending_subaccount_code is not null
  ) as c
on conflict (code) do nothing;

update public.school_payment_settings
   set paystack_sync_requested_at = now()
 where paystack_subaccount_code is not null or pending_subaccount_code is not null;
