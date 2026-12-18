-- ===================================================
-- FUNCTIONS: DriveRush's own audit trail
-- ===================================================
-- private.platform_audit writes one row in public.platform_audit_events,
-- inside the function that made the change (owner, 2026-12-06): prices,
-- the school pass's terms, price offers, free time, odd settlements.

-- Records one DriveRush-wide thing done. The actor is the caller unless
-- given (a payment settled by the webhook names no one: null is the
-- system).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; only other functions call it)
-- Callers: admin_set_plan_price, admin_set_school_pass_terms, admin_create_price_offer, admin_stop_price_offer, admin_grant_time, the free pass functions, settle_payment, the su_* spend and target writes
create or replace function private.platform_audit(
  p_action text,
  p_detail jsonb default '{}'::jsonb,
  p_subject_user_id uuid default null,
  p_actor uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.platform_audit_events (actor_id, action, subject_user_id, detail)
  values (coalesce(p_actor, auth.uid()), p_action, p_subject_user_id, coalesce(p_detail, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

-- Rows are never changed or removed. Who did it goes to null when that
-- account is removed (the foreign keys' set null); nothing else moves.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on platform_audit_events
create or replace function private.platform_audit_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'audit_immutable' using errcode = 'P0001';
  end if;
  if (to_jsonb(new) - array['actor_id', 'subject_user_id'])
       is distinct from (to_jsonb(old) - array['actor_id', 'subject_user_id'])
     or (new.actor_id is distinct from old.actor_id and new.actor_id is not null)
     or (new.subject_user_id is distinct from old.subject_user_id and new.subject_user_id is not null) then
    raise exception 'audit_immutable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace trigger platform_audit_events_append_only
  before update or delete on public.platform_audit_events
  for each row execute function private.platform_audit_append_only();

revoke all on function private.platform_audit(text, jsonb, uuid, uuid) from public;
revoke all on function private.platform_audit_append_only() from public;
grant execute on function private.platform_audit(text, jsonb, uuid, uuid) to service_role;
grant execute on function private.platform_audit_append_only() to service_role;

comment on function private.platform_audit(text, jsonb, uuid, uuid) is
  'Records one DriveRush-wide change (prices, offers, free time) in platform_audit_events, in the caller''s transaction.';
comment on function private.platform_audit_append_only() is
  'Trigger: DriveRush''s audit trail is never changed or removed.';
