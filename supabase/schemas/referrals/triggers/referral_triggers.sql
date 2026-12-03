-- ===================================================
-- TRIGGERS: learner invites (owner, 2026-12-03)
-- ===================================================

-- Who invited an account is set once and never changed: from null to an
-- inviter (claim_referral; the seed), never to the account itself, and back
-- to null only when the inviter's account is removed (the foreign key's
-- set null). An invite code is never changed either.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on profiles
create or replace function private.profiles_referral_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.invite_code is distinct from old.invite_code then
    raise exception 'invite_code_immutable' using errcode = 'P0001';
  end if;
  if new.referred_by is distinct from old.referred_by then
    if old.referred_by is not null
       and not (new.referred_by is null
                and not exists (select 1 from auth.users as u where u.id = old.referred_by)) then
      raise exception 'invite_already' using errcode = 'P0001';
    end if;
    if new.referred_by = new.id then
      raise exception 'invite_self' using errcode = 'P0001';
    end if;
  end if;
  if new.referred_at is distinct from old.referred_at and old.referred_at is not null then
    raise exception 'invite_already' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.profiles_referral_guard() from public;
grant execute on function private.profiles_referral_guard() to service_role;

comment on function private.profiles_referral_guard() is
  'Trigger: who invited an account is set once (never the account itself) and its invite code never changes.';

create or replace trigger profiles_referral_guard
  before update of invite_code, referred_by, referred_at on public.profiles
  for each row execute function private.profiles_referral_guard();

-- A referral reward is append-only: only reversed_at and its reason are
-- ever filled in, once (reverse_referral); the friend, payment and pass go
-- to null only with what they point at (the foreign keys' set null). Rows
-- go only with the inviter's account.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on referral_rewards
create or replace function private.referral_rewards_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from auth.users as u where u.id = old.inviter_id) then
      return old;
    end if;
    raise exception 'reward_immutable' using errcode = 'P0001';
  end if;
  if (to_jsonb(new) - array['reversed_at', 'reason', 'friend_id', 'payment_id', 'subscription_id'])
       is distinct from (to_jsonb(old) - array['reversed_at', 'reason', 'friend_id', 'payment_id', 'subscription_id'])
     or (new.friend_id is distinct from old.friend_id and new.friend_id is not null)
     or (new.payment_id is distinct from old.payment_id and new.payment_id is not null)
     or (new.subscription_id is distinct from old.subscription_id and new.subscription_id is not null)
     or (old.reversed_at is not null
         and (new.reversed_at is distinct from old.reversed_at or new.reason is distinct from old.reason)) then
    raise exception 'reward_immutable' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.referral_rewards_append_only() from public;
grant execute on function private.referral_rewards_append_only() to service_role;

comment on function private.referral_rewards_append_only() is
  'Trigger: a referral reward is never changed or removed (only reversed, once).';

create or replace trigger referral_rewards_append_only
  before update or delete on public.referral_rewards
  for each row execute function private.referral_rewards_append_only();
