-- ===================================================
-- FUNCTIONS: a learner's profile (owner, 2026-12-04)
-- ===================================================
-- Accounts are required. Right after sign-up a person picks their name, a
-- username and public or private (complete_onboarding); every product page
-- waits for it. They change any of the three in their settings
-- (update_my_profile). Others see them at /<username> (profile_by_username):
-- in full when public, as a lock and a masked username when private,
-- except to the schools they are a current student of and DriveRush staff,
-- who always see who they are (private.can_see_learner).
-- The rules: _private/usernames.sql. The guide: docs/accounts.md.

-- Whether the caller may see this learner in full however private they
-- are: themselves, DriveRush staff, or an owner or admin of a school the
-- learner is a current student of (an active link, its pass running or
-- ended less than 30 days ago).
--
-- Access:  service_role
-- Guard:   none (answers for the caller; called by owner-rights functions)
-- Callers: private.profile_by_username
create or replace function private.can_see_learner(p_user uuid, p_now timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (
    p_user = auth.uid()
    or private.is_staff()
    or exists (select 1 from public.school_student_links as l
                where l.user_id = p_user and l.status = 'active'
                  and l.school_id in (select private.my_school_ids())
                  and private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now))
  );
$$;

-- The signed-in person's own profile, as the gate, the account menu and the
-- settings read it. No row for a caller without a profile.
--
-- Access:  authenticated (the person)
-- Guard:   self (answers for auth.uid())
-- Callers: app/lib/auth/gate.server.ts (every product page), /welcome,
--          /account/settings
create or replace function private.my_profile()
returns table (id uuid, email text, full_name text, username text, is_private boolean,
               avatar_url text, onboarded_at timestamptz, username_changed_at timestamptz,
               created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select p.id, p.email::text, p.full_name, p.username::text, p.is_private, p.avatar_url,
           p.onboarded_at, p.username_changed_at, p.created_at
      from public.profiles as p
     where p.id = auth.uid();
end;
$$;

-- Access:  authenticated (the person)
-- Guard:   self (the private body answers for auth.uid())
-- Callers: as private.my_profile
create or replace function public.my_profile()
returns table (id uuid, email text, full_name text, username text, is_private boolean,
               avatar_url text, onboarded_at timestamptz, username_changed_at timestamptz,
               created_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_profile();
$$;

-- Whether the signed-in person may take a username: 'ok' (free, or already
-- theirs), 'taken', 'invalid' or 'reserved'. Case does not matter.
--
-- Access:  authenticated (the person)
-- Guard:   signed in (says only whether a name is free)
-- Callers: /api/username-available (onboarding and settings, as they type)
create or replace function private.username_available(p_username text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_name text := lower(btrim(coalesce(p_username, '')));
  v_problem text;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_problem := private.username_problem(v_name);
  if v_problem is not null then
    return v_problem;
  end if;
  if exists (select 1 from public.profiles as p
              where p.username = v_name::extensions.citext and p.id <> auth.uid()) then
    return 'taken';
  end if;
  return 'ok';
end;
$$;

-- Access:  authenticated (the person)
-- Guard:   signed in (the private body says only whether a name is free)
-- Callers: as private.username_available
create or replace function public.username_available(p_username text)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select private.username_available(p_username);
$$;

-- Changes the signed-in person's name, username and public or private. A
-- null argument leaves that one as it is. A name is trimmed with single
-- spaces and must pass private.valid_full_name (`invalid_name`); a
-- username is lower-cased and must pass the rule (`invalid_username`,
-- `reserved_username`) and be free (`username_taken`). A new username frees
-- the old one at once. Used by onboarding (with p_onboard) and settings.
--
-- Access:  service_role
-- Guard:   self (changes auth.uid()'s own profile only)
-- Callers: private.complete_onboarding, private.update_my_profile
create or replace function private.write_my_profile(
  p_full_name text, p_username text, p_is_private boolean, p_onboard boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(regexp_replace(p_full_name, '\s+', ' ', 'g'));
  v_username text := lower(btrim(p_username));
  v_problem text;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_full_name is not null and not private.valid_full_name(v_name) then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  if p_username is not null then
    v_problem := private.username_problem(v_username);
    if v_problem is not null then
      raise exception '%', v_problem || '_username' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.profiles as p
                where p.username = v_username::extensions.citext and p.id <> v_uid) then
      raise exception 'username_taken' using errcode = 'P0001';
    end if;
  end if;

  update public.profiles as p
     set full_name = coalesce(v_name, p.full_name),
         username = coalesce(v_username::extensions.citext, p.username),
         username_changed_at = case when v_username is not null
                                     and v_username::extensions.citext is distinct from p.username
                                    then now() else p.username_changed_at end,
         is_private = coalesce(p_is_private, p.is_private),
         onboarded_at = case when p_onboard then coalesce(p.onboarded_at, now()) else p.onboarded_at end
   where p.id = v_uid;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
exception
  when unique_violation then
    -- Two people took the same name at the same moment.
    raise exception 'username_taken' using errcode = 'P0001';
end;
$$;

-- Onboarding (owner, 2026-12-04): the signed-in person's name, username and
-- public or private, all three needed, once. `already_onboarded` after;
-- settings change them from then on.
--
-- Access:  authenticated (the person)
-- Guard:   self (changes auth.uid()'s own profile only)
-- Callers: /welcome
create or replace function private.complete_onboarding(
  p_full_name text, p_username text, p_is_private boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles as p
              where p.id = auth.uid() and p.onboarded_at is not null) then
    raise exception 'already_onboarded' using errcode = 'P0001';
  end if;
  if p_full_name is null or p_username is null or p_is_private is null then
    raise exception 'missing_field' using errcode = 'P0001';
  end if;
  perform private.write_my_profile(p_full_name, p_username, p_is_private, true);
  -- The welcome, once (owner, 2026-12-08). Someone a school's team is
  -- waiting for gets the team's welcome when they accept instead.
  if not exists (select 1 from public.school_member_invites as i
                  where i.email = private.my_confirmed_email() and i.status = 'pending'
                    and i.expires_at > now()) then
    perform private.queue_email('welcome_learner',
      (select u.email::text from auth.users as u where u.id = auth.uid()),
      (select jsonb_build_object('userId', p.id, 'fullName', nullif(btrim(p.full_name), ''),
                                 'username', p.username::text, 'inviteCode', p.invite_code)
         from public.profiles as p where p.id = auth.uid()),
      null, 'welcome-learner/' || auth.uid());
  end if;
end;
$$;

-- Access:  authenticated (the person)
-- Guard:   self (the private body changes auth.uid()'s own profile only)
-- Callers: /welcome
create or replace function public.complete_onboarding(
  p_full_name text, p_username text, p_is_private boolean
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.complete_onboarding(p_full_name, p_username, p_is_private);
$$;

-- Settings: changes the signed-in person's name, username or public or
-- private (null leaves one as it is). Only once onboarded (`not_onboarded`).
--
-- Access:  authenticated (the person)
-- Guard:   self (changes auth.uid()'s own profile only)
-- Callers: /account/settings
create or replace function private.update_my_profile(
  p_full_name text default null, p_username text default null, p_is_private boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles as p
                  where p.id = auth.uid() and p.onboarded_at is not null) then
    raise exception 'not_onboarded' using errcode = 'P0001';
  end if;
  perform private.write_my_profile(p_full_name, p_username, p_is_private, false);
end;
$$;

-- Access:  authenticated (the person)
-- Guard:   self (the private body changes auth.uid()'s own profile only)
-- Callers: /account/settings
create or replace function public.update_my_profile(
  p_full_name text default null, p_username text default null, p_is_private boolean default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.update_my_profile(p_full_name, p_username, p_is_private);
$$;

-- A learner's profile page (/<username>), for a signed-in caller. No row
-- when nobody has the username (or they have not finished onboarding).
-- `visible` says whether the card is filled in: a public profile, or one the
-- caller may see in full (private.can_see_learner). A private profile seen
-- by anyone else is only its masked username and `is_private`.
-- Points and ranks are the everyone board's (board and theory together).
-- Practice (owner, 2026-12-13): minutes on the sign trainers and the theory
-- drill, signs graded and drill questions answered (the own track).
--
-- Access:  authenticated
-- Guard:   signed in (a private profile private.can_see_learner)
-- Callers: /:username
create or replace function private.profile_by_username(p_username text)
returns table (username text, is_private boolean, visible boolean, is_me boolean,
               full_name text, avatar_url text, member_since timestamptz,
               points integer, week_points integer, rank integer, week_rank integer,
               school_name text, practice_minutes integer, signs_graded integer,
               drill_answered integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_p public.profiles;
  v_visible boolean;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_p from public.profiles as p
   where p.username = lower(btrim(coalesce(p_username, '')))::extensions.citext
     and p.onboarded_at is not null;
  if v_p.id is null then
    return;
  end if;
  v_visible := not v_p.is_private or private.can_see_learner(v_p.id);
  if not v_visible then
    return query select private.mask_username(v_p.username::text), true, false, false,
                        null::text, null::text, null::timestamptz, null::integer, null::integer,
                        null::integer, null::integer, null::text, null::integer, null::integer,
                        null::integer;
    return;
  end if;
  return query
    select v_p.username::text, v_p.is_private, true, v_p.id = auth.uid(),
           v_p.full_name, v_p.avatar_url, v_p.created_at,
           coalesce((select lp.total_points from public.learner_points as lp where lp.user_id = v_p.id), 0),
           coalesce((select w.total_gain from public.learner_points_week as w
                      where w.user_id = v_p.id and w.week_start = private.points_week(now())), 0),
           (select st.rank from private.leaderboard_standing(v_p.id, 'all', 'all') as st),
           (select st.rank from private.leaderboard_standing(v_p.id, 'all', 'week') as st),
           (select x.school_name from private.leaderboard_school(v_p.id) as x),
           coalesce((select lp.practice_points from public.learner_points as lp where lp.user_id = v_p.id), 0),
           coalesce(os.signs_graded, 0), coalesce(os.drill_answered, 0)
      from (select 1) as one
      left join public.learner_tracks as t on t.user_id = v_p.id and t.school_id is null
      left join public.learner_track_summary as os on os.track_id = t.id;
end;
$$;

-- Access:  authenticated
-- Guard:   signed in (the private body masks a private profile)
-- Callers: /:username
create or replace function public.profile_by_username(p_username text)
returns table (username text, is_private boolean, visible boolean, is_me boolean,
               full_name text, avatar_url text, member_since timestamptz,
               points integer, week_points integer, rank integer, week_rank integer,
               school_name text, practice_minutes integer, signs_graded integer,
               drill_answered integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.profile_by_username(p_username);
$$;

revoke all on function private.can_see_learner(uuid, timestamptz) from public;
revoke all on function private.my_profile() from public;
revoke all on function public.my_profile() from public;
revoke all on function private.username_available(text) from public;
revoke all on function public.username_available(text) from public;
revoke all on function private.write_my_profile(text, text, boolean, boolean) from public;
revoke all on function private.complete_onboarding(text, text, boolean) from public;
revoke all on function public.complete_onboarding(text, text, boolean) from public;
revoke all on function private.update_my_profile(text, text, boolean) from public;
revoke all on function public.update_my_profile(text, text, boolean) from public;
revoke all on function private.profile_by_username(text) from public;
revoke all on function public.profile_by_username(text) from public;
grant execute on function private.can_see_learner(uuid, timestamptz) to service_role;
grant execute on function private.my_profile() to service_role;
grant execute on function public.my_profile() to service_role;
grant execute on function private.username_available(text) to service_role;
grant execute on function public.username_available(text) to service_role;
grant execute on function private.write_my_profile(text, text, boolean, boolean) to service_role;
grant execute on function private.complete_onboarding(text, text, boolean) to service_role;
grant execute on function public.complete_onboarding(text, text, boolean) to service_role;
grant execute on function private.update_my_profile(text, text, boolean) to service_role;
grant execute on function public.update_my_profile(text, text, boolean) to service_role;
grant execute on function private.profile_by_username(text) to service_role;
grant execute on function public.profile_by_username(text) to service_role;

comment on function private.can_see_learner(uuid, timestamptz) is
  'Whether the caller may see a learner in full however private: themselves, staff, a current school''s owner or admins.';
comment on function private.my_profile() is
  'The signed-in person''s own profile: name, username, public or private, onboarded.';
comment on function public.my_profile() is
  'The signed-in person''s own profile: name, username, public or private, onboarded.';
comment on function private.username_available(text) is
  'Whether the signed-in person may take a username: ok, taken, invalid or reserved.';
comment on function public.username_available(text) is
  'Whether the signed-in person may take a username: ok, taken, invalid or reserved.';
comment on function private.write_my_profile(text, text, boolean, boolean) is
  'Writes the signed-in person''s name, username and privacy, checking every rule (onboarding and settings).';
comment on function private.complete_onboarding(text, text, boolean) is
  'Onboarding, once: the signed-in person''s name, username and public or private.';
comment on function public.complete_onboarding(text, text, boolean) is
  'Onboarding, once: the signed-in person''s name, username and public or private.';
comment on function private.update_my_profile(text, text, boolean) is
  'Settings: changes the signed-in person''s name, username or public or private (null leaves one).';
comment on function public.update_my_profile(text, text, boolean) is
  'Settings: changes the signed-in person''s name, username or public or private (null leaves one).';
comment on function private.profile_by_username(text) is
  'A learner''s profile page: in full when public or the caller may see them, else a lock and a masked username.';
comment on function public.profile_by_username(text) is
  'A learner''s profile page: in full when public or the caller may see them, else a lock and a masked username.';
