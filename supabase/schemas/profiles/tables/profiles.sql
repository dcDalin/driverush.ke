-- ===================================================
-- TABLE: public.profiles
-- ===================================================
-- One row per account, created by handle_new_user when Supabase Auth adds
-- the user. email mirrors auth.users.email (kept in sync by a trigger) so
-- schools and staff can see who a learner is without reading auth.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email extensions.citext,
  full_name text check (full_name is null or char_length(full_name) between 1 and 120),
  avatar_url text check (
    avatar_url is null or (char_length(avatar_url) <= 2048 and avatar_url ~ '^https://[^\s]+$')
  ),
  -- Who others see (owner, 2026-12-04): every account picks a username and
  -- public or private right after sign-up (complete_onboarding), and
  -- changes them in its settings (update_my_profile); no client writes
  -- these columns. The rule is private.valid_username (3 to 20 of a-z, 0-9
  -- and _, a letter, not reserved); citext, so case does not make a second
  -- name. Null until onboarded.
  username extensions.citext unique check (username is null or private.valid_username(username::text)),
  -- A private learner is shown masked ("m****", a lock) to other learners;
  -- their own schools and DriveRush staff always see who they are.
  is_private boolean not null default false,
  -- When the person finished onboarding (name, username, public or
  -- private). Every product page waits for it (app/lib/auth/gate.server.ts).
  onboarded_at timestamptz,
  username_changed_at timestamptz,
  -- The code of the learner's invite link, driverush.ke/i/<code> (owner,
  -- 2026-12-03): 8 characters, no look-alikes (private.new_invite_code).
  invite_code text not null default private.new_invite_code() unique
    check (invite_code ~ '^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$'),
  -- Who invited this account, recorded once by claim_referral within 24
  -- hours of sign-up, never the account itself and never changed after
  -- (trigger private.profiles_referral_guard). Null when their inviter's
  -- account is removed.
  referred_by uuid references auth.users (id) on delete set null,
  referred_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (referred_by is null or referred_by <> id),
  check ((referred_by is null) or (referred_at is not null)),
  check (onboarded_at is null or (username is not null and full_name is not null))
);

create index profiles_email_idx on public.profiles (email);
-- The console's learner search (ilike on the email or the name).
create index profiles_email_trgm_idx on public.profiles using gin ((email::text) extensions.gin_trgm_ops);
create index profiles_full_name_trgm_idx on public.profiles using gin (full_name extensions.gin_trgm_ops);
-- The inviter's friends (my_referrals), and the foreign key.
create index profiles_referred_by_idx on public.profiles (referred_by);
-- The day-after-sign-up follow-up (private.notify_follow_ups) reads one day.
create index profiles_onboarded_at_idx on public.profiles (onboarded_at) where onboarded_at is not null;

comment on table public.profiles is
  'One row per account. email mirrors auth.users; the name, username and public or private are set at onboarding (complete_onboarding) and in settings (update_my_profile). invite_code and referred_by are the learner invites (claim_referral).';
