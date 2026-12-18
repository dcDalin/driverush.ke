-- ===================================================
-- FUNCTIONS: the schools' subaccounts on Paystack, kept in step (owner, 2026-12-11)
-- ===================================================
-- DriveRush is the source of truth and Paystack follows it, with no one
-- pressing anything. Paystack's subaccount API has four calls (create,
-- list, fetch, update) and no delete; the payments function uses all four
-- (supabase/functions/payments/paystack-sync.ts):
--
--   1. Every subaccount made for a school is recorded the moment Paystack
--      makes it (record_school_subaccount, public.school_subaccounts).
--   2. What each one should be is the database's word (paystack_expected):
--      the school's live and waiting banks active at the school's deal
--      (percentage_charge, DriveRush's percentage), named after the school,
--      with its owner's contact and our ids in Paystack's metadata; every
--      other one switched off.
--   3. A change Paystack should hear of (a deal set, a bank sent, withdrawn,
--      approved, turned down or set, the school renamed, a new owner, the
--      owner's name or the school's phone) marks the school
--      (request_paystack_sync, from the triggers in billing_triggers.sql)
--      and wakes the payments function through pg_net, whose request leaves
--      only once the change commits. The function fetches each subaccount,
--      updates what differs, reads Paystack's answer back and records it
--      (record_paystack_state), then clears the mark (paystack_sync_done).
--   4. The quarter-hour payments job sweeps every school: Paystack's whole
--      list against the database, so a request that failed, a deal that
--      started today or an edit made by hand on Paystack's dashboard is put
--      right within fifteen minutes (paystack_sweep_due wakes it).
--
-- A subaccount on Paystack with no DriveRush school in its metadata is never
-- touched: the Paystack business was another's first.
-- ===================================================

-- Marks a school for the payments function and wakes it once per
-- transaction (after the commit, through pg_net). A school with no
-- subaccount yet has nothing on Paystack to change: nothing happens.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; callers are triggers and guarded functions)
-- Callers: paystack_sync_trigger, record_school_subaccount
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
-- percentage, with the live classes' percentage when the school has them). For a new subaccount, and for every one already made.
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
   where (p_school_id is null or sa.school_id = p_school_id)
     -- An older Paystack business's subaccounts are out of the key's reach
     -- (owner, 2026-12-15: paystack_businesses).
     and sa.made_at >= private.paystack_since()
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
              and sa.made_at >= private.paystack_since()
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
