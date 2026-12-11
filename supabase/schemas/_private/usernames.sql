-- ===================================================
-- FUNCTIONS: usernames, names and masks (owner, 2026-12-04)
-- ===================================================
-- Every account picks a name, a username and public or private right after
-- sign-up (complete_onboarding). Others see a learner by their username
-- (driverush.ke/<username>); a private learner is masked with asterisks.
-- Their own schools and DriveRush staff always see who they are.
-- Mirrored in app/lib/profile/username.ts (`USERNAME_RULE`,
-- `RESERVED_USERNAMES`, `maskUsername`, `maskName`, `fullNameProblem`):
-- change one, change both (the parity test reads this file).
-- Listed with the private helpers because profiles' CHECK calls the rule.

-- Names a learner may not take: every first part of a DriveRush address
-- (a profile lives at /<username>) and names that pretend to be us.
--
-- Access:  authenticated (the CHECK on profiles runs as the writer)
-- Guard:   public (a constant)
-- Callers: private.valid_username, private.username_problem
create or replace function private.reserved_usernames()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    -- addresses (app/routes.ts; the parity test checks every one is here)
    'about', 'account', 'api', 'auth', 'blogs', 'console', 'courses', 'credits',
    'design', 'guides', 'home', 'learn', 'leaderboard', 'ntsa', 'pass', 'practice',
    'privacy', 'school', 'start', 'theory', 'tools', 'welcome', 'signin', 'signup', 'signout',
    'tiktok',
    -- kept for later pages and for names that pretend to be us
    'admin', 'administrator', 'app', 'assets', 'billing', 'blog', 'board', 'contact',
    'dashboard', 'driverush', 'driverushke', 'driving', 'email', 'explore', 'faq',
    'help', 'invite', 'invites', 'join', 'legal', 'login', 'logout', 'mail', 'moderator',
    'news', 'notifications', 'null', 'offline', 'official', 'owner', 'payments',
    'pricing', 'profile', 'register', 'root', 'schools', 'search', 'security',
    'settings', 'share', 'signs', 'staff', 'static', 'support', 'system', 'team',
    'terms', 'test', 'undefined', 'user', 'users', 'www'
  ]::text[];
$$;

-- What is wrong with a username, or null when it may be taken (whether
-- someone has it is asked of the table): 'invalid' unless it is 3 to 20 of
-- a-z, 0-9 and _ with a letter in it, 'reserved' for the names above.
-- Written in lower case; profiles.username is citext, so "Mark" and "mark"
-- are the same name.
--
-- Access:  authenticated
-- Guard:   public (a pure check of its argument)
-- Callers: private.valid_username, private.username_available,
--          private.complete_onboarding, private.update_my_profile
create or replace function private.username_problem(p_username text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
           when p_username is null or p_username !~ '^[a-z0-9_]{3,20}$' or p_username !~ '[a-z]'
             then 'invalid'
           when p_username = any (private.reserved_usernames()) then 'reserved'
         end;
$$;

-- Whether a username may be on a profile (the CHECK on profiles.username).
--
-- Access:  authenticated (the CHECK on profiles runs as the writer)
-- Guard:   public (a pure check of its argument)
-- Callers: CHECK on profiles.username
create or replace function private.valid_username(p_username text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_username is not null and private.username_problem(p_username) is null;
$$;

-- Whether a name a person writes for themselves is allowed: 2 to 80
-- characters, already trimmed with single spaces, at least one letter, and
-- nothing that reaches a person: no email, no link, no phone number (7
-- digits or more).
--
-- Access:  authenticated
-- Guard:   public (a pure check of its argument)
-- Callers: private.complete_onboarding, private.update_my_profile
create or replace function private.valid_full_name(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name is not null
     and char_length(p_name) between 2 and 80
     and p_name = btrim(p_name)
     and p_name !~ '\s\s'
     and p_name !~ '[[:cntrl:]]'
     and p_name ~ '[[:alpha:]]'
     and p_name !~ '@'
     and p_name !~* '(://|https?:|www\.)'
     and p_name !~* '[[:alnum:]-]\.(com|net|org|ke|co|io|app|me|info|biz|xyz|link|site|online|tv|ly|gg|africa|dev|shop|store)\M'
     and char_length(regexp_replace(p_name, '[^0-9]', '', 'g')) < 7;
$$;

-- A private learner's username as others see it: its first letter and four
-- asterisks, the same length for every name so it gives nothing away
-- ("m****").
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: private.shown_username, private.leaderboard, private.profile_by_username
create or replace function private.mask_username(p_username text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_username is null or p_username = '' then null
              else left(p_username, 1) || '****' end;
$$;

-- A private learner's name as others see it: each of the first and last
-- words as its first letter and three asterisks ("Mark Kamau" is "M*** K***").
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: tests (kept beside mask_username for any page that shows a name)
create or replace function private.mask_name(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  with w as (
    select regexp_split_to_array(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), ' ') as w
  )
  select case
           when w[1] is null or w[1] = '' then null
           when cardinality(w) = 1 then upper(left(w[1], 1)) || '***'
           else upper(left(w[1], 1)) || '*** ' || upper(left(w[cardinality(w)], 1)) || '***'
         end
    from w;
$$;

-- A username as other learners see it: the name itself, or masked when
-- the profile is private; null before onboarding.
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: private.claim_referral, private.my_referrals, private.reward_referral
create or replace function private.shown_username(p_username text, p_is_private boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_username is null then null
              when p_is_private then private.mask_username(p_username)
              else p_username end;
$$;

revoke all on function private.reserved_usernames() from public;
revoke all on function private.username_problem(text) from public;
revoke all on function private.valid_username(text) from public;
revoke all on function private.valid_full_name(text) from public;
revoke all on function private.mask_username(text) from public;
revoke all on function private.mask_name(text) from public;
revoke all on function private.shown_username(text, boolean) from public;
grant execute on function private.reserved_usernames() to service_role;
grant execute on function private.username_problem(text) to service_role;
grant execute on function private.valid_username(text) to service_role;
grant execute on function private.valid_full_name(text) to service_role;
grant execute on function private.mask_username(text) to service_role;
grant execute on function private.mask_name(text) to service_role;
grant execute on function private.shown_username(text, boolean) to service_role;

comment on function private.reserved_usernames() is
  'Usernames nobody may take: every first part of a DriveRush address and names that pretend to be us.';
comment on function private.username_problem(text) is
  'What is wrong with a username (invalid, reserved), or null when it may be taken.';
comment on function private.valid_username(text) is
  'Whether a username may be on a profile: 3 to 20 of a-z, 0-9 and _, a letter, not reserved.';
comment on function private.valid_full_name(text) is
  'Whether a name a person writes is allowed: 2 to 80 characters, trimmed, a letter, no email, link or phone.';
comment on function private.mask_username(text) is
  'A private learner''s username as others see it: the first letter and four asterisks.';
comment on function private.mask_name(text) is
  'A private learner''s name as others see it: "M*** K***".';
comment on function private.shown_username(text, boolean) is
  'A username as other learners see it: itself, or masked when the profile is private.';
