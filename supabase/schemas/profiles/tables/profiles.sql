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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_email_idx on public.profiles (email);

comment on table public.profiles is
  'One row per account. email mirrors auth.users; learners edit full_name and avatar_url, and their leaderboard name and visibility through set_my_leaderboard_settings.';
