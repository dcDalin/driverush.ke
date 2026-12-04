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
  -- The name the leaderboards show (owner, 2026-12-03): null shows the
  -- first name and the surname's initial ("Mark K.", private.short_name).
  -- Set only through set_my_leaderboard_settings; the rule is
  -- private.valid_display_name (2 to 40 characters, no email, link or phone).
  display_name text check (display_name is null or private.valid_display_name(display_name)),
  -- On the leaderboards unless the learner hides themselves.
  leaderboard_visible boolean not null default true,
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
  check ((referred_by is null) or (referred_at is not null))
);

create index profiles_email_idx on public.profiles (email);
-- The inviter's friends (my_referrals), and the foreign key.
create index profiles_referred_by_idx on public.profiles (referred_by);

comment on table public.profiles is
  'One row per account. email mirrors auth.users; learners edit full_name and avatar_url, and their leaderboard name and visibility through set_my_leaderboard_settings. invite_code and referred_by are the learner invites (claim_referral).';
