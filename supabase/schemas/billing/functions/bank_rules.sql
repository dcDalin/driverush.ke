-- ===================================================
-- FUNCTIONS: how often a school's bank may change (owner, 2026-12-19)
-- ===================================================
-- Every bank an owner sends is a new Paystack subaccount: staff call the
-- school to check it, approve it in the console, and press Verify on
-- Paystack's dashboard before its first payout (no API can). So a bank
-- changes rarely:
--
--   - a live bank stays at least 30 days (from when it went live,
--     school_payment_settings.bank_live_since, kept by a trigger);
--   - at most 3 banks are sent in any 30 days (counted from the bank_sent
--     audit rows; a replaced, withdrawn or turned-down one still counts);
--   - DriveRush staff may allow an early change for 7 days
--     (admin_allow_bank_change: a wrong account, a bank closing); it ends
--     early when a bank goes live.
--
-- The payments function asks school_bank_send_blocked before Paystack makes
-- a subaccount, so a refused bank leaves nothing on Paystack;
-- school_request_bank checks again. su's "Set the bank yourself" is never
-- held back, and starts the 30 days like an approval.
--
-- The rules are one row (private.bank_rules), mirrored by BANK_RULES in
-- apps/web/app/lib/payments/bank-rules.ts (parity test).

-- The numbers: days a live bank stays, banks sent in the window, the window,
-- and how long an early change staff allow lasts.
--
-- Access:  service_role
-- Guard:   none (constants)
-- Callers: private.bank_rules_of, private.admin_allow_bank_change
create or replace function private.bank_rules(
  out keep_days integer,
  out max_sends integer,
  out window_days integer,
  out allow_days integer
)
language sql
immutable
set search_path = ''
as $$
  select 30, 3, 30, 7;
$$;

-- Trigger: a new live bank starts its 30 days and ends any early change
-- staff allowed.
--
-- Access:  service_role
-- Guard:   none (trigger)
-- Callers: trigger school_payment_settings_bank_live_since
create or replace function private.on_bank_live()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.paystack_subaccount_code is not null
     and (tg_op = 'INSERT' or new.paystack_subaccount_code is distinct from old.paystack_subaccount_code) then
    new.bank_live_since := now();
    new.bank_change_allowed_until := null;
    new.bank_change_allowed_by := null;
  end if;
  return new;
end;
$$;

-- Where a school's bank stands against the rules: when it went live, how
-- many banks were sent in the last 30 days and how many are left, an early
-- change staff allowed, why a send would be refused now (bank_too_soon,
-- bank_limit) and from when it would not be.
--
-- Access:  service_role
-- Guard:   none (callers guard)
-- Callers: private.bank_send_blocked, private.school_bank_rules
create or replace function private.bank_rules_of(p_school_id uuid)
returns table (
  bank_live_since timestamptz,
  keep_until timestamptz,
  sends_in_window integer,
  sends_left integer,
  max_sends integer,
  keep_days integer,
  allowed_until timestamptz,
  blocked text,
  next_send_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_r record;
  v_ps public.school_payment_settings;
  v_sends integer;
  v_keep timestamptz;
  v_window_free timestamptz;
  v_allowed timestamptz;
  v_blocked text;
  v_next timestamptz;
begin
  select * into v_r from private.bank_rules();
  select * into v_ps from public.school_payment_settings as ps where ps.school_id = p_school_id;
  select count(*)::integer into v_sends
    from public.school_audit_events as e
   where e.school_id = p_school_id and e.action = 'bank_sent'
     and e.occurred_at > now() - make_interval(days => v_r.window_days);
  -- The 30 days hold only while that bank is the one being paid.
  if v_ps.paystack_subaccount_code is not null and v_ps.bank_live_since is not null
     and private.subaccount_is_current(v_ps.paystack_subaccount_code) then
    v_keep := v_ps.bank_live_since + make_interval(days => v_r.keep_days);
  end if;
  -- When the oldest send that fills the window leaves it.
  if v_sends >= v_r.max_sends then
    select e.occurred_at + make_interval(days => v_r.window_days) into v_window_free
      from public.school_audit_events as e
     where e.school_id = p_school_id and e.action = 'bank_sent'
       and e.occurred_at > now() - make_interval(days => v_r.window_days)
     order by e.occurred_at desc
     offset v_r.max_sends - 1 limit 1;
  end if;
  v_allowed := case when v_ps.bank_change_allowed_until > now() then v_ps.bank_change_allowed_until end;
  if v_allowed is null then
    if v_keep > now() then
      v_blocked := 'bank_too_soon';
    elsif v_sends >= v_r.max_sends then
      v_blocked := 'bank_limit';
    end if;
    if v_blocked is not null then
      v_next := greatest(coalesce(v_keep, now()), coalesce(v_window_free, now()));
    end if;
  end if;
  return query select
    v_ps.bank_live_since,
    v_keep,
    v_sends,
    greatest(v_r.max_sends - v_sends, 0),
    v_r.max_sends,
    v_r.keep_days,
    v_allowed,
    v_blocked,
    v_next;
end;
$$;

-- Why the owner may not send a bank now (bank_too_soon, bank_limit), or
-- null. The payments function asks first, so Paystack makes no subaccount
-- for a bank the database would refuse.
--
-- Access:  service_role
-- Guard:   none (the function asks it after its owner check)
-- Callers: Edge Function payments (/bank-request), private.school_request_bank
create or replace function private.bank_send_blocked(p_school_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.blocked from private.bank_rules_of(p_school_id) as r;
$$;

-- The rules as the dashboard and the console show them: the school's owner
-- and admins, and staff.
--
-- Access:  authenticated (the school's members, DriveRush staff)
-- Guard:   school (private.is_school_member or private.is_staff)
-- Callers: school dashboard, console (session)
create or replace function private.school_bank_rules(p_school_id uuid)
returns table (
  bank_live_since timestamptz,
  keep_until timestamptz,
  sends_in_window integer,
  sends_left integer,
  max_sends integer,
  keep_days integer,
  allowed_until timestamptz,
  blocked text,
  next_send_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select * from private.bank_rules_of(p_school_id);
end;
$$;

-- DriveRush staff allow a school an early bank change, for 7 days or until a
-- bank goes live: a wrong account found after approval, a bank closing.
-- Recorded with the reason (bank_change_allowed), and the owner hears.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_allow_bank_change(p_school_id uuid, p_note text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until timestamptz;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_note is null or char_length(v_note) > 300 then
    raise exception 'bad_note' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools as s
                  where s.id = p_school_id and s.status in ('setup', 'active')) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_until := now() + make_interval(days => (select r.allow_days from private.bank_rules() as r));
  update public.school_payment_settings
     set bank_change_allowed_until = v_until, bank_change_allowed_by = auth.uid(),
         updated_by = auth.uid()
   where school_id = p_school_id;
  if not found then
    -- No bank was ever sent: nothing holds a send back.
    raise exception 'nothing_to_allow' using errcode = 'P0001';
  end if;
  perform private.audit(p_school_id, 'bank_change_allowed',
                        p_detail => jsonb_build_object('until', v_until, 'note', v_note));
  return v_until;
end;
$$;

-- Staff: every subaccount Paystack still needs someone to Verify on its
-- dashboard (it holds that subaccount's first payout until then; no API
-- can), the live banks first, then those waiting for DriveRush's check. One
-- list instead of a visit to each school (owner, 2026-12-19). Made-up codes
-- (the demo's, the tests') are left out; what Paystack last said is from
-- the sync (record_paystack_state).
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console Payments page (session)
create or replace function private.admin_subaccounts_to_verify()
returns table (
  school_id uuid,
  school_name text,
  code text,
  role text,
  bank_label text,
  made_at timestamptz,
  checked_at timestamptz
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
    select s.id, s.name, sa.code,
           case when sa.code = ps.paystack_subaccount_code then 'live' else 'pending' end,
           case when sa.code = ps.paystack_subaccount_code then ps.bank_label else ps.pending_bank_label end,
           sa.made_at, sa.checked_at
      from public.school_payment_settings as ps
      join public.schools as s on s.id = ps.school_id
      join public.school_subaccounts as sa
        on sa.code in (ps.paystack_subaccount_code, ps.pending_subaccount_code)
     where sa.is_verified is distinct from true
       and sa.code !~ '^ACCT_(demo|local)_'
       and private.subaccount_is_current(sa.code)
       and s.status in ('setup', 'active')
     order by (sa.code = ps.paystack_subaccount_code) desc, sa.made_at;
end;
$$;

-- ── Public wrappers (security invoker) ───────────────────────────────────

create or replace function public.school_bank_send_blocked(p_school_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select private.bank_send_blocked(p_school_id);
$$;

create or replace function public.school_bank_rules(p_school_id uuid)
returns table (
  bank_live_since timestamptz,
  keep_until timestamptz,
  sends_in_window integer,
  sends_left integer,
  max_sends integer,
  keep_days integer,
  allowed_until timestamptz,
  blocked text,
  next_send_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_bank_rules(p_school_id);
$$;

create or replace function public.admin_subaccounts_to_verify()
returns table (
  school_id uuid,
  school_name text,
  code text,
  role text,
  bank_label text,
  made_at timestamptz,
  checked_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_subaccounts_to_verify();
$$;

create or replace function public.admin_allow_bank_change(p_school_id uuid, p_note text)
returns timestamptz
language sql
security invoker
set search_path = ''
as $$
  select private.admin_allow_bank_change(p_school_id, p_note);
$$;

revoke all on function private.bank_rules() from public;
revoke all on function private.on_bank_live() from public;
revoke all on function private.bank_rules_of(uuid) from public;
revoke all on function private.bank_send_blocked(uuid) from public;
revoke all on function private.school_bank_rules(uuid) from public;
revoke all on function private.admin_allow_bank_change(uuid, text) from public;
revoke all on function public.school_bank_send_blocked(uuid) from public, anon, authenticated;
revoke all on function public.school_bank_rules(uuid) from public;
revoke all on function public.admin_allow_bank_change(uuid, text) from public;
revoke all on function private.admin_subaccounts_to_verify() from public;
revoke all on function public.admin_subaccounts_to_verify() from public;
grant execute on function private.admin_subaccounts_to_verify() to service_role;
grant execute on function public.admin_subaccounts_to_verify() to service_role;
comment on function private.admin_subaccounts_to_verify() is
  'Staff: every live or waiting subaccount Paystack still needs verified on its dashboard (made-up codes left out).';
comment on function public.admin_subaccounts_to_verify() is
  'Staff: every live or waiting subaccount Paystack still needs verified on its dashboard.';
grant execute on function private.bank_rules() to service_role;
grant execute on function private.on_bank_live() to service_role;
grant execute on function private.bank_rules_of(uuid) to service_role;
grant execute on function private.bank_send_blocked(uuid) to service_role;
grant execute on function private.school_bank_rules(uuid) to service_role;
grant execute on function private.admin_allow_bank_change(uuid, text) to service_role;
grant execute on function public.school_bank_send_blocked(uuid) to service_role;
grant execute on function public.school_bank_rules(uuid) to service_role;
grant execute on function public.admin_allow_bank_change(uuid, text) to service_role;

comment on function private.bank_rules() is
  'How often a bank may change (owner, 2026-12-19): a live bank stays 30 days, 3 sends in 30 days, an early change allowed for 7.';
comment on function private.on_bank_live() is
  'Trigger: a new live bank starts its 30 days and ends an early change staff allowed.';
comment on function private.bank_rules_of(uuid) is
  'A school''s bank against the rules: live since, kept until, sends left, an allowed change, why a send is refused and from when.';
comment on function private.bank_send_blocked(uuid) is
  'Why the owner may not send a bank now (bank_too_soon, bank_limit), or null.';
comment on function private.school_bank_rules(uuid) is
  'A school''s bank rules for its members and staff.';
comment on function private.admin_allow_bank_change(uuid, text) is
  'Staff allow a school an early bank change for 7 days, with a reason; audited.';
comment on function public.school_bank_send_blocked(uuid) is
  'The payments function asks this before Paystack makes a subaccount (service role).';
comment on function public.school_bank_rules(uuid) is
  'A school''s bank rules for its members and staff.';
comment on function public.admin_allow_bank_change(uuid, text) is
  'Staff allow a school an early bank change for 7 days, with a reason.';
