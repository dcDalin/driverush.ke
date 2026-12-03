-- ===================================================
-- FUNCTIONS: learner invite codes and the referral rules (owner, 2026-12-03)
-- ===================================================
-- Every account has a short code for its invite link (driverush.ke/i/<code>):
-- 8 characters from an alphabet with nothing that reads like something else
-- (no 0/O, 1/I/L). Mirrored by INVITE_ALPHABET and the constants in
-- app/lib/invites/code.ts (the unit and db tests check both). Listed with
-- the private helpers because profiles' default calls the code maker.

-- The alphabet of invite codes: digits 2 to 9 and the capitals without I,
-- L and O (31 characters).
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: private.new_invite_code, the CHECK on profiles.invite_code (tests)
create or replace function private.invite_code_alphabet()
returns text
language sql
immutable
set search_path = ''
as $$
  select '23456789ABCDEFGHJKMNPQRSTUVWXYZ'::text;
$$;

-- A new invite code no profile has: 8 characters drawn from the alphabet
-- with pgcrypto's random bytes, drawn again on the rare clash.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the default of profiles.invite_code (handle_new_user)
create or replace function private.new_invite_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := private.invite_code_alphabet();
  v_bytes bytea;
  v_code text;
begin
  loop
    v_bytes := extensions.gen_random_bytes(8);
    v_code := '';
    for i in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 31) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.profiles as p where p.invite_code = v_code);
  end loop;
  return v_code;
end;
$$;

-- How long after an account is made a friend's invite may still be
-- recorded on it (owner, 2026-12-03: only a new account counts as invited).
-- Mirrored by CLAIM_HOURS in app/lib/invites/code.ts.
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: private.claim_referral
create or replace function private.referral_claim_window()
returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '24 hours';
$$;

-- The days an inviter earns when a friend they invited buys a pass (owner,
-- 2026-12-03: "the inviter gets 7 free days"). Mirrored by REWARD_DAYS in
-- app/lib/invites/code.ts.
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: private.reward_referral
create or replace function private.referral_reward_days()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 7;
$$;

revoke all on function private.invite_code_alphabet() from public;
revoke all on function private.new_invite_code() from public;
revoke all on function private.referral_claim_window() from public;
revoke all on function private.referral_reward_days() from public;
grant execute on function private.invite_code_alphabet() to service_role;
grant execute on function private.new_invite_code() to service_role;
grant execute on function private.referral_claim_window() to service_role;
grant execute on function private.referral_reward_days() to service_role;

comment on function private.invite_code_alphabet() is
  'The invite codes'' alphabet: 2-9 and A-Z without I, L and O (31 characters).';
comment on function private.new_invite_code() is
  'A new 8-character invite code no profile has (profiles.invite_code''s default).';
comment on function private.referral_claim_window() is
  'How long after sign-up a friend''s invite may still be recorded on an account (24 hours).';
comment on function private.referral_reward_days() is
  'The free days an inviter earns when an invited friend buys a pass (7).';
