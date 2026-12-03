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
