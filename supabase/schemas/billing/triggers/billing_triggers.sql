-- ===================================================
-- TRIGGERS: billing
-- ===================================================
create or replace trigger learner_subscriptions_set_updated_at
  before update on public.learner_subscriptions
  for each row execute function private.set_updated_at();

create or replace trigger school_subscriptions_set_updated_at
  before update on public.school_subscriptions
  for each row execute function private.set_updated_at();

create or replace trigger school_payment_settings_set_updated_at
  before update on public.school_payment_settings
  for each row execute function private.set_updated_at();

-- A pass's end on its school link (students/functions/current_students.sql):
-- what "current" and "past" students are read by.
create or replace trigger learner_subscriptions_link_pass_end
  after insert or update of status, ends_at on public.learner_subscriptions
  for each row execute function private.on_subscription_link_pass_end();

create or replace trigger school_student_links_pass_end
  before insert or update of status on public.school_student_links
  for each row execute function private.on_link_active_pass_end();

-- A school's deals are append-only (owner, 2026-12-03): a change is a new
-- deal. Only notified_at and acknowledged_at / acknowledged_by are ever
-- filled in, once each (admin_mark_deal_notified, school_acknowledge_deal);
-- created_by and acknowledged_by go to null with a removed account.
-- Rows go only with their school (the test suites' clean-up; the app
-- archives schools and never deletes one).
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on school_deals
create or replace function private.school_deals_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.schools where id = old.school_id) then
      return old;
    end if;
    raise exception 'deal_immutable' using errcode = 'P0001';
  end if;
  -- Who made or read it goes to null when that account is removed (the
  -- foreign keys' set null); nothing else moves.
  if (to_jsonb(new) - array['notified_at', 'acknowledged_at', 'acknowledged_by', 'created_by'])
       is distinct from (to_jsonb(old) - array['notified_at', 'acknowledged_at', 'acknowledged_by', 'created_by'])
     or (new.created_by is distinct from old.created_by and new.created_by is not null)
     or (old.notified_at is not null and new.notified_at is distinct from old.notified_at)
     or (old.acknowledged_at is not null and new.acknowledged_at is distinct from old.acknowledged_at)
     or (old.acknowledged_by is not null and new.acknowledged_by is distinct from old.acknowledged_by
         and new.acknowledged_by is not null) then
    raise exception 'deal_immutable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.school_deals_append_only() from public;
grant execute on function private.school_deals_append_only() to service_role;

comment on function private.school_deals_append_only() is
  'Trigger: a school''s deals are never changed or removed (only notified and acknowledged, once).';

create or replace trigger school_deals_append_only
  before update or delete on public.school_deals
  for each row execute function private.school_deals_append_only();

-- Paystack hears of every change it shows (owner, 2026-12-11; paystack_sync.sql):
-- a deal set, a bank recorded, replaced, withdrawn or approved, the school
-- renamed, a new owner, the owner's name or email, the school's phone or
-- email. Each marks the school and wakes the payments function after the
-- commit (private.request_paystack_sync; a school with no subaccount is
-- left alone).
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

-- When a bank went live (owner, 2026-12-19): a new live subaccount starts
-- the 30 days it stays, and ends any early change staff allowed.
create or replace trigger school_payment_settings_bank_live_since
  before insert or update of paystack_subaccount_code on public.school_payment_settings
  for each row execute function private.on_bank_live();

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
