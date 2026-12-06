-- Baseline: every file in supabase/schemas, in config.toml schema_paths order.
-- Rebuilt by `npm run db:baseline` while no hosted database exists; after
-- the first hosted push, never edit it: every change gets its own migration.

-- ── supabase/schemas/_private/extensions.sql
-- ===================================================
-- EXTENSIONS
-- ===================================================
-- citext: case-insensitive email columns, so a school adding
-- "Wanjiru@Mail.com" matches the learner who signed up as "wanjiru@mail.com".
create extension if not exists citext with schema extensions;

-- Notifications by email (owner, 2026-11-30): a queue the Edge Function
-- sends from (pgmq, its own schema), the minute and daily jobs (pg_cron,
-- its own schema) and the job's call to the function (pg_net, in
-- extensions, never public).
create extension if not exists pgmq;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Search (owner, 2026-12-06): staff and school lists search names and
-- emails with ilike '%term%'; trigram indexes answer that without reading
-- every row.
create extension if not exists pg_trgm with schema extensions;

-- ── supabase/schemas/_private/private_schema.sql
-- ===================================================
-- SCHEMA: private
-- ===================================================
-- Every owner-rights (SECURITY DEFINER) function a client can reach lives
-- here. The Data API serves only the schemas in supabase/config.toml
-- [api] schemas, and private is not one of them, so nothing here has a
-- /rest/v1/rpc route. A client reaches a private function only through:
--
--   * the SECURITY INVOKER wrapper of the same name in public, which is
--     the function's Data API name and adds no rights of its own;
--   * a row level security policy that calls it (is_staff, can_see_branch).
--
-- Supabase's rule: a security definer function never lives in an exposed
-- schema (splinter lints 0028 and 0029). security_function_access enforces
-- it. Who may execute each function: supabase/schemas/_grants/function_privileges.sql.
create schema if not exists private;

comment on schema private is
  'Owner-rights functions clients reach only through public wrappers and policies. Not exposed by the Data API.';

-- ── supabase/schemas/_private/local_stack.sql
-- ===================================================
-- FUNCTION: private.is_local_stack
-- ===================================================
-- Whether this database is a Supabase CLI stack (local or CI). Their JWT
-- secret is the CLI's published default, which a hosted project never has,
-- and an unset secret reads as hosted, so it fails closed. The demo seed asks
-- it, so a production database never gets demo schools or learners, even
-- from `supabase db push --include-seed`.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the local seed (supabase/seeds/local_demo.sql)
create or replace function private.is_local_stack()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('app.settings.jwt_secret', true), '')
       = 'super-secret-jwt-token-with-at-least-32-characters-long';
$$;

revoke all on function private.is_local_stack() from public;
grant execute on function private.is_local_stack() to service_role;

comment on function private.is_local_stack() is
  'Whether this is a Supabase CLI stack (local, CI): its JWT secret is the CLI default. Unset reads as hosted.';

-- ── supabase/schemas/_private/signed_in_for_staff.sql
-- ===================================================
-- FUNCTION: private.signed_in_for_staff
-- ===================================================
-- Whether the caller's session signed in a way a DriveRush su or admin role
-- counts on: a password, or Google (owner, 2026-11-28: Google proves the
-- account at least as well as a password), and then the code from their
-- authenticator app (owner, 2026-12-06: two-step sign-in for staff; the
-- session's `aal` is aal2). An emailed one-time code, which is also what a
-- password reset signs in with, plays as a plain learner, as does a
-- password or Google session before its second step.
-- Reads the token's `amr`, which Supabase Auth keeps through a refresh;
-- `oauth` is any OAuth provider, and Google is the only one turned on
-- (config.toml). custom_access_token_hook applies the same rule to the
-- `user_role` claim.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.has_platform_role
create or replace function private.signed_in_for_staff()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
      from jsonb_array_elements(
             case when jsonb_typeof(auth.jwt() -> 'amr') = 'array'
                  then auth.jwt() -> 'amr'
                  else '[]'::jsonb
             end
           ) as m
     where m ->> 'method' in ('password', 'oauth')
  )
  and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

revoke all on function private.signed_in_for_staff() from public;
grant execute on function private.signed_in_for_staff() to service_role;

comment on function private.signed_in_for_staff() is
  'Whether the caller''s session signed in with a password or Google, then a second step (aal2). A DriveRush console role counts only on such a session.';

-- ── supabase/schemas/_private/set_updated_at.sql
-- ===================================================
-- FUNCTION: private.set_updated_at
-- ===================================================
-- Stamps updated_at on every update of a table that has the column.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on profiles, schools, school_branches, learner_subscriptions, school_subscriptions, learner_progress
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public;
grant execute on function private.set_updated_at() to service_role;

comment on function private.set_updated_at() is
  'Trigger: stamps updated_at with now() on update.';

-- ── supabase/schemas/_private/media_checks.sql
-- ===================================================
-- FUNCTIONS: CHECKs for school media and branch hours
-- ===================================================
-- Files in the school-media bucket are named by content:
--   <school_id>/<kind>/<sha256, 16 hex>.<webp|png|jpg>
-- so a path never changes meaning, can be cached for a year, and only ever
-- points into its own school's folder. A reference to one is
-- { "path": ..., "width": n, "height": n }.

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: CHECK on school_profiles, school_liveries; private.valid_media_ref
create or replace function private.valid_media_path(p_path text, p_school_id uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is not null
     and p_path ~ '^[0-9a-f-]{36}/(logo|livery)/[0-9a-f]{16}\.(webp|png|jpg)$'
     and split_part(p_path, '/', 1) = p_school_id::text;
$$;

-- A livery file in some school's folder: the only files DriveRush staff
-- write to the bucket from the browser (logos go through the server).
--
-- Access:  authenticated (evaluated as the caller inside storage policies)
-- Guard:   public (a pure check of its argument; reads no table)
-- Callers: storage policies on school-media (staff upload, replace, delete)
create or replace function private.is_livery_path(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name is not null
     and p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/livery/[0-9a-f]{16}\.(webp|png|jpg)$';
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: CHECK on school_profiles, school_liveries
create or replace function private.valid_media_ref(p_ref jsonb, p_school_id uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_ref) = 'object'
     and private.valid_media_path(p_ref ->> 'path', p_school_id)
     and jsonb_typeof(p_ref -> 'width') = 'number'
     and jsonb_typeof(p_ref -> 'height') = 'number'
     and (p_ref ->> 'width')::numeric between 1 and 8192
     and (p_ref ->> 'height')::numeric between 1 and 8192;
$$;

-- Every value of an object is a media path of this school (paint, banner,
-- posters, thumbs: { "<name>": "<path>" } or { "<name>": { "hi": path, "lo": path } }).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: CHECK on school_liveries
create or replace function private.valid_media_paths(p_value jsonb, p_school_id uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case jsonb_typeof(p_value)
    when 'string' then private.valid_media_path(p_value #>> '{}', p_school_id)
    when 'object' then not exists (
      select 1 from jsonb_each(p_value) as e
       where e.key !~ '^[a-z0-9_]{1,24}$'
          or not private.valid_media_paths(e.value, p_school_id)
    )
    else false
  end;
$$;

-- { "mon".."sun": {"open": "HH:MM", "close": "HH:MM"} or null }, open before close.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: CHECK on school_branches
create or replace function private.valid_branch_hours(p_hours jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_hours) = 'object'
     and not exists (
       select 1 from jsonb_each(p_hours) as d
        where d.key not in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')
           or not (
             jsonb_typeof(d.value) = 'null'
             or (jsonb_typeof(d.value) = 'object'
                 and coalesce(d.value ->> 'open', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                 and coalesce(d.value ->> 'close', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                 and d.value ->> 'open' < d.value ->> 'close')
           )
     );
$$;

-- A colour as the app writes it: #rrggbb.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: CHECK on school_profiles, school_liveries
create or replace function private.valid_hex_colour(p_value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value ~ '^#[0-9a-f]{6}$';
$$;

-- { "<car>": { "hi": path, "lo": path } } for at least one car.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: CHECK on school_liveries
create or replace function private.valid_paint(p_paint jsonb, p_school_id uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select private.valid_media_paths(p_paint, p_school_id)
     and exists (select 1 from jsonb_each(p_paint))
     and not exists (
       select 1 from jsonb_each(p_paint) as p
        where jsonb_typeof(p.value) <> 'object' or not (p.value ? 'hi' and p.value ? 'lo')
     );
$$;

-- { "facebook" | "instagram" | "tiktok" | "x" | "youtube": "https://..." }
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: CHECK on school_profiles
create or replace function private.valid_socials(p_socials jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_socials) = 'object'
     and not exists (
       select 1 from jsonb_each(p_socials) as s
        where s.key not in ('facebook', 'instagram', 'tiktok', 'x', 'youtube')
           or jsonb_typeof(s.value) <> 'string'
           or s.value #>> '{}' !~ '^https://[^\s/?#]+\.[^\s]+$'
     );
$$;

revoke all on function private.valid_media_path(text, uuid) from public;
revoke all on function private.is_livery_path(text) from public;
revoke all on function private.valid_media_ref(jsonb, uuid) from public;
revoke all on function private.valid_media_paths(jsonb, uuid) from public;
revoke all on function private.valid_branch_hours(jsonb) from public;
revoke all on function private.valid_hex_colour(text) from public;
revoke all on function private.valid_paint(jsonb, uuid) from public;
revoke all on function private.valid_socials(jsonb) from public;
grant execute on function private.valid_media_path(text, uuid) to service_role;
grant execute on function private.is_livery_path(text) to service_role;
grant execute on function private.valid_media_ref(jsonb, uuid) to service_role;
grant execute on function private.valid_media_paths(jsonb, uuid) to service_role;
grant execute on function private.valid_branch_hours(jsonb) to service_role;
grant execute on function private.valid_hex_colour(text) to service_role;
grant execute on function private.valid_paint(jsonb, uuid) to service_role;
grant execute on function private.valid_socials(jsonb) to service_role;

comment on function private.valid_media_path(text, uuid) is
  'CHECK: a school-media path <school_id>/<logo|livery>/<16 hex>.<webp|png|jpg> in this school''s folder.';
comment on function private.is_livery_path(text) is
  'Storage policy: a livery file <school_id>/livery/<16 hex>.<webp|png|jpg> (the only files staff write from the browser).';
comment on function private.valid_media_ref(jsonb, uuid) is
  'CHECK: { path, width, height } pointing at this school''s media.';
comment on function private.valid_media_paths(jsonb, uuid) is
  'CHECK: a path, or an object whose values are paths (nested), all in this school''s folder.';
comment on function private.valid_branch_hours(jsonb) is
  'CHECK: opening hours per weekday, HH:MM open before close, or null for closed.';
comment on function private.valid_hex_colour(text) is
  'CHECK: a #rrggbb colour (lower case).';
comment on function private.valid_paint(jsonb, uuid) is
  'CHECK: car wraps { <car>: { hi, lo } } in this school''s media, at least one car.';
comment on function private.valid_socials(jsonb) is
  'CHECK: social links by network (facebook, instagram, tiktok, x, youtube), https only.';

-- ── supabase/schemas/_private/limits.sql
-- ===================================================
-- FUNCTIONS: limits against spam and cost (the pen test, 2026-11-28)
-- ===================================================
-- Each new student invite is an email to any address and each checkout a
-- Paystack call, so they are capped per day or per hour. The days are
-- Nairobi's.

-- The start of the Nairobi day a moment falls in.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_add_student, private.start_pass_checkout
create or replace function private.nairobi_day_start(p_at timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select date_trunc('day', p_at at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi';
$$;

-- How long an invite stays open after it was last sent (owner, 2026-12-01:
-- "a few days"): a student's invite to join a school and an owner's or
-- admin's invite onto its team alike. Sending again renews it. Mirrored by
-- INVITE_DAYS in app/lib/school/invites.ts (parity test).
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: the invite tables' defaults, school_add_student,
--          school_add_admin, the resends, the hand-over
create or replace function private.invite_lifetime()
returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '7 days';
$$;

-- How many new students one school may invite in a Nairobi day.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_add_student, public.student_invite_daily_cap
create or replace function private.student_invite_daily_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 500;
$$;

-- How many checkouts one learner may start in an hour.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.start_pass_checkout
create or replace function private.checkout_hourly_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 10;
$$;

-- The numbers progress tracking runs on (owner, 2026-11-30), in one place;
-- `app/lib/progress/limits.ts` says the same to the app (a test keeps them
-- equal):
--   event_batch        events one call may send
--   event_batch_bytes  the largest batch, in bytes
--   event_hourly       events one learner may send in an hour
--   event_max_age      how old an event may be when it arrives (a pass's 60 days)
--   event_keep         how long raw events are kept (totals are kept for good)
--   day_seconds        the most practice counted in one day (8 hours)
--   ready_readiness    board readiness that counts as ready for the test
--   mock_pass_clean    tasks driven clean, of 5, that pass a mock test
--   inactive_days      days without practice before a learner is inactive
--   stuck_attempts     failed tries at the next driving task that mean stuck
--   stuck_days         active days on the same next level that mean stuck
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: progress functions (ingest, derive, reads)
create or replace function private.progress_limits()
returns table (
  event_batch integer,
  event_batch_bytes integer,
  event_hourly integer,
  event_max_age interval,
  event_keep interval,
  day_seconds integer,
  ready_readiness integer,
  mock_pass_clean integer,
  inactive_days integer,
  stuck_attempts integer,
  stuck_days integer
)
language sql
immutable
set search_path = ''
as $$
  select 200, 262144, 3000, interval '60 days', interval '180 days', 28800, 80, 4, 7, 3, 7;
$$;

revoke all on function private.nairobi_day_start(timestamptz) from public;
revoke all on function private.student_invite_daily_cap() from public;
revoke all on function private.checkout_hourly_cap() from public;
grant execute on function private.nairobi_day_start(timestamptz) to service_role;
grant execute on function private.student_invite_daily_cap() to service_role;
grant execute on function private.checkout_hourly_cap() to service_role;
revoke all on function private.progress_limits() from public;
grant execute on function private.progress_limits() to service_role;

comment on function private.nairobi_day_start(timestamptz) is
  'The start of the Africa/Nairobi day the moment falls in.';
comment on function private.student_invite_daily_cap() is
  'How many new students one school may invite in a Nairobi day (500).';
comment on function private.checkout_hourly_cap() is
  'How many pass checkouts one learner may start in an hour (10).';
comment on function private.progress_limits() is
  'The numbers progress tracking runs on: event caps, retention, the day cap, ready, mock pass, inactive and stuck.';

revoke all on function private.invite_lifetime() from public;
grant execute on function private.invite_lifetime() to service_role;
comment on function private.invite_lifetime() is
  'How long an invite (a student''s or a team member''s) stays open after it was last sent: 7 days.';

-- ── supabase/schemas/_private/usernames.sql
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

-- ── supabase/schemas/_private/invite_codes.sql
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

-- ── supabase/schemas/profiles/enums/app_role.sql
-- ===================================================
-- ENUM: public.app_role
-- ===================================================
-- Platform roles. driverush_su runs the platform and manages staff roles;
-- driverush_admin creates and runs schools; user is every learner (and every
-- school owner or admin, whose school rights live in school_members, not here).
create type public.app_role as enum ('driverush_su', 'driverush_admin', 'user');

comment on type public.app_role is
  'Platform role: driverush_su, driverush_admin or user. School rights are in school_members.';

-- ── supabase/schemas/profiles/tables/profiles.sql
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

comment on table public.profiles is
  'One row per account. email mirrors auth.users; the name, username and public or private are set at onboarding (complete_onboarding) and in settings (update_my_profile). invite_code and referred_by are the learner invites (claim_referral).';

-- ── supabase/schemas/profiles/tables/user_roles.sql
-- ===================================================
-- TABLE: public.user_roles
-- ===================================================
-- The platform roles each account holds. Sign-up adds `user`; a su grants
-- driverush_admin or driverush_su through grant_platform_role.
create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

comment on table public.user_roles is
  'Platform roles per account. The access token carries the highest as user_role.';

-- ── supabase/schemas/profiles/tables/learner_acquisition.sql
-- ===================================================
-- TABLE: public.learner_acquisition
-- ===================================================
-- How a learner first came (owner, 2026-12-06: the launch runs on Meta and
-- TikTok ads): the first tagged visit on that phone (utm_* and an ad's click
-- id), kept in a 30-day cookie (`dr_src`) until the account is made, then
-- saved once by private.record_acquisition when they finish /welcome. First
-- touch wins: a row is never changed. Staff read it for the growth page's
-- channels (private.admin_conversion).
create table public.learner_acquisition (
  user_id uuid primary key references auth.users (id) on delete cascade,
  utm_source text check (utm_source is null or char_length(utm_source) between 1 and 80),
  utm_medium text check (utm_medium is null or char_length(utm_medium) between 1 and 80),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) between 1 and 120),
  utm_content text check (utm_content is null or char_length(utm_content) between 1 and 120),
  -- Which ad network's click id was on the landing address (never the id).
  click_id text check (click_id is null or click_id in ('fbclid', 'ttclid', 'gclid')),
  landing_path text check (landing_path is null or (landing_path ~ '^/' and char_length(landing_path) <= 200)),
  first_seen_at timestamptz,
  recorded_at timestamptz not null default now()
);

create index learner_acquisition_campaign_idx
  on public.learner_acquisition (utm_source, utm_campaign);

comment on table public.learner_acquisition is
  'How a learner first came (utm and ad click), saved once at /welcome; staff read it for the growth page.';

-- ── supabase/schemas/schools/enums/school_enums.sql
-- ===================================================
-- ENUMS: schools
-- ===================================================
-- setup: DriveRush staff are still preparing it (no owner yet, hidden from
-- learners, the board and the site) until they hand it over.
create type public.school_status as enum ('setup', 'active', 'suspended', 'archived');

comment on type public.school_status is
  'setup: staff preparing it, hidden until handed over. active: links learners and shows its livery. suspended or archived: neither.';

-- owner: the school's su, one per school, set by DriveRush staff. admin: added
-- by the owner and tied to one or more branches (at most 50 per school).
create type public.school_role as enum ('owner', 'admin');

comment on type public.school_role is
  'owner (the school su, one per school) or admin (tied to branches, at most 50 per school).';

create type public.invite_status as enum ('pending', 'accepted', 'cancelled', 'declined');

comment on type public.invite_status is
  'A school member invite: waiting for the person to accept, accepted, withdrawn by the school, or declined by the person.';

-- A livery's life: staff upload a draft (livery:publish), preview it, publish
-- it (the school's one live livery), and retire it when a new one goes live.
create type public.livery_status as enum ('draft', 'live', 'retired');

comment on type public.livery_status is
  'draft (staff preview only), live (the school''s one shown livery) or retired.';

-- ── supabase/schemas/schools/tables/schools.sql
-- ===================================================
-- TABLE: public.schools
-- ===================================================
-- A driving school, the paying customer. Only DriveRush staff create one
-- (admin_create_school). Its slug is its id everywhere outside the database
-- (?school=, PostHog, the driving-school pages). Its look lives in
-- school_profiles (owner) and school_liveries (staff), its files in the
-- school-media bucket.
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60),
  name text not null check (char_length(name) between 2 and 120),
  status public.school_status not null default 'active',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index schools_created_by_idx on public.schools (created_by);

comment on table public.schools is
  'A driving school (the paying customer). Created by DriveRush staff only.';

-- ── supabase/schemas/schools/tables/school_branches.sql
-- ===================================================
-- TABLE: public.school_branches
-- ===================================================
-- A school's branch. Every student link belongs to one branch, and a school
-- admin sees only the branches they are tied to. (id, school_id) is unique so
-- member branches and student links can reference the pair and never point at
-- another school's branch.
create table public.school_branches (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  town text check (town is null or char_length(town) between 2 and 80),
  is_active boolean not null default true,
  -- Details learners see on the school's page (school_update_branch_details).
  address text check (address is null or char_length(address) between 3 and 200),
  lat double precision check (lat is null or lat between -5 and 5.5),
  lng double precision check (lng is null or lng between 33.5 and 42.5),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{7,20}$'),
  -- { "mon": {"open": "08:00", "close": "17:00"} | null, ... } (null: closed)
  hours jsonb check (hours is null or private.valid_branch_hours(hours)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name),
  unique (id, school_id),
  check ((lat is null) = (lng is null))
);

comment on table public.school_branches is
  'A school''s branch. Student links and admin scopes are per branch.';

-- ── supabase/schemas/schools/tables/school_members.sql
-- ===================================================
-- TABLE: public.school_members
-- ===================================================
-- Who runs a school: its one owner and up to 50 admins. A person can be a
-- member of several schools. The owner sees every branch; an admin sees the
-- branches in school_member_branches.
create table public.school_members (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.school_role not null,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id, user_id),
  unique (id, school_id)
);

-- One owner per school.
create unique index school_members_one_owner_idx
  on public.school_members (school_id) where role = 'owner';

create index school_members_user_idx on public.school_members (user_id);
create index school_members_added_by_idx on public.school_members (added_by);

comment on table public.school_members is
  'A school''s owner (one) and admins (at most 50). Admin branch scope is in school_member_branches.';

-- ── supabase/schemas/schools/tables/school_member_branches.sql
-- ===================================================
-- TABLE: public.school_member_branches
-- ===================================================
-- The branches an admin works in. Both foreign keys carry school_id, so a
-- member can only be tied to a branch of their own school.
create table public.school_member_branches (
  member_id uuid not null,
  branch_id uuid not null,
  school_id uuid not null,
  primary key (member_id, branch_id),
  foreign key (member_id, school_id)
    references public.school_members (id, school_id) on delete cascade,
  foreign key (branch_id, school_id)
    references public.school_branches (id, school_id) on delete cascade
);

-- Cover both composite foreign keys (member and branch, each with school_id).
create index school_member_branches_member_idx on public.school_member_branches (member_id, school_id);
create index school_member_branches_branch_idx on public.school_member_branches (branch_id, school_id);

comment on table public.school_member_branches is
  'Which branches a school admin works in (always branches of their own school).';

-- ── supabase/schemas/schools/tables/school_member_invites.sql
-- ===================================================
-- TABLE: public.school_member_invites
-- ===================================================
-- An owner or admin invited by email (owner, 2026-11-30: always an invite,
-- account or not). The person accepts or declines it themselves
-- (school_accept_member_invite: a school_members row with its branches). A
-- pending admin invite counts toward the 50.
create table public.school_member_invites (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  email extensions.citext not null check (email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.school_role not null,
  branch_ids uuid[] not null default '{}',
  -- An owner invite: whether the owner it replaces stays on as an admin of
  -- every branch (owner, 2026-11-26) when the new owner signs up.
  keep_previous_owner boolean not null default false check (not keep_previous_owner or role = 'owner'),
  status public.invite_status not null default 'pending',
  invited_by uuid references auth.users (id) on delete set null,
  -- Lapses 7 days after it was last sent (private.invite_lifetime); sent at most 5 times, at least
  -- 10 minutes apart (private.invite_resend). A lapsed invite stays pending
  -- but is never taken up or counted until it is sent again.
  expires_at timestamptz not null default (now() + private.invite_lifetime()),
  sent_count smallint not null default 1 check (sent_count between 1 and 5),
  last_sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((status = 'pending') = (closed_at is null))
);

create unique index school_member_invites_open_idx
  on public.school_member_invites (school_id, email) where status = 'pending';

create index school_member_invites_email_idx
  on public.school_member_invites (email) where status = 'pending';

create index school_member_invites_invited_by_idx on public.school_member_invites (invited_by);

comment on table public.school_member_invites is
  'An owner or admin added by an email with no confirmed account yet; taken up on confirmation.';

-- ── supabase/schemas/schools/tables/school_profiles.sql
-- ===================================================
-- TABLE: public.school_profiles
-- ===================================================
-- What a school says about itself, edited by its owner (or DriveRush staff):
-- the logo, brand colours, contacts, about text and social links. Learners
-- and guests read it through board_schools(), never this table. One row per
-- school, made on its first edit.
create table public.school_profiles (
  school_id uuid primary key references public.schools (id) on delete cascade,
  tagline text check (tagline is null or char_length(tagline) between 2 and 80),
  about text check (about is null or char_length(about) between 2 and 1200),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{7,20}$'),
  whatsapp text check (whatsapp is null or whatsapp ~ '^\+?[0-9 ]{7,20}$'),
  email extensions.citext check (email is null or email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  website_url text check (website_url is null or website_url ~ '^https://[^\s/?#]+\.[^\s]+$'),
  -- { "facebook" | "instagram" | "tiktok" | "x" | "youtube": "https://..." }
  socials jsonb not null default '{}'::jsonb check (private.valid_socials(socials)),
  brand_paint text check (brand_paint is null or private.valid_hex_colour(brand_paint)),
  brand_ink text check (brand_ink is null or private.valid_hex_colour(brand_ink)),
  -- { path, width, height } in school-media (school_set_logo only).
  logo jsonb check (logo is null or private.valid_media_ref(logo, school_id)),
  logo_mono jsonb check (logo_mono is null or private.valid_media_ref(logo_mono, school_id)),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create index school_profiles_updated_by_idx on public.school_profiles (updated_by);

comment on table public.school_profiles is
  'A school''s own profile: logo, brand colours, contacts, about and socials. Edited by its owner.';

-- ── supabase/schemas/schools/tables/school_liveries.sql
-- ===================================================
-- TABLE: public.school_liveries
-- ===================================================
-- A school's look on the board, made by DriveRush with the art pipeline
-- (scripts/sponsor-art, `npm run livery:publish`): car wraps per car model,
-- roof board, classroom banner and posters, the traced marks for the brass
-- plates and car menu thumbnails. Every value is a
-- path in the school-media bucket. A draft is staff-only; at most one is
-- live per school; board_schools() hands the live one to the app.
create table public.school_liveries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  status public.livery_status not null default 'draft',
  label text not null check (char_length(label) between 1 and 80),
  -- Body colour where no wrap is drawn, and the classroom's stripe rail.
  base_color text not null check (private.valid_hex_colour(base_color)),
  rail jsonb not null check (
    jsonb_typeof(rail) = 'object'
    and private.valid_hex_colour(rail ->> 'gold')
    and private.valid_hex_colour(rail ->> 'red')
  ),
  -- { "<car>": { "hi": path, "lo": path } }
  paint jsonb not null check (private.valid_paint(paint, school_id)),
  -- { path, width, height } of the picture, plus the board's size in metres,
  -- its corner cut and edge colour.
  top_board jsonb check (
    top_board is null or (
      private.valid_media_ref(top_board, school_id)
      and jsonb_typeof(top_board -> 'metres') = 'object'
      and (top_board #>> '{metres,width}')::numeric between 0.2 and 3
      and (top_board #>> '{metres,height}')::numeric between 0.1 and 1.5
      and (top_board ->> 'cut')::numeric between 0 and 0.5
      and private.valid_hex_colour(top_board ->> 'edge')
    )
  ),
  banner jsonb check (banner is null or (private.valid_media_paths(banner, school_id) and banner ? 'hi' and banner ? 'lo')),
  posters jsonb check (posters is null or private.valid_media_paths(posters, school_id)),
  -- The marks drawn on the board: { "full": path, "mono": path }.
  marks jsonb not null check (private.valid_media_paths(marks, school_id) and marks ? 'full' and marks ? 'mono'),
  thumbs jsonb not null default '{}'::jsonb check (thumbs = '{}'::jsonb or private.valid_media_paths(thumbs, school_id)),
  -- Who made it: the staff member signed in (the console, livery:publish).
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  check ((status = 'draft') = (published_at is null))
);

create unique index school_liveries_one_live_idx
  on public.school_liveries (school_id) where status = 'live';
create index school_liveries_school_idx on public.school_liveries (school_id, created_at desc);
create index school_liveries_created_by_idx on public.school_liveries (created_by);

comment on table public.school_liveries is
  'A school''s board livery (car wraps, roof board, banner, posters, marks, thumbs) as school-media paths. Staff only.';

-- ── supabase/schemas/schools/tables/school_sponsorships.sql
-- ===================================================
-- TABLE: public.school_sponsorships
-- ===================================================
-- The paid time a school sponsors the board: while one is current and the
-- school has a live livery, its cars take turns for guests and free
-- learners. Dates are Kenyan calendar days; ends_on null runs until ended.
-- Set by DriveRush staff (admin_set_sponsorship, admin_end_sponsorship).
create table public.school_sponsorships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  starts_on date not null,
  ends_on date,
  note text check (note is null or char_length(note) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);

create index school_sponsorships_school_idx on public.school_sponsorships (school_id, starts_on);
create index school_sponsorships_created_by_idx on public.school_sponsorships (created_by);

comment on table public.school_sponsorships is
  'When a school sponsors the board (its cars rotate for guests and free learners). Staff only.';

-- ── supabase/schemas/billing/enums/billing_enums.sql
-- ===================================================
-- ENUMS: billing
-- ===================================================
create type public.plan_audience as enum ('learner', 'school');

comment on type public.plan_audience is
  'Who buys the plan: a learner (a pass, public or through their school) or a school (unused: schools pay nothing).';

create type public.subscription_status as enum ('active', 'cancelled');

comment on type public.subscription_status is
  'active: counts while now() is between starts_at and ends_at. cancelled: never counts.';

create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded');

comment on type public.payment_status is
  'A payment attempt''s state, whatever the provider.';

-- ── supabase/schemas/billing/tables/plans.sql
-- ===================================================
-- TABLE: public.plans
-- ===================================================
-- What a learner or a school can buy. Reference rows are a migration
-- (supabase/migrations/*_reference_plans.sql), changed by a new migration.
-- limits (school plans): max_branches, max_admins (never above 50),
-- monthly_student_links.
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
  audience public.plan_audience not null,
  name text not null check (char_length(name) between 2 and 80),
  price_kes integer not null check (price_kes >= 0),
  period interval not null check (period > interval '0'),
  limits jsonb not null default '{}'::jsonb check (jsonb_typeof(limits) = 'object'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

comment on table public.plans is
  'Learner and school plans: price in KES, billing period and (for schools) limits.';

-- ── supabase/schemas/billing/tables/price_offers.sql
-- ===================================================
-- TABLE: public.price_offers
-- ===================================================
-- A price the DriveRush su runs on one of DriveRush's own passes for a while
-- (owner, 2026-12-06): the launch's KES 10 first month, and whatever comes
-- after it. The plan's price_kes stays the list price, shown struck out;
-- while an offer is live (started, not ended, not stopped) checkout charges
-- the offer's price instead (private.current_price) and the payment keeps
-- which offer it got. Never on a school's pass: a school's price is its
-- owner's.
--
-- At most one live or scheduled offer per plan at any moment (checked by
-- private.admin_create_price_offer). ends_at null runs until the su stops it.
-- Rows are never removed; stopping one sets stopped_at.
create table public.price_offers (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id),
  price_kes integer not null check (price_kes between 1 and 100000),
  label text not null check (char_length(label) between 2 and 40),
  starts_at timestamptz not null,
  ends_at timestamptz,
  stopped_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  stopped_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  check (ends_at is null or ends_at > starts_at)
);

create index price_offers_plan_idx on public.price_offers (plan_id, starts_at desc);
create index price_offers_created_by_idx on public.price_offers (created_by);
create index price_offers_stopped_by_idx on public.price_offers (stopped_by) where stopped_by is not null;

comment on table public.price_offers is
  'A promo price the su runs on an own pass for a window (e.g. KES 10 at launch). Checkout charges it while live. su writes only.';

-- ── supabase/schemas/billing/tables/payments.sql
-- ===================================================
-- TABLE: public.payments
-- ===================================================
-- Every payment a learner starts for a pass (owner, 2026-11-25): a public
-- pass, a pass through their driving school, or an extension. Paystack takes
-- the money on its checkout page; provider_ref is our own reference, sent to
-- Paystack, so the webhook and the return page find the row and settling it
-- twice changes nothing (unique (provider, provider_ref)).
--
-- A school pass is split at source: Paystack settles school_share_kes to the
-- school's bank (its subaccount) and driverush_share_kes to DriveRush. The
-- amounts are fixed when the checkout starts, from the school's price and its
-- deal's percentage (deal_percent, private.deal_cut_kes), so a later price or
-- deal change never alters a payment.
--
-- Written by start_pass_checkout (pending) and the payment flow (service
-- role) only.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payer_user_id uuid references auth.users (id) on delete set null,
  -- The school the learner paid through (its share is school_share_kes).
  school_id uuid references public.schools (id) on delete set null,
  branch_id uuid references public.school_branches (id) on delete set null,
  plan_id uuid references public.plans (id),
  amount_kes integer not null check (amount_kes > 0),
  driverush_share_kes integer not null check (driverush_share_kes > 0),
  school_share_kes integer not null default 0 check (school_share_kes >= 0),
  -- Paystack's fee, known once settled. DriveRush pays it on its own passes
  -- (bearer: account); on a school pass it comes out of the school's share
  -- (bearer: subaccount), so DriveRush always receives its whole share.
  fee_kes numeric(10, 2) check (fee_kes is null or fee_kes >= 0),
  -- A school pass the school did not bring (owner, 2026-12-05): the learner
  -- joined by themselves, so amount_kes is the school's price plus this fee,
  -- and driverush_share_kes is the deal's cut plus the fee less
  -- self_enrol_cover_kes, the part left with the school for Paystack's fee
  -- on it (billing/functions/self_enrolment.sql). 0 otherwise.
  self_enrol_fee_kes integer not null default 0 check (self_enrol_fee_kes >= 0),
  self_enrol_cover_kes integer not null default 0,
  -- The school's deal when the checkout started (owner, 2026-12-06): the
  -- percentage of the school's price DriveRush kept. Null on an own pass and
  -- on rows written outside start_pass_checkout (seeds, tests).
  deal_percent smallint check (deal_percent is null or deal_percent between 10 and 50),
  -- The learner picked branch_id on /pass (owner, 2026-12-05: optional);
  -- false when it came from their invite or enrolment, or was the school's
  -- first open branch because they left it. A self-joined learner's link
  -- keeps which (school_student_links.branch_choice).
  branch_picked boolean not null default false,
  -- How long the pass runs, fixed when the checkout starts (owner,
  -- 2026-12-06: a calendar month, or three), so a plan changed while the
  -- learner is on Paystack never changes what they bought. Null only on rows
  -- written outside start_pass_checkout (seeds, tests): settling then uses
  -- the plan's period.
  period interval check (period is null or period > interval '0'),
  -- The plan's list price when the checkout started, and the su's price
  -- offer it was charged at instead, if any (price_offers): amount_kes is
  -- what they paid. Null on a school pass and on rows written outside
  -- start_pass_checkout.
  list_price_kes integer check (list_price_kes is null or list_price_kes >= 0),
  price_offer_id uuid references public.price_offers (id),
  provider text not null check (char_length(provider) between 2 and 40),
  provider_ref text,
  status public.payment_status not null default 'pending',
  raw jsonb,
  -- Paystack's checkout page for this try, so a second Buy within minutes
  -- goes back to it instead of starting another (server only).
  checkout_url text check (checkout_url is null or checkout_url ~ '^https://'),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  check (driverush_share_kes + school_share_kes = amount_kes),
  check ((school_share_kes > 0) = (school_id is not null)),
  check (self_enrol_cover_kes between 0 and self_enrol_fee_kes),
  check (self_enrol_fee_kes = 0 or school_id is not null),
  check ((status in ('succeeded', 'refunded')) = (settled_at is not null)),
  unique (provider, provider_ref)
);

create index payments_payer_idx on public.payments (payer_user_id);
create index payments_school_idx on public.payments (school_id, settled_at);
create index payments_branch_idx on public.payments (branch_id);
create index payments_plan_idx on public.payments (plan_id);
create index payments_price_offer_idx on public.payments (price_offer_id) where price_offer_id is not null;
-- The console's payments list (newest first) and its month totals (by when
-- the money settled).
create index payments_created_idx on public.payments (created_at desc, id desc);
create index payments_settled_idx on public.payments (settled_at) where settled_at is not null;

comment on table public.payments is
  'Learner payments for passes (Paystack). A school pass carries the school''s share, split at source. Service role writes only.';

-- ── supabase/schemas/billing/tables/learner_tracks.sql
-- ===================================================
-- TABLE: learner_tracks
-- ===================================================
-- A learner's progress tracks (owner, 2026-11-30). Every learner has one own
-- track (school_id null), made with their account; each school they pay for
-- adds one track for that school, started as a copy of the progress they were
-- on. Passes belong to a track and run in parallel across tracks. The learner
-- chooses which track the app loads (the latest chosen_at): its board
-- progress, its livery, its pass. Only the board course is kept per track
-- (private.track_stores()); every other store stays on the own track.
create table public.learner_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  school_id uuid references public.schools (id) on delete cascade,
  copied_from uuid references public.learner_tracks (id) on delete set null,
  chosen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index learner_tracks_own_idx
  on public.learner_tracks (user_id) where school_id is null;
create unique index learner_tracks_school_idx
  on public.learner_tracks (user_id, school_id) where school_id is not null;
create index learner_tracks_school_id_idx on public.learner_tracks (school_id);
create index learner_tracks_copied_from_idx on public.learner_tracks (copied_from);
create index learner_tracks_chosen_idx
  on public.learner_tracks (user_id, chosen_at desc);

comment on table public.learner_tracks is
  'A learner''s progress tracks: one own track, one per school paid for. The latest chosen_at is the one in use.';

-- ── supabase/schemas/billing/tables/learner_subscriptions.sql
-- ===================================================
-- TABLE: public.learner_subscriptions
-- ===================================================
-- A learner's passes: full access from starts_at to ends_at (owner,
-- 2026-11-25: a 60-day pass, or a 30-day extension; never a subscription that
-- renews). Each pass belongs to one of the learner's tracks (owner,
-- 2026-11-30): passes on different tracks run in parallel from purchase; a
-- pass bought while another on the same track runs starts when it ends.
--
-- Written by settle_payment (source payment, with its payment_id), by
-- DriveRush staff (source grant), or by private.reward_referral (source
-- referral: the 7 free days an inviter earns when a friend they invited
-- buys a pass, owner 2026-12-03; its row in referral_rewards) only.
create table public.learner_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  track_id uuid not null,
  plan_id uuid not null references public.plans (id),
  status public.subscription_status not null default 'active',
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  source text not null default 'payment' check (source in ('payment', 'grant', 'referral')),
  payment_id uuid unique references public.payments (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (track_id, user_id)
    references public.learner_tracks (id, user_id) on delete cascade,
  check (ends_at > starts_at),
  check (source in ('grant', 'referral') or payment_id is not null or status = 'cancelled')
);

create index learner_subscriptions_user_idx on public.learner_subscriptions (user_id, ends_at);
create index learner_subscriptions_track_idx on public.learner_subscriptions (track_id, user_id, ends_at);
create index learner_subscriptions_plan_idx on public.learner_subscriptions (plan_id);
-- Passes ending in a week or a day (private.notify_daily): a range on the
-- end, never every pass ever sold.
create index learner_subscriptions_ending_idx
  on public.learner_subscriptions (ends_at) where status = 'active';

comment on table public.learner_subscriptions is
  'A learner''s passes (60 days, or a 30-day extension), each on a track. Payment flow, staff grants or referral rewards only.';

-- ── supabase/schemas/billing/tables/school_subscriptions.sql
-- ===================================================
-- TABLE: public.school_subscriptions
-- ===================================================
-- A school's flat plan for a period. Written by the payment flow or staff
-- (service role) only. Not yet required for a school to link learners.
create table public.school_subscriptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  plan_id uuid not null references public.plans (id),
  status public.subscription_status not null default 'active',
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index school_subscriptions_school_idx on public.school_subscriptions (school_id, ends_at);
create index school_subscriptions_plan_idx on public.school_subscriptions (plan_id);

comment on table public.school_subscriptions is
  'A school''s flat plan for a period.';

-- ── supabase/schemas/billing/tables/school_payment_settings.sql
-- ===================================================
-- TABLE: public.school_payment_settings
-- ===================================================
-- How a school's learners pay through it: the code the school hands out
-- (HELTZ), the price it sets, and the Paystack subaccount its share settles
-- to. Kept apart from schools because it holds payment details.
--
-- Price (owner, 2026-11-26): no ceiling; at least the lowest price every
-- school may set (private.school_min_price(), KES 100 from the school_pass
-- plan, owner 2026-12-06). A CHECK cannot read the plan, so the functions
-- hold the minimum and the table only keeps prices positive.
--
-- Bank (owner, 2026-11-26): the owner asks for a bank on the dashboard. The
-- server makes a Paystack subaccount with it and stores it as pending
-- (school_request_bank); DriveRush staff check it with the school and approve
-- it (admin_review_bank), which makes it the live one. Until then the live
-- subaccount, if any, keeps being paid. Staff may also set a bank directly
-- (admin_set_school_payments). Bank details stay in Paystack: here only a
-- label like "Equity ••4321" and the account name.
create table public.school_payment_settings (
  school_id uuid primary key references public.schools (id) on delete cascade,
  code extensions.citext not null unique check (code::text ~ '^[A-Z0-9]{3,12}$'),
  price_kes integer not null default 700 check (price_kes > 0),
  paystack_subaccount_code text check (
    paystack_subaccount_code is null or paystack_subaccount_code ~ '^ACCT_[A-Za-z0-9_]+$'
  ),
  bank_label text check (bank_label is null or char_length(bank_label) between 2 and 80),
  account_name text check (account_name is null or char_length(account_name) between 2 and 120),
  -- A bank the owner asked for, waiting for staff.
  pending_subaccount_code text check (
    pending_subaccount_code is null or pending_subaccount_code ~ '^ACCT_[A-Za-z0-9_]+$'
  ),
  pending_bank_label text check (pending_bank_label is null or char_length(pending_bank_label) between 2 and 80),
  pending_account_name text check (
    pending_account_name is null or char_length(pending_account_name) between 2 and 120
  ),
  requested_by uuid references auth.users (id) on delete set null,
  requested_at timestamptz,
  -- The last review: who, when, and why a bank was turned down.
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) between 1 and 300),
  is_active boolean not null default true,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((pending_subaccount_code is null) = (pending_bank_label is null)),
  check ((pending_subaccount_code is null) = (requested_at is null))
);

create index school_payment_settings_updated_by_idx on public.school_payment_settings (updated_by);
create index school_payment_settings_requested_by_idx on public.school_payment_settings (requested_by);
create index school_payment_settings_reviewed_by_idx on public.school_payment_settings (reviewed_by);
create index school_payment_settings_pending_idx
  on public.school_payment_settings (requested_at) where pending_subaccount_code is not null;

comment on table public.school_payment_settings is
  'A school''s pass code, price (no ceiling, at least school_min_price) and Paystack subaccount, with a bank change waiting for staff.';

-- ── supabase/schemas/billing/tables/school_deals.sql
-- ===================================================
-- TABLE: public.school_deals
-- ===================================================
-- What DriveRush keeps of each pass a learner buys through a school (owner,
-- 2026-12-03; a percentage of the school's price since 2026-12-06): a deal
-- DriveRush staff set when they create the school's account, from 10% to 50%
-- of each pass, for a term (6 months by default, the school_pass plan's
-- deal_months), subject to change. Every
-- change is a new row, told to the school the same way (an email with the
-- agreement as a PDF, and the dashboard's Agreement page).
--
-- The deal in force is the latest one that has started (private.current_deal,
-- by Kenyan date). One whose term has run out still holds until DriveRush
-- sets a new one; the nightly job tells the owner and staff 30 days before
-- (deal_ending). A school with no deal yet pays the plan's default_percent.
--
-- Append-only (private.school_deals_append_only): rows are never changed,
-- except notified_at (the server sent the notice) and acknowledged_at /
-- acknowledged_by (the owner read it), each set once by its function; never
-- removed, unless with the school itself (the test suites' clean-up).
create table public.school_deals (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  driverush_percent smallint not null check (driverush_percent between 10 and 50),
  starts_on date not null,
  ends_on date not null,
  note text check (note is null or char_length(note) between 1 and 500),
  created_by uuid references auth.users (id) on delete set null,
  -- The moment itself (clock_timestamp): two deals set in one transaction
  -- keep their order.
  created_at timestamptz not null default clock_timestamp(),
  -- The notice (email and PDF) went to the owner.
  notified_at timestamptz,
  -- The owner pressed "I've read this".
  acknowledged_at timestamptz,
  acknowledged_by uuid references auth.users (id) on delete set null,
  check (ends_on > starts_on),
  check (acknowledged_by is null or acknowledged_at is not null)
);

-- The school's deals, newest first (the deal in force, the history).
create index school_deals_school_idx
  on public.school_deals (school_id, starts_on desc, created_at desc);
-- The nightly job: deals ending in the next 30 days.
create index school_deals_ends_idx on public.school_deals (ends_on);
create index school_deals_created_by_idx on public.school_deals (created_by);
create index school_deals_acknowledged_by_idx
  on public.school_deals (acknowledged_by) where acknowledged_by is not null;

comment on table public.school_deals is
  'What DriveRush keeps of each school pass (10% to 50% of its price), per school, for a term. Append-only; set by staff (admin_set_school_deal).';
comment on column public.school_deals.driverush_percent is
  'DriveRush''s cut of each pass a learner buys through the school, a whole percentage of the school''s price (rounded down to the shilling at checkout, private.deal_cut_kes); the school keeps the rest and pays Paystack''s fee from it.';

-- ── supabase/schemas/students/enums/student_enums.sql
-- ===================================================
-- ENUMS: students
-- ===================================================
-- pending: invited by a school, waiting for the learner to pay its pass
--          (owner, 2026-11-30: a learner joins a school by paying). A
--          learner's "no thanks" is kept apart, where the school cannot read
--          it (school_invite_declines), so to the school it stays pending
--          until it lapses. active: enrolled, the learner has paid this
--          school; it stays active after the pass ends, so the school keeps a
--          read-only view. ended: the school released them or they left.
--          cancelled: the school withdrew the invite.
create type public.student_link_status as enum ('pending', 'active', 'ended', 'cancelled');

comment on type public.student_link_status is
  'A school-learner link: pending (invited), active (enrolled by paying), ended or cancelled.';

create type public.link_end_reason as enum ('released', 'left');

comment on type public.link_end_reason is
  'Why an enrolment ended: the school released the learner, or the learner left.';

-- How a learner came to a school (owner, 2026-11-30): invited by an owner or
-- admin (invite), added with a class at once (bulk), or found the school and
-- paid on their own with its code (school_code: self-onboarded, no one added
-- them).
create type public.enrolment_source as enum ('invite', 'bulk', 'school_code');

comment on type public.enrolment_source is
  'How a learner came to a school: invite (added by an owner or admin), bulk (a class at once), school_code (on their own).';

-- How a learner who joined by themselves got their branch (owner,
-- 2026-12-05: the branch is optional on /pass): picked (they chose it) or
-- assigned (they left it, so they were put in the school's first open
-- branch). The school sees which, and moves them if it is wrong.
create type public.branch_choice as enum ('picked', 'assigned');

comment on type public.branch_choice is
  'A self-joined learner''s branch: picked by them, or assigned (the school''s first open branch).';

-- ── supabase/schemas/students/tables/school_student_links.sql
-- ===================================================
-- TABLE: public.school_student_links
-- ===================================================
-- A school invites a learner by email to one of its branches (owner,
-- 2026-11-30: pay to join). The invite is pending, with no account on it, so
-- the school never learns whether the email has one. The learner joins by
-- paying the school's pass (private.settle_payment), which makes the link
-- active: enrolled. It stays active after the pass ends (the school keeps a
-- read-only view of its track) until the school releases them or they leave.
-- A learner may be enrolled with several schools at once. Rows are history:
-- inviting again after an enrolment ended inserts a new row. A pending link
-- lapses at expires_at (it stays pending, but nothing offers or counts it)
-- until the school sends it again. Writes go through the functions in
-- students/functions only.
create table public.school_student_links (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  branch_id uuid not null,
  email extensions.citext not null check (email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  user_id uuid references auth.users (id) on delete cascade,
  status public.student_link_status not null default 'pending',
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now(),
  -- How they came (owner, 2026-11-30): an invite or a class added by
  -- added_by, or on their own with the school's code (added_by null).
  source public.enrolment_source not null default 'invite',
  -- A learner who joined by themselves (school_code) whom the school has
  -- since taken on as its own student (owner, 2026-12-05;
  -- school_enrol_self_joined): no self-enrolment fee from their next pass.
  -- source keeps how they came.
  school_enrolled_at timestamptz,
  school_enrolled_by uuid references auth.users (id) on delete set null,
  -- A learner who joined by themselves (owner, 2026-12-05): whether they
  -- picked branch_id on /pass or were assigned the school's first open
  -- branch. Null once the school moves them (the school chose), and for
  -- everyone the school brought.
  branch_choice public.branch_choice,
  starts_at timestamptz,
  ended_at timestamptz,
  -- While active: when the learner's latest pass with the school ends
  -- (kept by triggers, students/functions/current_students.sql), so current
  -- and past students are an indexed range, never a scan of every pass.
  pass_ends_at timestamptz,
  end_reason public.link_end_reason,
  -- While pending (owner, 2026-11-26/12-01): the invite lapses 7 days after it was
  -- last sent, and is sent at most 5 times, at least 10 minutes apart
  -- (private.invite_resend). Re-sending renews it. Meaningless once started.
  expires_at timestamptz not null default (now() + private.invite_lifetime()),
  sent_count smallint not null default 1 check (sent_count between 1 and 5),
  last_sent_at timestamptz not null default now(),
  foreign key (branch_id, school_id)
    references public.school_branches (id, school_id),
  -- An enrolment always has an end to be current or past by.
  check (status <> 'active' or pass_ends_at is not null),
  -- Self-onboarded: no one added them.
  check (source <> 'school_code' or added_by is null),
  -- Only a learner who joined by themselves is enrolled by the school later.
  check (school_enrolled_at is null or source = 'school_code'),
  check (school_enrolled_by is null or school_enrolled_at is not null),
  -- Only a learner who joined by themselves picked (or left) their branch.
  check (branch_choice is null or source = 'school_code'),
  -- The dates each status carries.
  check (
    case status
      when 'pending' then starts_at is null and ended_at is null and end_reason is null
      when 'active' then user_id is not null and starts_at is not null
                         and ended_at is null and end_reason is null
      when 'ended' then user_id is not null and starts_at is not null
                        and ended_at is not null and end_reason is not null
      else starts_at is null and ended_at is not null and end_reason is null
    end
  )
);

-- A learner's enrolments (several schools at once are allowed).
create index school_student_links_user_idx
  on public.school_student_links (user_id, school_id);

-- One open link per school and email.
create unique index school_student_links_open_idx
  on public.school_student_links (school_id, email) where status in ('pending', 'active');

create index school_student_links_email_idx
  on public.school_student_links (email) where status = 'pending';
-- Covers the (branch_id, school_id) foreign key and a branch's list by status.
create index school_student_links_source_idx
  on public.school_student_links (school_id, source);
create index school_student_links_branch_idx
  on public.school_student_links (branch_id, school_id, status);
create index school_student_links_added_by_idx
  on public.school_student_links (added_by);
create index school_student_links_school_enrolled_by_idx
  on public.school_student_links (school_enrolled_by);
-- Current students (private.link_is_current; owner, 2026-11-30): the
-- dashboard reads a school's recent passes and invites by range, so years of
-- past students cost nothing.
create index school_student_links_current_active_idx
  on public.school_student_links (school_id, pass_ends_at) where status = 'active';
create index school_student_links_current_pending_idx
  on public.school_student_links (school_id, expires_at) where status = 'pending';
-- A school's invites today (private.student_invite_daily_cap).
create index school_student_links_school_added_idx
  on public.school_student_links (school_id, added_at);

comment on table public.school_student_links is
  'A school''s invite to a learner by email (pending) and the enrolment once they pay (active). History is kept.';

-- ── supabase/schemas/students/tables/school_invite_declines.sql
-- ===================================================
-- TABLE: public.school_invite_declines
-- ===================================================
-- A learner's "no thanks" to a school's invite (owner, 2026-11-30: the school
-- never learns whether an email has an account). Kept here, where only the
-- learner reads it: to the school the invite stays pending until it lapses,
-- exactly like one nobody answered. A declined invite is left out of the
-- learner's invites and offers, and sending it again sends no email.
create table public.school_invite_declines (
  link_id uuid primary key references public.school_student_links (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  declined_at timestamptz not null default now()
);

create index school_invite_declines_user_idx on public.school_invite_declines (user_id);

comment on table public.school_invite_declines is
  'A learner''s decline of a school invite, private to the learner (the school sees it as unanswered).';

-- ── supabase/schemas/audit/enums/audit_enums.sql
-- ===================================================
-- ENUMS: the school's audit trail
-- ===================================================
-- Who did what in a school (owner, 2026-11-30): every change to its
-- students, team, branches, profile, price, bank and deal, and every learner who
-- joined, renewed or left. Values change only together with the functions
-- that write them (in the same migration).

create type public.school_audit_action as enum (
  -- students
  'student_invited',
  'invite_resent',
  'invite_withdrawn',
  'student_moved',
  'student_released',
  -- a learner who joined by themselves taken on as the school's own (owner,
  -- 2026-12-05): no self-enrolment fee from their next pass
  'student_enrolled',
  -- learners
  'learner_joined',
  'pass_renewed',
  'learner_left',
  'learner_rejoined',
  -- the team
  'admin_invited',
  'admin_invite_withdrawn',
  'admin_joined',
  'admin_declined',
  'admin_branches_changed',
  'admin_removed',
  'admin_left',
  'owner_changed',
  -- the school
  'branch_created',
  'branch_updated',
  'profile_updated',
  'logo_changed',
  'price_changed',
  'bank_sent',
  'bank_reviewed',
  -- DriveRush's share of each pass (owner, 2026-12-03)
  'deal_set',
  'deal_acknowledged',
  'livery_published',
  'school_status_changed'
);

comment on type public.school_audit_action is
  'What happened in a school, for its audit trail (school_audit_events).';

create type public.audit_actor_role as enum ('owner', 'admin', 'staff', 'learner', 'system');

comment on type public.audit_actor_role is
  'Who did it, as they were then: the school''s owner or an admin, DriveRush staff, a learner, or the system (a payment, a job).';

-- ── supabase/schemas/audit/tables/school_audit_events.sql
-- ===================================================
-- TABLE: public.school_audit_events
-- ===================================================
-- A school's audit trail (owner, 2026-11-30): one row per thing done, by
-- whom, as they were then. Append-only: written by private.audit inside the
-- function that made the change (same transaction), never by a client, and
-- never changed or removed, by the owner either. Kept for good: rows are
-- small (ids, and from/to values in detail, never text a client wrote).
-- Read by the owner (all of their school), an admin (what they did) and
-- staff (everything); a student's history through school_student_history.

create table public.school_audit_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  branch_id uuid references public.school_branches (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null,
  actor_role public.audit_actor_role not null,
  action public.school_audit_action not null,
  student_link_id uuid references public.school_student_links (id) on delete set null,
  member_id uuid references public.school_members (id) on delete set null,
  subject_user_id uuid references auth.users (id) on delete set null,
  detail jsonb not null default '{}'::jsonb
    check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 1024),
  -- The moment itself (clock_timestamp): rows of one transaction (a class
  -- added at once) keep their order.
  occurred_at timestamptz not null default clock_timestamp()
);

-- The activity page (newest first), an admin's own actions, a student's
-- history; BRIN for range scans by time on a table that only grows.
create index school_audit_events_school_idx
  on public.school_audit_events (school_id, occurred_at desc);
create index school_audit_events_actor_idx
  on public.school_audit_events (actor_id, occurred_at desc);
create index school_audit_events_link_idx
  on public.school_audit_events (student_link_id, occurred_at)
  where student_link_id is not null;
create index school_audit_events_branch_idx
  on public.school_audit_events (branch_id) where branch_id is not null;
create index school_audit_events_member_idx
  on public.school_audit_events (member_id) where member_id is not null;
create index school_audit_events_subject_idx
  on public.school_audit_events (subject_user_id) where subject_user_id is not null;
create index school_audit_events_time_brin
  on public.school_audit_events using brin (occurred_at);

comment on table public.school_audit_events is
  'A school''s audit trail: who did what, as they were then. Append-only; written by private.audit, never a client.';
comment on column public.school_audit_events.detail is
  'Ids and from/to values only (at most 1 KB), never text a client wrote.';

-- ── supabase/schemas/audit/tables/platform_audit_events.sql
-- ===================================================
-- TABLE: public.platform_audit_events
-- ===================================================
-- DriveRush's own audit trail (owner, 2026-12-06): changes that belong to no
-- school, such as a plan's price, the school pass's terms, a price offer, free
-- time given to a learner, and a payment that settled while a pass was still
-- running. One row per thing done, by whom, with ids and from/to values in
-- detail. Append-only: written by private.platform_audit in the function that
-- made the change (same transaction), never by a client, never changed or
-- removed (private.platform_audit_append_only). The su reads it on the
-- console's Pricing page.
create table public.platform_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z]+(_[a-z]+)*$' and char_length(action) <= 40),
  subject_user_id uuid references auth.users (id) on delete set null,
  detail jsonb not null default '{}'::jsonb
    check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 2048),
  occurred_at timestamptz not null default clock_timestamp()
);

create index platform_audit_events_at_idx on public.platform_audit_events (occurred_at desc);
create index platform_audit_events_actor_idx on public.platform_audit_events (actor_id);
create index platform_audit_events_subject_idx
  on public.platform_audit_events (subject_user_id) where subject_user_id is not null;

comment on table public.platform_audit_events is
  'DriveRush''s own audit trail (prices, offers, free time): append-only, written by private.platform_audit, read by the su.';

-- ── supabase/schemas/notifications/tables/notifications.sql
-- ===================================================
-- TABLES: notifications (owner, 2026-11-30)
-- ===================================================
-- In the app (live) and by email, chosen per kind in preferences, for the
-- people who run a school, learners and DriveRush staff.
--
--   notification_kinds        the catalogue, kept in step with the code
--                             (supabase/functions/_shared/notification-kinds.ts) by
--                             private.notification_kinds_sync
--   notifications             one row per person told, by private.notify
--   notification_preferences  a person's in-app and email switches per kind,
--                             everywhere or for one school
--   notification_scopes       per school: everything, my branches and my
--                             students, or nothing

create table public.notification_kinds (
  key text primary key check (key ~ '^[a-z_]{3,48}$'),
  audience text not null check (audience in ('school', 'learner', 'staff', 'account')),
  category text not null,
  default_in_app boolean not null,
  default_email boolean not null,
  -- Who in a school may get a school kind.
  roles public.school_role[] not null default '{}',
  label text not null,
  description text not null,
  -- Taken out of the code: kept (old notifications point at it), never sent.
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);

comment on table public.notification_kinds is
  'Every kind of notification: audience, defaults, words for preferences. Data from the code (notification_kinds_sync); never deleted, retired.';

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  kind text not null references public.notification_kinds (key),
  school_id uuid references public.schools (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  audit_event_id uuid references public.school_audit_events (id) on delete set null,
  student_link_id uuid references public.school_student_links (id) on delete set null,
  -- Names and numbers for the words (rendered in the app as plain text).
  params jsonb not null default '{}'::jsonb
    check (jsonb_typeof(params) = 'object' and octet_length(params::text) <= 2048),
  -- Where it opens: a path on the site, never another site.
  path text check (path is null or path ~ '^/[^/\\]'),
  -- One notification per thing per person (a job run twice, a class).
  dedupe_key text not null,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  archived_at timestamptz,
  email_state text not null default 'none'
    check (email_state in ('none', 'queued', 'sent', 'failed')),
  unique (recipient_id, dedupe_key)
);

-- The bell (newest first), the unread count per school, the prune by age.
create index notifications_recipient_idx
  on public.notifications (recipient_id, created_at desc, id desc);
create index notifications_unread_idx
  on public.notifications (recipient_id, school_id)
  where read_at is null and archived_at is null;
create index notifications_time_brin on public.notifications using brin (created_at);
create index notifications_kind_idx on public.notifications (kind);
create index notifications_school_idx on public.notifications (school_id) where school_id is not null;
create index notifications_actor_idx on public.notifications (actor_id) where actor_id is not null;
create index notifications_event_idx on public.notifications (audit_event_id) where audit_event_id is not null;
create index notifications_link_idx on public.notifications (student_link_id) where student_link_id is not null;

comment on table public.notifications is
  'One notification for one person: read on the bell, and by email when its switch is on. Written by private.notify only.';

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null references public.notification_kinds (key),
  -- Null: everywhere; a school: only there (wins over everywhere).
  school_id uuid references public.schools (id) on delete cascade,
  in_app boolean not null,
  email boolean not null,
  updated_at timestamptz not null default now()
);

-- One switch pair per (person, kind, school or everywhere).
create unique index notification_preferences_one_idx
  on public.notification_preferences (user_id, kind, coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index notification_preferences_kind_idx on public.notification_preferences (kind);
create index notification_preferences_school_idx
  on public.notification_preferences (school_id) where school_id is not null;

comment on table public.notification_preferences is
  'A person''s in-app and email switches per kind, everywhere or for one school. Written by set_notification_preference.';

create table public.notification_scopes (
  user_id uuid not null references auth.users (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  -- all: everything in the school; mine: my branches and the students I
  -- added; none: nothing from this school.
  scope text not null check (scope in ('all', 'mine', 'none')),
  updated_at timestamptz not null default now(),
  primary key (user_id, school_id)
);

create index notification_scopes_school_idx on public.notification_scopes (school_id);

comment on table public.notification_scopes is
  'How much of a school a person hears: all, mine (my branches and students I added) or none. Owners default to all, admins to mine.';

-- ── supabase/schemas/progress/enums/progress_enums.sql
-- ===================================================
-- ENUMS: progress
-- ===================================================
-- The kinds of level in a course: on the board (`app/lib/board/curriculum.ts`)
-- the first drive, cards to read, a road's lanes, a route to watch, a task to
-- drive and the mixed mock test; in theory (`app/content/theory/`) a lesson
-- played block by block, and the road test that ends each chapter.
create type public.level_kind as enum ('warmup', 'slides', 'lanes', 'watch', 'drive', 'mock', 'lesson', 'road_test');

comment on type public.level_kind is
  'A course level''s kind: warmup, slides, lanes, watch, drive, mock, a theory lesson or a chapter''s road test.';

-- What a learner did, as the phone records it (owner, 2026-11-30): opened or
-- finished a level, tried a driving task (with its faults), finished a mock
-- test, graded a sign, answered a block of a theory lesson, practised for a
-- while, saw the paywall, was shown a pass offer (owner, 2026-12-03: where
-- offers turn into passes, on the console's Growth page), or reset a trainer.
create type public.learner_event_kind as enum (
  'level_started', 'level_completed', 'task_attempt', 'mock_finished',
  'sign_graded', 'practice_time', 'paywall_seen', 'progress_reset',
  'block_answered', 'offer_shown'
);

comment on type public.learner_event_kind is
  'A learner event: level started or completed, task attempt, mock finished, sign graded, theory block answered, practice time, paywall seen, offer shown, progress reset.';

-- ── supabase/schemas/progress/tables/learner_progress.sql
-- ===================================================
-- TABLE: public.learner_progress
-- ===================================================
-- A signed-in learner's saved progress: one row per app store and track,
-- holding what that store keeps in localStorage (data) and the store's
-- persist version. The board course is kept per track (owner, 2026-11-30:
-- one progress per pass, private.track_stores()); every other store lives on
-- the learner's own track only. The learner reads and writes their own rows
-- (a track whose pass has ended is read-only, private.can_write_progress);
-- a school reads its own track of its students through
-- school_student_progress.
create table public.learner_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  track_id uuid not null,
  store text not null check (store in (
    'board', 'pelican', 'signs3d', 'streak', 'daily-drive', 'test', 'proud', 'theory',
    'board-lessons'
  )),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 262144),
  version integer not null default 1 check (version >= 0),
  updated_at timestamptz not null default now(),
  primary key (track_id, store),
  foreign key (track_id, user_id)
    references public.learner_tracks (id, user_id) on delete cascade
);

create index learner_progress_user_idx on public.learner_progress (user_id);
create index learner_progress_track_user_idx on public.learner_progress (track_id, user_id);

comment on table public.learner_progress is
  'A learner''s saved progress, one row per app store and track (the board per track, the rest on the own track).';

-- ── supabase/schemas/progress/tables/catalog.sql
-- ===================================================
-- TABLES: the course catalog (owner, 2026-11-30)
-- ===================================================
-- Every course, unit, level, driving task and road sign, kept in step with
-- the code that defines them (`supabase/catalog/catalog.json`, written by
-- `npm run catalog:build`, loaded by `private.catalog_sync` from the deploy
-- and the seeds). Progress is stored per level and per sign against these
-- ids, so the course can change without losing anyone's progress:
--   revision    goes up when what a level teaches or asks changes
--   retired_at  set when it left the course; its rows and progress stay
--   aliases     the ids a level had before, folded in when progress arrives
-- The catalog is data, not schema: a content change never needs a migration.

create table public.catalog_courses (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  title text not null check (char_length(title) between 1 and 120),
  position smallint not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.catalog_units (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  course_id text not null references public.catalog_courses (id),
  title text not null check (char_length(title) between 1 and 120),
  position smallint not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);
create index catalog_units_course_idx on public.catalog_units (course_id, position);

create table public.catalog_challenges (
  id text primary key check (char_length(id) between 1 and 80),
  title text not null check (char_length(title) between 1 and 160),
  kind text not null check (kind in ('turn', 'route')),
  content_hash text not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.catalog_levels (
  id text primary key check (char_length(id) between 1 and 80),
  course_id text not null references public.catalog_courses (id),
  unit_id text not null references public.catalog_units (id),
  n smallint not null,
  position smallint not null,
  kind public.level_kind not null,
  title text not null check (char_length(title) between 1 and 160),
  difficulty text not null,
  challenge_id text references public.catalog_challenges (id),
  lesson_id text,
  revision smallint not null default 1 check (revision >= 1),
  content_hash text not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((kind = 'drive') = (challenge_id is not null))
);
create index catalog_levels_course_idx on public.catalog_levels (course_id, position);
create index catalog_levels_unit_idx on public.catalog_levels (unit_id);
create index catalog_levels_challenge_idx on public.catalog_levels (challenge_id);

-- An id a level had before; one old id may have become several levels.
create table public.catalog_level_aliases (
  alias text not null check (char_length(alias) between 1 and 80),
  level_id text not null references public.catalog_levels (id) on delete cascade,
  primary key (alias, level_id)
);
create index catalog_level_aliases_level_idx on public.catalog_level_aliases (level_id);

-- A road sign, by its code (W.1), with its id in each trainer.
create table public.catalog_signs (
  code text primary key check (char_length(code) between 1 and 20),
  name text not null check (char_length(name) between 1 and 160),
  category text not null check (char_length(category) between 1 and 40),
  pelican_id text unique,
  signs3d_id text unique,
  retired_at timestamptz,
  updated_at timestamptz not null default now(),
  check (pelican_id is not null or signs3d_id is not null)
);

-- One block of a theory lesson (a level of kind 'lesson'), by its id in the
-- lesson (`app/content/theory/*.mdx`). Its revision goes up when its own
-- words change, so a learner's old answer to it stops counting and no other
-- block's does.
create table public.catalog_blocks (
  level_id text not null references public.catalog_levels (id),
  id text not null check (id ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  position smallint not null check (position >= 1),
  type text not null check (type ~ '^[A-Za-z]{1,40}$'),
  scored boolean not null,
  weight smallint not null check (weight between 1 and 10),
  skills text[] not null default '{}',
  revision smallint not null default 1 check (revision >= 1),
  content_hash text not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (level_id, id)
);

-- A skill the theory course teaches (`app/content/theory/skills.ts`), and
-- the chapter (unit) that teaches it.
create table public.catalog_skills (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,59}$'),
  title text not null check (char_length(title) between 1 and 160),
  unit_id text not null references public.catalog_units (id),
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);
create index catalog_skills_unit_idx on public.catalog_skills (unit_id);

-- The catalog last loaded: its hash, to compare with the code's.
create table public.catalog_meta (
  id boolean primary key default true check (id),
  hash text not null,
  synced_at timestamptz not null default now()
);

comment on table public.catalog_courses is 'Course catalog: the courses (the Model Town Board, driving theory).';
comment on table public.catalog_units is 'Course catalog: units of a course, in order.';
comment on table public.catalog_challenges is 'Course catalog: the driving tasks, with a hash of what they ask.';
comment on table public.catalog_levels is 'Course catalog: every level ever in a course, its revision, and whether it is retired.';
comment on table public.catalog_level_aliases is 'Course catalog: ids levels had before (renamed or split), for folding old progress in.';
comment on table public.catalog_signs is 'Course catalog: road signs by code, with their ids in each trainer.';
comment on table public.catalog_blocks is 'Course catalog: the blocks of each theory lesson, with their revision and the skills they test.';
comment on table public.catalog_skills is 'Course catalog: the skills the theory course teaches, by chapter.';
comment on table public.catalog_meta is 'Course catalog: the hash of the catalog last loaded.';

-- ── supabase/schemas/progress/tables/learner_events.sql
-- ===================================================
-- TABLE: public.learner_events
-- ===================================================
-- What learners did, one row per thing, as each phone recorded it (owner,
-- 2026-11-30: progress in the database, offline first). The phone makes the
-- id, queues events while offline and sends them in batches
-- (`public.record_learner_events`); an id seen before is accepted and changes
-- nothing, so a resend is always safe. Every derived table (levels, tasks,
-- signs, days, summaries) is built from these in the same transaction.
--
-- occurred_at is the phone's time corrected for its clock (sent_at against
-- the server's now) and clamped; client_occurred_at keeps what it sent. Raw
-- events are kept for private.progress_limits().event_keep (180 days); the
-- derived tables are kept for good. No client reads or writes them.
create table public.learner_events (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  track_id uuid not null,
  kind public.learner_event_kind not null,
  level_id text check (level_id is null or char_length(level_id) between 1 and 80),
  challenge_id text check (challenge_id is null or char_length(challenge_id) between 1 and 80),
  sign_code text check (sign_code is null or char_length(sign_code) between 1 and 20),
  level_revision smallint check (level_revision is null or level_revision between 1 and 1000),
  payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 2048),
  occurred_at timestamptz not null,
  client_occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  app_version text check (app_version is null or char_length(app_version) <= 40),
  device_id uuid,
  session_id uuid,
  from_guest boolean not null default false,
  -- False while its level, task or sign is not in the catalog yet.
  derived boolean not null default true,
  foreign key (track_id, user_id)
    references public.learner_tracks (id, user_id) on delete cascade
);

create index learner_events_user_received_idx on public.learner_events (user_id, received_at);
create index learner_events_track_occurred_idx on public.learner_events (track_id, user_id, occurred_at);
create index learner_events_received_idx on public.learner_events (received_at);
create index learner_events_kind_occurred_idx on public.learner_events (kind, occurred_at);
create index learner_events_underived_idx on public.learner_events (received_at) where not derived;

comment on table public.learner_events is
  'What learners did (attempts, levels, signs, practice time), as each phone recorded it. Kept 180 days; the derived tables keep the totals.';

-- ── supabase/schemas/progress/tables/learner_derived.sql
-- ===================================================
-- TABLES: progress in real tables (owner, 2026-11-30)
-- ===================================================
-- Built from learner_events in the same transaction (`private.apply_learner_event`)
-- and from the saved stores' floor (`private.merge_progress_blob`), so schools
-- and DriveRush staff can read progress per level, task, sign and day without
-- parsing anyone's saved JSON. Every write raises or adds, never blindly
-- overwrites: the same events in any order give the same rows. Board rows are
-- per track (one per pass); sign rows are per learner (they live on the own
-- track). A school reads its own track of its students only, through the
-- school progress functions.

-- One level on one track.
create table public.learner_level_progress (
  track_id uuid not null,
  user_id uuid not null,
  level_id text not null references public.catalog_levels (id),
  status text not null default 'started' check (status in ('started', 'completed', 'reset')),
  opens integer not null default 0,
  completions integer not null default 0,
  first_started_at timestamptz,
  -- Null on a level done before events existed, or carried into a school's
  -- track when the learner joined: "done before joining".
  first_completed_at timestamptz,
  last_completed_at timestamptz,
  completed_revision smallint,
  last_revision smallint,
  seconds integer not null default 0,
  last_at timestamptz,
  source text not null default 'event' check (source in ('event', 'blob')),
  reset_at timestamptz,
  primary key (track_id, level_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_level_progress_track_user_idx on public.learner_level_progress (track_id, user_id);
create index learner_level_progress_user_idx on public.learner_level_progress (user_id);
create index learner_level_progress_level_idx on public.learner_level_progress (level_id, status);

-- One driving task on one track, from every place it was driven (its level,
-- a mock test, a drill, today's drive).
create table public.learner_task_progress (
  track_id uuid not null,
  user_id uuid not null,
  challenge_id text not null references public.catalog_challenges (id),
  attempts integer not null default 0,
  passes integer not null default 0,
  clean_passes integer not null default 0,
  stopped integer not null default 0,
  missed integer not null default 0,
  abandoned integer not null default 0,
  fails_since_pass integer not null default 0,
  best_stars smallint not null default 0 check (best_stars between 0 and 3),
  best_score smallint not null default 0 check (best_score between 0 and 1000),
  best_ms integer,
  faults integer not null default 0,
  serious_faults integer not null default 0,
  hints integer not null default 0,
  first_passed_at timestamptz,
  last_at timestamptz,
  reset_at timestamptz,
  primary key (track_id, challenge_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_task_progress_track_user_idx on public.learner_task_progress (track_id, user_id);
create index learner_task_progress_user_idx on public.learner_task_progress (user_id);
create index learner_task_progress_challenge_idx on public.learner_task_progress (challenge_id);

-- Rules broken on one task on one track: "mistakes by road rule".
create table public.learner_rule_faults (
  track_id uuid not null,
  user_id uuid not null,
  challenge_id text not null references public.catalog_challenges (id),
  rule text not null check (rule ~ '^[a-z_]{1,40}$'),
  count integer not null default 0,
  serious_count integer not null default 0,
  first_at timestamptz,
  last_at timestamptz,
  primary key (track_id, challenge_id, rule),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_rule_faults_track_user_idx on public.learner_rule_faults (track_id, user_id);
create index learner_rule_faults_user_idx on public.learner_rule_faults (user_id);
create index learner_rule_faults_challenge_idx on public.learner_rule_faults (challenge_id);

-- One road sign for one learner, by its code, from both trainers. Mastered
-- when either trainer has it in box 2 or higher (the trainers' own rule);
-- the latest grade in each trainer wins.
create table public.learner_sign_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  sign_code text not null references public.catalog_signs (code),
  pelican_box smallint check (pelican_box between 0 and 5),
  signs3d_box smallint check (signs3d_box between 0 and 5),
  pelican_at timestamptz,
  signs3d_at timestamptz,
  mastered boolean generated always as (greatest(coalesce(pelican_box, 0), coalesce(signs3d_box, 0)) >= 2) stored,
  seen integer not null default 0,
  knew integer not null default 0,
  missed integer not null default 0,
  first_seen_at timestamptz,
  mastered_at timestamptz,
  last_at timestamptz,
  primary key (user_id, sign_code)
);
create index learner_sign_progress_sign_idx on public.learner_sign_progress (sign_code);

-- Every mock test finished.
create table public.learner_mock_results (
  id uuid primary key,
  track_id uuid not null,
  user_id uuid not null,
  clean smallint not null check (clean between 0 and 10),
  total smallint not null check (total between 1 and 10),
  passed boolean not null,
  fault_count integer not null default 0,
  challenges text[] not null default '{}',
  occurred_at timestamptz not null,
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_mock_results_track_idx on public.learner_mock_results (track_id, user_id, occurred_at desc);
create index learner_mock_results_user_idx on public.learner_mock_results (user_id);
create index learner_mock_results_occurred_idx on public.learner_mock_results (occurred_at);

-- One block of a theory lesson for one learner (own track): the best score
-- for the block's words as they are now, the first score, tries, how often
-- the answer was shown. best_hash is the block's content hash when that best
-- was scored: once the block is edited, an older best stops counting.
create table public.learner_block_progress (
  track_id uuid not null,
  user_id uuid not null,
  level_id text not null,
  block_id text not null,
  answers integer not null default 0,
  -- Every answer's score added up: the mean is score_sum / answers.
  score_sum integer not null default 0,
  first_score smallint check (first_score between 0 and 100),
  best_score smallint not null default 0 check (best_score between 0 and 100),
  best_hash text check (best_hash is null or best_hash ~ '^[0-9a-f]{12}$'),
  tries integer not null default 0,
  revealed integer not null default 0,
  seconds integer not null default 0,
  first_at timestamptz,
  last_at timestamptz,
  primary key (track_id, level_id, block_id),
  foreign key (level_id, block_id) references public.catalog_blocks (level_id, id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_block_progress_track_user_idx on public.learner_block_progress (track_id, user_id);
create index learner_block_progress_user_idx on public.learner_block_progress (user_id);
create index learner_block_progress_block_idx on public.learner_block_progress (level_id, block_id);

-- One theory skill for one learner: its review box (the phone works it out,
-- as the sign trainers do; the latest grade wins), and how it has gone.
create table public.learner_skill_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id text not null references public.catalog_skills (id),
  box smallint not null default 0 check (box between 0 and 5),
  box_at timestamptz,
  strong boolean generated always as (box >= 2) stored,
  answers integer not null default 0,
  right_first integer not null default 0,
  first_at timestamptz,
  last_at timestamptz,
  primary key (user_id, skill_id)
);
create index learner_skill_progress_skill_idx on public.learner_skill_progress (skill_id);

-- One day (Nairobi) of practice on one track: for streaks, time spent and
-- the charts. Signs and theory are practised on the own track.
create table public.learner_daily_activity (
  track_id uuid not null,
  user_id uuid not null,
  day date not null,
  board_seconds integer not null default 0,
  sign_seconds integer not null default 0,
  theory_seconds integer not null default 0,
  attempts integer not null default 0,
  passes integer not null default 0,
  levels_done integer not null default 0,
  signs_graded integer not null default 0,
  mocks integer not null default 0,
  first_at timestamptz,
  last_at timestamptz,
  primary key (track_id, day),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_daily_activity_track_user_idx on public.learner_daily_activity (track_id, user_id);
create index learner_daily_activity_user_day_idx on public.learner_daily_activity (user_id, day);
create index learner_daily_activity_day_idx on public.learner_daily_activity (day);

-- One row per track, recomputed after every change (`private.refresh_track_summary`):
-- what every list and dashboard reads. The test and the blob floors (mock,
-- streak) are written by the saved-store merge and kept by the refresh.
create table public.learner_track_summary (
  track_id uuid primary key,
  user_id uuid not null,
  school_id uuid references public.schools (id) on delete cascade,
  levels_done integer not null default 0,
  levels_total integer not null default 0,
  readiness smallint not null default 0 check (readiness between 0 and 100),
  next_level_id text,
  next_level_since timestamptz,
  stuck_level_id text,
  stuck_since timestamptz,
  attempts integer not null default 0,
  passes integer not null default 0,
  board_seconds integer not null default 0,
  sign_seconds integer not null default 0,
  total_seconds integer not null default 0,
  practice_days integer not null default 0,
  streak_days integer not null default 0,
  streak_last_day date,
  best_streak integer not null default 0,
  first_active_at timestamptz,
  last_active_at timestamptz,
  mock_count integer not null default 0,
  mock_passes integer not null default 0,
  mock_best_clean smallint,
  mock_best_total smallint,
  last_mock_at timestamptz,
  signs_mastered integer,
  -- Theory (own track only, as signs): lessons finished, of how many, the
  -- weighted mean of the best scores in finished lessons, and skills strong
  -- (box 2 or more) of how many.
  theory_seconds integer not null default 0,
  theory_done integer,
  theory_total integer,
  theory_score smallint check (theory_score is null or theory_score between 0 and 100),
  skills_strong integer,
  skills_total integer,
  -- Chapters' road tests passed, of how many (own track, as theory).
  road_tests_passed integer,
  road_tests_total integer,
  resets integer not null default 0,
  ready_at timestamptz,
  -- From the saved stores (the phone's own copy): kept by the refresh.
  blob_mock_best_clean smallint,
  blob_mock_best_total smallint,
  blob_streak_days integer,
  blob_streak_last_day date,
  blob_best_streak integer,
  test_date date,
  test_result text check (test_result is null or test_result in ('passed', 'failed', 'not_yet')),
  test_result_day date,
  broadcast_at timestamptz,
  refreshed_at timestamptz,
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_track_summary_user_idx on public.learner_track_summary (user_id);
create index learner_track_summary_track_user_idx on public.learner_track_summary (track_id, user_id);
create index learner_track_summary_school_idx on public.learner_track_summary (school_id, last_active_at desc);
create index learner_track_summary_readiness_idx on public.learner_track_summary (readiness);
create index learner_track_summary_stale_idx on public.learner_track_summary (track_id) where refreshed_at is null;
-- The daily notifications (private.notify_daily) read school tracks by the
-- day they went quiet and the day they became ready: two small ranges.
create index learner_track_summary_school_quiet_idx
  on public.learner_track_summary (last_active_at) where school_id is not null;
create index learner_track_summary_school_ready_idx
  on public.learner_track_summary (ready_at) where school_id is not null;

comment on table public.learner_level_progress is 'Progress: one level on one track (opened, finished, revision, time).';
comment on table public.learner_task_progress is 'Progress: one driving task on one track (attempts, passes, best stars and score, faults).';
comment on table public.learner_rule_faults is 'Progress: rules broken on one task on one track.';
comment on table public.learner_sign_progress is 'Progress: one road sign for one learner, from both trainers.';
comment on table public.learner_mock_results is 'Progress: every mock test finished.';
comment on table public.learner_block_progress is 'Progress: one block of a theory lesson for one learner (best score at its revision, tries, answers shown).';
comment on table public.learner_skill_progress is 'Progress: one theory skill for one learner (its review box, answers, right first time).';
comment on table public.learner_daily_activity is 'Progress: one Nairobi day of practice on one track.';
comment on table public.learner_track_summary is 'Progress: one row per track, recomputed after every change, for lists and dashboards.';

-- ── supabase/schemas/progress/tables/learner_theory_progress.sql
-- ===================================================
-- TABLES: theory progress, Gonasi's way (owner, 2026-12-02)
-- ===================================================
-- How far a learner is through each theory lesson, chapter and the course,
-- as Gonasi keeps it (block, lesson, chapter, course progress): the weight
-- of the blocks answered on their words as they are now, of the whole
-- weight. Blocks are `learner_block_progress`; these three roll them up.
--
-- Written only by private.refresh_theory_progress, which recomputes every
-- row of a track from the block and level rows, so the same events in any
-- order give the same rows. Theory is practised on the learner's own track
-- only. The phone works out the same numbers offline
-- (`app/lib/lesson/course-progress.ts`, `lessonWeight`): change one rule,
-- change both.

-- One go at a theory lesson on one (own) track: the phone names each go
-- (`attempt`, a uuid) on its level_started, block_answered and
-- level_completed events (owner, 2026-12-03). Built from those events in
-- any order, or twice (private.apply_learner_event): started_at is the
-- earliest of its events, finished_at its first finish, which also gives
-- the score and stars. Events without an attempt (older phones) make none.
create table public.learner_lesson_attempts (
  track_id uuid not null,
  user_id uuid not null,
  level_id text not null references public.catalog_levels (id),
  attempt_id uuid not null,
  started_at timestamptz not null,
  finished_at timestamptz,
  score smallint check (score is null or score between 0 and 100),
  stars smallint check (stars is null or stars between 0 and 3),
  blocks_answered integer not null default 0,
  revealed integer not null default 0,
  seconds integer not null default 0,
  last_at timestamptz not null,
  primary key (track_id, level_id, attempt_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_lesson_attempts_track_user_idx on public.learner_lesson_attempts (track_id, user_id);
create index learner_lesson_attempts_user_idx on public.learner_lesson_attempts (user_id, started_at desc);
create index learner_lesson_attempts_level_idx on public.learner_lesson_attempts (level_id);

-- One theory lesson on one (own) track.
create table public.learner_lesson_progress (
  track_id uuid not null,
  user_id uuid not null,
  level_id text not null references public.catalog_levels (id),
  unit_id text not null references public.catalog_units (id),
  total_blocks integer not null default 0,
  completed_blocks integer not null default 0,
  total_weight integer not null default 0,
  completed_weight integer not null default 0,
  -- 100 only once the lesson is finished (its end screen), never before.
  progress_percentage smallint not null default 0 check (progress_percentage between 0 and 100),
  -- The weighted mean of the best scores of its scored blocks, as they are now.
  score smallint check (score is null or score between 0 and 100),
  -- Its attempts (learner_lesson_attempts, from the phones that send one):
  -- begun, finished, and the finished ones' scores: the first, the latest,
  -- the best and their mean. Null until an attempt with a score is finished.
  attempts integer not null default 0,
  finished_attempts integer not null default 0,
  first_score smallint check (first_score is null or first_score between 0 and 100),
  last_score smallint check (last_score is null or last_score between 0 and 100),
  best_score smallint check (best_score is null or best_score between 0 and 100),
  average_score smallint check (average_score is null or average_score between 0 and 100),
  is_completed boolean not null default false,
  completed_at timestamptz,
  last_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (track_id, level_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_lesson_progress_track_user_idx on public.learner_lesson_progress (track_id, user_id);
create index learner_lesson_progress_user_idx on public.learner_lesson_progress (user_id);
create index learner_lesson_progress_level_idx on public.learner_lesson_progress (level_id);
create index learner_lesson_progress_unit_idx on public.learner_lesson_progress (unit_id);

-- One theory chapter on one (own) track: its lessons, by weight, and its road test.
create table public.learner_chapter_progress (
  track_id uuid not null,
  user_id uuid not null,
  unit_id text not null references public.catalog_units (id),
  total_lessons integer not null default 0,
  completed_lessons integer not null default 0,
  total_weight integer not null default 0,
  completed_weight integer not null default 0,
  progress_percentage smallint not null default 0 check (progress_percentage between 0 and 100),
  road_test_passed boolean not null default false,
  -- Every lesson finished (the road test is its own moment).
  is_completed boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (track_id, unit_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_chapter_progress_track_user_idx on public.learner_chapter_progress (track_id, user_id);
create index learner_chapter_progress_user_idx on public.learner_chapter_progress (user_id);
create index learner_chapter_progress_unit_idx on public.learner_chapter_progress (unit_id);

-- The theory course on one (own) track, and where to carry on.
create table public.learner_course_progress (
  track_id uuid not null,
  user_id uuid not null,
  course_id text not null references public.catalog_courses (id),
  total_chapters integer not null default 0,
  completed_chapters integer not null default 0,
  total_lessons integer not null default 0,
  completed_lessons integer not null default 0,
  total_blocks integer not null default 0,
  completed_blocks integer not null default 0,
  total_weight integer not null default 0,
  completed_weight integer not null default 0,
  progress_percentage smallint not null default 0 check (progress_percentage between 0 and 100),
  road_tests_passed integer not null default 0,
  road_tests_total integer not null default 0,
  -- The first lesson or road test not done, in course order (Gonasi's
  -- "continue"); null once all are.
  continue_level_id text references public.catalog_levels (id),
  is_completed boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (track_id, course_id),
  foreign key (track_id, user_id) references public.learner_tracks (id, user_id) on delete cascade
);
create index learner_course_progress_track_user_idx on public.learner_course_progress (track_id, user_id);
create index learner_course_progress_user_idx on public.learner_course_progress (user_id);
create index learner_course_progress_course_idx on public.learner_course_progress (course_id);
create index learner_course_progress_continue_idx on public.learner_course_progress (continue_level_id);

comment on table public.learner_lesson_attempts is 'Progress: one go at a theory lesson on one track (started, finished, score, stars, blocks answered, time).';
comment on table public.learner_lesson_progress is 'Progress: one theory lesson on one track, Gonasi''s way (block weight answered, of all; score; finished).';
comment on table public.learner_chapter_progress is 'Progress: one theory chapter on one track (its lessons by weight, lessons finished, road test passed).';
comment on table public.learner_course_progress is 'Progress: the theory course on one track (chapters, lessons, blocks, road tests; where to carry on).';

-- ── supabase/schemas/progress/tables/platform_daily_stats.sql
-- ===================================================
-- TABLE: public.platform_daily_stats (owner, 2026-11-30)
-- ===================================================
-- One row per Nairobi day, written by the nightly job: the platform's
-- numbers as they stood, kept for good (raw events go after 180 days). The
-- console's Insights read today live and earlier days from here.
create table public.platform_daily_stats (
  day date primary key,
  active_learners integer not null default 0,
  signups integer not null default 0,
  minutes integer not null default 0,
  attempts integer not null default 0,
  levels_done integer not null default 0,
  paying_learners integer not null default 0,
  ready_learners integer not null default 0,
  taken_at timestamptz not null default now()
);

comment on table public.platform_daily_stats is
  'The platform''s numbers per Nairobi day, snapshotted nightly and kept for good.';

-- ── supabase/schemas/ledger/enums/ledger_enums.sql
-- ===================================================
-- ENUMS: the ledger (owner, 2026-11-28: proper accounting)
-- ===================================================
create type public.ledger_account_type as enum ('asset', 'liability', 'equity', 'revenue', 'expense');

comment on type public.ledger_account_type is
  'An account''s class: assets and expenses grow by debits; liabilities, equity and revenue by credits (a contra account says so with its normal side).';

create type public.ledger_side as enum ('debit', 'credit');

comment on type public.ledger_side is
  'The side an account normally grows on.';

create type public.journal_kind as enum (
  'sale', 'recognition', 'payout', 'refund', 'chargeback', 'adjustment', 'reversal'
);

comment on type public.journal_kind is
  'What a journal entry records: a pass sold, revenue earned over a pass''s days, a Paystack payout, a refund, a chargeback, a manual adjusting entry, or the reversal of an earlier entry.';

-- ── supabase/schemas/ledger/tables/ledger_tables.sql
-- ===================================================
-- TABLES: the ledger (owner, 2026-11-28)
-- ===================================================
-- Double-entry books, on accrual: DriveRush's own book, and one book per
-- school that is the school's statement of account with DriveRush and
-- Paystack (not the school's own books). docs/schools/payments.md, "The books",
-- has the chart and the journal for every event.
--
-- Rules the database keeps (ledger/triggers):
--   - every entry balances: its debits equal its credits;
--   - entries and lines are never changed or removed: a correction is a
--     reversing entry (only a school's whole book goes with the school);
--   - the same event never posts twice (idempotency_key);
--   - nothing is dated inside a closed month (ledger_periods).
-- Clients never write here: private.post_entry is the one way in.

-- One per owner of accounts: DriveRush (school_id null) and each school.
create table public.ledger_books (
  id uuid primary key default gen_random_uuid(),
  school_id uuid unique references public.schools (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  created_at timestamptz not null default now()
);

-- At most one DriveRush book.
create unique index ledger_books_platform_idx
  on public.ledger_books ((school_id is null)) where school_id is null;

comment on table public.ledger_books is
  'Ledger books: DriveRush''s own (school_id null) and one statement book per school.';

-- The chart of accounts, per book.
create table public.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.ledger_books (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  name text not null check (char_length(name) between 2 and 80),
  type public.ledger_account_type not null,
  normal_side public.ledger_side not null,
  -- Shown in reports; an account off (VAT payable until DriveRush
  -- registers) takes no postings.
  is_active boolean not null default true,
  unique (book_id, code)
);

comment on table public.ledger_accounts is
  'The chart of accounts of each book: code, name, class and normal side.';

-- A journal entry: one event, two or more lines that balance.
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.ledger_books (id) on delete cascade,
  -- The book's school (null for DriveRush's), for row level security.
  school_id uuid references public.schools (id) on delete cascade,
  entry_date date not null,
  kind public.journal_kind not null,
  memo text not null check (char_length(memo) between 2 and 300),
  source_type text not null check (source_type in ('payment', 'settlement', 'schedule', 'manual', 'entry')),
  source_id uuid,
  idempotency_key text not null unique check (char_length(idempotency_key) between 3 and 200),
  reverses_entry_id uuid references public.journal_entries (id) on delete cascade,
  posted_by uuid references auth.users (id) on delete set null,
  posted_at timestamptz not null default now()
);

create index journal_entries_book_date_idx on public.journal_entries (book_id, entry_date);
create index journal_entries_school_idx on public.journal_entries (school_id);
create index journal_entries_reverses_idx on public.journal_entries (reverses_entry_id);
create index journal_entries_posted_by_idx on public.journal_entries (posted_by);
create index journal_entries_source_idx on public.journal_entries (source_type, source_id);

comment on table public.journal_entries is
  'Journal entries: one event each (sale, recognition, payout, refund, chargeback, adjustment, reversal). Never changed; corrected by reversal.';

-- The lines of an entry: a debit or a credit to one account. The payment,
-- branch and learner they are about are kept as plain ids, history that
-- outlives the rows.
create table public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.journal_entries (id) on delete cascade,
  book_id uuid not null references public.ledger_books (id) on delete cascade,
  school_id uuid references public.schools (id) on delete cascade,
  account_id uuid not null references public.ledger_accounts (id) on delete cascade,
  debit_kes numeric(14, 2) not null default 0 check (debit_kes >= 0),
  credit_kes numeric(14, 2) not null default 0 check (credit_kes >= 0),
  payment_id uuid,
  branch_id uuid,
  learner_user_id uuid,
  memo text check (memo is null or char_length(memo) between 1 and 300),
  check ((debit_kes > 0) <> (credit_kes > 0))
);

create index journal_lines_entry_idx on public.journal_lines (entry_id);
create index journal_lines_book_account_idx on public.journal_lines (book_id, account_id);
create index journal_lines_account_idx on public.journal_lines (account_id);
create index journal_lines_school_idx on public.journal_lines (school_id);
create index journal_lines_payment_idx on public.journal_lines (payment_id);

comment on table public.journal_lines is
  'Journal lines: a debit or a credit (KES, 2 decimals) to one account of the entry''s book.';

-- Months of every book. A closed month takes no entry dated inside it.
create table public.ledger_periods (
  month date primary key check (extract(day from month) = 1),
  closed_at timestamptz,
  closed_by uuid references auth.users (id) on delete set null,
  close_reason text check (close_reason is null or char_length(close_reason) between 2 and 300),
  reopened_at timestamptz,
  reopened_by uuid references auth.users (id) on delete set null,
  reopen_reason text check (reopen_reason is null or char_length(reopen_reason) between 2 and 300),
  updated_at timestamptz not null default now()
);

create index ledger_periods_closed_by_idx on public.ledger_periods (closed_by);
create index ledger_periods_reopened_by_idx on public.ledger_periods (reopened_by);

comment on table public.ledger_periods is
  'Accounting months: closed by DriveRush su (no entry dated inside), reopened with a reason.';

-- What DriveRush earns from a pass, earned day by day over the pass's own
-- days (accrual, IFRS 15): the unearned rest is a liability.
create table public.revenue_schedules (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments (id) on delete cascade,
  revenue_code text not null check (revenue_code in ('4010', '4020')),
  amount_kes numeric(14, 2) not null check (amount_kes > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  recognised_kes numeric(14, 2) not null default 0,
  status text not null default 'running' check (status in ('running', 'done', 'stopped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (recognised_kes >= 0 and recognised_kes <= amount_kes)
);

create index revenue_schedules_running_idx on public.revenue_schedules (status, ends_at);

comment on table public.revenue_schedules is
  'Each pass''s DriveRush share, earned straight-line over the pass''s days; the nightly job moves it from unearned to revenue.';

-- Paystack's payouts to a bank, imported each night: DriveRush's own
-- (school_id null) and each school's subaccount.
create table public.paystack_settlements (
  id uuid primary key default gen_random_uuid(),
  paystack_id text not null check (char_length(paystack_id) between 1 and 60),
  school_id uuid references public.schools (id) on delete cascade,
  subaccount_code text,
  amount_kes numeric(14, 2) not null check (amount_kes >= 0),
  fees_kes numeric(14, 2) not null default 0 check (fees_kes >= 0),
  settled_on date not null,
  status text not null check (char_length(status) between 2 and 30),
  -- What the sales it pays out say it should be, when Paystack lists them.
  expected_kes numeric(14, 2),
  payment_refs text[] not null default '{}',
  entry_id uuid references public.journal_entries (id) on delete set null,
  raw jsonb,
  imported_at timestamptz not null default now(),
  unique nulls not distinct (paystack_id, school_id)
);

create index paystack_settlements_school_idx on public.paystack_settlements (school_id);
create index paystack_settlements_entry_idx on public.paystack_settlements (entry_id);

comment on table public.paystack_settlements is
  'Paystack payouts to DriveRush''s and each school''s bank, imported nightly and posted as payouts.';

-- ── supabase/schemas/promos/enums/promo_enums.sql
-- ===================================================
-- ENUMS: promotions (exclusive liveries and paid ad slots)
-- ===================================================
-- Owner, 2026-12-03: DriveRush staff run up to 5 exclusive car liveries for
-- learners with no running school pass, and ad slots companies pay for.
-- Values change only together with the functions that write them.

-- Who pays: a driving school (it may lend its own live livery) or any other
-- company.
create type public.advertiser_kind as enum ('school', 'company');

-- An exclusive car livery (the learner's car and its roof board), or an ad
-- shown in the places of promo_slot.
create type public.promo_kind as enum ('livery', 'ad');

-- Where an ad shows. Each slot draws one picture of the promo's media:
--   billboard          media.billboard (1536 x 512)
--   shop_board         media.shop_board
--   roof_board         media.top_board (the board on a car's roof)
--   board_room_banner  media.banner (the classroom's banner)
--   lesson_card        media.logo (a card in a lesson, with the title)
create type public.promo_slot as enum (
  'billboard',
  'shop_board',
  'roof_board',
  'board_room_banner',
  'lesson_card'
);

-- What the promotions audit records (promo_audit_events).
create type public.promo_audit_action as enum (
  'advertiser_created',
  'advertiser_edited',
  'advertiser_archived',
  'advertiser_restored',
  'promo_created',
  'promo_edited',
  'promo_media_changed',
  'promo_activated',
  'promo_deactivated',
  'promo_archived',
  'promo_restored',
  'promo_deleted',
  'placement_on',
  'placement_off'
);

-- ── supabase/schemas/promos/functions/promo_media_checks.sql
-- ===================================================
-- FUNCTIONS: CHECKs for promotion media
-- ===================================================
-- Files in the promo-media bucket are named by content, like school-media:
--   <promo_id>/<kind>/<sha256, 16 hex>.<webp|png|jpg>
-- (kind: wrap, wrap_<vehicle>, top_board, billboard, shop_board, logo,
-- banner) so a path never changes meaning, is cached for a year, and only
-- ever points into its own promotion's folder. promos.media holds them:
--   { "wrap":       { "hi": path, "lo": path },            the saloon's wrap
--     "wrap_<vehicle>": { "hi": path, "lo": path },        another vehicle's
--       (hatchback, wagon, crossover, suv, pickup, van, lorry; optional,
--       the saloon's is the one a livery needs; owner 2026-12-04, Faras)
--     "top_board":  { path, width, height, metres: { width, height }, cut, edge },
--     "billboard":  { path, width, height },  "shop_board": { ... },
--     "logo":       { path, width, height },  "banner":     { ... } }
-- Listed before the promos tables: their CHECKs call these.

-- Access:  authenticated (a CHECK runs as the writer: staff write promos)
-- Guard:   public (a pure check of its arguments; reads no table)
-- Callers: CHECK on promos (through private.valid_promo_media)
create or replace function private.valid_promo_path(p_path text, p_promo_id uuid, p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path is not null
     and p_path ~ '^[0-9a-f-]{36}/(wrap|wrap_(hatchback|wagon|crossover|suv|pickup|van|lorry)|top_board|billboard|shop_board|logo|banner)/[0-9a-f]{16}\.(webp|png|jpg)$'
     and split_part(p_path, '/', 1) = p_promo_id::text
     and split_part(p_path, '/', 2) = p_kind;
$$;

-- Access:  authenticated (a CHECK runs as the writer: staff write promos)
-- Guard:   public (a pure check of its arguments; reads no table)
-- Callers: CHECK on promos (through private.valid_promo_media)
create or replace function private.valid_promo_ref(p_ref jsonb, p_promo_id uuid, p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_ref) = 'object'
     and private.valid_promo_path(p_ref ->> 'path', p_promo_id, p_kind)
     and jsonb_typeof(p_ref -> 'width') = 'number'
     and jsonb_typeof(p_ref -> 'height') = 'number'
     and (p_ref ->> 'width')::numeric between 1 and 8192
     and (p_ref ->> 'height')::numeric between 1 and 8192;
$$;

-- Every key a known slot, every value pointing into this promotion's folder.
--
-- Access:  authenticated (a CHECK runs as the writer: staff write promos)
-- Guard:   public (a pure check of its arguments; reads no table)
-- Callers: CHECK on promos
create or replace function private.valid_promo_media(p_media jsonb, p_promo_id uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_media) = 'object'
     and not exists (
       select 1 from jsonb_object_keys(p_media) as k
        where k not in ('wrap', 'wrap_hatchback', 'wrap_wagon', 'wrap_crossover',
                        'wrap_suv', 'wrap_pickup', 'wrap_van', 'wrap_lorry',
                        'top_board', 'billboard', 'shop_board', 'logo', 'banner')
     )
     -- Every wrap (the saloon's and each other vehicle's): hi and lo, both
     -- in this promotion's folder for that kind.
     and not exists (
       select 1 from jsonb_object_keys(p_media) as k
        where k like 'wrap%'
          and not (
            jsonb_typeof(p_media -> k) = 'object'
            and private.valid_promo_path(p_media -> k ->> 'hi', p_promo_id, k)
            and private.valid_promo_path(p_media -> k ->> 'lo', p_promo_id, k)
          )
     )
     and (not p_media ? 'top_board' or (
       private.valid_promo_ref(p_media -> 'top_board', p_promo_id, 'top_board')
       and jsonb_typeof(p_media #> '{top_board,metres}') = 'object'
       and coalesce((p_media #>> '{top_board,metres,width}')::numeric between 0.2 and 3, false)
       and coalesce((p_media #>> '{top_board,metres,height}')::numeric between 0.1 and 1.5, false)
       and coalesce((p_media #>> '{top_board,cut}')::numeric between 0 and 0.5, false)
       and coalesce(private.valid_hex_colour(p_media #>> '{top_board,edge}'), false)
     ))
     and (not p_media ? 'billboard' or private.valid_promo_ref(p_media -> 'billboard', p_promo_id, 'billboard'))
     and (not p_media ? 'shop_board' or private.valid_promo_ref(p_media -> 'shop_board', p_promo_id, 'shop_board'))
     and (not p_media ? 'logo' or private.valid_promo_ref(p_media -> 'logo', p_promo_id, 'logo'))
     and (not p_media ? 'banner' or private.valid_promo_ref(p_media -> 'banner', p_promo_id, 'banner'));
$$;

-- A file in some promotion's folder: what staff may write to promo-media.
--
-- Access:  authenticated (evaluated as the caller inside storage policies)
-- Guard:   public (a pure check of its argument; reads no table)
-- Callers: storage policies on promo-media (staff upload, replace, delete)
create or replace function private.is_promo_path(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name is not null
     and p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(wrap|wrap_(hatchback|wagon|crossover|suv|pickup|van|lorry)|top_board|billboard|shop_board|logo|banner)/[0-9a-f]{16}\.(webp|png|jpg)$';
$$;

revoke all on function private.valid_promo_path(text, uuid, text) from public;
revoke all on function private.valid_promo_ref(jsonb, uuid, text) from public;
revoke all on function private.valid_promo_media(jsonb, uuid) from public;
revoke all on function private.is_promo_path(text) from public;
grant execute on function private.valid_promo_path(text, uuid, text) to service_role;
grant execute on function private.valid_promo_ref(jsonb, uuid, text) to service_role;
grant execute on function private.valid_promo_media(jsonb, uuid) to service_role;
grant execute on function private.is_promo_path(text) to service_role;

comment on function private.valid_promo_path(text, uuid, text) is
  'CHECK: a promo-media path <promo_id>/<kind>/<16 hex>.<webp|png|jpg> in this promotion''s folder.';
comment on function private.valid_promo_ref(jsonb, uuid, text) is
  'CHECK: { path, width, height } pointing at this promotion''s media of one kind.';
comment on function private.valid_promo_media(jsonb, uuid) is
  'CHECK: a promotion''s media by slot (wrap, wrap_<vehicle>, top_board, billboard, shop_board, logo, banner), all in its own folder.';
comment on function private.is_promo_path(text) is
  'Storage policy: a promotion file <promo_id>/<kind>/<16 hex>.<webp|png|jpg>.';

-- ── supabase/schemas/promos/tables/advertisers.sql
-- ===================================================
-- TABLE: public.advertisers
-- ===================================================
-- Who pays DriveRush for a promotion (owner, 2026-12-03): a driving school
-- (school_id names it, and its livery promotion may lend the school's own
-- live livery art) or any other company. Staff only, from the console's
-- Promotions pages; never shown to learners except as a school's name.
-- Archived, never deleted: archiving one switches its promotions off.
create table public.advertisers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  kind public.advertiser_kind not null,
  school_id uuid references public.schools (id) on delete restrict,
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_email extensions.citext check (contact_email is null or contact_email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes text check (notes is null or char_length(notes) <= 2000),
  archived_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'school') = (school_id is not null))
);

-- One advertiser per school (a school pays as itself).
create unique index advertisers_school_idx on public.advertisers (school_id) where school_id is not null;
create index advertisers_name_idx on public.advertisers (lower(name));
create index advertisers_created_by_idx on public.advertisers (created_by);

comment on table public.advertisers is
  'Who pays for a promotion: a driving school or a company, with the deal''s contacts. Staff only.';

-- ── supabase/schemas/promos/tables/promos.sql
-- ===================================================
-- TABLE: public.promos
-- ===================================================
-- A promotion DriveRush staff run (owner, 2026-12-03): an exclusive car
-- livery (`livery`: the learner's saloon wrap and roof board, worn by
-- learners with no running school pass; at most 5 live at once) or an ad
-- (`ad`: pictures in the places promo_placements switches on). Every
-- picture is a promo-media path (`_private` checks in
-- promos/functions/promo_media_checks.sql), or, for a school's livery
-- promotion with use_school_livery, the school's own live livery.
--
-- Shown now = active, not archived, its advertiser not archived, and now
-- inside [starts_at, ends_at). active_promos() hands those to the app,
-- without the deal (paid_until, amount_kes) or anyone's contacts.
create table public.promos (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references public.advertisers (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60),
  title text not null check (char_length(btrim(title)) between 2 and 80),
  kind public.promo_kind not null,
  -- Brand colours: paint for big areas, ink for text on white.
  paint text not null default '#1f2937' check (private.valid_hex_colour(paint)),
  ink text not null default '#111827' check (private.valid_hex_colour(ink)),
  media jsonb not null default '{}'::jsonb check (private.valid_promo_media(media, id)),
  -- A school's livery promotion may wear the school's live livery (its
  -- saloon wrap and roof board) instead of uploading them again.
  use_school_livery boolean not null default false,
  active boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  -- How often it comes up against the others (1 to 10).
  weight smallint not null default 5 check (weight between 1 and 10),
  -- The deal, a record only (no payment flow): paid up to, and how much.
  paid_until date,
  amount_kes integer check (amount_kes is null or amount_kes between 0 and 100000000),
  archived_at timestamptz,
  -- The first time it was switched on: from then on it is archived, never deleted.
  first_active_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (not use_school_livery or kind = 'livery'),
  check (not (active and archived_at is not null))
);

create index promos_advertiser_idx on public.promos (advertiser_id);
create index promos_live_idx on public.promos (kind, starts_at) where active and archived_at is null;
create index promos_created_by_idx on public.promos (created_by);

comment on table public.promos is
  'An exclusive livery or an ad DriveRush runs: media as promo-media paths, dates, weight and the deal. Staff only; learners read active_promos().';
comment on column public.promos.amount_kes is
  'What the deal is worth, for the record. No payment flows through it.';

-- ── supabase/schemas/promos/tables/promo_placements.sql
-- ===================================================
-- TABLE: public.promo_placements
-- ===================================================
-- Where an ad shows (promo_slot), each switched on or off by staff. A slot
-- shows only while the promotion has the picture it draws
-- (private.promo_slot_media).
create table public.promo_placements (
  promo_id uuid not null references public.promos (id) on delete cascade,
  slot public.promo_slot not null,
  active boolean not null default true,
  primary key (promo_id, slot)
);

comment on table public.promo_placements is
  'The places an ad shows (billboard, shop board, roof board, classroom banner, lesson card). Staff only.';

-- ── supabase/schemas/promos/tables/promo_audit_events.sql
-- ===================================================
-- TABLE: public.promo_audit_events
-- ===================================================
-- Every change to an advertiser, a promotion or its placements: who, what,
-- and the columns that changed (from and to). Append-only, written by
-- triggers (private.audit_promo_change and friends) in the same
-- transaction, never by a client. No foreign keys on purpose: a deleted
-- promotion keeps its history.
create table public.promo_audit_events (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid,
  advertiser_id uuid,
  actor_id uuid references auth.users (id) on delete set null,
  action public.promo_audit_action not null,
  from_values jsonb not null default '{}'::jsonb check (jsonb_typeof(from_values) = 'object'),
  to_values jsonb not null default '{}'::jsonb check (jsonb_typeof(to_values) = 'object'),
  occurred_at timestamptz not null default clock_timestamp()
);

create index promo_audit_events_promo_idx
  on public.promo_audit_events (promo_id, occurred_at desc) where promo_id is not null;
create index promo_audit_events_advertiser_idx
  on public.promo_audit_events (advertiser_id, occurred_at desc) where advertiser_id is not null;
create index promo_audit_events_actor_idx on public.promo_audit_events (actor_id);
create index promo_audit_events_time_idx on public.promo_audit_events (occurred_at desc);

comment on table public.promo_audit_events is
  'The promotions audit: who changed an advertiser, a promotion or a placement, with from/to values. Append-only; staff read.';

-- ── supabase/schemas/leaderboards/tables/learner_points.sql
-- ===================================================
-- TABLES: points and leaderboards (owner, 2026-12-03)
-- ===================================================
-- Every 1% a learner scores is 10 points: a driving task's best score (0 to
-- 1,000, shown as a percentage) rounded to the percent and times 10, and a
-- theory lesson's best score (0 to 100) times 10. Points are a learner's,
-- not a track's: a task counts its best on any of their tracks, and a best
-- is never taken back (a reset or an ended pass leaves the points). This
-- week's points are what the bests rose by since Monday 00:00 in Nairobi:
-- a new best adds only the difference.
--
-- Written only by private.raise_points (from each event, by when it
-- happened) and private.refresh_learner_points (after every progress
-- refresh). No client reads them: the leaderboard functions show a name,
-- a school and points, never an id. The guide: docs/leaderboards.md.

-- One task or lesson for one learner: its best in points, ever, and what
-- the best was before the week in week_start began (week_base). The week's
-- gain is best - week_base while week_start is this week; an item untouched
-- this week gained nothing.
create table public.learner_point_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('board', 'theory')),
  -- A catalog challenge (board) or lesson level (theory).
  item_id text not null check (char_length(item_id) between 1 and 80),
  best smallint not null default 0 check (best between 0 and 1000),
  week_start date not null,
  week_base smallint not null default 0 check (week_base between 0 and 1000),
  best_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, item_id),
  check (week_base <= best)
);

-- A learner's points, all time: what the all-time boards rank.
create table public.learner_points (
  user_id uuid primary key references auth.users (id) on delete cascade,
  board_points integer not null default 0 check (board_points >= 0),
  theory_points integer not null default 0 check (theory_points >= 0),
  total_points integer generated always as (board_points + theory_points) stored,
  -- When the points last changed: on a tie, who got there first is shown first.
  changed_at timestamptz not null default now()
);
create index learner_points_board_idx on public.learner_points (board_points desc) where board_points > 0;
create index learner_points_theory_idx on public.learner_points (theory_points desc) where theory_points > 0;
create index learner_points_total_idx on public.learner_points (total_points desc) where total_points > 0;

-- A learner's points gained in one week (Monday, Nairobi): what the weekly
-- boards rank. A row per week a learner raised a best, kept as history.
create table public.learner_points_week (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  board_gain integer not null default 0 check (board_gain >= 0),
  theory_gain integer not null default 0 check (theory_gain >= 0),
  total_gain integer generated always as (board_gain + theory_gain) stored,
  changed_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
create index learner_points_week_board_idx on public.learner_points_week (week_start, board_gain desc);
create index learner_points_week_theory_idx on public.learner_points_week (week_start, theory_gain desc);
create index learner_points_week_total_idx on public.learner_points_week (week_start, total_gain desc);

comment on table public.learner_point_items is
  'Points: one task or lesson for one learner, its best in points ever and before this week.';
comment on table public.learner_points is
  'Points: a learner''s points, all time (board, theory, both), for the leaderboards.';
comment on table public.learner_points_week is
  'Points: a learner''s points gained in one Nairobi week (from Monday), for the weekly leaderboards.';

-- ── supabase/schemas/referrals/tables/referral_rewards.sql
-- ===================================================
-- TABLE: public.referral_rewards
-- ===================================================
-- The free days a learner earned by inviting a friend (owner, 2026-12-03:
-- "when an invited friend buys a pass, the inviter gets 7 free days"). One
-- row per friend, ever, made in the same transaction as the friend's first
-- settled payment (private.reward_referral, from settle_payment): paid only
-- on a real purchase, so it cannot be gamed. The days are a pass on the
-- inviter's own track (learner_subscriptions, source referral).
--
-- Append-only: a refund of the friend's payment only marks it reversed
-- (reversed_at, reason) and takes back the days still to come
-- (private.reverse_referral, from refund_payment). Rows go only with the
-- inviter's account.
create table public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references auth.users (id) on delete cascade,
  -- Null once the friend's account is removed (the days stay earned).
  friend_id uuid unique references auth.users (id) on delete set null,
  payment_id uuid references public.payments (id) on delete set null,
  subscription_id uuid references public.learner_subscriptions (id) on delete set null,
  days integer not null check (days between 1 and 60),
  granted_at timestamptz not null default now(),
  reversed_at timestamptz,
  reason text check (reason is null or char_length(reason) between 2 and 200),
  check (friend_id is null or friend_id <> inviter_id),
  check ((reversed_at is null) = (reason is null))
);

create index referral_rewards_inviter_idx on public.referral_rewards (inviter_id, granted_at);
create index referral_rewards_payment_idx on public.referral_rewards (payment_id);
create index referral_rewards_subscription_idx on public.referral_rewards (subscription_id);
-- The console's numbers over a period (admin_referral_stats).
create index referral_rewards_granted_idx on public.referral_rewards (granted_at);

comment on table public.referral_rewards is
  'Free days earned by inviting a friend who bought a pass: one per friend, append-only, reversed on a refund.';

-- ── supabase/schemas/profiles/functions/platform_roles.sql
-- ===================================================
-- FUNCTIONS: platform role checks
-- ===================================================
-- Read user_roles directly (not the token's user_role claim), so a revoked
-- role stops working at once, and only on a password or Google session.

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.is_staff, private.is_su
create or replace function private.has_platform_role(p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.signed_in_for_staff()
     and exists (
       select 1 from public.user_roles as r
        where r.user_id = auth.uid() and r.role = any (p_roles)
     );
$$;

-- Access:  authenticated (evaluated as the caller inside policies and functions)
-- Guard:   public (answers for the caller's own roles)
-- Callers: RLS policies on every table; every admin_* and school_* function
create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_platform_role(array['driverush_su', 'driverush_admin']::public.app_role[]);
$$;

-- Access:  authenticated (evaluated as the caller inside policies and functions)
-- Guard:   public (answers for the caller's own roles)
-- Callers: RLS policies (user_roles); grant_platform_role, revoke_platform_role
create or replace function private.is_su()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_platform_role(array['driverush_su']::public.app_role[]);
$$;

revoke all on function private.has_platform_role(public.app_role[]) from public;
revoke all on function private.is_staff() from public;
revoke all on function private.is_su() from public;
grant execute on function private.has_platform_role(public.app_role[]) to service_role;
grant execute on function private.is_staff() to service_role;
grant execute on function private.is_su() to service_role;

comment on function private.has_platform_role(public.app_role[]) is
  'Whether the caller holds one of these platform roles, on a password or Google session.';
comment on function private.is_staff() is
  'Whether the caller is DriveRush su or admin (password or Google session).';
comment on function private.is_su() is
  'Whether the caller is DriveRush su (password or Google session).';

-- ── supabase/schemas/profiles/functions/custom_access_token_hook.sql
-- ===================================================
-- FUNCTION: public.custom_access_token_hook
-- ===================================================
-- Supabase Auth runs this before it issues a token. It writes the highest
-- platform role the account holds into the user_role claim, downgraded to
-- `user` unless the session signed in with a password or Google and then
-- its second step, an authenticator code (aal2; private.signed_in_for_staff
-- has the same rule), so an emailed code never
-- carries a console role. The claim is for the app's
-- routing only; the database checks user_roles itself (private.is_staff).
--
-- Access:  auth_hook
-- Guard:   none (the grant is the gate)
-- Callers: Supabase Auth (access token hook)
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_claims jsonb := event -> 'claims';
  v_role public.app_role;
begin
  select r.role into v_role
    from public.user_roles as r
   where r.user_id = (event ->> 'user_id')::uuid
   order by case r.role
     when 'driverush_su' then 1
     when 'driverush_admin' then 2
     else 3
   end
   limit 1;

  if v_role in ('driverush_su', 'driverush_admin')
     and not exists (
       select 1
         from jsonb_array_elements(
                case when jsonb_typeof(v_claims -> 'amr') = 'array'
                     then v_claims -> 'amr'
                     else '[]'::jsonb
                end
              ) as m
        where m ->> 'method' in ('password', 'oauth')
     )
     -- Then the second step (owner, 2026-12-06): an authenticator code.
     or coalesce(v_claims ->> 'aal', 'aal1') <> 'aal2' then
    v_role := 'user';
  end if;

  v_claims := jsonb_set(v_claims, '{user_role}', coalesce(to_jsonb(v_role), 'null'::jsonb));
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

revoke all on function public.custom_access_token_hook(jsonb) from public;
grant execute on function public.custom_access_token_hook(jsonb) to service_role;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;

comment on function public.custom_access_token_hook(jsonb) is
  'Supabase Auth hook: adds the highest platform role as user_role (console roles only on a password or Google session with its second step).';

-- ── supabase/schemas/schools/functions/school_access.sql
-- ===================================================
-- FUNCTIONS: who the caller is to a school
-- ===================================================
-- Owner-rights so policies can ask them without reading school_members
-- through its own policy (which would recurse). Each answers only for the
-- caller (auth.uid()).

-- Access:  authenticated (evaluated as the caller inside policies and functions)
-- Guard:   public (answers for the caller)
-- Callers: RLS policies (schools, school_members, school_member_invites, billing); school_* functions
create or replace function private.is_school_owner(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.school_members as m
     where m.school_id = p_school_id and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

-- Access:  authenticated (evaluated as the caller inside policies and functions)
-- Guard:   public (answers for the caller)
-- Callers: RLS policies (schools, school_branches, school_members, school_member_branches)
create or replace function private.is_school_member(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.school_members as m
     where m.school_id = p_school_id and m.user_id = auth.uid()
  );
$$;

-- The schools the caller runs (owner or admin). For RLS policies as
-- `school_id in (select private.my_school_ids())`: evaluated once per query,
-- not once per row, so a school's list of thousands of links stays fast.
--
-- Access:  authenticated (evaluated as the caller inside policies)
-- Guard:   public (answers for the caller)
-- Callers: RLS policies (school_student_links)
create or replace function private.my_school_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.school_id from public.school_members as m where m.user_id = auth.uid();
$$;

-- The schools the caller owns, for policies on what only an owner reads (the
-- school's audit trail): evaluated once per query.
--
-- Access:  authenticated (evaluated as the caller inside policies)
-- Guard:   public (answers for the caller)
-- Callers: RLS policies (school_audit_events, billing, ledger)
create or replace function private.my_owned_school_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.school_id from public.school_members as m
   where m.user_id = auth.uid() and m.role = 'owner';
$$;

-- Whether the caller works for this branch's school: its owner or any of its
-- admins. An admin is still assigned to branches (school_member_branches),
-- but that is only their default; they see and run every branch of their
-- school (owner, 2026-11-30). Staff are not included (callers add
-- is_staff themselves).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.can_manage_branch
create or replace function private.can_see_branch(p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.school_branches as b
      join public.school_members as m on m.school_id = b.school_id and m.user_id = auth.uid()
     where b.id = p_branch_id
  );
$$;

-- Whether the caller owns this school and it is running (active): the
-- owner of a suspended or archived school still reads it, but changes
-- nothing until DriveRush opens it again (the pen test, 2026-11-28).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.can_manage_school, school_set_pass_price, school dashboard bank (server)
create or replace function private.owns_open_school(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_school_owner(p_school_id)
     and exists (select 1 from public.schools as s
                  where s.id = p_school_id and s.status = 'active');
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_create_branch, school_update_branch, school_add_admin, school_set_admin_branches (+2)
create or replace function private.can_manage_school(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() or private.owns_open_school(p_school_id);
$$;

-- Who may add, move, release or withdraw a student in this branch: the
-- school's own people (its owner, or any of its admins: an admin runs every
-- branch, owner 2026-11-30). Not DriveRush
-- staff (owner, 2026-11-28): staff help a school set up its branches and
-- team, but its learners are the school's alone. Staff still read them.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_add_student, school_release_student, school_cancel_student_invite, school_move_student_branch
create or replace function private.can_manage_branch(p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_see_branch(p_branch_id)
     and exists (select 1 from public.school_branches as b
                   join public.schools as s on s.id = b.school_id
                  where b.id = p_branch_id and s.status = 'active');
$$;

-- Whether the caller has a link with this school that is waiting or
-- running, so a learner can read the name and branch of a school that added
-- them. A declined, withdrawn or ended link reads nothing (the pen test,
-- 2026-11-28).
--
-- Access:  authenticated (evaluated as the caller inside policies and functions)
-- Guard:   public (answers for the caller)
-- Callers: RLS policies (schools, school_branches)
create or replace function private.has_school_link(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.school_student_links as l
     where l.school_id = p_school_id and l.user_id = auth.uid()
       and l.status in ('pending', 'active')
  );
$$;

-- Whether a school is public: the one public fact about a school that
-- decides whether its profile and live livery are shown to everyone. It is
-- active, and its owner has made it ready (owner, 2026-11-28): a logo, a
-- tagline or about text, and at least one open branch. DriveRush staff hand a
-- school over with only its name and livery; until its owner fills these in
-- there is no half-empty school on the site or the board.
-- `app/database/schools/readiness.ts` says the same to the owner and the console.
--
-- Access:  anon (evaluated as any caller inside policies, guests included)
-- Guard:   public (a public fact; no row of schools is returned)
-- Callers: RLS policies (school_profiles, school_liveries)
create or replace function private.is_active_school(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.schools as s
     where s.id = p_school_id and s.status = 'active'
       and exists (
         select 1 from public.school_profiles as p
          where p.school_id = s.id
            and p.logo is not null
            and (p.tagline is not null or p.about is not null)
       )
       and exists (
         select 1 from public.school_branches as b
          where b.school_id = s.id and b.is_active
       )
  );
$$;

revoke all on function private.is_active_school(uuid) from public;
grant execute on function private.is_active_school(uuid) to service_role;
comment on function private.is_active_school(uuid) is
  'Whether this school is public: active, with a logo, a tagline or about text and an open branch (its profile and live livery are shown to everyone).';

revoke all on function private.is_school_owner(uuid) from public;
revoke all on function private.is_school_member(uuid) from public;
revoke all on function private.can_see_branch(uuid) from public;
revoke all on function private.owns_open_school(uuid) from public;
revoke all on function private.can_manage_school(uuid) from public;
revoke all on function private.can_manage_branch(uuid) from public;
revoke all on function private.has_school_link(uuid) from public;
revoke all on function private.my_school_ids() from public;
revoke all on function private.my_owned_school_ids() from public;
grant execute on function private.is_school_owner(uuid) to service_role;
grant execute on function private.is_school_member(uuid) to service_role;
grant execute on function private.can_see_branch(uuid) to service_role;
grant execute on function private.owns_open_school(uuid) to service_role;
grant execute on function private.can_manage_school(uuid) to service_role;
grant execute on function private.can_manage_branch(uuid) to service_role;
grant execute on function private.has_school_link(uuid) to service_role;
grant execute on function private.my_school_ids() to service_role;
grant execute on function private.my_owned_school_ids() to service_role;

comment on function private.is_school_owner(uuid) is
  'Whether the caller owns this school (is its school su).';
comment on function private.is_school_member(uuid) is
  'Whether the caller is this school''s owner or one of its admins.';
comment on function private.my_school_ids() is
  'The schools the caller runs (owner or admin), for policies: school_id in (select private.my_school_ids()).';
comment on function private.my_owned_school_ids() is
  'The schools the caller owns, for policies: school_id in (select private.my_owned_school_ids()).';
comment on function private.can_see_branch(uuid) is
  'Whether the caller works for this branch''s school: its owner or any of its admins (an admin''s assigned branches are only their default).';
comment on function private.owns_open_school(uuid) is
  'Whether the caller owns this school and it is active (a paused school''s owner reads, never changes).';
comment on function private.can_manage_school(uuid) is
  'Whether the caller may run this school: DriveRush staff, or its owner while it is active.';
comment on function private.can_manage_branch(uuid) is
  'Whether the caller may add and release students in this branch: its school''s owner or any of its admins, while the school is active (never staff).';
comment on function private.has_school_link(uuid) is
  'Whether the caller has a waiting or running student link with this school.';

-- ── supabase/schemas/schools/functions/admin_limit.sql
-- ===================================================
-- FUNCTIONS: at most 50 admins per school
-- ===================================================
-- Admins are school_members with role admin plus pending admin invites; the
-- owner does not count. Each check locks the school row first, so two adds at
-- once cannot both take the 50th place. Refuses with SQLSTATE P0001,
-- message 'admin_limit'.

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.enforce_member_admin_limit, private.enforce_invite_admin_limit
create or replace function private.assert_admin_room(p_school_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform 1 from public.schools where id = p_school_id for update;

  select (select count(*) from public.school_members
           where school_id = p_school_id and role = 'admin')
       + (select count(*) from public.school_member_invites
           where school_id = p_school_id and role = 'admin' and status = 'pending'
             and expires_at > now())
    into v_count;

  if v_count >= 50 then
    raise exception 'admin_limit' using
      errcode = 'P0001',
      detail = 'A school has at most 50 admins (pending invites count).';
  end if;
end;
$$;

-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on school_members
create or replace function private.enforce_member_admin_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role = 'admin' and (tg_op = 'INSERT' or old.role is distinct from 'admin') then
    perform private.assert_admin_room(new.school_id);
  end if;
  return new;
end;
$$;

-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on school_member_invites
create or replace function private.enforce_invite_admin_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role = 'admin' and new.status = 'pending'
     and (tg_op = 'INSERT' or old.status is distinct from 'pending' or old.role is distinct from 'admin') then
    perform private.assert_admin_room(new.school_id);
  end if;
  return new;
end;
$$;

revoke all on function private.assert_admin_room(uuid) from public;
revoke all on function private.enforce_member_admin_limit() from public;
revoke all on function private.enforce_invite_admin_limit() from public;
grant execute on function private.assert_admin_room(uuid) to service_role;
grant execute on function private.enforce_member_admin_limit() to service_role;
grant execute on function private.enforce_invite_admin_limit() to service_role;

comment on function private.assert_admin_room(uuid) is
  'Refuses (P0001 admin_limit) when the school already has 50 admins, counting pending admin invites.';
comment on function private.enforce_member_admin_limit() is
  'Trigger: a new or promoted school admin must fit within the 50.';
comment on function private.enforce_invite_admin_limit() is
  'Trigger: a pending admin invite must fit within the 50.';

-- ── supabase/schemas/audit/functions/audit.sql
-- ===================================================
-- FUNCTIONS: the school's audit trail
-- ===================================================
-- private.audit writes one row, inside the function that made the change.
-- school_student_history and school_activity read it back, by role.

-- Who the actor is in this school, as they are now: its owner or an admin,
-- DriveRush staff, a learner (anyone else signed in), or the system.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.audit
create or replace function private.audit_role(p_school_id uuid, p_actor uuid)
returns public.audit_actor_role
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_actor is null then 'system'::public.audit_actor_role
    when exists (select 1 from public.school_members as m
                  where m.school_id = p_school_id and m.user_id = p_actor and m.role = 'owner')
      then 'owner'
    when exists (select 1 from public.school_members as m
                  where m.school_id = p_school_id and m.user_id = p_actor and m.role = 'admin')
      then 'admin'
    when exists (select 1 from public.user_roles as r
                  where r.user_id = p_actor and r.role in ('driverush_su', 'driverush_admin'))
      then 'staff'
    else 'learner'
  end;
$$;

-- Records one thing done in a school. Called by the function that did it,
-- in the same transaction (a change that rolls back leaves no trace). The
-- actor is the caller unless given (a payment settled by the webhook names
-- the learner who paid). The role is the actor's as it is now: an owner who
-- steps down is recorded as the owner for what they did as one.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; only other functions call it)
-- Callers: every function that changes a school (students, team, branches, profile, price, bank, payments)
create or replace function private.audit(
  p_school_id uuid,
  p_action public.school_audit_action,
  p_branch_id uuid default null,
  p_link_id uuid default null,
  p_member_id uuid default null,
  p_subject_user_id uuid default null,
  p_detail jsonb default '{}'::jsonb,
  p_actor uuid default null,
  p_actor_role public.audit_actor_role default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := coalesce(p_actor, auth.uid());
  v_id uuid;
  v_detail jsonb := coalesce(p_detail, '{}'::jsonb);
  v_bulk text := current_setting('driverush.audit_bulk', true);
begin
  -- Students added in one go carry the batch, so one notification can
  -- stand for the whole class.
  if v_bulk is not null and v_bulk <> '' and p_action = 'student_invited' then
    v_detail := v_detail || jsonb_build_object('bulk', v_bulk);
  end if;
  insert into public.school_audit_events
    (school_id, branch_id, actor_id, actor_role, action, student_link_id, member_id, subject_user_id, detail)
  values
    (p_school_id, p_branch_id, v_actor,
     coalesce(p_actor_role, private.audit_role(p_school_id, v_actor)),
     p_action, p_link_id, p_member_id, p_subject_user_id, v_detail)
  returning id into v_id;
  return v_id;
end;
$$;

-- A student's history on their page: everything done about them, oldest
-- first, with who did it. Any of the school's people (an admin reads every
-- student's history, not only their own actions) and staff.
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (is_school_member or is_staff; the link must be the school's)
-- Callers: school dashboard (student page), console
create or replace function private.school_student_history(p_school_id uuid, p_link_id uuid)
returns table (
  event_id uuid,
  action public.school_audit_action,
  actor_role public.audit_actor_role,
  actor_name text,
  branch_name text,
  detail jsonb,
  occurred_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.school_student_links
                  where id = p_link_id and school_id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
    select e.id, e.action, e.actor_role,
           -- Learners and the system are not named to the school by email.
           case when e.actor_role in ('owner', 'admin', 'staff')
                then coalesce(nullif(btrim(p.full_name), ''), u.email::text)
           end,
           b.name, e.detail, e.occurred_at
      from public.school_audit_events as e
      left join auth.users as u on u.id = e.actor_id
      left join public.profiles as p on p.id = e.actor_id
      left join public.school_branches as b on b.id = e.branch_id
     where e.school_id = p_school_id and e.student_link_id = p_link_id
     order by e.occurred_at, e.id
     limit 200;
end;
$$;

-- The school's activity, newest first, filtered and paged (the dashboard's
-- Activity page and the console's). The owner and staff read all of it; an
-- admin reads what they did themselves (owner, 2026-11-30).
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (owner or staff: every row; admin: their own rows only)
-- Callers: school dashboard (Activity), console (school's Activity tab)
create or replace function private.school_activity(
  p_school_id uuid,
  p_actor_id uuid default null,
  p_action text default null,
  p_branch_id uuid default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  event_id uuid,
  action public.school_audit_action,
  actor_id uuid,
  actor_role public.audit_actor_role,
  actor_name text,
  branch_name text,
  student_link_id uuid,
  student_email text,
  member_name text,
  detail jsonb,
  occurred_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_all boolean := private.is_school_owner(p_school_id) or private.is_staff();
  v_self uuid := auth.uid();
begin
  if not (v_all or private.is_school_member(p_school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_action is not null
     and not p_action = any (enum_range(null::public.school_audit_action)::text[]) then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  -- The page picked from the events alone (school_audit_events_school_idx,
  -- newest first), then the names joined for its rows only. The count stops
  -- at 10,000 (`total_count` 10001 means more): the trail only grows.
  return query
  with matched as (
    select e.id, e.occurred_at
      from public.school_audit_events as e
     where e.school_id = p_school_id
       and (v_all or e.actor_id = v_self)
       and (p_actor_id is null or e.actor_id = p_actor_id)
       and (p_action is null or e.action::text = p_action)
       and (p_branch_id is null or e.branch_id = p_branch_id)
  ), counted as (
    select count(*) as n from (select 1 from matched limit 10001) as c
  ), page as (
    select m.id, m.occurred_at from matched as m
     order by m.occurred_at desc, m.id desc
     limit least(greatest(coalesce(p_limit, 25), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select r.id, r.action, r.actor_id, r.actor_role,
         case when r.actor_role in ('owner', 'admin', 'staff')
              then coalesce(nullif(btrim(p.full_name), ''), u.email::text)
         end,
         b.name, r.student_link_id, l.email::text,
         -- The admin an event is about: through their membership, or (once
         -- they have left) the person themselves.
         case when r.action::text like 'admin\_%' or r.action = 'owner_changed'
              then coalesce(nullif(btrim(mp.full_name), ''), mu.email::text,
                            nullif(btrim(sp.full_name), ''), su.email::text,
                            r.detail ->> 'email')
         end,
         r.detail, r.occurred_at,
         (select c.n from counted as c)
    from page as g
    join public.school_audit_events as r on r.id = g.id
    left join auth.users as u on u.id = r.actor_id
    left join public.profiles as p on p.id = r.actor_id
    left join public.school_branches as b on b.id = r.branch_id
    left join public.school_student_links as l on l.id = r.student_link_id
    left join public.school_members as m on m.id = r.member_id
    left join auth.users as mu on mu.id = m.user_id
    left join public.profiles as mp on mp.id = m.user_id
    left join auth.users as su on su.id = r.subject_user_id
    left join public.profiles as sp on sp.id = r.subject_user_id
   order by g.occurred_at desc, g.id desc;
end;
$$;

-- Public wrappers (security invoker; the private bodies check the caller).

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body checks membership and the link)
-- Callers: school dashboard (student page), console
create or replace function public.school_student_history(p_school_id uuid, p_link_id uuid)
returns table (
  event_id uuid,
  action public.school_audit_action,
  actor_role public.audit_actor_role,
  actor_name text,
  branch_name text,
  detail jsonb,
  occurred_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_student_history(p_school_id, p_link_id);
$$;

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body: owner or staff every row, an admin their own)
-- Callers: school dashboard (Activity), console
create or replace function public.school_activity(
  p_school_id uuid,
  p_actor_id uuid default null,
  p_action text default null,
  p_branch_id uuid default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  event_id uuid,
  action public.school_audit_action,
  actor_id uuid,
  actor_role public.audit_actor_role,
  actor_name text,
  branch_name text,
  student_link_id uuid,
  student_email text,
  member_name text,
  detail jsonb,
  occurred_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_activity(p_school_id, p_actor_id, p_action, p_branch_id, p_limit, p_offset);
$$;

revoke all on function private.audit_role(uuid, uuid) from public;
revoke all on function private.audit(uuid, public.school_audit_action, uuid, uuid, uuid, uuid, jsonb, uuid, public.audit_actor_role) from public;
revoke all on function private.school_student_history(uuid, uuid) from public;
revoke all on function private.school_activity(uuid, uuid, text, uuid, integer, integer) from public;
revoke all on function public.school_student_history(uuid, uuid) from public;
revoke all on function public.school_activity(uuid, uuid, text, uuid, integer, integer) from public;
grant execute on function private.audit_role(uuid, uuid) to service_role;
grant execute on function private.audit(uuid, public.school_audit_action, uuid, uuid, uuid, uuid, jsonb, uuid, public.audit_actor_role) to service_role;
grant execute on function private.school_student_history(uuid, uuid) to service_role;
grant execute on function private.school_activity(uuid, uuid, text, uuid, integer, integer) to service_role;
grant execute on function public.school_student_history(uuid, uuid) to service_role;
grant execute on function public.school_activity(uuid, uuid, text, uuid, integer, integer) to service_role;

comment on function private.audit_role(uuid, uuid) is
  'The actor''s role in this school as it is now: owner, admin, staff, learner or system.';
comment on function private.audit(uuid, public.school_audit_action, uuid, uuid, uuid, uuid, jsonb, uuid, public.audit_actor_role) is
  'Records one thing done in a school, in the transaction that did it (the audit trail).';
comment on function private.school_student_history(uuid, uuid) is
  'A student''s history for the school''s people and staff: everything done about them, oldest first.';
comment on function private.school_activity(uuid, uuid, text, uuid, integer, integer) is
  'The school''s activity, newest first: every row for the owner and staff, an admin''s own rows for an admin.';
comment on function public.school_student_history(uuid, uuid) is
  'A student''s history on their page (school owner, branch admin or staff).';
comment on function public.school_activity(uuid, uuid, text, uuid, integer, integer) is
  'The school''s activity, filtered and paged (owner and staff: all; an admin: their own).';

-- ── supabase/schemas/audit/functions/platform_audit.sql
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
-- Callers: admin_set_plan_price, admin_set_school_pass_terms, admin_create_price_offer, admin_stop_price_offer, admin_grant_time, settle_payment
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

-- ── supabase/schemas/students/functions/link_lifecycle.sql
-- ===================================================
-- FUNCTIONS: starting and ending a school-learner link
-- ===================================================
-- Every status change of school_student_links goes through these. A learner
-- joins a school by paying its pass (owner, 2026-11-30): settle_payment
-- enrols them on the invite, and the enrolment is the school's view of the
-- learner's track for that school (it stays after the pass ends, read-only,
-- until the school releases them or they leave).

-- The confirmed account with this email, if any. Only a confirmed address
-- matches, so nobody claims a school link by typing someone else's email.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_add_admin, private.set_school_owner, school_resend_member_invite
create or replace function private.confirmed_user_id(p_email extensions.citext)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users as u
   where u.email::extensions.citext = p_email
     and u.email_confirmed_at is not null
   limit 1;
$$;

-- The caller's own email, if confirmed: how a learner finds the schools
-- waiting for them (an invite carries no account until they join).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; answers for the caller only)
-- Callers: learner_accept_school_link, learner_decline_school_link, my_school_invites, my_entitlement, my_pass_offers
create or replace function private.my_confirmed_email()
returns extensions.citext
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::extensions.citext from auth.users as u
   where u.id = auth.uid() and u.email_confirmed_at is not null;
$$;

-- Enrols the learner on a pending invite now (they paid its school).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.settle_payment, learner_accept_school_link
create or replace function private.activate_link(p_link_id uuid, p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.school_student_links
     set status = 'active', user_id = p_user_id, starts_at = now()
   where id = p_link_id and status = 'pending';

  if not found then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
end;
$$;

-- Ends an enrolment now (released or left). The learner keeps their pass and
-- its track; the school stops seeing them.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_release_student, learner_leave_school
create or replace function private.end_link(p_link_id uuid, p_reason public.link_end_reason)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.school_student_links
     set status = 'ended', end_reason = p_reason, ended_at = now()
   where id = p_link_id and status = 'active';

  if not found then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function private.confirmed_user_id(extensions.citext) from public;
revoke all on function private.my_confirmed_email() from public;
revoke all on function private.activate_link(uuid, uuid) from public;
revoke all on function private.end_link(uuid, public.link_end_reason) from public;
grant execute on function private.confirmed_user_id(extensions.citext) to service_role;
grant execute on function private.my_confirmed_email() to service_role;
grant execute on function private.activate_link(uuid, uuid) to service_role;
grant execute on function private.end_link(uuid, public.link_end_reason) to service_role;

comment on function private.confirmed_user_id(extensions.citext) is
  'The confirmed account with this email, or null. Unconfirmed addresses never match.';
comment on function private.my_confirmed_email() is
  'The caller''s email if confirmed, else null.';
comment on function private.activate_link(uuid, uuid) is
  'Enrols the learner on a pending invite now (they paid its school).';
comment on function private.end_link(uuid, public.link_end_reason) is
  'Ends an enrolment now (released or left).';

-- ── supabase/schemas/billing/functions/learner_tracks.sql
-- ===================================================
-- FUNCTIONS: a learner's progress tracks (owner, 2026-11-30)
-- ===================================================
-- One own track per learner, one per school they paid for. A track's pass is
-- worked out from its passes (learner_subscriptions.track_id), never stored
-- on the track. The latest chosen_at is the track the app loads.

-- The stores kept per track: the board course (its levels and mock tests).
-- Every other store lives on the own track only.
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: private.can_write_progress, private.copy_track_progress, school_student_progress
create or replace function private.track_stores()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['board', 'board-lessons']::text[];
$$;

-- The learner's own track, made if it is missing (every account gets one at
-- sign-up; this keeps the payment flow safe for accounts made before).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.handle_new_user, private.settle_payment, private.my_entitlement
create or replace function private.ensure_own_track(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.learner_tracks
   where user_id = p_user_id and school_id is null;
  if v_id is null then
    insert into public.learner_tracks (user_id, chosen_at)
    values (p_user_id, now() - interval '1 second')
    on conflict (user_id) where school_id is null do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.learner_tracks
       where user_id = p_user_id and school_id is null;
    end if;
  end if;
  return v_id;
end;
$$;

-- The track the learner chose last (their own track if they never chose).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.my_entitlement, private.my_tracks, private.settle_payment
create or replace function private.chosen_track_id(p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id from public.learner_tracks as t
   where t.user_id = p_user_id
   order by t.chosen_at desc, t.created_at desc
   limit 1;
$$;

-- Whether a pass on this track is running now.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.can_write_progress, private.my_tracks, private.my_entitlement, school_student_progress
create or replace function private.track_running(p_track_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.learner_subscriptions as s
     where s.track_id = p_track_id and s.status = 'active'
       and s.starts_at <= now() and s.ends_at > now()
  );
$$;

-- Whether a pass on this track was running at that moment: progress made
-- offline on a school's pass counts if the pass ran when it was made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ingest_learner_events
create or replace function private.track_running_at(p_track_id uuid, p_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.learner_subscriptions as s
     where s.track_id = p_track_id and s.status = 'active'
       and s.starts_at <= p_at and s.ends_at > p_at
  );
$$;

-- When the track's passes run out (the last end, in the past once they have),
-- or null if it never had a pass.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.my_tracks, private.my_entitlement, private.settle_payment, school_student_progress
create or replace function private.track_pass_ends_at(p_track_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(s.ends_at) from public.learner_subscriptions as s
   where s.track_id = p_track_id and s.status = 'active';
$$;

-- Whether the caller may save this store on this track: any store on their
-- own track; on a school track only the board course, and only while a pass
-- on it runs (an ended pass's progress is read-only).
--
-- Access:  authenticated (evaluated as the caller inside policies)
-- Guard:   self (answers for auth.uid()'s own tracks only)
-- Callers: RLS policies (learner_progress)
create or replace function private.can_write_progress(p_track_id uuid, p_store text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.learner_tracks as t
     where t.id = p_track_id and t.user_id = auth.uid()
       and (t.school_id is null
            or (p_store = any (private.track_stores()) and private.track_running(t.id)))
  );
$$;

-- Copies the board course of one track onto a new one (a new school track
-- starts from where the learner was). Rows already there are kept.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.settle_payment
create or replace function private.copy_track_progress(p_from uuid, p_to uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.learner_progress (user_id, track_id, store, data, version)
  select lp.user_id, p_to, lp.store, lp.data, lp.version
    from public.learner_progress as lp
   where lp.track_id = p_from and lp.store = any (private.track_stores())
  on conflict (track_id, store) do nothing;
$$;

-- The caller's tracks, for the pass switcher and "you already have a pass":
-- each with its school, its pass and whether it is the chosen one. The own
-- track first, then schools by name.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid() only)
-- Callers: web (learner session): the account menu, /pass
create or replace function private.my_tracks()
returns table (
  track_id uuid,
  school_id uuid,
  school_name text,
  school_slug text,
  branch_name text,
  pass_ends_at timestamptz,
  running boolean,
  writable boolean,
  chosen boolean,
  enrolled boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_chosen uuid;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_chosen := private.chosen_track_id(v_uid);
  return query
    select t.id, s.id, s.name, s.slug, b.name,
           private.track_pass_ends_at(t.id),
           private.track_running(t.id),
           t.school_id is null or private.track_running(t.id),
           t.id = v_chosen,
           l.id is not null
      from public.learner_tracks as t
      left join public.schools as s on s.id = t.school_id
      left join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = v_uid and l.status = 'active'
      left join public.school_branches as b on b.id = l.branch_id
     where t.user_id = v_uid
     order by t.school_id is not null, s.name;
end;
$$;

-- The learner chooses which of their tracks the app loads (an ended one
-- opens read-only).
--
-- Access:  authenticated (the learner)
-- Guard:   self (the track's user_id is auth.uid())
-- Callers: /api/me/tracks (learner session)
create or replace function private.choose_track(p_track_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.learner_tracks
     set chosen_at = clock_timestamp()
   where id = p_track_id and user_id = auth.uid();
  if auth.uid() is null or not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: web (learner session)
create or replace function public.my_tracks()
returns table (
  track_id uuid,
  school_id uuid,
  school_name text,
  school_slug text,
  branch_name text,
  pass_ends_at timestamptz,
  running boolean,
  writable boolean,
  chosen boolean,
  enrolled boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_tracks();
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body checks the track is the caller's)
-- Callers: /api/me/tracks (learner session)
create or replace function public.choose_track(p_track_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.choose_track(p_track_id);
$$;

revoke all on function private.track_stores() from public;
revoke all on function private.ensure_own_track(uuid) from public;
revoke all on function private.chosen_track_id(uuid) from public;
revoke all on function private.track_running(uuid) from public;
revoke all on function private.track_pass_ends_at(uuid) from public;
revoke all on function private.track_running_at(uuid, timestamptz) from public;
revoke all on function private.can_write_progress(uuid, text) from public;
revoke all on function private.copy_track_progress(uuid, uuid) from public;
revoke all on function private.my_tracks() from public;
revoke all on function private.choose_track(uuid) from public;
revoke all on function public.my_tracks() from public;
revoke all on function public.choose_track(uuid) from public;
grant execute on function private.track_stores() to service_role;
grant execute on function private.ensure_own_track(uuid) to service_role;
grant execute on function private.chosen_track_id(uuid) to service_role;
grant execute on function private.track_running(uuid) to service_role;
grant execute on function private.track_pass_ends_at(uuid) to service_role;
grant execute on function private.track_running_at(uuid, timestamptz) to service_role;
grant execute on function private.can_write_progress(uuid, text) to service_role;
grant execute on function private.copy_track_progress(uuid, uuid) to service_role;
grant execute on function private.my_tracks() to service_role;
grant execute on function private.choose_track(uuid) to service_role;
grant execute on function public.my_tracks() to service_role;
grant execute on function public.choose_track(uuid) to service_role;

comment on function private.track_stores() is
  'The progress stores kept per track (the board course: its levels and its lessons); the rest live on the own track.';
comment on function private.ensure_own_track(uuid) is
  'The learner''s own track, made if missing.';
comment on function private.chosen_track_id(uuid) is
  'The track the learner chose last (latest chosen_at).';
comment on function private.track_running(uuid) is
  'Whether a pass on this track is running now.';
comment on function private.track_running_at(uuid, timestamptz) is
  'Whether a pass on this track was running at that moment.';
comment on function private.track_pass_ends_at(uuid) is
  'When the track''s passes run out (past once ended), or null if it never had one.';
comment on function private.can_write_progress(uuid, text) is
  'Whether the caller may save this store on this track (own track always; a school track''s board while its pass runs).';
comment on function private.copy_track_progress(uuid, uuid) is
  'Copies the board course from one track to another (a new school track starts from where the learner was).';
comment on function private.my_tracks() is
  'Learner: their tracks with school, pass end, running, writable, chosen and enrolled.';
comment on function public.my_tracks() is
  'Learner: their tracks with school, pass end, running, writable, chosen and enrolled.';
comment on function private.choose_track(uuid) is
  'Learner: chooses which of their tracks the app loads.';
comment on function public.choose_track(uuid) is
  'Learner: chooses which of their tracks the app loads.';

-- ── supabase/schemas/students/functions/current_students.sql
-- ===================================================
-- FUNCTIONS: current and past students (owner, 2026-11-30)
-- ===================================================
-- Most learners finish within a pass or two and rarely come back, while new
-- ones join every month. So what a school uses every day (the roster, the
-- overview, the class at a glance, the daily notifications) reads only its
-- current students, and the rest are "Past students", read a page at a time
-- when asked for. A link is current while it is
--   pending, until 30 days after its invite lapsed, or
--   active, until 30 days after its pass with the school ended
--     (school_student_links.pass_ends_at, kept by the triggers below; with
--     every pass refunded, the day they joined).
-- Both are plain ranges on the partial indexes, so the lists never read a
-- school's whole history.
-- The rule is mirrored in app/lib/school/student-filters.ts (`linkIsCurrent`),
-- with a parity test.

-- How long after the end a student still counts as current.
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: private.link_is_current, private.school_progress_rows
create or replace function private.past_after()
returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '30 days';
$$;

-- Whether a link is current at p_now (the rule above).
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: the dashboard reads, private.notify_daily, the lifecycle tests
create or replace function private.link_is_current(
  p_status public.student_link_status,
  p_expires_at timestamptz,
  p_pass_ends_at timestamptz,
  p_now timestamptz
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_status
           when 'pending' then p_expires_at > p_now - private.past_after()
           when 'active' then coalesce(p_pass_ends_at > p_now - private.past_after(), false)
           else false
         end;
$$;

-- Brings a learner's enrolment with a school up to date with their passes
-- on its track: the latest end of a pass that was not cancelled, or the day
-- they joined when every pass was refunded.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the triggers below
create or replace function private.refresh_link_pass_end(p_school_id uuid, p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.school_student_links as l
     set pass_ends_at = coalesce(e.ends_at, l.starts_at)
    from (select private.track_pass_ends_at(t.id) as ends_at
            from public.learner_tracks as t
           where t.user_id = p_user_id and t.school_id = p_school_id) as e
   where l.school_id = p_school_id
     and l.user_id = p_user_id
     and l.status = 'active'
     and l.pass_ends_at is distinct from coalesce(e.ends_at, l.starts_at);
$$;

-- After a pass is added, renewed, refunded or changed: its school's link.
--
-- Access:  trigger
-- Guard:   none (fires on learner_subscriptions)
-- Callers: trigger learner_subscriptions_link_pass_end
create or replace function private.on_subscription_link_pass_end()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  select t.school_id into v_school from public.learner_tracks as t where t.id = new.track_id;
  if v_school is not null then
    perform private.refresh_link_pass_end(v_school, new.user_id);
  end if;
  return null;
end;
$$;

-- When a link becomes active (the first payment enrols them after the pass
-- was made), it takes the pass's end at once.
--
-- Access:  trigger
-- Guard:   none (fires on school_student_links)
-- Callers: trigger school_student_links_pass_end
create or replace function private.on_link_active_pass_end()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    select private.track_pass_ends_at(t.id) into new.pass_ends_at
      from public.learner_tracks as t
     where t.user_id = new.user_id and t.school_id = new.school_id;
    new.pass_ends_at := coalesce(new.pass_ends_at, new.starts_at);
  end if;
  return new;
end;
$$;

revoke all on function private.past_after() from public;
revoke all on function private.link_is_current(public.student_link_status, timestamptz, timestamptz, timestamptz) from public;
revoke all on function private.refresh_link_pass_end(uuid, uuid) from public;
revoke all on function private.on_subscription_link_pass_end() from public;
revoke all on function private.on_link_active_pass_end() from public;
grant execute on function private.past_after() to service_role;
grant execute on function private.link_is_current(public.student_link_status, timestamptz, timestamptz, timestamptz) to service_role;
grant execute on function private.refresh_link_pass_end(uuid, uuid) to service_role;

comment on function private.link_is_current(public.student_link_status, timestamptz, timestamptz, timestamptz) is
  'Whether a school''s link is current: pending until 30 days after it lapsed, active until 30 days after its pass ended.';
comment on function private.refresh_link_pass_end(uuid, uuid) is
  'Sets a learner''s active link with a school to the latest end of their passes on its track.';
comment on function private.past_after() is
  'How long after its end a link still counts as current (30 days).';
comment on function private.on_subscription_link_pass_end() is
  'Trigger: a pass added or changed brings its school link''s pass_ends_at up to date.';
comment on function private.on_link_active_pass_end() is
  'Trigger: a link that becomes active takes its pass''s end.';

-- ── supabase/schemas/profiles/functions/match_pending_invites.sql
-- ===================================================
-- FUNCTION: private.accept_member_invites
-- ===================================================
-- Takes up a waiting owner or admin invite for an account's confirmed email
-- (p_only; with none, every waiting one): each becomes a membership with its
-- branches; an owner invite replaces the school's current owner. Returns how
-- many. Only ever on the person's own yes (owner, 2026-11-30).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_accept_member_invite
create or replace function private.accept_member_invites(p_user_id uuid, p_only uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext;
  v_invite public.school_member_invites;
  v_member_id uuid;
  v_count integer := 0;
begin
  select u.email::extensions.citext into v_email
    from auth.users as u
   where u.id = p_user_id and u.email_confirmed_at is not null;
  if v_email is null then
    return 0;
  end if;

  for v_invite in
    select * from public.school_member_invites
     where email = v_email and status = 'pending' and expires_at > now()
       and (p_only is null or id = p_only)
     order by created_at
     for update
  loop
    update public.school_member_invites
       set status = 'accepted', closed_at = now()
     where id = v_invite.id;

    if v_invite.role = 'owner' then
      perform private.step_down_owner(v_invite.school_id, p_user_id, v_invite.keep_previous_owner);
    end if;

    insert into public.school_members (school_id, user_id, role, added_by)
    values (v_invite.school_id, p_user_id, v_invite.role, v_invite.invited_by)
    on conflict (school_id, user_id) do update
      set role = case when excluded.role = 'owner' then 'owner'::public.school_role
                      else public.school_members.role end
    returning id into v_member_id;

    if v_invite.role = 'owner' then
      -- The owner works in every branch: branch ties from an admin past go.
      delete from public.school_member_branches where member_id = v_member_id;
    else
      insert into public.school_member_branches (member_id, branch_id, school_id)
      select v_member_id, b.id, b.school_id
        from public.school_branches as b
       where b.school_id = v_invite.school_id and b.id = any (v_invite.branch_ids)
      on conflict do nothing;
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function private.accept_member_invites(uuid, uuid) from public;
grant execute on function private.accept_member_invites(uuid, uuid) to service_role;

comment on function private.accept_member_invites(uuid, uuid) is
  'Takes up the account''s waiting owner and admin invites (or just one): memberships with their branches.';

-- ── supabase/schemas/profiles/functions/handle_auth_users.sql
-- ===================================================
-- FUNCTIONS: keeping profiles in step with auth.users
-- ===================================================

-- A new account gets its profile, the `user` role and its own progress
-- track (owner, 2026-11-30). It joins no school: invites wait for the
-- person to accept them.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on auth.users
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120), ''),
    -- Only an https picture (Google's); anything else is left out.
    case when char_length(new.raw_user_meta_data ->> 'avatar_url') <= 2048
              and (new.raw_user_meta_data ->> 'avatar_url') ~ '^https://[^\s]+$'
         then new.raw_user_meta_data ->> 'avatar_url' end
  );

  insert into public.user_roles (user_id, role) values (new.id, 'user');
  perform private.ensure_own_track(new.id);
  -- No school is joined at sign-up (owner, 2026-11-30): owner and admin
  -- invites wait for the person to accept them (school_accept_member_invite),
  -- as a learner's do.
  return new;
end;
$$;

-- An email changed: the profile follows. (Invites for the address wait to
-- be accepted, owner 2026-11-30.)
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on auth.users
create or replace function private.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;
revoke all on function private.handle_auth_user_updated() from public;
grant execute on function private.handle_new_user() to service_role;
grant execute on function private.handle_auth_user_updated() to service_role;

comment on function private.handle_new_user() is
  'Trigger: a new account gets a profile, the user role and its own track; it joins no school.';
comment on function private.handle_auth_user_updated() is
  'Trigger: keeps profiles.email in step with auth.users.';

-- ── supabase/schemas/profiles/functions/grant_platform_role.sql
-- ===================================================
-- FUNCTIONS: granting and revoking DriveRush staff roles
-- ===================================================
-- Only a DriveRush su (on a password or Google session). The first su is granted by
-- SQL on the database itself.

-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.grant_platform_role(p_user_id uuid, p_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.user_roles (user_id, role) values (p_user_id, p_role)
  on conflict do nothing;
end;
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.revoke_platform_role(p_user_id uuid, p_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role = 'user' then
    raise exception 'cannot_revoke_user' using errcode = 'P0001';
  end if;
  if p_role = 'driverush_su' and p_user_id = auth.uid() then
    raise exception 'cannot_revoke_own_su' using errcode = 'P0001';
  end if;
  delete from public.user_roles where user_id = p_user_id and role = p_role;
end;
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.grant_platform_role(p_user_id uuid, p_role public.app_role)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.grant_platform_role(p_user_id, p_role);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.revoke_platform_role(p_user_id uuid, p_role public.app_role)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.revoke_platform_role(p_user_id, p_role);
$$;

revoke all on function private.grant_platform_role(uuid, public.app_role) from public;
revoke all on function private.revoke_platform_role(uuid, public.app_role) from public;
revoke all on function public.grant_platform_role(uuid, public.app_role) from public;
revoke all on function public.revoke_platform_role(uuid, public.app_role) from public;
grant execute on function private.grant_platform_role(uuid, public.app_role) to service_role;
grant execute on function private.revoke_platform_role(uuid, public.app_role) to service_role;
grant execute on function public.grant_platform_role(uuid, public.app_role) to service_role;
grant execute on function public.revoke_platform_role(uuid, public.app_role) to service_role;

comment on function private.grant_platform_role(uuid, public.app_role) is
  'DriveRush su: gives an account a platform role.';
comment on function private.revoke_platform_role(uuid, public.app_role) is
  'DriveRush su: takes a platform role away (never user, never your own su).';
comment on function public.grant_platform_role(uuid, public.app_role) is
  'DriveRush su: gives an account a platform role.';
comment on function public.revoke_platform_role(uuid, public.app_role) is
  'DriveRush su: takes a platform role away (never user, never your own su).';

-- ── supabase/schemas/schools/functions/admin_schools.sql
-- ===================================================
-- FUNCTIONS: DriveRush staff create and run schools
-- ===================================================

-- The school's owner, other than p_new_owner, steps down: kept as an admin of
-- every open branch when p_keep is true (and the school has one), otherwise
-- removed.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.accept_member_invites (an owner invite accepted)
create or replace function private.step_down_owner(p_school_id uuid, p_new_owner uuid, p_keep boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_member_id uuid;
begin
  select m.id into v_member_id from public.school_members as m
   where m.school_id = p_school_id and m.role = 'owner' and m.user_id <> p_new_owner;
  if v_member_id is null then
    return;
  end if;
  if p_keep and exists (select 1 from public.school_branches as b
                         where b.school_id = p_school_id and b.is_active) then
    update public.school_members set role = 'admin' where id = v_member_id;
    insert into public.school_member_branches (member_id, branch_id, school_id)
    select v_member_id, b.id, b.school_id
      from public.school_branches as b
     where b.school_id = p_school_id and b.is_active
    on conflict do nothing;
  else
    delete from public.school_members where id = v_member_id;
  end if;
end;
$$;

-- Invites this email to own the school (owner, 2026-11-30): an owner
-- invite the person accepts (school_accept_member_invite), whether or not
-- the email has an account, so no one is made an owner without their yes
-- and staff are never told whether an account exists. On acceptance they
-- replace the current owner, who stays on as an admin if p_keep_previous.
-- Returns 'invited', or 'unchanged' when they already own it.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: admin_create_school, admin_hand_over_school
create or replace function private.set_school_owner(
  p_school_id uuid,
  p_email extensions.citext,
  p_actor uuid,
  p_keep_previous boolean default false
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_user_id uuid := private.confirmed_user_id(p_email);
begin
  if v_user_id is not null and exists (
    select 1 from public.school_members
     where school_id = p_school_id and user_id = v_user_id and role = 'owner'
  ) then
    return 'unchanged';
  end if;
  -- One waiting owner invite at a time; an earlier admin invite for the same
  -- email gives way to the owner one.
  update public.school_member_invites
     set status = 'cancelled', closed_at = now()
   where school_id = p_school_id and status = 'pending'
     and (role = 'owner' or email = p_email);
  insert into public.school_member_invites (school_id, email, role, invited_by, keep_previous_owner)
  values (p_school_id, p_email, 'owner', p_actor, coalesce(p_keep_previous, false));
  return 'invited';
end;
$$;

-- With an owner's email the school is active at once (the owner is invited
-- and joins when they accept). Without one it is created in `setup`:
-- hidden from learners, the board and the site while staff prepare its
-- profile, branches and livery, until admin_hand_over_school.
--
-- Its first deal is made with it (owner, 2026-12-03; a percentage since
-- 2026-12-06): the percentage of each pass DriveRush keeps (p_percent, 10
-- to 50; the plan's default_percent when null) for p_months months (the
-- plan's deal_months when null), from today.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_create_school(
  p_name text,
  p_slug text,
  p_owner_email text,
  p_percent integer default null,
  p_months integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.schools (name, slug, created_by, status)
  values (
    btrim(p_name),
    lower(btrim(p_slug)),
    auth.uid(),
    case when nullif(btrim(coalesce(p_owner_email, '')), '') is null
         then 'setup'::public.school_status else 'active'::public.school_status end
  )
  returning id into v_school_id;

  perform private.set_school_deal(
    v_school_id,
    coalesce(p_percent, (select (p.limits ->> 'default_percent')::integer
                           from public.plans as p where p.code = 'school_pass'), 25),
    null, p_months, null);

  if nullif(btrim(coalesce(p_owner_email, '')), '') is not null then
    perform private.set_school_owner(v_school_id, lower(btrim(p_owner_email))::extensions.citext, auth.uid());
  end if;
  return v_school_id;
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_set_school_status(p_school_id uuid, p_status public.school_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- `setup` is only where a school starts; a live school never goes back.
  if p_status = 'setup' then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  -- A school leaves set-up only by being handed over: that gives it an
  -- owner and sends the admins' held invites.
  if exists (select 1 from public.schools where id = p_school_id and status = 'setup') then
    raise exception 'hand_over_first' using errcode = 'P0001';
  end if;
  update public.schools set status = p_status where id = p_school_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.audit(p_school_id, 'school_status_changed',
                        p_detail => jsonb_build_object('status', p_status));
end;
$$;

-- Staff hand a school they have set up to its owner: the email becomes the
-- owner (invited: they join when they accept) and a `setup` school goes
-- live. Returns 'invited' (or 'unchanged'). For an active school it is a plain
-- change of owner.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_hand_over_school(
  p_school_id uuid,
  p_owner_email text,
  p_keep_previous_owner boolean default false
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.school_status;
  v_result text;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select status into v_status from public.schools where id = p_school_id for update;
  if v_status is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status = 'archived' then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  v_result := private.set_school_owner(
    p_school_id, lower(btrim(p_owner_email))::extensions.citext, auth.uid(), p_keep_previous_owner
  );
  if v_status = 'setup' then
    update public.schools set status = 'active' where id = p_school_id;
    -- The admins staff added during set-up are emailed now: their invites
    -- run 7 days from today, however long set-up took (a lapsed one would
    -- be emailed but could not be taken up).
    update public.school_member_invites
       set expires_at = now() + private.invite_lifetime(), last_sent_at = now()
     where school_id = p_school_id and status = 'pending' and role = 'admin';
  end if;
  return v_result;
end;
$$;

-- One page of schools for the console: search by name, slug or owner email,
-- filter by status, livery and sponsorship, newest first. `total` is the
-- count of every match, on every row, for the pager.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_list_schools(
  p_search text,
  p_status text,
  p_livery text,
  p_sponsoring text,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  name text,
  slug text,
  status public.school_status,
  created_at timestamptz,
  owner_email text,
  invited_owner_email text,
  admins integer,
  branches integer,
  students integer,
  livery text,
  drafts integer,
  sponsoring boolean,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with base as (
    select
      s.id, s.name, s.slug, s.status, s.created_at,
      (select u.email::text from public.school_members as m
         join auth.users as u on u.id = m.user_id
        where m.school_id = s.id and m.role = 'owner' limit 1) as owner_email,
      (select i.email::text from public.school_member_invites as i
        where i.school_id = s.id and i.role = 'owner' and i.status = 'pending'
          and i.expires_at > now()
        order by i.created_at desc limit 1) as invited_owner_email,
      (select count(*)::integer from public.school_members as m
        where m.school_id = s.id and m.role = 'admin') as admins,
      (select count(*)::integer from public.school_branches as b
        where b.school_id = s.id) as branches,
      (select count(*)::integer from public.school_student_links as l
          join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
        where l.school_id = s.id and l.status = 'active' and private.track_running(t.id)) as students,
      case
        when exists (select 1 from public.school_liveries as v where v.school_id = s.id and v.status = 'live') then 'live'
        when exists (select 1 from public.school_liveries as v where v.school_id = s.id and v.status = 'draft') then 'draft'
        else 'none'
      end as livery,
      (select count(*)::integer from public.school_liveries as v
        where v.school_id = s.id and v.status = 'draft') as drafts,
      exists (
        select 1 from public.school_sponsorships as sp
         where sp.school_id = s.id
           and sp.starts_on <= private.kenya_today()
           and (sp.ends_on is null or sp.ends_on >= private.kenya_today())
      ) as sponsoring
    from public.schools as s
  ),
  matched as (
    select * from base as b
     where (v_search is null
            or b.name ilike '%' || v_search || '%'
            or b.slug ilike '%' || v_search || '%'
            or coalesce(b.owner_email, '') ilike '%' || v_search || '%'
            or coalesce(b.invited_owner_email, '') ilike '%' || v_search || '%')
       and (coalesce(p_status, 'any') = 'any' or b.status::text = p_status)
       and (coalesce(p_livery, 'any') = 'any' or b.livery = p_livery)
       and (coalesce(p_sponsoring, 'any') = 'any'
            or (p_sponsoring = 'yes' and b.sponsoring)
            or (p_sponsoring = 'no' and not b.sponsoring))
  )
  select m.id, m.name, m.slug, m.status, m.created_at, m.owner_email, m.invited_owner_email,
         m.admins, m.branches, m.students, m.livery, m.drafts, m.sponsoring,
         count(*) over () as total
    from matched as m
   order by m.created_at desc, m.name
   limit greatest(1, least(coalesce(p_limit, 20), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

-- The console overview's counts in one read: every school, those still in
-- set-up, those live, and those sponsoring today. `sponsoring` matches
-- admin_list_schools' filter of the same name.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_school_counts()
returns table (
  total integer,
  setup integer,
  active integer,
  sponsoring integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select
    count(*)::integer,
    (count(*) filter (where s.status = 'setup'))::integer,
    (count(*) filter (where s.status = 'active'))::integer,
    (count(*) filter (where exists (
      select 1 from public.school_sponsorships as sp
       where sp.school_id = s.id
         and sp.starts_on <= private.kenya_today()
         and (sp.ends_on is null or sp.ends_on >= private.kenya_today())
    )))::integer
  from public.schools as s;
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_create_school(
  p_name text,
  p_slug text,
  p_owner_email text,
  p_percent integer default null,
  p_months integer default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_create_school(p_name, p_slug, p_owner_email, p_percent, p_months);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_set_school_status(p_school_id uuid, p_status public.school_status)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_status(p_school_id, p_status);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_hand_over_school(
  p_school_id uuid,
  p_owner_email text,
  p_keep_previous_owner boolean default false
)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.admin_hand_over_school(p_school_id, p_owner_email, p_keep_previous_owner);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_list_schools(
  p_search text,
  p_status text,
  p_livery text,
  p_sponsoring text,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  name text,
  slug text,
  status public.school_status,
  created_at timestamptz,
  owner_email text,
  invited_owner_email text,
  admins integer,
  branches integer,
  students integer,
  livery text,
  drafts integer,
  sponsoring boolean,
  total bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_list_schools(p_search, p_status, p_livery, p_sponsoring, p_limit, p_offset);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_school_counts()
returns table (
  total integer,
  setup integer,
  active integer,
  sponsoring integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_school_counts();
$$;

revoke all on function private.admin_school_counts() from public;
revoke all on function public.admin_school_counts() from public;
grant execute on function private.admin_school_counts() to service_role;
grant execute on function public.admin_school_counts() to service_role;
comment on function private.admin_school_counts() is
  'DriveRush staff: how many schools there are, in set-up, live and sponsoring today, for the console overview.';
comment on function public.admin_school_counts() is
  'DriveRush staff: how many schools there are, in set-up, live and sponsoring today, for the console overview.';

revoke all on function private.admin_hand_over_school(uuid, text, boolean) from public;
revoke all on function private.admin_list_schools(text, text, text, text, integer, integer) from public;
revoke all on function public.admin_hand_over_school(uuid, text, boolean) from public;
revoke all on function public.admin_list_schools(text, text, text, text, integer, integer) from public;
grant execute on function private.admin_hand_over_school(uuid, text, boolean) to service_role;
grant execute on function private.admin_list_schools(text, text, text, text, integer, integer) to service_role;
grant execute on function public.admin_hand_over_school(uuid, text, boolean) to service_role;
grant execute on function public.admin_list_schools(text, text, text, text, integer, integer) to service_role;
comment on function private.admin_hand_over_school(uuid, text, boolean) is
  'DriveRush staff: makes an email the school owner (added or invited), keeping the old owner as an admin if asked, and puts a setup school live.';
comment on function public.admin_hand_over_school(uuid, text, boolean) is
  'DriveRush staff: makes an email the school owner (added or invited), keeping the old owner as an admin if asked, and puts a setup school live.';
comment on function private.admin_list_schools(text, text, text, text, integer, integer) is
  'DriveRush staff: one page of schools (search, status, livery and sponsorship filters) with the total count.';
comment on function public.admin_list_schools(text, text, text, text, integer, integer) is
  'DriveRush staff: one page of schools (search, status, livery and sponsorship filters) with the total count.';

revoke all on function private.step_down_owner(uuid, uuid, boolean) from public;
revoke all on function private.set_school_owner(uuid, extensions.citext, uuid, boolean) from public;
revoke all on function private.admin_create_school(text, text, text, integer, integer) from public;
revoke all on function private.admin_set_school_status(uuid, public.school_status) from public;
revoke all on function public.admin_create_school(text, text, text, integer, integer) from public;
revoke all on function public.admin_set_school_status(uuid, public.school_status) from public;
grant execute on function private.step_down_owner(uuid, uuid, boolean) to service_role;
grant execute on function private.set_school_owner(uuid, extensions.citext, uuid, boolean) to service_role;
grant execute on function private.admin_create_school(text, text, text, integer, integer) to service_role;
grant execute on function private.admin_set_school_status(uuid, public.school_status) to service_role;
grant execute on function public.admin_create_school(text, text, text, integer, integer) to service_role;
grant execute on function public.admin_set_school_status(uuid, public.school_status) to service_role;

comment on function private.step_down_owner(uuid, uuid, boolean) is
  'The school''s old owner steps down: kept as an admin of every open branch, or removed.';
comment on function private.set_school_owner(uuid, extensions.citext, uuid, boolean) is
  'Makes an email the school owner now (confirmed account) or by invite; replaces the current owner.';
comment on function private.admin_create_school(text, text, text, integer, integer) is
  'DriveRush staff: creates a school with its first deal, and sets its owner by email.';
comment on function private.admin_set_school_status(uuid, public.school_status) is
  'DriveRush staff: sets a school active, suspended or archived.';
comment on function public.admin_create_school(text, text, text, integer, integer) is
  'DriveRush staff: creates a school with its first deal, and sets its owner by email.';
comment on function public.admin_set_school_status(uuid, public.school_status) is
  'DriveRush staff: sets a school active, suspended or archived.';

-- ── supabase/schemas/schools/functions/school_branches.sql
-- ===================================================
-- FUNCTIONS: a school owner manages branches
-- ===================================================

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (private.can_manage_school: owner or staff)
-- Callers: school dashboard (session)
create or replace function private.school_create_branch(p_school_id uuid, p_name text, p_town text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.can_manage_school(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.school_branches (school_id, name, town)
  values (p_school_id, btrim(p_name), nullif(btrim(p_town), ''))
  returning id into v_id;
  perform private.audit(p_school_id, 'branch_created', v_id);
  return v_id;
end;
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (private.can_manage_school: owner or staff)
-- Callers: school dashboard (session)
create or replace function private.school_update_branch(
  p_branch_id uuid,
  p_name text,
  p_town text,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
begin
  select school_id into v_school_id from public.school_branches where id = p_branch_id;
  if v_school_id is null or not private.can_manage_school(v_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_branches
     set name = btrim(p_name), town = nullif(btrim(p_town), ''), is_active = p_is_active
   where id = p_branch_id;
  perform private.audit(v_school_id, 'branch_updated', p_branch_id,
                        p_detail => jsonb_build_object('is_active', p_is_active));
end;
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_school)
-- Callers: school dashboard (session)
create or replace function public.school_create_branch(p_school_id uuid, p_name text, p_town text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.school_create_branch(p_school_id, p_name, p_town);
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_school)
-- Callers: school dashboard (session)
create or replace function public.school_update_branch(
  p_branch_id uuid,
  p_name text,
  p_town text,
  p_is_active boolean
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_update_branch(p_branch_id, p_name, p_town, p_is_active);
$$;

revoke all on function private.school_create_branch(uuid, text, text) from public;
revoke all on function private.school_update_branch(uuid, text, text, boolean) from public;
revoke all on function public.school_create_branch(uuid, text, text) from public;
revoke all on function public.school_update_branch(uuid, text, text, boolean) from public;
grant execute on function private.school_create_branch(uuid, text, text) to service_role;
grant execute on function private.school_update_branch(uuid, text, text, boolean) to service_role;
grant execute on function public.school_create_branch(uuid, text, text) to service_role;
grant execute on function public.school_update_branch(uuid, text, text, boolean) to service_role;

comment on function private.school_create_branch(uuid, text, text) is
  'School owner or staff: adds a branch.';
comment on function private.school_update_branch(uuid, text, text, boolean) is
  'School owner or staff: renames, moves or closes a branch.';
comment on function public.school_create_branch(uuid, text, text) is
  'School owner or staff: adds a branch.';
comment on function public.school_update_branch(uuid, text, text, boolean) is
  'School owner or staff: renames, moves or closes a branch.';

-- ── supabase/schemas/schools/functions/school_admins.sql
-- ===================================================
-- FUNCTIONS: a school owner manages admins and their branches
-- ===================================================
-- At most 50 admins per school (private.assert_admin_room, via triggers).
-- An admin always has at least one branch.

-- Refuses unless every id is a branch of this school and there is at least one.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_add_admin, school_set_admin_branches
create or replace function private.assert_school_branches(p_school_id uuid, p_branch_ids uuid[])
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if coalesce(cardinality(p_branch_ids), 0) = 0
     or exists (
       select 1 from unnest(p_branch_ids) as x(id)
        where not exists (select 1 from public.school_branches as b
                           where b.id = x.id and b.school_id = p_school_id)
     ) then
    raise exception 'invalid_branches' using errcode = 'P0001';
  end if;
end;
$$;

-- Invites an admin by email, tied to these branches (their default; an
-- admin runs every branch: owner, 2026-11-30). Always an invite the person
-- accepts (school_accept_member_invite), whether or not the email has an
-- account, so no one joins a school without their yes and the owner is
-- never told whether an account exists. Returns 'invited', or 'updated'
-- when they are on the team already (their branches are replaced; nothing
-- to email). Asking again for a waiting invite sends it again
-- (private.invite_resend limits) and renews it.
--
-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (private.can_manage_school: owner or staff)
-- Callers: school dashboard (session)
create or replace function private.school_add_admin(p_school_id uuid, p_email text, p_branch_ids uuid[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := lower(btrim(p_email))::extensions.citext;
  v_member public.school_members;
  v_invite public.school_member_invites;
  v_invite_id uuid;
begin
  if not private.can_manage_school(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.assert_school_branches(p_school_id, p_branch_ids);

  -- Already on the team (the owner sees them there): their branches change.
  select m.* into v_member
    from public.school_members as m
    join auth.users as u on u.id = m.user_id
   where m.school_id = p_school_id and u.email::extensions.citext = v_email;
  if v_member.role = 'owner' then
    raise exception 'already_owner' using errcode = 'P0001';
  end if;
  if v_member.id is not null then
    delete from public.school_member_branches where member_id = v_member.id;
    insert into public.school_member_branches (member_id, branch_id, school_id)
    select v_member.id, x.id, p_school_id from unnest(p_branch_ids) as x(id)
    on conflict do nothing;
    perform private.audit(p_school_id, 'admin_branches_changed', p_branch_ids[1],
                          p_member_id => v_member.id, p_subject_user_id => v_member.user_id);
    return 'updated';
  end if;

  select * into v_invite from public.school_member_invites
   where school_id = p_school_id and email = v_email and status = 'pending'
   for update;
  if v_invite.role = 'owner' then
    raise exception 'already_owner' using errcode = 'P0001';
  end if;
  if v_invite.id is not null then
    -- Asked again: new branches, sent again within the limits, renewed.
    perform private.invite_resend(v_invite.last_sent_at, v_invite.sent_count);
    if v_invite.expires_at <= now() then
      perform private.assert_admin_room(p_school_id);
    end if;
    update public.school_member_invites
       set branch_ids = p_branch_ids,
           expires_at = now() + private.invite_lifetime(),
           sent_count = sent_count + 1,
           last_sent_at = now()
     where id = v_invite.id;
    return 'invited';
  end if;

  -- The 50-admin limit is checked by the invites' trigger.
  insert into public.school_member_invites (school_id, email, role, branch_ids, invited_by)
  values (p_school_id, v_email, 'admin', p_branch_ids, auth.uid())
  returning id into v_invite_id;
  perform private.audit(p_school_id, 'admin_invited', p_branch_ids[1],
                        p_detail => jsonb_build_object('invite_id', v_invite_id, 'email', v_email::text));
  return 'invited';
end;
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (private.can_manage_school: owner or staff)
-- Callers: school dashboard (session)
create or replace function private.school_set_admin_branches(p_member_id uuid, p_branch_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.school_members;
begin
  select * into v_member from public.school_members where id = p_member_id;
  if v_member.id is null or not private.can_manage_school(v_member.school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_member.role <> 'admin' then
    raise exception 'not_admin' using errcode = 'P0001';
  end if;
  perform private.assert_school_branches(v_member.school_id, p_branch_ids);

  delete from public.school_member_branches where member_id = p_member_id;
  insert into public.school_member_branches (member_id, branch_id, school_id)
  select p_member_id, x.id, v_member.school_id from unnest(p_branch_ids) as x(id)
  on conflict do nothing;
  perform private.audit(v_member.school_id, 'admin_branches_changed', p_branch_ids[1],
                        p_member_id => p_member_id, p_subject_user_id => v_member.user_id);
end;
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (private.can_manage_school: owner or staff)
-- Callers: school dashboard (session)
create or replace function private.school_remove_admin(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.school_members;
begin
  select * into v_member from public.school_members where id = p_member_id;
  if v_member.id is null or not private.can_manage_school(v_member.school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_member.role <> 'admin' then
    raise exception 'not_admin' using errcode = 'P0001';
  end if;
  -- The person, not the membership, is the subject: it is gone after this.
  perform private.audit(v_member.school_id, 'admin_removed', p_subject_user_id => v_member.user_id);
  delete from public.school_members where id = p_member_id;
end;
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (private.can_manage_school: owner or staff)
-- Callers: school dashboard (session)
create or replace function private.school_cancel_member_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.school_member_invites;
begin
  select * into v_invite from public.school_member_invites where id = p_invite_id;
  if v_invite.id is null or not private.can_manage_school(v_invite.school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Only staff withdraw an owner invite (owners are theirs to set).
  if v_invite.role = 'owner' and not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_member_invites
     set status = 'cancelled', closed_at = now()
   where id = p_invite_id and status = 'pending';
  if found then
    perform private.audit(v_invite.school_id, 'admin_invite_withdrawn',
                          p_detail => jsonb_build_object('invite_id', p_invite_id, 'email', v_invite.email::text));
  end if;
end;
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_school)
-- Callers: school dashboard (session)
create or replace function public.school_add_admin(p_school_id uuid, p_email text, p_branch_ids uuid[])
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.school_add_admin(p_school_id, p_email, p_branch_ids);
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_school)
-- Callers: school dashboard (session)
create or replace function public.school_set_admin_branches(p_member_id uuid, p_branch_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_set_admin_branches(p_member_id, p_branch_ids);
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_school)
-- Callers: school dashboard (session)
create or replace function public.school_remove_admin(p_member_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_remove_admin(p_member_id);
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_school)
-- Callers: school dashboard (session)
create or replace function public.school_cancel_member_invite(p_invite_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_cancel_member_invite(p_invite_id);
$$;

revoke all on function private.assert_school_branches(uuid, uuid[]) from public;
revoke all on function private.school_add_admin(uuid, text, uuid[]) from public;
revoke all on function private.school_set_admin_branches(uuid, uuid[]) from public;
revoke all on function private.school_remove_admin(uuid) from public;
revoke all on function private.school_cancel_member_invite(uuid) from public;
revoke all on function public.school_add_admin(uuid, text, uuid[]) from public;
revoke all on function public.school_set_admin_branches(uuid, uuid[]) from public;
revoke all on function public.school_remove_admin(uuid) from public;
revoke all on function public.school_cancel_member_invite(uuid) from public;
grant execute on function private.assert_school_branches(uuid, uuid[]) to service_role;
grant execute on function private.school_add_admin(uuid, text, uuid[]) to service_role;
grant execute on function private.school_set_admin_branches(uuid, uuid[]) to service_role;
grant execute on function private.school_remove_admin(uuid) to service_role;
grant execute on function private.school_cancel_member_invite(uuid) to service_role;
grant execute on function public.school_add_admin(uuid, text, uuid[]) to service_role;
grant execute on function public.school_set_admin_branches(uuid, uuid[]) to service_role;
grant execute on function public.school_remove_admin(uuid) to service_role;
grant execute on function public.school_cancel_member_invite(uuid) to service_role;

comment on function private.assert_school_branches(uuid, uuid[]) is
  'Refuses (P0001 invalid_branches) unless the list is non-empty and every id is a branch of the school.';
comment on function private.school_add_admin(uuid, text, uuid[]) is
  'School owner or staff: adds an admin by email tied to branches. Returns added or invited.';
comment on function private.school_set_admin_branches(uuid, uuid[]) is
  'School owner or staff: replaces an admin''s branches.';
comment on function private.school_remove_admin(uuid) is
  'School owner or staff: removes an admin.';
comment on function private.school_cancel_member_invite(uuid) is
  'School owner or staff: withdraws a pending admin invite (owner invites: staff only).';
comment on function public.school_add_admin(uuid, text, uuid[]) is
  'School owner or staff: adds an admin by email tied to branches. Returns added or invited.';
comment on function public.school_set_admin_branches(uuid, uuid[]) is
  'School owner or staff: replaces an admin''s branches.';
comment on function public.school_remove_admin(uuid) is
  'School owner or staff: removes an admin.';
comment on function public.school_cancel_member_invite(uuid) is
  'School owner or staff: withdraws a pending admin invite (owner invites: staff only).';

-- ===================================================
-- An admin leaves a school on their own (owner, 2026-11-28). The owner
-- cannot: a school's ownership changes only at a hand-over by DriveRush.
-- ===================================================

-- Access:  authenticated (an admin of the school)
-- Guard:   self (removes the caller's own admin place)
-- Callers: school dashboard (session)
create or replace function private.school_leave_as_admin(p_school_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.school_members
   where school_id = p_school_id and user_id = auth.uid() and role = 'admin';
  if not found then
    raise exception 'not_admin' using errcode = 'P0001';
  end if;
  perform private.audit(p_school_id, 'admin_left', p_subject_user_id => auth.uid(),
                        p_actor_role => 'admin');
end;
$$;

-- Access:  authenticated (an admin of the school)
-- Guard:   self (the private body removes the caller's own place only)
-- Callers: school dashboard (session)
create or replace function public.school_leave_as_admin(p_school_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_leave_as_admin(p_school_id);
$$;

revoke all on function private.school_leave_as_admin(uuid) from public;
revoke all on function public.school_leave_as_admin(uuid) from public;
grant execute on function private.school_leave_as_admin(uuid) to service_role;
grant execute on function public.school_leave_as_admin(uuid) to service_role;

comment on function private.school_leave_as_admin(uuid) is
  'An admin: leaves the school (their own place only; an owner cannot).';
comment on function public.school_leave_as_admin(uuid) is
  'An admin: leaves the school (their own place only; an owner cannot).';

-- ── supabase/schemas/schools/functions/member_invites.sql
-- ===================================================
-- FUNCTIONS: a person's schools, and the invites they accept
-- ===================================================
-- Owner, 2026-11-30: people work for more than one school, and no one joins
-- a school without their yes. An owner or admin invite waits for the person
-- to accept or decline it; each reads its own email from auth.users (never
-- from the client), so an invite is only ever taken up by its address.

-- The schools the caller runs, for the school switcher, the account menu
-- and `/school`: role, status, logo, their assigned branches, their unread
-- notifications there, and how much of it they hear.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own memberships)
-- Callers: school switcher, account menu, /school (session)
create or replace function private.my_schools()
returns table (
  school_id uuid,
  name text,
  slug text,
  status public.school_status,
  role public.school_role,
  logo_path text,
  branch_ids uuid[],
  unread integer,
  notify_scope text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, s.slug, s.status, m.role, p.logo ->> 'path',
         coalesce((select array_agg(mb.branch_id order by mb.branch_id)
                     from public.school_member_branches as mb where mb.member_id = m.id),
                  '{}'::uuid[]),
         -- Unread notifications from this school (the switcher's dots).
         (select count(*)::integer from public.notifications as n
           where n.recipient_id = m.user_id and n.school_id = s.id
             and n.read_at is null and n.archived_at is null),
         -- How much of it they hear (owners all, admins mine by default).
         coalesce((select sc.scope from public.notification_scopes as sc
                    where sc.user_id = m.user_id and sc.school_id = s.id),
                  case when m.role = 'owner' then 'all' else 'mine' end)
    from public.school_members as m
    join public.schools as s on s.id = m.school_id
    left join public.school_profiles as p on p.school_id = s.id
   where m.user_id = auth.uid()
     -- A school DriveRush is still setting up is not listed yet, nor one
     -- archived.
     and s.status not in ('setup', 'archived')
   order by s.name;
$$;

-- The owner and admin invites waiting for the caller's confirmed email (not
-- lapsed), with the school and who sent it.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (invites for the caller's own confirmed email)
-- Callers: /school, school switcher, account menu (session)
create or replace function private.my_member_invites()
returns table (
  invite_id uuid,
  school_id uuid,
  school_name text,
  logo_path text,
  role public.school_role,
  branch_names text[],
  invited_by_name text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, s.id, s.name, p.logo ->> 'path', i.role,
         coalesce((select array_agg(b.name order by b.name)
                     from public.school_branches as b
                    where b.school_id = i.school_id and b.id = any (i.branch_ids)),
                  '{}'::text[]),
         coalesce(nullif(btrim(ip.full_name), ''), case when i.role = 'owner' then 'DriveRush' end),
         i.expires_at
    from public.school_member_invites as i
    join public.schools as s on s.id = i.school_id
    left join public.school_profiles as p on p.school_id = s.id
    left join public.profiles as ip on ip.id = i.invited_by
   where i.email = private.my_confirmed_email()
     and i.status = 'pending'
     and i.expires_at > now()
     -- Held while DriveRush sets the school up: sent at the hand-over.
     and s.status not in ('setup', 'archived')
   order by i.created_at;
$$;

-- The caller says yes to an invite for their own confirmed email: they join
-- the school with its role and branches (an owner invite replaces the
-- current owner). Returns the school, to open it.
--
-- Access:  authenticated (the person the invite is for)
-- Guard:   self (the invite's email is the caller's confirmed email)
-- Callers: /school, school switcher (session)
create or replace function private.school_accept_member_invite(p_invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.school_member_invites;
  v_member_id uuid;
begin
  select * into v_invite from public.school_member_invites where id = p_invite_id for update;
  if v_uid is null or v_invite.id is null
     or v_invite.email is distinct from private.my_confirmed_email() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.schools where id = v_invite.school_id
                and status in ('setup', 'archived')) then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;

  perform private.accept_member_invites(v_uid, p_invite_id);
  select id into v_member_id from public.school_members
   where school_id = v_invite.school_id and user_id = v_uid;
  perform private.audit(v_invite.school_id,
                        case when v_invite.role = 'owner' then 'owner_changed'
                             else 'admin_joined' end::public.school_audit_action,
                        v_invite.branch_ids[1], p_member_id => v_member_id,
                        p_subject_user_id => v_uid,
                        p_detail => jsonb_build_object('invite_id', p_invite_id));
  return v_invite.school_id;
end;
$$;

-- The caller says no to an invite for their own confirmed email. The school
-- sees it declined (a work invite, unlike a learner's private "no thanks").
--
-- Access:  authenticated (the person the invite is for)
-- Guard:   self (the invite's email is the caller's confirmed email)
-- Callers: /school, school switcher (session)
create or replace function private.school_decline_member_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.school_member_invites;
begin
  select * into v_invite from public.school_member_invites where id = p_invite_id for update;
  if auth.uid() is null or v_invite.id is null
     or v_invite.email is distinct from private.my_confirmed_email() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  update public.school_member_invites
     set status = 'declined', closed_at = now()
   where id = p_invite_id;
  perform private.audit(v_invite.school_id, 'admin_declined',
                        p_subject_user_id => auth.uid(), p_actor_role => 'learner',
                        p_detail => jsonb_build_object('invite_id', p_invite_id, 'email', v_invite.email::text,
                                                       'role', v_invite.role));
end;
$$;

-- Public wrappers (security invoker; the private bodies read the caller).

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own memberships)
-- Callers: school switcher, account menu, /school (session)
create or replace function public.my_schools()
returns table (
  school_id uuid,
  name text,
  slug text,
  status public.school_status,
  role public.school_role,
  logo_path text,
  branch_ids uuid[],
  unread integer,
  notify_scope text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_schools();
$$;

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (invites for the caller's own confirmed email)
-- Callers: /school, school switcher, account menu (session)
create or replace function public.my_member_invites()
returns table (
  invite_id uuid,
  school_id uuid,
  school_name text,
  logo_path text,
  role public.school_role,
  branch_names text[],
  invited_by_name text,
  expires_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_member_invites();
$$;

-- Access:  authenticated (the person the invite is for)
-- Guard:   self (the private body checks the invite's email)
-- Callers: /school, school switcher (session)
create or replace function public.school_accept_member_invite(p_invite_id uuid)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.school_accept_member_invite(p_invite_id);
$$;

-- Access:  authenticated (the person the invite is for)
-- Guard:   self (the private body checks the invite's email)
-- Callers: /school, school switcher (session)
create or replace function public.school_decline_member_invite(p_invite_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_decline_member_invite(p_invite_id);
$$;

revoke all on function private.my_schools() from public;
revoke all on function private.my_member_invites() from public;
revoke all on function private.school_accept_member_invite(uuid) from public;
revoke all on function private.school_decline_member_invite(uuid) from public;
revoke all on function public.my_schools() from public;
revoke all on function public.my_member_invites() from public;
revoke all on function public.school_accept_member_invite(uuid) from public;
revoke all on function public.school_decline_member_invite(uuid) from public;
grant execute on function private.my_schools() to service_role;
grant execute on function private.my_member_invites() to service_role;
grant execute on function private.school_accept_member_invite(uuid) to service_role;
grant execute on function private.school_decline_member_invite(uuid) to service_role;
grant execute on function public.my_schools() to service_role;
grant execute on function public.my_member_invites() to service_role;
grant execute on function public.school_accept_member_invite(uuid) to service_role;
grant execute on function public.school_decline_member_invite(uuid) to service_role;

comment on function private.my_schools() is
  'The schools the caller runs: role, status, logo and their assigned branches.';
comment on function private.my_member_invites() is
  'Owner and admin invites waiting for the caller''s confirmed email.';
comment on function private.school_accept_member_invite(uuid) is
  'The caller accepts an invite for their own confirmed email and joins the school.';
comment on function private.school_decline_member_invite(uuid) is
  'The caller declines an invite for their own confirmed email (the school sees it declined).';
comment on function public.my_schools() is 'The schools the caller runs.';
comment on function public.my_member_invites() is 'Invites waiting for the caller.';
comment on function public.school_accept_member_invite(uuid) is 'Accept a school''s invite.';
comment on function public.school_decline_member_invite(uuid) is 'Decline a school''s invite.';

-- ── supabase/schemas/schools/functions/school_invites.sql
-- ===================================================
-- FUNCTIONS: every invite a school sent, and where it stands (owner, 2026-12-01)
-- ===================================================
-- One list for the Invites page: the school's invites to students
-- (school_student_links, not those who joined on their own with the code)
-- and, for the owner and staff, its invites onto the team
-- (school_member_invites). Each has one status:
--   waiting    sent, not answered, still open (expires_at in the future)
--   expired    not answered in time (private.invite_lifetime after it was
--              last sent); sending it again opens it again
--   accepted   a student paid and joined, or a person joined the team
--   declined   a person said no to a team invite (a student's "No thanks"
--              stays private: to the school it is waiting, then expired)
--   withdrawn  the school took it back
-- Newest sent first, a page at a time, with the total that matched.

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; team invites only for
--          the owner and staff)
-- Callers: the school's Invites page, the console's school Invites tab (session)
create or replace function private.school_invites(
  p_school_id uuid,
  p_status text default 'all',
  p_kind text default 'all',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  kind text,
  id uuid,
  email extensions.citext,
  branch_ids uuid[],
  invited_by_name text,
  first_sent_at timestamptz,
  last_sent_at timestamptz,
  sent_count integer,
  expires_at timestamptz,
  status text,
  answered_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_team boolean;
  v_now timestamptz := now();
  v_pattern text;
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_status, 'all') not in ('all', 'waiting', 'expired', 'accepted', 'declined', 'withdrawn')
     or coalesce(p_kind, 'all') not in ('all', 'student', 'team') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_team := v_staff or private.is_school_owner(p_school_id);
  v_pattern := case when nullif(btrim(p_search), '') is null then null
                    else '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;

  return query
  with invites as (
    select 'student'::text as kind, l.id, l.email, array[l.branch_id] as branch_ids, l.added_by as by,
           l.added_at as first_sent_at, l.last_sent_at, l.sent_count::integer as sent_count, l.expires_at,
           case l.status
             when 'pending' then case when l.expires_at > v_now then 'waiting' else 'expired' end
             when 'cancelled' then 'withdrawn'
             else 'accepted'
           end as status,
           case l.status when 'pending' then null::timestamptz
                         when 'cancelled' then l.ended_at
                         else l.starts_at end as answered_at
      from public.school_student_links as l
     where l.school_id = p_school_id
       and l.source <> 'school_code'
       and coalesce(p_kind, 'all') in ('all', 'student')
    union all
    select i.role::text, i.id, i.email, i.branch_ids, i.invited_by,
           i.created_at, i.last_sent_at, i.sent_count::integer, i.expires_at,
           case i.status
             when 'pending' then case when i.expires_at > v_now then 'waiting' else 'expired' end
             when 'cancelled' then 'withdrawn'
             else i.status::text
           end,
           i.closed_at
      from public.school_member_invites as i
     where i.school_id = p_school_id
       and v_team
       and coalesce(p_kind, 'all') in ('all', 'team')
  )
  select i.kind, i.id, i.email, i.branch_ids,
         case when i.by is not null then private.person_name(i.by) end,
         i.first_sent_at, i.last_sent_at, i.sent_count, i.expires_at, i.status, i.answered_at,
         count(*) over ()
    from invites as i
   where (coalesce(p_status, 'all') = 'all' or i.status = p_status)
     and (v_pattern is null or i.email::text ilike v_pattern)
   order by i.last_sent_at desc, i.id
   limit least(greatest(coalesce(p_limit, 25), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- How many of the school's invites are in each status (the page's counts).
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (as private.school_invites)
-- Callers: the school's Invites page, the console's school Invites tab (session)
create or replace function private.school_invite_counts(p_school_id uuid)
returns table (status text, invites integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_team boolean;
  v_now timestamptz := now();
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_team := v_staff or private.is_school_owner(p_school_id);
  return query
  select s.status, count(*)::integer
    from (
      select case l.status
               when 'pending' then case when l.expires_at > v_now then 'waiting' else 'expired' end
               when 'cancelled' then 'withdrawn'
               else 'accepted'
             end as status
        from public.school_student_links as l
       where l.school_id = p_school_id and l.source <> 'school_code'
      union all
      select case i.status
               when 'pending' then case when i.expires_at > v_now then 'waiting' else 'expired' end
               when 'cancelled' then 'withdrawn'
               else i.status::text
             end
        from public.school_member_invites as i
       where i.school_id = p_school_id and v_team
    ) as s
   group by s.status;
end;
$$;

create or replace function public.school_invites(
  p_school_id uuid,
  p_status text default 'all',
  p_kind text default 'all',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  kind text,
  id uuid,
  email extensions.citext,
  branch_ids uuid[],
  invited_by_name text,
  first_sent_at timestamptz,
  last_sent_at timestamptz,
  sent_count integer,
  expires_at timestamptz,
  status text,
  answered_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_invites(p_school_id, p_status, p_kind, p_search, p_limit, p_offset);
$$;

create or replace function public.school_invite_counts(p_school_id uuid)
returns table (status text, invites integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_invite_counts(p_school_id);
$$;

revoke all on function private.school_invites(uuid, text, text, text, integer, integer) from public;
revoke all on function public.school_invites(uuid, text, text, text, integer, integer) from public;
revoke all on function private.school_invite_counts(uuid) from public;
revoke all on function public.school_invite_counts(uuid) from public;

comment on function private.school_invites(uuid, text, text, text, integer, integer) is
  'A page of a school''s invites (students; the team for the owner and staff), each waiting, expired, accepted, declined or withdrawn.';
comment on function public.school_invites(uuid, text, text, text, integer, integer) is
  'A page of a school''s invites (students; the team for the owner and staff), each waiting, expired, accepted, declined or withdrawn.';
comment on function private.school_invite_counts(uuid) is
  'How many of a school''s invites are in each status.';
comment on function public.school_invite_counts(uuid) is
  'How many of a school''s invites are in each status.';

-- ── supabase/schemas/notifications/functions/notify.sql
-- ===================================================
-- FUNCTIONS: notifications (owner, 2026-11-30)
-- ===================================================
-- Made in the database, never by a client: an audit event routes itself to
-- the people it concerns (private.route_audit_event), daily jobs add what
-- time brings (private.notify_daily). private.notify applies the person's
-- preferences, writes one row, and tells their phone at once over their own
-- private realtime topic (user:<id>), which no client can send to.

-- Keeps the kinds in step with the code (supabase/catalog/notification-
-- kinds.json): adds and updates them, retires those taken out (never
-- deleted: notifications and preferences point at them). Safe to run twice.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: supabase/seeds/notification_kinds.sql, public.sync_notification_kinds (deploy)
create or replace function private.notification_kinds_sync(p_kinds jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_upserted integer;
  v_retired integer;
begin
  if jsonb_typeof(p_kinds) <> 'array' then
    raise exception 'bad_kinds' using errcode = '22023';
  end if;
  insert into public.notification_kinds
    (key, audience, category, default_in_app, default_email, roles, label, description, retired_at, updated_at)
  select k ->> 'key', k ->> 'audience', k ->> 'category',
         (k ->> 'default_in_app')::boolean, (k ->> 'default_email')::boolean,
         coalesce(array(select jsonb_array_elements_text(k -> 'roles'))::public.school_role[], '{}'),
         k ->> 'label', k ->> 'description', null, now()
    from jsonb_array_elements(p_kinds) as k
  on conflict (key) do update
    set audience = excluded.audience, category = excluded.category,
        default_in_app = excluded.default_in_app, default_email = excluded.default_email,
        roles = excluded.roles, label = excluded.label, description = excluded.description,
        retired_at = null, updated_at = now();
  get diagnostics v_upserted = row_count;
  update public.notification_kinds
     set retired_at = now(), updated_at = now()
   where retired_at is null
     and key not in (select k ->> 'key' from jsonb_array_elements(p_kinds) as k);
  get diagnostics v_retired = row_count;
  return jsonb_build_object('kinds', v_upserted, 'retired', v_retired);
end;
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: scripts/catalog-push.ts (the deploy workflow)
create or replace function public.sync_notification_kinds(p_kinds jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.notification_kinds_sync(p_kinds);
$$;

-- Whether a kind is on for a person in the app and by email: their switch
-- for this school, else their switch everywhere, else the kind's default.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.notify
create or replace function private.notification_switches(p_user uuid, p_kind text, p_school_id uuid)
returns table (in_app boolean, email boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(ps.in_app, pg.in_app, k.default_in_app),
         coalesce(ps.email, pg.email, k.default_email)
    from public.notification_kinds as k
    left join public.notification_preferences as ps
      on ps.user_id = p_user and ps.kind = k.key and p_school_id is not null and ps.school_id = p_school_id
    left join public.notification_preferences as pg
      on pg.user_id = p_user and pg.kind = k.key and pg.school_id is null
   where k.key = p_kind and k.retired_at is null;
$$;

-- The people of a school a school kind is for, by role and by how much of
-- the school each hears (notification_scopes): all, mine (their branches
-- and the students they added: the admin who enrolled a student always
-- hears about them unless they chose none), or none. Owners default to
-- all, admins to mine (owner, 2026-11-30: not 50 admins told everything).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.route_audit_event, private.notify_daily
create or replace function private.notify_school_people(
  p_school_id uuid,
  p_branch_id uuid,
  p_link_id uuid,
  p_roles public.school_role[]
)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id
    from public.school_members as m
    left join public.notification_scopes as sc
      on sc.user_id = m.user_id and sc.school_id = p_school_id
   where m.school_id = p_school_id
     and m.role = any (p_roles)
     and case coalesce(sc.scope, case when m.role = 'owner' then 'all' else 'mine' end)
           when 'none' then false
           when 'all' then true
           else m.role = 'owner'
                or p_branch_id is null
                or exists (select 1 from public.school_member_branches as mb
                            where mb.member_id = m.id and mb.branch_id = p_branch_id)
                or (p_link_id is not null and exists (
                      select 1 from public.school_student_links as l
                       where l.id = p_link_id and l.added_by = m.user_id))
         end;
$$;

-- Tells one person one thing, if their preferences want it: a row (hidden
-- from the bell when only its email is on), and a live message on their own
-- topic. Never the person who did it. The same dedupe key twice is one
-- notification (a job run twice); a class added at once is one, counted.
-- Returns the notification, or null when nothing was made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; only other functions call it)
-- Callers: private.route_audit_event, private.notify_daily
create or replace function private.notify(
  p_recipient uuid,
  p_kind text,
  p_school_id uuid,
  p_params jsonb,
  p_path text,
  p_dedupe text,
  p_actor uuid default null,
  p_event uuid default null,
  p_link uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_in_app boolean;
  v_email boolean;
  v_id uuid;
  v_new boolean := true;
begin
  if p_recipient is null or p_recipient is not distinct from p_actor then
    return null;
  end if;
  select s.in_app, s.email into v_in_app, v_email
    from private.notification_switches(p_recipient, p_kind, p_school_id) as s;
  if not coalesce(v_in_app, false) and not coalesce(v_email, false) then
    return null;
  end if;

  if p_dedupe like 'bulk:%' then
    -- A class added at once: one notification, its count going up.
    insert into public.notifications as n
      (recipient_id, kind, school_id, actor_id, audit_event_id, student_link_id,
       params, path, dedupe_key, email_state, archived_at)
    values (p_recipient, p_kind, p_school_id, p_actor, p_event, p_link,
            coalesce(p_params, '{}'::jsonb) || jsonb_build_object('count', 1), p_path, p_dedupe,
            case when v_email then 'queued' else 'none' end,
            case when v_in_app then null else clock_timestamp() end)
    on conflict (recipient_id, dedupe_key) do update
      set params = n.params || jsonb_build_object('count', coalesce((n.params ->> 'count')::integer, 1) + 1)
    -- xmax 0: a new row (the first of the class), not the count going up.
    returning n.id, (n.xmax = 0) into v_id, v_new;
  else
    insert into public.notifications
      (recipient_id, kind, school_id, actor_id, audit_event_id, student_link_id,
       params, path, dedupe_key, email_state, archived_at)
    values (p_recipient, p_kind, p_school_id, p_actor, p_event, p_link,
            coalesce(p_params, '{}'::jsonb), p_path, p_dedupe,
            case when v_email then 'queued' else 'none' end,
            case when v_in_app then null else clock_timestamp() end)
    on conflict (recipient_id, dedupe_key) do nothing
    returning id into v_id;
  end if;

  -- By email: into the queue the Edge Function sends from. A missing queue
  -- (not set up yet) never stops the change that caused it.
  if v_id is not null and v_email and v_new then
    begin
      perform pgmq.send('notification_emails', jsonb_build_object('notification_id', v_id));
    exception when others then
      raise warning '[notify] email queue: % (sqlstate %)', sqlerrm, sqlstate;
    end;
  end if;

  if v_id is not null and v_in_app then
    -- Live, to their own private topic: just enough for the bell to read
    -- again. A broken realtime never stops the change that caused it.
    begin
      execute 'select realtime.send($1, $2, $3, $4)'
        using jsonb_build_object('id', v_id, 'kind', p_kind, 'school_id', p_school_id),
              'notification', 'user:' || p_recipient::text, true;
    exception when others then
      raise warning '[notify] realtime: % (sqlstate %)', sqlerrm, sqlstate;
    end;
  end if;
  return v_id;
end;
$$;

-- DriveRush staff (su and admins), for staff kinds.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.route_audit_event
create or replace function private.staff_people()
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct r.user_id from public.user_roles as r
   where r.role in ('driverush_su', 'driverush_admin');
$$;

-- A person's name for the words: their name, else their email.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.route_audit_event, private.notify_daily
create or replace function private.person_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p.full_name), ''), u.email::text)
    from auth.users as u
    left join public.profiles as p on p.id = u.id
   where u.id = p_user;
$$;

-- Routes one audit event to the people it concerns (an AFTER INSERT
-- trigger on school_audit_events, in the same transaction as the change).
-- Who hears what is in docs/notifications.md; the actor is never told of
-- their own doing.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on school_audit_events
create or replace function private.route_audit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school text;
  v_link public.school_student_links;
  v_student text;
  v_branch text;
  v_actor text;
  v_subject text;
  v_params jsonb;
  -- What a learner (or someone invited onto a team) is told: never who in
  -- the school did it, whose name may be their email (owner, 2026-12-01).
  v_learner_params jsonb;
  v_base text := '/school/' || new.school_id::text;
  v_dedupe text := 'ev:' || new.id::text;
  v_kind text;
  v_learner uuid;
  v_school_people public.school_role[] := array['owner', 'admin']::public.school_role[];
begin
  select s.name into v_school from public.schools as s where s.id = new.school_id;
  if new.student_link_id is not null then
    select * into v_link from public.school_student_links where id = new.student_link_id;
    v_student := coalesce(private.person_name(v_link.user_id), v_link.email::text);
  end if;
  select b.name into v_branch from public.school_branches as b where b.id = new.branch_id;
  v_actor := case when new.actor_role = 'staff' then 'DriveRush'
                  else private.person_name(new.actor_id) end;
  v_subject := coalesce(private.person_name(new.subject_user_id), new.detail ->> 'email');
  v_params := jsonb_strip_nulls(jsonb_build_object(
    'school', v_school, 'student', v_student, 'branch', v_branch, 'actor', v_actor,
    'admin', v_subject, 'ends', new.detail ->> 'ends_at',
    'price', (new.detail ->> 'price_kes')::integer, 'role', new.detail ->> 'role',
    'fee', nullif((new.detail ->> 'self_enrol_fee_kes')::integer, 0),
    -- A self-joined learner who left the branch: given the school's first.
    'assigned', nullif(new.detail ->> 'branch_choice' = 'assigned', false)));
  v_learner_params := v_params - 'actor';

  case new.action
    when 'student_invited' then
      perform private.notify(p.user_id, 'student_invited', new.school_id, v_params,
                             v_base || '/students?tab=manage',
                             coalesce('bulk:' || (new.detail ->> 'bulk'), v_dedupe),
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      -- A learner who already has an account with that email hears in the
      -- app too (they get the invite email in any case).
      select u.id into v_learner from auth.users as u
       where u.email::extensions.citext = v_link.email and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'school_invited_you', null, v_learner_params,
                             '/account/schools', 'invite:' || new.student_link_id::text,
                             null, new.id, new.student_link_id);
    when 'learner_joined', 'pass_renewed' then
      v_kind := case when new.action = 'pass_renewed' then 'pass_renewed'
                     when new.detail ->> 'source' = 'school_code' then 'learner_self_joined'
                     else 'learner_joined' end;
      perform private.notify(p.user_id, v_kind, new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'pass_started', null, v_learner_params,
                             '/model-town-board/levels', v_dedupe, null, new.id, new.student_link_id);
    when 'student_enrolled' then
      -- A learner who joined by themselves, taken on as the school's own
      -- (owner, 2026-12-05): their next pass has no self-enrolment fee.
      perform private.notify(new.subject_user_id, 'enrolled_by_school', null, v_learner_params,
                             '/pass', v_dedupe, null, new.id, new.student_link_id);
    when 'student_moved' then
      perform private.notify(p.user_id, 'student_moved', new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'moved_branch', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'student_released' then
      perform private.notify(p.user_id, 'student_released', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'released_by_school', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'learner_left' then
      perform private.notify(p.user_id, 'learner_left', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
    when 'admin_invited' then
      -- Someone with an account sees the invite on the bell too.
      select u.id into v_learner from auth.users as u
       where u.email::text = new.detail ->> 'email' and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'team_invite', null,
                             v_learner_params || jsonb_build_object('role', 'admin'),
                             '/school?all', v_dedupe, null, new.id);
    when 'admin_joined', 'admin_declined', 'admin_left' then
      perform private.notify(p.user_id, new.action::text, new.school_id, v_params,
                             v_base || '/team', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'owner_changed' then
      perform private.notify(s.user_id, 'school_handed_over', new.school_id, v_params,
                             '/console/schools/' || new.school_id::text, v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_sent' then
      perform private.notify(s.user_id, 'bank_to_check', new.school_id, v_params,
                             '/console/payments', v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_reviewed' then
      perform private.notify(p.user_id,
                             case when (new.detail ->> 'approved')::boolean then 'bank_approved' else 'bank_refused' end,
                             new.school_id, v_params, v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'deal_set' then
      -- DriveRush set what it keeps of each pass (owner, 2026-12-03; a
      -- percentage since 2026-12-06): the owner hears, and reads it on the
      -- Agreement page.
      perform private.notify(p.user_id, 'deal_changed', new.school_id,
                             jsonb_strip_nulls(jsonb_build_object(
                               'school', v_school, 'actor', v_actor,
                               'percent', (new.detail ->> 'percent')::integer,
                               'starts', new.detail ->> 'starts_on', 'ends', new.detail ->> 'ends_on')),
                             v_base || '/agreement', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'price_changed' then
      perform private.notify(p.user_id, 'price_changed', new.school_id, v_params,
                             v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    when 'branch_created', 'branch_updated' then
      perform private.notify(p.user_id, 'branch_changed', new.school_id, v_params,
                             v_base || '/branches', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    else
      null;
  end case;
  return null;
end;
$$;

create trigger school_audit_events_notify
  after insert on public.school_audit_events
  for each row execute function private.route_audit_event();

-- ── Reads and settings for the signed-in person ─────────────────────────

-- The caller's notifications for the bell and the centre, newest first:
-- one school's, or all (p_school_id null), unread only if asked, a page
-- before a time (p_before) at most 50.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own rows)
-- Callers: the bell, /account/notifications (session)
create or replace function private.my_notifications(
  p_school_id uuid default null,
  p_unread_only boolean default false,
  p_before timestamptz default null,
  p_limit integer default 20,
  -- The last row's id with its time: rows made in one transaction share a
  -- time, so a page cut inside them goes on from this one, none skipped.
  p_before_id uuid default null
)
returns table (
  id uuid,
  kind text,
  school_id uuid,
  school_name text,
  params jsonb,
  path text,
  created_at timestamptz,
  read_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.school_id, s.name, n.params, n.path, n.created_at, n.read_at
    from public.notifications as n
    left join public.schools as s on s.id = n.school_id
   where n.recipient_id = auth.uid()
     and n.archived_at is null
     and (p_school_id is null or n.school_id = p_school_id)
     and (not coalesce(p_unread_only, false) or n.read_at is null)
     and (p_before is null
          or (n.created_at, n.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid)))
   order by n.created_at desc, n.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- How many unread the caller has, per school (null: their own, not a
-- school's), for the bells and the switcher.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own rows)
-- Callers: the bells, the school switcher (session)
create or replace function private.my_unread_counts()
returns table (school_id uuid, unread integer)
language sql
stable
security definer
set search_path = ''
as $$
  select n.school_id, count(*)::integer
    from public.notifications as n
   where n.recipient_id = auth.uid() and n.read_at is null and n.archived_at is null
   group by n.school_id;
$$;

-- Marks the caller's notifications read: these ids, or all (in one school,
-- or everywhere). Only ever the caller's own. Returns how many.
--
-- Access:  authenticated (anyone signed in; acts on the caller's rows)
-- Guard:   self (recipient_id = auth.uid())
-- Callers: the bell, /account/notifications (session)
create or replace function private.mark_notifications_read(
  p_ids uuid[] default null,
  p_school_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.notifications as n
     set read_at = clock_timestamp()
   where n.recipient_id = auth.uid()
     and n.read_at is null
     and (p_ids is null or n.id = any (p_ids))
     and (p_school_id is null or n.school_id = p_school_id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- What the caller may switch, with each switch as it is now: every kind
-- for them (school kinds only if they run a school, staff kinds only for
-- staff), everywhere and for each school they run.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own preferences)
-- Callers: /account/notifications/settings (session)
create or replace function private.my_notification_settings()
returns table (
  kind text,
  audience text,
  category text,
  label text,
  description text,
  school_id uuid,
  in_app boolean,
  email boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with places as (
    -- Everywhere, and each school they run (for school kinds).
    select null::uuid as school_id
    union all
    select m.school_id from public.school_members as m where m.user_id = auth.uid()
  )
  select k.key, k.audience, k.category, k.label, k.description, pl.school_id, s.in_app, s.email
    from public.notification_kinds as k
    cross join places as pl
    cross join lateral private.notification_switches(auth.uid(), k.key, pl.school_id) as s
   where k.retired_at is null
     and auth.uid() is not null
     and case k.audience
           when 'school' then pl.school_id is not null
             and exists (select 1 from public.school_members as m
                          where m.user_id = auth.uid() and m.school_id = pl.school_id
                            and m.role = any (k.roles))
           when 'staff' then pl.school_id is null and private.is_staff()
           else pl.school_id is null
         end
   order by k.audience, k.category, k.key, pl.school_id nulls first;
$$;

-- Sets the caller's switches for a kind, everywhere (p_school_id null) or
-- for one school they run.
--
-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (their own preference; a school's only if they run it)
-- Callers: /account/notifications/settings (session)
create or replace function private.set_notification_preference(
  p_kind text,
  p_school_id uuid,
  p_in_app boolean,
  p_email boolean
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
  if not exists (select 1 from public.notification_kinds where key = p_kind and retired_at is null) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_school_id is not null and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.notification_preferences (user_id, kind, school_id, in_app, email, updated_at)
  values (auth.uid(), p_kind, p_school_id, coalesce(p_in_app, false), coalesce(p_email, false), now())
  on conflict (user_id, kind, coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set in_app = excluded.in_app, email = excluded.email, updated_at = now();
end;
$$;

-- Sets how much of a school the caller hears: all, mine, or none.
--
-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (a school they run)
-- Callers: /account/notifications/settings (session)
create or replace function private.set_notification_scope(p_school_id uuid, p_scope text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_scope not in ('all', 'mine', 'none') then
    raise exception 'bad_scope' using errcode = '22023';
  end if;
  insert into public.notification_scopes (user_id, school_id, scope, updated_at)
  values (auth.uid(), p_school_id, p_scope, now())
  on conflict (user_id, school_id) do update set scope = excluded.scope, updated_at = now();
end;
$$;

-- Public wrappers (security invoker; the private bodies read the caller).

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own rows)
-- Callers: the bell, /account/notifications (session)
create or replace function public.my_notifications(
  p_school_id uuid default null,
  p_unread_only boolean default false,
  p_before timestamptz default null,
  p_limit integer default 20,
  p_before_id uuid default null
)
returns table (
  id uuid,
  kind text,
  school_id uuid,
  school_name text,
  params jsonb,
  path text,
  created_at timestamptz,
  read_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_notifications(p_school_id, p_unread_only, p_before, p_limit, p_before_id);
$$;

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own rows)
-- Callers: the bells, the school switcher (session)
create or replace function public.my_unread_counts()
returns table (school_id uuid, unread integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_unread_counts();
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's rows)
-- Guard:   self (recipient_id = auth.uid())
-- Callers: the bell, /account/notifications (session)
create or replace function public.mark_notifications_read(
  p_ids uuid[] default null,
  p_school_id uuid default null
)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select private.mark_notifications_read(p_ids, p_school_id);
$$;

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own preferences)
-- Callers: /account/notifications/settings (session)
create or replace function public.my_notification_settings()
returns table (
  kind text,
  audience text,
  category text,
  label text,
  description text,
  school_id uuid,
  in_app boolean,
  email boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_notification_settings();
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (their own preference; a school's only if they run it)
-- Callers: /account/notifications/settings (session)
create or replace function public.set_notification_preference(
  p_kind text,
  p_school_id uuid,
  p_in_app boolean,
  p_email boolean
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_notification_preference(p_kind, p_school_id, p_in_app, p_email);
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (a school they run)
-- Callers: /account/notifications/settings (session)
create or replace function public.set_notification_scope(p_school_id uuid, p_scope text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_notification_scope(p_school_id, p_scope);
$$;

revoke all on function private.notification_kinds_sync(jsonb) from public;
revoke all on function public.sync_notification_kinds(jsonb) from public;
revoke all on function private.notification_switches(uuid, text, uuid) from public;
revoke all on function private.notify_school_people(uuid, uuid, uuid, public.school_role[]) from public;
revoke all on function private.notify(uuid, text, uuid, jsonb, text, text, uuid, uuid, uuid) from public;
revoke all on function private.staff_people() from public;
revoke all on function private.person_name(uuid) from public;
revoke all on function private.route_audit_event() from public;
revoke all on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) from public;
revoke all on function private.my_unread_counts() from public;
revoke all on function private.mark_notifications_read(uuid[], uuid) from public;
revoke all on function private.my_notification_settings() from public;
revoke all on function private.set_notification_preference(text, uuid, boolean, boolean) from public;
revoke all on function private.set_notification_scope(uuid, text) from public;
revoke all on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) from public;
revoke all on function public.my_unread_counts() from public;
revoke all on function public.mark_notifications_read(uuid[], uuid) from public;
revoke all on function public.my_notification_settings() from public;
revoke all on function public.set_notification_preference(text, uuid, boolean, boolean) from public;
revoke all on function public.set_notification_scope(uuid, text) from public;
grant execute on function private.notification_kinds_sync(jsonb) to service_role;
grant execute on function public.sync_notification_kinds(jsonb) to service_role;
grant execute on function private.notification_switches(uuid, text, uuid) to service_role;
grant execute on function private.notify_school_people(uuid, uuid, uuid, public.school_role[]) to service_role;
grant execute on function private.notify(uuid, text, uuid, jsonb, text, text, uuid, uuid, uuid) to service_role;
grant execute on function private.staff_people() to service_role;
grant execute on function private.person_name(uuid) to service_role;
grant execute on function private.route_audit_event() to service_role;
grant execute on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) to service_role;
grant execute on function private.my_unread_counts() to service_role;
grant execute on function private.mark_notifications_read(uuid[], uuid) to service_role;
grant execute on function private.my_notification_settings() to service_role;
grant execute on function private.set_notification_preference(text, uuid, boolean, boolean) to service_role;
grant execute on function private.set_notification_scope(uuid, text) to service_role;
grant execute on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) to service_role;
grant execute on function public.my_unread_counts() to service_role;
grant execute on function public.mark_notifications_read(uuid[], uuid) to service_role;
grant execute on function public.my_notification_settings() to service_role;
grant execute on function public.set_notification_preference(text, uuid, boolean, boolean) to service_role;
grant execute on function public.set_notification_scope(uuid, text) to service_role;

comment on function private.notification_kinds_sync(jsonb) is
  'Keeps notification_kinds in step with the code: upserts, retires those taken out (never deletes).';
comment on function public.sync_notification_kinds(jsonb) is
  'The deploy''s way in to notification_kinds_sync (service role only).';
comment on function private.notification_switches(uuid, text, uuid) is
  'In-app and email for a person and kind: their school switch, else everywhere, else the default.';
comment on function private.notify_school_people(uuid, uuid, uuid, public.school_role[]) is
  'The people of a school a school kind reaches, by role and scope (all, mine, none).';
comment on function private.notify(uuid, text, uuid, jsonb, text, text, uuid, uuid, uuid) is
  'Tells one person one thing if their preferences want it: a row, and a live message on user:<id>.';
comment on function private.staff_people() is 'DriveRush su and admins.';
comment on function private.person_name(uuid) is 'A person''s name, else their email.';
comment on function private.route_audit_event() is
  'Routes an audit event to the people it concerns (trigger on school_audit_events).';
comment on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) is
  'The caller''s notifications, newest first.';
comment on function private.my_unread_counts() is 'The caller''s unread, per school.';
comment on function private.mark_notifications_read(uuid[], uuid) is
  'Marks the caller''s own notifications read.';
comment on function private.my_notification_settings() is
  'Every kind the caller may switch, with its switches now, everywhere and per school.';
comment on function private.set_notification_preference(text, uuid, boolean, boolean) is
  'Sets the caller''s in-app and email switches for a kind.';
comment on function private.set_notification_scope(uuid, text) is
  'Sets how much of a school the caller hears.';
comment on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) is 'The caller''s notifications.';
comment on function public.my_unread_counts() is 'The caller''s unread, per school.';
comment on function public.mark_notifications_read(uuid[], uuid) is 'Mark the caller''s notifications read.';
comment on function public.my_notification_settings() is 'The caller''s notification switches.';
comment on function public.set_notification_preference(text, uuid, boolean, boolean) is 'Set a notification switch.';
comment on function public.set_notification_scope(uuid, text) is 'Set how much of a school the caller hears.';

-- ── supabase/schemas/notifications/functions/notification_jobs.sql
-- ===================================================
-- FUNCTIONS: notification emails and jobs (owner, 2026-11-30)
-- ===================================================
-- Emails go out through a queue (pgmq `notification_emails`), sent by the
-- Edge Function `notification-emails`, which pg_cron wakes every minute
-- only when the queue holds something (no call, no cost, when it is empty).
-- The function's address and its secret live in Vault, never in a job's
-- text. Daily, time brings its own notifications (a pass ending, a student
-- gone quiet or ready); nightly, old notifications are pruned in batches.
--
-- Queues, jobs and secrets are data, not schema: private.setup_jobs()
-- makes them (idempotent), run by the seeds and the deploy, so `db diff`
-- never sees them.

-- Sets a secret the jobs read (the Edge Functions' address, the email
-- function's bearer secret). In Vault, encrypted; replaced if it exists.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the deploy workflow (scripts/catalog-push.ts), the local seed (local_demo.sql)
create or replace function private.set_job_secret(p_name text, p_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_name not in ('functions_url', 'notification_emails_secret') then
    raise exception 'bad_secret' using errcode = '22023';
  end if;
  select id into v_id from vault.secrets where name = p_name;
  if v_id is null then
    perform vault.create_secret(p_value, p_name, 'DriveRush jobs');
  else
    perform vault.update_secret(v_id, p_value, p_name, 'DriveRush jobs');
  end if;
end;
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the deploy workflow (scripts/catalog-push.ts)
create or replace function public.set_job_secret(p_name text, p_value text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_job_secret(p_name, p_value);
$$;

-- Makes the email queue and schedules the jobs, by name, so running it
-- again changes nothing (cron.schedule replaces a job of the same name).
-- Times are UTC: 03:00 is six in the morning in Nairobi.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the seeds, the deploy workflow
create or replace function private.setup_jobs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'notification_emails') then
    perform pgmq.create('notification_emails');
  end if;
  perform cron.schedule('notification-emails', '* * * * *', 'select private.kick_notification_emails()');
  perform cron.schedule('notify-daily', '0 3 * * *', 'select private.notify_daily()');
  perform cron.schedule('prune-notifications', '30 0 * * *', 'select private.prune_notifications()');
end;
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the deploy workflow (scripts/catalog-push.ts)
create or replace function public.setup_jobs()
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.setup_jobs();
$$;

-- Every minute (pg_cron): if emails wait, wakes the Edge Function that
-- sends them, with the secret from Vault. Nothing waiting, nothing called.
-- Not set up (no secret, a stack without functions): nothing, quietly.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notification-emails), tests
create or replace function private.kick_notification_emails()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'notification_emails')
     or (select m.queue_length from pgmq.metrics('notification_emails') as m) = 0 then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notification_emails_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/notification-emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;

-- The Edge Function takes up to p_batch waiting emails (hidden from others
-- for two minutes while it sends): who to, what kind, the words' params.
-- A message read five times without being sent is given up (archived, the
-- notification marked failed), so one bad address never blocks the queue.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.claim_notification_emails(p_batch integer default 50)
returns table (
  msg_id bigint,
  notification_id uuid,
  recipient_id uuid,
  email text,
  name text,
  kind text,
  school_name text,
  params jsonb,
  path text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg record;
  v_id uuid;
begin
  for v_msg in
    select * from pgmq.read('notification_emails', 120, least(greatest(coalesce(p_batch, 50), 1), 100))
  loop
    v_id := (v_msg.message ->> 'notification_id')::uuid;
    if v_msg.read_ct > 5 then
      perform pgmq.archive('notification_emails', v_msg.msg_id);
      update public.notifications set email_state = 'failed' where id = v_id;
      continue;
    end if;
    return query
      select v_msg.msg_id, n.id, n.recipient_id, u.email::text,
             coalesce(nullif(btrim(p.full_name), ''), split_part(u.email::text, '@', 1)),
             n.kind, s.name, n.params, n.path
        from public.notifications as n
        join auth.users as u on u.id = n.recipient_id
        left join public.profiles as p on p.id = n.recipient_id
        left join public.schools as s on s.id = n.school_id
       where n.id = v_id and n.email_state = 'queued';
    if not found then
      -- Gone (pruned, the account deleted) or sent already: nothing to send.
      perform pgmq.delete('notification_emails', v_msg.msg_id);
    end if;
  end loop;
end;
$$;

-- The Edge Function says how one went: sent (the message goes) or failed
-- (it stays, to be tried again until claim gives up on it).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.ack_notification_email(p_msg_id bigint, p_notification_id uuid, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_state = 'sent' then
    update public.notifications set email_state = 'sent' where id = p_notification_id;
    perform pgmq.delete('notification_emails', p_msg_id);
  elsif p_state <> 'retry' then
    raise exception 'bad_state' using errcode = '22023';
  end if;
end;
$$;

-- "Stop these emails" from an email's link: the server checked the signed
-- token, so this turns that kind's email off for that person, everywhere.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/stop (server)
create or replace function private.stop_notification_email(p_user uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_in_app boolean;
begin
  if not exists (select 1 from public.notification_kinds where key = p_kind) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select s.in_app into v_in_app from private.notification_switches(p_user, p_kind, null) as s;
  insert into public.notification_preferences (user_id, kind, school_id, in_app, email, updated_at)
  values (p_user, p_kind, null, coalesce(v_in_app, true), false, now())
  on conflict (user_id, kind, coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set email = false, updated_at = now();
  -- A school's own switch would still send it: off there too.
  update public.notification_preferences
     set email = false, updated_at = now()
   where user_id = p_user and kind = p_kind and school_id is not null;
end;
$$;

-- What time brings, once a day (06:00 Nairobi): a pass ending in a week and
-- in a day (the learner; the school a week ahead), a school's deal ending
-- within 30 days (its owner and staff), a student with a running pass quiet
-- for a week, a student who became ready. Only rows in today's
-- window are read (indexed ranges, never the whole history), and the
-- dedupe key makes a second run a no-op. Returns how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notify-daily), tests
create or replace function private.notify_daily(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_row record;
  v_day text := private.nairobi_day(p_now)::text;
  v_inactive integer := (select inactive_days from private.progress_limits());
begin
  -- A pass ending in seven days, and in one.
  for v_row in
    select s.id, s.user_id, s.ends_at, t.school_id, sc.name as school_name,
           case when s.ends_at < p_now + interval '2 days' then 1 else 7 end as days_left
      from public.learner_subscriptions as s
      join public.learner_tracks as t on t.id = s.track_id
      left join public.schools as sc on sc.id = t.school_id
     where s.status = 'active'
       and ((s.ends_at >= p_now + interval '6 days' and s.ends_at < p_now + interval '7 days')
         or (s.ends_at >= p_now and s.ends_at < p_now + interval '1 day'))
       -- Not if another pass carries on after it.
       and not exists (select 1 from public.learner_subscriptions as later
                        where later.track_id = s.track_id and later.status = 'active'
                          and later.starts_at >= s.ends_at - interval '1 minute')
  loop
    if private.notify(v_row.user_id, 'pass_ending_soon', null,
                      jsonb_strip_nulls(jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_at)),
                      '/pass', 'pass-end:' || v_row.id::text || ':' || v_row.days_left) is not null then
      v_count := v_count + 1;
    end if;
    if v_row.school_id is not null and v_row.days_left = 7 then
      select count(*)::integer + v_count into v_count
        from (select private.notify(p.user_id, 'pass_ending_soon_school', v_row.school_id,
                       jsonb_strip_nulls(jsonb_build_object(
                         'school', v_row.school_name, 'ends', v_row.ends_at,
                         'student', private.person_name(v_row.user_id))),
                       '/school/' || v_row.school_id::text || '/students/' || l.id::text,
                       'pass-end:' || v_row.id::text || ':school', null, null, l.id) as made
                from public.school_student_links as l
                cross join lateral private.notify_school_people(l.school_id, l.branch_id, l.id,
                                     array['owner', 'admin']::public.school_role[]) as p
               where l.school_id = v_row.school_id and l.user_id = v_row.user_id and l.status = 'active') as x
       where x.made is not null;
    end if;
  end loop;

  -- A pass that ended in the last day (owner, 2026-12-06: one pass at a
  -- time, so the learner renews once it ends): told once, unless another
  -- pass carries on after it.
  for v_row in
    select s.id, s.user_id, s.ends_at, sc.name as school_name
      from public.learner_subscriptions as s
      join public.learner_tracks as t on t.id = s.track_id
      left join public.schools as sc on sc.id = t.school_id
     where s.status = 'active'
       and s.ends_at >= p_now - interval '1 day' and s.ends_at < p_now
       and not exists (select 1 from public.learner_subscriptions as later
                        where later.track_id = s.track_id and later.status = 'active'
                          and later.ends_at > s.ends_at)
  loop
    if private.notify(v_row.user_id, 'pass_ended', null,
                      jsonb_strip_nulls(jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_at)),
                      '/pass', 'pass-ended:' || v_row.id::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- A school's deal ending within 30 days (owner, 2026-12-03): its owner
  -- and DriveRush staff, once per deal, while it is the school's latest (a
  -- newer deal already set says nothing). Only deals ending in the window.
  for v_row in
    select d.id, d.school_id, d.ends_on, sc.name as school_name
      from public.school_deals as d
      join public.schools as sc on sc.id = d.school_id and sc.status <> 'archived'
     where d.ends_on > private.nairobi_day(p_now)
       and d.ends_on <= private.nairobi_day(p_now) + 30
       and not exists (select 1 from public.school_deals as later
                        where later.school_id = d.school_id
                          and later.created_at > d.created_at)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, null, null, array['owner']::public.school_role[]) as p
     where private.notify(p.user_id, 'deal_ending', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_on),
             '/school/' || v_row.school_id::text || '/agreement',
             'deal-ending:' || v_row.id::text) is not null;
    select count(*)::integer + v_count into v_count
      from private.staff_people() as st
     where private.notify(st.user_id, 'deal_ending_staff', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_on),
             '/console/schools/' || v_row.school_id::text || '/payments',
             'deal-ending:' || v_row.id::text) is not null;
  end loop;

  -- Quiet for a week, with a running pass: told once, on the day it crosses.
  for v_row in
    select l.id as link_id, l.school_id, l.branch_id, l.user_id, sc.name as school_name
      from public.learner_track_summary as ts
      join public.learner_tracks as t on t.id = ts.track_id
      join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = t.user_id and l.status = 'active'
      join public.schools as sc on sc.id = l.school_id
     where ts.school_id is not null
       and ts.last_active_at >= p_now - make_interval(days => v_inactive + 1)
       and ts.last_active_at < p_now - make_interval(days => v_inactive)
       and private.track_running(t.id)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, v_row.branch_id, v_row.link_id,
                                        array['owner', 'admin']::public.school_role[]) as p
     where private.notify(p.user_id, 'student_inactive', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'student', private.person_name(v_row.user_id),
                                'days', v_inactive),
             '/school/' || v_row.school_id::text || '/students/' || v_row.link_id::text,
             'inactive:' || v_row.link_id::text || ':' || v_day, null, null, v_row.link_id) is not null;
  end loop;

  -- Ready for the test since yesterday.
  for v_row in
    select l.id as link_id, l.school_id, l.branch_id, l.user_id, sc.name as school_name
      from public.learner_track_summary as ts
      join public.learner_tracks as t on t.id = ts.track_id
      join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = t.user_id and l.status = 'active'
      join public.schools as sc on sc.id = l.school_id
     where ts.school_id is not null
       and ts.ready_at >= p_now - interval '1 day' and ts.ready_at < p_now
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, v_row.branch_id, v_row.link_id,
                                        array['owner', 'admin']::public.school_role[]) as p
     where private.notify(p.user_id, 'student_ready', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'student', private.person_name(v_row.user_id)),
             '/school/' || v_row.school_id::text || '/students/' || v_row.link_id::text,
             'ready:' || v_row.link_id::text) is not null;
  end loop;
  return v_count;
end;
$$;

-- Nightly: read notifications go after 90 days, unread after 180, in
-- batches (no long lock, no bloat). Returns how many went.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (prune-notifications), tests
create or replace function private.prune_notifications(p_now timestamptz default now(), p_batch integer default 5000)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_gone integer;
begin
  loop
    delete from public.notifications
     where id in (select n.id from public.notifications as n
                   where (n.read_at is not null and n.created_at < p_now - interval '90 days')
                      or n.created_at < p_now - interval '180 days'
                   limit p_batch);
    get diagnostics v_gone = row_count;
    v_total := v_total + v_gone;
    exit when v_gone < p_batch;
  end loop;
  return v_total;
end;
$$;

-- Public wrappers the Edge Function and the deploy call (service role).

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.claim_notification_emails(p_batch integer default 50)
returns table (
  msg_id bigint,
  notification_id uuid,
  recipient_id uuid,
  email text,
  name text,
  kind text,
  school_name text,
  params jsonb,
  path text
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.claim_notification_emails(p_batch);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.ack_notification_email(p_msg_id bigint, p_notification_id uuid, p_state text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.ack_notification_email(p_msg_id, p_notification_id, p_state);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/stop (server, service role)
create or replace function public.stop_notification_email(p_user uuid, p_kind text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.stop_notification_email(p_user, p_kind);
$$;

revoke all on function private.set_job_secret(text, text) from public;
revoke all on function public.set_job_secret(text, text) from public;
revoke all on function private.setup_jobs() from public;
revoke all on function public.setup_jobs() from public;
revoke all on function private.kick_notification_emails() from public;
revoke all on function private.claim_notification_emails(integer) from public;
revoke all on function public.claim_notification_emails(integer) from public;
revoke all on function private.ack_notification_email(bigint, uuid, text) from public;
revoke all on function public.ack_notification_email(bigint, uuid, text) from public;
revoke all on function private.stop_notification_email(uuid, text) from public;
revoke all on function public.stop_notification_email(uuid, text) from public;
revoke all on function private.notify_daily(timestamptz) from public;
revoke all on function private.prune_notifications(timestamptz, integer) from public;
grant execute on function private.set_job_secret(text, text) to service_role;
grant execute on function public.set_job_secret(text, text) to service_role;
grant execute on function private.setup_jobs() to service_role;
grant execute on function public.setup_jobs() to service_role;
grant execute on function private.kick_notification_emails() to service_role;
grant execute on function private.claim_notification_emails(integer) to service_role;
grant execute on function public.claim_notification_emails(integer) to service_role;
grant execute on function private.ack_notification_email(bigint, uuid, text) to service_role;
grant execute on function public.ack_notification_email(bigint, uuid, text) to service_role;
grant execute on function private.stop_notification_email(uuid, text) to service_role;
grant execute on function public.stop_notification_email(uuid, text) to service_role;
grant execute on function private.notify_daily(timestamptz) to service_role;
grant execute on function private.prune_notifications(timestamptz, integer) to service_role;

comment on function private.set_job_secret(text, text) is 'Sets a jobs secret in Vault (functions_url, notification_emails_secret).';
comment on function public.set_job_secret(text, text) is 'The deploy''s way in to set_job_secret (service role only).';
comment on function private.setup_jobs() is 'Makes the email queue and schedules the jobs, idempotently.';
comment on function public.setup_jobs() is 'The deploy''s way in to setup_jobs (service role only).';
comment on function private.kick_notification_emails() is 'Wakes the email Edge Function when emails wait (pg_cron, every minute).';
comment on function private.claim_notification_emails(integer) is 'A batch of waiting emails for the Edge Function; gives up on one read five times.';
comment on function public.claim_notification_emails(integer) is 'The Edge Function''s way in to claim_notification_emails (service role only).';
comment on function private.ack_notification_email(bigint, uuid, text) is 'One email sent (gone from the queue) or to retry.';
comment on function public.ack_notification_email(bigint, uuid, text) is 'The Edge Function''s way in to ack_notification_email (service role only).';
comment on function private.stop_notification_email(uuid, text) is 'Turns one kind''s email off for a person (from a signed link).';
comment on function public.stop_notification_email(uuid, text) is 'The server''s way in to stop_notification_email (service role only).';
comment on function private.notify_daily(timestamptz) is 'Daily notifications: passes ending, students quiet for a week, students ready.';
comment on function private.prune_notifications(timestamptz, integer) is 'Nightly: read notifications after 90 days, unread after 180, in batches.';

-- ── supabase/schemas/schools/functions/school_members_list.sql
-- ===================================================
-- FUNCTION: school_members_list
-- ===================================================
-- A school's team for its dashboard: the owner and every admin, with their
-- email, name and branches. School members read school_members directly,
-- but not other accounts' profiles, so names and emails come from here.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff)
-- Callers: school dashboard (session)
create or replace function private.school_members_list(p_school_id uuid)
returns table (
  member_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  role public.school_role,
  branch_ids uuid[],
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select m.id, m.user_id, p.email, p.full_name, m.role,
         coalesce((select array_agg(mb.branch_id order by mb.branch_id)
                     from public.school_member_branches as mb where mb.member_id = m.id), '{}'),
         m.created_at
    from public.school_members as m
    left join public.profiles as p on p.id = m.user_id
   where m.school_id = p_school_id
   order by m.role, p.email;
end;
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership)
-- Callers: school dashboard (session)
create or replace function public.school_members_list(p_school_id uuid)
returns table (
  member_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  role public.school_role,
  branch_ids uuid[],
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_members_list(p_school_id);
$$;

revoke all on function private.school_members_list(uuid) from public;
revoke all on function public.school_members_list(uuid) from public;
grant execute on function private.school_members_list(uuid) to service_role;
grant execute on function public.school_members_list(uuid) to service_role;

comment on function private.school_members_list(uuid) is
  'School owner, admin or staff: the school''s owner and admins with email, name and branches.';
comment on function public.school_members_list(uuid) is
  'School owner, admin or staff: the school''s owner and admins with email, name and branches.';

-- ── supabase/schemas/schools/functions/school_profiles.sql
-- ===================================================
-- FUNCTIONS: a school's profile and branch details
-- ===================================================
-- The owner (or DriveRush staff) edits the words, colours and contacts. The
-- logo files are made and uploaded by the server (sharp, then the
-- school-media bucket with the service role), which then records them with
-- school_set_logo: no client ever writes a media path.

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   school (private.can_manage_school: owner or staff)
-- Callers: school dashboard profile tab, DriveRush console (session)
create or replace function private.school_update_profile(
  p_school_id uuid,
  p_tagline text,
  p_about text,
  p_phone text,
  p_whatsapp text,
  p_email text,
  p_website_url text,
  p_socials jsonb,
  p_brand_paint text,
  p_brand_ink text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage_school(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.school_profiles as p (
    school_id, tagline, about, phone, whatsapp, email, website_url, socials,
    brand_paint, brand_ink, updated_by
  ) values (
    p_school_id,
    nullif(btrim(p_tagline), ''),
    nullif(btrim(p_about), ''),
    nullif(btrim(p_phone), ''),
    nullif(btrim(p_whatsapp), ''),
    nullif(lower(btrim(p_email)), '')::extensions.citext,
    nullif(btrim(p_website_url), ''),
    coalesce(p_socials, '{}'::jsonb),
    nullif(lower(btrim(p_brand_paint)), ''),
    nullif(lower(btrim(p_brand_ink)), ''),
    auth.uid()
  )
  on conflict (school_id) do update
    set tagline = excluded.tagline,
        about = excluded.about,
        phone = excluded.phone,
        whatsapp = excluded.whatsapp,
        email = excluded.email,
        website_url = excluded.website_url,
        socials = excluded.socials,
        brand_paint = excluded.brand_paint,
        brand_ink = excluded.brand_ink,
        updated_by = excluded.updated_by;
  perform private.audit(p_school_id, 'profile_updated');
end;
$$;

-- Records a logo the server has just uploaded and returns the path it
-- replaces (null if none), for the server to delete from the bucket.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; the server checks the owner first)
-- Callers: school dashboard logo upload (server, service role); the seed
create or replace function private.school_set_logo(
  p_school_id uuid,
  p_kind text,
  p_ref jsonb,
  p_actor uuid
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_old jsonb;
begin
  if p_kind not in ('logo', 'logo_mono') then
    raise exception 'invalid_kind' using errcode = 'P0001';
  end if;
  insert into public.school_profiles (school_id, updated_by) values (p_school_id, p_actor)
  on conflict (school_id) do nothing;
  if p_kind = 'logo' then
    select logo into v_old from public.school_profiles where school_id = p_school_id for update;
    update public.school_profiles set logo = p_ref, updated_by = p_actor where school_id = p_school_id;
  else
    select logo_mono into v_old from public.school_profiles where school_id = p_school_id for update;
    update public.school_profiles set logo_mono = p_ref, updated_by = p_actor where school_id = p_school_id;
  end if;
  perform private.audit(p_school_id, 'logo_changed', p_actor => p_actor,
                        p_detail => jsonb_build_object('kind', p_kind));
  if v_old ->> 'path' is distinct from p_ref ->> 'path' then
    return v_old ->> 'path';
  end if;
  return null;
end;
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   school (private.can_manage_school: owner or staff)
-- Callers: school dashboard branches (session)
create or replace function private.school_update_branch_details(
  p_branch_id uuid,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_phone text,
  p_hours jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
begin
  select school_id into v_school_id from public.school_branches where id = p_branch_id;
  if v_school_id is null or not private.can_manage_school(v_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_branches
     set address = nullif(btrim(p_address), ''),
         lat = p_lat,
         lng = p_lng,
         phone = nullif(btrim(p_phone), ''),
         hours = p_hours
   where id = p_branch_id;
  perform private.audit(v_school_id, 'branch_updated', p_branch_id,
                        p_detail => jsonb_build_object('details', true));
end;
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   school (the private body checks private.can_manage_school)
-- Callers: school dashboard profile tab, DriveRush console (session)
create or replace function public.school_update_profile(
  p_school_id uuid,
  p_tagline text,
  p_about text,
  p_phone text,
  p_whatsapp text,
  p_email text,
  p_website_url text,
  p_socials jsonb,
  p_brand_paint text,
  p_brand_ink text
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_update_profile(
    p_school_id, p_tagline, p_about, p_phone, p_whatsapp, p_email,
    p_website_url, p_socials, p_brand_paint, p_brand_ink
  );
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; the server checks the owner first)
-- Callers: school dashboard logo upload (server, service role); the seed
create or replace function public.school_set_logo(
  p_school_id uuid,
  p_kind text,
  p_ref jsonb,
  p_actor uuid
)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.school_set_logo(p_school_id, p_kind, p_ref, p_actor);
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   school (the private body checks private.can_manage_school)
-- Callers: school dashboard branches (session)
create or replace function public.school_update_branch_details(
  p_branch_id uuid,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_phone text,
  p_hours jsonb
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_update_branch_details(p_branch_id, p_address, p_lat, p_lng, p_phone, p_hours);
$$;

revoke all on function private.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) from public;
revoke all on function private.school_set_logo(uuid, text, jsonb, uuid) from public;
revoke all on function private.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) from public;
revoke all on function public.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) from public;
revoke all on function public.school_set_logo(uuid, text, jsonb, uuid) from public;
revoke all on function public.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) from public;
grant execute on function private.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) to service_role;
grant execute on function private.school_set_logo(uuid, text, jsonb, uuid) to service_role;
grant execute on function private.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) to service_role;
grant execute on function public.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) to service_role;
grant execute on function public.school_set_logo(uuid, text, jsonb, uuid) to service_role;
grant execute on function public.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) to service_role;

comment on function private.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) is
  'School owner or staff: sets the profile''s words, contacts, socials and brand colours.';
comment on function private.school_set_logo(uuid, text, jsonb, uuid) is
  'Server only: records an uploaded logo (logo or logo_mono) and returns the path it replaces.';
comment on function private.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) is
  'School owner or staff: sets a branch''s address, map pin, phone and opening hours.';
comment on function public.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) is
  'School owner or staff: sets the profile''s words, contacts, socials and brand colours.';
comment on function public.school_set_logo(uuid, text, jsonb, uuid) is
  'Server only: records an uploaded logo (logo or logo_mono) and returns the path it replaces.';
comment on function public.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) is
  'School owner or staff: sets a branch''s address, map pin, phone and opening hours.';

-- ── supabase/schemas/schools/functions/school_liveries.sql
-- ===================================================
-- FUNCTIONS: the board's schools, liveries and sponsorships
-- ===================================================
-- board_schools() is the one thing the app reads to show schools: every
-- active school with a profile or a live livery, as one JSON array of words,
-- numbers and school-media paths (a few KB). The app caches it on the
-- server and the CDN; the files it names are cached by their own URLs.
-- Drafts, who made what, and inactive schools never appear in it.

-- Today in Kenya, the calendar sponsorships are written in.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.board_school_json, admin_end_sponsorship
create or replace function private.kenya_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Africa/Nairobi')::date;
$$;

-- One school as the app sees it, with the given livery (live or a draft
-- being previewed) or none.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: board_schools, admin_livery_draft_get
create or replace function private.board_school_json(p_school public.schools, p_livery public.school_liveries)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'slug', p_school.slug,
    'name', p_school.name,
    'sponsoring', exists (
      select 1 from public.school_sponsorships as sp
       where sp.school_id = p_school.id
         and sp.starts_on <= private.kenya_today()
         and (sp.ends_on is null or sp.ends_on >= private.kenya_today())
    ),
    'profile', (
      select jsonb_build_object(
        'tagline', p.tagline, 'about', p.about, 'phone', p.phone,
        'whatsapp', p.whatsapp, 'email', p.email, 'website_url', p.website_url,
        'socials', p.socials, 'brand_paint', p.brand_paint, 'brand_ink', p.brand_ink,
        'logo', p.logo, 'logo_mono', p.logo_mono
      )
        from public.school_profiles as p where p.school_id = p_school.id
    ),
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', b.name, 'town', b.town, 'address', b.address, 'lat', b.lat,
        'lng', b.lng, 'phone', b.phone, 'hours', b.hours
      ) order by b.name)
        from public.school_branches as b
       where b.school_id = p_school.id and b.is_active
    ), '[]'::jsonb),
    'livery', case when p_livery.id is null then null else jsonb_build_object(
      'id', p_livery.id, 'status', p_livery.status, 'base_color', p_livery.base_color,
      'rail', p_livery.rail, 'paint', p_livery.paint, 'top_board', p_livery.top_board,
      'banner', p_livery.banner, 'posters', p_livery.posters, 'marks', p_livery.marks,
      'thumbs', p_livery.thumbs
    ) end
  );
$$;

-- Access:  anon (anyone, guests included)
-- Guard:   public (only public schools: active and made ready by their
--          owner, private.is_active_school; their profile and live livery)
-- Callers: web root loader and /api/board-schools (server, cached)
create or replace function private.board_schools()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(private.board_school_json(s, l) order by s.name), '[]'::jsonb)
    from public.schools as s
    left join public.school_liveries as l on l.school_id = s.id and l.status = 'live'
   where private.is_active_school(s.id);
$$;

-- A draft (or any livery) shaped like a board_schools() entry, for staff to
-- preview on the board before it goes live.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: board ?livery= preview (staff session)
create or replace function private.admin_livery_draft_get(p_livery_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_livery public.school_liveries;
  v_school public.schools;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_livery from public.school_liveries where id = p_livery_id;
  if v_livery.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into v_school from public.schools where id = v_livery.school_id;
  return private.board_school_json(v_school, v_livery);
end;
$$;

-- Makes a draft or retired livery the school's live one; the one live
-- before is retired.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session); livery:publish --live (staff session)
create or replace function private.admin_publish_livery(p_livery_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select school_id into v_school_id from public.school_liveries where id = p_livery_id for update;
  if v_school_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.school_liveries
     set status = 'retired'
   where school_id = v_school_id and status = 'live' and id <> p_livery_id;
  update public.school_liveries
     set status = 'live', published_at = coalesce(published_at, now())
   where id = p_livery_id;
  perform private.audit(v_school_id, 'livery_published',
                        p_detail => jsonb_build_object('livery_id', p_livery_id));
end;
$$;

-- Takes a live livery off the board (the school shows plain cars until
-- another is published).
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_retire_livery(p_livery_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_liveries
     set status = 'retired', published_at = coalesce(published_at, now())
   where id = p_livery_id and status in ('live', 'draft');
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_set_sponsorship(
  p_school_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.schools where id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into public.school_sponsorships (school_id, starts_on, ends_on, note, created_by)
  values (p_school_id, p_starts_on, p_ends_on, nullif(btrim(p_note), ''), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Ends a sponsorship today (Kenyan date), or on an earlier set end.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_end_sponsorship(p_sponsorship_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_sponsorships
     set ends_on = greatest(starts_on, least(coalesce(ends_on, private.kenya_today()), private.kenya_today()))
   where id = p_sponsorship_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Access:  anon (anyone, guests included)
-- Guard:   public (the private body returns only public data)
-- Callers: web root loader and /api/board-schools (server, cached)
create or replace function public.board_schools()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.board_schools();
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: board ?livery= preview (staff session)
create or replace function public.admin_livery_draft_get(p_livery_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_livery_draft_get(p_livery_id);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session); livery:publish --live (staff session)
create or replace function public.admin_publish_livery(p_livery_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_publish_livery(p_livery_id);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_retire_livery(p_livery_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_retire_livery(p_livery_id);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_set_sponsorship(
  p_school_id uuid,
  p_starts_on date,
  p_ends_on date,
  p_note text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_sponsorship(p_school_id, p_starts_on, p_ends_on, p_note);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_end_sponsorship(p_sponsorship_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_end_sponsorship(p_sponsorship_id);
$$;

revoke all on function private.kenya_today() from public;
revoke all on function private.board_school_json(public.schools, public.school_liveries) from public;
revoke all on function private.board_schools() from public;
revoke all on function private.admin_livery_draft_get(uuid) from public;
revoke all on function private.admin_publish_livery(uuid) from public;
revoke all on function private.admin_retire_livery(uuid) from public;
revoke all on function private.admin_set_sponsorship(uuid, date, date, text) from public;
revoke all on function private.admin_end_sponsorship(uuid) from public;
revoke all on function public.board_schools() from public;
revoke all on function public.admin_livery_draft_get(uuid) from public;
revoke all on function public.admin_publish_livery(uuid) from public;
revoke all on function public.admin_retire_livery(uuid) from public;
revoke all on function public.admin_set_sponsorship(uuid, date, date, text) from public;
revoke all on function public.admin_end_sponsorship(uuid) from public;
grant execute on function private.kenya_today() to service_role;
grant execute on function private.board_school_json(public.schools, public.school_liveries) to service_role;
grant execute on function private.board_schools() to service_role;
grant execute on function private.admin_livery_draft_get(uuid) to service_role;
grant execute on function private.admin_publish_livery(uuid) to service_role;
grant execute on function private.admin_retire_livery(uuid) to service_role;
grant execute on function private.admin_set_sponsorship(uuid, date, date, text) to service_role;
grant execute on function private.admin_end_sponsorship(uuid) to service_role;
grant execute on function public.board_schools() to service_role;
grant execute on function public.admin_livery_draft_get(uuid) to service_role;
grant execute on function public.admin_publish_livery(uuid) to service_role;
grant execute on function public.admin_retire_livery(uuid) to service_role;
grant execute on function public.admin_set_sponsorship(uuid, date, date, text) to service_role;
grant execute on function public.admin_end_sponsorship(uuid) to service_role;

comment on function private.kenya_today() is
  'Today''s date in Kenya (Africa/Nairobi).';
comment on function private.board_school_json(public.schools, public.school_liveries) is
  'One school as the app sees it: slug, name, sponsoring, profile, branches and the given livery.';
comment on function private.board_schools() is
  'Every active school with a profile or live livery, public fields only: the app''s school manifest.';
comment on function private.admin_livery_draft_get(uuid) is
  'DriveRush staff: a livery (draft included) shaped like a board_schools() entry, for preview.';
comment on function private.admin_publish_livery(uuid) is
  'DriveRush staff: makes a livery the school''s live one and retires the one before.';
comment on function private.admin_retire_livery(uuid) is
  'DriveRush staff: takes a livery off the board.';
comment on function private.admin_set_sponsorship(uuid, date, date, text) is
  'DriveRush staff: records a sponsorship period (Kenyan dates; no end runs until ended).';
comment on function private.admin_end_sponsorship(uuid) is
  'DriveRush staff: ends a sponsorship today (Kenyan date).';
comment on function public.board_schools() is
  'Every active school with a profile or live livery, public fields only: the app''s school manifest.';
comment on function public.admin_livery_draft_get(uuid) is
  'DriveRush staff: a livery (draft included) shaped like a board_schools() entry, for preview.';
comment on function public.admin_publish_livery(uuid) is
  'DriveRush staff: makes a livery the school''s live one and retires the one before.';
comment on function public.admin_retire_livery(uuid) is
  'DriveRush staff: takes a livery off the board.';
comment on function public.admin_set_sponsorship(uuid, date, date, text) is
  'DriveRush staff: records a sponsorship period (Kenyan dates; no end runs until ended).';
comment on function public.admin_end_sponsorship(uuid) is
  'DriveRush staff: ends a sponsorship today (Kenyan date).';

-- ── supabase/schemas/students/functions/school_students.sql
-- ===================================================
-- FUNCTIONS: a school adds and releases students
-- ===================================================
-- The owner (any branch) or an admin of the branch; never DriveRush staff.

-- Invites a learner's email to a branch and returns the link id. The link is
-- always pending: the learner joins by paying the school's pass on DriveRush
-- (owner, 2026-11-30; private.settle_payment enrols them). Adding an email
-- already enrolled with this school is refused (already_linked); one still
-- waiting is sent again (private.invite_resend limits) and renewed for 30
-- days. A school
-- invites at most private.student_invite_daily_cap() new students in a
-- Nairobi day (invite_limit).
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch: owner or admin of the branch, school active)
-- Callers: school dashboard (session)
create or replace function private.school_add_student(p_branch_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := lower(btrim(p_email))::extensions.citext;
  v_branch public.school_branches;
  v_link_id uuid;
  v_open public.school_student_links;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_branch from public.school_branches where id = p_branch_id;
  if v_branch.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not v_branch.is_active then
    raise exception 'branch_inactive' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools where id = v_branch.school_id and status = 'active') then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;

  -- Already open with this school: an enrolment is refused (nothing to
  -- send); a waiting invite is sent again, within the limits, and renewed.
  select * into v_open from public.school_student_links
   where school_id = v_branch.school_id and email = v_email and status in ('pending', 'active')
   for update;
  if v_open.status = 'active' then
    raise exception 'already_linked' using errcode = 'P0001';
  end if;
  if v_open.id is not null then
    perform private.invite_resend(v_open.last_sent_at, v_open.sent_count);
    update public.school_student_links
       set expires_at = now() + private.invite_lifetime(),
           sent_count = sent_count + 1,
           last_sent_at = now()
     where id = v_open.id;
    perform private.audit(v_branch.school_id, 'invite_resent', v_open.branch_id, v_open.id);
    return v_open.id;
  end if;

  -- A school invites at most so many new students a day (each one is an
  -- email to any address): the pen test, 2026-11-28.
  if (select count(*) from public.school_student_links as l
       where l.school_id = v_branch.school_id
         and l.added_at >= private.nairobi_day_start(now()))
     >= private.student_invite_daily_cap() then
    raise exception 'invite_limit' using errcode = 'P0001';
  end if;

  -- Always an invite, never an enrolment that starts by itself (owner,
  -- 2026-11-28/30): the learner says yes by paying before the school sees
  -- their progress, and the school is never told whether an email has an
  -- account (no user_id until the learner pays).
  -- Added in a class at once (school_add_students sets the batch) or alone.
  insert into public.school_student_links (school_id, branch_id, email, added_by, source)
  values (v_branch.school_id, p_branch_id, v_email, auth.uid(),
          case when coalesce(current_setting('driverush.audit_bulk', true), '') <> ''
               then 'bulk'::public.enrolment_source else 'invite' end)
  returning id into v_link_id;
  perform private.audit(v_branch.school_id, 'student_invited', p_branch_id, v_link_id);

  return v_link_id;
end;
$$;

-- Ends a learner's enrolment with this school now. They keep their pass
-- and its track; the school stops seeing them.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on the link's branch)
-- Callers: school dashboard (session)
create or replace function private.school_release_student(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.end_link(p_link_id, 'released');
  perform private.audit(v_link.school_id, 'student_released', v_link.branch_id, p_link_id,
                        p_subject_user_id => v_link.user_id);
end;
$$;

-- Withdraws a link that has not started.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on the link's branch)
-- Callers: school dashboard (session)
create or replace function private.school_cancel_student_invite(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_student_links
     set status = 'cancelled', ended_at = now()
   where id = p_link_id and status = 'pending';
  if not found then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.audit(v_link.school_id, 'invite_withdrawn', v_link.branch_id, p_link_id);
end;
$$;

-- Moves an open link to another branch of the same school. The caller must
-- work in both branches.
--
-- Access:  authenticated (school owner or admin of both branches, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on both branches)
-- Callers: school dashboard (session)
create or replace function private.school_move_student_branch(p_link_id uuid, p_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id;
  if v_link.id is null
     or not private.can_manage_branch(v_link.branch_id)
     or not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.school_branches
                  where id = p_branch_id and school_id = v_link.school_id and is_active) then
    raise exception 'invalid_branches' using errcode = 'P0001';
  end if;
  -- The school chose the branch now: a self-joined learner's pick (or the
  -- branch they were assigned) is no longer what the school sees.
  update public.school_student_links
     set branch_id = p_branch_id, branch_choice = null
   where id = p_link_id and status in ('pending', 'active');
  if not found then
    raise exception 'not_open' using errcode = 'P0001';
  end if;
  perform private.audit(v_link.school_id, 'student_moved', p_branch_id, p_link_id,
                        p_subject_user_id => v_link.user_id,
                        p_detail => jsonb_build_object('from_branch_id', v_link.branch_id, 'to_branch_id', p_branch_id));
end;
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_add_student(p_branch_id uuid, p_email text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.school_add_student(p_branch_id, p_email);
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_release_student(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_release_student(p_link_id);
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_cancel_student_invite(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_cancel_student_invite(p_link_id);
$$;

-- Access:  authenticated (school owner or admin of both branches, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch on both)
-- Callers: school dashboard (session)
create or replace function public.school_move_student_branch(p_link_id uuid, p_branch_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_move_student_branch(p_link_id, p_branch_id);
$$;

revoke all on function private.school_add_student(uuid, text) from public;
revoke all on function private.school_release_student(uuid) from public;
revoke all on function private.school_cancel_student_invite(uuid) from public;
revoke all on function private.school_move_student_branch(uuid, uuid) from public;
revoke all on function public.school_add_student(uuid, text) from public;
revoke all on function public.school_release_student(uuid) from public;
revoke all on function public.school_cancel_student_invite(uuid) from public;
revoke all on function public.school_move_student_branch(uuid, uuid) from public;
grant execute on function private.school_add_student(uuid, text) to service_role;
grant execute on function private.school_release_student(uuid) to service_role;
grant execute on function private.school_cancel_student_invite(uuid) to service_role;
grant execute on function private.school_move_student_branch(uuid, uuid) to service_role;
grant execute on function public.school_add_student(uuid, text) to service_role;
grant execute on function public.school_release_student(uuid) to service_role;
grant execute on function public.school_cancel_student_invite(uuid) to service_role;
grant execute on function public.school_move_student_branch(uuid, uuid) to service_role;

comment on function private.school_add_student(uuid, text) is
  'School owner or branch admin (never staff): invites a learner email to a branch (the learner says yes).';
comment on function private.school_release_student(uuid) is
  'School owner or branch admin (never staff): ends a learner''s enrolment now (they keep their pass).';
comment on function private.school_cancel_student_invite(uuid) is
  'School owner or branch admin (never staff): withdraws a link that has not started.';
comment on function private.school_move_student_branch(uuid, uuid) is
  'School owner or admin of both branches (never staff): moves an open link to another branch.';
comment on function public.school_add_student(uuid, text) is
  'School owner or branch admin (never staff): invites a learner email to a branch (the learner says yes).';
comment on function public.school_release_student(uuid) is
  'School owner or branch admin (never staff): ends a learner''s enrolment now (they keep their pass).';
comment on function public.school_cancel_student_invite(uuid) is
  'School owner or branch admin (never staff): withdraws a link that has not started.';
comment on function public.school_move_student_branch(uuid, uuid) is
  'School owner or admin of both branches (never staff): moves an open link to another branch.';

-- ── supabase/schemas/students/functions/invite_resend.sql
-- ===================================================
-- FUNCTIONS: invites lapse, and are sent again within limits
-- ===================================================
-- Owner, 2026-11-26. A student's pending link and an owner or admin invite
-- lapse 7 days after they were last sent (private.invite_lifetime): they stay pending, but no one
-- can accept them and nothing counts them (the 50-admin count, the console). Sending one again renews it for 7 days.
-- Each is sent at most 5 times, at least 10 minutes apart, so a school cannot
-- flood an inbox; after 5, withdraw it and add the person again.

-- Refuses a send that comes too soon or one too many; otherwise nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_add_student, school_add_admin, school_resend_student_invite,
--          school_resend_member_invite
create or replace function private.invite_resend(p_last_sent_at timestamptz, p_sent_count integer)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_last_sent_at > now() - interval '10 minutes' then
    raise exception 'resend_too_soon' using errcode = 'P0001';
  end if;
  if p_sent_count >= 5 then
    raise exception 'resend_limit' using errcode = 'P0001';
  end if;
end;
$$;

-- Sends a student's invite again: renews it for 7 days and returns what the
-- email needs. Only a link still waiting.
--
-- Access:  authenticated (school owner or admin of the link's branch, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on the link's branch)
-- Callers: school dashboard (session)
create or replace function private.school_resend_student_invite(p_link_id uuid)
returns table (email text, branch_name text, school_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.invite_resend(v_link.last_sent_at, v_link.sent_count);
  update public.school_student_links
     set expires_at = now() + private.invite_lifetime(),
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = p_link_id;
  perform private.audit(v_link.school_id, 'invite_resent', v_link.branch_id, p_link_id);
  return query
    select v_link.email::text, b.name, s.name
      from public.school_branches as b
      join public.schools as s on s.id = b.school_id
     where b.id = v_link.branch_id;
end;
$$;

-- Sends an owner or admin invite again: renews it for 7 days and returns
-- what the email needs. A school's owner may re-send admin invites; an owner
-- invite (a hand-over) is DriveRush staff's. Sending it again never joins
-- anyone: the person accepts it themselves (owner, 2026-11-30).
--
-- Access:  authenticated (school owner for admin invites, or DriveRush staff)
-- Guard:   admin (private.can_manage_school; owner invites private.is_staff)
-- Callers: school dashboard (session), console (session)
create or replace function private.school_resend_member_invite(p_invite_id uuid)
returns table (email text, role public.school_role, branch_ids uuid[], school_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.school_member_invites;
begin
  select * into v_invite from public.school_member_invites where id = p_invite_id for update;
  if v_invite.id is null
     or not private.can_manage_school(v_invite.school_id)
     or (v_invite.role = 'owner' and not private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.invite_resend(v_invite.last_sent_at, v_invite.sent_count);
  -- A lapsed admin invite is not counted in the 50; renewing it must fit.
  if v_invite.role = 'admin' and v_invite.expires_at <= now() then
    perform private.assert_admin_room(v_invite.school_id);
  end if;
  update public.school_member_invites
     set expires_at = now() + private.invite_lifetime(),
         sent_count = sent_count + 1,
         last_sent_at = now()
   where id = p_invite_id;
  return query
    select v_invite.email::text, v_invite.role, v_invite.branch_ids, s.name
      from public.schools as s
     where s.id = v_invite.school_id;
end;
$$;

-- Access:  authenticated (school owner or admin of the link's branch, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_resend_student_invite(p_link_id uuid)
returns table (email text, branch_name text, school_name text)
language sql
security invoker
set search_path = ''
as $$
  select * from private.school_resend_student_invite(p_link_id);
$$;

-- Access:  authenticated (school owner for admin invites, or DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_school)
-- Callers: school dashboard (session), console (session)
create or replace function public.school_resend_member_invite(p_invite_id uuid)
returns table (email text, role public.school_role, branch_ids uuid[], school_name text)
language sql
security invoker
set search_path = ''
as $$
  select * from private.school_resend_member_invite(p_invite_id);
$$;

revoke all on function private.invite_resend(timestamptz, integer) from public;
revoke all on function private.school_resend_student_invite(uuid) from public;
revoke all on function public.school_resend_student_invite(uuid) from public;
revoke all on function private.school_resend_member_invite(uuid) from public;
revoke all on function public.school_resend_member_invite(uuid) from public;
grant execute on function private.invite_resend(timestamptz, integer) to service_role;
grant execute on function private.school_resend_student_invite(uuid) to service_role;
grant execute on function public.school_resend_student_invite(uuid) to service_role;
grant execute on function private.school_resend_member_invite(uuid) to service_role;
grant execute on function public.school_resend_member_invite(uuid) to service_role;

comment on function private.invite_resend(timestamptz, integer) is
  'Refuses an invite send under 10 minutes after the last one (resend_too_soon) or past 5 (resend_limit).';
comment on function private.school_resend_student_invite(uuid) is
  'School team: sends a waiting student invite again (renewed for 7 days), within the limits.';
comment on function public.school_resend_student_invite(uuid) is
  'School team: sends a waiting student invite again (renewed for 7 days), within the limits.';
comment on function private.school_resend_member_invite(uuid) is
  'Owner (admin invites) or staff: sends a waiting member invite again (renewed for 7 days), within the limits.';
comment on function public.school_resend_member_invite(uuid) is
  'Owner (admin invites) or staff: sends a waiting member invite again (renewed for 7 days), within the limits.';

-- ── supabase/schemas/students/functions/learner_links.sql
-- ===================================================
-- FUNCTIONS: a learner answers a school's invite
-- ===================================================
-- A learner joins a school by paying its pass (owner, 2026-11-30): the
-- invite's yes is the school's checkout (/pass?invite=), and settle_payment
-- enrols them. Accepting here is only for a learner who already has a pass
-- running with that school (the school released them, or they left, and it
-- invited them again): they rejoin without paying twice.

-- Rejoins a school whose pass is still running on the learner's track for
-- it; otherwise payment_required (the learner pays at /pass).
--
-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the link is for the caller: their account or confirmed email)
-- Callers: web (learner session)
create or replace function private.learner_accept_school_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_link public.school_student_links;
  v_track uuid;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  -- The invite is for the caller's confirmed email (it has no account on
  -- it until they join).
  if v_uid is null or v_link.id is null
     or not (v_link.user_id = v_uid
             or (v_link.user_id is null and v_link.email = private.my_confirmed_email())) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  if v_link.expires_at <= now() then
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools where id = v_link.school_id and status = 'active') then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;

  select t.id into v_track from public.learner_tracks as t
   where t.user_id = v_uid and t.school_id = v_link.school_id;
  if v_track is null or not private.track_running(v_track) then
    raise exception 'payment_required' using errcode = 'P0001';
  end if;

  delete from public.school_invite_declines where link_id = p_link_id;
  perform private.activate_link(p_link_id, v_uid);
  perform private.audit(v_link.school_id, 'learner_rejoined', v_link.branch_id, p_link_id,
                        p_subject_user_id => v_uid, p_actor_role => 'learner');
end;
$$;

-- Says no to an invite. The decline is the learner's own
-- (school_invite_declines): to the school the invite stays pending until it
-- lapses, so it never learns the email has an account.
--
-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the link is for the caller: their account or confirmed email)
-- Callers: web (learner session)
create or replace function private.learner_decline_school_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1 from public.school_student_links
     where id = p_link_id and status = 'pending'
       and (user_id = v_uid or (user_id is null and email = private.my_confirmed_email()))
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.school_invite_declines (link_id, user_id)
  values (p_link_id, v_uid)
  on conflict (link_id) do nothing;
end;
$$;

-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the private body checks the link is the caller's)
-- Callers: web (learner session)
create or replace function public.learner_accept_school_link(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.learner_accept_school_link(p_link_id);
$$;

-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the private body checks the link is the caller's)
-- Callers: web (learner session)
create or replace function public.learner_decline_school_link(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.learner_decline_school_link(p_link_id);
$$;

revoke all on function private.learner_accept_school_link(uuid) from public;
revoke all on function private.learner_decline_school_link(uuid) from public;
revoke all on function public.learner_accept_school_link(uuid) from public;
revoke all on function public.learner_decline_school_link(uuid) from public;
grant execute on function private.learner_accept_school_link(uuid) to service_role;
grant execute on function private.learner_decline_school_link(uuid) to service_role;
grant execute on function public.learner_accept_school_link(uuid) to service_role;
grant execute on function public.learner_decline_school_link(uuid) to service_role;

comment on function private.learner_accept_school_link(uuid) is
  'Learner: rejoins a school whose pass still runs on their track for it; else payment_required.';
comment on function private.learner_decline_school_link(uuid) is
  'Learner: declines a school invite, privately (the school sees it as unanswered).';
comment on function public.learner_accept_school_link(uuid) is
  'Learner: rejoins a school whose pass still runs on their track for it; else payment_required.';
comment on function public.learner_decline_school_link(uuid) is
  'Learner: declines a school invite, privately (the school sees it as unanswered).';

-- ── supabase/schemas/students/functions/student_months.sql
-- ===================================================
-- FUNCTIONS: invites and enrolments around the learner (owner, 2026-11-28/30)
-- ===================================================
-- The schools waiting for a learner, a learner leaving a school, and a school
-- adding many students at once.

-- The schools waiting for the caller to say yes: found by their confirmed
-- email (an invite carries no account until they join), still open, not
-- declined, from an active school.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for the caller's own email only)
-- Callers: /api/me/school-invites (learner session), the account schools page
create or replace function private.my_school_invites()
returns table (link_id uuid, school_name text, branch_name text, added_at timestamptz, expires_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := private.my_confirmed_email();
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select l.id, s.name, b.name, l.added_at, l.expires_at
      from public.school_student_links as l
      join public.schools as s on s.id = l.school_id and s.status = 'active'
      join public.school_branches as b on b.id = l.branch_id
     where l.status = 'pending' and l.expires_at > now()
       and (l.user_id = auth.uid() or (l.user_id is null and l.email = v_email))
       and not exists (select 1 from public.school_invite_declines as d where d.link_id = l.id)
     order by l.added_at;
end;
$$;

-- The learner leaves a school now (reason left). The school stops seeing
-- them; their pass and its track go on as they were.
--
-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the link's user_id is auth.uid())
-- Callers: account menu, the account schools page (learner session)
create or replace function private.learner_leave_school(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.school_student_links
     where id = p_link_id and user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.end_link(p_link_id, 'left');
  perform private.audit(l.school_id, 'learner_left', l.branch_id, l.id,
                        p_subject_user_id => l.user_id, p_actor_role => 'learner')
     from public.school_student_links as l where l.id = p_link_id;
end;
$$;

-- Adds many students to one branch at once: each email as
-- school_add_student would, one answer per email (invited, or why not).
-- At most 200 a time; repeated emails count once; answers in the order given.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   school (private.can_manage_branch, as school_add_student)
-- Callers: school dashboard (session)
create or replace function private.school_add_students(p_branch_id uuid, p_emails text[])
returns table (email text, link_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_link uuid;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(array_length(p_emails, 1), 0) = 0 then
    raise exception 'no_emails' using errcode = 'P0001';
  end if;
  if array_length(p_emails, 1) > 200 then
    raise exception 'too_many_emails' using errcode = 'P0001';
  end if;
  -- One batch (owner, 2026-11-30): each link's source is 'bulk', and each
  -- student's audit row carries the batch, so a notification can stand for
  -- the whole class. Local to this transaction.
  perform set_config('driverush.audit_bulk', gen_random_uuid()::text, true);
  -- In the order they were given, each email once.
  for v_email in
    select x.e
      from (select lower(btrim(u.e)) as e, min(u.n) as first
              from unnest(p_emails) with ordinality as u(e, n)
             where btrim(u.e) <> ''
             group by lower(btrim(u.e))) as x
     order by x.first
  loop
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      email := v_email; link_id := null; outcome := 'bad_email';
      return next;
      continue;
    end if;
    begin
      v_link := private.school_add_student(p_branch_id, v_email);
      email := v_email; link_id := v_link; outcome := 'invited';
    exception when sqlstate 'P0001' then
      email := v_email; link_id := null; outcome := sqlerrm;
    end;
    return next;
  end loop;
  perform set_config('driverush.audit_bulk', '', true);
end;
$$;

-- Public wrappers: what clients and the server call through the Data API.

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for the caller's own email)
-- Callers: /api/me/school-invites (learner session)
create or replace function public.my_school_invites()
returns table (link_id uuid, school_name text, branch_name text, added_at timestamptz, expires_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_school_invites();
$$;

-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the private body checks the link is the caller's)
-- Callers: account menu (learner session)
create or replace function public.learner_leave_school(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.learner_leave_school(p_link_id);
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   school (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_add_students(p_branch_id uuid, p_emails text[])
returns table (email text, link_id uuid, outcome text)
language sql
security invoker
set search_path = ''
as $$
  select * from private.school_add_students(p_branch_id, p_emails);
$$;

revoke all on function private.my_school_invites() from public;
revoke all on function private.learner_leave_school(uuid) from public;
revoke all on function private.school_add_students(uuid, text[]) from public;
revoke all on function public.my_school_invites() from public;
revoke all on function public.learner_leave_school(uuid) from public;
revoke all on function public.school_add_students(uuid, text[]) from public;
grant execute on function private.my_school_invites() to service_role;
grant execute on function private.learner_leave_school(uuid) to service_role;
grant execute on function private.school_add_students(uuid, text[]) to service_role;
grant execute on function public.my_school_invites() to service_role;
grant execute on function public.learner_leave_school(uuid) to service_role;
grant execute on function public.school_add_students(uuid, text[]) to service_role;

comment on function private.my_school_invites() is
  'The learner: the schools waiting for their confirmed email to say yes.';
comment on function public.my_school_invites() is
  'The learner: the schools waiting for their confirmed email to say yes.';
comment on function private.learner_leave_school(uuid) is
  'The learner: leaves a school now (ended, reason left); their pass goes on.';
comment on function public.learner_leave_school(uuid) is
  'The learner: leaves a school now (ended, reason left); their pass goes on.';
comment on function private.school_add_students(uuid, text[]) is
  'School owner or branch admin: invites up to 200 emails to a branch, one answer each.';
comment on function public.school_add_students(uuid, text[]) is
  'School owner or branch admin: invites up to 200 emails to a branch, one answer each.';

-- ── supabase/schemas/billing/functions/my_entitlement.sql
-- ===================================================
-- FUNCTION: my_entitlement
-- ===================================================
-- What the signed-in learner gets right now, from the track they chose
-- (owner, 2026-11-30: several passes at once, one progress track each, the
-- learner picks which one the app loads):
--   tier    school  the chosen track is a school's, its pass is running and
--                   the school is active: that school's car (school_slug,
--                   looked up in board_schools())
--           paid    the chosen track is their own and its pass is running:
--                   sponsor schools take turns
--           free    the chosen track's pass is not running
--   school_*        the chosen track's school (also once its pass has ended,
--                   so the app can say whose pass ended)
--   full_access     the chosen track's pass is running: the course past the
--                   free levels opens
--   ends_at, pass_ends_at  when the chosen track's passes run out (in the
--                   past once ended)
--   writable        progress on the chosen track may be saved (the own track
--                   always; a school track while its pass runs)
--   other_running   another track has a pass running (to offer a switch)
--   pass_starts_at  when the pass running now on the chosen track started
--                   (null when none runs), so the app shows how much of it
--                   is left (a month or three, owner 2026-12-06)
-- pending_invites counts schools waiting for the learner (not declined).
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid() only)
-- Callers: web (learner session)
create or replace function private.my_entitlement()
returns table (
  tier text,
  school_id uuid,
  school_name text,
  school_slug text,
  branch_id uuid,
  ends_at timestamptz,
  pending_invites integer,
  full_access boolean,
  pass_ends_at timestamptz,
  chosen_track_id uuid,
  own_track_id uuid,
  writable boolean,
  other_running boolean,
  pass_starts_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_own uuid;
  v_track public.learner_tracks;
  v_school public.schools;
  v_branch uuid;
  v_running boolean;
  v_ends timestamptz;
  v_other boolean;
  v_pending integer;
  v_started timestamptz;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*)::integer into v_pending
    from public.school_student_links as l
    join public.schools as s on s.id = l.school_id and s.status = 'active'
   where (l.user_id = v_uid or (l.user_id is null and l.email = private.my_confirmed_email()))
     and l.status = 'pending' and l.expires_at > now()
     and not exists (select 1 from public.school_invite_declines as d where d.link_id = l.id);

  select t.id into v_own from public.learner_tracks as t
   where t.user_id = v_uid and t.school_id is null;
  select * into v_track from public.learner_tracks as t
   where t.id = private.chosen_track_id(v_uid);

  v_running := v_track.id is not null and private.track_running(v_track.id);
  v_ends := case when v_track.id is not null then private.track_pass_ends_at(v_track.id) end;
  if v_running then
    select min(s.starts_at) into v_started from public.learner_subscriptions as s
     where s.track_id = v_track.id and s.status = 'active'
       and s.starts_at <= now() and s.ends_at > now();
  end if;
  select exists (
    select 1 from public.learner_tracks as t
     where t.user_id = v_uid and t.id is distinct from v_track.id and private.track_running(t.id)
  ) into v_other;

  if v_track.school_id is not null then
    select * into v_school from public.schools as s where s.id = v_track.school_id;
    select l.branch_id into v_branch from public.school_student_links as l
     where l.school_id = v_track.school_id and l.user_id = v_uid and l.status = 'active'
     limit 1;
  end if;

  return query select
    case when v_running and v_school.status = 'active' then 'school'
         when v_running and v_track.school_id is null then 'paid'
         else 'free' end,
    v_school.id, v_school.name, v_school.slug, v_branch,
    v_ends, v_pending, v_running, v_ends,
    v_track.id, v_own,
    v_track.id is null or v_track.school_id is null or v_running,
    v_other, v_started;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: web (learner session)
create or replace function public.my_entitlement()
returns table (
  tier text,
  school_id uuid,
  school_name text,
  school_slug text,
  branch_id uuid,
  ends_at timestamptz,
  pending_invites integer,
  full_access boolean,
  pass_ends_at timestamptz,
  chosen_track_id uuid,
  own_track_id uuid,
  writable boolean,
  other_running boolean,
  pass_starts_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_entitlement();
$$;

revoke all on function private.my_entitlement() from public;
revoke all on function public.my_entitlement() from public;
grant execute on function private.my_entitlement() to service_role;
grant execute on function public.my_entitlement() to service_role;

comment on function private.my_entitlement() is
  'The signed-in learner''s chosen track now: tier (school, paid or free), its pass, whether it may be saved, and pending invites.';
comment on function public.my_entitlement() is
  'The signed-in learner''s chosen track now: tier (school, paid or free), its pass, whether it may be saved, and pending invites.';

-- ── supabase/schemas/billing/functions/school_deals.sql
-- ===================================================
-- FUNCTIONS: a school's deal with DriveRush (owner, 2026-12-03)
-- ===================================================
-- DriveRush keeps a percentage of the price of each pass a learner buys
-- through a school (owner, 2026-12-06; a flat KES share before). The
-- percentage is a deal DriveRush staff set per school (10% to 50%), for a
-- term (6 months by default), subject to change: every change is a new deal
-- (public.school_deals, append-only), audited (`deal_set`) and told to the
-- owner (the `deal_changed` notification, and the server's email with the
-- agreement as a PDF). The owner reads it on the dashboard's Agreement page
-- and says they have read it (school_acknowledge_deal).
--
-- The deal in force is the latest that has started, by Kenyan date
-- (current_deal); a school without one pays the plan's default_percent.
-- The checkout and what the dashboard shows read it here (deal_percent), and
-- turn it into shillings in one place (deal_cut_kes: rounded down, so any
-- part of a shilling stays with the school).

-- The deal in force for a school today: the latest that has started (by
-- Kenyan date), even past its end until a new one is set. A row of nulls
-- when the school has none.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: deal_percent
create or replace function private.current_deal(p_school_id uuid)
returns public.school_deals
language sql
stable
security definer
set search_path = ''
as $$
  select d.* from public.school_deals as d
   where d.school_id = p_school_id
     and d.starts_on <= private.kenya_today()
   order by d.starts_on desc, d.created_at desc
   limit 1;
$$;

-- The percentage of each pass's price DriveRush keeps through this school
-- today: its deal's, or the plan's default for a school with no deal.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: deal_cut_kes, school_pass_info, pass_school_by_code, my_pass_offers, start_pass_checkout, set_school_deal, admin_conversion
create or replace function private.deal_percent(p_school_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (private.current_deal(p_school_id)).driverush_percent::integer,
    (select (p.limits ->> 'default_percent')::integer from public.plans as p where p.code = 'school_pass'),
    25
  );
$$;

-- p_percent per cent of p_price_kes, rounded down to the shilling.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: deal_cut_kes
create or replace function private.percent_of(p_price_kes integer, p_percent integer)
returns integer
language sql
immutable
security definer
set search_path = ''
as $$
  select (p_price_kes * p_percent) / 100;
$$;

-- What DriveRush keeps, in whole shillings, of a pass at p_price_kes
-- through this school today: its deal's percentage of the price, rounded
-- down (the part of a shilling stays with the school). The one place the
-- sum is done; the app's cutOf (deal-words.ts) mirrors it (parity test).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: start_pass_checkout, school_pass_info, the seed's history
create or replace function private.deal_cut_kes(p_school_id uuid, p_price_kes integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select private.percent_of(p_price_kes, private.deal_percent(p_school_id));
$$;

-- Records a new deal and audits it (`deal_set`, which tells the owner).
-- The percentage is 10 to 50; it starts today or later (never backdated),
-- within a year, and runs p_months (1 to 24) months. Returns the deal.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; its callers check the caller)
-- Callers: admin_set_school_deal, admin_create_school
create or replace function private.set_school_deal(
  p_school_id uuid,
  p_percent integer,
  p_starts_on date,
  p_months integer,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.kenya_today();
  v_starts date := coalesce(p_starts_on, private.kenya_today());
  v_months integer := coalesce(
    p_months,
    (select (p.limits ->> 'deal_months')::integer from public.plans as p where p.code = 'school_pass'),
    6
  );
  v_from integer := private.deal_percent(p_school_id);
  v_id uuid;
  v_ends date;
begin
  if p_percent is null or p_percent < 10 or p_percent > 50 then
    raise exception 'percent_out_of_range' using errcode = 'P0001';
  end if;
  if v_months < 1 or v_months > 24 then
    raise exception 'bad_term' using errcode = 'P0001';
  end if;
  -- A deal is never backdated: payments already made keep their split.
  if v_starts < v_today or v_starts > v_today + 365 then
    raise exception 'deal_backdated' using errcode = 'P0001';
  end if;
  v_ends := (v_starts + make_interval(months => v_months))::date;
  insert into public.school_deals (school_id, driverush_percent, starts_on, ends_on, note, created_by)
  values (p_school_id, p_percent, v_starts, v_ends, nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  perform private.audit(p_school_id, 'deal_set', p_detail => jsonb_build_object(
    'deal_id', v_id, 'percent', p_percent, 'from_percent', v_from,
    'starts_on', v_starts, 'ends_on', v_ends));
  return v_id;
end;
$$;

-- DriveRush staff set a school's deal: the percentage of each pass's price
-- DriveRush keeps (10 to 50), from p_starts_on (today when null, never earlier) for
-- p_months months (the plan's deal_months when null). A new row every time;
-- the owner is told (deal_changed) and the server emails the agreement.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session); the seed
create or replace function private.admin_set_school_deal(
  p_school_id uuid,
  p_percent integer,
  p_starts_on date default null,
  p_months integer default null,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.school_status;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select s.status into v_status from public.schools as s where s.id = p_school_id;
  if v_status is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status = 'archived' then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  return private.set_school_deal(p_school_id, p_percent, p_starts_on, p_months, p_note);
end;
$$;

-- The server sent a deal's notice (the email with the agreement): marks it
-- once. Staff only, since staff make the changes that send it.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session, after the email)
create or replace function private.admin_mark_deal_notified(p_deal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_deals set notified_at = now()
   where id = p_deal_id and notified_at is null;
end;
$$;

-- The owner says they have read their school's deal: recorded once, with
-- who and when. Only the school's owner (never an admin, never staff).
--
-- Access:  authenticated (the school's owner)
-- Guard:   school (private.is_school_owner)
-- Callers: school dashboard Agreement page (session)
create or replace function private.school_acknowledge_deal(p_deal_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deal public.school_deals;
begin
  select * into v_deal from public.school_deals as d where d.id = p_deal_id;
  if v_deal.id is null or not private.is_school_owner(v_deal.school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_deal.acknowledged_at is not null then
    return;
  end if;
  update public.school_deals
     set acknowledged_at = now(), acknowledged_by = auth.uid()
   where id = p_deal_id;
  perform private.audit(v_deal.school_id, 'deal_acknowledged',
                        p_detail => jsonb_build_object('deal_id', p_deal_id));
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session); the seed
create or replace function public.admin_set_school_deal(
  p_school_id uuid,
  p_percent integer,
  p_starts_on date default null,
  p_months integer default null,
  p_note text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_deal(p_school_id, p_percent, p_starts_on, p_months, p_note);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session, after the email)
create or replace function public.admin_mark_deal_notified(p_deal_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_mark_deal_notified(p_deal_id);
$$;

-- Access:  authenticated (the school's owner)
-- Guard:   school (the private body checks private.is_school_owner)
-- Callers: school dashboard Agreement page (session)
create or replace function public.school_acknowledge_deal(p_deal_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_acknowledge_deal(p_deal_id);
$$;

revoke all on function private.current_deal(uuid) from public;
revoke all on function private.deal_percent(uuid) from public;
revoke all on function private.deal_cut_kes(uuid, integer) from public;
revoke all on function private.percent_of(integer, integer) from public;
revoke all on function private.set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function private.admin_set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function public.admin_set_school_deal(uuid, integer, date, integer, text) from public;
revoke all on function private.admin_mark_deal_notified(uuid) from public;
revoke all on function public.admin_mark_deal_notified(uuid) from public;
revoke all on function private.school_acknowledge_deal(uuid) from public;
revoke all on function public.school_acknowledge_deal(uuid) from public;
grant execute on function private.current_deal(uuid) to service_role;
grant execute on function private.deal_percent(uuid) to service_role;
grant execute on function private.deal_cut_kes(uuid, integer) to service_role;
grant execute on function private.percent_of(integer, integer) to service_role;
grant execute on function private.set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function private.admin_set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function public.admin_set_school_deal(uuid, integer, date, integer, text) to service_role;
grant execute on function private.admin_mark_deal_notified(uuid) to service_role;
grant execute on function public.admin_mark_deal_notified(uuid) to service_role;
grant execute on function private.school_acknowledge_deal(uuid) to service_role;
grant execute on function public.school_acknowledge_deal(uuid) to service_role;

comment on function private.current_deal(uuid) is
  'The deal in force for a school today: the latest that has started (Kenyan date).';
comment on function private.deal_percent(uuid) is
  'The percentage of each pass''s price DriveRush keeps through a school today: its deal''s, else the plan default.';
comment on function private.deal_cut_kes(uuid, integer) is
  'What DriveRush keeps, in whole shillings (rounded down), of a pass at this price through a school today.';
comment on function private.percent_of(integer, integer) is
  'A percentage of a price in shillings, rounded down to the shilling.';
comment on function private.set_school_deal(uuid, integer, date, integer, text) is
  'Records a new deal (10% to 50% of each pass, never backdated) and audits it (deal_set).';
comment on function private.admin_set_school_deal(uuid, integer, date, integer, text) is
  'Staff: a new deal for a school (the percentage of each pass DriveRush keeps, for a term). Returns the deal.';
comment on function public.admin_set_school_deal(uuid, integer, date, integer, text) is
  'Staff: a new deal for a school (the percentage of each pass DriveRush keeps, for a term). Returns the deal.';
comment on function private.admin_mark_deal_notified(uuid) is
  'Staff (the server, after the email): the deal''s notice went to the owner.';
comment on function public.admin_mark_deal_notified(uuid) is
  'Staff (the server, after the email): the deal''s notice went to the owner.';
comment on function private.school_acknowledge_deal(uuid) is
  'School owner only: they have read the deal (recorded once).';
comment on function public.school_acknowledge_deal(uuid) is
  'School owner only: they have read the deal (recorded once).';

-- ── supabase/schemas/billing/functions/self_enrolment.sql
-- ===================================================
-- FUNCTIONS: joining a school by yourself (owner, 2026-12-05)
-- ===================================================
-- A learner can find any school that takes payments on /pass
-- (pass_school_search) and pay its pass without the school's invite. The
-- school did not bring them, so DriveRush charges a self-enrolment fee on top
-- of the school's price (limits.self_enrol_fee_kes of the school_pass plan,
-- KES 200), on every pass, until the school enrols them as its own student
-- (school_enrol_self_joined). The school's share is untouched: DriveRush
-- leaves self_enrol_paystack_cover_kes (KES 6) of the fee with the school,
-- which pays Paystack's fee on the whole payment (bearer: subaccount).

-- The self-enrolment fee and the part of it left with the school for
-- Paystack's fee, from the school_pass plan.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; reads the public plans)
-- Callers: self_enrol_fee_for, start_pass_checkout
create or replace function private.self_enrol_fee()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (p.limits ->> 'self_enrol_fee_kes')::integer
                     from public.plans as p where p.code = 'school_pass'), 0);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; reads the public plans)
-- Callers: start_pass_checkout
create or replace function private.self_enrol_cover()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select least(private.self_enrol_fee(),
               coalesce((select (p.limits ->> 'self_enrol_paystack_cover_kes')::integer
                           from public.plans as p where p.code = 'school_pass'), 0));
$$;

-- The self-enrolment fee a learner pays on a school's pass: none when the
-- school brought them (an invite, pending or lapsed, as settle_payment takes
-- it up; an enrolment the school made; or a self-joined learner the school
-- has since enrolled as its own), otherwise the plan's fee.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: start_pass_checkout, pass_school_by_code, my_pass_offers
create or replace function private.self_enrol_fee_for(
  p_school_id uuid,
  p_user_id uuid,
  p_email extensions.citext
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (
           select 1 from public.school_student_links as l
            where l.school_id = p_school_id
              and ((l.status = 'active' and l.user_id = p_user_id
                    and (l.source <> 'school_code' or l.school_enrolled_at is not null))
                   or (l.status = 'pending'
                       and (l.user_id = p_user_id or l.email = p_email)))
         ) then 0
         else private.self_enrol_fee() end;
$$;

-- The schools a learner can join on /pass, found by name or code as they
-- type: only schools that are public and take payments, at most 8, the
-- exact code first, then names that start with the words, then the rest.
-- Nothing typed yet lists the first of them by name (owner, 2026-12-05:
-- the dropdown shows schools as it opens), and one letter already searches.
-- No price (it shows once they pick one, fee included).
--
-- Access:  authenticated (any signed-in learner)
-- Guard:   public (a paying school's name, code, towns and logo, nothing else)
-- Callers: /api/pass-schools (server, learner session)
create or replace function private.pass_school_search(p_query text)
returns table (
  school_id uuid,
  school_name text,
  code text,
  towns text[],
  logo text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
  v_like text;
begin
  if char_length(v_q) > 60 then
    return;
  end if;
  v_like := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select s.id, s.name, ps.code::text,
           coalesce((select array_agg(distinct b.town order by b.town)
                       from public.school_branches as b
                      where b.school_id = s.id and b.is_active and b.town is not null), '{}'::text[]),
           p.logo ->> 'path'
      from public.school_payment_settings as ps
      join public.schools as s on s.id = ps.school_id and s.status = 'active'
      left join public.school_profiles as p on p.school_id = s.id
     where ps.is_active
       and ps.paystack_subaccount_code is not null
       and (ps.code::text ilike v_like || '%' or s.name ilike '%' || v_like || '%')
       and private.is_active_school(s.id)
     order by upper(ps.code::text) = upper(v_q) desc,
              s.name ilike v_like || '%' desc,
              s.name
     limit 8;
end;
$$;

-- The school takes a learner who joined by themselves on as its own
-- student: from their next pass they pay the school's price, with no
-- self-enrolment fee. Once only; the learner is told.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on the link's branch)
-- Callers: school dashboard (session)
create or replace function private.school_enrol_self_joined(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'active' or v_link.source <> 'school_code'
     or v_link.school_enrolled_at is not null then
    raise exception 'not_self_joined' using errcode = 'P0001';
  end if;
  update public.school_student_links
     set school_enrolled_at = now(), school_enrolled_by = auth.uid()
   where id = p_link_id;
  perform private.audit(v_link.school_id, 'student_enrolled', v_link.branch_id, p_link_id,
                        p_subject_user_id => v_link.user_id,
                        p_detail => jsonb_build_object('price_kes',
                          (select ps.price_kes from public.school_payment_settings as ps
                            where ps.school_id = v_link.school_id)));
end;
$$;

-- Access:  authenticated (any signed-in learner)
-- Guard:   public (the private body returns only paying schools' public details)
-- Callers: /api/pass-schools (server, learner session)
create or replace function public.pass_school_search(p_query text)
returns table (
  school_id uuid,
  school_name text,
  code text,
  towns text[],
  logo text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.pass_school_search(p_query);
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_enrol_self_joined(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_enrol_self_joined(p_link_id);
$$;

revoke all on function private.self_enrol_fee() from public;
revoke all on function private.self_enrol_cover() from public;
revoke all on function private.self_enrol_fee_for(uuid, uuid, extensions.citext) from public;
revoke all on function private.pass_school_search(text) from public;
revoke all on function public.pass_school_search(text) from public;
revoke all on function private.school_enrol_self_joined(uuid) from public;
revoke all on function public.school_enrol_self_joined(uuid) from public;
grant execute on function private.self_enrol_fee() to service_role;
grant execute on function private.self_enrol_cover() to service_role;
grant execute on function private.self_enrol_fee_for(uuid, uuid, extensions.citext) to service_role;
grant execute on function private.pass_school_search(text) to service_role;
grant execute on function public.pass_school_search(text) to service_role;
grant execute on function private.school_enrol_self_joined(uuid) to service_role;
grant execute on function public.school_enrol_self_joined(uuid) to service_role;

comment on function private.self_enrol_fee() is
  'The self-enrolment fee on a school pass the school did not bring (school_pass plan limits).';
comment on function private.self_enrol_cover() is
  'The part of the self-enrolment fee left with the school for Paystack''s fee on it.';
comment on function private.self_enrol_fee_for(uuid, uuid, extensions.citext) is
  'The self-enrolment fee a learner pays on a school''s pass: none if the school invited or enrolled them.';
comment on function private.pass_school_search(text) is
  'Learner: schools that take payments, by name or code, at most 8 (name, code, towns, logo).';
comment on function public.pass_school_search(text) is
  'Learner: schools that take payments, by name or code, at most 8 (name, code, towns, logo).';
comment on function private.school_enrol_self_joined(uuid) is
  'School: takes a self-joined learner on as its own student; their next pass has no self-enrolment fee.';
comment on function public.school_enrol_self_joined(uuid) is
  'School: takes a self-joined learner on as its own student; their next pass has no self-enrolment fee.';

-- ── supabase/schemas/billing/functions/passes.sql
-- ===================================================
-- FUNCTIONS: a learner buys a pass (Paystack)
-- ===================================================
-- Owner, 2026-11-25. Three plans on sale (reference rows in
-- migrations/*_reference_plans.sql; every pass is a calendar month or
-- three, owner 2026-12-06):
--   learner_pass       a month, all to DriveRush: the price the su set, or
--                      the su's live price offer (pricing.sql,
--                      private.current_price), such as KES 10 at launch
--   learner_pass_3m    three months, the same way
--   school_pass        the school's own price for a month, no ceiling (owner,
--                      2026-11-26); DriveRush keeps the school's deal, a
--                      percentage of that price (owner, 2026-12-06: 10% to
--                      50%, set by staff, private.deal_percent, rounded down
--                      to the shilling by private.deal_cut_kes), the rest
--                      settles to the school's bank (Paystack subaccount),
--                      which pays Paystack's fee. The price is at least
--                      limits.min_school_price_kes (KES 100),
--                      private.school_min_price(school)
-- The 30-day extension is gone (owner, 2026-12-06).
--
-- Every pass belongs to one of the learner's tracks (owner, 2026-11-30): an
-- own pass to their own track, a school pass to their track for that school
-- (made at the first payment, as a copy of the progress they were on).
-- Passes on different tracks run in parallel. One pass at a time per track
-- (owner, 2026-12-06): no buying again while time runs on that track (a
-- pass, free time or a referral's days); they renew once it ends. Paying a
-- school's pass is how a learner joins it.
--
-- The flow: start_pass_checkout (learner session) writes a pending payment
-- with the amounts fixed; the server sends the learner to Paystack with our
-- reference; the webhook or the return page asks Paystack how it ended and
-- calls settle_payment or fail_payment (service role). Settling is
-- idempotent, so both may call it.

-- A school's pass offer, from the code the school handed out. Only a school
-- that can take payments answers (public, its payments set up). With it, the
-- self-enrolment fee the caller would pay on top of the price (none if the
-- school invited or enrolled them; self_enrolment.sql).
--
-- Access:  authenticated (any signed-in learner)
-- Guard:   public (a school's public price and branch names, nothing else)
-- Callers: /pass (server, learner session)
create or replace function private.pass_school_by_code(p_code text)
returns table (
  school_id uuid,
  school_name text,
  school_slug text,
  price_kes integer,
  driverush_percent integer,
  branches jsonb,
  self_enrol_fee_kes integer,
  logo text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, s.slug, ps.price_kes, private.deal_percent(s.id),
         coalesce((
           select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'town', b.town) order by b.name)
             from public.school_branches as b
            where b.school_id = s.id and b.is_active
         ), '[]'::jsonb),
         private.self_enrol_fee_for(s.id, auth.uid(), private.my_confirmed_email()),
         (select p.logo ->> 'path' from public.school_profiles as p where p.school_id = s.id)
    from public.school_payment_settings as ps
    join public.schools as s on s.id = ps.school_id and s.status = 'active'
   where ps.code = upper(btrim(p_code))::extensions.citext
     and ps.is_active
     and ps.paystack_subaccount_code is not null
     and private.is_active_school(s.id);
$$;

-- The schools the caller can pay through without typing a code: the
-- schools waiting for them (invites not declined or lapsed) and the schools
-- they are enrolled with (to renew), each with its price, the branch, and
-- the learner's track for that school if they have one, and the
-- self-enrolment fee a renewal carries (a learner who joined by themselves
-- and was not enrolled by the school since). Only schools that are public
-- and can take payments.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid() only)
-- Callers: /pass (server, learner session)
create or replace function private.my_pass_offers()
returns table (
  school_id uuid,
  school_name text,
  code text,
  price_kes integer,
  driverush_percent integer,
  branch_id uuid,
  branch_name text,
  linked boolean,
  link_id uuid,
  track_id uuid,
  track_ends_at timestamptz,
  self_enrol_fee_kes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select s.id, s.name, ps.code::text, ps.price_kes, private.deal_percent(s.id), b.id, b.name,
           l.status = 'active', l.id, t.id,
           case when t.id is not null then private.track_pass_ends_at(t.id) end,
           private.self_enrol_fee_for(s.id, v_uid, private.my_confirmed_email())
      from public.school_student_links as l
      join public.schools as s on s.id = l.school_id and s.status = 'active'
      join public.school_payment_settings as ps
        on ps.school_id = s.id and ps.is_active and ps.paystack_subaccount_code is not null
      join public.school_branches as b on b.id = l.branch_id
      left join public.learner_tracks as t on t.user_id = v_uid and t.school_id = s.id
     where private.is_active_school(s.id)
       and ((l.status = 'pending' and l.expires_at > now()
             and (l.user_id = v_uid or (l.user_id is null and l.email = private.my_confirmed_email()))
             and not exists (select 1 from public.school_invite_declines as d where d.link_id = l.id))
            or (l.user_id = v_uid and l.status = 'active'))
     order by l.status = 'active' desc, s.name;
end;
$$;

-- Starts a payment for the caller: a pending row with the amount and both
-- shares worked out here, never by the client. A school pass goes to the
-- school of the learner's invite or enrolment p_link_id, or of p_school_code;
-- its branch is p_branch_id (the learner picked it; optional, owner
-- 2026-12-05), else the link's branch, else the school's first open branch
-- (oldest, then by name), which the school sees was assigned and can move
-- them from. The school must be public and take payments. A learner the school
-- did not bring pays the self-enrolment fee on top (self_enrolment.sql). An
-- own pass costs its price now (private.current_price: the su's live offer,
-- else the list price). The pass's length and list price are fixed on the
-- payment too. Refused (pass_running) while time still runs on the track the
-- pass would go on: one pass at a time per track (owner, 2026-12-06). A call that matches a try of the last 30 minutes still
-- waiting (same pass, school, branch and amount) answers that try again,
-- with its checkout page; otherwise it is a new try with a new reference, at
-- most checkout_hourly_cap() an hour.
--
-- Access:  authenticated (the learner paying)
-- Guard:   self (the payment is the caller's own)
-- Callers: /pass action (server, learner session)
create or replace function private.start_pass_checkout(
  p_plan_code text,
  p_school_code text default null,
  p_branch_id uuid default null,
  p_link_id uuid default null
)
returns table (
  payment_id uuid,
  reference text,
  amount_kes integer,
  email text,
  school_id uuid,
  school_name text,
  checkout_url text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_again public.payments;
  v_email extensions.citext;
  v_plan public.plans;
  v_settings public.school_payment_settings;
  v_school public.schools;
  v_branch_id uuid;
  v_branch_picked boolean := false;
  v_link public.school_student_links;
  v_amount integer;
  v_share integer;
  v_percent integer;
  v_fee integer := 0;
  v_cover integer := 0;
  v_ref text := 'dr_' || replace(gen_random_uuid()::text, '-', '');
  v_payment_id uuid;
  v_list integer;
  v_offer uuid;
  v_track uuid;
  v_ends timestamptz;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select u.email::extensions.citext into v_email
    from auth.users as u where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'email_unconfirmed' using errcode = 'P0001';
  end if;

  select * into v_plan from public.plans as p
   where p.code = p_plan_code and p.is_active and p.audience = 'learner'
     and (p.code = 'school_pass' or p.code = any (private.own_pass_codes()));
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;

  if v_plan.code = 'school_pass' then
    if p_link_id is not null then
      -- The learner's own invite (by confirmed email, not lapsed) or
      -- enrolment.
      select * into v_link from public.school_student_links as l
       where l.id = p_link_id
         and ((l.status = 'pending' and l.expires_at > now()
               and (l.user_id = v_uid or (l.user_id is null and l.email = v_email)))
              or (l.status = 'active' and l.user_id = v_uid));
      if v_link.id is null then
        raise exception 'bad_invite' using errcode = 'P0001';
      end if;
      select * into v_settings from public.school_payment_settings as ps
       where ps.school_id = v_link.school_id;
    elsif nullif(btrim(p_school_code), '') is not null then
      select * into v_settings from public.school_payment_settings as ps
       where ps.code = upper(btrim(p_school_code))::extensions.citext;
    end if;
    if v_settings.school_id is not null then
      select * into v_school from public.schools as s
       where s.id = v_settings.school_id and s.status = 'active';
    end if;
    -- Only a school that is public (its owner made it ready) and takes
    -- payments sells a pass: a learner never pays into a half-made school.
    if v_school.id is null or not v_settings.is_active
       or v_settings.paystack_subaccount_code is null
       or not private.is_active_school(v_school.id) then
      raise exception 'bad_code' using errcode = 'P0001';
    end if;

    if p_branch_id is not null then
      select b.id into v_branch_id from public.school_branches as b
       where b.id = p_branch_id and b.school_id = v_school.id and b.is_active;
      if v_branch_id is null then
        raise exception 'branch_inactive' using errcode = 'P0001';
      end if;
      v_branch_picked := true;
    else
      select l.branch_id into v_branch_id
        from public.school_student_links as l
        join public.school_branches as b on b.id = l.branch_id and b.is_active
       where l.school_id = v_school.id and l.email = v_email and l.status in ('active', 'pending')
       order by l.id = v_link.id desc nulls last, l.status = 'active' desc
       limit 1;
      -- No pick and no link (owner, 2026-12-05: the branch is optional):
      -- the school's first open branch. A public school has one.
      if v_branch_id is null then
        select b.id into v_branch_id from public.school_branches as b
         where b.school_id = v_school.id and b.is_active
         order by b.created_at, b.name
         limit 1;
      end if;
      if v_branch_id is null then
        raise exception 'branch_required' using errcode = 'P0001';
      end if;
    end if;

    v_amount := v_settings.price_kes;
    -- A school price under the floor (the su raised it since) is refused,
    -- not raised behind the learner's back: the school sets a new price.
    if v_amount < private.school_min_price(v_school.id) then
      raise exception 'price_below_min' using errcode = 'P0001';
    end if;
    -- DriveRush's cut is the school's deal in force today, a percentage of
    -- its price (owner, 2026-12-06), fixed on the payment now with the
    -- percentage it came from.
    v_percent := private.deal_percent(v_school.id);
    v_share := private.deal_cut_kes(v_school.id, v_amount);
    if v_share is null or v_share <= 0 or v_share >= v_amount then
      raise exception 'price_below_min' using errcode = 'P0001';
    end if;
    -- A learner the school did not bring pays the self-enrolment fee on top
    -- (owner, 2026-12-05): DriveRush's, less the part left with the school
    -- for Paystack's fee on it, so the school's part is untouched.
    v_fee := private.self_enrol_fee_for(v_school.id, v_uid, v_email);
    if v_fee > 0 then
      v_cover := private.self_enrol_cover();
      v_amount := v_amount + v_fee;
      v_share := v_share + v_fee - v_cover;
    end if;
  else
    select c.price_kes, c.list_price_kes, c.offer_id into v_amount, v_list, v_offer
      from private.current_price(v_plan.id) as c;
    v_share := v_amount;
  end if;

  -- One pass at a time per track (owner, 2026-12-06): the learner renews
  -- once what runs on that track has ended.
  select t.id into v_track from public.learner_tracks as t
   where t.user_id = v_uid and t.school_id is not distinct from v_school.id;
  if v_track is not null then
    v_ends := private.track_pass_ends_at(v_track);
    if v_ends > now() then
      raise exception 'pass_running' using errcode = 'P0001',
        detail = to_char(v_ends at time zone 'Africa/Nairobi', 'YYYY-MM-DD"T"HH24:MI:SS');
    end if;
  end if;

  select * into v_again from public.payments as p
   where p.payer_user_id = v_uid and p.status = 'pending'
     and p.plan_id = v_plan.id and p.amount_kes = v_amount
     and p.school_id is not distinct from v_school.id
     and p.branch_id is not distinct from v_branch_id
     and p.branch_picked = v_branch_picked
     and p.checkout_url is not null
     and p.created_at > now() - interval '30 minutes'
   order by p.created_at desc
   limit 1;
  if v_again.id is not null then
    return query select v_again.id, v_again.provider_ref, v_amount, v_email::text,
                        v_school.id, v_school.name, v_again.checkout_url;
    return;
  end if;

  if (select count(*) from public.payments as p
       where p.payer_user_id = v_uid and p.created_at > now() - interval '1 hour')
     >= private.checkout_hourly_cap() then
    raise exception 'too_many_tries' using errcode = 'P0001';
  end if;

  insert into public.payments (
    payer_user_id, school_id, branch_id, plan_id, amount_kes,
    driverush_share_kes, school_share_kes, self_enrol_fee_kes, self_enrol_cover_kes, deal_percent,
    branch_picked, period, list_price_kes, price_offer_id, provider, provider_ref
  ) values (
    v_uid, v_school.id, v_branch_id, v_plan.id, v_amount,
    v_share, v_amount - v_share, v_fee, v_cover, v_percent, v_branch_picked,
    v_plan.period, v_list, v_offer, 'paystack', v_ref
  )
  returning id into v_payment_id;

  return query select v_payment_id, v_ref, v_amount, v_email::text, v_school.id, v_school.name,
                      null::text;
end;
$$;

-- Paystack says the payment succeeded for this amount: mark it and add the
-- pass to its track (owner, 2026-11-30). A learner pass or extension goes on
-- the learner's own track; a school pass on their track for that school,
-- made now if it is the first, as a copy of the board progress they were on.
-- Checkout refuses a pass while one runs on its track, so it starts now;
-- should two checkouts both be paid (two tabs), the money is never refused:
-- the second starts when the first ends, and the su's audit trail says so
-- (settled_while_running). Other tracks are not touched. The pass runs for
-- the length fixed at checkout. A school pass enrols the learner with that school
-- (their invite, or a new enrolment). The new pass's track becomes the
-- chosen one. A learner a friend invited earns that friend 7 free days
-- (private.reward_referral, once per friend). Returns the pass. Settling
-- twice returns the same pass and changes nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /webhooks/paystack, /pass/done (server, after verifying with Paystack); the seed
create or replace function private.settle_payment(
  p_reference text,
  p_amount_kes integer,
  p_fee_kes numeric,
  p_raw jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_plan public.plans;
  v_sub_id uuid;
  v_track_id uuid;
  v_from uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_email extensions.citext;
  v_link_id uuid;
begin
  select * into v_pay from public.payments
   where provider = 'paystack' and provider_ref = p_reference
   for update;
  if v_pay.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_pay.status = 'succeeded' then
    select id into v_sub_id from public.learner_subscriptions where payment_id = v_pay.id;
    return v_sub_id;
  end if;
  if v_pay.status = 'refunded' then
    raise exception 'refunded' using errcode = 'P0001';
  end if;
  if p_amount_kes is distinct from v_pay.amount_kes then
    raise exception 'amount_mismatch' using errcode = 'P0001';
  end if;
  if v_pay.payer_user_id is null then
    raise exception 'no_payer' using errcode = 'P0001';
  end if;

  update public.payments
     set status = 'succeeded', settled_at = now(), fee_kes = p_fee_kes, raw = p_raw
   where id = v_pay.id;

  select * into v_plan from public.plans where id = v_pay.plan_id;

  -- The pass's track.
  if v_pay.school_id is null then
    v_track_id := private.ensure_own_track(v_pay.payer_user_id);
  else
    select id into v_track_id from public.learner_tracks
     where user_id = v_pay.payer_user_id and school_id = v_pay.school_id
     for update;
    if v_track_id is null then
      v_from := coalesce(private.chosen_track_id(v_pay.payer_user_id),
                         private.ensure_own_track(v_pay.payer_user_id));
      insert into public.learner_tracks (user_id, school_id, copied_from)
      values (v_pay.payer_user_id, v_pay.school_id, v_from)
      returning id into v_track_id;
      perform private.copy_track_progress(v_from, v_track_id);
    end if;
  end if;

  select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.learner_subscriptions as s
   where s.track_id = v_track_id and s.status = 'active' and s.ends_at > now();
  v_end := v_start + coalesce(v_pay.period, v_plan.period);
  if v_start > now() then
    perform private.platform_audit('settled_while_running', jsonb_build_object(
      'payment_id', v_pay.id, 'track_id', v_track_id, 'starts_at', v_start, 'ends_at', v_end),
      v_pay.payer_user_id, v_pay.payer_user_id);
  end if;

  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source, payment_id)
  values (v_pay.payer_user_id, v_track_id, v_plan.id, v_start, v_end, 'payment', v_pay.id)
  returning id into v_sub_id;

  update public.learner_tracks set chosen_at = clock_timestamp() where id = v_track_id;

  -- A school pass enrols the learner with that school.
  if v_pay.school_id is not null then
    select u.email::extensions.citext into v_email from auth.users as u where u.id = v_pay.payer_user_id;

    select id into v_link_id from public.school_student_links
     where school_id = v_pay.school_id and user_id = v_pay.payer_user_id
       and status = 'active';
    if v_link_id is not null then
      -- Already enrolled: a renewal (the audit trail says so; owner, 2026-11-30).
      perform private.audit(v_pay.school_id, 'pass_renewed',
        (select branch_id from public.school_student_links where id = v_link_id), v_link_id,
        p_subject_user_id => v_pay.payer_user_id,
        p_detail => jsonb_build_object('payment_id', v_pay.id, 'ends_at', v_end,
                      'price_kes', v_pay.amount_kes - v_pay.self_enrol_fee_kes,
                      'self_enrol_fee_kes', v_pay.self_enrol_fee_kes),
        p_actor => v_pay.payer_user_id, p_actor_role => 'learner');
    else
      select id into v_link_id from public.school_student_links
       where school_id = v_pay.school_id and email = v_email and status = 'pending'
       for update;
      if v_link_id is not null then
        update public.school_student_links
           set branch_id = coalesce(v_pay.branch_id, branch_id)
         where id = v_link_id;
        delete from public.school_invite_declines where link_id = v_link_id;
        perform private.activate_link(v_link_id, v_pay.payer_user_id);
      else
        if v_pay.branch_id is null then
          raise exception 'no_branch' using errcode = 'P0001';
        end if;
        -- No invite: they found the school and paid on their own (its code),
        -- with the self-enrolment fee checkout added. (An invite sent
        -- between checkout and now is taken up above: they paid the fee.)
        -- The school sees whether they picked their branch or were given
        -- its first one (owner, 2026-12-05).
        insert into public.school_student_links (school_id, branch_id, email, user_id, status, starts_at,
                                                 source, branch_choice)
        values (v_pay.school_id, v_pay.branch_id, v_email, v_pay.payer_user_id, 'active', now(),
                'school_code', case when v_pay.branch_picked then 'picked' else 'assigned' end::public.branch_choice)
        returning id into v_link_id;
      end if;
      perform private.audit(v_pay.school_id, 'learner_joined',
        (select branch_id from public.school_student_links where id = v_link_id), v_link_id,
        p_subject_user_id => v_pay.payer_user_id,
        p_detail => jsonb_build_object('payment_id', v_pay.id, 'ends_at', v_end,
                      'source', (select source from public.school_student_links where id = v_link_id),
                      'branch_choice', (select branch_choice from public.school_student_links where id = v_link_id),
                      'price_kes', v_pay.amount_kes - v_pay.self_enrol_fee_kes,
                      'self_enrol_fee_kes', v_pay.self_enrol_fee_kes),
        p_actor => v_pay.payer_user_id, p_actor_role => 'learner');
    end if;
  end if;

  -- A friend invited them (owner, 2026-12-03): their first pass earns the
  -- inviter 7 free days, once per friend (referrals/functions/referrals.sql).
  perform private.reward_referral(v_pay.id);

  return v_sub_id;
end;
$$;

-- Paystack says the payment did not go through (or the learner gave up).
-- A settled payment is never failed.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /webhooks/paystack, /pass/done (server, after verifying with Paystack)
create or replace function private.fail_payment(p_reference text, p_raw jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.payments where provider = 'paystack' and provider_ref = p_reference) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.payments
     set status = 'failed', raw = p_raw
   where provider = 'paystack' and provider_ref = p_reference and status = 'pending';
end;
$$;

-- Money went back to the learner (refunded in the Paystack dashboard): the
-- payment is refunded and its pass stops counting (its track turns
-- read-only if no other pass runs on it). The enrolment stays, so the school
-- sees the pass ended. A referral reward the payment earned is reversed
-- (private.reverse_referral). Refunding twice changes nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /webhooks/paystack (server)
create or replace function private.refund_payment(p_reference text, p_raw jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
begin
  select * into v_pay from public.payments
   where provider = 'paystack' and provider_ref = p_reference
   for update;
  if v_pay.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_pay.status = 'refunded' then
    return;
  end if;
  if v_pay.status <> 'succeeded' then
    raise exception 'not_settled' using errcode = 'P0001';
  end if;

  update public.payments
     set status = 'refunded', raw = coalesce(v_pay.raw, '{}'::jsonb) || jsonb_build_object('refund', p_raw)
   where id = v_pay.id;
  update public.learner_subscriptions
     set status = 'cancelled'
   where payment_id = v_pay.id;
  -- The free days it earned the friend who invited them come back off.
  perform private.reverse_referral(v_pay.id, 'refunded');
end;
$$;

-- Access:  authenticated (any signed-in learner)
-- Guard:   public (the private body returns only a school's public offer)
-- Callers: /pass (server, learner session)
create or replace function public.pass_school_by_code(p_code text)
returns table (
  school_id uuid,
  school_name text,
  school_slug text,
  price_kes integer,
  driverush_percent integer,
  branches jsonb,
  self_enrol_fee_kes integer,
  logo text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.pass_school_by_code(p_code);
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: /pass (server, learner session)
create or replace function public.my_pass_offers()
returns table (
  school_id uuid,
  school_name text,
  code text,
  price_kes integer,
  driverush_percent integer,
  branch_id uuid,
  branch_name text,
  linked boolean,
  link_id uuid,
  track_id uuid,
  track_ends_at timestamptz,
  self_enrol_fee_kes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_pass_offers();
$$;

-- Access:  authenticated (the learner paying)
-- Guard:   self (the private body writes only the caller's own payment)
-- Callers: /pass action (server, learner session)
create or replace function public.start_pass_checkout(
  p_plan_code text,
  p_school_code text default null,
  p_branch_id uuid default null,
  p_link_id uuid default null
)
returns table (
  payment_id uuid,
  reference text,
  amount_kes integer,
  email text,
  school_id uuid,
  school_name text,
  checkout_url text
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.start_pass_checkout(p_plan_code, p_school_code, p_branch_id, p_link_id);
$$;

revoke all on function private.pass_school_by_code(text) from public;
revoke all on function public.pass_school_by_code(text) from public;
-- The payment flow reaches these through the Data API, which shows only
-- schema public: same-named wrappers, executable by the service role alone.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /api/webhooks/paystack, /pass/done (server, service role); the seed
create or replace function public.settle_payment(
  p_reference text,
  p_amount_kes integer,
  p_fee_kes numeric,
  p_raw jsonb
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.settle_payment(p_reference, p_amount_kes, p_fee_kes, p_raw);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /api/webhooks/paystack, /pass/done (server, service role)
create or replace function public.fail_payment(p_reference text, p_raw jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.fail_payment(p_reference, p_raw);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /api/webhooks/paystack (server, service role)
create or replace function public.refund_payment(p_reference text, p_raw jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.refund_payment(p_reference, p_raw);
$$;

revoke all on function private.my_pass_offers() from public;
revoke all on function public.my_pass_offers() from public;
grant execute on function private.my_pass_offers() to service_role;
grant execute on function public.my_pass_offers() to service_role;
revoke all on function private.start_pass_checkout(text, text, uuid, uuid) from public;
revoke all on function public.start_pass_checkout(text, text, uuid, uuid) from public;
revoke all on function private.settle_payment(text, integer, numeric, jsonb) from public;
revoke all on function private.fail_payment(text, jsonb) from public;
revoke all on function private.refund_payment(text, jsonb) from public;
grant execute on function private.pass_school_by_code(text) to service_role;
grant execute on function public.pass_school_by_code(text) to service_role;
grant execute on function private.start_pass_checkout(text, text, uuid, uuid) to service_role;
grant execute on function public.start_pass_checkout(text, text, uuid, uuid) to service_role;
grant execute on function private.settle_payment(text, integer, numeric, jsonb) to service_role;
revoke all on function public.settle_payment(text, integer, numeric, jsonb) from public;
revoke all on function public.fail_payment(text, jsonb) from public;
revoke all on function public.refund_payment(text, jsonb) from public;
grant execute on function public.settle_payment(text, integer, numeric, jsonb) to service_role;
grant execute on function public.fail_payment(text, jsonb) to service_role;
grant execute on function public.refund_payment(text, jsonb) to service_role;
grant execute on function private.fail_payment(text, jsonb) to service_role;
grant execute on function private.refund_payment(text, jsonb) to service_role;

comment on function private.pass_school_by_code(text) is
  'A school''s pass offer (name, price, active branches) from its code, if it can take payments.';
comment on function public.pass_school_by_code(text) is
  'A school''s pass offer (name, price, active branches) from its code, if it can take payments.';
comment on function private.my_pass_offers() is
  'Learner: the schools waiting for them or that they are enrolled with, taking payments, with price, branch and track.';
comment on function public.my_pass_offers() is
  'Learner: the schools waiting for them or that they are enrolled with, taking payments, with price, branch and track.';
comment on function private.start_pass_checkout(text, text, uuid, uuid) is
  'Learner: a pending payment for a pass, amounts and shares worked out here; returns our Paystack reference.';
comment on function public.start_pass_checkout(text, text, uuid, uuid) is
  'Learner: a pending payment for a pass, amounts and shares worked out here; returns our Paystack reference.';
comment on function private.settle_payment(text, integer, numeric, jsonb) is
  'Payment flow: marks a verified payment paid, adds the pass to its track and enrols a school pass''s learner. Idempotent.';
comment on function public.settle_payment(text, integer, numeric, jsonb) is
  'Payment flow: marks a verified payment paid, adds the pass to its track and enrols a school pass''s learner. Idempotent.';
comment on function public.fail_payment(text, jsonb) is
  'Payment flow: marks a pending payment failed.';
comment on function public.refund_payment(text, jsonb) is
  'Payment flow: marks a payment refunded and cancels its pass. Idempotent.';
comment on function private.fail_payment(text, jsonb) is
  'Payment flow: marks a pending payment failed.';
comment on function private.refund_payment(text, jsonb) is
  'Payment flow: marks a payment refunded and cancels its pass. Idempotent.';

-- ── supabase/schemas/billing/functions/pricing.sql
-- ===================================================
-- FUNCTIONS: prices the DriveRush su runs (owner, 2026-12-06)
-- ===================================================
-- The su changes DriveRush's own pass prices, the school pass's terms (the
-- self-enrolment fee, a new school's deal, the school's margin), runs price
-- offers on the own passes (the launch's KES 10 month), and gives learners
-- free time, all from the console's Pricing page, never by a release. Every
-- change is a row in platform_audit_events. A school's own price is never
-- touched here: it is its owner's (school_set_pass_price).
--
-- Checkout reads the price through private.current_price, so a change
-- applies to the next checkout; a payment already started keeps its amount
-- and length (payments.amount_kes, payments.period).

-- DriveRush's own passes: the plans the su prices and runs offers on.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: current_price, pass_prices, start_pass_checkout, admin_set_plan_price, admin_create_price_offer
create or replace function private.own_pass_codes()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['learner_pass', 'learner_pass_3m'];
$$;

-- The price of a plan right now: its live offer's, else its own. With the
-- list price and the offer, so checkout keeps both on the payment.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: start_pass_checkout, pass_prices
create or replace function private.current_price(p_plan_id uuid)
returns table (price_kes integer, list_price_kes integer, offer_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(o.price_kes, p.price_kes), p.price_kes, o.id
    from public.plans as p
    left join lateral (
      select po.id, po.price_kes from public.price_offers as po
       where po.plan_id = p.id and po.stopped_at is null
         and po.starts_at <= now() and (po.ends_at is null or po.ends_at > now())
       order by po.starts_at desc
       limit 1
    ) as o on true
   where p.id = p_plan_id;
$$;

-- DriveRush's own passes on sale now, for anyone (the /pass page, the offer
-- banner, the ad landing page): each with its length, list price, the price
-- today and the live offer if any.
--
-- Access:  anon (public prices)
-- Guard:   public (prices only)
-- Callers: /pass, /api/pass-offer, /start (server)
create or replace function private.pass_prices()
returns table (
  code text,
  name text,
  months integer,
  list_price_kes integer,
  price_kes integer,
  offer_id uuid,
  offer_label text,
  offer_starts_at timestamptz,
  offer_ends_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.code, p.name,
         (extract(year from p.period) * 12 + extract(month from p.period))::integer,
         c.list_price_kes, c.price_kes, c.offer_id, o.label, o.starts_at, o.ends_at
    from public.plans as p
    cross join lateral private.current_price(p.id) as c
    left join public.price_offers as o on o.id = c.offer_id
   where p.code = any (private.own_pass_codes()) and p.is_active
   order by p.period;
$$;

-- The su sets the list price of one of DriveRush's own passes (KES 1 to
-- 100,000). A live offer keeps its own price.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function private.admin_set_plan_price(p_code text, p_price_kes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_plan from public.plans as p
   where p.code = p_code and p.code = any (private.own_pass_codes())
   for update;
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;
  if p_price_kes is null or p_price_kes not between 1 and 100000 then
    raise exception 'bad_price' using errcode = 'P0001';
  end if;
  if p_price_kes = v_plan.price_kes then
    return;
  end if;
  update public.plans set price_kes = p_price_kes where id = v_plan.id;
  perform private.platform_audit('plan_price_set', jsonb_build_object(
    'plan', v_plan.code, 'from', v_plan.price_kes, 'to', p_price_kes));
end;
$$;

-- The su sets the school pass's terms: the self-enrolment fee and the part of
-- it left with the school for Paystack's fee, a new school's first deal (the
-- percentage of each pass DriveRush keeps, 10 to 50), the lowest price any
-- school may set, and a deal's term in months. A school priced under a new
-- floor stops selling until its owner sets a new price.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function private.admin_set_school_pass_terms(
  p_self_enrol_fee_kes integer,
  p_self_enrol_cover_kes integer,
  p_default_percent integer,
  p_min_school_price_kes integer,
  p_deal_months integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_limits jsonb;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_self_enrol_fee_kes is null or p_self_enrol_fee_kes not between 0 and 5000
     or p_self_enrol_cover_kes is null or p_self_enrol_cover_kes not between 0 and p_self_enrol_fee_kes
     or p_default_percent is null or p_default_percent not between 10 and 50
     or p_min_school_price_kes is null or p_min_school_price_kes not between 50 and 5000
     or p_deal_months is null or p_deal_months not between 1 and 24 then
    raise exception 'bad_terms' using errcode = 'P0001';
  end if;
  select * into v_plan from public.plans as p where p.code = 'school_pass' for update;
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;
  v_limits := v_plan.limits || jsonb_build_object(
    'self_enrol_fee_kes', p_self_enrol_fee_kes,
    'self_enrol_paystack_cover_kes', p_self_enrol_cover_kes,
    'default_percent', p_default_percent,
    'min_school_price_kes', p_min_school_price_kes,
    'deal_months', p_deal_months);
  if v_limits = v_plan.limits then
    return;
  end if;
  update public.plans set limits = v_limits where id = v_plan.id;
  perform private.platform_audit('school_pass_terms_set', jsonb_build_object(
    'from', v_plan.limits, 'to', v_limits));
end;
$$;

-- The su runs a price on one of DriveRush's own passes, from p_starts_at
-- (now when null) to p_ends_at (until stopped when null). Below the list
-- price, and never overlapping another offer on the same pass that has not
-- ended or been stopped. Returns the offer.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function private.admin_create_price_offer(
  p_plan_code text,
  p_price_kes integer,
  p_label text,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_start timestamptz := greatest(coalesce(p_starts_at, now()), now());
  v_label text := btrim(p_label);
  v_id uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_plan from public.plans as p
   where p.code = p_plan_code and p.code = any (private.own_pass_codes()) and p.is_active
   for update;
  if v_plan.id is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;
  if p_price_kes is null or p_price_kes < 1 or p_price_kes >= v_plan.price_kes then
    raise exception 'bad_price' using errcode = 'P0001';
  end if;
  if v_label is null or char_length(v_label) not between 2 and 40 then
    raise exception 'bad_label' using errcode = 'P0001';
  end if;
  if p_ends_at is not null and p_ends_at <= v_start then
    raise exception 'bad_window' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.price_offers as o
     where o.plan_id = v_plan.id and o.stopped_at is null
       and (o.ends_at is null or o.ends_at > now())
       and tstzrange(o.starts_at, o.ends_at) && tstzrange(v_start, p_ends_at)
  ) then
    raise exception 'offer_overlaps' using errcode = 'P0001';
  end if;

  insert into public.price_offers (plan_id, price_kes, label, starts_at, ends_at, created_by)
  values (v_plan.id, p_price_kes, v_label, v_start, p_ends_at, auth.uid())
  returning id into v_id;
  perform private.platform_audit('price_offer_created', jsonb_build_object(
    'offer_id', v_id, 'plan', v_plan.code, 'price_kes', p_price_kes,
    'list_price_kes', v_plan.price_kes, 'starts_at', v_start, 'ends_at', p_ends_at));
  return v_id;
end;
$$;

-- The su stops an offer now (a scheduled one never starts). Stopping twice
-- changes nothing.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function private.admin_stop_price_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offer public.price_offers;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_offer from public.price_offers where id = p_offer_id for update;
  if v_offer.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_offer.stopped_at is not null or (v_offer.ends_at is not null and v_offer.ends_at <= now()) then
    return;
  end if;
  update public.price_offers set stopped_at = now(), stopped_by = auth.uid() where id = p_offer_id;
  perform private.platform_audit('price_offer_stopped', jsonb_build_object(
    'offer_id', p_offer_id, 'price_kes', v_offer.price_kes,
    'started', v_offer.starts_at <= now()));
end;
$$;

-- The su gives a learner free time on their own track (influencers, an ad's
-- winners, a support fix): p_months and p_days, added after any time already
-- running there, with a note saying why. Free time is a pass like any other
-- (source grant) but never counts as a sale. If the learner's chosen track
-- has nothing running, their own track is chosen, so the time is used.
-- Returns the pass.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console learner page (session)
create or replace function private.admin_grant_time(
  p_user_id uuid,
  p_months integer,
  p_days integer,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_track uuid;
  v_chosen uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_note text := btrim(p_note);
  v_sub uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_months, 0) not between 0 and 12 or coalesce(p_days, 0) not between 0 and 90
     or coalesce(p_months, 0) + coalesce(p_days, 0) = 0 then
    raise exception 'bad_length' using errcode = 'P0001';
  end if;
  if v_note is null or char_length(v_note) not between 2 and 200 then
    raise exception 'bad_note' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles as p where p.id = p_user_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  v_track := private.ensure_own_track(p_user_id);
  -- One grant at a time per track queues behind what runs.
  perform 1 from public.learner_tracks where id = v_track for update;
  select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.learner_subscriptions as s
   where s.track_id = v_track and s.status = 'active' and s.ends_at > now();
  v_end := v_start + make_interval(months => coalesce(p_months, 0), days => coalesce(p_days, 0));

  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
  select p_user_id, v_track, p.id, v_start, v_end, 'grant'
    from public.plans as p where p.code = 'staff_grant'
  returning id into v_sub;
  if v_sub is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;

  v_chosen := private.chosen_track_id(p_user_id);
  if v_chosen is distinct from v_track and not private.track_running(v_chosen) then
    update public.learner_tracks set chosen_at = clock_timestamp() where id = v_track;
  end if;

  perform private.platform_audit('time_granted', jsonb_build_object(
    'subscription_id', v_sub, 'months', coalesce(p_months, 0), 'days', coalesce(p_days, 0),
    'starts_at', v_start, 'ends_at', v_end, 'note', v_note), p_user_id);
  return v_sub;
end;
$$;

-- ── public wrappers ──────────────────────────────────────────────────────

-- Access:  anon (public prices)
-- Guard:   public (the private body returns prices only)
-- Callers: /pass, /api/pass-offer, /start (server)
create or replace function public.pass_prices()
returns table (
  code text,
  name text,
  months integer,
  list_price_kes integer,
  price_kes integer,
  offer_id uuid,
  offer_label text,
  offer_starts_at timestamptz,
  offer_ends_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.pass_prices();
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function public.admin_set_plan_price(p_code text, p_price_kes integer)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_plan_price(p_code, p_price_kes);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function public.admin_set_school_pass_terms(
  p_self_enrol_fee_kes integer,
  p_self_enrol_cover_kes integer,
  p_default_percent integer,
  p_min_school_price_kes integer,
  p_deal_months integer
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_pass_terms(p_self_enrol_fee_kes, p_self_enrol_cover_kes,
    p_default_percent, p_min_school_price_kes, p_deal_months);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function public.admin_create_price_offer(
  p_plan_code text,
  p_price_kes integer,
  p_label text,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_create_price_offer(p_plan_code, p_price_kes, p_label, p_starts_at, p_ends_at);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console Pricing page (session)
create or replace function public.admin_stop_price_offer(p_offer_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_stop_price_offer(p_offer_id);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console learner page (session)
create or replace function public.admin_grant_time(
  p_user_id uuid,
  p_months integer,
  p_days integer,
  p_note text
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_grant_time(p_user_id, p_months, p_days, p_note);
$$;

revoke all on function private.own_pass_codes() from public;
revoke all on function private.current_price(uuid) from public;
revoke all on function private.pass_prices() from public;
revoke all on function public.pass_prices() from public;
revoke all on function private.admin_set_plan_price(text, integer) from public;
revoke all on function public.admin_set_plan_price(text, integer) from public;
revoke all on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) from public;
revoke all on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) from public;
revoke all on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) from public;
revoke all on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) from public;
revoke all on function private.admin_stop_price_offer(uuid) from public;
revoke all on function public.admin_stop_price_offer(uuid) from public;
revoke all on function private.admin_grant_time(uuid, integer, integer, text) from public;
revoke all on function public.admin_grant_time(uuid, integer, integer, text) from public;
grant execute on function private.own_pass_codes() to service_role;
grant execute on function private.current_price(uuid) to service_role;
grant execute on function private.pass_prices() to service_role;
grant execute on function public.pass_prices() to service_role;
grant execute on function private.admin_set_plan_price(text, integer) to service_role;
grant execute on function public.admin_set_plan_price(text, integer) to service_role;
grant execute on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to service_role;
grant execute on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to service_role;
grant execute on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to service_role;
grant execute on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to service_role;
grant execute on function private.admin_stop_price_offer(uuid) to service_role;
grant execute on function public.admin_stop_price_offer(uuid) to service_role;
grant execute on function private.admin_grant_time(uuid, integer, integer, text) to service_role;
grant execute on function public.admin_grant_time(uuid, integer, integer, text) to service_role;

comment on function private.own_pass_codes() is
  'The plan codes of DriveRush''s own passes (priced by the su, open to price offers).';
comment on function private.current_price(uuid) is
  'A plan''s price now: its live offer''s, else its own; with the list price and the offer.';
comment on function private.pass_prices() is
  'DriveRush''s own passes on sale: length, list price, today''s price and the live offer.';
comment on function public.pass_prices() is
  'DriveRush''s own passes on sale: length, list price, today''s price and the live offer.';
comment on function private.admin_set_plan_price(text, integer) is
  'su: sets the list price of one of DriveRush''s own passes.';
comment on function public.admin_set_plan_price(text, integer) is
  'su: sets the list price of one of DriveRush''s own passes.';
comment on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) is
  'su: sets the school pass''s terms (self-enrolment fee and cover, a new school''s deal percentage, the lowest school price, deal months).';
comment on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) is
  'su: sets the school pass''s terms (self-enrolment fee and cover, a new school''s deal percentage, the lowest school price, deal months).';
comment on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) is
  'su: runs a price offer on an own pass for a window; no overlaps.';
comment on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) is
  'su: runs a price offer on an own pass for a window; no overlaps.';
comment on function private.admin_stop_price_offer(uuid) is
  'su: stops a price offer now.';
comment on function public.admin_stop_price_offer(uuid) is
  'su: stops a price offer now.';
comment on function private.admin_grant_time(uuid, integer, integer, text) is
  'su: gives a learner free time on their own track, after what runs.';
comment on function public.admin_grant_time(uuid, integer, integer, text) is
  'su: gives a learner free time on their own track, after what runs.';

-- ── supabase/schemas/billing/functions/school_passes.sql
-- ===================================================
-- FUNCTIONS: a school's pass code, price, bank and earnings
-- ===================================================
-- Owner, 2026-11-25: schools pay nothing and earn from every learner who pays
-- through them (price minus DriveRush's cut). Paystack settles the
-- school's share to its bank itself, so there is no balance to withdraw:
-- earnings are a read of the payments.
--
-- Owner, 2026-11-26: a school sets any price at or above
-- private.school_min_price(school). The owner asks for the bank; staff
-- approve it.
--
-- Owner, 2026-12-03: DriveRush's cut is the school's own deal
-- (school_deals.sql). Owner, 2026-12-06: the deal is a percentage of the
-- school's price (private.deal_percent, deal_cut_kes), and the lowest price
-- is one flat amount for every school (min_school_price_kes, KES 100).

-- The lowest price a school may set: the school_pass plan's
-- min_school_price_kes, the same for every school (the su sets it). Asked
-- per school, so a school-specific floor needs no change to its callers.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; reads the public plans)
-- Callers: school_pass_info, school_set_pass_price, school_request_bank, admin_set_school_payments, start_pass_checkout
create or replace function private.school_min_price(p_school_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (p.limits ->> 'min_school_price_kes')::integer
                      from public.plans as p where p.code = 'school_pass'), 100);
$$;

-- A free pass code from a school's short name: HELTZ, then HELTZ2, HELTZ3.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_request_bank
create or replace function private.new_pass_code(p_slug text)
returns extensions.citext
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_base text := left(upper(regexp_replace(coalesce(p_slug, ''), '[^A-Za-z0-9]', '', 'g')), 10);
  v_try text;
  v_n integer := 1;
begin
  if char_length(v_base) < 3 then
    v_base := rpad(v_base || 'DR', 3, 'X');
  end if;
  v_try := v_base;
  while exists (select 1 from public.school_payment_settings as ps where ps.code = v_try::extensions.citext) loop
    v_n := v_n + 1;
    v_try := v_base || v_n::text;
  end loop;
  return v_try::extensions.citext;
end;
$$;

-- The school's code and price, for its team to hand out, and (owner and
-- staff only) its bank and any bank waiting for DriveRush.
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (is_school_member or is_staff)
-- Callers: school dashboard (session), console (session)
create or replace function private.school_pass_info(p_school_id uuid)
returns table (
  code text,
  price_kes integer,
  driverush_percent integer,
  driverush_share_kes integer,
  min_price_kes integer,
  price_below_min boolean,
  ready boolean,
  bank_label text,
  account_name text,
  pending_bank_label text,
  pending_account_name text,
  requested_at timestamptz,
  reviewed_at timestamptz,
  review_note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner_view boolean;
  v_min integer;
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_owner_view := private.is_school_owner(p_school_id) or private.is_staff();
  v_min := private.school_min_price(p_school_id);
  return query
    select ps.code::text,
           ps.price_kes,
           private.deal_percent(p_school_id),
           -- DriveRush's cut at the school's price today, in shillings.
           private.deal_cut_kes(p_school_id, ps.price_kes),
           v_min,
           -- A floor the su raised past the school's price: checkout refuses
           -- (price_below_min) until the owner sets a new price.
           ps.price_kes < v_min,
           ps.is_active and ps.paystack_subaccount_code is not null,
           case when v_owner_view then ps.bank_label end,
           case when v_owner_view then ps.account_name end,
           case when v_owner_view then ps.pending_bank_label end,
           case when v_owner_view then ps.pending_account_name end,
           case when v_owner_view then ps.requested_at end,
           case when v_owner_view then ps.reviewed_at end,
           case when v_owner_view then ps.review_note end
      from public.school_payment_settings as ps
     where ps.school_id = p_school_id;
end;
$$;

-- The owner sets what their learners pay through the school: any price at or
-- above school_min_price(). Payments already started keep their price.
--
-- Access:  authenticated (the school owner, while the school is active)
-- Guard:   school (private.owns_open_school: never DriveRush staff)
-- Callers: school dashboard (session)
create or replace function private.school_set_pass_price(p_school_id uuid, p_price_kes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The price is the school's alone: its owner, never DriveRush staff.
  if not private.owns_open_school(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_price_kes is null or p_price_kes < private.school_min_price(p_school_id) or p_price_kes > 1000000 then
    raise exception 'price_out_of_range' using errcode = 'P0001';
  end if;
  update public.school_payment_settings
     set price_kes = p_price_kes, updated_by = auth.uid()
   where school_id = p_school_id;
  if not found then
    raise exception 'payments_not_set_up' using errcode = 'P0001';
  end if;
  perform private.audit(p_school_id, 'price_changed',
                        p_detail => jsonb_build_object('price_kes', p_price_kes));
end;
$$;

-- What the school earned: settled payments through it, newest first. Its
-- owner, its admins and staff all see every branch. A window on when they
-- settled (owner, 2026-12-06: reads never grow with the school's history):
-- from p_from, before p_to. The dashboard asks from the start of last month
-- (its two months' totals are whole) and is given the latest 50 as well, so
-- its list is never empty; a month's statement asks for that month. At most
-- 5,000 rows.
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (is_school_member or is_staff)
-- Callers: school dashboard (session), console (session)
create or replace function private.school_earnings(
  p_school_id uuid, p_branch_id uuid default null,
  p_from timestamptz default null, p_to timestamptz default null
)
returns table (
  payment_id uuid,
  paid_at timestamptz,
  learner_email text,
  branch_id uuid,
  branch_name text,
  price_kes integer,
  school_share_kes integer,
  status public.payment_status,
  driverush_share_kes integer,
  fee_kes numeric,
  net_kes numeric,
  self_enrol_fee_kes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- The school's owner, any of its admins (every branch: owner, 2026-11-30),
  -- or staff.
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    -- A learner who joined by themselves (owner, 2026-12-05) paid a
    -- self-enrolment fee on top: never the school's sale, so the school sees
    -- its own price, the deal's share, and Paystack's fee less the part of
    -- the fee DriveRush left with it.
    select p.id, p.settled_at, u.email::text, p.branch_id, b.name,
           p.amount_kes - p.self_enrol_fee_kes, p.school_share_kes, p.status,
           p.driverush_share_kes - p.self_enrol_fee_kes + p.self_enrol_cover_kes,
           coalesce(p.fee_kes, 0) - p.self_enrol_cover_kes,
           -- What reaches the school's bank: its share less Paystack's fee.
           p.school_share_kes - coalesce(p.fee_kes, 0),
           p.self_enrol_fee_kes
      from public.payments as p
      left join auth.users as u on u.id = p.payer_user_id
      left join public.school_branches as b on b.id = p.branch_id
     where p.school_id = p_school_id
       and p.status in ('succeeded', 'refunded')
       and (p_branch_id is null or p.branch_id = p_branch_id)
       and (p_to is null or p.settled_at < p_to)
       and (p_from is null or p.settled_at >= p_from
            or (p_to is null and p.id in (
                  select r.id from public.payments as r
                   where r.school_id = p_school_id
                     and r.status in ('succeeded', 'refunded')
                     and (p_branch_id is null or r.branch_id = p_branch_id)
                   order by r.settled_at desc
                   limit 50)))
     order by p.settled_at desc
     limit 5000;
end;
$$;

-- Records the bank an owner asked for, after the server made its Paystack
-- subaccount, as waiting for DriveRush. Makes the school's settings (code from
-- its short name, the usual first price) if it has none. Returns the
-- subaccount of an earlier request this one replaces (null if none), for the
-- server to switch off on Paystack.
--
-- Access:  service_role
-- Guard:   owner (p_actor must own the school: the server checks the owner
--          first, and the database again, so no caller of the service role
--          records a bank for someone else's school)
-- Callers: school dashboard bank form (server, service role)
create or replace function private.school_request_bank(
  p_school_id uuid,
  p_actor uuid,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
  v_replaced text;
begin
  select s.slug into v_slug from public.schools as s
   where s.id = p_school_id and s.status in ('setup', 'active');
  if v_slug is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.school_members as m
                  where m.school_id = p_school_id and m.user_id = p_actor
                    and m.role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select ps.pending_subaccount_code into v_replaced
    from public.school_payment_settings as ps where ps.school_id = p_school_id for update;
  -- One bank waits for DriveRush's check at a time: a change within the
  -- hour is refused (each one is a new Paystack subaccount).
  if exists (select 1 from public.school_payment_settings as ps
              where ps.school_id = p_school_id
                and ps.pending_subaccount_code is not null
                and ps.requested_at > now() - interval '1 hour') then
    raise exception 'bank_waiting' using errcode = 'P0001';
  end if;
  insert into public.school_payment_settings (
    school_id, code, price_kes, pending_subaccount_code, pending_bank_label,
    pending_account_name, requested_by, requested_at, updated_by
  ) values (
    p_school_id, private.new_pass_code(v_slug), greatest(700, private.school_min_price(p_school_id)),
    btrim(p_subaccount_code), btrim(p_bank_label), nullif(btrim(p_account_name), ''),
    p_actor, now(), p_actor
  )
  on conflict (school_id) do update
    set pending_subaccount_code = excluded.pending_subaccount_code,
        pending_bank_label = excluded.pending_bank_label,
        pending_account_name = excluded.pending_account_name,
        requested_by = excluded.requested_by,
        requested_at = excluded.requested_at,
        review_note = null,
        updated_by = excluded.updated_by;
  perform private.audit(p_school_id, 'bank_sent', p_actor => p_actor);
  return v_replaced;
end;
$$;

-- Staff approve or turn down the bank an owner asked for. Approving makes it
-- the live one and returns the subaccount it replaces; turning down clears it
-- (with a note the owner reads) and returns that one. Either way the returned
-- subaccount is for the server to switch off on Paystack.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_review_bank(
  p_school_id uuid,
  p_approve boolean,
  p_note text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.school_payment_settings;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_settings from public.school_payment_settings as ps
   where ps.school_id = p_school_id for update;
  if v_settings.pending_subaccount_code is null then
    raise exception 'nothing_to_review' using errcode = 'P0001';
  end if;
  if coalesce(p_approve, false) then
    update public.school_payment_settings
       set paystack_subaccount_code = v_settings.pending_subaccount_code,
           bank_label = v_settings.pending_bank_label,
           account_name = v_settings.pending_account_name,
           pending_subaccount_code = null, pending_bank_label = null,
           pending_account_name = null, requested_at = null,
           reviewed_by = auth.uid(), reviewed_at = now(), review_note = null,
           updated_by = auth.uid()
     where school_id = p_school_id;
    perform private.audit(p_school_id, 'bank_reviewed',
                          p_detail => jsonb_build_object('approved', true));
    return v_settings.paystack_subaccount_code;
  end if;
  update public.school_payment_settings
     set pending_subaccount_code = null, pending_bank_label = null,
         pending_account_name = null, requested_at = null,
         reviewed_by = auth.uid(), reviewed_at = now(),
         review_note = coalesce(nullif(btrim(p_note), ''), 'Not approved. Call DriveRush.'),
         updated_by = auth.uid()
   where school_id = p_school_id;
  perform private.audit(p_school_id, 'bank_reviewed',
                        p_detail => jsonb_build_object('approved', false));
  return v_settings.pending_subaccount_code;
end;
$$;

-- DriveRush staff set a school's passes directly: its code, and (when given)
-- a bank already checked with the school, live at once. With no subaccount
-- the bank stays as it is (a code or on/off change). Returns the subaccount
-- the new one replaces, for the server to switch off on Paystack.
--
-- Access:  authenticated (DriveRush su or admin; a new bank: su only)
-- Guard:   admin (private.is_staff; private.is_su for a subaccount)
-- Callers: DriveRush console (session); the seed
create or replace function private.admin_set_school_payments(
  p_school_id uuid,
  p_code text,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text,
  p_is_active boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
  v_new text := nullif(btrim(coalesce(p_subaccount_code, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- A bank set by DriveRush itself, with no owner's request and no second
  -- look, is for su only (the pen test, 2026-11-28); admins review the
  -- owner's request instead. A code change is any staff's.
  if v_new is not null and not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.schools where id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select ps.paystack_subaccount_code into v_old
    from public.school_payment_settings as ps where ps.school_id = p_school_id for update;
  insert into public.school_payment_settings as ps (
    school_id, code, price_kes, paystack_subaccount_code, bank_label, account_name,
    is_active, updated_by, reviewed_by, reviewed_at
  ) values (
    p_school_id, upper(btrim(p_code)), greatest(700, private.school_min_price(p_school_id)), v_new,
    nullif(btrim(p_bank_label), ''), nullif(btrim(coalesce(p_account_name, '')), ''),
    coalesce(p_is_active, true), auth.uid(),
    case when v_new is not null then auth.uid() end,
    case when v_new is not null then now() end
  )
  on conflict (school_id) do update
    set code = excluded.code,
        paystack_subaccount_code = coalesce(v_new, ps.paystack_subaccount_code),
        bank_label = case when v_new is not null then excluded.bank_label
                          else ps.bank_label end,
        account_name = case when v_new is not null then excluded.account_name
                            else ps.account_name end,
        reviewed_by = coalesce(excluded.reviewed_by, ps.reviewed_by),
        reviewed_at = coalesce(excluded.reviewed_at, ps.reviewed_at),
        is_active = excluded.is_active,
        updated_by = excluded.updated_by;
  return case when v_new is not null and v_old is distinct from v_new then v_old end;
end;
$$;

-- Banks owners asked for, waiting for DriveRush, oldest first.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_list_bank_requests()
returns table (
  school_id uuid,
  school_name text,
  pending_bank_label text,
  pending_account_name text,
  requested_at timestamptz,
  requested_by_email text,
  live_bank_label text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select ps.school_id, s.name, ps.pending_bank_label, ps.pending_account_name,
           ps.requested_at, u.email::text, ps.bank_label
      from public.school_payment_settings as ps
      join public.schools as s on s.id = ps.school_id
      left join auth.users as u on u.id = ps.requested_by
     where ps.pending_subaccount_code is not null
     order by ps.requested_at;
end;
$$;

-- One page of every payment, for staff: newest first, searched by the payer's
-- email, the school's name or the reference, filtered by status and school.
-- `total` is the count of every match (at most 10,001), on every row.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_list_payments(
  p_search text,
  p_status text,
  p_limit integer,
  p_offset integer,
  p_school_id uuid default null
)
returns table (
  id uuid,
  created_at timestamptz,
  settled_at timestamptz,
  status public.payment_status,
  payer_email text,
  school_id uuid,
  school_name text,
  plan_code text,
  amount_kes integer,
  driverush_share_kes integer,
  school_share_kes integer,
  fee_kes numeric,
  provider_ref text,
  total bigint,
  self_enrol_fee_kes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- The page's ids first (newest first, payments_created_idx), then the
  -- joins for those rows only. A search matches payers and schools by their
  -- own indexes (trigram on profiles, a school name) or the reference. The
  -- count stops at 10,000 (`total` 10001 means more).
  return query
    with matched as (
      select p.id, p.created_at
        from public.payments as p
       where (p_status is null or p_status = '' or p.status::text = p_status)
         and (p_school_id is null or p.school_id = p_school_id)
         and (v_q is null
              or p.provider_ref ilike '%' || v_q || '%'
              or p.payer_user_id in (select pr.id from public.profiles as pr
                                      where pr.email::text ilike '%' || v_q || '%')
              or p.school_id in (select sc.id from public.schools as sc
                                  where sc.name ilike '%' || v_q || '%'))
    ), counted as (
      select count(*) as n from (select 1 from matched limit 10001) as c
    ), page as (
      select m.id, m.created_at from matched as m
       order by m.created_at desc, m.id desc
       limit greatest(1, least(coalesce(p_limit, 20), 100))
      offset greatest(0, coalesce(p_offset, 0))
    )
    select p.id, p.created_at, p.settled_at, p.status, pr.email::text, p.school_id,
           s.name, pl.code, p.amount_kes, p.driverush_share_kes, p.school_share_kes,
           p.fee_kes, p.provider_ref, (select c.n from counted as c), p.self_enrol_fee_kes
      from page as g
      join public.payments as p on p.id = g.id
      left join public.profiles as pr on pr.id = p.payer_user_id
      left join public.schools as s on s.id = p.school_id
      left join public.plans as pl on pl.id = p.plan_id
     order by g.created_at desc, g.id desc;
end;
$$;

-- Money this month and last month (Kenyan calendar), for staff: settled
-- payments, what learners paid, DriveRush's and the schools' shares,
-- Paystack's fees, and the self-enrolment fees inside DriveRush's share.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_payment_totals()
returns table (
  month date,
  payments bigint,
  paid_kes bigint,
  driverush_kes bigint,
  schools_kes bigint,
  fees_kes numeric,
  refunded bigint,
  self_enrol_kes bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_this date := date_trunc('month', (now() at time zone 'Africa/Nairobi'))::date;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select m.month,
           count(p.id) filter (where p.status = 'succeeded'),
           coalesce(sum(p.amount_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.driverush_share_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.school_share_kes) filter (where p.status = 'succeeded'), 0)::bigint,
           coalesce(sum(p.fee_kes) filter (where p.status = 'succeeded'), 0),
           count(p.id) filter (where p.status = 'refunded'),
           coalesce(sum(p.self_enrol_fee_kes) filter (where p.status = 'succeeded'), 0)::bigint
      from (values (v_this), ((v_this - interval '1 month')::date)) as m (month)
      -- A range on settled_at (the Kenyan month's first and last instant),
      -- so the index answers it instead of a scan of every payment.
      left join public.payments as p
        on p.settled_at >= (m.month::timestamp at time zone 'Africa/Nairobi')
       and p.settled_at < ((m.month + interval '1 month')::timestamp at time zone 'Africa/Nairobi')
     group by m.month
     order by m.month desc;
end;
$$;

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body checks is_school_member or is_staff)
-- Callers: school dashboard (session), console (session)
create or replace function public.school_pass_info(p_school_id uuid)
returns table (
  code text,
  price_kes integer,
  driverush_percent integer,
  driverush_share_kes integer,
  min_price_kes integer,
  price_below_min boolean,
  ready boolean,
  bank_label text,
  account_name text,
  pending_bank_label text,
  pending_account_name text,
  requested_at timestamptz,
  reviewed_at timestamptz,
  review_note text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_pass_info(p_school_id);
$$;

-- Access:  authenticated (the school owner, while the school is active)
-- Guard:   school (the private body checks private.owns_open_school)
-- Callers: school dashboard (session)
create or replace function public.school_set_pass_price(p_school_id uuid, p_price_kes integer)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_set_pass_price(p_school_id, p_price_kes);
$$;

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body checks membership)
-- Callers: school dashboard (session), console (session)
create or replace function public.school_earnings(
  p_school_id uuid, p_branch_id uuid default null,
  p_from timestamptz default null, p_to timestamptz default null
)
returns table (
  payment_id uuid,
  paid_at timestamptz,
  learner_email text,
  branch_id uuid,
  branch_name text,
  price_kes integer,
  school_share_kes integer,
  status public.payment_status,
  driverush_share_kes integer,
  fee_kes numeric,
  net_kes numeric,
  self_enrol_fee_kes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_earnings(p_school_id, p_branch_id, p_from, p_to);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; the server checks the owner first)
-- Callers: school dashboard bank form (server, service role)
create or replace function public.school_request_bank(
  p_school_id uuid,
  p_actor uuid,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text
)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.school_request_bank(p_school_id, p_actor, p_subaccount_code, p_bank_label, p_account_name);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_review_bank(p_school_id uuid, p_approve boolean, p_note text)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.admin_review_bank(p_school_id, p_approve, p_note);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session); the seed
create or replace function public.admin_set_school_payments(
  p_school_id uuid,
  p_code text,
  p_subaccount_code text,
  p_bank_label text,
  p_account_name text,
  p_is_active boolean
)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_payments(
    p_school_id, p_code, p_subaccount_code, p_bank_label, p_account_name, p_is_active
  );
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_list_bank_requests()
returns table (
  school_id uuid,
  school_name text,
  pending_bank_label text,
  pending_account_name text,
  requested_at timestamptz,
  requested_by_email text,
  live_bank_label text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_list_bank_requests();
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_list_payments(
  p_search text,
  p_status text,
  p_limit integer,
  p_offset integer,
  p_school_id uuid default null
)
returns table (
  id uuid,
  created_at timestamptz,
  settled_at timestamptz,
  status public.payment_status,
  payer_email text,
  school_id uuid,
  school_name text,
  plan_code text,
  amount_kes integer,
  driverush_share_kes integer,
  school_share_kes integer,
  fee_kes numeric,
  provider_ref text,
  total bigint,
  self_enrol_fee_kes integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_list_payments(p_search, p_status, p_limit, p_offset, p_school_id);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_payment_totals()
returns table (
  month date,
  payments bigint,
  paid_kes bigint,
  driverush_kes bigint,
  schools_kes bigint,
  fees_kes numeric,
  refunded bigint,
  self_enrol_kes bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_payment_totals();
$$;

revoke all on function private.school_min_price(uuid) from public;
revoke all on function private.new_pass_code(text) from public;
revoke all on function private.school_pass_info(uuid) from public;
revoke all on function public.school_pass_info(uuid) from public;
revoke all on function private.school_set_pass_price(uuid, integer) from public;
revoke all on function public.school_set_pass_price(uuid, integer) from public;
revoke all on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) from public;
revoke all on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) from public;
revoke all on function private.school_request_bank(uuid, uuid, text, text, text) from public;
revoke all on function public.school_request_bank(uuid, uuid, text, text, text) from public;
revoke all on function private.admin_review_bank(uuid, boolean, text) from public;
revoke all on function public.admin_review_bank(uuid, boolean, text) from public;
revoke all on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) from public;
revoke all on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) from public;
revoke all on function private.admin_list_bank_requests() from public;
revoke all on function public.admin_list_bank_requests() from public;
revoke all on function private.admin_list_payments(text, text, integer, integer, uuid) from public;
revoke all on function public.admin_list_payments(text, text, integer, integer, uuid) from public;
revoke all on function private.admin_payment_totals() from public;
revoke all on function public.admin_payment_totals() from public;
grant execute on function private.school_min_price(uuid) to service_role;
grant execute on function private.new_pass_code(text) to service_role;
grant execute on function private.school_pass_info(uuid) to service_role;
grant execute on function public.school_pass_info(uuid) to service_role;
grant execute on function private.school_set_pass_price(uuid, integer) to service_role;
grant execute on function public.school_set_pass_price(uuid, integer) to service_role;
grant execute on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) to service_role;
grant execute on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) to service_role;
grant execute on function private.school_request_bank(uuid, uuid, text, text, text) to service_role;
grant execute on function public.school_request_bank(uuid, uuid, text, text, text) to service_role;
grant execute on function private.admin_review_bank(uuid, boolean, text) to service_role;
grant execute on function public.admin_review_bank(uuid, boolean, text) to service_role;
grant execute on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) to service_role;
grant execute on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) to service_role;
grant execute on function private.admin_list_bank_requests() to service_role;
grant execute on function public.admin_list_bank_requests() to service_role;
grant execute on function private.admin_list_payments(text, text, integer, integer, uuid) to service_role;
grant execute on function public.admin_list_payments(text, text, integer, integer, uuid) to service_role;
grant execute on function private.admin_payment_totals() to service_role;
grant execute on function public.admin_payment_totals() to service_role;

comment on function private.school_min_price(uuid) is
  'The lowest pass price for a school: the school_pass plan''s min_school_price_kes, the same for every school.';
comment on function private.new_pass_code(text) is
  'A free pass code made from a school''s short name.';
comment on function private.school_pass_info(uuid) is
  'School team: the school''s pass code, price, its deal''s percentage and cut at that price, the lowest price (and whether the price is below it), readiness; the bank to owner and staff.';
comment on function public.school_pass_info(uuid) is
  'School team: the school''s pass code, price, its deal''s percentage and cut at that price, the lowest price (and whether the price is below it), readiness; the bank to owner and staff.';
comment on function private.school_set_pass_price(uuid, integer) is
  'School owner only (never DriveRush staff): sets the school pass price (at least the school''s school_min_price, no ceiling).';
comment on function public.school_set_pass_price(uuid, integer) is
  'School owner only (never DriveRush staff): sets the school pass price (at least the school''s school_min_price, no ceiling).';
comment on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) is
  'School team: settled payments through the school, by branch for admins.';
comment on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) is
  'School team: settled payments through the school, by branch for admins.';
comment on function private.school_request_bank(uuid, uuid, text, text, text) is
  'Server (after its owner check): the bank an owner asked for, waiting for staff. Returns the request it replaces.';
comment on function public.school_request_bank(uuid, uuid, text, text, text) is
  'Server (after its owner check): the bank an owner asked for, waiting for staff. Returns the request it replaces.';
comment on function private.admin_review_bank(uuid, boolean, text) is
  'Staff: approve or turn down a bank an owner asked for. Returns the subaccount to switch off.';
comment on function public.admin_review_bank(uuid, boolean, text) is
  'Staff: approve or turn down a bank an owner asked for. Returns the subaccount to switch off.';
comment on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) is
  'Staff: a school''s pass code and (when given) its checked bank, live at once. Returns the subaccount replaced.';
comment on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) is
  'Staff: a school''s pass code and (when given) its checked bank, live at once. Returns the subaccount replaced.';
comment on function private.admin_list_bank_requests() is
  'Staff: banks owners asked for, waiting for approval.';
comment on function public.admin_list_bank_requests() is
  'Staff: banks owners asked for, waiting for approval.';
comment on function private.admin_list_payments(text, text, integer, integer, uuid) is
  'Staff: one page of every payment, searched and filtered.';
comment on function public.admin_list_payments(text, text, integer, integer, uuid) is
  'Staff: one page of every payment, searched and filtered.';
comment on function private.admin_payment_totals() is
  'Staff: this month''s and last month''s money (Kenyan calendar).';
comment on function public.admin_payment_totals() is
  'Staff: this month''s and last month''s money (Kenyan calendar).';

-- ── supabase/schemas/progress/functions/catalog_sync.sql
-- ===================================================
-- FUNCTIONS: loading the course catalog (owner, 2026-11-30)
-- ===================================================

-- Loads a catalog (supabase/catalog/catalog.json): upserts every course,
-- unit, task, level, sign, theory block and skill, sets or clears retired_at from the file, and
-- replaces the aliases. Nothing is ever deleted: a level that left the course
-- arrives marked retired. Returns what changed:
--   {"levels": n, "changed_levels": [ids new or with a new revision or
--    retirement], "course_set_changed": bool}
-- Loading the same file twice changes nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: supabase/seeds/catalog.sql (db:reset), the demo and staging seeds, scripts/catalog-push.ts (deploy), tests
create or replace function private.catalog_sync(p_catalog jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_counted_before text[];
  v_counted_after text[];
  v_changed text[];
begin
  if jsonb_typeof(p_catalog) is distinct from 'object'
     or jsonb_typeof(p_catalog -> 'levels') is distinct from 'array' then
    raise exception 'bad_catalog' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(id order by id), '{}') into v_counted_before
    from public.catalog_levels where retired_at is null and kind <> 'mock';
  -- (Theory lessons count too: a lesson added changes theory_total.)

  insert into public.catalog_courses (id, title, position, retired_at)
  select c ->> 'id', c ->> 'title', (c ->> 'position')::smallint, (c ->> 'retired')::timestamptz
    from jsonb_array_elements(p_catalog -> 'courses') as c
  on conflict (id) do update
    set title = excluded.title, position = excluded.position, retired_at = excluded.retired_at,
        updated_at = now()
  where (catalog_courses.title, catalog_courses.position, catalog_courses.retired_at)
        is distinct from (excluded.title, excluded.position, excluded.retired_at);

  insert into public.catalog_units (id, course_id, title, position, retired_at)
  select u ->> 'id', u ->> 'course', u ->> 'title', (u ->> 'position')::smallint, (u ->> 'retired')::timestamptz
    from jsonb_array_elements(p_catalog -> 'units') as u
  on conflict (id) do update
    set course_id = excluded.course_id, title = excluded.title, position = excluded.position,
        retired_at = excluded.retired_at, updated_at = now()
  where (catalog_units.course_id, catalog_units.title, catalog_units.position, catalog_units.retired_at)
        is distinct from (excluded.course_id, excluded.title, excluded.position, excluded.retired_at);

  insert into public.catalog_challenges (id, title, kind, content_hash, retired_at)
  select t ->> 'id', t ->> 'title', t ->> 'kind', t ->> 'hash', (t ->> 'retired')::timestamptz
    from jsonb_array_elements(p_catalog -> 'challenges') as t
  on conflict (id) do update
    set title = excluded.title, kind = excluded.kind, content_hash = excluded.content_hash,
        retired_at = excluded.retired_at, updated_at = now()
  where (catalog_challenges.title, catalog_challenges.kind, catalog_challenges.content_hash, catalog_challenges.retired_at)
        is distinct from (excluded.title, excluded.kind, excluded.content_hash, excluded.retired_at);

  with incoming as (
    select l ->> 'id' as id, l ->> 'course' as course_id, l ->> 'unit' as unit_id,
           (l ->> 'n')::smallint as n, (l ->> 'position')::smallint as position,
           (l ->> 'kind')::public.level_kind as kind, l ->> 'title' as title,
           l ->> 'difficulty' as difficulty, l ->> 'challenge' as challenge_id,
           l ->> 'lesson' as lesson_id, (l ->> 'revision')::smallint as revision,
           l ->> 'hash' as content_hash, (l ->> 'retired')::timestamptz as retired_at
      from jsonb_array_elements(p_catalog -> 'levels') as l
  ),
  changed as (
    select i.id from incoming as i
      left join public.catalog_levels as c on c.id = i.id
     where c.id is null
        or c.revision is distinct from i.revision
        or c.retired_at is distinct from i.retired_at
  ),
  upserted as (
    insert into public.catalog_levels (id, course_id, unit_id, n, position, kind, title, difficulty,
                                       challenge_id, lesson_id, revision, content_hash, retired_at)
    select id, course_id, unit_id, n, position, kind, title, difficulty,
           challenge_id, lesson_id, revision, content_hash, retired_at
      from incoming
    on conflict (id) do update
      set course_id = excluded.course_id, unit_id = excluded.unit_id, n = excluded.n,
          position = excluded.position, kind = excluded.kind, title = excluded.title,
          difficulty = excluded.difficulty, challenge_id = excluded.challenge_id,
          lesson_id = excluded.lesson_id,
          -- A revision never goes back, whatever a file says.
          revision = greatest(catalog_levels.revision, excluded.revision),
          content_hash = excluded.content_hash, retired_at = excluded.retired_at,
          updated_at = now()
    where (catalog_levels.unit_id, catalog_levels.n, catalog_levels.position, catalog_levels.kind,
           catalog_levels.title, catalog_levels.difficulty, catalog_levels.challenge_id,
           catalog_levels.lesson_id, catalog_levels.revision, catalog_levels.content_hash,
           catalog_levels.retired_at)
          is distinct from (excluded.unit_id, excluded.n, excluded.position, excluded.kind,
           excluded.title, excluded.difficulty, excluded.challenge_id, excluded.lesson_id,
           excluded.revision, excluded.content_hash, excluded.retired_at)
    returning id
  )
  select coalesce(array_agg(id order by id), '{}') into v_changed from changed;

  delete from public.catalog_level_aliases as a
   where not exists (
     select 1 from jsonb_array_elements(p_catalog -> 'aliases') as x
      where x ->> 'alias' = a.alias and x ->> 'level' = a.level_id
   );
  insert into public.catalog_level_aliases (alias, level_id)
  select x ->> 'alias', x ->> 'level' from jsonb_array_elements(p_catalog -> 'aliases') as x
  on conflict do nothing;

  insert into public.catalog_signs (code, name, category, pelican_id, signs3d_id, retired_at)
  select s ->> 'code', s ->> 'name', s ->> 'category', s ->> 'pelican', s ->> 'signs3d',
         (s ->> 'retired')::timestamptz
    from jsonb_array_elements(p_catalog -> 'signs') as s
  on conflict (code) do update
    set name = excluded.name, category = excluded.category, pelican_id = excluded.pelican_id,
        signs3d_id = excluded.signs3d_id, retired_at = excluded.retired_at, updated_at = now()
  where (catalog_signs.name, catalog_signs.category, catalog_signs.pelican_id,
         catalog_signs.signs3d_id, catalog_signs.retired_at)
        is distinct from (excluded.name, excluded.category, excluded.pelican_id,
         excluded.signs3d_id, excluded.retired_at);

  -- Theory: each lesson's blocks, and the skills they test. A block's
  -- revision never goes back.
  insert into public.catalog_blocks (level_id, id, position, type, scored, weight, skills,
                                     revision, content_hash, retired_at)
  select b ->> 'level', b ->> 'id', (b ->> 'position')::smallint, b ->> 'type',
         (b ->> 'scored')::boolean, (b ->> 'weight')::smallint,
         coalesce(array(select jsonb_array_elements_text(b -> 'skills')), '{}'),
         (b ->> 'revision')::smallint, b ->> 'hash', (b ->> 'retired')::timestamptz
    from jsonb_array_elements(coalesce(p_catalog -> 'blocks', '[]')) as b
  on conflict (level_id, id) do update
    set position = excluded.position, type = excluded.type, scored = excluded.scored,
        weight = excluded.weight, skills = excluded.skills,
        revision = greatest(catalog_blocks.revision, excluded.revision),
        content_hash = excluded.content_hash, retired_at = excluded.retired_at, updated_at = now()
  where (catalog_blocks.position, catalog_blocks.type, catalog_blocks.scored, catalog_blocks.weight,
         catalog_blocks.skills, catalog_blocks.revision, catalog_blocks.content_hash,
         catalog_blocks.retired_at)
        is distinct from (excluded.position, excluded.type, excluded.scored, excluded.weight,
         excluded.skills, excluded.revision, excluded.content_hash, excluded.retired_at);

  insert into public.catalog_skills (id, title, unit_id, retired_at)
  select k ->> 'id', k ->> 'title', k ->> 'unit', (k ->> 'retired')::timestamptz
    from jsonb_array_elements(coalesce(p_catalog -> 'skills', '[]')) as k
  on conflict (id) do update
    set title = excluded.title, unit_id = excluded.unit_id, retired_at = excluded.retired_at,
        updated_at = now()
  where (catalog_skills.title, catalog_skills.unit_id, catalog_skills.retired_at)
        is distinct from (excluded.title, excluded.unit_id, excluded.retired_at);

  insert into public.catalog_meta (id, hash, synced_at) values (true, p_catalog ->> 'hash', now())
  on conflict (id) do update set hash = excluded.hash, synced_at = excluded.synced_at;

  select coalesce(array_agg(id order by id), '{}') into v_counted_after
    from public.catalog_levels where retired_at is null and kind <> 'mock';

  -- Levels counted changed: every summary's readiness is out of date
  -- (refreshed by the nightly job, a few thousand at a time).
  if v_counted_before is distinct from v_counted_after then
    update public.learner_track_summary set refreshed_at = null;
  end if;

  -- Events that named a level, task or sign the catalog did not know yet.
  perform private.apply_learner_event(e)
     from public.learner_events as e
    where not e.derived
      and ((e.kind in ('level_started', 'level_completed') and cardinality(private.resolve_levels(e.level_id)) > 0)
           or (e.kind = 'task_attempt' and exists (select 1 from public.catalog_challenges where id = e.challenge_id))
           or (e.kind = 'sign_graded' and exists (select 1 from public.catalog_signs where code = e.sign_code))
           or (e.kind = 'block_answered' and exists (select 1 from public.catalog_blocks as b
                                                     where b.level_id = e.level_id and b.id = e.payload ->> 'block')));
  update public.learner_events as e set derived = true
   where not e.derived
     and ((e.kind in ('level_started', 'level_completed') and cardinality(private.resolve_levels(e.level_id)) > 0)
          or (e.kind = 'task_attempt' and exists (select 1 from public.catalog_challenges where id = e.challenge_id))
          or (e.kind = 'sign_graded' and exists (select 1 from public.catalog_signs where code = e.sign_code))
          or (e.kind = 'block_answered' and exists (select 1 from public.catalog_blocks as b
                                                    where b.level_id = e.level_id and b.id = e.payload ->> 'block')));

  return jsonb_build_object(
    'levels', jsonb_array_length(p_catalog -> 'levels'),
    'changed_levels', to_jsonb(v_changed),
    'course_set_changed', v_counted_before is distinct from v_counted_after
  );
end;
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: scripts/catalog-push.ts (deploy)
create or replace function public.sync_course_catalog(p_catalog jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.catalog_sync(p_catalog);
$$;

revoke all on function private.catalog_sync(jsonb) from public;
revoke all on function public.sync_course_catalog(jsonb) from public;
grant execute on function private.catalog_sync(jsonb) to service_role;
grant execute on function public.sync_course_catalog(jsonb) to service_role;

comment on function private.catalog_sync(jsonb) is
  'Loads the course catalog: upserts courses, units, tasks, levels, aliases, signs, theory blocks and skills; never deletes. Idempotent.';
comment on function public.sync_course_catalog(jsonb) is
  'Deploy: loads the course catalog (service role only).';

-- ── supabase/schemas/progress/functions/theory_progress.sql
-- ===================================================
-- FUNCTIONS: theory progress, Gonasi's way (owner, 2026-12-02)
-- ===================================================
-- private.refresh_theory_progress rolls a track's theory blocks up into its
-- lesson, chapter and course rows (learner_theory_progress.sql), the way
-- Gonasi's complete_block and update_*_progress_for_user do, but from scratch
-- each time: the block and level rows are already commutative, so these are
-- too. public.my_theory_progress is the learner's own read of their lessons.

-- Recomputes one track's theory lesson, chapter and course rows. A block
-- counts once answered on its words as they are now (best_hash is its
-- content hash); a finished lesson counts whole and is the only one at 100.
-- School tracks are left alone (theory lives on the own track). Nothing is
-- written for a learner who has not begun theory.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refresh_track_summary, tests
create or replace function private.refresh_theory_progress(p_track_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_track public.learner_tracks;
begin
  select * into v_track from public.learner_tracks where id = p_track_id;
  if v_track.id is null or v_track.school_id is not null then return; end if;

  if not exists (select 1 from public.learner_block_progress where track_id = p_track_id)
     and not exists (select 1 from public.learner_level_progress as lp
                       join public.catalog_levels as l on l.id = lp.level_id
                      where lp.track_id = p_track_id and l.course_id = 'theory') then
    return;
  end if;

  -- Lessons.
  with lessons as (
    select l.id, l.unit_id
      from public.catalog_levels as l
     where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null
  ),
  blocks as (
    select b.level_id, b.weight, b.scored,
           coalesce(bp.best_hash = b.content_hash, false) as done,
           case when bp.best_hash = b.content_hash then bp.best_score else 0 end as best,
           bp.last_at
      from public.catalog_blocks as b
      join lessons on lessons.id = b.level_id
      left join public.learner_block_progress as bp
        on bp.track_id = p_track_id and bp.level_id = b.level_id and bp.block_id = b.id
     where b.retired_at is null
  ),
  per as (
    select lessons.id, lessons.unit_id,
           count(blocks.level_id)::integer as total_blocks,
           (count(*) filter (where blocks.done))::integer as completed_blocks,
           coalesce(sum(blocks.weight), 0)::integer as total_weight,
           coalesce(sum(blocks.weight) filter (where blocks.done), 0)::integer as done_weight,
           case when sum(blocks.weight) filter (where blocks.scored) > 0
                then round(sum(blocks.weight * blocks.best) filter (where blocks.scored)
                           / sum(blocks.weight) filter (where blocks.scored))::smallint end as score,
           max(blocks.last_at) as last_at
      from lessons
      left join blocks on blocks.level_id = lessons.id
     group by lessons.id, lessons.unit_id
  ),
  -- Its goes (attempts): begun, finished, and the finished ones' scores.
  tries as (
    select a.level_id,
           count(*)::integer as attempts,
           (count(*) filter (where a.finished_at is not null))::integer as finished_attempts,
           (array_agg(a.score order by a.finished_at, a.started_at, a.attempt_id)
              filter (where a.finished_at is not null and a.score is not null))[1] as first_score,
           (array_agg(a.score order by a.finished_at desc, a.started_at desc, a.attempt_id desc)
              filter (where a.finished_at is not null and a.score is not null))[1] as last_score,
           max(a.score) filter (where a.finished_at is not null) as best_score,
           round(avg(a.score) filter (where a.finished_at is not null))::smallint as average_score
      from public.learner_lesson_attempts as a
     where a.track_id = p_track_id
     group by a.level_id
  ),
  rows as (
    select per.*, coalesce(lp.status = 'completed', false) as finished,
           coalesce(lp.first_completed_at, lp.last_completed_at, lp.last_at) as finished_at,
           coalesce(tries.attempts, 0) as attempts,
           coalesce(tries.finished_attempts, 0) as finished_attempts,
           tries.first_score, tries.last_score, tries.best_score, tries.average_score
      from per
      left join public.learner_level_progress as lp
        on lp.track_id = p_track_id and lp.level_id = per.id
      left join tries on tries.level_id = per.id
  )
  insert into public.learner_lesson_progress as x
    (track_id, user_id, level_id, unit_id, total_blocks, completed_blocks, total_weight,
     completed_weight, progress_percentage, score, attempts, finished_attempts, first_score,
     last_score, best_score, average_score, is_completed, completed_at, last_at, updated_at)
  select p_track_id, v_track.user_id, rows.id, rows.unit_id, rows.total_blocks,
         case when rows.finished then rows.total_blocks else rows.completed_blocks end,
         rows.total_weight,
         case when rows.finished then rows.total_weight else rows.done_weight end,
         case when rows.finished then 100
              when rows.total_weight > 0 then least(99, floor(rows.done_weight * 100.0 / rows.total_weight))
              else 0 end,
         rows.score, rows.attempts, rows.finished_attempts, rows.first_score, rows.last_score,
         rows.best_score, rows.average_score, rows.finished,
         case when rows.finished then coalesce(rows.finished_at, p_now) end,
         rows.last_at, p_now
    from rows
  on conflict (track_id, level_id) do update
    set unit_id = excluded.unit_id,
        total_blocks = excluded.total_blocks,
        completed_blocks = excluded.completed_blocks,
        total_weight = excluded.total_weight,
        completed_weight = excluded.completed_weight,
        progress_percentage = excluded.progress_percentage,
        score = excluded.score,
        attempts = excluded.attempts,
        finished_attempts = excluded.finished_attempts,
        first_score = excluded.first_score,
        last_score = excluded.last_score,
        best_score = excluded.best_score,
        average_score = excluded.average_score,
        is_completed = excluded.is_completed,
        completed_at = case when excluded.is_completed
                            then coalesce(x.completed_at, excluded.completed_at) end,
        last_at = excluded.last_at,
        updated_at = excluded.updated_at;

  -- A lesson taken out of the course leaves the learner's rows.
  delete from public.learner_lesson_progress as x
   where x.track_id = p_track_id
     and not exists (select 1 from public.catalog_levels as l
                      where l.id = x.level_id and l.kind = 'lesson' and l.retired_at is null);

  -- Chapters.
  with units as (
    select u.id
      from public.catalog_units as u
     where u.course_id = 'theory' and u.retired_at is null
  ),
  per as (
    select units.id,
           count(x.level_id)::integer as total_lessons,
           (count(*) filter (where x.is_completed))::integer as completed_lessons,
           coalesce(sum(x.total_weight), 0)::integer as total_weight,
           coalesce(sum(x.completed_weight), 0)::integer as done_weight,
           max(x.completed_at) as last_done_at,
           exists (select 1 from public.learner_level_progress as lp
                     join public.catalog_levels as l on l.id = lp.level_id
                    where lp.track_id = p_track_id and l.unit_id = units.id
                      and l.kind = 'road_test' and l.retired_at is null
                      and lp.status = 'completed') as road_test_passed
      from units
      left join public.learner_lesson_progress as x
        on x.track_id = p_track_id and x.unit_id = units.id
     group by units.id
  )
  insert into public.learner_chapter_progress as c
    (track_id, user_id, unit_id, total_lessons, completed_lessons, total_weight, completed_weight,
     progress_percentage, road_test_passed, is_completed, completed_at, updated_at)
  select p_track_id, v_track.user_id, per.id, per.total_lessons, per.completed_lessons,
         per.total_weight, per.done_weight,
         case when per.total_lessons > 0 and per.completed_lessons = per.total_lessons then 100
              when per.total_weight > 0 then least(99, floor(per.done_weight * 100.0 / per.total_weight))
              else 0 end,
         per.road_test_passed,
         per.total_lessons > 0 and per.completed_lessons = per.total_lessons,
         case when per.total_lessons > 0 and per.completed_lessons = per.total_lessons
              then coalesce(per.last_done_at, p_now) end,
         p_now
    from per
  on conflict (track_id, unit_id) do update
    set total_lessons = excluded.total_lessons,
        completed_lessons = excluded.completed_lessons,
        total_weight = excluded.total_weight,
        completed_weight = excluded.completed_weight,
        progress_percentage = excluded.progress_percentage,
        road_test_passed = excluded.road_test_passed,
        is_completed = excluded.is_completed,
        completed_at = case when excluded.is_completed
                            then coalesce(c.completed_at, excluded.completed_at) end,
        updated_at = excluded.updated_at;

  delete from public.learner_chapter_progress as c
   where c.track_id = p_track_id
     and not exists (select 1 from public.catalog_units as u
                      where u.id = c.unit_id and u.course_id = 'theory' and u.retired_at is null);

  -- The course.
  insert into public.learner_course_progress as k
    (track_id, user_id, course_id, total_chapters, completed_chapters, total_lessons,
     completed_lessons, total_blocks, completed_blocks, total_weight, completed_weight,
     progress_percentage, road_tests_passed, road_tests_total, continue_level_id,
     is_completed, completed_at, updated_at)
  select p_track_id, v_track.user_id, 'theory',
         (select count(*)::integer from public.learner_chapter_progress where track_id = p_track_id),
         (select count(*)::integer from public.learner_chapter_progress
           where track_id = p_track_id and is_completed),
         count(x.level_id)::integer,
         (count(*) filter (where x.is_completed))::integer,
         coalesce(sum(x.total_blocks), 0)::integer,
         coalesce(sum(x.completed_blocks), 0)::integer,
         coalesce(sum(x.total_weight), 0)::integer,
         coalesce(sum(x.completed_weight), 0)::integer,
         case when count(x.level_id) > 0 and count(*) filter (where x.is_completed) = count(x.level_id) then 100
              when sum(x.total_weight) > 0 then least(99, floor(sum(x.completed_weight) * 100.0 / sum(x.total_weight)))
              else 0 end,
         (select count(*)::integer from public.learner_chapter_progress
           where track_id = p_track_id and road_test_passed),
         (select count(*)::integer from public.catalog_levels
           where course_id = 'theory' and kind = 'road_test' and retired_at is null),
         (select l.id from public.catalog_levels as l
            join public.catalog_units as u on u.id = l.unit_id
            left join public.learner_level_progress as lp
              on lp.track_id = p_track_id and lp.level_id = l.id
           where l.course_id = 'theory' and l.kind in ('lesson', 'road_test') and l.retired_at is null
             and coalesce(lp.status, 'started') <> 'completed'
           order by u.position, l.position
           limit 1),
         count(x.level_id) > 0 and count(*) filter (where x.is_completed) = count(x.level_id),
         case when count(x.level_id) > 0 and count(*) filter (where x.is_completed) = count(x.level_id)
              then coalesce(max(x.completed_at), p_now) end,
         p_now
    from public.learner_lesson_progress as x
   where x.track_id = p_track_id
  on conflict (track_id, course_id) do update
    set total_chapters = excluded.total_chapters,
        completed_chapters = excluded.completed_chapters,
        total_lessons = excluded.total_lessons,
        completed_lessons = excluded.completed_lessons,
        total_blocks = excluded.total_blocks,
        completed_blocks = excluded.completed_blocks,
        total_weight = excluded.total_weight,
        completed_weight = excluded.completed_weight,
        progress_percentage = excluded.progress_percentage,
        road_tests_passed = excluded.road_tests_passed,
        road_tests_total = excluded.road_tests_total,
        continue_level_id = excluded.continue_level_id,
        is_completed = excluded.is_completed,
        completed_at = case when excluded.is_completed
                            then coalesce(k.completed_at, excluded.completed_at) end,
        updated_at = excluded.updated_at;
end;
$$;

-- The signed-in learner's own theory lessons, as the database counts them:
-- one row per lesson once theory is begun, with its goes (attempts) and
-- their scores (first, latest, best, mean of the finished ones). The phone keeps the same
-- numbers offline and takes the higher of the two (`useTheoryProgress`).
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid()'s own track only)
-- Callers: web (learner session, `/api/me/theory-progress`)
create or replace function private.my_theory_progress()
returns table (
  level_id text,
  unit_id text,
  completed_weight integer,
  total_weight integer,
  progress_percentage smallint,
  score smallint,
  attempts integer,
  finished_attempts integer,
  first_score smallint,
  last_score smallint,
  best_score smallint,
  average_score smallint,
  is_completed boolean,
  completed_at timestamptz,
  last_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select x.level_id, x.unit_id, x.completed_weight, x.total_weight, x.progress_percentage,
         x.score, x.attempts, x.finished_attempts, x.first_score, x.last_score, x.best_score,
         x.average_score, x.is_completed, x.completed_at, x.last_at
    from public.learner_lesson_progress as x
    join public.learner_tracks as t on t.id = x.track_id
   where t.user_id = (select auth.uid()) and t.school_id is null
   order by x.level_id;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: web (learner session)
create or replace function public.my_theory_progress()
returns table (
  level_id text,
  unit_id text,
  completed_weight integer,
  total_weight integer,
  progress_percentage smallint,
  score smallint,
  attempts integer,
  finished_attempts integer,
  first_score smallint,
  last_score smallint,
  best_score smallint,
  average_score smallint,
  is_completed boolean,
  completed_at timestamptz,
  last_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_theory_progress();
$$;

revoke all on function private.refresh_theory_progress(uuid, timestamptz) from public;
revoke all on function private.my_theory_progress() from public;
revoke all on function public.my_theory_progress() from public;
grant execute on function private.refresh_theory_progress(uuid, timestamptz) to service_role;
grant execute on function private.my_theory_progress() to service_role;
grant execute on function public.my_theory_progress() to service_role;

comment on function private.refresh_theory_progress(uuid, timestamptz) is
  'Recomputes one own track''s theory lesson, chapter and course rows from its blocks and levels (Gonasi''s rollups).';
comment on function private.my_theory_progress() is
  'The signed-in learner''s own theory lessons: weight answered, of all, percentage, score, goes and their scores, finished.';
comment on function public.my_theory_progress() is
  'The signed-in learner''s own theory lessons: weight answered, of all, percentage, score, goes and their scores, finished.';

-- ── supabase/schemas/progress/functions/progress_derive.sql
-- ===================================================
-- FUNCTIONS: turning events into progress (owner, 2026-11-30)
-- ===================================================
-- Every change raises or adds: bests take the best, firsts the earliest,
-- counts add up, a sign's box follows its latest grade. So the same events in
-- any order, or twice, give the same rows, which is what lets phones send
-- whenever they get a connection. A reset is a floor in time: nothing older
-- than it raises a best again.

-- The Nairobi day a moment falls in.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: progress functions
create or replace function private.nairobi_day(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_at at time zone 'Africa/Nairobi')::date;
$$;

-- A streak as it stands today: its days if its last day is today or
-- yesterday (Nairobi), else 0.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school and staff progress reads
create or replace function private.live_streak(p_days integer, p_last_day date, p_now timestamptz default now())
returns integer
language sql
stable
set search_path = ''
as $$
  select case when p_last_day is not null and p_last_day >= private.nairobi_day(p_now) - 1
              then coalesce(p_days, 0) else 0 end;
$$;

-- The catalog level(s) an id names now: itself, or what it was renamed or
-- split into. Empty when the catalog does not know it (yet).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.apply_learner_event, private.merge_progress_blob
create or replace function private.resolve_levels(p_level text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.catalog_levels where id = p_level) then array[p_level]
    else coalesce((select array_agg(a.level_id order by l.position)
                     from public.catalog_level_aliases as a
                     join public.catalog_levels as l on l.id = a.level_id
                    where a.alias = p_level), '{}')
  end;
$$;

-- Adds to one track's day of practice (Nairobi), keeping the day under the
-- daily cap of counted seconds (board first, then signs, then theory).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.apply_learner_event
create or replace function private.add_activity(
  p_track uuid, p_user uuid, p_at timestamptz,
  p_board_seconds integer default 0, p_sign_seconds integer default 0,
  p_attempts integer default 0, p_passes integer default 0, p_levels integer default 0,
  p_signs integer default 0, p_mocks integer default 0, p_theory_seconds integer default 0
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cap integer := (select day_seconds from private.progress_limits());
  v_used integer;
  v_board integer;
  v_sign integer;
  v_theory integer;
begin
  select coalesce(board_seconds + sign_seconds + theory_seconds, 0) into v_used
    from public.learner_daily_activity
   where track_id = p_track and day = private.nairobi_day(p_at);
  v_used := coalesce(v_used, 0);
  v_board := least(p_board_seconds, greatest(0, v_cap - v_used));
  v_sign := least(p_sign_seconds, greatest(0, v_cap - v_used - v_board));
  v_theory := least(p_theory_seconds, greatest(0, v_cap - v_used - v_board - v_sign));

  insert into public.learner_daily_activity as d
    (track_id, user_id, day, board_seconds, sign_seconds, theory_seconds, attempts, passes,
     levels_done, signs_graded, mocks, first_at, last_at)
  values (p_track, p_user, private.nairobi_day(p_at), v_board, v_sign, v_theory, p_attempts,
          p_passes, p_levels, p_signs, p_mocks, p_at, p_at)
  on conflict (track_id, day) do update
    set board_seconds = d.board_seconds + v_board,
        sign_seconds = d.sign_seconds + v_sign,
        theory_seconds = d.theory_seconds + v_theory,
        attempts = d.attempts + p_attempts,
        passes = d.passes + p_passes,
        levels_done = d.levels_done + p_levels,
        signs_graded = d.signs_graded + p_signs,
        mocks = d.mocks + p_mocks,
        first_at = least(d.first_at, p_at),
        last_at = greatest(d.last_at, p_at);
end;
$$;

-- Adds one event of a theory lesson's go (its attempt id) to that go's row:
-- started_at the earliest of its events, finished_at its first finish
-- (which gives the score and stars; a tie keeps the better), counts added.
-- So the go's events in any order give the same row. Not a lesson: nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.apply_learner_event
create or replace function private.add_lesson_attempt(
  p_track uuid, p_user uuid, p_level text, p_attempt uuid, p_at timestamptz,
  p_finished boolean default false, p_score smallint default null, p_stars smallint default null,
  p_blocks integer default 0, p_revealed integer default 0, p_seconds integer default 0
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_attempt is null or not exists (select 1 from public.catalog_levels
                                       where id = p_level and kind = 'lesson') then
    return;
  end if;
  insert into public.learner_lesson_attempts as a
    (track_id, user_id, level_id, attempt_id, started_at, finished_at, score, stars,
     blocks_answered, revealed, seconds, last_at)
  values (p_track, p_user, p_level, p_attempt, p_at,
          case when p_finished then p_at end,
          case when p_finished then p_score end,
          case when p_finished then p_stars end,
          p_blocks, p_revealed, p_seconds, p_at)
  on conflict (track_id, level_id, attempt_id) do update
    set started_at = least(a.started_at, excluded.started_at),
        finished_at = least(a.finished_at, excluded.finished_at),
        score = case when excluded.finished_at is null then a.score
                     when a.finished_at is null or excluded.finished_at < a.finished_at then excluded.score
                     when excluded.finished_at = a.finished_at then greatest(a.score, excluded.score)
                     else a.score end,
        stars = case when excluded.finished_at is null then a.stars
                     when a.finished_at is null or excluded.finished_at < a.finished_at then excluded.stars
                     when excluded.finished_at = a.finished_at then greatest(a.stars, excluded.stars)
                     else a.stars end,
        blocks_answered = a.blocks_answered + excluded.blocks_answered,
        revealed = a.revealed + excluded.revealed,
        seconds = a.seconds + excluded.seconds,
        last_at = greatest(a.last_at, excluded.last_at);
end;
$$;

-- Applies one stored event to the progress tables. Its level, task or sign
-- must be in the catalog (the caller checks; unknown ones wait, underived).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ingest_learner_events, private.catalog_sync (re-deriving)
create or replace function private.apply_learner_event(p_event public.learner_events)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.learner_events := p_event;
  p jsonb := p_event.payload;
  v_levels text[];
  v_level text;
  v_first boolean;
  v_outcome text;
  v_passed boolean;
  v_fault jsonb;
  v_trainer text;
  v_box smallint;
  v_lim record;
  v_hash text;
begin
  select * into v_lim from private.progress_limits();

  case e.kind
  when 'level_started' then
    v_levels := private.resolve_levels(e.level_id);
    if cardinality(v_levels) = 0 then return; end if;
    insert into public.learner_level_progress as lp
      (track_id, user_id, level_id, status, opens, first_started_at, last_revision, last_at)
    values (e.track_id, e.user_id, v_levels[1], 'started', 1, e.occurred_at, e.level_revision, e.occurred_at)
    on conflict (track_id, level_id) do update
      set opens = lp.opens + 1,
          first_started_at = least(lp.first_started_at, e.occurred_at),
          last_revision = greatest(lp.last_revision, e.level_revision),
          last_at = greatest(lp.last_at, e.occurred_at);
    -- A theory lesson's go begun.
    if p ? 'attempt' then
      perform private.add_lesson_attempt(e.track_id, e.user_id, v_levels[1], (p ->> 'attempt')::uuid,
                                         e.occurred_at);
    end if;

  when 'level_completed' then
    v_levels := private.resolve_levels(e.level_id);
    foreach v_level in array v_levels loop
      select lp.first_completed_at is null
        into v_first
        from public.learner_level_progress as lp
       where lp.track_id = e.track_id and lp.level_id = v_level;
      v_first := coalesce(v_first, true);
      insert into public.learner_level_progress as lp
        (track_id, user_id, level_id, status, completions, first_completed_at, last_completed_at,
         completed_revision, last_revision, last_at)
      values (e.track_id, e.user_id, v_level, 'completed', 1, e.occurred_at, e.occurred_at,
              e.level_revision, e.level_revision, e.occurred_at)
      on conflict (track_id, level_id) do update
        set status = case when lp.reset_at is not null and e.occurred_at < lp.reset_at
                          then lp.status else 'completed' end,
            completions = lp.completions + 1,
            first_completed_at = least(lp.first_completed_at, e.occurred_at),
            last_completed_at = greatest(lp.last_completed_at, e.occurred_at),
            completed_revision = coalesce(lp.completed_revision, e.level_revision),
            last_revision = greatest(lp.last_revision, e.level_revision),
            last_at = greatest(lp.last_at, e.occurred_at);
      if v_first then
        perform private.add_activity(e.track_id, e.user_id, e.occurred_at, p_levels => 1);
      end if;
    end loop;
    -- A theory lesson's go finished, with its end screen's score and stars.
    if p ? 'attempt' and cardinality(v_levels) > 0 then
      perform private.add_lesson_attempt(
        e.track_id, e.user_id, v_levels[1], (p ->> 'attempt')::uuid, e.occurred_at,
        p_finished => true,
        p_score => case when jsonb_typeof(p -> 'score') = 'number' then round((p ->> 'score')::numeric)::smallint end,
        p_stars => case when jsonb_typeof(p -> 'stars') = 'number' then round((p ->> 'stars')::numeric)::smallint end);
      -- Points: the lesson's score, when it was finished.
      if jsonb_typeof(p -> 'score') = 'number'
         and exists (select 1 from public.catalog_levels where id = v_levels[1] and kind = 'lesson') then
        perform private.raise_points(e.user_id, 'theory', v_levels[1],
                                     private.score_points('theory', (p ->> 'score')::numeric),
                                     e.occurred_at, e.received_at);
      end if;
    end if;

  when 'task_attempt' then
    if not exists (select 1 from public.catalog_challenges where id = e.challenge_id) then return; end if;
    v_outcome := p ->> 'outcome';
    v_passed := v_outcome = 'passed';
    insert into public.learner_task_progress as t
      (track_id, user_id, challenge_id, attempts, passes, clean_passes, stopped, missed, abandoned,
       fails_since_pass, best_stars, best_score, best_ms, faults, serious_faults, hints,
       first_passed_at, last_at)
    values (
      e.track_id, e.user_id, e.challenge_id, 1,
      case when v_passed then 1 else 0 end,
      case when v_passed and (p ->> 'clean')::boolean then 1 else 0 end,
      case when v_outcome = 'stopped' then 1 else 0 end,
      case when v_outcome = 'missed' then 1 else 0 end,
      case when v_outcome = 'abandoned' then 1 else 0 end,
      case when v_outcome in ('stopped', 'missed') then 1 else 0 end,
      case when v_passed then (p ->> 'stars')::smallint else 0 end,
      case when v_passed then (p ->> 'score')::smallint else 0 end,
      case when v_passed then (p ->> 'ms')::integer end,
      jsonb_array_length(coalesce(p -> 'faults', '[]')),
      (select count(*) from jsonb_array_elements(coalesce(p -> 'faults', '[]')) as f where f ->> 'sev' = 'serious'),
      case when (p ->> 'hinted')::boolean then 1 else 0 end,
      case when v_passed then e.occurred_at end,
      e.occurred_at)
    on conflict (track_id, challenge_id) do update
      set attempts = t.attempts + 1,
          passes = t.passes + excluded.passes,
          clean_passes = t.clean_passes + excluded.clean_passes,
          stopped = t.stopped + excluded.stopped,
          missed = t.missed + excluded.missed,
          abandoned = t.abandoned + excluded.abandoned,
          fails_since_pass = case when v_passed and (t.last_at is null or e.occurred_at >= t.last_at) then 0
                                  else t.fails_since_pass + excluded.fails_since_pass end,
          -- A best counts unless a reset came after it.
          best_stars = case when t.reset_at is not null and e.occurred_at < t.reset_at then t.best_stars
                            else greatest(t.best_stars, excluded.best_stars) end,
          best_score = case when t.reset_at is not null and e.occurred_at < t.reset_at then t.best_score
                            else greatest(t.best_score, excluded.best_score) end,
          -- The time of the best-scoring drive, the quicker on a tie (as
          -- `beats` in app/lib/board/score.ts), not the quickest ever.
          best_ms = case when t.reset_at is not null and e.occurred_at < t.reset_at then t.best_ms
                         when not v_passed then t.best_ms
                         when excluded.best_score > t.best_score then excluded.best_ms
                         when excluded.best_score = t.best_score then least(t.best_ms, excluded.best_ms)
                         else t.best_ms end,
          faults = t.faults + excluded.faults,
          serious_faults = t.serious_faults + excluded.serious_faults,
          hints = t.hints + excluded.hints,
          first_passed_at = least(t.first_passed_at, excluded.first_passed_at),
          last_at = greatest(t.last_at, e.occurred_at);

    for v_fault in select * from jsonb_array_elements(coalesce(p -> 'faults', '[]')) loop
      insert into public.learner_rule_faults as r
        (track_id, user_id, challenge_id, rule, count, serious_count, first_at, last_at)
      values (e.track_id, e.user_id, e.challenge_id, v_fault ->> 'rule', 1,
              case when v_fault ->> 'sev' = 'serious' then 1 else 0 end, e.occurred_at, e.occurred_at)
      on conflict (track_id, challenge_id, rule) do update
        set count = r.count + 1,
            serious_count = r.serious_count + excluded.serious_count,
            first_at = least(r.first_at, e.occurred_at),
            last_at = greatest(r.last_at, e.occurred_at);
    end loop;

    perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                 p_attempts => 1, p_passes => case when v_passed then 1 else 0 end);
    -- Points (leaderboards/functions/points.sql): the drive's score, when it was driven.
    if v_passed and jsonb_typeof(p -> 'score') = 'number' then
      perform private.raise_points(e.user_id, 'board', e.challenge_id,
                                   private.score_points('board', (p ->> 'score')::numeric),
                                   e.occurred_at, e.received_at);
    end if;

  when 'mock_finished' then
    insert into public.learner_mock_results (id, track_id, user_id, clean, total, passed, fault_count,
                                             challenges, occurred_at)
    values (e.id, e.track_id, e.user_id, (p ->> 'clean')::smallint, (p ->> 'total')::smallint,
            (p ->> 'clean')::integer >= v_lim.mock_pass_clean,
            coalesce((p ->> 'fault_count')::integer, 0),
            coalesce(array(select jsonb_array_elements_text(p -> 'challenges')), '{}'),
            e.occurred_at)
    on conflict (id) do nothing;
    perform private.add_activity(e.track_id, e.user_id, e.occurred_at, p_mocks => 1);

  when 'sign_graded' then
    if not exists (select 1 from public.catalog_signs where code = e.sign_code) then return; end if;
    v_trainer := p ->> 'trainer';
    v_box := (p ->> 'box')::smallint;
    insert into public.learner_sign_progress as s
      (user_id, sign_code, pelican_box, signs3d_box, pelican_at, signs3d_at, seen, knew, missed,
       first_seen_at, mastered_at, last_at)
    values (e.user_id, e.sign_code,
            case when v_trainer = 'pelican' then v_box end,
            case when v_trainer = 'signs3d' then v_box end,
            case when v_trainer = 'pelican' then e.occurred_at end,
            case when v_trainer = 'signs3d' then e.occurred_at end,
            1,
            case when p ->> 'result' = 'knew' then 1 else 0 end,
            case when p ->> 'result' = 'missed' then 1 else 0 end,
            e.occurred_at,
            case when v_box >= 2 then e.occurred_at end,
            e.occurred_at)
    on conflict (user_id, sign_code) do update
      set pelican_box = case when v_trainer = 'pelican' and (s.pelican_at is null or e.occurred_at >= s.pelican_at)
                             then v_box else s.pelican_box end,
          pelican_at = case when v_trainer = 'pelican' then greatest(s.pelican_at, e.occurred_at) else s.pelican_at end,
          signs3d_box = case when v_trainer = 'signs3d' and (s.signs3d_at is null or e.occurred_at >= s.signs3d_at)
                             then v_box else s.signs3d_box end,
          signs3d_at = case when v_trainer = 'signs3d' then greatest(s.signs3d_at, e.occurred_at) else s.signs3d_at end,
          seen = s.seen + 1,
          knew = s.knew + excluded.knew,
          missed = s.missed + excluded.missed,
          first_seen_at = least(s.first_seen_at, e.occurred_at),
          mastered_at = coalesce(s.mastered_at, excluded.mastered_at),
          last_at = greatest(s.last_at, e.occurred_at);
    perform private.add_activity(e.track_id, e.user_id, e.occurred_at, p_signs => 1);

  when 'block_answered' then
    if not exists (select 1 from public.catalog_blocks
                    where level_id = e.level_id and id = p ->> 'block') then
      return;
    end if;
    -- A best counts for the block's words as they are now (its content
    -- hash, which the phone sends): an answer to the current words beats a
    -- best scored on older ones, whatever their order.
    select content_hash into v_hash from public.catalog_blocks
     where level_id = e.level_id and id = p ->> 'block';
    insert into public.learner_block_progress as b
      (track_id, user_id, level_id, block_id, answers, score_sum, first_score, best_score, best_hash,
       tries, revealed, seconds, first_at, last_at)
    values (e.track_id, e.user_id, e.level_id, p ->> 'block', 1, (p ->> 'score')::numeric::smallint,
            (p ->> 'score')::numeric::smallint, (p ->> 'score')::numeric::smallint,
            case when coalesce(p ->> 'hash', '') ~ '^[0-9a-f]{12}$' then p ->> 'hash' end,
            (p ->> 'tries')::numeric::integer,
            case when (p ->> 'revealed')::boolean then 1 else 0 end,
            coalesce((p ->> 'seconds')::numeric::integer, 0), e.occurred_at, e.occurred_at)
    on conflict (track_id, level_id, block_id) do update
      set answers = b.answers + 1,
          score_sum = b.score_sum + excluded.score_sum,
          first_score = case when e.occurred_at < b.first_at then excluded.first_score else b.first_score end,
          best_score = case
            when excluded.best_hash is not distinct from v_hash and b.best_hash is distinct from v_hash
              then excluded.best_score
            when b.best_hash is not distinct from v_hash and excluded.best_hash is distinct from v_hash
              then b.best_score
            else greatest(b.best_score, excluded.best_score) end,
          best_hash = case
            when excluded.best_hash is not distinct from v_hash and b.best_hash is distinct from v_hash
              then excluded.best_hash
            when b.best_hash is not distinct from v_hash and excluded.best_hash is distinct from v_hash
              then b.best_hash
            when excluded.best_score > b.best_score then excluded.best_hash
            else b.best_hash end,
          tries = b.tries + excluded.tries,
          revealed = b.revealed + excluded.revealed,
          seconds = b.seconds + excluded.seconds,
          first_at = least(b.first_at, e.occurred_at),
          last_at = greatest(b.last_at, e.occurred_at);

    -- Each skill it tests: the box the phone worked out (the latest wins).
    for v_fault in select * from jsonb_array_elements(coalesce(p -> 'skills', '[]')) loop
      if not exists (select 1 from public.catalog_skills where id = v_fault ->> 'id') then
        continue;
      end if;
      insert into public.learner_skill_progress as k
        (user_id, skill_id, box, box_at, answers, right_first, first_at, last_at)
      values (e.user_id, v_fault ->> 'id', (v_fault ->> 'box')::numeric::smallint, e.occurred_at, 1,
              case when (p ->> 'tries')::numeric <= 1 and (p ->> 'score')::numeric >= 100
                        and not (p ->> 'revealed')::boolean then 1 else 0 end,
              e.occurred_at, e.occurred_at)
      on conflict (user_id, skill_id) do update
        set box = case when k.box_at is null or e.occurred_at >= k.box_at then excluded.box else k.box end,
            box_at = greatest(k.box_at, e.occurred_at),
            answers = k.answers + 1,
            right_first = k.right_first + excluded.right_first,
            first_at = least(k.first_at, e.occurred_at),
            last_at = greatest(k.last_at, e.occurred_at);
    end loop;
    -- The go it was answered in.
    if p ? 'attempt' then
      perform private.add_lesson_attempt(
        e.track_id, e.user_id, e.level_id, (p ->> 'attempt')::uuid, e.occurred_at,
        p_blocks => 1,
        p_revealed => case when (p ->> 'revealed')::boolean then 1 else 0 end,
        p_seconds => coalesce((p ->> 'seconds')::numeric::integer, 0));
    end if;
    perform private.add_activity(e.track_id, e.user_id, e.occurred_at);

  when 'practice_time' then
    if p ->> 'surface' = 'board' then
      perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                   p_board_seconds => (p ->> 'seconds')::integer);
      v_levels := case when e.level_id is null then '{}' else private.resolve_levels(e.level_id) end;
      if cardinality(v_levels) > 0 then
        update public.learner_level_progress
           set seconds = seconds + (p ->> 'seconds')::integer,
               last_at = greatest(last_at, e.occurred_at)
         where track_id = e.track_id and level_id = v_levels[1];
      end if;
    elsif p ->> 'surface' = 'theory' then
      perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                   p_theory_seconds => (p ->> 'seconds')::integer);
    else
      perform private.add_activity(e.track_id, e.user_id, e.occurred_at,
                                   p_sign_seconds => (p ->> 'seconds')::integer);
    end if;

  when 'progress_reset' then
    if p ->> 'store' = 'board' then
      update public.learner_level_progress
         set status = 'reset', reset_at = e.occurred_at
       where track_id = e.track_id and (reset_at is null or reset_at < e.occurred_at)
         and (last_completed_at is null or last_completed_at <= e.occurred_at);
      update public.learner_task_progress
         set best_stars = 0, best_score = 0, best_ms = null, fails_since_pass = 0, reset_at = e.occurred_at
       where track_id = e.track_id and (reset_at is null or reset_at < e.occurred_at);
    elsif p ->> 'store' = 'pelican' then
      update public.learner_sign_progress
         set pelican_box = null, pelican_at = e.occurred_at
       where user_id = e.user_id and (pelican_at is null or pelican_at <= e.occurred_at);
    elsif p ->> 'store' = 'signs3d' then
      update public.learner_sign_progress
         set signs3d_box = null, signs3d_at = e.occurred_at
       where user_id = e.user_id and (signs3d_at is null or signs3d_at <= e.occurred_at);
    end if;
    insert into public.learner_track_summary as ts (track_id, user_id, resets)
    values (e.track_id, e.user_id, 1)
    on conflict (track_id) do update set resets = ts.resets + 1;

  else
    -- paywall_seen, offer_shown: kept raw, for the conversion numbers.
    null;
  end case;
end;
$$;

-- Where a track stands in its course, the same way the app works it out
-- (`levelDone`, `doneCount`, `readiness`, `nextLevel` in
-- app/lib/board/curriculum.ts; `test/db/progress-parity.test.ts` checks they
-- agree): over the course's levels in the catalog, not retired, without the
-- mock test. A driving level counts its best stars out of 3; any other level
-- counts once done. The warm-up is done once any task has a pass. With
-- every level done, the next is the course's last level (the mock test).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refresh_track_summary
create or replace function private.track_course_state(p_track_id uuid, p_course text default 'board')
returns table (levels_done integer, levels_total integer, readiness integer, next_level_id text)
language sql
stable
security definer
set search_path = ''
as $$
  with levels as (
    select l.id, l.kind, l.position,
           coalesce(t.best_stars, 0) as stars,
           lp.status = 'completed' as completed
      from public.catalog_levels as l
      left join public.learner_task_progress as t
        on t.track_id = p_track_id and t.challenge_id = l.challenge_id
      left join public.learner_level_progress as lp
        on lp.track_id = p_track_id and lp.level_id = l.id
     where l.course_id = p_course and l.retired_at is null and l.kind <> 'mock'
  ),
  any_pass as (
    select exists (select 1 from public.learner_task_progress
                    where track_id = p_track_id and best_stars > 0) as yes
  ),
  scored as (
    select l.id, l.position,
           case l.kind
             when 'drive' then l.stars > 0
             when 'warmup' then coalesce(l.completed, false) or (select yes from any_pass)
             else coalesce(l.completed, false)
           end as done,
           case when l.kind = 'drive' then least(3, l.stars)::numeric / 3
                when (case l.kind when 'warmup' then coalesce(l.completed, false) or (select yes from any_pass)
                                  else coalesce(l.completed, false) end) then 1
                else 0 end as points
      from levels as l
  )
  select count(*) filter (where done)::integer,
         count(*)::integer,
         case when count(*) = 0 then 0 else round(sum(points) / count(*) * 100)::integer end,
         -- Every level done: the mock test, as the app's nextLevel.
         coalesce((select id from scored where not done order by position limit 1),
                  (select id from public.catalog_levels
                    where course_id = p_course and retired_at is null order by position desc limit 1))
    from scored;
$$;

-- Where a learner stands in the theory course (their own track): lessons
-- finished of the course's lessons, the weighted mean of their best block
-- scores in finished lessons (a best scored on a block's older words counts
-- 0, as unanswered), and skills strong of the course's skills.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refresh_track_summary
create or replace function private.track_theory_state(p_track_id uuid)
returns table (done integer, total integer, score integer, skills_strong integer, skills_total integer,
               road_tests_passed integer, road_tests_total integer)
language sql
stable
security definer
set search_path = ''
as $$
  with lessons as (
    select l.id, lp.status = 'completed' as finished
      from public.catalog_levels as l
      left join public.learner_level_progress as lp
        on lp.track_id = p_track_id and lp.level_id = l.id
     -- The theory course's own: board lessons are kind 'lesson' too.
     where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null
  ),
  scored as (
    select b.weight,
           case when bp.best_hash = b.content_hash then bp.best_score else 0 end as best
      from public.catalog_blocks as b
      join lessons on lessons.id = b.level_id and lessons.finished
      left join public.learner_block_progress as bp
        on bp.track_id = p_track_id and bp.level_id = b.level_id and bp.block_id = b.id
     where b.scored and b.retired_at is null
  )
  select (select count(*) filter (where finished)::integer from lessons),
         (select count(*)::integer from lessons),
         (select case when sum(weight) > 0 then round(sum(weight * best) / sum(weight))::integer end
            from scored),
         (select count(*)::integer from public.learner_skill_progress as k
            join public.catalog_skills as c on c.id = k.skill_id and c.retired_at is null
           where k.user_id = (select user_id from public.learner_tracks where id = p_track_id)
             and k.strong),
         (select count(*)::integer from public.catalog_skills where retired_at is null),
         (select count(*)::integer from public.catalog_levels as l
            join public.learner_level_progress as lp on lp.track_id = p_track_id and lp.level_id = l.id
           where l.kind = 'road_test' and l.retired_at is null and lp.status = 'completed'),
         (select count(*)::integer from public.catalog_levels where kind = 'road_test' and retired_at is null);
$$;

-- Recomputes one track's summary row from the progress tables. Keeps what the
-- saved-store merge wrote (the test, the blob floors) and the reset count.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ingest_learner_events, private.merge_progress_blob, the nightly job, tests
create or replace function private.refresh_track_summary(p_track_id uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_track public.learner_tracks;
  v_own uuid;
  v_state record;
  v_days record;
  v_streak record;
  v_mock record;
  v_old public.learner_track_summary;
  v_lim record;
  v_next_since timestamptz;
  v_stuck_level text;
  v_stuck_since timestamptz;
  v_signs integer;
  v_theory record;
  v_attempts record;
begin
  select * into v_track from public.learner_tracks where id = p_track_id;
  if v_track.id is null then return; end if;
  select * into v_lim from private.progress_limits();
  select * into v_old from public.learner_track_summary where track_id = p_track_id;
  select id into v_own from public.learner_tracks where user_id = v_track.user_id and school_id is null;

  -- Theory's lesson, chapter and course rows (own track only), Gonasi's way.
  perform private.refresh_theory_progress(p_track_id, p_now);

  select * into v_state from private.track_course_state(p_track_id);

  -- The days that count for this track: its own, plus sign practice on the
  -- own track (a school sees its learners' signs too). The own track counts
  -- every track of the learner.
  with days as (
    select d.day, sum(d.board_seconds + d.sign_seconds + d.theory_seconds)::integer as seconds,
           max(d.last_at) as last_at
      from public.learner_daily_activity as d
     where d.user_id = v_track.user_id
       and (d.track_id = p_track_id
            or (v_track.school_id is null)
            or (d.track_id = v_own and (d.sign_seconds > 0 or d.signs_graded > 0
                                        or d.theory_seconds > 0)))
     group by d.day
  )
  select count(*)::integer as days, coalesce(sum(seconds), 0)::integer as seconds,
         max(last_at) as last_at, min(day) as first_day,
         coalesce(array_agg(day order by day), '{}'::date[]) as list
    into v_days from days;

  -- The latest run of days in a row, and the longest.
  with runs as (
    select x.day, x.day - (row_number() over (order by x.day))::integer as grp
      from unnest(v_days.list) as x(day)
  ), grouped as (
    select grp, count(*)::integer as len, max(day) as last_day from runs group by grp
  )
  select (select len from grouped order by last_day desc limit 1) as current_len,
         (select last_day from grouped order by last_day desc limit 1) as current_last,
         coalesce((select max(len) from grouped), 0) as best
    into v_streak;

  select count(*)::integer as n, count(*) filter (where passed)::integer as passes,
         max(occurred_at) as last_at,
         (array_agg(clean order by clean desc, total asc, occurred_at))[1] as best_clean,
         (array_agg(total order by clean desc, total asc, occurred_at))[1] as best_total
    into v_mock
    from public.learner_mock_results where track_id = p_track_id;

  select coalesce(sum(attempts), 0)::integer as attempts, coalesce(sum(passes), 0)::integer as passes,
         coalesce(sum(board_seconds), 0)::integer as board, coalesce(sum(sign_seconds), 0)::integer as sign,
         coalesce(sum(theory_seconds), 0)::integer as theory
    into v_attempts
    from public.learner_daily_activity
   where track_id = p_track_id or (v_track.school_id is null and user_id = v_track.user_id);

  -- Stuck: three failed tries at the next driving task since its last pass,
  -- or the same next level over seven active days.
  v_next_since := case when v_old.next_level_id is not distinct from v_state.next_level_id
                       then coalesce(v_old.next_level_since, p_now) else p_now end;
  -- (Not at the mock test: a learner through the course is not stuck.)
  if v_state.next_level_id is not null
     and not exists (select 1 from public.catalog_levels where id = v_state.next_level_id and kind = 'mock') and (
       exists (select 1 from public.catalog_levels as l
                 join public.learner_task_progress as t
                   on t.track_id = p_track_id and t.challenge_id = l.challenge_id
                where l.id = v_state.next_level_id and l.kind = 'drive'
                  and t.fails_since_pass >= v_lim.stuck_attempts and t.best_stars = 0)
       or (select count(*) from unnest(v_days.list) as x(day) where x.day >= private.nairobi_day(v_next_since))
          >= v_lim.stuck_days) then
    v_stuck_level := v_state.next_level_id;
    v_stuck_since := case when v_old.stuck_level_id is not distinct from v_stuck_level
                          then coalesce(v_old.stuck_since, p_now) else p_now end;
  end if;

  -- Theory, like signs, is counted on the own track only.
  select null::integer as done, null::integer as total, null::integer as score,
         null::integer as skills_strong, null::integer as skills_total,
         null::integer as road_tests_passed, null::integer as road_tests_total
    into v_theory;
  if v_track.school_id is null then
    select count(*)::integer into v_signs from public.learner_sign_progress
     where user_id = v_track.user_id and mastered;
    select * into v_theory from private.track_theory_state(p_track_id);
  end if;

  insert into public.learner_track_summary as ts (
    track_id, user_id, school_id, levels_done, levels_total, readiness, next_level_id, next_level_since,
    stuck_level_id, stuck_since, attempts, passes, board_seconds, sign_seconds, total_seconds,
    practice_days, streak_days, streak_last_day, best_streak, first_active_at, last_active_at,
    mock_count, mock_passes, mock_best_clean, mock_best_total, last_mock_at, signs_mastered,
    theory_seconds, theory_done, theory_total, theory_score, skills_strong, skills_total,
    road_tests_passed, road_tests_total, ready_at, refreshed_at)
  values (
    p_track_id, v_track.user_id, v_track.school_id, v_state.levels_done, v_state.levels_total,
    v_state.readiness, v_state.next_level_id, v_next_since, v_stuck_level, v_stuck_since,
    v_attempts.attempts, v_attempts.passes, v_attempts.board, v_attempts.sign,
    v_days.seconds, v_days.days,
    coalesce(v_streak.current_len, 0), v_streak.current_last, v_streak.best,
    case when v_days.first_day is null then null else v_days.first_day::timestamptz end,
    v_days.last_at,
    v_mock.n, v_mock.passes, v_mock.best_clean, v_mock.best_total, v_mock.last_at, v_signs,
    v_attempts.theory, v_theory.done, v_theory.total, v_theory.score, v_theory.skills_strong,
    v_theory.skills_total, v_theory.road_tests_passed, v_theory.road_tests_total,
    case when v_state.readiness >= v_lim.ready_readiness then p_now end,
    p_now)
  on conflict (track_id) do update set
    school_id = excluded.school_id,
    levels_done = excluded.levels_done, levels_total = excluded.levels_total,
    readiness = excluded.readiness, next_level_id = excluded.next_level_id,
    next_level_since = excluded.next_level_since,
    stuck_level_id = excluded.stuck_level_id, stuck_since = excluded.stuck_since,
    attempts = excluded.attempts, passes = excluded.passes,
    board_seconds = excluded.board_seconds, sign_seconds = excluded.sign_seconds,
    total_seconds = excluded.total_seconds, practice_days = excluded.practice_days,
    -- The phone's own streak is a floor: a streak kept before events existed counts.
    streak_days = case when ts.blob_streak_last_day is not null
                        and (excluded.streak_last_day is null or ts.blob_streak_last_day > excluded.streak_last_day
                             or (ts.blob_streak_last_day = excluded.streak_last_day and ts.blob_streak_days > excluded.streak_days))
                       then ts.blob_streak_days else excluded.streak_days end,
    streak_last_day = case when ts.blob_streak_last_day is not null
                            and (excluded.streak_last_day is null or ts.blob_streak_last_day > excluded.streak_last_day)
                           then ts.blob_streak_last_day else excluded.streak_last_day end,
    best_streak = greatest(excluded.best_streak, coalesce(ts.blob_best_streak, 0), ts.best_streak),
    first_active_at = excluded.first_active_at, last_active_at = excluded.last_active_at,
    mock_count = excluded.mock_count, mock_passes = excluded.mock_passes,
    mock_best_clean = case when ts.blob_mock_best_clean is not null
                            and (excluded.mock_best_clean is null or ts.blob_mock_best_clean > excluded.mock_best_clean)
                           then ts.blob_mock_best_clean else excluded.mock_best_clean end,
    mock_best_total = case when ts.blob_mock_best_clean is not null
                            and (excluded.mock_best_clean is null or ts.blob_mock_best_clean > excluded.mock_best_clean)
                           then ts.blob_mock_best_total else excluded.mock_best_total end,
    last_mock_at = excluded.last_mock_at, signs_mastered = excluded.signs_mastered,
    theory_seconds = excluded.theory_seconds, theory_done = excluded.theory_done,
    theory_total = excluded.theory_total, theory_score = excluded.theory_score,
    skills_strong = excluded.skills_strong, skills_total = excluded.skills_total,
    road_tests_passed = excluded.road_tests_passed, road_tests_total = excluded.road_tests_total,
    ready_at = coalesce(ts.ready_at, excluded.ready_at),
    refreshed_at = excluded.refreshed_at;

  -- The learner's points (leaderboards/functions/points.sql).
  perform private.refresh_learner_points(v_track.user_id, p_now);

  -- Tell the school's dashboard (a data-free message on `school:<id>`) when
  -- something it shows changed: a level, readiness, a mock test, stuck. At
  -- most every 5 minutes for time alone. Never fails the write.
  if v_track.school_id is not null and (
       v_old.track_id is null
       or (v_old.levels_done, v_old.readiness, v_old.mock_count, v_old.stuck_level_id)
          is distinct from (v_state.levels_done, v_state.readiness, v_mock.n, v_stuck_level)
       or v_old.broadcast_at is null or v_old.broadcast_at < p_now - interval '5 minutes') then
    update public.learner_track_summary set broadcast_at = p_now where track_id = p_track_id;
    begin
      execute 'select realtime.send($1, $2, $3, $4)'
        using jsonb_build_object('table', 'learner_track_summary', 'op', 'UPDATE'), 'progress',
              'school:' || v_track.school_id::text, true;
    exception
      when others then
        raise warning '[progress-broadcast] %: % (sqlstate %)', p_track_id, sqlerrm, sqlstate;
    end;
  end if;
end;
$$;

revoke all on function private.nairobi_day(timestamptz) from public;
revoke all on function private.live_streak(integer, date, timestamptz) from public;
revoke all on function private.resolve_levels(text) from public;
revoke all on function private.add_activity(uuid, uuid, timestamptz, integer, integer, integer, integer, integer, integer, integer, integer) from public;
revoke all on function private.add_lesson_attempt(uuid, uuid, text, uuid, timestamptz, boolean, smallint, smallint, integer, integer, integer) from public;
revoke all on function private.apply_learner_event(public.learner_events) from public;
revoke all on function private.track_course_state(uuid, text) from public;
revoke all on function private.track_theory_state(uuid) from public;
revoke all on function private.refresh_track_summary(uuid, timestamptz) from public;
grant execute on function private.nairobi_day(timestamptz) to service_role;
grant execute on function private.live_streak(integer, date, timestamptz) to service_role;
grant execute on function private.resolve_levels(text) to service_role;
grant execute on function private.add_activity(uuid, uuid, timestamptz, integer, integer, integer, integer, integer, integer, integer, integer) to service_role;
grant execute on function private.add_lesson_attempt(uuid, uuid, text, uuid, timestamptz, boolean, smallint, smallint, integer, integer, integer) to service_role;
grant execute on function private.apply_learner_event(public.learner_events) to service_role;
grant execute on function private.track_course_state(uuid, text) to service_role;
grant execute on function private.track_theory_state(uuid) to service_role;
grant execute on function private.refresh_track_summary(uuid, timestamptz) to service_role;

comment on function private.nairobi_day(timestamptz) is 'The Nairobi day a moment falls in.';
comment on function private.live_streak(integer, date, timestamptz) is 'A streak as it stands today: its days if its last day is today or yesterday, else 0.';
comment on function private.resolve_levels(text) is 'The catalog levels an id names now (itself, or what it was renamed or split into).';
comment on function private.add_activity(uuid, uuid, timestamptz, integer, integer, integer, integer, integer, integer, integer, integer) is 'Adds to one track''s Nairobi day of practice, under the daily cap.';
comment on function private.add_lesson_attempt(uuid, uuid, text, uuid, timestamptz, boolean, smallint, smallint, integer, integer, integer) is 'Adds one event of a theory lesson''s go to its attempt row (earliest start, first finish, counts).';
comment on function private.apply_learner_event(public.learner_events) is 'Applies one event to the progress tables: raises bests, adds counts, keeps firsts.';
comment on function private.track_course_state(uuid, text) is 'Levels done, total, readiness and next level of a track, as the app counts them.';
comment on function private.track_theory_state(uuid) is 'Theory lessons finished, of how many, the weighted best score in them, skills strong and road tests passed, of how many.';
comment on function private.refresh_track_summary(uuid, timestamptz) is 'Recomputes one track''s summary row from the progress tables.';

-- ── supabase/schemas/progress/functions/record_learner_events.sql
-- ===================================================
-- FUNCTIONS: receiving events from phones (owner, 2026-11-30)
-- ===================================================
-- A phone queues events while offline and sends them in batches whenever it
-- can (`app/lib/progress/events/`). Each event carries its own id, made on the
-- phone, so a batch sent twice (the answer lost on a bad connection) is
-- accepted twice and stored once. Each event is accepted or rejected on its
-- own, so one bad event never holds the rest back.
--
-- A batch event (jsonb), as the phone sends it:
--   {"id": uuid, "kind": learner_event_kind, "at": ms since 1970 (the phone's
--    clock), "track": uuid|null, "level": text?, "challenge": text?,
--    "sign": text?, "rev": int?, "payload": {...}, "app": text?,
--    "device": uuid?, "session": uuid?, "guest": bool?, "user": uuid?}
-- The answer: {"accepted": [ids], "rejected": [{"id", "reason"}],
--              "retry_after_s": int|null}
-- Rejections are for good (the phone drops them): bad_event, wrong_user,
-- too_old, bad_track, track_ended, no_account. Events left out of both lists
-- (over the hourly cap) are for later: retry_after_s says when.

-- Whether a jsonb field is a number within bounds (never an error: a CASE
-- guards the cast, since OR does not promise its order).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.valid_event_payload
create or replace function private.json_num_in(p jsonb, p_key text, p_lo numeric, p_hi numeric)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p -> p_key) = 'number'
              then (p ->> p_key)::numeric between p_lo and p_hi
              else false end;
$$;

-- Whether an event's payload has the shape its kind needs (the same rules as
-- `app/schemas/learner-events.ts`).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ingest_learner_events
create or replace function private.valid_event_payload(p_kind public.learner_event_kind, p jsonb)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_fault jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' or pg_column_size(p) > 2048 then
    return false;
  end if;
  -- A theory lesson's go (owner, 2026-12-03): optional everywhere (older
  -- phones send none), a uuid when present.
  if p_kind in ('level_started', 'level_completed', 'block_answered') and p ? 'attempt'
     and (jsonb_typeof(p -> 'attempt') is distinct from 'string'
          or p ->> 'attempt' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    return false;
  end if;
  case p_kind
  when 'level_started', 'paywall_seen' then
    return true;
  when 'offer_shown' then
    -- A pass offer shown (owner, 2026-12-03): where, from the list in
    -- `OfferSurface` (app/lib/pass/offer.ts); `school` when a school's
    -- invite was offered first.
    return coalesce(p ->> 'surface', '') in ('board_wall', 'lesson_wall', 'signs_limit', 'level_done',
                                             'chapter_done', 'streak', 'invite')
       and (not p ? 'school' or jsonb_typeof(p -> 'school') = 'boolean');
  when 'level_completed' then
    if p ? 'right' and not private.json_num_in(p, 'right', 0, 100) then
      return false;
    end if;
    if p ? 'total' and not private.json_num_in(p, 'total', 1, 100) then
      return false;
    end if;
    -- A lesson's end screen: its score and stars.
    if (p ? 'score' and not private.json_num_in(p, 'score', 0, 100))
       or (p ? 'stars' and not private.json_num_in(p, 'stars', 0, 3)) then
      return false;
    end if;
    return coalesce(p ->> 'kind' in ('warmup', 'slides', 'lanes', 'watch', 'drive', 'mock', 'lesson', 'road_test'), true);
  when 'block_answered' then
    -- A block of a theory lesson: {block, hash, score, tries, revealed,
    -- seconds, skills: [{id, box}], attempt?} (`app/lib/lesson/theory-events.ts`).
    if coalesce(p ->> 'block', '') !~ '^[a-z0-9][a-z0-9-]{0,59}$'
       or not private.json_num_in(p, 'score', 0, 100)
       or not private.json_num_in(p, 'tries', 0, 50)
       or (p ? 'seconds' and not private.json_num_in(p, 'seconds', 0, 3600))
       or jsonb_typeof(p -> 'revealed') is distinct from 'boolean'
       or (p ? 'hash' and coalesce(p ->> 'hash', '') !~ '^[0-9a-f]{12}$') then
      return false;
    end if;
    if p ? 'skills' then
      if jsonb_typeof(p -> 'skills') <> 'array' or jsonb_array_length(p -> 'skills') > 10 then
        return false;
      end if;
      for v_fault in select * from jsonb_array_elements(p -> 'skills') loop
        if jsonb_typeof(v_fault) <> 'object'
           or coalesce(v_fault ->> 'id', '') !~ '^[a-z][a-z0-9-]{1,59}$'
           or not private.json_num_in(v_fault, 'box', 0, 5) then
          return false;
        end if;
      end loop;
    end if;
    return true;
  when 'task_attempt' then
    if coalesce(p ->> 'context', '') not in ('level', 'mock', 'drill', 'daily')
       or coalesce(p ->> 'outcome', '') not in ('passed', 'stopped', 'missed', 'abandoned') then
      return false;
    end if;
    if not private.json_num_in(p, 'stars', 0, 3) or not private.json_num_in(p, 'score', 0, 1000)
       or not private.json_num_in(p, 'ms', 0, 3600000) then
      return false;
    end if;
    if (p ? 'hinted' and jsonb_typeof(p -> 'hinted') <> 'boolean')
       or (p ? 'clean' and jsonb_typeof(p -> 'clean') <> 'boolean') then
      return false;
    end if;
    if p ? 'faults' then
      if jsonb_typeof(p -> 'faults') <> 'array' then
        return false;
      end if;
      if jsonb_array_length(p -> 'faults') > 30 then
        return false;
      end if;
      for v_fault in select * from jsonb_array_elements(p -> 'faults') loop
        if jsonb_typeof(v_fault) <> 'object'
           or coalesce(v_fault ->> 'rule', '') !~ '^[a-z_]{1,40}$'
           or coalesce(v_fault ->> 'sev', '') not in ('small', 'serious', 'route') then
          return false;
        end if;
      end loop;
    end if;
    return true;
  when 'mock_finished' then
    if not private.json_num_in(p, 'total', 1, 10) then
      return false;
    end if;
    if not private.json_num_in(p, 'clean', 0, (p ->> 'total')::numeric) then
      return false;
    end if;
    if p ? 'challenges' then
      if jsonb_typeof(p -> 'challenges') <> 'array' then
        return false;
      end if;
      return jsonb_array_length(p -> 'challenges') <= 10;
    end if;
    return true;
  when 'sign_graded' then
    return coalesce(p ->> 'trainer', '') in ('pelican', 'signs3d')
       and coalesce(p ->> 'result', '') in ('knew', 'missed')
       and private.json_num_in(p, 'box', 0, 5);
  when 'practice_time' then
    if coalesce(p ->> 'surface', '') not in ('board', 'pelican', 'signs3d', 'theory')
       or not private.json_num_in(p, 'seconds', 1, 1800) then
      return false;
    end if;
    return (p ->> 'seconds')::numeric = trunc((p ->> 'seconds')::numeric);
  when 'progress_reset' then
    return coalesce(p ->> 'store', '') in ('board', 'pelican', 'signs3d');
  end case;
  return false;
end;
$$;

-- Receives a batch of events for one learner: checks each, corrects its time
-- for the phone's clock, puts it on the right track, stores it once, and
-- applies what is new to the progress tables (in the order it happened);
-- then refreshes the summaries of the tracks it touched. p_caps false (seeds
-- only) skips the hourly cap.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; private.record_learner_events passes auth.uid())
-- Callers: private.record_learner_events, the seeds, tests
create or replace function private.ingest_learner_events(
  p_user_id uuid,
  p_sent_at timestamptz,
  p_events jsonb,
  p_now timestamptz default now(),
  p_caps boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lim record;
  v_created timestamptz;
  v_found uuid;
  v_own uuid;
  v_skew interval := interval '0';
  v_room integer;
  v_event jsonb;
  v_id uuid;
  v_kind public.learner_event_kind;
  v_at timestamptz;
  v_client_at timestamptz;
  v_track uuid;
  v_track_row public.learner_tracks;
  v_payload jsonb;
  v_level text;
  v_derived boolean;
  v_accepted uuid[] := '{}'::uuid[];
  v_rejected jsonb := '[]'::jsonb;
  v_new uuid[] := '{}'::uuid[];
  v_inserted uuid;
  v_retry integer;
  v_row public.learner_events;
  v_tracks uuid[] := '{}'::uuid[];
  v_t uuid;
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  select * into v_lim from private.progress_limits();
  if jsonb_typeof(p_events) is distinct from 'array'
     or jsonb_array_length(p_events) > v_lim.event_batch
     or pg_column_size(p_events) > v_lim.event_batch_bytes then
    raise exception 'batch_too_large' using errcode = 'P0001';
  end if;

  -- One learner's batches one at a time (two tabs, a retry racing the first try).
  perform pg_advisory_xact_lock(hashtextextended('learner_events:' || p_user_id::text, 0));

  select id, created_at into v_found, v_created from auth.users where id = p_user_id;
  if v_found is null then
    select coalesce(jsonb_agg(jsonb_build_object('id', e ->> 'id', 'reason', 'no_account')), '[]')
      into v_rejected from jsonb_array_elements(p_events) as e;
    return jsonb_build_object('accepted', '[]'::jsonb, 'rejected', v_rejected, 'retry_after_s', null);
  end if;
  v_own := private.ensure_own_track(p_user_id);

  -- The phone's clock, judged by when it says it sent the batch.
  if p_sent_at is not null and abs(extract(epoch from p_now - p_sent_at)) > 120 then
    v_skew := p_now - p_sent_at;
  end if;

  v_room := case when p_caps then v_lim.event_hourly - (
              select count(*) from public.learner_events
               where user_id = p_user_id and received_at > p_now - interval '1 hour')
            else 2147483647 end;

  for v_event in select * from jsonb_array_elements(p_events) loop
    -- The id first: without one, nothing can be answered.
    if v_event ->> 'id' is null or v_event ->> 'id' !~ uuid_re then
      continue;
    end if;
    v_id := (v_event ->> 'id')::uuid;

    if v_event ? 'user' and v_event ->> 'user' is distinct from p_user_id::text then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'wrong_user');
      continue;
    end if;

    begin
      v_kind := (v_event ->> 'kind')::public.learner_event_kind;
    exception when invalid_text_representation then
      v_kind := null;
    end;
    v_payload := coalesce(v_event -> 'payload', '{}'::jsonb);
    if v_kind is null or jsonb_typeof(v_event -> 'at') is distinct from 'number'
       or (v_event ? 'guest' and jsonb_typeof(v_event -> 'guest') not in ('boolean', 'null'))
       or (v_event ? 'rev' and jsonb_typeof(v_event -> 'rev') not in ('number', 'null'))
       or not private.valid_event_payload(v_kind, v_payload)
       or (v_event ? 'track' and v_event ->> 'track' is not null and v_event ->> 'track' !~ uuid_re)
       or (v_event ->> 'device' is not null and v_event ->> 'device' !~ uuid_re)
       or (v_event ->> 'session' is not null and v_event ->> 'session' !~ uuid_re)
       or (v_kind = 'task_attempt' and coalesce(v_event ->> 'challenge', '') = '')
       or (v_kind = 'sign_graded' and coalesce(v_event ->> 'sign', '') = '')
       or (v_kind in ('level_started', 'level_completed', 'block_answered') and coalesce(v_event ->> 'level', '') = '') then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'bad_event');
      continue;
    end if;

    -- Seen before: accepted again, changes nothing. Another learner's id is
    -- answered the same way, so nothing leaks.
    if exists (select 1 from public.learner_events where id = v_id) then
      v_accepted := v_accepted || v_id;
      continue;
    end if;

    if v_room <= 0 then
      v_retry := 600;
      continue;
    end if;

    -- When it happened, on the server's clock.
    v_client_at := to_timestamp((v_event ->> 'at')::double precision / 1000);
    v_at := v_client_at + v_skew;
    if v_at > p_now then v_at := p_now; end if;
    if v_at < p_now - v_lim.event_max_age then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'too_old');
      continue;
    end if;
    if v_created is not null and v_at < v_created - interval '2 days' then v_at := v_created; end if;

    -- Which track. Signs, theory, the paywall and offers, sign and theory practice and
    -- a guest's practice are the learner's own; board practice goes where
    -- the phone says, if the track is theirs and its pass ran when it
    -- happened. A board lesson is board practice: only the theory course's
    -- lessons and road tests are the learner's own.
    v_track := null;
    if v_kind in ('sign_graded', 'paywall_seen', 'offer_shown', 'block_answered')
       or (v_kind in ('level_started', 'level_completed')
           and exists (select 1 from public.catalog_levels
                        where id = v_event ->> 'level' and course_id = 'theory'
                          and kind in ('lesson', 'road_test')))
       or (v_kind = 'practice_time' and v_payload ->> 'surface' <> 'board')
       or (v_kind = 'progress_reset' and v_payload ->> 'store' <> 'board')
       or coalesce((v_event ->> 'guest')::boolean, false)
       or v_event ->> 'track' is null then
      v_track := v_own;
    else
      select * into v_track_row from public.learner_tracks where id = (v_event ->> 'track')::uuid;
      if v_track_row.id is null or v_track_row.user_id <> p_user_id then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'bad_track');
        continue;
      end if;
      if v_track_row.school_id is not null and not private.track_running_at(v_track_row.id, v_at) then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'track_ended');
        continue;
      end if;
      v_track := v_track_row.id;
    end if;

    v_level := nullif(v_event ->> 'level', '');
    v_derived := case
      when v_kind in ('level_started', 'level_completed') then cardinality(private.resolve_levels(v_level)) > 0
      when v_kind = 'task_attempt' then exists (select 1 from public.catalog_challenges where id = v_event ->> 'challenge')
      when v_kind = 'sign_graded' then exists (select 1 from public.catalog_signs where code = v_event ->> 'sign')
      when v_kind = 'block_answered' then exists (select 1 from public.catalog_blocks
                                                   where level_id = v_event ->> 'level'
                                                     and id = v_payload ->> 'block')
      else true end;

    insert into public.learner_events (
      id, user_id, track_id, kind, level_id, challenge_id, sign_code, level_revision, payload,
      occurred_at, client_occurred_at, received_at, app_version, device_id, session_id, from_guest, derived)
    values (
      v_id, p_user_id, v_track, v_kind, v_level, nullif(v_event ->> 'challenge', ''),
      nullif(v_event ->> 'sign', ''),
      case when private.json_num_in(v_event, 'rev', 1, 1000) then trunc((v_event ->> 'rev')::numeric)::smallint end,
      v_payload, v_at, v_client_at, p_now, left(v_event ->> 'app', 40),
      (v_event ->> 'device')::uuid, (v_event ->> 'session')::uuid,
      coalesce((v_event ->> 'guest')::boolean, false), v_derived)
    on conflict (id) do nothing
    returning id into v_inserted;

    v_accepted := v_accepted || v_id;
    if v_inserted is not null then
      v_room := v_room - 1;
      if v_derived then v_new := v_new || v_inserted; end if;
      if not v_track = any (v_tracks) then v_tracks := v_tracks || v_track; end if;
    end if;
  end loop;

  -- What is new, in the order it happened.
  for v_row in select * from public.learner_events where id = any (v_new) order by occurred_at, id loop
    perform private.apply_learner_event(v_row);
  end loop;

  -- Sign and theory events count on every track's summary (a school sees
  -- signs, theory and their time too).
  if exists (select 1 from public.learner_events where id = any (v_new)
              and (kind in ('sign_graded', 'block_answered')
                   or (kind = 'practice_time' and payload ->> 'surface' = 'theory'))) then
    select coalesce(array_agg(id), '{}') into v_tracks from public.learner_tracks where user_id = p_user_id;
  end if;
  foreach v_t in array v_tracks loop
    perform private.refresh_track_summary(v_t, p_now);
  end loop;

  return jsonb_build_object(
    'accepted', to_jsonb(v_accepted),
    'rejected', v_rejected,
    'retry_after_s', v_retry
  );
end;
$$;

-- A learner sends their own events (the phone's outbox).
--
-- Access:  authenticated (the learner)
-- Guard:   self (the events are stored as auth.uid()'s; a user field that is
--          anyone else's is rejected)
-- Callers: app/database/progress/events.ts (the phone), /api/me/events (the service worker)
create or replace function private.record_learner_events(p_sent_at timestamptz, p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private.ingest_learner_events(auth.uid(), p_sent_at, p_events);
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body stores them as auth.uid()'s)
-- Callers: app/database/progress/events.ts
create or replace function public.record_learner_events(p_sent_at timestamptz, p_events jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.record_learner_events(p_sent_at, p_events);
$$;

revoke all on function private.json_num_in(jsonb, text, numeric, numeric) from public;
revoke all on function private.valid_event_payload(public.learner_event_kind, jsonb) from public;
revoke all on function private.ingest_learner_events(uuid, timestamptz, jsonb, timestamptz, boolean) from public;
revoke all on function private.record_learner_events(timestamptz, jsonb) from public;
revoke all on function public.record_learner_events(timestamptz, jsonb) from public;
grant execute on function private.json_num_in(jsonb, text, numeric, numeric) to service_role;
grant execute on function private.valid_event_payload(public.learner_event_kind, jsonb) to service_role;
grant execute on function private.ingest_learner_events(uuid, timestamptz, jsonb, timestamptz, boolean) to service_role;
grant execute on function private.record_learner_events(timestamptz, jsonb) to service_role;
grant execute on function public.record_learner_events(timestamptz, jsonb) to service_role;

comment on function private.json_num_in(jsonb, text, numeric, numeric) is
  'Whether a jsonb field is a number within bounds, never an error.';
comment on function private.valid_event_payload(public.learner_event_kind, jsonb) is
  'Whether an event''s payload has the shape its kind needs.';
comment on function private.ingest_learner_events(uuid, timestamptz, jsonb, timestamptz, boolean) is
  'Receives a batch of one learner''s events: checks, corrects time, picks the track, stores once, derives progress.';
comment on function private.record_learner_events(timestamptz, jsonb) is
  'Learner: sends a batch of their own events from the phone''s queue. Safe to send twice.';
comment on function public.record_learner_events(timestamptz, jsonb) is
  'Learner: sends a batch of their own events from the phone''s queue. Safe to send twice.';

-- ── supabase/schemas/progress/functions/progress_blob_merge.sql
-- ===================================================
-- FUNCTIONS: the saved stores as a floor (owner, 2026-11-30)
-- ===================================================
-- Each phone still saves its stores whole (`learner_progress`, the device's
-- copy for a new phone). Whatever a saved store shows as done or best is
-- also folded into the progress tables, raising and never lowering. That
-- keeps the tables right for an app built before events, fills them from
-- progress saved before events existed (the backfill), and fills a school's
-- track when the learner's board is copied to it on joining ("done before
-- joining": no completion date). Only what changed between the old and new
-- copy is read, so the phone's save every few seconds costs little.

-- Folds what changed in one saved store into the progress tables, then
-- refreshes its track's summary.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on learner_progress (insert, update of data); private.backfill_progress_tables
create or replace function private.merge_progress_blob()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new jsonb;
  v_old jsonb;
  v_reset timestamptz;
  v_item text;
  v_levels text[];
  v_level text;
  v_key text;
  v_value jsonb;
  v_changed boolean := false;
  v_column text;
  v_at timestamptz;
  v_box smallint;
begin
  if tg_op = 'UPDATE' and new.data is not distinct from old.data then
    return new;
  end if;
  v_new := new.data -> 'json';
  -- An update that marks the row backfilled reads it whole, as new.
  v_old := case when tg_op = 'UPDATE'
                 and not (new.data ? 'backfilled' and not (old.data ? 'backfilled'))
                then old.data -> 'json' end;
  -- Zustand stores keep their fields under "state".
  if v_new ? 'state' then v_new := v_new -> 'state'; end if;
  if v_old ? 'state' then v_old := v_old -> 'state'; end if;
  if jsonb_typeof(v_new) is distinct from 'object' then
    return new;
  end if;
  v_reset := case when jsonb_typeof(v_new -> 'resetAt') = 'number'
                  then to_timestamp((v_new ->> 'resetAt')::double precision / 1000) end;

  if new.store = 'board' then
    -- Levels read, watched or finished, new in this copy.
    for v_item in
      select x from jsonb_array_elements_text(
        case when jsonb_typeof(v_new -> 'learned') = 'array' then v_new -> 'learned' else '[]' end) as x
      except
      select x from jsonb_array_elements_text(
        case when jsonb_typeof(v_old -> 'learned') = 'array' then v_old -> 'learned' else '[]' end) as x
    loop
      if v_item like 'lv:%' then
        v_levels := private.resolve_levels(substr(v_item, 4));
      else
        -- A watch level is saved by its lesson's id.
        select coalesce(array_agg(id), '{}') into v_levels
          from public.catalog_levels where kind = 'watch' and lesson_id = v_item;
      end if;
      foreach v_level in array v_levels loop
        insert into public.learner_level_progress as lp (track_id, user_id, level_id, status, source)
        values (new.track_id, new.user_id, v_level, 'completed', 'blob')
        on conflict (track_id, level_id) do update
          set status = 'completed'
        where lp.status <> 'completed'
          and (lp.reset_at is null or (v_reset is not null and v_reset >= lp.reset_at));
        v_changed := true;
      end loop;
    end loop;

    -- Best stars and scores that changed.
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'bestStars') = 'object' then v_new -> 'bestStars' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'number' or v_value is not distinct from (v_old -> 'bestStars' -> v_key)
         or not exists (select 1 from public.catalog_challenges where id = v_key) then
        continue;
      end if;
      insert into public.learner_task_progress as t (track_id, user_id, challenge_id, best_stars)
      values (new.track_id, new.user_id, v_key, least(3, greatest(0, (v_value)::text::numeric))::smallint)
      on conflict (track_id, challenge_id) do update
        set best_stars = greatest(t.best_stars, excluded.best_stars)
      where t.reset_at is null or (v_reset is not null and v_reset >= t.reset_at);
      v_changed := true;
    end loop;
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'bestScores') = 'object' then v_new -> 'bestScores' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or jsonb_typeof(v_value -> 'score') <> 'number'
         or v_value is not distinct from (v_old -> 'bestScores' -> v_key)
         or not exists (select 1 from public.catalog_challenges where id = v_key) then
        continue;
      end if;
      insert into public.learner_task_progress as t (track_id, user_id, challenge_id, best_score, best_ms)
      values (new.track_id, new.user_id, v_key,
              least(1000, greatest(0, (v_value ->> 'score')::numeric))::smallint,
              case when jsonb_typeof(v_value -> 'ms') = 'number' then (v_value ->> 'ms')::numeric::integer end)
      on conflict (track_id, challenge_id) do update
        set best_score = greatest(t.best_score, excluded.best_score),
            -- The best drive's time, the quicker on a tie (`beats`).
            best_ms = case when excluded.best_score > t.best_score then excluded.best_ms
                           when excluded.best_score = t.best_score then least(t.best_ms, excluded.best_ms)
                           else t.best_ms end
      where t.reset_at is null or (v_reset is not null and v_reset >= t.reset_at);
      v_changed := true;
    end loop;

    -- The best mock test, as the phone kept it.
    if jsonb_typeof(v_new -> 'mockBest') = 'object' and private.json_num_in(v_new -> 'mockBest', 'clean', 0, 10)
       and private.json_num_in(v_new -> 'mockBest', 'total', 1, 10)
       and (v_new -> 'mockBest') is distinct from (v_old -> 'mockBest') then
      insert into public.learner_track_summary as ts (track_id, user_id, blob_mock_best_clean, blob_mock_best_total)
      values (new.track_id, new.user_id, (v_new -> 'mockBest' ->> 'clean')::smallint,
              (v_new -> 'mockBest' ->> 'total')::smallint)
      on conflict (track_id) do update
        set blob_mock_best_clean = excluded.blob_mock_best_clean,
            blob_mock_best_total = excluded.blob_mock_best_total
      where ts.blob_mock_best_clean is null or excluded.blob_mock_best_clean > ts.blob_mock_best_clean;
      v_changed := true;
    end if;

  elsif new.store in ('pelican', 'signs3d') then
    v_column := case new.store when 'pelican' then 'pelican' else 'signs3d' end;
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'progress') = 'object' then v_new -> 'progress' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or not private.json_num_in(v_value, 'box', 0, 5)
         or v_value is not distinct from (v_old -> 'progress' -> v_key) then
        continue;
      end if;
      v_at := case when jsonb_typeof(v_value -> 'lastAt') = 'number'
                   then to_timestamp((v_value ->> 'lastAt')::double precision / 1000) end;
      v_box := (v_value ->> 'box')::numeric::smallint;
      if v_column = 'pelican' then
        insert into public.learner_sign_progress as s (user_id, sign_code, pelican_box, pelican_at, seen, mastered_at, first_seen_at, last_at)
        select new.user_id, c.code, v_box, v_at,
               case when jsonb_typeof(v_value -> 'seen') = 'number' then (v_value ->> 'seen')::numeric::integer else 0 end,
               case when v_box >= 2 then coalesce(v_at, now()) end, v_at, v_at
          from public.catalog_signs as c where c.pelican_id = v_key
        on conflict (user_id, sign_code) do update
          set pelican_box = case when s.pelican_at is null or (excluded.pelican_at is not null and excluded.pelican_at >= s.pelican_at)
                                 then excluded.pelican_box else s.pelican_box end,
              pelican_at = greatest(s.pelican_at, excluded.pelican_at),
              seen = greatest(s.seen, excluded.seen),
              mastered_at = coalesce(s.mastered_at, excluded.mastered_at),
              first_seen_at = least(s.first_seen_at, excluded.first_seen_at),
              last_at = greatest(s.last_at, excluded.last_at);
      else
        insert into public.learner_sign_progress as s (user_id, sign_code, signs3d_box, signs3d_at, seen, mastered_at, first_seen_at, last_at)
        select new.user_id, c.code, v_box, v_at,
               case when jsonb_typeof(v_value -> 'seen') = 'number' then (v_value ->> 'seen')::numeric::integer else 0 end,
               case when v_box >= 2 then coalesce(v_at, now()) end, v_at, v_at
          from public.catalog_signs as c where c.signs3d_id = v_key
        on conflict (user_id, sign_code) do update
          set signs3d_box = case when s.signs3d_at is null or (excluded.signs3d_at is not null and excluded.signs3d_at >= s.signs3d_at)
                                 then excluded.signs3d_box else s.signs3d_box end,
              signs3d_at = greatest(s.signs3d_at, excluded.signs3d_at),
              seen = greatest(s.seen, excluded.seen),
              mastered_at = coalesce(s.mastered_at, excluded.mastered_at),
              first_seen_at = least(s.first_seen_at, excluded.first_seen_at),
              last_at = greatest(s.last_at, excluded.last_at);
      end if;
      v_changed := true;
    end loop;

  elsif new.store = 'streak' then
    if private.json_num_in(v_new, 'days', 0, 100000)
       and coalesce(v_new ->> 'lastDay', '') ~ '^\d{4}-\d{2}-\d{2}$' then
      insert into public.learner_track_summary as ts (track_id, user_id, blob_streak_days, blob_streak_last_day, blob_best_streak)
      values (new.track_id, new.user_id, (v_new ->> 'days')::numeric::integer, (v_new ->> 'lastDay')::date,
              case when private.json_num_in(v_new, 'best', 0, 100000) then (v_new ->> 'best')::numeric::integer end)
      on conflict (track_id) do update
        set blob_streak_days = excluded.blob_streak_days,
            blob_streak_last_day = excluded.blob_streak_last_day,
            blob_best_streak = greatest(ts.blob_best_streak, excluded.blob_best_streak)
      where ts.blob_streak_last_day is null or excluded.blob_streak_last_day >= ts.blob_streak_last_day;
      v_changed := true;
    end if;

  elsif new.store = 'theory' then
    -- Theory (`app/lib/lesson/theory-store.ts`): lessons finished, each
    -- block's best for its words as they are now, each skill's box.
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'lessons') = 'object' then v_new -> 'lessons' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or v_value is not distinct from (v_old -> 'lessons' -> v_key)
         or not exists (select 1 from public.catalog_levels where id = v_key and kind = 'lesson') then
        continue;
      end if;
      if jsonb_typeof(v_value -> 'doneAt') = 'number' then
        insert into public.learner_level_progress as lp (track_id, user_id, level_id, status, source)
        values (new.track_id, new.user_id, v_key, 'completed', 'blob')
        on conflict (track_id, level_id) do update set status = 'completed'
        where lp.status <> 'completed';
      end if;
      insert into public.learner_block_progress as b
        (track_id, user_id, level_id, block_id, best_score, best_hash)
      select new.track_id, new.user_id, v_key, cb.id,
             least(100, greatest(0, (x.value ->> 'score')::numeric))::smallint, cb.content_hash
        from jsonb_each(case when jsonb_typeof(v_value -> 'blocks') = 'object' then v_value -> 'blocks' else '{}' end) as x
        join public.catalog_blocks as cb on cb.level_id = v_key and cb.id = x.key
       where jsonb_typeof(x.value) = 'object'
         and x.value ->> 'hash' = cb.content_hash
         and private.json_num_in(x.value, 'score', 0, 100)
      on conflict (track_id, level_id, block_id) do update
        set best_score = case when b.best_hash is distinct from excluded.best_hash then excluded.best_score
                              else greatest(b.best_score, excluded.best_score) end,
            best_hash = excluded.best_hash
      where b.best_hash is distinct from excluded.best_hash or excluded.best_score > b.best_score;
      v_changed := true;
    end loop;

    -- Each chapter's road test passed (by the chapter's id).
    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'roadTests') = 'object' then v_new -> 'roadTests' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or jsonb_typeof(v_value -> 'passedAt') <> 'number'
         or v_value is not distinct from (v_old -> 'roadTests' -> v_key)
         or not exists (select 1 from public.catalog_levels where id = 'road-test-' || v_key and kind = 'road_test') then
        continue;
      end if;
      insert into public.learner_level_progress as lp (track_id, user_id, level_id, status, source)
      values (new.track_id, new.user_id, 'road-test-' || v_key, 'completed', 'blob')
      on conflict (track_id, level_id) do update set status = 'completed'
      where lp.status <> 'completed';
      v_changed := true;
    end loop;

    for v_key, v_value in
      select key, value from jsonb_each(case when jsonb_typeof(v_new -> 'skills') = 'object' then v_new -> 'skills' else '{}' end)
    loop
      if jsonb_typeof(v_value) <> 'object' or v_value is not distinct from (v_old -> 'skills' -> v_key)
         or not private.json_num_in(v_value, 'box', 0, 5)
         or not exists (select 1 from public.catalog_skills where id = v_key) then
        continue;
      end if;
      v_at := case when jsonb_typeof(v_value -> 'lastAt') = 'number'
                   then to_timestamp((v_value ->> 'lastAt')::double precision / 1000) end;
      insert into public.learner_skill_progress as k (user_id, skill_id, box, box_at, first_at, last_at)
      values (new.user_id, v_key, (v_value ->> 'box')::numeric::smallint, v_at, v_at, v_at)
      on conflict (user_id, skill_id) do update
        set box = excluded.box, box_at = excluded.box_at,
            first_at = least(k.first_at, excluded.first_at),
            last_at = greatest(k.last_at, excluded.last_at)
      where k.box_at is null or (excluded.box_at is not null and excluded.box_at >= k.box_at);
      v_changed := true;
    end loop;

  elsif new.store = 'test' then
    insert into public.learner_track_summary as ts (track_id, user_id, test_date, test_result, test_result_day)
    values (new.track_id, new.user_id,
            case when coalesce(v_new ->> 'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then (v_new ->> 'date')::date end,
            case when v_new ->> 'result' in ('passed', 'failed', 'not_yet') then v_new ->> 'result' end,
            case when coalesce(v_new ->> 'resultDay', '') ~ '^\d{4}-\d{2}-\d{2}$' then (v_new ->> 'resultDay')::date end)
    on conflict (track_id) do update
      set test_date = excluded.test_date, test_result = excluded.test_result,
          test_result_day = excluded.test_result_day;
    v_changed := true;
  end if;

  if v_changed then
    perform private.refresh_track_summary(new.track_id);
  end if;
  return new;
end;
$$;

-- Folds every saved store into the progress tables, as if each had just been
-- saved: the one-time backfill on a database that had progress before
-- events. Safe to run again (the merge only raises).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: a migration or an operator, once, on a hosted database
create or replace function private.backfill_progress_tables()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
begin
  -- Touching each row runs the merge with nothing before it.
  update public.learner_progress set data = jsonb_set(data, '{backfilled}', 'true'::jsonb)
   where not (data ? 'backfilled');
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Tells the learner's other phones that progress was saved (a data-free
-- message on their private `user:<id>` topic); they pull and merge. Never
-- fails the save.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on learner_progress (insert, update of data)
create or replace function private.broadcast_progress_saved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.data is not distinct from old.data then
    return null;
  end if;
  begin
    execute 'select realtime.send($1, $2, $3, $4)'
      using jsonb_build_object('store', new.store), 'progress', 'user:' || new.user_id::text, true;
  exception
    when others then
      raise warning '[progress-saved] %: % (sqlstate %)', new.user_id, sqlerrm, sqlstate;
  end;
  return null;
end;
$$;

revoke all on function private.broadcast_progress_saved() from public;
grant execute on function private.broadcast_progress_saved() to service_role;
comment on function private.broadcast_progress_saved() is
  'Trigger: a data-free message to the learner''s other phones that a store was saved.';

revoke all on function private.merge_progress_blob() from public;
revoke all on function private.backfill_progress_tables() from public;
grant execute on function private.merge_progress_blob() to service_role;
grant execute on function private.backfill_progress_tables() to service_role;

comment on function private.merge_progress_blob() is
  'Trigger: folds what changed in a saved store into the progress tables, raising and never lowering.';
comment on function private.backfill_progress_tables() is
  'Folds every saved store into the progress tables once (a database with progress from before events).';

-- ── supabase/schemas/progress/functions/school_progress_reads.sql
-- ===================================================
-- FUNCTIONS: what a school sees of its students' practice (owner, 2026-11-30)
-- ===================================================
-- Read from the progress tables, never the saved stores. The board figures
-- are the school's own track (its pass); signs and the NTSA test come from
-- the learner's own track, as the learner was told before paying. A school
-- never sees another school's track, which pass the learner is using, or
-- the learner's payments. The owner sees every branch, an admin only their
-- branches, DriveRush staff everything (read-only, in the console).

-- Every enrolled student of a school (they paid it; the pass may have
-- ended), with the figures the lists show. No guard: the callable functions
-- below check the caller first and filter by branch.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_student_progress, private.school_roster, private.school_class_overview, private.school_student_detail,
--          private.school_theory_overview, private.school_theory_lesson
create or replace function private.school_progress_rows(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_now timestamptz default now(),
  -- current, past or all (private.link_is_current): the lists read current.
  p_when text default 'all',
  -- One student only (their page), without reading the rest.
  p_link_id uuid default null
)
returns table (
  link_id uuid,
  branch_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  joined_at timestamptz,
  track_id uuid,
  own_track_id uuid,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  next_level_id text,
  next_level_title text,
  stuck_level_id text,
  stuck_level_title text,
  stuck_since timestamptz,
  signs_mastered integer,
  streak_days integer,
  best_streak integer,
  practice_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  attempts integer,
  mock_count integer,
  mock_best_clean integer,
  mock_best_total integer,
  ready boolean,
  test_date date,
  test_result text,
  source public.enrolment_source,
  added_by_name text,
  theory_done integer,
  theory_total integer,
  theory_score integer,
  skills_strong integer,
  skills_total integer,
  road_tests_passed integer,
  road_tests_total integer,
  school_enrolled_at timestamptz,
  school_enrolled_by_name text,
  branch_choice public.branch_choice
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.branch_id, l.user_id, l.email, p.full_name, l.starts_at, t.id, own.id,
         private.track_pass_ends_at(t.id),
         coalesce(private.track_running(t.id), false),
         coalesce(s.levels_done, 0),
         coalesce(s.levels_total, (select count(*)::integer from public.catalog_levels
                                    where course_id = 'board' and retired_at is null and kind <> 'mock')),
         coalesce(s.readiness, 0)::integer,
         s.next_level_id, nl.title,
         s.stuck_level_id, sl.title, s.stuck_since,
         coalesce(os.signs_mastered, 0),
         coalesce(private.live_streak(s.streak_days, s.streak_last_day, p_now), 0),
         coalesce(s.best_streak, 0),
         coalesce(s.practice_days, 0),
         s.last_active_at,
         coalesce(s.total_seconds, 0),
         coalesce(s.attempts, 0),
         coalesce(s.mock_count, 0),
         s.mock_best_clean::integer, s.mock_best_total::integer,
         coalesce(s.readiness, 0) >= (select ready_readiness from private.progress_limits()),
         os.test_date, os.test_result,
         l.source,
         -- Who enrolled them (owner, 2026-11-30): a school's own person, by
         -- name or email; nobody for a learner who came on their own.
         case when l.added_by is not null
              then coalesce(nullif(btrim(ap.full_name), ''), au.email::text) end,
         -- Theory, from the own track (as signs).
         coalesce(os.theory_done, 0),
         coalesce(os.theory_total, (select count(*)::integer from public.catalog_levels
                                     where course_id = 'theory' and kind = 'lesson' and retired_at is null)),
         os.theory_score::integer,
         coalesce(os.skills_strong, 0),
         coalesce(os.skills_total, (select count(*)::integer from public.catalog_skills where retired_at is null)),
         coalesce(os.road_tests_passed, 0),
         coalesce(os.road_tests_total, (select count(*)::integer from public.catalog_levels
                                         where kind = 'road_test' and retired_at is null)),
         -- A learner who joined by themselves, since enrolled by the school
         -- as its own (owner, 2026-12-05), and by whom.
         l.school_enrolled_at,
         case when l.school_enrolled_by is not null
              then coalesce(nullif(btrim(ep.full_name), ''), eu.email::text) end,
         -- A self-joined learner's branch: picked or assigned (owner,
         -- 2026-12-05).
         l.branch_choice
    from public.school_student_links as l
    left join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
    left join public.learner_tracks as own on own.user_id = l.user_id and own.school_id is null
    left join public.learner_track_summary as s on s.track_id = t.id
    left join public.learner_track_summary as os on os.track_id = own.id
    left join public.catalog_levels as nl on nl.id = s.next_level_id
    left join public.catalog_levels as sl on sl.id = s.stuck_level_id
    left join public.profiles as p on p.id = l.user_id
    left join public.profiles as ap on ap.id = l.added_by
    left join auth.users as au on au.id = l.added_by
    left join public.profiles as ep on ep.id = l.school_enrolled_by
    left join auth.users as eu on eu.id = l.school_enrolled_by
   where l.school_id = p_school_id
     and l.status = 'active'
     and (p_branch_id is null or l.branch_id = p_branch_id)
     and (p_link_id is null or l.id = p_link_id)
     -- Spelled out (not a call) so the planner uses the partial index
     -- school_student_links_current_active_idx; the same rule as
     -- private.link_is_current for an active link.
     and case coalesce(p_when, 'all')
           when 'current' then l.pass_ends_at > p_now - private.past_after()
           when 'past' then l.pass_ends_at <= p_now - private.past_after()
           else true
         end;
$$;

-- A learner's theory in full (their own track): each chapter's lessons
-- (finished or not, the lesson's score, when, its goes and their scores),
-- and their weakest skills.
-- Used inside the student and learner pages.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.track_detail, private.school_student_detail
create or replace function private.theory_detail(p_own_track_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with lessons as (
    select l.unit_id, l.position, jsonb_build_object(
             'id', l.id, 'title', l.title,
             'status', case when lp.status = 'completed' then 'done'
                            when lp.status is not null or exists (
                              select 1 from public.learner_block_progress as bp
                               where bp.track_id = p_own_track_id and bp.level_id = l.id) then 'started'
                            else 'todo' end,
             'done_at', lp.first_completed_at,
             'score', (select case when sum(b.weight) > 0 then round(sum(b.weight * case
                                when bp.best_hash = b.content_hash then bp.best_score else 0 end)
                                / sum(b.weight)) end
                         from public.catalog_blocks as b
                         left join public.learner_block_progress as bp
                           on bp.track_id = p_own_track_id and bp.level_id = b.level_id and bp.block_id = b.id
                        where b.level_id = l.id and b.scored and b.retired_at is null),
             -- Its goes (owner, 2026-12-03): begun, finished, and the
             -- finished ones' best, mean and first scores.
             'attempts', coalesce(x.attempts, 0),
             'finished_attempts', coalesce(x.finished_attempts, 0),
             'best_score', x.best_score,
             'average_score', x.average_score,
             'first_score', x.first_score
           ) as lesson
      from public.catalog_levels as l
      left join public.learner_level_progress as lp on lp.track_id = p_own_track_id and lp.level_id = l.id
      left join public.learner_lesson_progress as x on x.track_id = p_own_track_id and x.level_id = l.id
     where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null
  )
  select jsonb_build_object(
    'chapters', coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'title', u.title,
               'lessons', (select jsonb_agg(x.lesson order by x.position) from lessons as x where x.unit_id = u.id),
               -- The chapter's road test: passed (and when), or not yet.
               'road_test', (select jsonb_build_object(
                                'passed', lp.status = 'completed', 'passed_at', lp.first_completed_at)
                               from public.catalog_levels as rt
                               left join public.learner_level_progress as lp
                                 on lp.track_id = p_own_track_id and lp.level_id = rt.id
                              where rt.unit_id = u.id and rt.kind = 'road_test' and rt.retired_at is null
                              limit 1))
             order by u.position)
        from public.catalog_units as u
       where u.course_id = 'theory' and u.retired_at is null
         and exists (select 1 from lessons as x where x.unit_id = u.id)), '[]'::jsonb),
    'weak_skills', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.skill_id, 'title', c.title, 'box', k.box,
                                          'answers', k.answers, 'right_first', k.right_first)
             order by k.box, k.right_first::numeric / greatest(k.answers, 1), c.title)
        from (select * from public.learner_skill_progress
               where user_id = (select user_id from public.learner_tracks where id = p_own_track_id)
                 and answers > 0 and box < 2
               order by box, right_first::numeric / greatest(answers, 1) limit 5) as k
        join public.catalog_skills as c on c.id = k.skill_id), '[]'::jsonb)
  );
$$;

-- One track in full, for a student's page (the school's) or a learner's
-- (the console): levels by unit, the weakest tasks, mistakes by road rule,
-- mock tests, signs by category, and twelve weeks of practice. Levels done
-- before `p_joined_at` (or with no date: copied at joining) say so.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_student_detail, the console's learner page
create or replace function private.track_detail(p_track_id uuid, p_own_track_id uuid, p_joined_at timestamptz default null, p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with lv as (
    select l.unit_id, l.position, jsonb_build_object(
             'id', l.id, 'n', l.n, 'kind', l.kind, 'title', l.title,
             'status', case
               when l.kind = 'drive' and coalesce(t.best_stars, 0) > 0 then 'done'
               when l.kind <> 'drive' and lp.status = 'completed' then 'done'
               when lp.status is not null or coalesce(t.attempts, 0) > 0 then 'started'
               else 'todo' end,
             'stars', t.best_stars, 'score', t.best_score, 'attempts', coalesce(t.attempts, 0),
             'seconds', coalesce(lp.seconds, 0),
             'done_at', coalesce(lp.first_completed_at, t.first_passed_at),
             'before_joining', (lp.status = 'completed' or coalesce(t.best_stars, 0) > 0)
                               and (coalesce(lp.first_completed_at, t.first_passed_at) is null
                                    or coalesce(lp.first_completed_at, t.first_passed_at) < p_joined_at),
             'updated', lp.completed_revision is not null and lp.completed_revision < l.revision
           ) as level
      from public.catalog_levels as l
      left join public.learner_level_progress as lp on lp.track_id = p_track_id and lp.level_id = l.id
      left join public.learner_task_progress as t on t.track_id = p_track_id and t.challenge_id = l.challenge_id
     where l.course_id = 'board' and l.retired_at is null and l.kind <> 'mock'
  ),
  days as (
    select d.day, sum(d.board_seconds + d.sign_seconds + d.theory_seconds)::integer as seconds
      from public.learner_daily_activity as d
     where d.day >= private.nairobi_day(p_now) - 83
       and (d.track_id = p_track_id
            or (d.track_id = p_own_track_id and p_track_id <> p_own_track_id
                and (d.sign_seconds > 0 or d.signs_graded > 0 or d.theory_seconds > 0)))
     group by d.day
  )
  select jsonb_build_object(
    'units', coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'title', u.title,
               'levels', (select jsonb_agg(lv.level order by lv.position) from lv where lv.unit_id = u.id))
             order by u.position)
        from public.catalog_units as u
       where u.course_id = 'board' and u.retired_at is null
         and exists (select 1 from lv where lv.unit_id = u.id)), '[]'::jsonb),
    'weakest', coalesce((
      select jsonb_agg(x order by (x ->> 'fails')::integer desc, (x ->> 'stars')::integer)
        from (select jsonb_build_object('challenge_id', t.challenge_id, 'title', c.title,
                       'attempts', t.attempts, 'passes', t.passes, 'stars', t.best_stars,
                       'fails', t.attempts - t.passes, 'fails_since_pass', t.fails_since_pass) as x
                from public.learner_task_progress as t
                join public.catalog_challenges as c on c.id = t.challenge_id
               where t.track_id = p_track_id and t.attempts > t.passes
               order by t.attempts - t.passes desc, t.best_stars limit 5) as w), '[]'::jsonb),
    'faults', coalesce((
      select jsonb_agg(jsonb_build_object('rule', rule, 'count', n, 'serious', serious) order by n desc, rule)
        from (select rule, sum(count)::integer as n, sum(serious_count)::integer as serious
                from public.learner_rule_faults where track_id = p_track_id
               group by rule order by n desc, rule limit 8) as f), '[]'::jsonb),
    'mocks', coalesce((
      select jsonb_agg(jsonb_build_object('at', occurred_at, 'clean', clean, 'total', total, 'passed', passed)
                       order by occurred_at desc)
        from (select * from public.learner_mock_results where track_id = p_track_id
               order by occurred_at desc limit 10) as m), '[]'::jsonb),
    'signs', coalesce((
      select jsonb_agg(jsonb_build_object('category', category, 'total', total, 'mastered', mastered)
                       order by category)
        from (select c.category, count(*)::integer as total,
                     count(*) filter (where sp.mastered)::integer as mastered
                from public.catalog_signs as c
                left join public.learner_sign_progress as sp
                  on sp.sign_code = c.code
                 and sp.user_id = (select user_id from public.learner_tracks where id = p_track_id)
               where c.retired_at is null
               group by c.category) as g), '[]'::jsonb),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'minutes', round(seconds / 60.0)) order by day)
                        from days), '[]'::jsonb),
    'theory', private.theory_detail(p_own_track_id)
  );
$$;

-- The enrolled students the caller may see, with their figures: the
-- dashboard frame's list (every student, no paging).
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; every branch of the school)
-- Callers: school dashboard (session)
create or replace function private.school_student_progress(p_school_id uuid, p_branch_id uuid default null, p_when text default 'current')
returns table (
  link_id uuid,
  branch_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  starts_at timestamptz,
  track_id uuid,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  signs_mastered integer,
  streak_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  stuck boolean,
  ready boolean,
  test_date date,
  test_result text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select r.link_id, r.branch_id, r.user_id, r.email, r.full_name, r.joined_at, r.track_id,
         r.pass_ends_at, r.pass_running, r.levels_done, r.levels_total, r.readiness,
         r.signs_mastered, r.streak_days, r.last_active_at, r.total_seconds,
         r.stuck_level_id is not null and r.pass_running, r.ready, r.test_date, r.test_result
    from private.school_progress_rows(p_school_id, p_branch_id, now(), p_when) as r
   order by r.joined_at desc nulls last, r.link_id;
end;
$$;

-- One page of a school's students, searched, filtered and sorted, with the
-- total that matched.
--   p_filter: all, inactive (no practice for a week), stuck, ready,
--             ending (pass ends within a week), ended, self_joined (came
--             on their own with the school's code), invited (an owner or
--             admin added them, alone or with a class)
--   p_sort:   recent (last practised), readiness, name, time
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's Students page, its CSV download, the console's school Students tab (session)
create or replace function private.school_roster(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_search text default null,
  p_filter text default 'all',
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0,
  -- current (the default), past or all: private.link_is_current.
  p_when text default 'current'
)
returns table (
  link_id uuid,
  branch_id uuid,
  email extensions.citext,
  full_name text,
  joined_at timestamptz,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  next_level_title text,
  stuck_level_title text,
  signs_mastered integer,
  streak_days integer,
  practice_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  mock_best_clean integer,
  mock_best_total integer,
  ready boolean,
  test_date date,
  test_result text,
  source public.enrolment_source,
  added_by_name text,
  school_enrolled_at timestamptz,
  branch_choice public.branch_choice,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_now timestamptz := now();
  v_inactive interval := make_interval(days => (select inactive_days from private.progress_limits()));
  v_pattern text;
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_filter, 'all') not in ('all', 'inactive', 'stuck', 'ready', 'ending', 'ended', 'self_joined', 'invited')
     or coalesce(p_sort, 'recent') not in ('recent', 'readiness', 'name', 'time')
     or coalesce(p_when, 'current') not in ('current', 'past', 'all') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  -- Searched as text: % and _ in a name or address are themselves.
  v_pattern := case when nullif(btrim(p_search), '') is null then null
                    else '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;

  return query
  with rows as (
    select r.* from private.school_progress_rows(p_school_id, p_branch_id, v_now, coalesce(p_when, 'current')) as r
     where (v_pattern is null or r.email::text ilike v_pattern or coalesce(r.full_name, '') ilike v_pattern)
       and case coalesce(p_filter, 'all')
             when 'all' then true
             when 'inactive' then r.pass_running and (r.last_active_at is null or r.last_active_at < v_now - v_inactive)
             when 'stuck' then r.pass_running and r.stuck_level_id is not null
             when 'ready' then r.ready
             when 'ending' then r.pass_running and r.pass_ends_at < v_now + interval '7 days'
             when 'ended' then not r.pass_running
             when 'self_joined' then r.source = 'school_code'
             when 'invited' then r.source <> 'school_code'
           end
  )
  select r.link_id, r.branch_id, r.email, r.full_name, r.joined_at, r.pass_ends_at, r.pass_running,
         r.levels_done, r.levels_total, r.readiness, r.next_level_title, r.stuck_level_title,
         r.signs_mastered, r.streak_days, r.practice_days, r.last_active_at, r.total_seconds,
         r.mock_best_clean, r.mock_best_total, r.ready, r.test_date, r.test_result,
         r.source, r.added_by_name, r.school_enrolled_at, r.branch_choice,
         count(*) over ()
    from rows as r
   order by
     case when coalesce(p_sort, 'recent') = 'recent' then r.last_active_at end desc nulls last,
     case when p_sort = 'readiness' then r.readiness end desc,
     case when p_sort = 'time' then r.total_seconds end desc,
     case when p_sort = 'name' then lower(coalesce(r.full_name, r.email::text)) end,
     r.joined_at desc nulls last, r.link_id
   -- Up to the API's max_rows: the CSV reads a big school in pages of it.
   limit least(greatest(coalesce(p_limit, 25), 1), 1000)
   offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- One student's page: who, their pass with this school, the figures and the
-- track in full. Anything outside the caller's branches, or not enrolled,
-- is not_found (never "forbidden": nothing is told about other schools).
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; the link must be in a branch the caller sees)
-- Callers: the school's student page, the console's school Students tab (session)
create or replace function private.school_student_detail(p_school_id uuid, p_link_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_row record;
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select r.*, b.name as branch_name into v_row
    from private.school_progress_rows(p_school_id, p_link_id => p_link_id) as r
    join public.school_branches as b on b.id = r.branch_id;
  if v_row.link_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'student', jsonb_build_object(
      'link_id', v_row.link_id, 'email', v_row.email, 'full_name', v_row.full_name,
      -- Their username, however private (owner, 2026-12-04: a school sees
      -- who its students are).
      'username', (select p.username::text from public.profiles as p where p.id = v_row.user_id),
      'branch_id', v_row.branch_id, 'branch_name', v_row.branch_name,
      'joined_at', v_row.joined_at, 'pass_ends_at', v_row.pass_ends_at,
      'pass_running', v_row.pass_running,
      'source', v_row.source, 'added_by_name', v_row.added_by_name,
      'school_enrolled_at', v_row.school_enrolled_at,
      'school_enrolled_by_name', v_row.school_enrolled_by_name,
      'branch_choice', v_row.branch_choice),
    'summary', jsonb_build_object(
      'levels_done', v_row.levels_done, 'levels_total', v_row.levels_total,
      'readiness', v_row.readiness, 'ready', v_row.ready,
      'next_level_title', v_row.next_level_title,
      'stuck_level_title', case when v_row.pass_running then v_row.stuck_level_title end,
      'stuck_since', case when v_row.pass_running then v_row.stuck_since end,
      'signs_mastered', v_row.signs_mastered, 'streak_days', v_row.streak_days,
      'best_streak', v_row.best_streak, 'practice_days', v_row.practice_days,
      'last_active_at', v_row.last_active_at, 'total_seconds', v_row.total_seconds,
      'attempts', v_row.attempts, 'mock_count', v_row.mock_count,
      'mock_best_clean', v_row.mock_best_clean, 'mock_best_total', v_row.mock_best_total,
      'test_date', v_row.test_date, 'test_result', v_row.test_result,
      'theory_done', v_row.theory_done, 'theory_total', v_row.theory_total,
      'theory_score', v_row.theory_score, 'skills_strong', v_row.skills_strong,
      'skills_total', v_row.skills_total, 'road_tests_passed', v_row.road_tests_passed,
      'road_tests_total', v_row.road_tests_total)
  ) || case when v_row.track_id is null
            then jsonb_build_object('units', '[]'::jsonb, 'weakest', '[]'::jsonb, 'faults', '[]'::jsonb,
                                    'mocks', '[]'::jsonb, 'signs', '[]'::jsonb, 'days', '[]'::jsonb,
                                    'theory', private.theory_detail(v_row.own_track_id))
            else private.track_detail(v_row.track_id, v_row.own_track_id, v_row.joined_at) end;
end;
$$;

-- The class at a glance for the overview: this week against last, branch
-- by branch, where students are stuck, the commonest mistakes, minutes a
-- week for eight weeks, and up to 20 students who need attention.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's overview, the console's school page (session)
create or replace function private.school_class_overview(p_school_id uuid, p_branch_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_now timestamptz := now();
  v_today date := private.nairobi_day(now());
  v_inactive interval := make_interval(days => (select inactive_days from private.progress_limits()));
  v_result jsonb;
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with rows as (
    select r.* from private.school_progress_rows(p_school_id, p_branch_id, v_now, 'current') as r
  ),
  live as (select * from rows where pass_running),
  week as (
    select d.track_id, d.day, d.board_seconds + d.sign_seconds as seconds
      from public.learner_daily_activity as d
     where d.track_id in (select track_id from rows where track_id is not null)
       and d.day > v_today - 56
  )
  select jsonb_build_object(
    'enrolled', (select count(*) from live),
    'ended', (select count(*) from rows where not pass_running),
    'practised_week', (select count(distinct track_id) from week where day > v_today - 7),
    'practised_last_week', (select count(distinct track_id) from week where day > v_today - 14 and day <= v_today - 7),
    'minutes_week', (select coalesce(round(sum(seconds) / 60.0), 0) from week where day > v_today - 7),
    'minutes_last_week', (select coalesce(round(sum(seconds) / 60.0), 0) from week where day > v_today - 14 and day <= v_today - 7),
    'avg_readiness', (select coalesce(round(avg(readiness)), 0) from live),
    'ready', (select count(*) from live where ready),
    'stuck', (select count(*) from live where stuck_level_id is not null),
    'inactive', (select count(*) from live where last_active_at is null or last_active_at < v_now - v_inactive),
    'ending', (select count(*) from live where pass_ends_at < v_now + interval '7 days'),
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object('branch_id', b.id, 'name', b.name,
               'students', x.students, 'avg_readiness', x.avg_readiness, 'practised_week', x.practised)
             order by b.name)
        from (select r.branch_id, count(*) as students, round(avg(r.readiness)) as avg_readiness,
                     count(*) filter (where r.last_active_at >= v_now - interval '7 days') as practised
                from live as r group by r.branch_id) as x
        join public.school_branches as b on b.id = x.branch_id), '[]'::jsonb),
    'stuck_levels', coalesce((
      select jsonb_agg(jsonb_build_object('title', title, 'count', n) order by n desc, title)
        from (select stuck_level_title as title, count(*) as n from live
               where stuck_level_id is not null group by stuck_level_title
               order by n desc, title limit 5) as s), '[]'::jsonb),
    'mistakes', coalesce((
      select jsonb_agg(jsonb_build_object('rule', rule, 'count', n, 'students', students) order by n desc, rule)
        from (select f.rule, sum(f.count)::integer as n, count(distinct f.track_id) as students
                from public.learner_rule_faults as f
               where f.track_id in (select track_id from live where track_id is not null)
               group by f.rule order by n desc, f.rule limit 6) as m), '[]'::jsonb),
    'weeks', (
      select jsonb_agg(jsonb_build_object('week', v_today - 7 * (7 - w) - 6,
               'minutes', coalesce((select round(sum(seconds) / 60.0) from week
                                     where day > v_today - 7 * (8 - w) and day <= v_today - 7 * (7 - w)), 0),
               'learners', (select count(distinct track_id) from week
                             where day > v_today - 7 * (8 - w) and day <= v_today - 7 * (7 - w)))
             order by w)
        from generate_series(0, 7) as w),
    'alerts', coalesce((
      select jsonb_agg(a order by (a ->> 'rank')::integer, a ->> 'at' desc nulls last)
        from (select jsonb_build_object('rank', rank, 'kind', kind, 'link_id', link_id,
                       'name', coalesce(full_name, email::text), 'detail', detail, 'at', at) as a
                from (
                  select 1 as rank, 'stuck' as kind, link_id, full_name, email,
                         stuck_level_title as detail, stuck_since as at
                    from live where stuck_level_id is not null
                  union all
                  select 2, 'inactive', link_id, full_name, email, null, last_active_at
                    from live where last_active_at is null or last_active_at < v_now - v_inactive
                  union all
                  select 3, 'ending', link_id, full_name, email, null, pass_ends_at
                    from live where pass_ends_at < v_now + interval '7 days'
                  union all
                  select 4, 'ready', link_id, full_name, email, null, null
                    from live where ready and (test_date is null or test_date >= v_today)
                ) as all_alerts
               order by rank, at desc nulls last
               limit 20) as x), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- Theory across the class (owner, 2026-12-03): for each lesson of the
-- course, in course order, how many current students began and finished
-- it, their mean best score (the lesson's goes; for a lesson finished
-- before phones sent goes, its block-best score), how many goes finishing
-- took, their mean first score, and the lesson's hardest blocks (up to 3
-- scored blocks with the lowest mean first score, answered by 2 or more).
-- Theory is the learner's own track, as on the student's page.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's theory page, the console's school page (session)
create or replace function private.school_theory_overview(p_school_id uuid, p_branch_id uuid default null)
returns table (
  level_id text,
  title text,
  unit_id text,
  unit_title text,
  learners_started integer,
  learners_finished integer,
  avg_best_score integer,
  avg_attempts numeric,
  avg_first_score integer,
  hardest jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with students as (
    select distinct r.own_track_id as track_id
      from private.school_progress_rows(p_school_id, p_branch_id, now(), 'current') as r
     where r.own_track_id is not null
  ),
  lessons as (
    select l.id, l.title, l.unit_id, u.title as unit_title, u.position as unit_position, l.position
      from public.catalog_levels as l
      join public.catalog_units as u on u.id = l.unit_id
     where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null
  ),
  -- A lesson is begun once opened, a block answered or a go sent.
  begun as (
    select lp.track_id, lp.level_id
      from public.learner_level_progress as lp
     where lp.track_id in (select s.track_id from students as s)
       and lp.level_id in (select x.id from lessons as x)
    union
    select bp.track_id, bp.level_id
      from public.learner_block_progress as bp
     where bp.track_id in (select s.track_id from students as s)
    union
    select a.track_id, a.level_id
      from public.learner_lesson_attempts as a
     where a.track_id in (select s.track_id from students as s)
  ),
  per as (
    select x.level_id,
           (count(*) filter (where x.is_completed))::integer as finished,
           round(avg(coalesce(x.best_score, x.score)) filter (where x.is_completed))::integer as best,
           round(avg(x.attempts) filter (where x.is_completed and x.attempts > 0), 1) as tries,
           round(avg(x.first_score) filter (where x.first_score is not null))::integer as first
      from public.learner_lesson_progress as x
     where x.track_id in (select s.track_id from students as s)
     group by x.level_id
  ),
  blocks as (
    select b.level_id, b.id, round(avg(bp.first_score))::integer as first, count(*)::integer as answers,
           row_number() over (partition by b.level_id order by avg(bp.first_score), b.position) as n
      from public.catalog_blocks as b
      join public.learner_block_progress as bp on bp.level_id = b.level_id and bp.block_id = b.id
     where b.scored and b.retired_at is null and bp.first_score is not null
       and bp.track_id in (select s.track_id from students as s)
     group by b.level_id, b.id, b.position
    having count(*) >= 2
  )
  select x.id, x.title, x.unit_id, x.unit_title,
         (select count(*)::integer from begun where begun.level_id = x.id),
         coalesce(per.finished, 0),
         per.best, per.tries, per.first,
         coalesce((select jsonb_agg(jsonb_build_object('block_id', b.id, 'avg_first_score', b.first,
                                                       'answers', b.answers) order by b.n)
                     from blocks as b where b.level_id = x.id and b.n <= 3), '[]'::jsonb)
    from lessons as x
    left join per on per.level_id = x.id
   order by x.unit_position, x.position;
end;
$$;

-- One theory lesson across the class: each of its scored blocks, in order,
-- with how many current students answered it, their mean first and best
-- scores, their mean tries an answer, and how many were shown the answer
-- at least once. A level that is not a theory lesson has no rows.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's theory page, the console's school page (session)
create or replace function private.school_theory_lesson(p_school_id uuid, p_level_id text, p_branch_id uuid default null)
returns table (
  block_id text,
  "position" integer,
  learners_answered integer,
  avg_first_score integer,
  avg_best_score integer,
  avg_tries numeric,
  revealed_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with students as (
    select distinct r.own_track_id as track_id
      from private.school_progress_rows(p_school_id, p_branch_id, now(), 'current') as r
     where r.own_track_id is not null
  )
  select b.id, b.position::integer,
         count(bp.track_id)::integer,
         round(avg(bp.first_score))::integer,
         round(avg(bp.best_score))::integer,
         round(avg(bp.tries::numeric / bp.answers), 1),
         (count(*) filter (where bp.revealed > 0))::integer
    from public.catalog_blocks as b
    join public.catalog_levels as l on l.id = b.level_id
    left join public.learner_block_progress as bp
      on bp.level_id = b.level_id and bp.block_id = b.id and bp.answers > 0
     and bp.track_id in (select s.track_id from students as s)
   where b.level_id = p_level_id and b.scored and b.retired_at is null
     and l.course_id = 'theory' and l.kind = 'lesson'
   group by b.id, b.position
   order by b.position;
end;
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and filters by branch)
-- Callers: school dashboard (session)
create or replace function public.school_student_progress(p_school_id uuid, p_branch_id uuid default null, p_when text default 'current')
returns table (
  link_id uuid,
  branch_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  starts_at timestamptz,
  track_id uuid,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  signs_mastered integer,
  streak_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  stuck boolean,
  ready boolean,
  test_date date,
  test_result text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_student_progress(p_school_id, p_branch_id, p_when);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and filters by branch)
-- Callers: the school's Students page and CSV, the console's school Students tab (session)
create or replace function public.school_roster(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_search text default null,
  p_filter text default 'all',
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0,
  p_when text default 'current'
)
returns table (
  link_id uuid,
  branch_id uuid,
  email extensions.citext,
  full_name text,
  joined_at timestamptz,
  pass_ends_at timestamptz,
  pass_running boolean,
  levels_done integer,
  levels_total integer,
  readiness integer,
  next_level_title text,
  stuck_level_title text,
  signs_mastered integer,
  streak_days integer,
  practice_days integer,
  last_active_at timestamptz,
  total_seconds integer,
  mock_best_clean integer,
  mock_best_total integer,
  ready boolean,
  test_date date,
  test_result text,
  source public.enrolment_source,
  added_by_name text,
  school_enrolled_at timestamptz,
  branch_choice public.branch_choice,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_roster(p_school_id, p_branch_id, p_search, p_filter, p_sort, p_limit, p_offset, p_when);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and branch)
-- Callers: the school's student page, the console (session)
create or replace function public.school_student_detail(p_school_id uuid, p_link_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.school_student_detail(p_school_id, p_link_id);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and filters by branch)
-- Callers: the school's overview, the console (session)
create or replace function public.school_class_overview(p_school_id uuid, p_branch_id uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.school_class_overview(p_school_id, p_branch_id);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership and filters by branch)
-- Callers: the school's theory page, the console's school page (session)
create or replace function public.school_theory_overview(p_school_id uuid, p_branch_id uuid default null)
returns table (
  level_id text,
  title text,
  unit_id text,
  unit_title text,
  learners_started integer,
  learners_finished integer,
  avg_best_score integer,
  avg_attempts numeric,
  avg_first_score integer,
  hardest jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_theory_overview(p_school_id, p_branch_id);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership and filters by branch)
-- Callers: the school's theory page, the console's school page (session)
create or replace function public.school_theory_lesson(p_school_id uuid, p_level_id text, p_branch_id uuid default null)
returns table (
  block_id text,
  "position" integer,
  learners_answered integer,
  avg_first_score integer,
  avg_best_score integer,
  avg_tries numeric,
  revealed_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_theory_lesson(p_school_id, p_level_id, p_branch_id);
$$;

revoke all on function private.school_progress_rows(uuid, uuid, timestamptz, text, uuid) from public;
revoke all on function private.track_detail(uuid, uuid, timestamptz, timestamptz) from public;
revoke all on function private.theory_detail(uuid) from public;
revoke all on function private.school_student_progress(uuid, uuid, text) from public;
revoke all on function private.school_roster(uuid, uuid, text, text, text, integer, integer, text) from public;
revoke all on function private.school_student_detail(uuid, uuid) from public;
revoke all on function private.school_class_overview(uuid, uuid) from public;
revoke all on function public.school_student_progress(uuid, uuid, text) from public;
revoke all on function public.school_roster(uuid, uuid, text, text, text, integer, integer, text) from public;
revoke all on function public.school_student_detail(uuid, uuid) from public;
revoke all on function public.school_class_overview(uuid, uuid) from public;
revoke all on function private.school_theory_overview(uuid, uuid) from public;
revoke all on function private.school_theory_lesson(uuid, text, uuid) from public;
revoke all on function public.school_theory_overview(uuid, uuid) from public;
revoke all on function public.school_theory_lesson(uuid, text, uuid) from public;
grant execute on function private.school_progress_rows(uuid, uuid, timestamptz, text, uuid) to service_role;
grant execute on function private.track_detail(uuid, uuid, timestamptz, timestamptz) to service_role;
grant execute on function private.theory_detail(uuid) to service_role;
grant execute on function private.school_theory_overview(uuid, uuid) to service_role;
grant execute on function private.school_theory_lesson(uuid, text, uuid) to service_role;
grant execute on function public.school_theory_overview(uuid, uuid) to service_role;
grant execute on function public.school_theory_lesson(uuid, text, uuid) to service_role;

comment on function private.school_progress_rows(uuid, uuid, timestamptz, text, uuid) is
  'Every enrolled student of a school with their figures (no guard; callers check).';
comment on function private.theory_detail(uuid) is
  'A learner''s theory: each chapter''s lessons (finished, score, when) and their weakest skills.';
comment on function private.track_detail(uuid, uuid, timestamptz, timestamptz) is
  'One track in full: levels by unit, weakest tasks, mistakes by rule, mocks, signs by category, 12 weeks of practice.';
comment on function private.school_student_progress(uuid, uuid, text) is
  'The enrolled students the caller may see, with their figures (guarded; rows by branch).';
comment on function private.school_roster(uuid, uuid, text, text, text, integer, integer, text) is
  'A page of a school''s students, searched, filtered and sorted (guarded; rows by branch).';
comment on function private.school_student_detail(uuid, uuid) is
  'One student''s track in full (guarded; not_found outside the caller''s branches).';
comment on function private.school_class_overview(uuid, uuid) is
  'The class at a glance (guarded; rows by branch).';
comment on function public.school_student_progress(uuid, uuid, text) is
  'The enrolled students the caller may see, with their progress figures.';
comment on function public.school_roster(uuid, uuid, text, text, text, integer, integer, text) is
  'A page of a school''s students: searched, filtered (inactive, stuck, ready, ending, ended), sorted, with the total.';
comment on function public.school_student_detail(uuid, uuid) is
  'One student''s progress on the school''s track, in full; not_found outside the caller''s branches.';
comment on function public.school_class_overview(uuid, uuid) is
  'The class at a glance: this week against last, branches, stuck levels, mistakes, weekly minutes, alerts.';
comment on function private.school_theory_overview(uuid, uuid) is
  'Theory across the class, lesson by lesson: begun, finished, mean best and first scores, goes to finish, hardest blocks (guarded; rows by branch).';
comment on function private.school_theory_lesson(uuid, text, uuid) is
  'One theory lesson across the class, block by block: answered, mean first and best scores, tries, answers shown (guarded; rows by branch).';
comment on function public.school_theory_overview(uuid, uuid) is
  'Theory across the class, lesson by lesson: begun, finished, mean best and first scores, goes to finish, hardest blocks.';
comment on function public.school_theory_lesson(uuid, text, uuid) is
  'One theory lesson across the class, block by block: answered, mean first and best scores, tries, answers shown.';

-- ── supabase/schemas/progress/functions/admin_progress.sql
-- ===================================================
-- FUNCTIONS: what DriveRush staff see of learning (owner, 2026-11-30)
-- ===================================================
-- Every learner named (with or without a school), one learner in full, and
-- the numbers DriveRush, schools and investors ask about: who is active,
-- growth, the course funnel, outcomes, retention, school by school. Staff
-- only (`private.is_staff`: a password or Google session), read-only.

-- One track's figures, as the student and learner pages show them.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.admin_learner_detail
create or replace function private.track_figures(p_track_id uuid, p_own_track_id uuid, p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'levels_done', coalesce(s.levels_done, 0),
    'levels_total', coalesce(s.levels_total, (select count(*) from public.catalog_levels
                                               where course_id = 'board' and retired_at is null and kind <> 'mock')),
    'readiness', coalesce(s.readiness, 0),
    'ready', coalesce(s.readiness, 0) >= (select ready_readiness from private.progress_limits()),
    'next_level_title', (select title from public.catalog_levels where id = s.next_level_id),
    'stuck_level_title', (select title from public.catalog_levels where id = s.stuck_level_id),
    'stuck_since', s.stuck_since,
    'signs_mastered', coalesce(os.signs_mastered, 0),
    'streak_days', coalesce(private.live_streak(s.streak_days, s.streak_last_day, p_now), 0),
    'best_streak', coalesce(s.best_streak, 0),
    'practice_days', coalesce(s.practice_days, 0),
    'last_active_at', s.last_active_at,
    'total_seconds', coalesce(s.total_seconds, 0),
    'attempts', coalesce(s.attempts, 0),
    'mock_count', coalesce(s.mock_count, 0),
    'mock_best_clean', s.mock_best_clean,
    'mock_best_total', s.mock_best_total,
    'test_date', os.test_date,
    'test_result', os.test_result,
    'theory_done', coalesce(os.theory_done, 0),
    'theory_total', coalesce(os.theory_total, (select count(*) from public.catalog_levels
                                                where course_id = 'theory' and kind = 'lesson' and retired_at is null)),
    'theory_score', os.theory_score,
    'skills_strong', coalesce(os.skills_strong, 0),
    'skills_total', coalesce(os.skills_total, (select count(*) from public.catalog_skills where retired_at is null)),
    'road_tests_passed', coalesce(os.road_tests_passed, 0),
    'road_tests_total', coalesce(os.road_tests_total, (select count(*) from public.catalog_levels
                                                        where kind = 'road_test' and retired_at is null))
  )
  from (select 1) as one
  left join public.learner_track_summary as s on s.track_id = p_track_id
  left join public.learner_track_summary as os on os.track_id = p_own_track_id;
$$;

-- A page of learners: searched by name or email, filtered by school (one,
-- any, none), activity and paying, sorted, with the total.
--   p_scope:    any, school (enrolled somewhere), none (no school)
--   p_activity: any, active (practised this week), inactive, never
--   p_paid:     any, yes (a pass runs), no
--   p_sort:     recent, joined, readiness, time, name
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (private.is_staff)
-- Callers: the console's Learners page (session)
create or replace function private.admin_list_learners(
  p_search text default null,
  p_school uuid default null,
  p_scope text default 'any',
  p_activity text default 'any',
  p_paid text default 'any',
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  email text,
  full_name text,
  joined_at timestamptz,
  last_active_at timestamptz,
  readiness integer,
  levels_done integer,
  levels_total integer,
  total_seconds integer,
  streak_days integer,
  signs_mastered integer,
  schools text[],
  paying boolean,
  ready boolean,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_pattern text;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_scope, 'any') not in ('any', 'school', 'none')
     or coalesce(p_activity, 'any') not in ('any', 'active', 'inactive', 'never')
     or coalesce(p_paid, 'any') not in ('any', 'yes', 'no')
     or coalesce(p_sort, 'recent') not in ('recent', 'joined', 'readiness', 'time', 'name') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_pattern := case when nullif(btrim(p_search), '') is null then null
                    else '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;

  -- Filtered, sorted and counted on cheap columns (the own track's summary
  -- and one pass over every track's summary); the costly figures (schools,
  -- streak, signs) are read for the page's rows only. The count stops at
  -- 10,000 (`total_count` 10001 means "more than 10,000").
  return query
  with tracks as (
    select s.user_id, max(s.last_active_at) as last_active_at,
           max(s.readiness)::integer as readiness, max(s.levels_done) as levels_done
      from public.learner_track_summary as s
     group by s.user_id
  ), matched as (
    select p.id, p.email::text as email, p.full_name, u.created_at as joined_at, own.id as own_track,
           t.last_active_at, coalesce(t.readiness, 0) as readiness, coalesce(t.levels_done, 0) as levels_done,
           coalesce(os.total_seconds, 0) as total_seconds
      from public.profiles as p
      join auth.users as u on u.id = p.id
      join public.learner_tracks as own on own.user_id = p.id and own.school_id is null
      left join public.learner_track_summary as os on os.track_id = own.id
      left join tracks as t on t.user_id = p.id
     where (v_pattern is null or p.email::text ilike v_pattern or p.full_name ilike v_pattern)
       -- Staff and school owners or admins are not learners, unless they practise.
       and (os.last_active_at is not null
            or not (exists (select 1 from public.user_roles as r
                             where r.user_id = p.id and r.role in ('driverush_admin', 'driverush_su'))
                    or exists (select 1 from public.school_members as m where m.user_id = p.id)))
       and (p_school is null
            or exists (select 1 from public.school_student_links as l
                        where l.user_id = p.id and l.status = 'active' and l.school_id = p_school))
       and case coalesce(p_scope, 'any')
             when 'school' then exists (select 1 from public.school_student_links as l
                                         where l.user_id = p.id and l.status = 'active')
             when 'none' then not exists (select 1 from public.school_student_links as l
                                           where l.user_id = p.id and l.status = 'active')
             else true end
       and case coalesce(p_activity, 'any')
             when 'active' then t.last_active_at >= v_now - interval '7 days'
             when 'inactive' then t.last_active_at < v_now - interval '7 days'
             when 'never' then t.last_active_at is null
             else true end
       and case coalesce(p_paid, 'any')
             when 'any' then true
             else exists (select 1 from public.learner_tracks as tr
                           where tr.user_id = p.id and private.track_running(tr.id)) = (p_paid = 'yes') end
  ), counted as (
    select count(*) as n from (select 1 from matched limit 10001) as c
  ), page as (
    select m.* from matched as m
     order by
       case when coalesce(p_sort, 'recent') = 'recent' then m.last_active_at end desc nulls last,
       case when p_sort = 'joined' then m.joined_at end desc,
       case when p_sort = 'readiness' then m.readiness end desc,
       case when p_sort = 'time' then m.total_seconds end desc,
       case when p_sort = 'name' then lower(coalesce(m.full_name, m.email)) end,
       m.joined_at desc, m.id
     limit least(greatest(coalesce(p_limit, 25), 1), 200)
     offset greatest(coalesce(p_offset, 0), 0)
  )
  select g.id, g.email, g.full_name, g.joined_at, g.last_active_at, g.readiness, g.levels_done,
         (select count(*)::integer from public.catalog_levels where course_id = 'board' and retired_at is null and kind <> 'mock'),
         g.total_seconds,
         coalesce(private.live_streak(os.streak_days, os.streak_last_day, v_now), 0),
         coalesce(os.signs_mastered, 0),
         coalesce((select array_agg(sc.name order by sc.name)
                     from public.school_student_links as l join public.schools as sc on sc.id = l.school_id
                    where l.user_id = g.id and l.status = 'active'), '{}'),
         exists (select 1 from public.learner_tracks as tr where tr.user_id = g.id and private.track_running(tr.id)),
         g.readiness >= (select ready_readiness from private.progress_limits()),
         (select c.n from counted as c)
    from page as g
    left join public.learner_track_summary as os on os.track_id = g.own_track
   order by
     case when coalesce(p_sort, 'recent') = 'recent' then g.last_active_at end desc nulls last,
     case when p_sort = 'joined' then g.joined_at end desc,
     case when p_sort = 'readiness' then g.readiness end desc,
     case when p_sort = 'time' then g.total_seconds end desc,
     case when p_sort = 'name' then lower(coalesce(g.full_name, g.email)) end,
     g.joined_at desc, g.id;
end;
$$;

-- One learner in full: who, each track (their own and one per school paid
-- for) with its figures and detail, and their payments.
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (private.is_staff)
-- Callers: the console's learner page (session)
create or replace function private.admin_learner_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_own uuid;
  v_result jsonb;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select id into v_own from public.learner_tracks where user_id = p_user_id and school_id is null;
  if v_own is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'learner', (select jsonb_build_object('user_id', p.id, 'email', p.email, 'full_name', p.full_name,
                                          'username', p.username, 'is_private', p.is_private,
                                          'onboarded_at', p.onboarded_at,
                                          'joined_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at)
                  from public.profiles as p join auth.users as u on u.id = p.id where p.id = p_user_id),
    'chosen_track_id', private.chosen_track_id(p_user_id),
    'tracks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'track_id', t.id, 'school_id', t.school_id, 'school_name', sc.name,
               'pass_running', coalesce(private.track_running(t.id), false),
               'pass_ends_at', private.track_pass_ends_at(t.id),
               'joined_at', l.starts_at,
               'summary', private.track_figures(t.id, v_own),
               'detail', private.track_detail(t.id, v_own, l.starts_at))
             order by t.school_id nulls first, sc.name)
        from public.learner_tracks as t
        left join public.schools as sc on sc.id = t.school_id
        left join public.school_student_links as l
          on l.user_id = t.user_id and l.school_id = t.school_id and l.status = 'active'
       where t.user_id = p_user_id), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('id', py.id, 'amount_kes', py.amount_kes, 'status', py.status,
                                          'school_name', sc.name, 'created_at', py.created_at,
                                          'settled_at', py.settled_at)
             order by py.created_at desc)
        from public.payments as py left join public.schools as sc on sc.id = py.school_id
       where py.payer_user_id = p_user_id), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- The learning numbers for a period (the last p_days days) and the one
-- before it, for trends. Definitions are in docs/progress.md.
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (private.is_staff)
-- Callers: the console's Insights page and overview (session)
create or replace function private.admin_learning_metrics(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  v_now timestamptz := now();
  v_today date := private.nairobi_day(now());
  v_from timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
  v_prev timestamptz := now() - make_interval(days => 2 * least(greatest(coalesce(p_days, 30), 1), 365));
  v_result jsonb;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with activity as (
    select distinct d.user_id, d.day from public.learner_daily_activity as d where d.day > v_today - 2 * v_days - 7
  ),
  users as (
    select u.id, u.created_at from auth.users as u
     where exists (select 1 from public.learner_tracks as t where t.user_id = u.id and t.school_id is null)
  ),
  paid as (
    select py.payer_user_id as user_id, min(py.settled_at) as first_paid
      from public.payments as py where py.status = 'succeeded' and py.payer_user_id is not null
     group by py.payer_user_id
  ),
  walls as (
    select e.user_id, min(e.occurred_at) as first_seen
      from public.learner_events as e
     where e.kind = 'paywall_seen' and e.occurred_at >= v_from
     group by e.user_id
  ),
  signups as (select * from users where created_at >= v_from),
  prev_signups as (select * from users where created_at >= v_prev and created_at < v_from)
  select jsonb_build_object(
    'days', v_days,
    'activity', jsonb_build_object(
      'today', (select count(distinct user_id) from activity where day = v_today),
      'week', (select count(distinct user_id) from activity where day > v_today - 7),
      'month', (select count(distinct user_id) from activity where day > v_today - 30),
      'period', (select count(distinct user_id) from activity where day > v_today - v_days),
      'previous', (select count(distinct user_id) from activity where day > v_today - 2 * v_days and day <= v_today - v_days),
      'minutes_per_active_week', (select coalesce(round(sum(d.board_seconds + d.sign_seconds) / 60.0
                                    / nullif((select count(distinct user_id) from activity where day > v_today - 7), 0)), 0)
                                    from public.learner_daily_activity as d where d.day > v_today - 7)
    ),
    'growth', jsonb_build_object(
      'signups', (select count(*) from signups),
      'previous', (select count(*) from prev_signups),
      'learners', (select count(*) from users),
      -- Of sign-ups at least a week old: finished 5 levels in their first
      -- week (the course opens with reading levels; the first graded drive
      -- comes later).
      'activated', (select count(*) from signups as s
                     where s.created_at <= v_now - interval '7 days'
                       and (select count(distinct lp.level_id) from public.learner_level_progress as lp
                             where lp.user_id = s.id and lp.status = 'completed'
                               and lp.first_completed_at <= s.created_at + interval '7 days') >= 5),
      'activation_base', (select count(*) from signups where created_at <= v_now - interval '7 days'),
      'paid_30d', (select count(*) from signups as s join paid on paid.user_id = s.id
                    where paid.first_paid <= s.created_at + interval '30 days'),
      'paying_now', (select count(distinct t.user_id) from public.learner_tracks as t where private.track_running(t.id)),
      'paywall_seen', (select count(*) from walls),
      'paywall_paid_7d', (select count(*) from walls as w
                           where exists (select 1 from public.payments as py
                                          where py.payer_user_id = w.user_id and py.status = 'succeeded'
                                            and py.settled_at between w.first_seen and w.first_seen + interval '7 days'))
    ),
    'funnel', coalesce((
      select jsonb_agg(jsonb_build_object('level_id', l.id, 'n', l.n, 'title', l.title, 'kind', l.kind,
               'learners', (select count(distinct x.user_id) from (
                  select lp.user_id from public.learner_level_progress as lp
                   where lp.level_id = l.id and lp.status = 'completed'
                  union
                  select tp.user_id from public.learner_task_progress as tp
                   where l.kind = 'drive' and tp.challenge_id = l.challenge_id and tp.best_stars > 0) as x))
             order by l.position)
        from public.catalog_levels as l
       where l.course_id = 'board' and l.retired_at is null and l.kind <> 'mock'), '[]'::jsonb),
    -- Theory: learners who finished each lesson, in course order, and the
    -- questions most often missed the first time (at least 5 answers), to
    -- show which blocks need rewriting.
    'theory_funnel', coalesce((
      select jsonb_agg(jsonb_build_object('level_id', l.id, 'n', l.n, 'title', l.title,
               'learners', (select count(distinct lp.user_id) from public.learner_level_progress as lp
                             where lp.level_id = l.id and lp.status = 'completed'))
             order by l.position)
        from public.catalog_levels as l
       where l.course_id = 'theory' and l.kind = 'lesson' and l.retired_at is null), '[]'::jsonb),
    'theory_hardest', coalesce((
      select jsonb_agg(x order by (x ->> 'first_score')::numeric, x ->> 'level_id', x ->> 'block_id')
        from (select jsonb_build_object('level_id', b.level_id, 'block_id', b.id, 'type', b.type,
                       'lesson_title', l.title, 'answers', count(*),
                       'first_score', round(avg(bp.first_score)),
                       'revealed', sum(bp.revealed)) as x
                from public.catalog_blocks as b
                join public.catalog_levels as l on l.id = b.level_id
                join public.learner_block_progress as bp on bp.level_id = b.level_id and bp.block_id = b.id
               where b.scored and b.retired_at is null and bp.first_score is not null
               group by b.level_id, b.id, b.type, l.title
              having count(*) >= 5
               order by avg(bp.first_score) limit 10) as h), '[]'::jsonb),
    'outcomes', jsonb_build_object(
      'mocks', (select count(*) from public.learner_mock_results where occurred_at >= v_from),
      'mock_passes', (select count(*) from public.learner_mock_results where occurred_at >= v_from and passed),
      'ntsa_passed', (select count(*) from public.learner_track_summary where school_id is null and test_result = 'passed'),
      'ntsa_failed', (select count(*) from public.learner_track_summary where school_id is null and test_result = 'failed'),
      'ready_now', (select count(distinct user_id) from public.learner_track_summary
                     where readiness >= (select ready_readiness from private.progress_limits())),
      'median_days_to_ready', (select round((percentile_cont(0.5) within group (
                                  order by extract(epoch from ready_at - first_active_at) / 86400))::numeric, 1)
                                 from public.learner_track_summary
                                where ready_at is not null and first_active_at is not null and ready_at >= v_from)
    ),
    'retention', coalesce((
      select jsonb_agg(jsonb_build_object('week', c.week, 'size', c.size,
               'w1', c.w1, 'w2', c.w2, 'w3', c.w3, 'w4', c.w4) order by c.week)
        from (
          select date_trunc('week', u.created_at)::date as week, count(*) as size,
                 count(*) filter (where exists (select 1 from activity as a where a.user_id = u.id
                    and a.day >= date_trunc('week', u.created_at)::date + 7 and a.day < date_trunc('week', u.created_at)::date + 14)) as w1,
                 count(*) filter (where exists (select 1 from activity as a where a.user_id = u.id
                    and a.day >= date_trunc('week', u.created_at)::date + 14 and a.day < date_trunc('week', u.created_at)::date + 21)) as w2,
                 count(*) filter (where exists (select 1 from activity as a where a.user_id = u.id
                    and a.day >= date_trunc('week', u.created_at)::date + 21 and a.day < date_trunc('week', u.created_at)::date + 28)) as w3,
                 count(*) filter (where exists (select 1 from activity as a where a.user_id = u.id
                    and a.day >= date_trunc('week', u.created_at)::date + 28 and a.day < date_trunc('week', u.created_at)::date + 35)) as w4
            from users as u
           where u.created_at >= date_trunc('week', v_now) - interval '8 weeks'
           group by 1
        ) as c), '[]'::jsonb),
    'schools', coalesce((
      select jsonb_agg(x order by (x ->> 'enrolled')::integer desc, x ->> 'name')
        from (
          select jsonb_build_object('school_id', sc.id, 'name', sc.name, 'slug', sc.slug,
                   'enrolled', count(r.link_id) filter (where r.pass_running),
                   'active_week', count(r.link_id) filter (where r.pass_running and r.last_active_at >= v_now - interval '7 days'),
                   'avg_readiness', coalesce(round(avg(r.readiness) filter (where r.pass_running)), 0),
                   'ready', count(r.link_id) filter (where r.pass_running and r.ready),
                   -- How they came (owner, 2026-11-30): on their own with the
                   -- school's code, or invited by its people.
                   'self_joined', count(r.link_id) filter (where r.pass_running and r.source = 'school_code'),
                   'invited', count(r.link_id) filter (where r.pass_running and r.source <> 'school_code'),
                   'passes', (select count(*) from public.payments as py
                               where py.school_id = sc.id and py.status = 'succeeded' and py.settled_at >= v_from),
                   'revenue_kes', (select coalesce(sum(py.amount_kes), 0) from public.payments as py
                                    where py.school_id = sc.id and py.status = 'succeeded' and py.settled_at >= v_from)) as x
            from public.schools as sc
            left join lateral private.school_progress_rows(sc.id, null, v_now) as r on true
           where sc.status = 'active'
           group by sc.id, sc.name, sc.slug
        ) as s), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', g.day,
               'active', coalesce(st.active_learners, (select count(distinct user_id) from activity as a where a.day = g.day)),
               'signups', coalesce(st.signups, (select count(*) from users as u where private.nairobi_day(u.created_at) = g.day)),
               'minutes', coalesce(st.minutes, (select coalesce(round(sum(d.board_seconds + d.sign_seconds) / 60.0), 0)
                                                 from public.learner_daily_activity as d where d.day = g.day)))
             order by g.day)
        from (select (v_today - s)::date as day from generate_series(0, v_days - 1) as s) as g
        left join public.platform_daily_stats as st on st.day = g.day and g.day < v_today), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- The nightly job's progress part: refresh summaries a catalog change left
-- stale (a few thousand a night), prune raw events past their 180 days
-- (their totals stay), and write yesterday's platform numbers. Safe to run
-- twice.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: GET /api/cron/nightly (lib/cron/progress.server.ts), tests
create or replace function private.progress_nightly(p_now timestamptz default now(), p_batch integer default 5000)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refreshed integer := 0;
  v_pruned integer := 0;
  v_track uuid;
  v_day date := private.nairobi_day(p_now) - 1;
  v_lim record;
begin
  select * into v_lim from private.progress_limits();
  for v_track in
    select track_id from public.learner_track_summary where refreshed_at is null limit p_batch
  loop
    perform private.refresh_track_summary(v_track, p_now);
    v_refreshed := v_refreshed + 1;
  end loop;

  delete from public.learner_events
   where derived and received_at < p_now - v_lim.event_keep;
  get diagnostics v_pruned = row_count;

  insert into public.platform_daily_stats (day, active_learners, signups, minutes, attempts, levels_done,
                                           paying_learners, ready_learners, taken_at)
  select v_day,
         (select count(distinct user_id) from public.learner_daily_activity where day = v_day),
         (select count(*) from auth.users where private.nairobi_day(created_at) = v_day),
         (select coalesce(round(sum(board_seconds + sign_seconds) / 60.0), 0) from public.learner_daily_activity where day = v_day),
         (select coalesce(sum(attempts), 0) from public.learner_daily_activity where day = v_day),
         (select coalesce(sum(levels_done), 0) from public.learner_daily_activity where day = v_day),
         (select count(distinct t.user_id) from public.learner_tracks as t where private.track_running_at(t.id, p_now)),
         (select count(distinct user_id) from public.learner_track_summary where readiness >= v_lim.ready_readiness),
         p_now
  on conflict (day) do update set
    active_learners = excluded.active_learners, signups = excluded.signups, minutes = excluded.minutes,
    attempts = excluded.attempts, levels_done = excluded.levels_done,
    paying_learners = excluded.paying_learners, ready_learners = excluded.ready_learners,
    taken_at = excluded.taken_at;

  return jsonb_build_object('refreshed', v_refreshed, 'pruned', v_pruned, 'day', v_day);
end;
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (the private body checks)
-- Callers: the console's Learners page (session)
create or replace function public.admin_list_learners(
  p_search text default null,
  p_school uuid default null,
  p_scope text default 'any',
  p_activity text default 'any',
  p_paid text default 'any',
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  email text,
  full_name text,
  joined_at timestamptz,
  last_active_at timestamptz,
  readiness integer,
  levels_done integer,
  levels_total integer,
  total_seconds integer,
  streak_days integer,
  signs_mastered integer,
  schools text[],
  paying boolean,
  ready boolean,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_list_learners(p_search, p_school, p_scope, p_activity, p_paid, p_sort, p_limit, p_offset);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (the private body checks)
-- Callers: the console's learner page (session)
create or replace function public.admin_learner_detail(p_user_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_learner_detail(p_user_id);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   staff (the private body checks)
-- Callers: the console's Insights page and overview (session)
create or replace function public.admin_learning_metrics(p_days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_learning_metrics(p_days);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: GET /api/cron/nightly
create or replace function public.progress_nightly()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.progress_nightly();
$$;

revoke all on function private.track_figures(uuid, uuid, timestamptz) from public;
revoke all on function private.admin_list_learners(text, uuid, text, text, text, text, integer, integer) from public;
revoke all on function private.admin_learner_detail(uuid) from public;
revoke all on function private.admin_learning_metrics(integer) from public;
revoke all on function private.progress_nightly(timestamptz, integer) from public;
revoke all on function public.admin_list_learners(text, uuid, text, text, text, text, integer, integer) from public;
revoke all on function public.admin_learner_detail(uuid) from public;
revoke all on function public.admin_learning_metrics(integer) from public;
revoke all on function public.progress_nightly() from public;
grant execute on function private.track_figures(uuid, uuid, timestamptz) to service_role;
grant execute on function private.progress_nightly(timestamptz, integer) to service_role;
grant execute on function public.progress_nightly() to service_role;

comment on function private.track_figures(uuid, uuid, timestamptz) is
  'One track''s figures (readiness, time, streak, mocks; signs and test from the own track).';
comment on function private.admin_list_learners(text, uuid, text, text, text, text, integer, integer) is
  'Staff: a page of learners, searched, filtered (school, activity, paying), sorted (guarded).';
comment on function private.admin_learner_detail(uuid) is
  'Staff: one learner in full: tracks with figures and detail, payments (guarded).';
comment on function private.admin_learning_metrics(integer) is
  'Staff: activity, growth, funnel, outcomes, retention and schools for a period (guarded).';
comment on function private.progress_nightly(timestamptz, integer) is
  'Nightly: refresh stale summaries, prune raw events past 180 days, snapshot yesterday''s numbers.';
comment on function public.admin_list_learners(text, uuid, text, text, text, text, integer, integer) is
  'Staff: a page of learners with their progress.';
comment on function public.admin_learner_detail(uuid) is
  'Staff: one learner in full.';
comment on function public.admin_learning_metrics(integer) is
  'Staff: the learning numbers for a period, with the period before.';
comment on function public.progress_nightly() is
  'Nightly job (service role): the progress part.';

-- ── supabase/schemas/progress/functions/value_reports.sql
-- ===================================================
-- FUNCTIONS: the value a school and DriveRush see (owner, 2026-12-03)
-- ===================================================
-- "All stakeholders need to see the value in our software": a school's
-- owner and admins see students joining week by week, branch by branch and
-- a month's report they can print; the owner (and staff) also see the money
-- (admins see learning, never money). DriveRush staff see how learners turn
-- into paying ones: the funnel, where offers work, how buyers came, money
-- by month and school by school.
--
-- Dates are Nairobi's: a week starts on Monday, a month on the 1st.
-- Money is from public.payments (what was paid, the school's share less
-- Paystack's fee): the same figures as the Passes page and the books.

-- New students a week, and students whose pass ended (or who left) that
-- week, for the last p_weeks weeks (this week last, partly done). A student
-- joins when they pay (owner, 2026-11-30: pay to join).
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; every branch of the school)
-- Callers: the school's overview (session)
create or replace function private.school_enrolment_weeks(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_weeks integer default 12
)
returns table (week date, joined integer, ended integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_weeks integer := least(greatest(coalesce(p_weeks, 12), 1), 52);
  v_now timestamptz := now();
  v_first date;
  v_from timestamptz;
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_first := date_trunc('week', private.nairobi_day(v_now))::date - 7 * (v_weeks - 1);
  v_from := v_first::timestamp at time zone 'Africa/Nairobi';

  return query
  with links as (
    select private.nairobi_day(l.starts_at) as joined_day,
           case when l.status = 'ended'
                  then private.nairobi_day(least(l.ended_at, coalesce(l.pass_ends_at, l.ended_at)))
                when l.pass_ends_at <= v_now
                  then private.nairobi_day(l.pass_ends_at) end as ended_day
      from public.school_student_links as l
     where l.school_id = p_school_id
       and l.status in ('active', 'ended')
       and (p_branch_id is null or l.branch_id = p_branch_id)
       and (l.starts_at >= v_from or l.pass_ends_at >= v_from or l.ended_at >= v_from)
  )
  select w.week,
         (select count(*)::integer from links as x where x.joined_day >= w.week and x.joined_day < w.week + 7),
         (select count(*)::integer from links as x where x.ended_day >= w.week and x.ended_day < w.week + 7)
    from (select v_first + 7 * g as week from generate_series(0, v_weeks - 1) as g) as w
   order by w.week;
end;
$$;

-- Passes sold through the school a month, what learners paid and what the
-- school earned (its share less Paystack's fee), for the last p_months
-- months (this month last). Money is the owner's (owner, 2026-11-30):
-- admins are refused.
--
-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   school (private.is_school_owner or is_staff; admins refused)
-- Callers: the school's overview, its report (session)
create or replace function private.school_revenue_months(p_school_id uuid, p_months integer default 6)
returns table (month date, passes integer, paid_kes integer, fees_kes numeric, earned_kes numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months integer := least(greatest(coalesce(p_months, 6), 1), 24);
  v_first date;
begin
  if not private.is_staff() and not private.is_school_owner(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_first := (date_trunc('month', private.nairobi_day(now())) - make_interval(months => v_months - 1))::date;

  return query
  with sold as (
    select date_trunc('month', private.nairobi_day(p.settled_at))::date as m,
           p.amount_kes, coalesce(p.fee_kes, 0) as fee, p.school_share_kes - coalesce(p.fee_kes, 0) as net
      from public.payments as p
     where p.school_id = p_school_id
       and p.status = 'succeeded'
       and p.settled_at >= v_first::timestamp at time zone 'Africa/Nairobi'
  )
  select g.m,
         (select count(*)::integer from sold where sold.m = g.m),
         (select coalesce(sum(sold.amount_kes), 0)::integer from sold where sold.m = g.m),
         (select coalesce(sum(sold.fee), 0)::numeric from sold where sold.m = g.m),
         (select coalesce(sum(sold.net), 0)::numeric from sold where sold.m = g.m)
    from (select (v_first + make_interval(months => i))::date as m from generate_series(0, v_months - 1) as i) as g
   order by g.m;
end;
$$;

-- Branch by branch, side by side: current (or past, or all) students,
-- practised this week, average readiness, the average theory score, ready
-- for the test, and passes sold in the last 30 days. What learners paid and
-- what the school earned only for the owner and staff (null for an admin,
-- who sees every branch: owner, 2026-11-30). Open branches, and closed ones
-- that still have students or sales.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; money: is_school_owner or is_staff)
-- Callers: the school's Branches page, the console's school Branches tab (session)
create or replace function private.school_branch_compare(p_school_id uuid, p_when text default 'current')
returns table (
  branch_id uuid,
  name text,
  is_active boolean,
  students integer,
  active_week integer,
  avg_readiness integer,
  theory_score integer,
  ready integer,
  passes integer,
  sold_kes integer,
  earned_kes numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_money boolean;
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_when, 'current') not in ('current', 'past', 'all') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_money := private.is_staff() or private.is_school_owner(p_school_id);

  return query
  with rows as (
    select * from private.school_progress_rows(p_school_id, null, v_now, coalesce(p_when, 'current'))
  ),
  per as (
    select r.branch_id,
           count(*)::integer as students,
           (count(*) filter (where r.last_active_at >= v_now - interval '7 days'))::integer as active_week,
           round(avg(r.readiness))::integer as avg_readiness,
           round(avg(r.theory_score) filter (where r.theory_score is not null))::integer as theory_score,
           (count(*) filter (where r.ready))::integer as ready
      from rows as r
     group by r.branch_id
  ),
  sold as (
    select p.branch_id, count(*)::integer as passes, sum(p.amount_kes)::integer as paid,
           sum(p.school_share_kes - coalesce(p.fee_kes, 0))::numeric as net
      from public.payments as p
     where p.school_id = p_school_id and p.status = 'succeeded'
       and p.settled_at >= v_now - interval '30 days'
     group by p.branch_id
  )
  select b.id, b.name, b.is_active,
         coalesce(per.students, 0), coalesce(per.active_week, 0), coalesce(per.avg_readiness, 0),
         per.theory_score, coalesce(per.ready, 0), coalesce(sold.passes, 0),
         case when v_money then coalesce(sold.paid, 0) end,
         case when v_money then coalesce(sold.net, 0) end
    from public.school_branches as b
    left join per on per.branch_id = b.id
    left join sold on sold.branch_id = b.id
   where b.school_id = p_school_id
     and (b.is_active or per.students > 0 or sold.passes > 0)
   order by b.name, b.id;
end;
$$;

-- One month of the school, as a report to keep (most schools keep no
-- records: owner, 2026-12-03): students enrolled in the month (a pass ran
-- at some time in it), who joined, who practised and for how long, who was
-- ready for the test by its end, theory lessons and road tests finished,
-- passes sold (and, for the owner and staff, the money), the five who
-- gained most points (then readiness), five who need help (stuck on a level,
-- or under an hour of practice in the month, their pass still running; never
-- one of the top five), and branch by branch (branches with students or
-- sales in the month). A month that has not begun is refused.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (private.is_school_member or is_staff; money: is_school_owner or is_staff)
-- Callers: the school's Reports page and its CSV, the console's school Reports tab (session)
create or replace function private.school_report(p_school_id uuid, p_month date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_money boolean;
  v_month date := date_trunc('month', coalesce(p_month, private.nairobi_day(now())))::date;
  v_next date;
  v_start timestamptz;
  v_end timestamptz;
  v_upto timestamptz;
  v_ready integer := (select ready_readiness from private.progress_limits());
  v_result jsonb;
begin
  if not private.is_staff() and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_month > private.nairobi_day(v_now) then
    raise exception 'bad_month' using errcode = '22023';
  end if;
  v_money := private.is_staff() or private.is_school_owner(p_school_id);
  v_next := (v_month + interval '1 month')::date;
  v_start := v_month::timestamp at time zone 'Africa/Nairobi';
  v_end := v_next::timestamp at time zone 'Africa/Nairobi';
  -- The month's end, or now for this month: "still running", "stuck".
  v_upto := least(v_end, v_now);

  with enrolled as (
    -- One row a learner (a learner enrolled twice keeps the latest).
    select distinct on (l.user_id)
           l.id as link_id, l.branch_id, l.user_id,
           coalesce(nullif(btrim(p.full_name), ''), l.email::text) as name,
           l.starts_at >= v_start as joined,
           l.status = 'active' and l.pass_ends_at > v_upto as running,
           t.id as track_id, own.id as own_track_id
      from public.school_student_links as l
      left join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
      left join public.learner_tracks as own on own.user_id = l.user_id and own.school_id is null
      left join public.profiles as p on p.id = l.user_id
     where l.school_id = p_school_id
       and l.status in ('active', 'ended')
       and l.starts_at < v_end
       and coalesce(case when l.status = 'ended' then least(l.ended_at, coalesce(l.pass_ends_at, l.ended_at)) end,
                    l.pass_ends_at) > v_start
     order by l.user_id, l.starts_at desc
  ),
  practice as (
    select e.user_id, sum(d.board_seconds + d.sign_seconds + d.theory_seconds) as seconds
      from enrolled as e
      join public.learner_daily_activity as d on d.track_id in (e.track_id, e.own_track_id)
     where d.day >= v_month and d.day < v_next
     group by e.user_id
  ),
  finished as (
    select e.user_id,
           count(*) filter (where c.kind = 'lesson') as lessons,
           count(*) filter (where c.kind = 'road_test') as road_tests
      from enrolled as e
      join public.learner_level_progress as lp on lp.track_id = e.own_track_id
      join public.catalog_levels as c on c.id = lp.level_id
     where lp.status = 'completed' and c.kind in ('lesson', 'road_test')
       and lp.first_completed_at >= v_start and lp.first_completed_at < v_end
     group by e.user_id
  ),
  gains as (
    select w.user_id, sum(w.total_gain) as gained
      from public.learner_points_week as w
     where w.user_id in (select user_id from enrolled)
       and w.week_start >= v_month and w.week_start < v_next
     group by w.user_id
  ),
  facts as (
    select e.*,
           coalesce(pr.seconds, 0) as seconds,
           coalesce(f.lessons, 0) as lessons,
           coalesce(f.road_tests, 0) as road_tests,
           coalesce(pt.gained, 0) as points,
           coalesce(s.readiness, 0)::integer as readiness,
           (s.ready_at is not null and s.ready_at < v_end)
             or (v_end > v_now and coalesce(s.readiness, 0) >= v_ready) as ready,
           case when e.running and v_end > v_now then sl.title end as stuck_on
      from enrolled as e
      left join practice as pr on pr.user_id = e.user_id
      left join finished as f on f.user_id = e.user_id
      left join gains as pt on pt.user_id = e.user_id
      left join public.learner_track_summary as s on s.track_id = e.track_id
      left join public.catalog_levels as sl on sl.id = s.stuck_level_id
  ),
  sold as (
    select p.branch_id, count(*) as passes, sum(p.amount_kes) as paid,
           sum(p.school_share_kes - coalesce(p.fee_kes, 0)) as earned,
           sum(coalesce(p.fee_kes, 0)) as fees
      from public.payments as p
     where p.school_id = p_school_id and p.status = 'succeeded'
       and p.settled_at >= v_start and p.settled_at < v_end
     group by p.branch_id
  )
  select jsonb_build_object(
    'month', v_month,
    'school_name', (select sc.name from public.schools as sc where sc.id = p_school_id),
    'this_month', v_end > v_now,
    'money_shown', v_money,
    'enrolled', (select count(*) from facts),
    'joined', (select count(*) from facts where joined),
    'active', (select count(*) from facts where seconds > 0),
    'minutes', (select coalesce(round(sum(seconds) / 60.0), 0) from facts),
    'ready', (select count(*) from facts where ready),
    'lessons', (select coalesce(sum(lessons), 0) from facts),
    'road_tests', (select coalesce(sum(road_tests), 0) from facts),
    'passes', (select coalesce(sum(passes), 0) from sold),
    'money', case when v_money then jsonb_build_object(
               'paid_kes', (select coalesce(sum(paid), 0) from sold),
               'fees_kes', (select coalesce(sum(fees), 0) from sold),
               'earned_kes', (select coalesce(sum(earned), 0) from sold)) end,
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('link_id', x.link_id, 'name', x.name, 'branch_id', x.branch_id,
               'points', x.points, 'readiness', x.readiness, 'minutes', round(x.seconds / 60.0)) order by x.n)
        from (select facts.*, row_number() over (order by points desc, readiness desc, seconds desc, name) as n
                from facts where points > 0 or seconds > 0) as x
       where x.n <= 5), '[]'::jsonb),
    'help', coalesce((
      select jsonb_agg(jsonb_build_object('link_id', x.link_id, 'name', x.name, 'branch_id', x.branch_id,
               'reason', case when x.stuck_on is not null then 'stuck'
                              when x.seconds = 0 then 'inactive' else 'little' end,
               'stuck_on', x.stuck_on, 'minutes', round(x.seconds / 60.0)) order by x.n)
        from (select facts.*, row_number() over (order by stuck_on is null, seconds, name) as n
                from facts
               where running and not ready and (stuck_on is not null or seconds < 3600)
                 -- Never on both lists: the top five are doing well.
                 and link_id not in (select t.link_id from facts as t
                                      where t.points > 0 or t.seconds > 0
                                      order by t.points desc, t.readiness desc, t.seconds desc, t.name
                                      limit 5)) as x
       where x.n <= 5), '[]'::jsonb),
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object('branch_id', b.id, 'name', b.name,
               'enrolled', coalesce(y.enrolled, 0), 'joined', coalesce(y.joined, 0),
               'active', coalesce(y.active, 0), 'minutes', coalesce(y.minutes, 0),
               'ready', coalesce(y.ready, 0), 'lessons', coalesce(y.lessons, 0),
               'passes', coalesce(z.passes, 0),
               'paid_kes', case when v_money then coalesce(z.paid, 0) end,
               'earned_kes', case when v_money then coalesce(z.earned, 0) end)
             order by b.name)
        from public.school_branches as b
        left join (select branch_id, count(*) as enrolled, count(*) filter (where joined) as joined,
                          count(*) filter (where seconds > 0) as active,
                          round(sum(seconds) / 60.0) as minutes,
                          count(*) filter (where ready) as ready, sum(lessons) as lessons
                     from facts group by branch_id) as y on y.branch_id = b.id
        left join sold as z on z.branch_id = b.id
       where b.school_id = p_school_id
         and (y.enrolled > 0 or z.passes > 0)), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- Which ad or campaign first brought a learner (owner, 2026-12-06), from
-- their learner_acquisition row: a Meta or TikTok ad (its click id, or a paid
-- medium on that network), any other tagged link (a campaign), else direct.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: admin_conversion
create or replace function private.acquisition_channel(p_row public.learner_acquisition)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_row.user_id is null then 'direct'
    when p_row.click_id = 'fbclid'
      or (p_row.utm_source in ('facebook', 'instagram', 'meta', 'fb', 'ig')
          and p_row.utm_medium ~ '(paid|cpc|ads|ppc)') then 'ads_meta'
    when p_row.click_id = 'ttclid'
      or (p_row.utm_source = 'tiktok' and p_row.utm_medium ~ '(paid|cpc|ads|ppc)') then 'ads_tiktok'
    when p_row.utm_source is not null then 'campaign'
    else 'direct'
  end;
$$;

revoke all on function private.acquisition_channel(public.learner_acquisition) from public;
grant execute on function private.acquisition_channel(public.learner_acquisition) to service_role;
comment on function private.acquisition_channel(public.learner_acquisition) is
  'The channel a learner''s first tagged visit names: ads_meta, ads_tiktok, campaign or direct.';

-- How learners become paying ones, for staff, over the last p_days days:
--   funnel    this period's new learners, and how far each got: started a
--             level or lesson, saw an offer (a wall or an offer card:
--             paywall_seen, offer_shown), started a checkout (a payment
--             row), paid. Each step counts who got at least that far (a
--             school's learner may pay without an offer), and the median
--             days from sign-up to their first payment.
--   surfaces  per offer surface: learners shown it in the period, and of
--             them who paid within 7 days of first seeing it
--   channels  passes paid in the period by how the buyer came: a school
--             (invite, a class, its code), a friend's invite (referred_by),
--             or direct
--   checkouts payments started in the period, by how they ended
--   schools   per school (not in set-up): current students, passes and
--             money in the period, DriveRush's cut, the deal in force and
--             when a student last practised; best sellers first
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (private.is_staff)
-- Callers: the console's Growth page and overview (session)
create or replace function private.admin_conversion(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  v_now timestamptz := now();
  v_from timestamptz;
  v_result jsonb;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_from := v_now - make_interval(days => v_days);

  with learners as (
    -- The same learners as Insights' sign-ups: an account with an own track.
    select u.id, u.created_at from auth.users as u
     where u.created_at >= v_from
       and exists (select 1 from public.learner_tracks as t where t.user_id = u.id and t.school_id is null)
  ),
  steps as (
    select l.id, l.created_at,
           exists (select 1 from public.learner_level_progress as lp where lp.user_id = l.id)
             or exists (select 1 from public.learner_daily_activity as d where d.user_id = l.id) as started,
           exists (select 1 from public.learner_events as e
                    where e.user_id = l.id and e.kind in ('paywall_seen', 'offer_shown')) as offered,
           exists (select 1 from public.payments as py where py.payer_user_id = l.id) as checkout,
           (select min(py.settled_at) from public.payments as py
             where py.payer_user_id = l.id and py.status in ('succeeded', 'refunded')) as paid_at
      from learners as l
  ),
  reach as (
    select s.*,
           s.paid_at is not null as paid,
           s.checkout or s.paid_at is not null as checkout_r,
           s.offered or s.checkout or s.paid_at is not null as offered_r,
           s.started or s.offered or s.checkout or s.paid_at is not null as started_r
      from steps as s
  ),
  shown as (
    select e.payload ->> 'surface' as surface, e.user_id, min(e.occurred_at) as first_at
      from public.learner_events as e
     where e.kind = 'offer_shown' and e.occurred_at >= v_from
     group by 1, 2
  ),
  sales as (
    select py.id, py.payer_user_id, py.amount_kes, py.driverush_share_kes,
           case
             when py.school_id is not null then
               coalesce((select case l.source when 'invite' then 'school_invite'
                                              when 'bulk' then 'school_bulk'
                                              else 'school_code' end
                           from public.school_student_links as l
                          where l.school_id = py.school_id and l.user_id = py.payer_user_id
                            and l.status in ('active', 'ended')
                          order by l.starts_at desc nulls last limit 1), 'school_invite')
             when pr.referred_by is not null then 'friend'
             else private.acquisition_channel(ac)
           end as channel
      from public.payments as py
      left join public.profiles as pr on pr.id = py.payer_user_id
      left join public.learner_acquisition as ac on ac.user_id = py.payer_user_id
     where py.status = 'succeeded' and py.settled_at >= v_from
  ),
  -- Sign-ups and buyers by the campaign that first brought them (owner,
  -- 2026-12-06: which ad is worth its money).
  tagged as (
    select ac.utm_source, ac.utm_campaign, private.acquisition_channel(ac) as channel, l.id,
           exists (select 1 from public.payments as py
                    where py.payer_user_id = l.id and py.status in ('succeeded', 'refunded')) as paid
      from learners as l
      join public.learner_acquisition as ac on ac.user_id = l.id
  )
  select jsonb_build_object(
    'days', v_days,
    'funnel', jsonb_build_object(
      'signups', (select count(*) from reach),
      'started', (select count(*) from reach where started_r),
      'offered', (select count(*) from reach where offered_r),
      'checkout', (select count(*) from reach where checkout_r),
      'paid', (select count(*) from reach where paid),
      'median_days_to_pay', (select round((percentile_cont(0.5) within group (
                                order by extract(epoch from paid_at - created_at) / 86400))::numeric, 1)
                               from reach where paid)
    ),
    'surfaces', (
      select jsonb_agg(jsonb_build_object('surface', k.surface,
               'shown', (select count(*) from shown where shown.surface = k.surface),
               'bought_7d', (select count(*) from shown
                              where shown.surface = k.surface
                                and exists (select 1 from public.payments as py
                                             where py.payer_user_id = shown.user_id
                                               and py.status in ('succeeded', 'refunded')
                                               and py.settled_at >= shown.first_at
                                               and py.settled_at <= shown.first_at + interval '7 days')))
             order by k.ord)
        from unnest(array['board_wall', 'lesson_wall', 'signs_limit', 'level_done', 'chapter_done', 'streak', 'invite'])
             with ordinality as k(surface, ord)),
    'channels', (
      select jsonb_agg(jsonb_build_object('channel', k.channel,
               'buyers', (select count(distinct payer_user_id) from sales where sales.channel = k.channel),
               'passes', (select count(*) from sales where sales.channel = k.channel),
               'revenue_kes', (select coalesce(sum(amount_kes), 0) from sales where sales.channel = k.channel))
             order by k.ord)
        from unnest(array['school_invite', 'school_bulk', 'school_code', 'friend',
                           'ads_meta', 'ads_tiktok', 'campaign', 'direct'])
             with ordinality as k(channel, ord)),
    'campaigns', coalesce((
      select jsonb_agg(x order by (x ->> 'signups')::integer desc, x ->> 'source', x ->> 'campaign')
        from (select jsonb_build_object('source', coalesce(t.utm_source, '(none)'),
                       'campaign', coalesce(t.utm_campaign, '(none)'), 'channel', min(t.channel),
                       'signups', count(*), 'buyers', count(*) filter (where t.paid)) as x
                from tagged as t
               group by t.utm_source, t.utm_campaign
               limit 30) as c), '[]'::jsonb),
    'checkouts', (
      select jsonb_build_object(
               'started', count(*),
               'paid', count(*) filter (where py.status in ('succeeded', 'refunded')),
               'waiting', count(*) filter (where py.status = 'pending'),
               'failed', count(*) filter (where py.status = 'failed'))
        from public.payments as py where py.created_at >= v_from),
    'schools', coalesce((
      select jsonb_agg(x order by (x ->> 'revenue_kes')::integer desc, (x ->> 'students')::integer desc, x ->> 'name')
        from (
          select jsonb_build_object('school_id', sc.id, 'name', sc.name, 'slug', sc.slug, 'status', sc.status,
                   'students', (select count(*) from public.school_student_links as l
                                 where l.school_id = sc.id and l.status = 'active'
                                   and l.pass_ends_at > v_now - private.past_after()),
                   'passes', coalesce(m.passes, 0),
                   'revenue_kes', coalesce(m.revenue, 0),
                   'driverush_kes', coalesce(m.cut, 0),
                   'deal_percent', private.deal_percent(sc.id),
                   'last_active_at', (select max(s.last_active_at) from public.learner_track_summary as s
                                       where s.school_id = sc.id)) as x
            from public.schools as sc
            left join (select py.school_id, count(*) as passes, sum(py.amount_kes) as revenue,
                              sum(py.driverush_share_kes) as cut
                         from public.payments as py
                        where py.status = 'succeeded' and py.settled_at >= v_from and py.school_id is not null
                        group by py.school_id) as m on m.school_id = sc.id
           where sc.status <> 'setup'
        ) as s), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- Money by month for staff, the last p_months months (this month last):
-- passes sold on DriveRush's own (a pass or 30 more days) and through
-- schools, what learners paid, what DriveRush earned (its own passes less
-- Paystack's fee on them, plus its cut of each school pass), what schools
-- earned (their share less the fee they pay), and the average cut a school
-- pass gave DriveRush (each school's deal at the time).
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (private.is_staff)
-- Callers: the console's Growth page (session)
create or replace function private.admin_revenue_months(p_months integer default 6)
returns table (
  month date,
  own_passes integer,
  school_passes integer,
  revenue_kes integer,
  driverush_kes numeric,
  schools_kes numeric,
  avg_school_cut integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months integer := least(greatest(coalesce(p_months, 6), 1), 24);
  v_first date;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_first := (date_trunc('month', private.nairobi_day(now())) - make_interval(months => v_months - 1))::date;

  return query
  with sold as (
    select date_trunc('month', private.nairobi_day(p.settled_at))::date as m,
           p.school_id is not null as school, p.amount_kes, p.driverush_share_kes,
           p.school_share_kes, coalesce(p.fee_kes, 0) as fee
      from public.payments as p
     where p.status = 'succeeded'
       and p.settled_at >= v_first::timestamp at time zone 'Africa/Nairobi'
  )
  select g.m,
         (select count(*)::integer from sold where sold.m = g.m and not sold.school),
         (select count(*)::integer from sold where sold.m = g.m and sold.school),
         (select coalesce(sum(sold.amount_kes), 0)::integer from sold where sold.m = g.m),
         (select coalesce(sum(sold.driverush_share_kes - case when sold.school then 0 else sold.fee end), 0)::numeric
            from sold where sold.m = g.m),
         (select coalesce(sum(sold.school_share_kes - sold.fee), 0)::numeric from sold where sold.m = g.m and sold.school),
         (select round(avg(sold.driverush_share_kes))::integer from sold where sold.m = g.m and sold.school)
    from (select (v_first + make_interval(months => i))::date as m from generate_series(0, v_months - 1) as i) as g
   order by g.m;
end;
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership)
-- Callers: the school's overview (session)
create or replace function public.school_enrolment_weeks(
  p_school_id uuid,
  p_branch_id uuid default null,
  p_weeks integer default 12
)
returns table (week date, joined integer, ended integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_enrolment_weeks(p_school_id, p_branch_id, p_weeks);
$$;

-- Access:  authenticated (school owner or DriveRush staff)
-- Guard:   school (the private body checks the owner; admins refused)
-- Callers: the school's overview, its report (session)
create or replace function public.school_revenue_months(p_school_id uuid, p_months integer default 6)
returns table (month date, passes integer, paid_kes integer, fees_kes numeric, earned_kes numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_revenue_months(p_school_id, p_months);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership; money for the owner and staff)
-- Callers: the school's Branches page, the console (session)
create or replace function public.school_branch_compare(p_school_id uuid, p_when text default 'current')
returns table (
  branch_id uuid,
  name text,
  is_active boolean,
  students integer,
  active_week integer,
  avg_readiness integer,
  theory_score integer,
  ready integer,
  passes integer,
  sold_kes integer,
  earned_kes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_branch_compare(p_school_id, p_when);
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   school (the private body checks membership; money for the owner and staff)
-- Callers: the school's Reports page and CSV, the console (session)
create or replace function public.school_report(p_school_id uuid, p_month date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.school_report(p_school_id, p_month);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (the private body checks)
-- Callers: the console's Growth page and overview (session)
create or replace function public.admin_conversion(p_days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_conversion(p_days);
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (the private body checks)
-- Callers: the console's Growth page (session)
create or replace function public.admin_revenue_months(p_months integer default 6)
returns table (
  month date,
  own_passes integer,
  school_passes integer,
  revenue_kes integer,
  driverush_kes numeric,
  schools_kes numeric,
  avg_school_cut integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_revenue_months(p_months);
$$;

revoke all on function private.school_enrolment_weeks(uuid, uuid, integer) from public;
revoke all on function private.school_revenue_months(uuid, integer) from public;
revoke all on function private.school_branch_compare(uuid, text) from public;
revoke all on function private.school_report(uuid, date) from public;
revoke all on function private.admin_conversion(integer) from public;
revoke all on function private.admin_revenue_months(integer) from public;
revoke all on function public.school_enrolment_weeks(uuid, uuid, integer) from public;
revoke all on function public.school_revenue_months(uuid, integer) from public;
revoke all on function public.school_branch_compare(uuid, text) from public;
revoke all on function public.school_report(uuid, date) from public;
revoke all on function public.admin_conversion(integer) from public;
revoke all on function public.admin_revenue_months(integer) from public;

comment on function private.school_enrolment_weeks(uuid, uuid, integer) is
  'New students a week and students whose pass ended or who left, Monday weeks (guarded; school members and staff).';
comment on function private.school_revenue_months(uuid, integer) is
  'Passes sold through the school a month, paid and earned after fees (guarded; the owner and staff only).';
comment on function private.school_branch_compare(uuid, text) is
  'Branch by branch: students, practised this week, readiness, theory, ready, passes; money for the owner and staff (guarded).';
comment on function private.school_report(uuid, date) is
  'One month of a school: enrolled, joined, practice, ready, theory, passes (money for the owner and staff), top 5, 5 to help, branches (guarded).';
comment on function private.admin_conversion(integer) is
  'Staff: the sign-up to paid funnel, offers by surface, buyers by channel, checkouts, schools for a period (guarded).';
comment on function private.admin_revenue_months(integer) is
  'Staff: passes, revenue, DriveRush''s and schools'' earnings and the average school cut, by month (guarded).';
comment on function public.school_enrolment_weeks(uuid, uuid, integer) is
  'New students a week, and those whose pass ended or who left, for the last weeks.';
comment on function public.school_revenue_months(uuid, integer) is
  'The owner''s money by month: passes sold, what learners paid, what the school earned after fees.';
comment on function public.school_branch_compare(uuid, text) is
  'The school''s branches side by side; money only for the owner.';
comment on function public.school_report(uuid, date) is
  'One month of the school, in plain figures; money only for the owner.';
comment on function public.admin_conversion(integer) is
  'Staff: how learners turn into paying ones over a period.';
comment on function public.admin_revenue_months(integer) is
  'Staff: money by month, own passes and school passes.';

-- ── supabase/schemas/ledger/functions/ledger_core.sql
-- ===================================================
-- FUNCTIONS: the ledger's core (books, charts, posting)
-- ===================================================

-- Accounts every book of a kind starts with. DriveRush's book is its own
-- accounts; a school's book is its statement with DriveRush and Paystack.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ledger_platform_book, private.ledger_school_book
create or replace function private.ledger_seed_chart(p_book_id uuid, p_school boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.ledger_accounts (book_id, code, name, type, normal_side, is_active)
  select p_book_id, a.code, a.name, a.type::public.ledger_account_type,
         a.side::public.ledger_side, a.active
    from (values
      -- DriveRush
      (false, '1010', 'Bank', 'asset', 'debit', true),
      (false, '1020', 'Paystack balance', 'asset', 'debit', true),
      (false, '2010', 'Unearned pass revenue', 'liability', 'credit', true),
      (false, '2030', 'VAT payable', 'liability', 'credit', false),
      (false, '3010', 'Retained earnings', 'equity', 'credit', true),
      (false, '4010', 'Pass revenue', 'revenue', 'credit', true),
      (false, '4020', 'Platform fees', 'revenue', 'credit', true),
      (false, '4030', 'Self-enrolment fees', 'revenue', 'credit', true),
      (false, '4090', 'Refunds', 'revenue', 'debit', true),
      (false, '5010', 'Payment processing fees', 'expense', 'debit', true),
      (false, '5020', 'Chargebacks and disputes', 'expense', 'debit', true),
      -- A school
      (true, '1010', 'Paid to your bank', 'asset', 'debit', true),
      (true, '1020', 'Due from Paystack', 'asset', 'debit', true),
      (true, '4010', 'Pass sales', 'revenue', 'credit', true),
      (true, '4020', 'Paystack fee covered by DriveRush', 'revenue', 'credit', true),
      (true, '4090', 'Refunds and chargebacks', 'revenue', 'debit', true),
      (true, '5010', 'DriveRush fee', 'expense', 'debit', true),
      (true, '5020', 'Paystack fees', 'expense', 'debit', true)
    ) as a(school, code, name, type, side, active)
   where a.school = p_school
  on conflict (book_id, code) do nothing;
$$;

-- DriveRush's own book, made with its chart the first time it is needed.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings, ledger reports
create or replace function private.ledger_platform_book()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.ledger_books where school_id is null;
  if v_id is null then
    insert into public.ledger_books (school_id, name) values (null, 'DriveRush')
    on conflict do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.ledger_books where school_id is null;
    end if;
    perform private.ledger_seed_chart(v_id, false);
  end if;
  return v_id;
end;
$$;

-- A school's book, made with its chart the first time it is needed.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings
create or replace function private.ledger_school_book(p_school_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.ledger_books where school_id = p_school_id;
  if v_id is null then
    insert into public.ledger_books (school_id, name)
    select s.id, s.name from public.schools as s where s.id = p_school_id
    on conflict (school_id) do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.ledger_books where school_id = p_school_id;
    end if;
    if v_id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    perform private.ledger_seed_chart(v_id, true);
  end if;
  return v_id;
end;
$$;

-- Whether the caller owns the school a book belongs to (row level security
-- on ledger_accounts, which has no school column of its own).
--
-- Access:  authenticated (evaluated as the caller inside policies)
-- Guard:   public (answers for the caller)
-- Callers: RLS policy on ledger_accounts
create or replace function private.owns_ledger_book(p_book_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ledger_books as b
     where b.id = p_book_id and b.school_id is not null
       and private.is_school_owner(b.school_id)
  );
$$;

-- The Nairobi date of a moment (books are kept in Kenyan days).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings
create or replace function private.nairobi_date(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_at at time zone 'Africa/Nairobi')::date;
$$;

-- Whether the month a date falls in is open for entries.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.post_entry, private.ledger_entry_date
create or replace function private.ledger_period_open(p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.ledger_periods as p
     where p.month = date_trunc('month', p_date)::date and p.closed_at is not null
  );
$$;

-- The date an event is booked on: its own, or today's when its month is
-- already closed (a late webhook after month end goes in the open month).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings
create or replace function private.ledger_entry_date(p_at timestamptz)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.ledger_period_open(private.nairobi_date(p_at))
              then private.nairobi_date(p_at)
              else private.nairobi_date(now()) end;
$$;

-- The one way into the ledger: an entry and its lines, in one go.
-- p_lines is [{ "code", "debit" | "credit", "payment_id", "branch_id",
-- "learner_user_id", "memo" }]; zero lines are left out. The same
-- p_key posts once: a second call returns the first entry. Balance is
-- checked here and again by a deferred trigger at commit.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: ledger postings, admin_post_adjustment, admin_reverse_entry
create or replace function private.post_entry(
  p_book_id uuid,
  p_entry_date date,
  p_kind public.journal_kind,
  p_memo text,
  p_source_type text,
  p_source_id uuid,
  p_key text,
  p_lines jsonb,
  p_actor uuid default null,
  p_reverses uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry uuid;
  v_school uuid;
  v_line jsonb;
  v_account uuid;
  v_debit numeric(14, 2);
  v_credit numeric(14, 2);
  v_total_debit numeric(14, 2) := 0;
  v_total_credit numeric(14, 2) := 0;
  v_count integer := 0;
begin
  select id into v_entry from public.journal_entries where idempotency_key = p_key;
  if v_entry is not null then
    return v_entry;
  end if;
  if not private.ledger_period_open(p_entry_date) then
    raise exception 'period_closed' using errcode = 'P0001';
  end if;
  select school_id into v_school from public.ledger_books where id = p_book_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_debit := round(coalesce((v_line ->> 'debit')::numeric, 0), 2);
    v_credit := round(coalesce((v_line ->> 'credit')::numeric, 0), 2);
    if v_debit < 0 or v_credit < 0 or (v_debit > 0 and v_credit > 0) then
      raise exception 'bad_line' using errcode = 'P0001';
    end if;
    continue when v_debit = 0 and v_credit = 0;
    v_total_debit := v_total_debit + v_debit;
    v_total_credit := v_total_credit + v_credit;
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then
    return null;
  end if;
  if v_count < 2 or v_total_debit <> v_total_credit then
    raise exception 'ledger_unbalanced' using errcode = 'P0001';
  end if;

  insert into public.journal_entries (
    book_id, school_id, entry_date, kind, memo, source_type, source_id,
    idempotency_key, reverses_entry_id, posted_by
  ) values (
    p_book_id, v_school, p_entry_date, p_kind, p_memo, p_source_type, p_source_id,
    p_key, p_reverses, p_actor
  )
  returning id into v_entry;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_debit := round(coalesce((v_line ->> 'debit')::numeric, 0), 2);
    v_credit := round(coalesce((v_line ->> 'credit')::numeric, 0), 2);
    continue when v_debit = 0 and v_credit = 0;
    select a.id into v_account from public.ledger_accounts as a
     where a.book_id = p_book_id and a.code = v_line ->> 'code' and a.is_active;
    if v_account is null then
      raise exception 'unknown_account' using errcode = 'P0001';
    end if;
    insert into public.journal_lines (
      entry_id, book_id, school_id, account_id, debit_kes, credit_kes,
      payment_id, branch_id, learner_user_id, memo
    ) values (
      v_entry, p_book_id, v_school, v_account, v_debit, v_credit,
      nullif(v_line ->> 'payment_id', '')::uuid, nullif(v_line ->> 'branch_id', '')::uuid,
      nullif(v_line ->> 'learner_user_id', '')::uuid, nullif(v_line ->> 'memo', '')
    );
  end loop;
  return v_entry;
end;
$$;

revoke all on function private.ledger_seed_chart(uuid, boolean) from public;
revoke all on function private.owns_ledger_book(uuid) from public;
revoke all on function private.ledger_platform_book() from public;
revoke all on function private.ledger_school_book(uuid) from public;
revoke all on function private.nairobi_date(timestamptz) from public;
revoke all on function private.ledger_period_open(date) from public;
revoke all on function private.ledger_entry_date(timestamptz) from public;
revoke all on function private.post_entry(uuid, date, public.journal_kind, text, text, uuid, text, jsonb, uuid, uuid) from public;
grant execute on function private.ledger_seed_chart(uuid, boolean) to service_role;
grant execute on function private.owns_ledger_book(uuid) to service_role;
grant execute on function private.ledger_platform_book() to service_role;
grant execute on function private.ledger_school_book(uuid) to service_role;
grant execute on function private.nairobi_date(timestamptz) to service_role;
grant execute on function private.ledger_period_open(date) to service_role;
grant execute on function private.ledger_entry_date(timestamptz) to service_role;
grant execute on function private.post_entry(uuid, date, public.journal_kind, text, text, uuid, text, jsonb, uuid, uuid) to service_role;

comment on function private.ledger_seed_chart(uuid, boolean) is
  'Gives a book its chart of accounts (DriveRush''s, or a school''s statement accounts).';
comment on function private.ledger_platform_book() is
  'DriveRush''s ledger book, made with its chart the first time.';
comment on function private.ledger_school_book(uuid) is
  'A school''s ledger book, made with its chart the first time.';
comment on function private.owns_ledger_book(uuid) is
  'Whether the caller owns the school of this ledger book.';
comment on function private.nairobi_date(timestamptz) is
  'The Africa/Nairobi date of a moment.';
comment on function private.ledger_period_open(date) is
  'Whether the accounting month of a date is open.';
comment on function private.ledger_entry_date(timestamptz) is
  'The date an event is booked on: its own Nairobi date, or today when its month is closed.';
comment on function private.post_entry(uuid, date, public.journal_kind, text, text, uuid, text, jsonb, uuid, uuid) is
  'Posts one balanced journal entry with its lines, once per key; the only way into the ledger.';

-- ── supabase/schemas/ledger/functions/ledger_postings.sql
-- ===================================================
-- FUNCTIONS: what each money event posts (docs/schools/payments.md, "The books")
-- ===================================================
-- KES, two decimals. A school pass is split at Paystack: DriveRush's share
-- never passes through the school, the school's share never passes through
-- DriveRush (DriveRush books only its share, as an agent for the rest), and
-- Paystack's fee comes out of the school's share (bearer: subaccount). On
-- DriveRush's own pass, DriveRush pays the fee.

-- A payment settled: the sale in DriveRush's book (its share, unearned
-- until the pass's days pass) and, for a school pass, in the school's.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: trigger on payments (status succeeded)
create or replace function private.ledger_post_sale(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_fee numeric(14, 2);
  v_date date;
  v_school_name text;
  v_deal integer;
  v_price integer;
begin
  select * into v_pay from public.payments where id = p_payment_id;
  if v_pay.id is null or v_pay.status <> 'succeeded' then
    return;
  end if;
  v_fee := round(coalesce(v_pay.fee_kes, 0), 2);
  v_date := private.ledger_entry_date(coalesce(v_pay.settled_at, now()));

  if v_pay.school_id is null then
    -- DriveRush's own pass: the learner's money waits at Paystack, less
    -- its fee; all of it is unearned until the pass's days pass.
    perform private.post_entry(
      private.ledger_platform_book(), v_date, 'sale',
      format('Pass sold, KES %s', v_pay.amount_kes), 'payment', v_pay.id,
      'sale:platform:' || v_pay.id,
      jsonb_build_array(
        jsonb_build_object('code', '1020', 'debit', v_pay.amount_kes - v_fee,
                           'payment_id', v_pay.id, 'learner_user_id', v_pay.payer_user_id),
        jsonb_build_object('code', '5010', 'debit', v_fee, 'payment_id', v_pay.id),
        jsonb_build_object('code', '2010', 'credit', v_pay.amount_kes, 'payment_id', v_pay.id)
      ));
    return;
  end if;

  select name into v_school_name from public.schools where id = v_pay.school_id;
  v_deal := v_pay.driverush_share_kes - v_pay.self_enrol_fee_kes + v_pay.self_enrol_cover_kes;
  v_price := v_pay.amount_kes - v_pay.self_enrol_fee_kes;
  if v_pay.self_enrol_fee_kes = 0 then
    -- DriveRush's share of a school pass: unearned platform fee.
    perform private.post_entry(
      private.ledger_platform_book(), v_date, 'sale',
      format('Platform fee on a %s pass, KES %s', coalesce(v_school_name, 'school'), v_pay.driverush_share_kes),
      'payment', v_pay.id, 'sale:platform:' || v_pay.id,
      jsonb_build_array(
        jsonb_build_object('code', '1020', 'debit', v_pay.driverush_share_kes,
                           'payment_id', v_pay.id, 'branch_id', v_pay.branch_id,
                           'learner_user_id', v_pay.payer_user_id),
        jsonb_build_object('code', '2010', 'credit', v_pay.driverush_share_kes, 'payment_id', v_pay.id)
      ));
  else
    -- A learner who joined by themselves (owner, 2026-12-05): the deal's
    -- share is unearned platform fee as usual; the self-enrolment fee is
    -- earned now (it pays for the enrolment, and a school pass is never
    -- refunded), less the part left with the school for Paystack's fee.
    perform private.post_entry(
      private.ledger_platform_book(), v_date, 'sale',
      format('Platform fee on a %s pass, KES %s, and a self-enrolment fee, KES %s',
             coalesce(v_school_name, 'school'), v_deal, v_pay.self_enrol_fee_kes),
      'payment', v_pay.id, 'sale:platform:' || v_pay.id,
      jsonb_build_array(
        jsonb_build_object('code', '1020', 'debit', v_pay.driverush_share_kes,
                           'payment_id', v_pay.id, 'branch_id', v_pay.branch_id,
                           'learner_user_id', v_pay.payer_user_id),
        jsonb_build_object('code', '5010', 'debit', v_pay.self_enrol_cover_kes,
                           'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
        jsonb_build_object('code', '2010', 'credit', v_deal, 'payment_id', v_pay.id),
        jsonb_build_object('code', '4030', 'credit', v_pay.self_enrol_fee_kes,
                           'payment_id', v_pay.id, 'branch_id', v_pay.branch_id)
      ));
  end if;
  -- The school's statement: its price, DriveRush's fee, Paystack's fee, and
  -- the rest due to the school from Paystack. A self-enrolment fee is never
  -- the school's sale; only the part DriveRush left for Paystack's fee shows.
  perform private.post_entry(
    private.ledger_school_book(v_pay.school_id), v_date, 'sale',
    format('Pass sold, KES %s', v_price), 'payment', v_pay.id,
    'sale:school:' || v_pay.id,
    jsonb_build_array(
      jsonb_build_object('code', '1020', 'debit', v_pay.school_share_kes - v_fee,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id,
                         'learner_user_id', v_pay.payer_user_id),
      jsonb_build_object('code', '5010', 'debit', v_deal,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
      jsonb_build_object('code', '5020', 'debit', v_fee,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
      jsonb_build_object('code', '4010', 'credit', v_price,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
      jsonb_build_object('code', '4020', 'credit', v_pay.self_enrol_cover_kes,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id)
    ));
end;
$$;

-- A pass from a payment started: DriveRush's share is earned over its days
-- (a self-enrolment fee was earned at the sale, so only the deal's share).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: trigger on learner_subscriptions (insert with a payment)
create or replace function private.ledger_open_schedule(p_subscription_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.revenue_schedules (payment_id, revenue_code, amount_kes, starts_at, ends_at)
  select p.id, case when p.school_id is null then '4010' else '4020' end,
         p.driverush_share_kes - p.self_enrol_fee_kes + p.self_enrol_cover_kes,
         s.starts_at, s.ends_at
    from public.learner_subscriptions as s
    join public.payments as p on p.id = s.payment_id
   where s.id = p_subscription_id
     and p.driverush_share_kes - p.self_enrol_fee_kes + p.self_enrol_cover_kes > 0
  on conflict (payment_id) do nothing;
$$;

-- A settled payment refunded. DriveRush's own pass (a refund staff made):
-- the unearned part comes off the liability, the earned part is a refund
-- against revenue. A school pass is never refunded by DriveRush (owner,
-- 2026-11-28); one that comes back anyway (a dispute, a chargeback) is a
-- loss on DriveRush's share and comes off the school's due, flagged for
-- staff to follow up.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: trigger on payments (succeeded to refunded)
create or replace function private.ledger_post_refund(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_sched public.revenue_schedules;
  v_earned numeric(14, 2);
  v_unearned numeric(14, 2);
  v_fee numeric(14, 2);
  v_deal integer;
  v_self numeric(14, 2);
  v_date date := private.ledger_entry_date(now());
begin
  select * into v_pay from public.payments where id = p_payment_id;
  if v_pay.id is null or v_pay.status <> 'refunded' then
    return;
  end if;
  v_fee := round(coalesce(v_pay.fee_kes, 0), 2);
  -- Earn up to today first, so the split between earned and unearned is right.
  perform private.ledger_recognise(private.nairobi_date(now()));
  select * into v_sched from public.revenue_schedules where payment_id = v_pay.id for update;
  -- A self-enrolment fee was earned at the sale: it comes back off as a
  -- refund against revenue, net of the part left with the school.
  v_self := v_pay.self_enrol_fee_kes - v_pay.self_enrol_cover_kes;
  v_deal := v_pay.driverush_share_kes - v_self;
  v_earned := coalesce(v_sched.recognised_kes, v_deal);
  v_unearned := v_deal - v_earned;
  update public.revenue_schedules set status = 'stopped', updated_at = now()
   where payment_id = v_pay.id and status <> 'stopped';

  if v_pay.school_id is null then
    perform private.post_entry(
      private.ledger_platform_book(), v_date, 'refund',
      format('Pass refunded, KES %s', v_pay.amount_kes), 'payment', v_pay.id,
      'refund:platform:' || v_pay.id,
      jsonb_build_array(
        jsonb_build_object('code', '2010', 'debit', v_unearned, 'payment_id', v_pay.id),
        jsonb_build_object('code', '4090', 'debit', v_earned, 'payment_id', v_pay.id),
        jsonb_build_object('code', '1020', 'credit', v_pay.amount_kes,
                           'payment_id', v_pay.id, 'learner_user_id', v_pay.payer_user_id)
      ));
    return;
  end if;

  perform private.post_entry(
    private.ledger_platform_book(), v_date, 'chargeback',
    'School pass reversed at Paystack (dispute or refund): follow up', 'payment', v_pay.id,
    'chargeback:platform:' || v_pay.id,
    jsonb_build_array(
      jsonb_build_object('code', '2010', 'debit', v_unearned, 'payment_id', v_pay.id),
      jsonb_build_object('code', '5020', 'debit', v_earned, 'payment_id', v_pay.id),
      jsonb_build_object('code', '4090', 'debit', v_self, 'payment_id', v_pay.id),
      jsonb_build_object('code', '1020', 'credit', v_pay.driverush_share_kes,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id)
    ));
  perform private.post_entry(
    private.ledger_school_book(v_pay.school_id), v_date, 'chargeback',
    'Pass reversed at Paystack (dispute or refund)', 'payment', v_pay.id,
    'chargeback:school:' || v_pay.id,
    jsonb_build_array(
      jsonb_build_object('code', '4090', 'debit', v_pay.school_share_kes - v_fee,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id),
      jsonb_build_object('code', '1020', 'credit', v_pay.school_share_kes - v_fee,
                         'payment_id', v_pay.id, 'branch_id', v_pay.branch_id)
    ));
end;
$$;

-- Earns what each running pass has earned by the end of p_as_of (Nairobi),
-- straight-line over its own days, in one entry: unearned to revenue.
-- Running it again the same day posts only what is new; a missed night is
-- caught up the next. Returns how many passes moved.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: nightly job (server, service role), private.ledger_post_refund
create or replace function private.ledger_recognise(p_as_of date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until timestamptz := ((p_as_of + 1)::timestamp at time zone 'Africa/Nairobi');
  v_own numeric(14, 2);
  v_fees numeric(14, 2);
  v_count integer;
begin
  -- What each running pass has earned by then, and the move since last time.
  with due as (
    select r.id, r.revenue_code as code, r.recognised_kes as before,
           case
             when v_until >= r.ends_at then r.amount_kes
             when v_until <= r.starts_at then 0::numeric
             else least(r.amount_kes, round(r.amount_kes
                    * extract(epoch from (v_until - r.starts_at))
                    / extract(epoch from (r.ends_at - r.starts_at)), 2))
           end as target
      from public.revenue_schedules as r
     where r.status = 'running'
     for update of r
  ),
  moved as (
    update public.revenue_schedules as r
       set recognised_kes = d.target,
           status = case when d.target >= r.amount_kes then 'done' else 'running' end,
           updated_at = now()
      from due as d
     where r.id = d.id and d.target > d.before
    returning d.code, d.target - d.before as delta
  )
  select count(*)::integer,
         coalesce(sum(m.delta) filter (where m.code = '4010'), 0),
         coalesce(sum(m.delta) filter (where m.code = '4020'), 0)
    into v_count, v_own, v_fees
    from moved as m;
  if v_count = 0 then
    return 0;
  end if;

  perform private.post_entry(
    private.ledger_platform_book(), private.ledger_entry_date(v_until - interval '1 second'),
    'recognition', format('Revenue earned to %s (%s passes)', p_as_of, v_count),
    'schedule', null, 'recognition:' || p_as_of || ':' || txid_current() || ':' || clock_timestamp(),
    jsonb_build_array(
      jsonb_build_object('code', '2010', 'debit', v_own + v_fees),
      jsonb_build_object('code', '4010', 'credit', v_own),
      jsonb_build_object('code', '4020', 'credit', v_fees)
    ));
  return v_count;
end;
$$;

-- A payout Paystack made to a bank (DriveRush's, or a school's subaccount):
-- recorded once, posted as cash leaving Paystack for the bank, and checked
-- against the sales it pays out when Paystack lists them. Returns its id.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: nightly job (server, service role)
create or replace function private.ledger_record_settlement(
  p_paystack_id text,
  p_subaccount_code text,
  p_amount_kes numeric,
  p_fees_kes numeric,
  p_settled_on date,
  p_status text,
  p_payment_refs text[],
  p_raw jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_id uuid;
  v_entry uuid;
  v_expected numeric(14, 2);
  v_book uuid;
begin
  if nullif(btrim(coalesce(p_subaccount_code, '')), '') is not null then
    select ps.school_id into v_school from public.school_payment_settings as ps
     where ps.paystack_subaccount_code = p_subaccount_code
        or ps.pending_subaccount_code = p_subaccount_code
     limit 1;
    if v_school is null then
      -- An old subaccount: the school its payments went to.
      select p.school_id into v_school from public.payments as p
       where p.provider_ref = any (coalesce(p_payment_refs, '{}')) and p.school_id is not null
       limit 1;
    end if;
    if v_school is null then
      raise exception 'unknown_subaccount' using errcode = 'P0001';
    end if;
  end if;

  select id into v_id from public.paystack_settlements
   where paystack_id = p_paystack_id and school_id is not distinct from v_school;
  if v_id is not null then
    return v_id;
  end if;

  if coalesce(array_length(p_payment_refs, 1), 0) > 0 then
    select round(sum(case
             when v_school is null and p.school_id is null then p.amount_kes - coalesce(p.fee_kes, 0)
             when v_school is null then p.driverush_share_kes
             else p.school_share_kes - coalesce(p.fee_kes, 0)
           end), 2)
      into v_expected
      from public.payments as p
     where p.provider_ref = any (p_payment_refs)
       and (v_school is null or p.school_id = v_school);
  end if;

  insert into public.paystack_settlements (
    paystack_id, school_id, subaccount_code, amount_kes, fees_kes, settled_on,
    status, expected_kes, payment_refs, raw
  ) values (
    p_paystack_id, v_school, nullif(btrim(coalesce(p_subaccount_code, '')), ''),
    round(p_amount_kes, 2), round(coalesce(p_fees_kes, 0), 2), p_settled_on,
    p_status, v_expected, coalesce(p_payment_refs, '{}'), p_raw
  )
  returning id into v_id;

  if p_status = 'success' and p_amount_kes > 0 then
    v_book := case when v_school is null then private.ledger_platform_book()
                   else private.ledger_school_book(v_school) end;
    v_entry := private.post_entry(
      v_book, private.ledger_entry_date((p_settled_on + 1)::timestamp at time zone 'Africa/Nairobi' - interval '1 second'),
      'payout', format('Paystack paid out KES %s to the bank', round(p_amount_kes, 2)),
      'settlement', v_id, 'payout:' || v_book || ':' || p_paystack_id,
      jsonb_build_array(
        jsonb_build_object('code', '1010', 'debit', round(p_amount_kes, 2)),
        jsonb_build_object('code', '1020', 'credit', round(p_amount_kes, 2))
      ));
    update public.paystack_settlements set entry_id = v_entry where id = v_id;
  end if;
  return v_id;
end;
$$;

revoke all on function private.ledger_post_sale(uuid) from public;
revoke all on function private.ledger_open_schedule(uuid) from public;
revoke all on function private.ledger_post_refund(uuid) from public;
revoke all on function private.ledger_recognise(date) from public;
revoke all on function private.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) from public;
grant execute on function private.ledger_post_sale(uuid) to service_role;
grant execute on function private.ledger_open_schedule(uuid) to service_role;
grant execute on function private.ledger_post_refund(uuid) to service_role;
grant execute on function private.ledger_recognise(date) to service_role;
grant execute on function private.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) to service_role;

comment on function private.ledger_post_sale(uuid) is
  'Posts a settled payment: DriveRush''s share as unearned revenue, and the school''s statement for a school pass.';
comment on function private.ledger_open_schedule(uuid) is
  'Starts earning a paid pass''s DriveRush share over the pass''s own days.';
comment on function private.ledger_post_refund(uuid) is
  'Posts a refunded payment: a refund of an own pass, or a chargeback on a school pass (flagged).';
comment on function private.ledger_recognise(date) is
  'Nightly: moves what passes earned by the end of a Nairobi day from unearned to revenue.';
comment on function private.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) is
  'Nightly: records a Paystack payout once and posts it from Paystack to the bank, checked against its sales.';

-- Public wrappers the nightly job calls through the Data API (service role).

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: nightly job (server, service role)
create or replace function public.ledger_recognise(p_as_of date)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select private.ledger_recognise(p_as_of);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: nightly job (server, service role)
create or replace function public.ledger_record_settlement(
  p_paystack_id text,
  p_subaccount_code text,
  p_amount_kes numeric,
  p_fees_kes numeric,
  p_settled_on date,
  p_status text,
  p_payment_refs text[],
  p_raw jsonb
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.ledger_record_settlement(p_paystack_id, p_subaccount_code, p_amount_kes,
                                          p_fees_kes, p_settled_on, p_status, p_payment_refs, p_raw);
$$;

revoke all on function public.ledger_recognise(date) from public;
revoke all on function public.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) from public;
grant execute on function public.ledger_recognise(date) to service_role;
grant execute on function public.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) to service_role;

comment on function public.ledger_recognise(date) is
  'Nightly: moves what passes earned by the end of a Nairobi day from unearned to revenue.';
comment on function public.ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb) is
  'Nightly: records a Paystack payout once and posts it from Paystack to the bank.';

-- ── supabase/schemas/ledger/functions/ledger_admin.sql
-- ===================================================
-- FUNCTIONS: the ledger for DriveRush staff and school owners
-- ===================================================
-- Writes are DriveRush su's alone (adjusting entries, reversals, closing
-- and reopening months). Reads are security invoker: row level security on
-- the ledger tables decides the book (staff every book, a school's owner
-- their school's, nobody else any).

-- An adjusting entry by hand: it must balance, needs a reason, and is never
-- dated in a closed month. Lines as private.post_entry takes them.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_post_adjustment(
  p_book_id uuid,
  p_entry_date date,
  p_memo text,
  p_lines jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry uuid;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ledger_books where id = p_book_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if char_length(btrim(coalesce(p_memo, ''))) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if p_entry_date > private.nairobi_date(now()) then
    raise exception 'future_date' using errcode = 'P0001';
  end if;
  v_entry := private.post_entry(
    p_book_id, p_entry_date, 'adjustment', btrim(p_memo), 'manual', null,
    'manual:' || gen_random_uuid(), p_lines, auth.uid());
  if v_entry is null then
    raise exception 'ledger_unbalanced' using errcode = 'P0001';
  end if;
  return v_entry;
end;
$$;

-- Reverses an entry: the same lines on the other side, today, once.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_reverse_entry(p_entry_id uuid, p_memo text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.journal_entries;
  v_lines jsonb;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_entry from public.journal_entries where id = p_entry_id;
  if v_entry.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_entry.kind = 'reversal' then
    raise exception 'cannot_reverse_reversal' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_memo, ''))) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select jsonb_agg(jsonb_build_object(
           'code', a.code, 'debit', l.credit_kes, 'credit', l.debit_kes,
           'payment_id', l.payment_id, 'branch_id', l.branch_id,
           'learner_user_id', l.learner_user_id))
    into v_lines
    from public.journal_lines as l
    join public.ledger_accounts as a on a.id = l.account_id
   where l.entry_id = p_entry_id;
  return private.post_entry(
    v_entry.book_id, private.nairobi_date(now()), 'reversal', btrim(p_memo), 'entry',
    p_entry_id, 'reversal:' || p_entry_id, v_lines, auth.uid(), p_entry_id);
end;
$$;

-- Closes a month: no entry may be dated inside it after this.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_close_period(p_month date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_month >= date_trunc('month', private.nairobi_date(now()))::date then
    raise exception 'month_not_over' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 2 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  insert into public.ledger_periods (month, closed_at, closed_by, close_reason)
  values (v_month, now(), auth.uid(), btrim(p_reason))
  on conflict (month) do update
    set closed_at = now(), closed_by = auth.uid(), close_reason = btrim(p_reason),
        updated_at = now()
  where public.ledger_periods.closed_at is null;
end;
$$;

-- Opens a closed month again, with the reason kept.
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console (session)
create or replace function private.admin_reopen_period(p_month date, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  update public.ledger_periods
     set closed_at = null, reopened_at = now(), reopened_by = auth.uid(),
         reopen_reason = btrim(p_reason), updated_at = now()
   where month = date_trunc('month', p_month)::date and closed_at is not null;
  if not found then
    raise exception 'not_closed' using errcode = 'P0001';
  end if;
end;
$$;

-- What a refund needs from Paystack: the payment's reference, handed only to
-- DriveRush su (read live from user_roles, so a revoked su is refused at
-- once, whatever their session token says), and only for a settled payment
-- of DriveRush's own pass: a pass bought through a school is never refunded
-- by DriveRush (owner, 2026-11-30).
--
-- Access:  authenticated (DriveRush su)
-- Guard:   su (private.is_su)
-- Callers: DriveRush console's Refund (session), then Paystack
create or replace function private.admin_refund_reference(p_payment_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.payments;
begin
  if not private.is_su() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v from public.payments as p where p.id = p_payment_id;
  if v.id is null or v.status <> 'succeeded' or v.provider_ref is null then
    raise exception 'not_refundable' using errcode = 'P0001';
  end if;
  if v.school_id is not null then
    raise exception 'school_pass_not_refunded' using errcode = 'P0001';
  end if;
  return v.provider_ref;
end;
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console's Refund (session)
create or replace function public.admin_refund_reference(p_payment_id uuid)
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select private.admin_refund_reference(p_payment_id);
$$;

-- The trial balance of a book on a date: every account's debits, credits
-- and balance (on its normal side). Rows the caller may not read are not
-- counted (row level security), so another book comes back empty.
--
-- Access:  authenticated (staff: any book; a school owner: their school's)
-- Guard:   public (security invoker: row level security picks the book)
-- Callers: DriveRush console, school dashboard (session)
create or replace function public.ledger_trial_balance(p_book_id uuid, p_as_of date)
returns table (
  code text,
  name text,
  type public.ledger_account_type,
  normal_side public.ledger_side,
  debit_kes numeric,
  credit_kes numeric,
  balance_kes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.code, a.name, a.type, a.normal_side,
         coalesce(sum(l.debit_kes), 0), coalesce(sum(l.credit_kes), 0),
         case when a.normal_side = 'debit'
              then coalesce(sum(l.debit_kes), 0) - coalesce(sum(l.credit_kes), 0)
              else coalesce(sum(l.credit_kes), 0) - coalesce(sum(l.debit_kes), 0) end
    from public.ledger_accounts as a
    left join public.journal_lines as l
      on l.account_id = a.id
     and exists (select 1 from public.journal_entries as e
                  where e.id = l.entry_id and e.entry_date <= p_as_of)
   where a.book_id = p_book_id
   group by a.id, a.code, a.name, a.type, a.normal_side
   order by a.code;
$$;

-- Every account's movements per month (the income statement by month, and
-- the activity behind each balance).
--
-- Access:  authenticated (staff: any book; a school owner: their school's)
-- Guard:   public (security invoker: row level security picks the book)
-- Callers: DriveRush console, school dashboard (session)
create or replace function public.ledger_monthly(p_book_id uuid, p_from date, p_to date)
returns table (
  month date,
  code text,
  name text,
  type public.ledger_account_type,
  debit_kes numeric,
  credit_kes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select date_trunc('month', e.entry_date)::date, a.code, a.name, a.type,
         sum(l.debit_kes), sum(l.credit_kes)
    from public.journal_lines as l
    join public.journal_entries as e on e.id = l.entry_id
    join public.ledger_accounts as a on a.id = l.account_id
   where l.book_id = p_book_id and e.entry_date between p_from and p_to
   group by 1, a.code, a.name, a.type
   order by 1, a.code;
$$;

-- Public wrappers for the su writes.

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_post_adjustment(
  p_book_id uuid,
  p_entry_date date,
  p_memo text,
  p_lines jsonb
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_post_adjustment(p_book_id, p_entry_date, p_memo, p_lines);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_reverse_entry(p_entry_id uuid, p_memo text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_reverse_entry(p_entry_id, p_memo);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_close_period(p_month date, p_reason text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_close_period(p_month, p_reason);
$$;

-- Access:  authenticated (DriveRush su)
-- Guard:   su (the private body checks private.is_su)
-- Callers: DriveRush console (session)
create or replace function public.admin_reopen_period(p_month date, p_reason text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_reopen_period(p_month, p_reason);
$$;

revoke all on function private.admin_post_adjustment(uuid, date, text, jsonb) from public;
revoke all on function private.admin_reverse_entry(uuid, text) from public;
revoke all on function private.admin_close_period(date, text) from public;
revoke all on function private.admin_reopen_period(date, text) from public;
revoke all on function private.admin_refund_reference(uuid) from public;
revoke all on function public.admin_refund_reference(uuid) from public;
revoke all on function public.admin_post_adjustment(uuid, date, text, jsonb) from public;
revoke all on function public.admin_reverse_entry(uuid, text) from public;
revoke all on function public.admin_close_period(date, text) from public;
revoke all on function public.admin_reopen_period(date, text) from public;
revoke all on function public.ledger_trial_balance(uuid, date) from public;
revoke all on function public.ledger_monthly(uuid, date, date) from public;
grant execute on function private.admin_post_adjustment(uuid, date, text, jsonb) to service_role;
grant execute on function private.admin_reverse_entry(uuid, text) to service_role;
grant execute on function private.admin_close_period(date, text) to service_role;
grant execute on function private.admin_reopen_period(date, text) to service_role;
grant execute on function private.admin_refund_reference(uuid) to service_role;
grant execute on function public.admin_refund_reference(uuid) to service_role;
grant execute on function public.admin_post_adjustment(uuid, date, text, jsonb) to service_role;
grant execute on function public.admin_reverse_entry(uuid, text) to service_role;
grant execute on function public.admin_close_period(date, text) to service_role;
grant execute on function public.admin_reopen_period(date, text) to service_role;
grant execute on function public.ledger_trial_balance(uuid, date) to service_role;
grant execute on function public.ledger_monthly(uuid, date, date) to service_role;

comment on function private.admin_post_adjustment(uuid, date, text, jsonb) is
  'DriveRush su: a balanced adjusting entry with a reason, never in a closed month.';
comment on function public.admin_post_adjustment(uuid, date, text, jsonb) is
  'DriveRush su: a balanced adjusting entry with a reason, never in a closed month.';
comment on function private.admin_reverse_entry(uuid, text) is
  'DriveRush su: reverses an entry today (each entry once).';
comment on function public.admin_reverse_entry(uuid, text) is
  'DriveRush su: reverses an entry today (each entry once).';
comment on function private.admin_close_period(date, text) is
  'DriveRush su: closes a past month to new entries.';
comment on function public.admin_close_period(date, text) is
  'DriveRush su: closes a past month to new entries.';
comment on function private.admin_reopen_period(date, text) is
  'DriveRush su: reopens a closed month, with a reason.';
comment on function public.admin_reopen_period(date, text) is
  'DriveRush su: reopens a closed month, with a reason.';
comment on function public.ledger_trial_balance(uuid, date) is
  'A book''s trial balance on a date (row level security picks the book).';
comment on function public.ledger_monthly(uuid, date, date) is
  'A book''s debits and credits per account per month (row level security picks the book).';

comment on function private.admin_refund_reference(uuid) is
  'Paystack''s reference for refunding a settled payment of DriveRush''s own pass: su only (read live), never a school''s pass.';
comment on function public.admin_refund_reference(uuid) is
  'Paystack''s reference for refunding a settled payment of DriveRush''s own pass: su only (read live), never a school''s pass.';

-- ── supabase/schemas/promos/functions/promos.sql
-- ===================================================
-- FUNCTIONS: promotions (exclusive liveries and ads)
-- ===================================================
-- Staff write advertisers, promos and placements directly (row level
-- security: private.is_staff), like school liveries. The rules a row alone
-- cannot hold live in triggers here: at most 5 exclusive liveries live at
-- once (`livery_cap`), a promotion switched on only when it has its
-- pictures (`promo_incomplete`), never deleted once it has been on
-- (`promo_was_live`), and every change written to promo_audit_events.
--
-- active_promos() is the one thing the app reads: the promotions shown now,
-- public fields and bucket-qualified media paths only.

-- How many exclusive liveries may be live at the same moment (owner,
-- 2026-12-03). Mirrored by LIVERY_CAP in app/lib/promos/types.ts.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.promos_before_write
create or replace function private.promo_livery_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 5;
$$;

-- The media key a slot draws.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.promo_ready, private.active_promos
create or replace function private.promo_slot_media(p_slot public.promo_slot)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_slot
    when 'billboard' then 'billboard'
    when 'shop_board' then 'shop_board'
    when 'roof_board' then 'top_board'
    when 'board_room_banner' then 'banner'
    when 'lesson_card' then 'logo'
  end;
$$;

-- A { path, ... } reference with its path prefixed by its bucket, or null.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.promo_media_out
create or replace function private.promo_ref_out(p_ref jsonb, p_bucket text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_ref) = 'object' and p_ref ? 'path'
    then p_ref || jsonb_build_object('path', p_bucket || '/' || (p_ref ->> 'path'))
  end;
$$;

-- A promotion's pictures as the app draws them: every path prefixed by its
-- bucket (`promo-media/...` or, for use_school_livery, the school's
-- `school-media/...` wrap and roof board).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.active_promos, private.promo_ready
create or replace function private.promo_media_out(p_promo public.promos)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with school_livery as (
    select l.paint -> 'saloon' as wrap, l.top_board
      from public.advertisers as a
      join public.school_liveries as l on l.school_id = a.school_id and l.status = 'live'
     where p_promo.use_school_livery and a.id = p_promo.advertiser_id
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'wrap', case
      when p_promo.use_school_livery then (
        select jsonb_build_object('hi', 'school-media/' || (sl.wrap ->> 'hi'), 'lo', 'school-media/' || (sl.wrap ->> 'lo'))
          from school_livery as sl where sl.wrap ? 'hi' and sl.wrap ? 'lo')
      when p_promo.media ? 'wrap' then jsonb_build_object(
        'hi', 'promo-media/' || (p_promo.media #>> '{wrap,hi}'),
        'lo', 'promo-media/' || (p_promo.media #>> '{wrap,lo}'))
    end,
    'top_board', case
      when p_promo.use_school_livery then (
        select private.promo_ref_out(sl.top_board, 'school-media') from school_livery as sl)
      else private.promo_ref_out(p_promo.media -> 'top_board', 'promo-media')
    end,
    'billboard', private.promo_ref_out(p_promo.media -> 'billboard', 'promo-media'),
    'shop_board', private.promo_ref_out(p_promo.media -> 'shop_board', 'promo-media'),
    'logo', private.promo_ref_out(p_promo.media -> 'logo', 'promo-media'),
    'banner', private.promo_ref_out(p_promo.media -> 'banner', 'promo-media')
  )) || coalesce((
    -- The other vehicles' wraps (wrap_hatchback, wrap_suv, ...), a company's
    -- own; a school's promotion wears the school's whole livery in the app.
    select jsonb_object_agg(k, jsonb_build_object(
             'hi', 'promo-media/' || (p_promo.media -> k ->> 'hi'),
             'lo', 'promo-media/' || (p_promo.media -> k ->> 'lo')))
      from jsonb_object_keys(p_promo.media) as k
     where k like 'wrap\_%' and not p_promo.use_school_livery
  ), '{}'::jsonb);
$$;

-- Ready to be switched on: a livery has a saloon wrap (its own, or the
-- school's live one); an ad has a placement switched on with its picture.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.promos_before_write
create or replace function private.promo_ready(p_promo public.promos)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case p_promo.kind
    when 'livery' then private.promo_media_out(p_promo) ? 'wrap'
    else exists (
      select 1 from public.promo_placements as pl
       where pl.promo_id = p_promo.id and pl.active
         and p_promo.media ? private.promo_slot_media(pl.slot)
    )
  end;
$$;

-- Access:  anon (anyone, guests included)
-- Guard:   public (only promotions shown now; never the deal or contacts)
-- Callers: web root loader and /api/promos (server, cached)
create or replace function private.active_promos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(x.j order by x.weight desc, x.title), '[]'::jsonb)
    from (
      select p.weight, p.title, jsonb_build_object(
          'id', p.id,
          'slug', p.slug,
          'kind', p.kind,
          'title', p.title,
          'colours', jsonb_build_object('paint', p.paint, 'ink', p.ink),
          'weight', p.weight,
          'media', m.media,
          'placements', pl.slots,
          'school', s.school
        ) as j
        from public.promos as p
        join public.advertisers as a on a.id = p.advertiser_id
        cross join lateral (select private.promo_media_out(p) as media) as m
        cross join lateral (
          select coalesce(jsonb_agg(x.slot order by x.slot), '[]'::jsonb) as slots
            from public.promo_placements as x
           where x.promo_id = p.id and x.active
             and m.media ? private.promo_slot_media(x.slot)
        ) as pl
        cross join lateral (
          select case when a.kind = 'school' then (
            select jsonb_build_object('slug', sc.slug, 'name', sc.name)
              from public.schools as sc where sc.id = a.school_id
          ) end as school
        ) as s
       where p.active
         and p.archived_at is null
         and a.archived_at is null
         and p.starts_at <= now()
         and (p.ends_at is null or p.ends_at > now())
         and case p.kind
               when 'livery' then m.media ? 'wrap'
               else jsonb_array_length(pl.slots) > 0
             end
    ) as x;
$$;

-- Access:  anon (anyone, guests included)
-- Guard:   public (the private body returns only public data)
-- Callers: web root loader and /api/promos (server, cached)
create or replace function public.active_promos()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.active_promos();
$$;

-- ── Triggers ───────────────────────────────────────────────────────────

-- Before a promotion is written: archiving switches it off; a school's
-- livery may be lent only to that school's own promotion; switching on
-- needs its pictures and a live advertiser, and stamps first_active_at;
-- and no moment may have more than 5 exclusive liveries live
-- (`livery_cap`), counting every livery switched on, not archived and not
-- yet over whose dates meet this one's.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on promos
create or replace function private.promos_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_adv public.advertisers;
  v_from timestamptz;
  v_at timestamptz;
  v_live integer;
begin
  if new.archived_at is not null then
    new.active := false;
  end if;
  if tg_op = 'UPDATE' and (new.kind <> old.kind or new.advertiser_id <> old.advertiser_id) then
    raise exception 'promo_fixed' using errcode = 'P0001',
      detail = 'A promotion keeps its kind and advertiser.';
  end if;
  select * into v_adv from public.advertisers where id = new.advertiser_id;
  if new.use_school_livery and v_adv.kind is distinct from 'school' then
    raise exception 'not_school_advertiser' using errcode = 'P0001',
      detail = 'Only a school''s own promotion can wear its livery.';
  end if;

  if new.active and (tg_op = 'INSERT' or not old.active) then
    if v_adv.archived_at is not null then
      raise exception 'advertiser_archived' using errcode = 'P0001';
    end if;
    if not private.promo_ready(new) then
      raise exception 'promo_incomplete' using errcode = 'P0001',
        detail = 'A livery needs its car wrap; an ad needs a place switched on with its picture.';
    end if;
    new.first_active_at := coalesce(new.first_active_at, now());
  end if;

  if new.kind = 'livery' and new.active and (new.ends_at is null or new.ends_at > now()) then
    -- One writer at a time decides, so two can't both take the last place.
    perform pg_advisory_xact_lock(hashtext('public.promos: livery cap'));
    v_from := greatest(new.starts_at, now());
    -- The most liveries live at once happens at the start of one of them.
    for v_at in
      select v_from
      union
      select p.starts_at
        from public.promos as p
       where p.id <> new.id and p.kind = 'livery' and p.active and p.archived_at is null
         and p.starts_at > v_from and (new.ends_at is null or p.starts_at < new.ends_at)
    loop
      select count(*) into v_live
        from public.promos as p
       where p.id <> new.id and p.kind = 'livery' and p.active and p.archived_at is null
         and p.starts_at <= v_at and (p.ends_at is null or p.ends_at > v_at);
      if v_live >= private.promo_livery_cap() then
        raise exception 'livery_cap' using errcode = 'P0001',
          detail = format('%s exclusive liveries are live on %s.', v_live, v_at::date),
          hint = 'Switch one off or archive it first.';
      end if;
    end loop;
  end if;
  return new;
end;
$$;

-- A promotion that has been switched on is archived, never deleted.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on promos
create or replace function private.promos_before_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.first_active_at is not null then
    raise exception 'promo_was_live' using errcode = 'P0001',
      detail = 'It has been on: archive it instead.';
  end if;
  return old;
end;
$$;

-- The columns that changed, as { from, to } objects (updated_at left out).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.audit_promo_change, private.audit_advertiser_change
create or replace function private.promo_row_changes(p_old jsonb, p_new jsonb)
returns table (from_values jsonb, to_values jsonb)
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(n.key, o.value), '{}'::jsonb),
         coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)
    from jsonb_each(coalesce(p_new, '{}'::jsonb)) as n
    full join jsonb_each(coalesce(p_old, '{}'::jsonb)) as o on o.key = n.key
   where n.key is not null
     and n.key not in ('updated_at', 'created_at', 'created_by')
     and n.value is distinct from o.value;
$$;

-- Writes an advertiser's change to the promotions audit.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on advertisers
create or replace function private.audit_advertiser_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from jsonb;
  v_to jsonb;
  v_action public.promo_audit_action;
begin
  select c.from_values, c.to_values into v_from, v_to
    from private.promo_row_changes(
      case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new)) as c;
  if tg_op = 'INSERT' then
    v_action := 'advertiser_created';
  elsif v_to = '{}'::jsonb then
    return null;
  elsif new.archived_at is distinct from old.archived_at then
    v_action := case when new.archived_at is null then 'advertiser_restored' else 'advertiser_archived' end;
  else
    v_action := 'advertiser_edited';
  end if;
  insert into public.promo_audit_events (advertiser_id, actor_id, action, from_values, to_values)
  values (new.id, auth.uid(), v_action, v_from, v_to);
  -- Archiving an advertiser switches its promotions off (and so audits each).
  if tg_op = 'UPDATE' and v_action = 'advertiser_archived' then
    update public.promos set active = false where advertiser_id = new.id and active;
  end if;
  return null;
end;
$$;

-- Writes a promotion's change to the promotions audit: one row per write,
-- named by what matters most (archived or restored, switched on or off,
-- media, any other edit), with every changed column from and to.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on promos
create or replace function private.audit_promo_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from jsonb;
  v_to jsonb;
  v_action public.promo_audit_action;
begin
  if tg_op = 'DELETE' then
    insert into public.promo_audit_events (promo_id, advertiser_id, actor_id, action, from_values)
    values (old.id, old.advertiser_id, auth.uid(), 'promo_deleted',
            jsonb_build_object('slug', old.slug, 'title', old.title, 'kind', old.kind));
    return null;
  end if;
  select c.from_values, c.to_values into v_from, v_to
    from private.promo_row_changes(
      case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new)) as c;
  if tg_op = 'INSERT' then
    v_action := 'promo_created';
  elsif v_to = '{}'::jsonb then
    return null;
  elsif new.archived_at is distinct from old.archived_at then
    v_action := case when new.archived_at is null then 'promo_restored' else 'promo_archived' end;
  elsif new.active <> old.active then
    v_action := case when new.active then 'promo_activated' else 'promo_deactivated' end;
  elsif new.media is distinct from old.media then
    v_action := 'promo_media_changed';
  else
    v_action := 'promo_edited';
  end if;
  insert into public.promo_audit_events (promo_id, advertiser_id, actor_id, action, from_values, to_values)
  values (new.id, new.advertiser_id, auth.uid(), v_action, v_from, v_to);
  return null;
end;
$$;

-- Writes a placement switched on or off to the promotions audit. A
-- placement leaving with its promotion (deleted) is not written again.
--
-- Access:  trigger
-- Guard:   none (runs inside the write; row level security let it in)
-- Callers: trigger on promo_placements
create or replace function private.audit_promo_placement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_promo_id uuid := case when tg_op = 'DELETE' then old.promo_id else new.promo_id end;
  v_slot public.promo_slot := case when tg_op = 'DELETE' then old.slot else new.slot end;
  v_was boolean := case when tg_op = 'INSERT' then false else old.active end;
  v_now boolean := case when tg_op = 'DELETE' then false else new.active end;
  v_advertiser_id uuid;
begin
  if v_was = v_now then
    return null;
  end if;
  select advertiser_id into v_advertiser_id from public.promos where id = v_promo_id;
  if v_advertiser_id is null then
    return null;
  end if;
  insert into public.promo_audit_events (promo_id, advertiser_id, actor_id, action, from_values, to_values)
  values (v_promo_id, v_advertiser_id, auth.uid(),
          case when v_now then 'placement_on' else 'placement_off' end::public.promo_audit_action,
          jsonb_build_object('slot', v_slot, 'active', v_was),
          jsonb_build_object('slot', v_slot, 'active', v_now));
  return null;
end;
$$;

revoke all on function private.promo_livery_cap() from public;
revoke all on function private.promo_slot_media(public.promo_slot) from public;
revoke all on function private.promo_ref_out(jsonb, text) from public;
revoke all on function private.promo_media_out(public.promos) from public;
revoke all on function private.promo_ready(public.promos) from public;
revoke all on function private.active_promos() from public;
revoke all on function public.active_promos() from public;
revoke all on function private.promos_before_write() from public;
revoke all on function private.promos_before_delete() from public;
revoke all on function private.promo_row_changes(jsonb, jsonb) from public;
revoke all on function private.audit_advertiser_change() from public;
revoke all on function private.audit_promo_change() from public;
revoke all on function private.audit_promo_placement() from public;
grant execute on function private.promo_livery_cap() to service_role;
grant execute on function private.promo_slot_media(public.promo_slot) to service_role;
grant execute on function private.promo_ref_out(jsonb, text) to service_role;
grant execute on function private.promo_media_out(public.promos) to service_role;
grant execute on function private.promo_ready(public.promos) to service_role;
grant execute on function private.active_promos() to service_role;
grant execute on function public.active_promos() to service_role;
grant execute on function private.promos_before_write() to service_role;
grant execute on function private.promos_before_delete() to service_role;
grant execute on function private.promo_row_changes(jsonb, jsonb) to service_role;
grant execute on function private.audit_advertiser_change() to service_role;
grant execute on function private.audit_promo_change() to service_role;
grant execute on function private.audit_promo_placement() to service_role;

comment on function private.promo_livery_cap() is
  'How many exclusive liveries may be live at the same moment: 5 (owner, 2026-12-03).';
comment on function private.promo_slot_media(public.promo_slot) is
  'The media key an ad slot draws (billboard, shop_board, top_board, banner, logo).';
comment on function private.promo_ref_out(jsonb, text) is
  'A { path, ... } media reference with its path prefixed by its bucket.';
comment on function private.promo_media_out(public.promos) is
  'A promotion''s pictures with bucket-qualified paths; a school''s livery promotion may wear the school''s live wrap and roof board.';
comment on function private.promo_ready(public.promos) is
  'A promotion can be switched on: a livery has its wrap, an ad a placement on with its picture.';
comment on function private.active_promos() is
  'The promotions shown now (active, inside their dates, nothing archived): public fields and media only, never the deal.';
comment on function public.active_promos() is
  'The promotions shown now (active, inside their dates, nothing archived): public fields and media only, never the deal.';
comment on function private.promos_before_write() is
  'Trigger: archiving switches off; switching on needs pictures; at most 5 exclusive liveries live at once (livery_cap).';
comment on function private.promos_before_delete() is
  'Trigger: a promotion that has been on is archived, never deleted (promo_was_live).';
comment on function private.promo_row_changes(jsonb, jsonb) is
  'The columns that changed between two rows, as from and to objects (timestamps left out).';
comment on function private.audit_advertiser_change() is
  'Trigger: writes an advertiser''s change to promo_audit_events; archiving one switches its promotions off.';
comment on function private.audit_promo_change() is
  'Trigger: writes a promotion''s change to promo_audit_events.';
comment on function private.audit_promo_placement() is
  'Trigger: writes a placement switched on or off to promo_audit_events.';

-- ── supabase/schemas/leaderboards/functions/points.sql
-- ===================================================
-- FUNCTIONS: keeping points (owner, 2026-12-03)
-- ===================================================
-- A best only rises, from two places:
--   - each event, when it is derived (private.apply_learner_event): a
--     driving task passed, a theory lesson finished with its score. It
--     knows when it happened, so a drive from last week synced today counts
--     for last week, not this one;
--   - the progress tables, after every refresh (private.refresh_track_summary
--     calls private.refresh_learner_points): the saved stores' floors and
--     lessons from phones that send no attempt. They count as learned now.
-- The same events in any order give the same bests and the same week.
-- The rule in words, and the app's copy of it: docs/leaderboards.md,
-- app/lib/leaderboard/points.ts.

-- The Monday (Nairobi) of the week a moment falls in.
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: points and leaderboard functions
create or replace function private.points_week(p_at timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('week', p_at at time zone 'Africa/Nairobi')::date;
$$;

-- When a points week begins: its Monday at 00:00 in Nairobi.
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: private.raise_points
create or replace function private.points_week_start(p_week date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select p_week::timestamp at time zone 'Africa/Nairobi';
$$;

-- A score as points: a task's 0 to 1,000 to the whole percent, times 10
-- (scorePercent in app/lib/board/score.ts); a lesson's 0 to 100 times 10.
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: private.apply_learner_event, private.refresh_learner_points
create or replace function private.score_points(p_kind text, p_score numeric)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
           when p_score is null or p_score <= 0 then 0
           when p_kind = 'board' then (round(least(p_score, 1000) / 10) * 10)::integer
           else (round(least(p_score, 100)) * 10)::integer
         end;
$$;

-- Raises one task's or lesson's best for a learner to p_points, earned at
-- p_at and learned at p_now. The week is p_now's (never earlier than the
-- row's): a row from an earlier week first rolls (what it had becomes its
-- base). Points earned before the week began raise the base too, so they
-- never count for this week. Nothing is written when nothing changes.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.apply_learner_event, private.refresh_learner_points, tests
create or replace function private.raise_points(
  p_user uuid, p_kind text, p_item text, p_points integer, p_at timestamptz, p_now timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week date := private.points_week(p_now);
  v_points smallint := least(1000, greatest(0, coalesce(p_points, 0)));
begin
  if p_user is null or p_item is null or v_points = 0 or p_kind not in ('board', 'theory') then
    return;
  end if;
  insert into public.learner_point_items as i
    (user_id, kind, item_id, best, week_start, week_base, best_at, updated_at)
  values (p_user, p_kind, p_item, v_points, v_week,
          case when p_at < private.points_week_start(v_week) then v_points else 0 end,
          p_at, p_now)
  on conflict (user_id, kind, item_id) do update
    set best = greatest(i.best, v_points),
        best_at = case when v_points > i.best then p_at else i.best_at end,
        week_start = greatest(i.week_start, v_week),
        week_base = greatest(
          case when i.week_start < v_week then i.best else i.week_base end,
          case when p_at < private.points_week_start(greatest(i.week_start, v_week)) then v_points else 0 end),
        updated_at = p_now
  where v_points > i.best
     or (p_at < private.points_week_start(greatest(i.week_start, v_week))
         and v_points > case when i.week_start < v_week then i.best else i.week_base end);
end;
$$;

-- Brings a learner's points up to date: raises the bests from the progress
-- tables (a task's best score on any of their tracks; a lesson's best go,
-- or its score once finished on a phone that sends no goes), then sums
-- them, all time and this week, over the tasks and lessons in the course
-- now. A learner with no points gets no row.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refresh_track_summary, tests
create or replace function private.refresh_learner_points(p_user uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week date := private.points_week(p_now);
  v_row record;
begin
  if p_user is null then return; end if;

  for v_row in
    select 'board' as kind, t.challenge_id as item, private.score_points('board', max(t.best_score)) as points
      from public.learner_task_progress as t
     where t.user_id = p_user and t.best_score > 0
     group by t.challenge_id
    union all
    select 'theory', x.level_id,
           private.score_points('theory', max(coalesce(x.best_score, case when x.is_completed then x.score end)))
      from public.learner_lesson_progress as x
     where x.user_id = p_user
     group by x.level_id
  loop
    if v_row.points > 0 then
      perform private.raise_points(p_user, v_row.kind, v_row.item, v_row.points, p_now, p_now);
    end if;
  end loop;

  with items as (
    select i.kind, i.best, case when i.week_start = v_week then i.best - i.week_base else 0 end as gain
      from public.learner_point_items as i
     where i.user_id = p_user
       and case i.kind
             when 'board' then exists (select 1 from public.catalog_challenges as c
                                        where c.id = i.item_id and c.retired_at is null)
             else exists (select 1 from public.catalog_levels as l
                           where l.id = i.item_id and l.kind = 'lesson' and l.retired_at is null)
           end
  )
  select coalesce(sum(best) filter (where kind = 'board'), 0)::integer as board,
         coalesce(sum(best) filter (where kind = 'theory'), 0)::integer as theory,
         coalesce(sum(gain) filter (where kind = 'board'), 0)::integer as board_gain,
         coalesce(sum(gain) filter (where kind = 'theory'), 0)::integer as theory_gain
    into v_row
    from items;

  if v_row.board + v_row.theory > 0
     or exists (select 1 from public.learner_points where user_id = p_user) then
    insert into public.learner_points as p (user_id, board_points, theory_points, changed_at)
    values (p_user, v_row.board, v_row.theory, p_now)
    on conflict (user_id) do update
      set board_points = excluded.board_points,
          theory_points = excluded.theory_points,
          changed_at = excluded.changed_at
    where (p.board_points, p.theory_points) is distinct from (excluded.board_points, excluded.theory_points);
  end if;

  if v_row.board_gain + v_row.theory_gain > 0
     or exists (select 1 from public.learner_points_week where user_id = p_user and week_start = v_week) then
    insert into public.learner_points_week as w (user_id, week_start, board_gain, theory_gain, changed_at)
    values (p_user, v_week, v_row.board_gain, v_row.theory_gain, p_now)
    on conflict (user_id, week_start) do update
      set board_gain = excluded.board_gain,
          theory_gain = excluded.theory_gain,
          changed_at = excluded.changed_at
    where (w.board_gain, w.theory_gain) is distinct from (excluded.board_gain, excluded.theory_gain);
  end if;
end;
$$;

revoke all on function private.points_week(timestamptz) from public;
revoke all on function private.points_week_start(date) from public;
revoke all on function private.score_points(text, numeric) from public;
revoke all on function private.raise_points(uuid, text, text, integer, timestamptz, timestamptz) from public;
revoke all on function private.refresh_learner_points(uuid, timestamptz) from public;
grant execute on function private.points_week(timestamptz) to service_role;
grant execute on function private.points_week_start(date) to service_role;
grant execute on function private.score_points(text, numeric) to service_role;
grant execute on function private.raise_points(uuid, text, text, integer, timestamptz, timestamptz) to service_role;
grant execute on function private.refresh_learner_points(uuid, timestamptz) to service_role;

comment on function private.points_week(timestamptz) is
  'The Monday (Nairobi) of the points week a moment falls in.';
comment on function private.points_week_start(date) is
  'When a points week begins: its Monday at 00:00 in Nairobi.';
comment on function private.score_points(text, numeric) is
  'A score as points: every 1% is 10 (a task''s 0 to 1,000 to the percent, a lesson''s 0 to 100).';
comment on function private.raise_points(uuid, text, text, integer, timestamptz, timestamptz) is
  'Raises one task''s or lesson''s best in points for a learner, keeping what it was before the week.';
comment on function private.refresh_learner_points(uuid, timestamptz) is
  'Raises a learner''s bests from the progress tables and sums their points, all time and this week.';

-- ── supabase/schemas/leaderboards/functions/leaderboards.sql
-- ===================================================
-- FUNCTIONS: the leaderboards (owner, 2026-12-03)
-- ===================================================
-- Three boards: everyone, one driving school's current students, and
-- theory; each this week (from Monday, Nairobi) or all time. A row is a
-- rank, the learner's username (owner, 2026-12-04; masked "m****" when
-- their profile is private), their school and their points: never an id
-- or an email. Listed: every onboarded learner with points above zero.
-- Never DriveRush staff. Signed-in people only (accounts are required);
-- a school's board is for its owner and admins, its current students and
-- DriveRush staff, and its owner, admins and staff see every name in full.
-- Schools are never ranked against each other.
-- The guide: docs/leaderboards.md.

-- Whether the caller may look at a school's board: DriveRush staff, the
-- school's owner or an admin, or one of its current students.
--
-- Access:  service_role
-- Guard:   none (answers for the caller; called by owner-rights functions)
-- Callers: private.leaderboard, private.my_leaderboard_rank
create or replace function private.can_read_school_board(p_school_id uuid, p_now timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (
    private.is_staff()
    or private.is_school_member(p_school_id)
    or exists (select 1 from public.school_student_links as l
                where l.school_id = p_school_id and l.user_id = auth.uid() and l.status = 'active'
                  and private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now))
  );
$$;

-- Everyone listed on every board, one branch per board and period: points
-- above zero, onboarded, never DriveRush staff. Callers filter by board and
-- period (and the week), so the planner keeps one branch and reads it off
-- its points index (learner_points_*_idx, learner_points_week_*_idx) in
-- points order: the top is a limit, a rank a count above a score, and
-- nobody is ever ranked against everyone (owner, 2026-12-06: the boards must
-- not grow with the number of learners). A school's board adds its own
-- filter (its current students).
--
-- Access:  service_role (read inside the owner-rights functions below)
-- Callers: private.leaderboard, private.leaderboard_standing
create or replace view private.leaderboard_scores as
  select s.board, s.period, s.week_start, s.user_id, s.points, s.changed_at
    from (
      select 'board'::text as board, 'all'::text as period, null::date as week_start,
             p.user_id, p.board_points as points, p.changed_at
        from public.learner_points as p where p.board_points > 0
      union all
      select 'theory', 'all', null, p.user_id, p.theory_points, p.changed_at
        from public.learner_points as p where p.theory_points > 0
      union all
      select 'all', 'all', null, p.user_id, p.total_points, p.changed_at
        from public.learner_points as p where p.total_points > 0
      union all
      select 'board', 'week', w.week_start, w.user_id, w.board_gain, w.changed_at
        from public.learner_points_week as w where w.board_gain > 0
      union all
      select 'theory', 'week', w.week_start, w.user_id, w.theory_gain, w.changed_at
        from public.learner_points_week as w where w.theory_gain > 0
      union all
      select 'all', 'week', w.week_start, w.user_id, w.total_gain, w.changed_at
        from public.learner_points_week as w where w.total_gain > 0
    ) as s
   where exists (select 1 from public.profiles as pr
                  where pr.id = s.user_id and pr.onboarded_at is not null)
     and not exists (select 1 from public.user_roles as r
                      where r.user_id = s.user_id
                        and r.role in ('driverush_su', 'driverush_admin'));

revoke all on private.leaderboard_scores from public, anon, authenticated;
grant select on private.leaderboard_scores to service_role;

comment on view private.leaderboard_scores is
  'Everyone listed on every leaderboard (board, theory, both; all time or a week), read off the points indexes.';

-- Whether a learner is on a school's board: one of its current students
-- (an active link, its pass running or ended less than 30 days ago).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.leaderboard, private.leaderboard_standing
create or replace function private.on_school_board(p_user uuid, p_school_id uuid, p_now timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.school_student_links as l
                  where l.user_id = p_user and l.school_id = p_school_id and l.status = 'active'
                    and private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now));
$$;

-- Where one learner stands on one board: whether they are listed, their
-- points, how many listed learners have more (their rank is one more), the
-- next score up and its rank, and how many are listed. Counts read the
-- points index from the top; nothing is sorted.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; answers for any learner, no ids out)
-- Callers: private.my_leaderboard_rank, private.profile_by_username
create or replace function private.leaderboard_standing(
  p_user uuid, p_board text, p_period text, p_school_id uuid default null, p_now timestamptz default now()
)
returns table (listed boolean, points integer, rank integer, next_points integer, next_rank integer,
               entrants integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_week date := private.points_week(p_now);
  v_points integer;
  v_above integer;
  v_next integer;
  v_next_above integer;
  v_entrants integer;
begin
  if p_board is null or p_board not in ('board', 'theory', 'all')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  select s.points into v_points
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and s.user_id = p_user
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  select count(*)::integer into v_entrants
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  if v_points is null then
    return query select false, null::integer, null::integer, null::integer, null::integer, v_entrants;
    return;
  end if;
  select count(*)::integer, min(s.points) into v_above, v_next
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and s.points > v_points
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  if v_next is not null then
    select count(*)::integer into v_next_above
      from private.leaderboard_scores as s
     where s.board = p_board and s.period = p_period
       and (p_period = 'all' or s.week_start = v_week)
       and s.points > v_next
       and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  end if;
  return query select true, v_points, v_above + 1, v_next, v_next_above + 1, v_entrants;
end;
$$;

-- The learner's school as the leaderboards show it: the school of their
-- latest current enrolment (an active link, its pass running or ended less
-- than 30 days ago), or the one asked about. Null when none.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.leaderboard, private.my_leaderboard_schools
create or replace function private.leaderboard_school(
  p_user uuid, p_school_id uuid default null, p_now timestamptz default now()
)
returns table (school_id uuid, school_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name
    from public.school_student_links as l
    join public.schools as s on s.id = l.school_id and s.status = 'active'
   where l.user_id = p_user and l.status = 'active'
     and (p_school_id is null or l.school_id = p_school_id)
     and private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now)
   order by l.starts_at desc, s.id
   limit 1;
$$;

-- One board's top: rank, username, school, points, and whether the row is
-- the caller's. A private learner's username is masked ("m****",
-- `masked`) unless the row is the caller's own or the caller may see
-- everyone on it: DriveRush staff, or the school's owner and admins on its
-- own board (they also get each full name; everyone else gets null).
--
-- Access:  authenticated (a school's board only its people)
-- Guard:   signed in (no ids; a school's board private.can_read_school_board)
-- Callers: /leaderboard, the school overview's top of the class, /api/leaderboard
create or replace function private.leaderboard(
  p_board text, p_period text, p_school_id uuid default null, p_limit integer default 50
)
returns table (rank integer, username text, masked boolean, is_private boolean, full_name text,
               school_name text, points integer, is_me boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sees_all boolean;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_board is null or p_board not in ('board', 'theory', 'all')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  if p_school_id is not null and not private.can_read_school_board(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_sees_all := private.is_staff()
    or (p_school_id is not null and private.is_school_member(p_school_id));
  -- The top in points order straight off the index; ranked among
  -- themselves, which is their rank on the whole board, since everyone with
  -- more points comes before them (ties share a rank: 1, 2, 2, 4).
  return query
    with top as (
      select s.user_id, s.points, s.changed_at
        from private.leaderboard_scores as s
       where s.board = p_board and s.period = p_period
         and (p_period = 'all' or s.week_start = private.points_week(now()))
         and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, now()))
       order by s.points desc, s.changed_at, s.user_id
       limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ),
    ranked as (
      select t.user_id, t.points, t.changed_at,
             (rank() over (order by t.points desc))::integer as rank,
             pr.username::text as username, pr.is_private, pr.full_name,
             (pr.is_private and t.user_id <> auth.uid() and not v_sees_all) as masked
        from top as t
        join public.profiles as pr on pr.id = t.user_id
    )
    select r.rank,
           case when r.masked then private.mask_username(r.username) else r.username end,
           r.masked, r.is_private,
           case when v_sees_all then r.full_name end,
           (select x.school_name from private.leaderboard_school(r.user_id, p_school_id) as x),
           r.points, r.user_id = auth.uid()
      from ranked as r
     order by r.rank, r.changed_at, r.user_id;
end;
$$;

-- Access:  authenticated (a school's board only its people)
-- Guard:   signed in (the private body checks, and masks private learners)
-- Callers: /leaderboard, the school overview, /api/leaderboard
create or replace function public.leaderboard(
  p_board text, p_period text, p_school_id uuid default null, p_limit integer default 50
)
returns table (rank integer, username text, masked boolean, is_private boolean, full_name text,
               school_name text, points integer, is_me boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.leaderboard(p_board, p_period, p_school_id, p_limit);
$$;

-- Where the signed-in learner stands on one board: their rank (null when
-- not listed: no points yet, or staff), their points, how many
-- points behind the next rank up they are and that rank, and how many are
-- listed. Always one row.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid(); a school's board private.can_read_school_board)
-- Callers: /leaderboard, /api/me/leaderboard-rank (the end card)
create or replace function private.my_leaderboard_rank(
  p_board text, p_period text, p_school_id uuid default null
)
returns table (rank integer, points integer, points_to_next integer, next_rank integer,
               listed boolean, entrants integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_rank integer;
  v_points integer;
  v_next_points integer;
  v_next_rank integer;
  v_entrants integer;
begin
  if v_user is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_board is null or p_board not in ('board', 'theory', 'all')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  if p_school_id is not null and not private.can_read_school_board(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select st.rank, st.points, st.next_points, st.next_rank, st.entrants
    into v_rank, v_points, v_next_points, v_next_rank, v_entrants
    from private.leaderboard_standing(v_user, p_board, p_period, p_school_id) as st;

  if v_rank is null then
    -- Not listed: their own points all the same.
    if p_period = 'all' then
      select case p_board when 'board' then p.board_points when 'theory' then p.theory_points
                          else p.total_points end
        into v_points from public.learner_points as p where p.user_id = v_user;
    else
      select case p_board when 'board' then w.board_gain when 'theory' then w.theory_gain
                          else w.total_gain end
        into v_points from public.learner_points_week as w
       where w.user_id = v_user and w.week_start = private.points_week(now());
    end if;
    return query select null::integer, coalesce(v_points, 0), null::integer, null::integer, false, v_entrants;
    return;
  end if;

  return query select v_rank, v_points, v_next_points - v_points, v_next_rank, true, v_entrants;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid())
-- Callers: /leaderboard, /api/me/leaderboard-rank
create or replace function public.my_leaderboard_rank(
  p_board text, p_period text, p_school_id uuid default null
)
returns table (rank integer, points integer, points_to_next integer, next_rank integer,
               listed boolean, entrants integer)
language sql
security invoker
set search_path = ''
as $$
  select * from private.my_leaderboard_rank(p_board, p_period, p_school_id);
$$;

-- The school whose board the signed-in learner is on ("My school"): their
-- latest current enrolment. None when they have none.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid())
-- Callers: /leaderboard
create or replace function private.my_leaderboard_school()
returns table (school_id uuid, school_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select * from private.leaderboard_school(auth.uid());
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid())
-- Callers: /leaderboard
create or replace function public.my_leaderboard_school()
returns table (school_id uuid, school_name text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_leaderboard_school();
$$;

revoke all on function private.can_read_school_board(uuid, timestamptz) from public;
revoke all on function private.on_school_board(uuid, uuid, timestamptz) from public;
revoke all on function private.leaderboard_standing(uuid, text, text, uuid, timestamptz) from public;
revoke all on function private.leaderboard_school(uuid, uuid, timestamptz) from public;
revoke all on function private.leaderboard(text, text, uuid, integer) from public;
revoke all on function public.leaderboard(text, text, uuid, integer) from public;
revoke all on function private.my_leaderboard_rank(text, text, uuid) from public;
revoke all on function public.my_leaderboard_rank(text, text, uuid) from public;
revoke all on function private.my_leaderboard_school() from public;
revoke all on function public.my_leaderboard_school() from public;
grant execute on function private.can_read_school_board(uuid, timestamptz) to service_role;
grant execute on function private.on_school_board(uuid, uuid, timestamptz) to service_role;
grant execute on function private.leaderboard_standing(uuid, text, text, uuid, timestamptz) to service_role;
grant execute on function private.leaderboard_school(uuid, uuid, timestamptz) to service_role;
grant execute on function private.leaderboard(text, text, uuid, integer) to service_role;
grant execute on function public.leaderboard(text, text, uuid, integer) to service_role;
grant execute on function private.my_leaderboard_rank(text, text, uuid) to service_role;
grant execute on function public.my_leaderboard_rank(text, text, uuid) to service_role;
grant execute on function private.my_leaderboard_school() to service_role;
grant execute on function public.my_leaderboard_school() to service_role;

comment on function private.can_read_school_board(uuid, timestamptz) is
  'Whether the caller may look at a school''s leaderboard: staff, its owner or admins, its current students.';
comment on function private.on_school_board(uuid, uuid, timestamptz) is
  'Whether a learner is on a school''s leaderboard: one of its current students.';
comment on function private.leaderboard_standing(uuid, text, text, uuid, timestamptz) is
  'Where one learner stands on one leaderboard: listed, points, rank, the next score up, how many listed.';
comment on function private.leaderboard_school(uuid, uuid, timestamptz) is
  'A learner''s school as the leaderboards show it: their latest current enrolment.';
comment on function private.leaderboard(text, text, uuid, integer) is
  'One leaderboard''s top: rank, username (masked when private), school, points, whether it is the caller (no ids).';
comment on function public.leaderboard(text, text, uuid, integer) is
  'One leaderboard''s top: rank, username (masked when private), school, points, whether it is the caller (no ids).';
comment on function private.my_leaderboard_rank(text, text, uuid) is
  'Where the signed-in learner stands on one leaderboard: rank, points, points behind the next rank.';
comment on function public.my_leaderboard_rank(text, text, uuid) is
  'Where the signed-in learner stands on one leaderboard: rank, points, points behind the next rank.';
comment on function private.my_leaderboard_school() is
  'The school whose leaderboard the signed-in learner is on: their latest current enrolment.';
comment on function public.my_leaderboard_school() is
  'The school whose leaderboard the signed-in learner is on: their latest current enrolment.';

-- ── supabase/schemas/profiles/functions/profile_api.sql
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
--
-- Access:  authenticated
-- Guard:   signed in (a private profile private.can_see_learner)
-- Callers: /:username
create or replace function private.profile_by_username(p_username text)
returns table (username text, is_private boolean, visible boolean, is_me boolean,
               full_name text, avatar_url text, member_since timestamptz,
               points integer, week_points integer, rank integer, week_rank integer,
               school_name text)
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
                        null::integer, null::integer, null::text;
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
           (select x.school_name from private.leaderboard_school(v_p.id) as x);
end;
$$;

-- Access:  authenticated
-- Guard:   signed in (the private body masks a private profile)
-- Callers: /:username
create or replace function public.profile_by_username(p_username text)
returns table (username text, is_private boolean, visible boolean, is_me boolean,
               full_name text, avatar_url text, member_since timestamptz,
               points integer, week_points integer, rank integer, week_rank integer,
               school_name text)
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

-- ── supabase/schemas/profiles/functions/record_acquisition.sql
-- ===================================================
-- FUNCTION: record_acquisition
-- ===================================================
-- The signed-in learner's first tagged visit (owner, 2026-12-06), saved once:
-- the /welcome action reads the `dr_src` cookie and hands it here. A second
-- call changes nothing (first touch wins). Values are trimmed to their
-- limits; an empty source saves nothing.
--
-- Access:  authenticated (the learner)
-- Guard:   self (writes only auth.uid()'s own row)
-- Callers: /welcome action (server, learner session)
create or replace function private.record_acquisition(
  p_source text,
  p_medium text default null,
  p_campaign text default null,
  p_content text default null,
  p_click_id text default null,
  p_landing_path text default null,
  p_first_seen_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_path text := nullif(btrim(p_landing_path), '');
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if nullif(btrim(p_source), '') is null and p_click_id is null then
    return;
  end if;
  if v_path is not null and (v_path !~ '^/' or char_length(v_path) > 200) then
    v_path := null;
  end if;
  insert into public.learner_acquisition (user_id, utm_source, utm_medium, utm_campaign, utm_content,
                                          click_id, landing_path, first_seen_at)
  values (v_uid,
          left(nullif(lower(btrim(p_source)), ''), 80),
          left(nullif(lower(btrim(p_medium)), ''), 80),
          left(nullif(btrim(p_campaign), ''), 120),
          left(nullif(btrim(p_content), ''), 120),
          case when p_click_id in ('fbclid', 'ttclid', 'gclid') then p_click_id end,
          v_path,
          case when p_first_seen_at <= now() and p_first_seen_at > now() - interval '60 days'
               then p_first_seen_at end)
  on conflict (user_id) do nothing;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body writes only auth.uid()'s own row)
-- Callers: /welcome action (server, learner session)
create or replace function public.record_acquisition(
  p_source text,
  p_medium text default null,
  p_campaign text default null,
  p_content text default null,
  p_click_id text default null,
  p_landing_path text default null,
  p_first_seen_at timestamptz default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.record_acquisition(p_source, p_medium, p_campaign, p_content, p_click_id,
                                    p_landing_path, p_first_seen_at);
$$;

revoke all on function private.record_acquisition(text, text, text, text, text, text, timestamptz) from public;
revoke all on function public.record_acquisition(text, text, text, text, text, text, timestamptz) from public;
grant execute on function private.record_acquisition(text, text, text, text, text, text, timestamptz) to service_role;
grant execute on function public.record_acquisition(text, text, text, text, text, text, timestamptz) to service_role;

comment on function private.record_acquisition(text, text, text, text, text, text, timestamptz) is
  'Learner: saves how they first came (utm, ad click), once.';
comment on function public.record_acquisition(text, text, text, text, text, text, timestamptz) is
  'Learner: saves how they first came (utm, ad click), once.';

-- ── supabase/schemas/referrals/functions/referrals.sql
-- ===================================================
-- FUNCTIONS: learner invites (referrals; owner, 2026-12-03)
-- ===================================================
-- Every learner has an invite link, driverush.ke/i/<invite_code>. A friend
-- who opens it and makes an account within a day is recorded as invited
-- (claim_referral, once). When that friend buys a pass (any pass: their own,
-- 30 more days, or a school's), the inviter earns 7 free days of the full
-- course on their own track (reward_referral, from settle_payment, once per
-- friend). A refund takes the days back (reverse_referral, from
-- refund_payment). Learners see their link, friends and days through
-- my_referrals; staff the numbers through admin_referral_stats. Never an
-- email: a friend is "Mark K." (their leaderboard name if they wrote one).
-- The guide is docs/invites.md.

-- Records who invited the signed-in learner, from the code of the link they
-- opened (the dr_ref cookie). Once only, and only on an account made in the
-- last 24 hours (private.referral_claim_window): an older account was not
-- brought by the link. Never the learner themselves, nor someone they
-- invited. The same code again answers again (idempotent); another code
-- after one was recorded is refused. Returns the inviter's name as the
-- leaderboards show it.
--
-- Access:  authenticated (the learner who opened the link)
-- Guard:   self (changes auth.uid()'s own profile only)
-- Callers: /api/me/referral (session, once after sign-in when the cookie is there)
create or replace function private.claim_referral(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.profiles;
  v_inviter public.profiles;
  v_created timestamptz;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_inviter from public.profiles as p
   where p.invite_code = upper(btrim(coalesce(p_code, '')));
  if v_inviter.id is null then
    raise exception 'invite_unknown' using errcode = 'P0001';
  end if;
  select * into v_me from public.profiles as p where p.id = v_uid for update;
  if v_me.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_inviter.id = v_uid or v_inviter.referred_by = v_uid then
    raise exception 'invite_self' using errcode = 'P0001';
  end if;
  if v_me.referred_by is not null then
    if v_me.referred_by = v_inviter.id then
      return coalesce(private.shown_username(v_inviter.username::text, v_inviter.is_private), 'your friend');
    end if;
    raise exception 'invite_already' using errcode = 'P0001';
  end if;
  select coalesce(u.created_at, v_me.created_at) into v_created from auth.users as u where u.id = v_uid;
  if v_created is null or v_created < now() - private.referral_claim_window() then
    raise exception 'invite_too_late' using errcode = 'P0001';
  end if;

  update public.profiles
     set referred_by = v_inviter.id, referred_at = now()
   where id = v_uid;
  return coalesce(private.shown_username(v_inviter.username::text, v_inviter.is_private), 'your friend');
end;
$$;

-- Access:  authenticated (the learner who opened the link)
-- Guard:   self (the private body changes auth.uid()'s own profile only)
-- Callers: /api/me/referral (session)
create or replace function public.claim_referral(p_code text)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.claim_referral(p_code);
$$;

-- A friend's payment settled: if someone invited them and they have earned
-- no one a reward yet, the inviter gets their free days (referral_reward_days,
-- 7) as a pass on their own track. It starts when the passes running on that
-- track end (a running pass is extended by 7 days), or now. If the track the
-- inviter chose has no pass running, their own track becomes the chosen one,
-- as a new pass does. The inviter is told (referral_rewarded). Returns the
-- reward, or null when there is none to give. Calling it again for the same
-- friend gives nothing more.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.settle_payment (the same transaction)
create or replace function private.reward_referral(p_payment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_friend public.profiles;
  v_days integer := private.referral_reward_days();
  v_track uuid;
  v_chosen uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_sub uuid;
  v_id uuid;
begin
  select * into v_pay from public.payments as p where p.id = p_payment_id;
  if v_pay.id is null or v_pay.status <> 'succeeded' or v_pay.payer_user_id is null then
    return null;
  end if;
  -- A pass bought at an offer price (the KES 10 launch month) earns no free
  -- days: a week is worth far more than the payment, so fake friends would
  -- pay for themselves.
  if v_pay.price_offer_id is not null then
    return null;
  end if;
  -- The friend's row, locked: two payments settling at once reward once.
  select * into v_friend from public.profiles as p where p.id = v_pay.payer_user_id for update;
  if v_friend.referred_by is null or v_friend.referred_by = v_friend.id then
    return null;
  end if;
  if exists (select 1 from public.referral_rewards as r where r.friend_id = v_friend.id) then
    return null;
  end if;

  v_track := private.ensure_own_track(v_friend.referred_by);
  select greatest(now(), coalesce(max(s.ends_at), now())) into v_start
    from public.learner_subscriptions as s
   where s.track_id = v_track and s.status = 'active' and s.ends_at > now();
  v_end := v_start + make_interval(days => v_days);

  insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
  select v_friend.referred_by, v_track, p.id, v_start, v_end, 'referral'
    from public.plans as p where p.code = 'referral_days'
  returning id into v_sub;
  if v_sub is null then
    raise exception 'unknown_plan' using errcode = 'P0001';
  end if;

  insert into public.referral_rewards (inviter_id, friend_id, payment_id, subscription_id, days)
  values (v_friend.referred_by, v_friend.id, v_pay.id, v_sub, v_days)
  returning id into v_id;

  -- Free days are no use on a track that is not loaded: if the inviter's
  -- chosen track has no pass running, their own one is chosen.
  v_chosen := private.chosen_track_id(v_friend.referred_by);
  if v_chosen is distinct from v_track and not private.track_running(v_chosen) then
    update public.learner_tracks set chosen_at = clock_timestamp() where id = v_track;
  end if;

  perform private.notify(v_friend.referred_by, 'referral_rewarded', null,
    jsonb_strip_nulls(jsonb_build_object(
      'friend', private.shown_username(v_friend.username::text, v_friend.is_private),
      'days', v_days, 'ends', private.track_pass_ends_at(v_track))),
    '/account/invites', 'referral:' || v_id::text, v_friend.id);
  return v_id;
end;
$$;

-- A friend's payment was refunded: its reward is marked reversed (with the
-- reason) and the days not yet used are taken back. A reward not started is
-- cancelled; one running ends now; one already over stays as it was. Returns
-- how many rewards were reversed. Reversing twice changes nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.refund_payment (the same transaction)
create or replace function private.reverse_referral(p_payment_id uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reward public.referral_rewards;
  v_sub public.learner_subscriptions;
  v_count integer := 0;
begin
  for v_reward in
    select * from public.referral_rewards as r
     where r.payment_id = p_payment_id and r.reversed_at is null
     for update
  loop
    update public.referral_rewards
       set reversed_at = now(), reason = left(coalesce(nullif(btrim(p_reason), ''), 'refunded'), 200)
     where id = v_reward.id;
    select * into v_sub from public.learner_subscriptions as s
     where s.id = v_reward.subscription_id
     for update;
    if v_sub.id is not null and v_sub.status = 'active' and v_sub.ends_at > now() then
      if v_sub.starts_at >= now() then
        update public.learner_subscriptions set status = 'cancelled' where id = v_sub.id;
      else
        update public.learner_subscriptions set ends_at = now() where id = v_sub.id;
      end if;
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- The signed-in learner's invites: their code, how many friends made an
-- account through it and how many bought a pass, the days earned (not taken
-- back), and each friend as the leaderboards name them ("Mark K.") with
-- when they joined and, once they paid, when the days were earned
-- (newest first). Never an email or an id.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid() only)
-- Callers: /account/invites, the invite nudges (session)
create or replace function private.my_referrals()
returns table (
  invite_code text,
  friends_joined integer,
  friends_paid integer,
  days_earned integer,
  friends jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    with f as (
      select coalesce(private.shown_username(p.username::text, p.is_private), 'A friend') as name,
             p.referred_at,
             case when r.reversed_at is null then r.granted_at end as paid_at,
             r.days
        from public.profiles as p
        left join public.referral_rewards as r on r.friend_id = p.id and r.inviter_id = v_uid
       where p.referred_by = v_uid
    )
    select me.invite_code,
           (select count(*) from f)::integer,
           (select count(*) from f where f.paid_at is not null)::integer,
           (select coalesce(sum(r.days), 0) from public.referral_rewards as r
             where r.inviter_id = v_uid and r.reversed_at is null)::integer,
           coalesce((select jsonb_agg(jsonb_build_object(
                               'name', f.name, 'joined_at', f.referred_at, 'paid_at', f.paid_at)
                             order by f.referred_at desc)
                       from (select * from f order by f.referred_at desc limit 200) as f), '[]'::jsonb)
      from public.profiles as me
     where me.id = v_uid;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: /account/invites, the invite nudges (session)
create or replace function public.my_referrals()
returns table (
  invite_code text,
  friends_joined integer,
  friends_paid integer,
  days_earned integer,
  friends jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_referrals();
$$;

-- How learner invites are doing over the last p_days days (1 to 366): the
-- accounts made through a friend's link, the friends who bought a pass and
-- the days that earned, rewards taken back by a refund, and how many
-- learners brought someone. Counts only.
--
-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console, Insights (session)
create or replace function private.admin_referral_stats(p_days integer default 30)
returns table (
  joined integer,
  paid integer,
  days_granted integer,
  reversed integer,
  inviters integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366));
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select (select count(*) from public.profiles as p
             where p.referred_by is not null and p.referred_at >= v_since)::integer,
           (select count(*) from public.referral_rewards as r
             where r.granted_at >= v_since and r.reversed_at is null)::integer,
           (select coalesce(sum(r.days), 0) from public.referral_rewards as r
             where r.granted_at >= v_since and r.reversed_at is null)::integer,
           (select count(*) from public.referral_rewards as r
             where r.reversed_at >= v_since)::integer,
           (select count(distinct p.referred_by) from public.profiles as p
             where p.referred_by is not null and p.referred_at >= v_since)::integer;
end;
$$;

-- Access:  authenticated (DriveRush staff)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console, Insights (session)
create or replace function public.admin_referral_stats(p_days integer default 30)
returns table (
  joined integer,
  paid integer,
  days_granted integer,
  reversed integer,
  inviters integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_referral_stats(p_days);
$$;

revoke all on function private.claim_referral(text) from public;
revoke all on function public.claim_referral(text) from public;
revoke all on function private.reward_referral(uuid) from public;
revoke all on function private.reverse_referral(uuid, text) from public;
revoke all on function private.my_referrals() from public;
revoke all on function public.my_referrals() from public;
revoke all on function private.admin_referral_stats(integer) from public;
revoke all on function public.admin_referral_stats(integer) from public;
grant execute on function private.claim_referral(text) to service_role;
grant execute on function public.claim_referral(text) to service_role;
grant execute on function private.reward_referral(uuid) to service_role;
grant execute on function private.reverse_referral(uuid, text) to service_role;
grant execute on function private.my_referrals() to service_role;
grant execute on function public.my_referrals() to service_role;
grant execute on function private.admin_referral_stats(integer) to service_role;
grant execute on function public.admin_referral_stats(integer) to service_role;

comment on function private.claim_referral(text) is
  'Learner: records who invited them (the code of the link they opened), once, within 24 hours of sign-up; returns the inviter''s name.';
comment on function public.claim_referral(text) is
  'Learner: records who invited them (the code of the link they opened), once, within 24 hours of sign-up; returns the inviter''s name.';
comment on function private.reward_referral(uuid) is
  'Payment flow: a settled payment by an invited friend gives the inviter 7 free days on their own track, once per friend.';
comment on function private.reverse_referral(uuid, text) is
  'Payment flow: a refunded payment''s referral reward is reversed and its unused days taken back.';
comment on function private.my_referrals() is
  'Learner: their invite code, friends joined and paid, days earned, and each friend as "Mark K." (no emails).';
comment on function public.my_referrals() is
  'Learner: their invite code, friends joined and paid, days earned, and each friend as "Mark K." (no emails).';
comment on function private.admin_referral_stats(integer) is
  'Staff: learner invites over the last days: accounts made through a link, friends who paid, days granted, reversed, inviters.';
comment on function public.admin_referral_stats(integer) is
  'Staff: learner invites over the last days: accounts made through a link, friends who paid, days granted, reversed, inviters.';

-- ── supabase/schemas/profiles/triggers/auth_users_triggers.sql
-- ===================================================
-- TRIGGERS: auth.users and profiles
-- ===================================================
create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace trigger on_auth_user_updated
  after update of email, email_confirmed_at on auth.users
  for each row execute function private.handle_auth_user_updated();

create or replace trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- ── supabase/schemas/schools/triggers/school_triggers.sql
-- ===================================================
-- TRIGGERS: schools
-- ===================================================
create or replace trigger schools_set_updated_at
  before update on public.schools
  for each row execute function private.set_updated_at();

create or replace trigger school_branches_set_updated_at
  before update on public.school_branches
  for each row execute function private.set_updated_at();

-- At most 50 admins per school, pending admin invites included.
create or replace trigger school_members_admin_limit
  before insert or update of role on public.school_members
  for each row execute function private.enforce_member_admin_limit();

create or replace trigger school_member_invites_admin_limit
  before insert or update of role, status on public.school_member_invites
  for each row execute function private.enforce_invite_admin_limit();

create or replace trigger school_profiles_set_updated_at
  before update on public.school_profiles
  for each row execute function private.set_updated_at();

-- ── supabase/schemas/billing/triggers/billing_triggers.sql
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

-- ── supabase/schemas/progress/triggers/progress_triggers.sql
-- ===================================================
-- TRIGGERS: progress
-- ===================================================
create or replace trigger learner_progress_set_updated_at
  before update on public.learner_progress
  for each row execute function private.set_updated_at();

-- A saved store also raises the progress tables (its floor): see
-- private.merge_progress_blob.
create or replace trigger learner_progress_merge
  after insert or update of data on public.learner_progress
  for each row execute function private.merge_progress_blob();

-- The learner's other phones hear that a store was saved:
-- private.broadcast_progress_saved.
create or replace trigger learner_progress_broadcast
  after insert or update of data on public.learner_progress
  for each row execute function private.broadcast_progress_saved();

-- ── supabase/schemas/ledger/triggers/ledger_triggers.sql
-- ===================================================
-- TRIGGERS: the ledger keeps its rules, and money events post themselves
-- ===================================================

-- An entry balances: at commit, its lines' debits equal its credits, and it
-- has at least two (a deferred constraint trigger, so post_entry can write
-- the entry, then its lines).
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: constraint triggers on journal_entries, journal_lines
create or replace function private.ledger_check_balanced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- A line names its entry; an entry is its own.
  v_entry uuid := coalesce((to_jsonb(new) ->> 'entry_id')::uuid, (to_jsonb(new) ->> 'id')::uuid);
  v_debit numeric;
  v_credit numeric;
  v_lines integer;
begin
  -- Gone again in the same transaction (a whole book removed with its school).
  if not exists (select 1 from public.journal_entries where id = v_entry) then
    return null;
  end if;
  select coalesce(sum(debit_kes), 0), coalesce(sum(credit_kes), 0), count(*)
    into v_debit, v_credit, v_lines
    from public.journal_lines where entry_id = v_entry;
  if v_lines < 2 or v_debit <> v_credit then
    raise exception 'ledger_unbalanced' using errcode = 'P0001';
  end if;
  return null;
end;
$$;

create constraint trigger journal_entries_balanced
  after insert on public.journal_entries
  deferrable initially deferred
  for each row execute function private.ledger_check_balanced();

create constraint trigger journal_lines_balanced
  after insert on public.journal_lines
  deferrable initially deferred
  for each row execute function private.ledger_check_balanced();

-- Entries and lines are never changed. They are removed only with their
-- whole book, when the school itself is removed (the test suites' clean-up;
-- the app archives schools and never deletes one).
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: triggers on journal_entries, journal_lines, ledger_books
create or replace function private.ledger_immutable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and old.school_id is not null
     and not exists (select 1 from public.schools where id = old.school_id) then
    return old;
  end if;
  raise exception 'ledger_immutable' using errcode = 'P0001';
end;
$$;

create or replace trigger journal_entries_immutable
  before update or delete on public.journal_entries
  for each row execute function private.ledger_immutable();

create or replace trigger journal_lines_immutable
  before update or delete on public.journal_lines
  for each row execute function private.ledger_immutable();

create or replace trigger ledger_books_immutable
  before update or delete on public.ledger_books
  for each row execute function private.ledger_immutable();

-- A payment settles or is refunded: its entries post in the same
-- transaction (settle_payment, refund_payment, the seed alike).
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on payments
create or replace function private.ledger_on_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'succeeded'
     and (tg_op = 'INSERT' or old.status is distinct from 'succeeded') then
    perform private.ledger_post_sale(new.id);
  elsif new.status = 'refunded' and tg_op = 'UPDATE' and old.status = 'succeeded' then
    perform private.ledger_post_refund(new.id);
  end if;
  return null;
end;
$$;

create or replace trigger payments_post_to_ledger
  after insert or update of status on public.payments
  for each row execute function private.ledger_on_payment();

-- A pass bought with a payment starts: its DriveRush share starts earning.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on learner_subscriptions
create or replace function private.ledger_on_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.payment_id is not null then
    perform private.ledger_open_schedule(new.id);
  end if;
  return null;
end;
$$;

create or replace trigger learner_subscriptions_open_schedule
  after insert on public.learner_subscriptions
  for each row execute function private.ledger_on_subscription();

create or replace trigger revenue_schedules_set_updated_at
  before update on public.revenue_schedules
  for each row execute function private.set_updated_at();

create or replace trigger ledger_periods_set_updated_at
  before update on public.ledger_periods
  for each row execute function private.set_updated_at();

revoke all on function private.ledger_check_balanced() from public;
revoke all on function private.ledger_immutable() from public;
revoke all on function private.ledger_on_payment() from public;
revoke all on function private.ledger_on_subscription() from public;
grant execute on function private.ledger_check_balanced() to service_role;
grant execute on function private.ledger_immutable() to service_role;
grant execute on function private.ledger_on_payment() to service_role;
grant execute on function private.ledger_on_subscription() to service_role;

comment on function private.ledger_check_balanced() is
  'Trigger (deferred): a journal entry has two or more lines and its debits equal its credits.';
comment on function private.ledger_immutable() is
  'Trigger: journal entries, lines and books are never changed; removed only with their school.';
comment on function private.ledger_on_payment() is
  'Trigger: posts a payment''s sale when it settles and its refund or chargeback when refunded.';
comment on function private.ledger_on_subscription() is
  'Trigger: a pass bought with a payment starts earning its DriveRush share.';

-- ── supabase/schemas/promos/triggers/promo_triggers.sql
-- ===================================================
-- TRIGGERS: promotions
-- ===================================================
create or replace trigger advertisers_set_updated_at
  before update on public.advertisers
  for each row execute function private.set_updated_at();

create or replace trigger advertisers_audit
  after insert or update on public.advertisers
  for each row execute function private.audit_advertiser_change();

create or replace trigger promos_set_updated_at
  before update on public.promos
  for each row execute function private.set_updated_at();

-- Archiving switches off; switching on needs pictures; at most 5 exclusive
-- liveries live at once.
create or replace trigger promos_before_write
  before insert or update on public.promos
  for each row execute function private.promos_before_write();

-- A promotion that has been on is archived, never deleted.
create or replace trigger promos_before_delete
  before delete on public.promos
  for each row execute function private.promos_before_delete();

create or replace trigger promos_audit
  after insert or update or delete on public.promos
  for each row execute function private.audit_promo_change();

create or replace trigger promo_placements_audit
  after insert or update or delete on public.promo_placements
  for each row execute function private.audit_promo_placement();

-- ── supabase/schemas/referrals/triggers/referral_triggers.sql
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

-- ── supabase/schemas/profiles/rls/profiles_rls.sql
-- ===================================================
-- ACCESS: public.profiles
-- ===================================================
-- Reads:  A learner reads their own profile; DriveRush staff read all.
--         Other learners see a username (masked when private) only through
--         the leaderboards and profile_by_username; schools see their
--         learners' names through school_student_progress.
-- Writes: None from clients (owner, 2026-12-04): the name, username and
--         public or private go through complete_onboarding and
--         update_my_profile, which hold the rules. Rows are created by
--         handle_new_user; email follows auth.users.
-- Grants: anon: none; authenticated: SELECT
--         (supabase/schemas/_grants/table_privileges.sql)
alter table public.profiles enable row level security;

create policy "profiles: read own or staff"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));

-- ===================================================
-- ACCESS: public.learner_acquisition
-- ===================================================
-- Reads:  DriveRush staff (the growth page, through admin_conversion).
-- Writes: No client: record_acquisition (the learner's own row, once).
-- Grants: anon: none; authenticated: SELECT
alter table public.learner_acquisition enable row level security;

create policy "learner_acquisition: staff read"
  on public.learner_acquisition for select to authenticated
  using ((select private.is_staff()));

-- ── supabase/schemas/profiles/rls/user_roles_rls.sql
-- ===================================================
-- ACCESS: public.user_roles
-- ===================================================
-- Reads:  Each account reads its own roles; a DriveRush su reads all.
-- Writes: No client: sign-up adds `user`, grant_platform_role and
--         revoke_platform_role (su) change the rest.
-- Grants: anon: none; authenticated: SELECT
--         (supabase/schemas/_grants/table_privileges.sql)
alter table public.user_roles enable row level security;

create policy "user_roles: read own or su"
  on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_su()));

-- ── supabase/schemas/schools/rls/schools_rls.sql
-- ===================================================
-- ACCESS: public.schools
-- ===================================================
-- Reads:  DriveRush staff; the school's owner and admins; a learner the
--         school has added (any link, so a pending invite shows its name).
-- Writes: No client: admin_create_school, admin_set_school_status and
--         admin_hand_over_school (staff).
-- Grants: anon: none; authenticated: SELECT
alter table public.schools enable row level security;

create policy "schools: staff, members and linked learners read"
  on public.schools for select to authenticated
  using ((select private.is_staff()) or private.is_school_member(id) or private.has_school_link(id));

-- ===================================================
-- ACCESS: public.school_branches
-- ===================================================
-- Reads:  DriveRush staff; the school's owner and admins (every branch, so
--         an admin can see where colleagues work); its linked learners.
-- Writes: No client: school_create_branch and school_update_branch (owner).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_branches enable row level security;

create policy "school_branches: staff, members and linked learners read"
  on public.school_branches for select to authenticated
  using ((select private.is_staff()) or private.is_school_member(school_id) or private.has_school_link(school_id));

-- ===================================================
-- ACCESS: public.school_members
-- ===================================================
-- Reads:  DriveRush staff; the school's owner and admins.
-- Writes: No client: admin_create_school, admin_hand_over_school
--         (staff); school_add_admin and school_remove_admin (owner).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_members enable row level security;

create policy "school_members: staff and members read"
  on public.school_members for select to authenticated
  using ((select private.is_staff()) or private.is_school_member(school_id));

-- ===================================================
-- ACCESS: public.school_member_branches
-- ===================================================
-- Reads:  DriveRush staff; the school's owner and admins.
-- Writes: No client: school_add_admin and school_set_admin_branches (owner).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_member_branches enable row level security;

create policy "school_member_branches: staff and members read"
  on public.school_member_branches for select to authenticated
  using ((select private.is_staff()) or private.is_school_member(school_id));

-- ===================================================
-- ACCESS: public.school_member_invites
-- ===================================================
-- Reads:  DriveRush staff; the school's owner.
-- Writes: No client: school_add_admin, school_cancel_member_invite (owner),
--         admin_create_school, admin_hand_over_school (staff);
--         school_accept_member_invite when the person says yes.
-- Grants: anon: none; authenticated: SELECT
alter table public.school_member_invites enable row level security;

create policy "school_member_invites: staff and owner read"
  on public.school_member_invites for select to authenticated
  using ((select private.is_staff()) or private.is_school_owner(school_id));

-- ===================================================
-- ACCESS: public.school_profiles
-- ===================================================
-- Reads:  anyone, guests included: an active school's profile is public
--         (what learners read about it). The school's owner and admins and
--         DriveRush staff also read it while the school is suspended or
--         archived. `updated_by` (who edited) is granted to nobody.
-- Writes: No client: school_update_profile (owner, staff: the words,
--         contacts and colours); school_set_logo (the server, after
--         uploading the file). No client ever writes a media path.
-- Grants: anon: SELECT (public columns); authenticated: SELECT (public columns)
alter table public.school_profiles enable row level security;

create policy "school_profiles: anyone reads active schools"
  on public.school_profiles for select to anon
  using (private.is_active_school(school_id));

create policy "school_profiles: public if active; members and staff"
  on public.school_profiles for select to authenticated
  using (
    private.is_active_school(school_id)
    or private.is_school_member(school_id)
    or (select private.is_staff())
  );

-- ===================================================
-- ACCESS: public.school_liveries
-- ===================================================
-- Reads:  anyone, guests included: the live livery of an active school
--         (the board shows it to everyone). DriveRush staff read every
--         livery: drafts, live and retired. `created_by` is granted to nobody.
-- Writes: DriveRush staff only (password or Google session, private.is_staff):
--           insert  a draft (status draft, published_at null: the table's
--                   defaults; the columns are not granted)
--           update  a livery's content (label, colours, media paths)
--           delete  a livery that is not live
--         Going live or retiring is admin_publish_livery and
--         admin_retire_livery (staff), which keep one live livery per
--         school. `npm run livery:publish` signs in as staff and goes
--         through these same policies.
-- Grants: anon: SELECT (content columns);
--         authenticated: SELECT (content columns), INSERT and UPDATE (content
--         columns), DELETE
alter table public.school_liveries enable row level security;

create policy "school_liveries: anyone reads live liveries"
  on public.school_liveries for select to anon
  using (status = 'live' and private.is_active_school(school_id));

create policy "school_liveries: anyone reads live liveries, staff read all"
  on public.school_liveries for select to authenticated
  using (
    (status = 'live' and private.is_active_school(school_id))
    or (select private.is_staff())
  );

create policy "school_liveries: staff insert drafts"
  on public.school_liveries for insert to authenticated
  with check ((select private.is_staff()) and status = 'draft');

create policy "school_liveries: staff update"
  on public.school_liveries for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "school_liveries: staff delete all but the live one"
  on public.school_liveries for delete to authenticated
  using ((select private.is_staff()) and status <> 'live');

-- ===================================================
-- ACCESS: public.school_sponsorships
-- ===================================================
-- Reads:  DriveRush staff. board_schools() says only whether one is current.
-- Writes: No client: admin_set_sponsorship and admin_end_sponsorship (staff).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_sponsorships enable row level security;

create policy "school_sponsorships: staff read"
  on public.school_sponsorships for select to authenticated
  using ((select private.is_staff()));

-- ── supabase/schemas/billing/rls/billing_rls.sql
-- ===================================================
-- ACCESS: public.plans
-- ===================================================
-- Reads:  Anyone reads active plans (the pricing page); staff read all.
-- Writes: No client: a migration (the first rows), then the su's
--         admin_set_plan_price and admin_set_school_pass_terms.
-- Grants: anon: SELECT; authenticated: SELECT
alter table public.plans enable row level security;

-- One policy per role and command, so Postgres never evaluates two
-- permissive policies for the same read (advisor: multiple_permissive_policies).
-- anon gets its own: it cannot call private.is_staff().
create policy "plans: guests read active"
  on public.plans for select to anon
  using (is_active);

create policy "plans: signed-in read active, staff read all"
  on public.plans for select to authenticated
  using (is_active or (select private.is_staff()));

-- ===================================================
-- ACCESS: public.learner_subscriptions
-- ===================================================
-- Reads:  A learner reads their own passes; DriveRush staff read all.
-- Writes: No client: settle_payment and refund_payment (service role), or
--         staff grants (service role).
-- Grants: anon: none; authenticated: SELECT
alter table public.learner_subscriptions enable row level security;

create policy "learner_subscriptions: read own or staff"
  on public.learner_subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

-- ===================================================
-- ACCESS: public.learner_tracks
-- ===================================================
-- Reads:  A learner reads their own tracks; DriveRush staff read all.
-- Writes: No client: the account trigger (own track), settle_payment (a
--         school track), choose_track (chosen_at), all security definer.
-- Grants: anon: none; authenticated: SELECT
alter table public.learner_tracks enable row level security;

create policy "learner_tracks: read own or staff"
  on public.learner_tracks for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

-- ===================================================
-- ACCESS: public.school_subscriptions
-- ===================================================
-- Reads:  The school's owner; DriveRush staff.
-- Writes: No client: the payment flow or staff (service role).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_subscriptions enable row level security;

create policy "school_subscriptions: owner or staff read"
  on public.school_subscriptions for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_owned_school_ids()));

-- ===================================================
-- ACCESS: public.payments
-- ===================================================
-- Reads:  The learner who paid; the owner of the school they paid through;
--         staff. Branch admins see their branches' payments through
--         school_earnings, never the table.
-- Writes: No client: start_pass_checkout (a pending row for the caller) and
--         the payment flow (service role: settle, fail, refund).
-- Grants: anon: none; authenticated: SELECT
alter table public.payments enable row level security;

create policy "payments: payer, school owner or staff read"
  on public.payments for select to authenticated
  using (
    payer_user_id = (select auth.uid())
    or (select private.is_staff())
    or school_id in (select private.my_owned_school_ids())
  );

-- ===================================================
-- ACCESS: public.school_payment_settings
-- ===================================================
-- Reads:  The school's owner; DriveRush staff. Branch admins get the code and
--         price through school_pass_info; learners resolve a code through
--         pass_school_by_code.
-- Writes: No client: admin_set_school_payments, admin_review_bank (staff),
--         school_request_bank (the server, after its owner check), school_set_pass_price
--         (owner).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_payment_settings enable row level security;

create policy "school_payment_settings: owner or staff read"
  on public.school_payment_settings for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_owned_school_ids()));

-- ===================================================
-- ACCESS: public.school_deals
-- ===================================================
-- Reads:  The school's owner and admins (its Agreement page); DriveRush staff.
-- Writes: No client: admin_set_school_deal, admin_create_school (staff),
--         admin_mark_deal_notified (staff), school_acknowledge_deal (owner).
--         Append-only (private.school_deals_append_only).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_deals enable row level security;

create policy "school_deals: school team or staff read"
  on public.school_deals for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_school_ids()));

-- ===================================================
-- ACCESS: public.price_offers
-- ===================================================
-- Reads:  DriveRush staff (the console's Pricing page). Everyone else sees
--         today's prices through pass_prices().
-- Writes: No client: admin_create_price_offer, admin_stop_price_offer (su).
-- Grants: anon: none; authenticated: SELECT
alter table public.price_offers enable row level security;

create policy "price_offers: staff read"
  on public.price_offers for select to authenticated
  using ((select private.is_staff()));

-- ── supabase/schemas/students/rls/school_student_links_rls.sql
-- ===================================================
-- ACCESS: public.school_student_links
-- ===================================================
-- Reads:  A learner reads their own links (pending invites included); the
--         school's owner and every admin read every link of the school (an
--         admin runs every branch, owner 2026-11-30); DriveRush staff read
--         all.
-- Writes: No client: school_add_student, school_release_student,
--         school_cancel_student_invite, school_move_student_branch (school),
--         learner_accept_school_link, learner_leave_school (learner),
--         settle_payment (enrols a paying learner).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_student_links enable row level security;

create policy "school_student_links: learner, school or staff read"
  on public.school_student_links for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_staff())
    or school_id in (select private.my_school_ids())
  );

-- ===================================================
-- ACCESS: public.school_invite_declines
-- ===================================================
-- Reads:  The learner who declined; DriveRush staff. Never the school: to it
--         a declined invite stays pending (owner, 2026-11-30).
-- Writes: No client: learner_decline_school_link; settle_payment and
--         learner_accept_school_link remove it.
-- Grants: anon: none; authenticated: SELECT
alter table public.school_invite_declines enable row level security;

create policy "school_invite_declines: read own or staff"
  on public.school_invite_declines for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

-- ── supabase/schemas/audit/rls/audit_rls.sql
-- ===================================================
-- ACCESS: public.school_audit_events
-- ===================================================
-- Reads:  The school's owner reads every row of their school; an admin
--         reads the rows they did themselves; DriveRush staff read all
--         (owner, 2026-11-30). A student's history and the activity page
--         go through school_student_history and school_activity.
-- Writes: No client, ever: private.audit inside the function that made the
--         change. No update or delete for anyone (append-only).
-- Grants: anon: none; authenticated: SELECT
alter table public.school_audit_events enable row level security;

create policy "school_audit_events: owner, own actions or staff read"
  on public.school_audit_events for select to authenticated
  using (
    actor_id = (select auth.uid())
    or (select private.is_staff())
    or school_id in (select private.my_owned_school_ids())
  );

-- ===================================================
-- ACCESS: public.platform_audit_events
-- ===================================================
-- Reads:  The DriveRush su (the console's Pricing page).
-- Writes: No client, ever: private.platform_audit inside the function that
--         made the change. No update or delete for anyone (append-only).
-- Grants: anon: none; authenticated: SELECT
alter table public.platform_audit_events enable row level security;

create policy "platform_audit_events: su read"
  on public.platform_audit_events for select to authenticated
  using ((select private.is_su()));

-- ── supabase/schemas/notifications/rls/notifications_rls.sql
-- ===================================================
-- ACCESS: notifications (owner, 2026-11-30)
-- ===================================================
-- notification_kinds:       anyone signed in reads the catalogue (words for
--                           the preferences page); no client writes.
-- notifications:            the person told reads their own; no client
--                           writes (private.notify; marked read through
--                           mark_notifications_read).
-- notification_preferences: the person reads their own; writes through
--                           set_notification_preference.
-- notification_scopes:      the person reads their own; writes through
--                           set_notification_scope.
-- Grants: anon: none; authenticated: SELECT on all four.
alter table public.notification_kinds enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_scopes enable row level security;

create policy "notification_kinds: signed-in read"
  on public.notification_kinds for select to authenticated
  using (true);

create policy "notifications: own read"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy "notification_preferences: own read"
  on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notification_scopes: own read"
  on public.notification_scopes for select to authenticated
  using (user_id = (select auth.uid()));

-- ── supabase/schemas/progress/rls/learner_progress_rls.sql
-- ===================================================
-- ACCESS: public.learner_progress
-- ===================================================
-- Reads:  A learner reads their own rows, on every track. Their school
--         (owner, branch admin) reads its own track of them, and staff read
--         them, through school_student_progress.
-- Writes: A learner inserts and updates their own rows where
--         private.can_write_progress allows: any store on their own track;
--         on a school track only the board course, and only while a pass on
--         it runs (an ended pass's track is read-only). They may delete
--         their own rows where they may write them.
-- Grants: anon: none; authenticated: SELECT, INSERT(data, store, track_id, user_id, version),
--         UPDATE(data, store, track_id, user_id, version), DELETE
alter table public.learner_progress enable row level security;

create policy "learner_progress: read own"
  on public.learner_progress for select to authenticated
  using (user_id = (select auth.uid()));

create policy "learner_progress: insert own"
  on public.learner_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_write_progress(track_id, store));

create policy "learner_progress: update own"
  on public.learner_progress for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.can_write_progress(track_id, store));

create policy "learner_progress: delete own"
  on public.learner_progress for delete to authenticated
  using (user_id = (select auth.uid()) and private.can_write_progress(track_id, store));

-- ── supabase/schemas/progress/rls/catalog_rls.sql
-- ===================================================
-- ACCESS: the course catalog
-- ===================================================
-- Reads:  DriveRush staff. The app reads the catalog through owner-rights
--         functions (progress reads); the levels themselves ship in code.
-- Writes: No client: private.catalog_sync (service role: seeds, deploy).
-- Grants: anon: none; authenticated: SELECT (staff only, by policy)
alter table public.catalog_courses enable row level security;
create policy "catalog_courses: staff read"
  on public.catalog_courses for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_units enable row level security;
create policy "catalog_units: staff read"
  on public.catalog_units for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_challenges enable row level security;
create policy "catalog_challenges: staff read"
  on public.catalog_challenges for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_levels enable row level security;
create policy "catalog_levels: staff read"
  on public.catalog_levels for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_level_aliases enable row level security;
create policy "catalog_level_aliases: staff read"
  on public.catalog_level_aliases for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_signs enable row level security;
create policy "catalog_signs: staff read"
  on public.catalog_signs for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_blocks enable row level security;
create policy "catalog_blocks: staff read"
  on public.catalog_blocks for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_skills enable row level security;
create policy "catalog_skills: staff read"
  on public.catalog_skills for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_meta enable row level security;
create policy "catalog_meta: staff read"
  on public.catalog_meta for select to authenticated
  using ((select private.is_staff()));

-- ── supabase/schemas/progress/rls/progress_tables_rls.sql
-- ===================================================
-- ACCESS: learner events and the progress tables
-- ===================================================
-- Reads:  DriveRush staff. Learners keep their own progress on the phone
--         (and read their own lesson attempts);
--         schools read their own track of their students, and staff
--         everyone, through the progress read functions (owner-rights, with
--         their own guards), never these tables directly.
-- Writes: No client: private.ingest_learner_events (through
--         record_learner_events), private.merge_progress_blob (trigger), the
--         nightly job.
-- Grants: anon: none; authenticated: SELECT (staff only, by policy)
alter table public.learner_events enable row level security;
create policy "learner_events: staff read"
  on public.learner_events for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_level_progress enable row level security;
create policy "learner_level_progress: staff read"
  on public.learner_level_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_task_progress enable row level security;
create policy "learner_task_progress: staff read"
  on public.learner_task_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_rule_faults enable row level security;
create policy "learner_rule_faults: staff read"
  on public.learner_rule_faults for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_sign_progress enable row level security;
create policy "learner_sign_progress: staff read"
  on public.learner_sign_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_mock_results enable row level security;
create policy "learner_mock_results: staff read"
  on public.learner_mock_results for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_daily_activity enable row level security;
create policy "learner_daily_activity: staff read"
  on public.learner_daily_activity for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_track_summary enable row level security;
create policy "learner_track_summary: staff read"
  on public.learner_track_summary for select to authenticated
  using ((select private.is_staff()));

alter table public.platform_daily_stats enable row level security;
create policy "platform_daily_stats: staff read"
  on public.platform_daily_stats for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_block_progress enable row level security;
create policy "learner_block_progress: staff read"
  on public.learner_block_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_skill_progress enable row level security;
create policy "learner_skill_progress: staff read"
  on public.learner_skill_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_lesson_progress enable row level security;
create policy "learner_lesson_progress: staff read"
  on public.learner_lesson_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_chapter_progress enable row level security;
create policy "learner_chapter_progress: staff read"
  on public.learner_chapter_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_course_progress enable row level security;
create policy "learner_course_progress: staff read"
  on public.learner_course_progress for select to authenticated
  using ((select private.is_staff()));

-- A learner reads their own goes at lessons; schools only through
-- school_theory_overview and school_theory_lesson.
alter table public.learner_lesson_attempts enable row level security;
create policy "learner_lesson_attempts: own or staff read"
  on public.learner_lesson_attempts for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

-- ── supabase/schemas/ledger/rls/ledger_rls.sql
-- ===================================================
-- ACCESS: the ledger tables
-- ===================================================
-- Reads:  DriveRush staff read every book; a school's owner reads their
--         school's book (its accounts, entries, lines and payouts), never
--         DriveRush's; branch admins and learners read none of it.
-- Writes: No client: private.post_entry (through the money events and the
--         su functions) and the nightly job (service role).
-- Grants: anon: none; authenticated: SELECT

alter table public.ledger_books enable row level security;
create policy "ledger_books: staff or the school's owner read"
  on public.ledger_books for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_owned_school_ids()));

alter table public.ledger_accounts enable row level security;
create policy "ledger_accounts: staff or the book's school owner read"
  on public.ledger_accounts for select to authenticated
  using (
    (select private.is_staff())
    or private.owns_ledger_book(book_id)
  );

alter table public.journal_entries enable row level security;
create policy "journal_entries: staff or the school's owner read"
  on public.journal_entries for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_owned_school_ids()));

alter table public.journal_lines enable row level security;
create policy "journal_lines: staff or the school's owner read"
  on public.journal_lines for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_owned_school_ids()));

alter table public.ledger_periods enable row level security;
create policy "ledger_periods: staff read"
  on public.ledger_periods for select to authenticated
  using ((select private.is_staff()));

alter table public.revenue_schedules enable row level security;
create policy "revenue_schedules: staff read"
  on public.revenue_schedules for select to authenticated
  using ((select private.is_staff()));

alter table public.paystack_settlements enable row level security;
create policy "paystack_settlements: staff or the school's owner read"
  on public.paystack_settlements for select to authenticated
  using ((select private.is_staff()) or school_id in (select private.my_owned_school_ids()));

-- ── supabase/schemas/promos/rls/promos_rls.sql
-- ===================================================
-- ACCESS: public.advertisers
-- ===================================================
-- Reads:  DriveRush staff only (the console's Promotions pages).
-- Writes: DriveRush staff insert and update (archive, never delete);
--         every change lands in promo_audit_events (trigger).
-- Grants: anon: none; authenticated: SELECT, INSERT and UPDATE of the
--         content columns (not created_by)
alter table public.advertisers enable row level security;

create policy "advertisers: staff read"
  on public.advertisers for select to authenticated
  using ((select private.is_staff()));

create policy "advertisers: staff insert"
  on public.advertisers for insert to authenticated
  with check ((select private.is_staff()));

create policy "advertisers: staff update"
  on public.advertisers for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

-- ===================================================
-- ACCESS: public.promos
-- ===================================================
-- Reads:  DriveRush staff only. Learners and guests read the promotions
--         shown now through active_promos(), without the deal.
-- Writes: DriveRush staff insert, edit, switch on and off, archive, and
--         delete one that was never on (promos_before_delete). The 5-livery
--         cap and the pictures needed to switch on are triggers
--         (private.promos_before_write); every change is audited.
--         first_active_at and created_by are not granted.
-- Grants: anon: none; authenticated: SELECT, INSERT and UPDATE of the
--         content columns, DELETE
alter table public.promos enable row level security;

create policy "promos: staff read"
  on public.promos for select to authenticated
  using ((select private.is_staff()));

create policy "promos: staff insert"
  on public.promos for insert to authenticated
  with check ((select private.is_staff()));

create policy "promos: staff update"
  on public.promos for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "promos: staff delete"
  on public.promos for delete to authenticated
  using ((select private.is_staff()));

-- ===================================================
-- ACCESS: public.promo_placements
-- ===================================================
-- Reads:  DriveRush staff only (active_promos() lists a promotion's places).
-- Writes: DriveRush staff switch places on and off; audited.
-- Grants: anon: none; authenticated: SELECT, INSERT, UPDATE (an upsert), DELETE
alter table public.promo_placements enable row level security;

create policy "promo_placements: staff read"
  on public.promo_placements for select to authenticated
  using ((select private.is_staff()));

create policy "promo_placements: staff insert"
  on public.promo_placements for insert to authenticated
  with check ((select private.is_staff()));

create policy "promo_placements: staff update"
  on public.promo_placements for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "promo_placements: staff delete"
  on public.promo_placements for delete to authenticated
  using ((select private.is_staff()));

-- ===================================================
-- ACCESS: public.promo_audit_events
-- ===================================================
-- Reads:  DriveRush staff.
-- Writes: No client, ever: the triggers on advertisers, promos and
--         promo_placements. No update or delete for anyone (append-only).
-- Grants: anon: none; authenticated: SELECT
alter table public.promo_audit_events enable row level security;

create policy "promo_audit_events: staff read"
  on public.promo_audit_events for select to authenticated
  using ((select private.is_staff()));

-- ── supabase/schemas/leaderboards/rls/points_rls.sql
-- ===================================================
-- ACCESS: public.learner_point_items, public.learner_points, public.learner_points_week
-- ===================================================
-- Reads:  No client, the learner included: the leaderboards are read through
--         leaderboard, my_leaderboard_rank (names, schools and points only,
--         never an id), and staff through the same functions.
-- Writes: No client: private.raise_points, private.refresh_learner_points.
-- Grants: anon: none; authenticated: none
alter table public.learner_point_items enable row level security;
alter table public.learner_points enable row level security;
alter table public.learner_points_week enable row level security;

create policy "learner_point_items: clients no access"
  on public.learner_point_items for all to anon, authenticated
  using (false) with check (false);

create policy "learner_points: clients no access"
  on public.learner_points for all to anon, authenticated
  using (false) with check (false);

create policy "learner_points_week: clients no access"
  on public.learner_points_week for all to anon, authenticated
  using (false) with check (false);

-- ── supabase/schemas/referrals/rls/referral_rewards_rls.sql
-- ===================================================
-- ACCESS: public.referral_rewards
-- ===================================================
-- Reads:  The inviter reads their own rewards; DriveRush staff read all.
--         The learner's page reads my_referrals (names, never ids or emails).
-- Writes: No client: reward_referral (settle_payment) and reverse_referral
--         (refund_payment), service role; append-only (a trigger).
-- Grants: anon: none; authenticated: SELECT
alter table public.referral_rewards enable row level security;

create policy "referral_rewards: inviter or staff read"
  on public.referral_rewards for select to authenticated
  using (inviter_id = (select auth.uid()) or (select private.is_staff()));

-- ── supabase/schemas/realtime/school_broadcasts.sql
-- ===================================================
-- REALTIME: dashboards that update themselves (owner, 2026-11-26)
-- ===================================================
-- A school's dashboard and the DriveRush console listen on private broadcast
-- topics and re-read their loaders when something changes, as thinkrush's
-- admin console does:
--
--   school:<school_id>  a payment through the school settled or was refunded,
--                       a student was added, joined, moved or left, an admin
--                       or invite changed, its bank, price or deal changed
--   console             any payment, any bank waiting for a check
--
-- The message says only which table changed and how: never a name, an email
-- or an amount. The page re-reads its own data through row level security.
-- Broadcasting never fails the write that caused it.
--
-- Who may listen: the policy on realtime.messages below. Every channel is
-- private; no client may broadcast (no INSERT policy): only the database does
-- (realtime.send).

-- Access:  trigger (never called directly; service_role only)
-- Guard:   none (the grant is the gate)
-- Callers: triggers on payments, school_student_links, school_members,
--          school_member_invites, school_payment_settings, school_deals
create or replace function private.broadcast_school_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := coalesce(
    (to_jsonb(NEW) ->> 'school_id')::uuid,
    (to_jsonb(OLD) ->> 'school_id')::uuid
  );
  v_payload jsonb := jsonb_build_object('table', TG_TABLE_NAME, 'op', TG_OP);
  v_console boolean := TG_TABLE_NAME in ('payments', 'school_payment_settings');
begin
  begin
    if v_school_id is not null then
      execute 'select realtime.send($1, $2, $3, $4)'
        using v_payload, lower(TG_OP), 'school:' || v_school_id::text, true;
    end if;
    if v_console then
      execute 'select realtime.send($1, $2, $3, $4)'
        using v_payload, lower(TG_OP), 'console', true;
    end if;
  exception
    when others then
      raise warning '[school-broadcast] % on %: % (sqlstate %)',
        TG_OP, TG_TABLE_NAME, sqlerrm, sqlstate;
  end;
  return null;
end;
$$;

revoke all on function private.broadcast_school_change() from public;
grant execute on function private.broadcast_school_change() to service_role;

comment on function private.broadcast_school_change() is
  'Trigger: tells school:<id> (and console, for money) that a table changed; no row data.';

-- A payment matters to a dashboard once it settles, fails or is refunded.
create or replace trigger payments_broadcast
  after update of status on public.payments
  for each row
  when (OLD.status is distinct from NEW.status)
  execute function private.broadcast_school_change();

create or replace trigger school_student_links_broadcast
  after insert or update or delete on public.school_student_links
  for each row execute function private.broadcast_school_change();

create or replace trigger school_members_broadcast
  after insert or update or delete on public.school_members
  for each row execute function private.broadcast_school_change();

create or replace trigger school_member_invites_broadcast
  after insert or update or delete on public.school_member_invites
  for each row execute function private.broadcast_school_change();

create or replace trigger school_payment_settings_broadcast
  after insert or update on public.school_payment_settings
  for each row execute function private.broadcast_school_change();

-- A new deal, or the owner reading one (owner, 2026-12-03).
create or replace trigger school_deals_broadcast
  after insert or update on public.school_deals
  for each row execute function private.broadcast_school_change();

-- ===================================================
-- ACCESS: realtime.messages (who hears which topic)
-- ===================================================
-- Reads:  school:<id>: that school's owner and admins, and DriveRush staff.
--         console: DriveRush staff. user:<id>: that person only (their
--         other phones hear that progress was saved; their bell hears a
--         notification). Any other topic: nobody.
-- Writes: No client (no INSERT policy): only realtime.send in the database.
drop policy if exists "realtime.messages: topic-gated read" on realtime.messages;

create policy "realtime.messages: topic-gated read"
  on realtime.messages for select to authenticated
  using (
    extension = 'broadcast'
    and case
      when topic = 'console' then (select private.is_staff())
      when topic ~ '^school:[0-9a-f-]{36}$' then
        (select private.is_staff())
        or private.is_school_member(substr(topic, 8)::uuid)
      when topic ~ '^user:[0-9a-f-]{36}$' then
        substr(topic, 6)::uuid = (select auth.uid())
      else false
    end
  );

-- ── supabase/schemas/_grants/function_privileges.sql
-- ===================================================
-- GRANTS: who may execute our functions
-- ===================================================
-- The only place that grants EXECUTE to anon or authenticated. Every other
-- /schemas file grants to service_role at most. The declared intent, with a
-- guard and callers per function, is tests.function_access in
-- supabase/tests/database/000_security_manifest.test.sql; the security_*
-- pgTAP files fail when this file and the manifest disagree.
--
-- An owner-rights (SECURITY DEFINER) function a client can reach lives in
-- schema private, which the Data API does not expose; its Data API name is a
-- SECURITY INVOKER wrapper of the same name in public. The wrapper runs with
-- the caller's rights, so a caller needs EXECUTE on both.
--
-- Listed last in supabase/config.toml schema_paths (with table_privileges.sql)
-- and copied verbatim into a migration whenever it changes.

-- ── 1. Nothing is executable by clients by default ──────────────────────
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema private
  grant execute on functions to service_role;

-- ── 2. Start from nothing ───────────────────────────────────────────────
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema private to service_role;

-- A signed-in client resolves a private function only through a public
-- wrapper or a policy; USAGE lets those calls reach the schema. The Data API
-- does not expose private, so USAGE alone reaches nothing.
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- ── 3. Row level security helpers (policies run as the caller) ──────────
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_su() to authenticated;
grant execute on function private.is_school_owner(uuid) to authenticated;
grant execute on function private.is_school_member(uuid) to authenticated;
grant execute on function private.my_school_ids() to authenticated;
grant execute on function private.my_owned_school_ids() to authenticated;
grant execute on function private.can_see_branch(uuid) to service_role;
grant execute on function private.has_school_link(uuid) to authenticated;
grant execute on function private.can_write_progress(uuid, text) to authenticated;

-- ── 3b. Anyone, guests included (public data only) ──────────────────────
grant execute on function public.board_schools() to anon, authenticated;
grant execute on function private.board_schools() to anon, authenticated;
-- Today's prices of DriveRush's own passes (owner, 2026-12-06): /pass, the
-- offer banner and the ad landing page, for guests too.
grant execute on function public.pass_prices() to anon, authenticated;
grant execute on function private.pass_prices() to anon, authenticated;
-- Row level security helper for the public profile and livery policies.
grant execute on function private.is_active_school(uuid) to anon, authenticated;
-- The promotions shown now (exclusive liveries and ads; never the deal).
grant execute on function public.active_promos() to anon, authenticated;
grant execute on function private.active_promos() to anon, authenticated;

-- ── 3c. CHECKs on tables staff write directly (school_liveries) ─────────
-- A CHECK runs its function as the writer. These only test their own
-- arguments (a colour, a media path in the school's folder) and read no
-- table, so any signed-in caller may run them.
grant execute on function private.valid_hex_colour(text) to authenticated;
grant execute on function private.valid_media_path(text, uuid) to authenticated;
grant execute on function private.is_livery_path(text) to authenticated;
grant execute on function private.valid_media_paths(jsonb, uuid) to authenticated;
grant execute on function private.valid_media_ref(jsonb, uuid) to authenticated;
grant execute on function private.valid_paint(jsonb, uuid) to authenticated;
-- The same for promos (staff write them directly) and the promo-media policies.
grant execute on function private.valid_promo_path(text, uuid, text) to authenticated;
grant execute on function private.valid_promo_ref(jsonb, uuid, text) to authenticated;
grant execute on function private.valid_promo_media(jsonb, uuid) to authenticated;
grant execute on function private.is_promo_path(text) to authenticated;

-- ── 4. Learners, with their own session ─────────────────────────────────
grant execute on function public.my_entitlement() to authenticated;
grant execute on function private.my_entitlement() to authenticated;
grant execute on function public.learner_accept_school_link(uuid) to authenticated;
grant execute on function private.learner_accept_school_link(uuid) to authenticated;
grant execute on function public.learner_decline_school_link(uuid) to authenticated;
grant execute on function private.learner_decline_school_link(uuid) to authenticated;
grant execute on function public.my_school_invites() to authenticated;
grant execute on function private.my_school_invites() to authenticated;
grant execute on function public.learner_leave_school(uuid) to authenticated;
grant execute on function private.learner_leave_school(uuid) to authenticated;
grant execute on function public.pass_school_by_code(text) to authenticated;
grant execute on function private.pass_school_by_code(text) to authenticated;
-- The school search on /pass (owner, 2026-12-05): paying schools' names,
-- codes, towns and logos, signed in only.
grant execute on function public.pass_school_search(text) to authenticated;
grant execute on function private.pass_school_search(text) to authenticated;
grant execute on function public.start_pass_checkout(text, text, uuid, uuid) to authenticated;
grant execute on function public.my_pass_offers() to authenticated;
grant execute on function public.my_tracks() to authenticated;
grant execute on function public.record_learner_events(timestamptz, jsonb) to authenticated;
grant execute on function private.record_learner_events(timestamptz, jsonb) to authenticated;
grant execute on function private.my_tracks() to authenticated;
grant execute on function public.my_theory_progress() to authenticated;
grant execute on function private.my_theory_progress() to authenticated;
grant execute on function public.choose_track(uuid) to authenticated;
grant execute on function private.choose_track(uuid) to authenticated;
grant execute on function private.my_pass_offers() to authenticated;
grant execute on function private.start_pass_checkout(text, text, uuid, uuid) to authenticated;
-- Points and leaderboards (owner, 2026-12-03): signed in only since
-- accounts are required (owner, 2026-12-04); no ids, a private learner
-- masked, a school's board only its people (the private bodies check).
grant execute on function public.leaderboard(text, text, uuid, integer) to authenticated;
grant execute on function private.leaderboard(text, text, uuid, integer) to authenticated;
grant execute on function public.my_leaderboard_rank(text, text, uuid) to authenticated;
grant execute on function private.my_leaderboard_rank(text, text, uuid) to authenticated;
grant execute on function public.my_leaderboard_school() to authenticated;
grant execute on function private.my_leaderboard_school() to authenticated;
-- The learner's profile (owner, 2026-12-04): their own, onboarding and
-- settings, whether a username is free, and another learner's card.
grant execute on function public.my_profile() to authenticated;
grant execute on function private.my_profile() to authenticated;
grant execute on function public.username_available(text) to authenticated;
grant execute on function private.username_available(text) to authenticated;
grant execute on function public.complete_onboarding(text, text, boolean) to authenticated;
grant execute on function private.complete_onboarding(text, text, boolean) to authenticated;
grant execute on function public.update_my_profile(text, text, boolean) to authenticated;
grant execute on function private.update_my_profile(text, text, boolean) to authenticated;
grant execute on function public.profile_by_username(text) to authenticated;
grant execute on function private.profile_by_username(text) to authenticated;
-- Learner invites (owner, 2026-12-03): recording who invited them, once,
-- and their own link, friends and days.
grant execute on function public.claim_referral(text) to authenticated;
grant execute on function private.claim_referral(text) to authenticated;
grant execute on function public.my_referrals() to authenticated;
grant execute on function private.my_referrals() to authenticated;

-- ── 5. School owners and admins (each checks the caller's school role) ──
grant execute on function public.school_create_branch(uuid, text, text) to authenticated;
grant execute on function private.school_create_branch(uuid, text, text) to authenticated;
grant execute on function public.school_update_branch(uuid, text, text, boolean) to authenticated;
grant execute on function private.school_update_branch(uuid, text, text, boolean) to authenticated;
grant execute on function public.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) to authenticated;
grant execute on function private.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) to authenticated;
grant execute on function public.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) to authenticated;
grant execute on function private.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) to authenticated;
grant execute on function public.school_add_admin(uuid, text, uuid[]) to authenticated;
grant execute on function private.school_add_admin(uuid, text, uuid[]) to authenticated;
grant execute on function public.school_set_admin_branches(uuid, uuid[]) to authenticated;
grant execute on function private.school_set_admin_branches(uuid, uuid[]) to authenticated;
grant execute on function public.school_remove_admin(uuid) to authenticated;
grant execute on function private.school_remove_admin(uuid) to authenticated;
grant execute on function public.school_cancel_member_invite(uuid) to authenticated;
grant execute on function private.school_cancel_member_invite(uuid) to authenticated;
grant execute on function public.school_add_student(uuid, text) to authenticated;
grant execute on function private.school_add_student(uuid, text) to authenticated;
grant execute on function public.school_add_students(uuid, text[]) to authenticated;
grant execute on function private.school_add_students(uuid, text[]) to authenticated;
grant execute on function public.school_leave_as_admin(uuid) to authenticated;
grant execute on function private.school_leave_as_admin(uuid) to authenticated;
grant execute on function public.school_release_student(uuid) to authenticated;
grant execute on function private.school_release_student(uuid) to authenticated;
grant execute on function public.school_enrol_self_joined(uuid) to authenticated;
grant execute on function private.school_enrol_self_joined(uuid) to authenticated;
grant execute on function public.school_cancel_student_invite(uuid) to authenticated;
grant execute on function private.school_cancel_student_invite(uuid) to authenticated;
grant execute on function public.school_move_student_branch(uuid, uuid) to authenticated;
grant execute on function private.school_move_student_branch(uuid, uuid) to authenticated;
grant execute on function public.school_members_list(uuid) to authenticated;
grant execute on function private.school_members_list(uuid) to authenticated;
grant execute on function public.school_student_progress(uuid, uuid, text) to authenticated;
grant execute on function private.school_student_progress(uuid, uuid, text) to authenticated;
grant execute on function public.school_roster(uuid, uuid, text, text, text, integer, integer, text) to authenticated;
grant execute on function private.school_roster(uuid, uuid, text, text, text, integer, integer, text) to authenticated;
grant execute on function public.school_invites(uuid, text, text, text, integer, integer) to authenticated;
grant execute on function private.school_invites(uuid, text, text, text, integer, integer) to authenticated;
grant execute on function public.school_invite_counts(uuid) to authenticated;
grant execute on function private.school_invite_counts(uuid) to authenticated;
grant execute on function public.school_student_detail(uuid, uuid) to authenticated;
grant execute on function private.school_student_detail(uuid, uuid) to authenticated;
grant execute on function public.school_class_overview(uuid, uuid) to authenticated;
grant execute on function private.school_class_overview(uuid, uuid) to authenticated;
grant execute on function public.school_theory_overview(uuid, uuid) to authenticated;
grant execute on function private.school_theory_overview(uuid, uuid) to authenticated;
grant execute on function public.school_theory_lesson(uuid, text, uuid) to authenticated;
grant execute on function private.school_theory_lesson(uuid, text, uuid) to authenticated;
grant execute on function public.school_enrolment_weeks(uuid, uuid, integer) to authenticated;
grant execute on function private.school_enrolment_weeks(uuid, uuid, integer) to authenticated;
grant execute on function public.school_revenue_months(uuid, integer) to authenticated;
grant execute on function private.school_revenue_months(uuid, integer) to authenticated;
grant execute on function public.school_branch_compare(uuid, text) to authenticated;
grant execute on function private.school_branch_compare(uuid, text) to authenticated;
grant execute on function public.school_report(uuid, date) to authenticated;
grant execute on function private.school_report(uuid, date) to authenticated;
grant execute on function public.school_pass_info(uuid) to authenticated;
grant execute on function private.school_pass_info(uuid) to authenticated;
grant execute on function public.school_set_pass_price(uuid, integer) to authenticated;
grant execute on function private.school_set_pass_price(uuid, integer) to authenticated;
grant execute on function public.school_acknowledge_deal(uuid) to authenticated;
grant execute on function private.school_acknowledge_deal(uuid) to authenticated;
grant execute on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.school_resend_student_invite(uuid) to authenticated;
grant execute on function private.school_resend_student_invite(uuid) to authenticated;
grant execute on function public.school_resend_member_invite(uuid) to authenticated;
grant execute on function private.school_resend_member_invite(uuid) to authenticated;
grant execute on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) to authenticated;
-- A person's schools and the invites they accept (owner, 2026-11-30).
grant execute on function public.my_schools() to authenticated;
grant execute on function private.my_schools() to authenticated;
grant execute on function public.my_member_invites() to authenticated;
grant execute on function private.my_member_invites() to authenticated;
grant execute on function public.school_accept_member_invite(uuid) to authenticated;
grant execute on function private.school_accept_member_invite(uuid) to authenticated;
grant execute on function public.school_decline_member_invite(uuid) to authenticated;
grant execute on function private.school_decline_member_invite(uuid) to authenticated;
-- Notifications (owner, 2026-11-30): the caller's own, and their switches.
grant execute on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) to authenticated;
grant execute on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) to authenticated;
grant execute on function public.my_unread_counts() to authenticated;
grant execute on function private.my_unread_counts() to authenticated;
grant execute on function public.mark_notifications_read(uuid[], uuid) to authenticated;
grant execute on function private.mark_notifications_read(uuid[], uuid) to authenticated;
grant execute on function public.my_notification_settings() to authenticated;
grant execute on function private.my_notification_settings() to authenticated;
grant execute on function public.set_notification_preference(text, uuid, boolean, boolean) to authenticated;
grant execute on function private.set_notification_preference(text, uuid, boolean, boolean) to authenticated;
grant execute on function public.set_notification_scope(uuid, text) to authenticated;
grant execute on function private.set_notification_scope(uuid, text) to authenticated;
-- The audit trail (owner, 2026-11-30): a student's history, the activity.
grant execute on function public.school_student_history(uuid, uuid) to authenticated;
grant execute on function private.school_student_history(uuid, uuid) to authenticated;
grant execute on function public.school_activity(uuid, uuid, text, uuid, integer, integer) to authenticated;
grant execute on function private.school_activity(uuid, uuid, text, uuid, integer, integer) to authenticated;

-- ── 6. DriveRush console (each checks is_staff or is_su) ────────────────
grant execute on function public.admin_create_school(text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_create_school(text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_set_school_status(uuid, public.school_status) to authenticated;
grant execute on function private.admin_set_school_status(uuid, public.school_status) to authenticated;
grant execute on function public.admin_hand_over_school(uuid, text, boolean) to authenticated;
grant execute on function private.admin_hand_over_school(uuid, text, boolean) to authenticated;
grant execute on function public.admin_list_schools(text, text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_list_schools(text, text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_school_counts() to authenticated;
grant execute on function private.admin_school_counts() to authenticated;
grant execute on function public.admin_livery_draft_get(uuid) to authenticated;
grant execute on function private.admin_livery_draft_get(uuid) to authenticated;
grant execute on function public.admin_publish_livery(uuid) to authenticated;
grant execute on function private.admin_publish_livery(uuid) to authenticated;
grant execute on function public.admin_retire_livery(uuid) to authenticated;
grant execute on function private.admin_retire_livery(uuid) to authenticated;
grant execute on function public.admin_set_sponsorship(uuid, date, date, text) to authenticated;
grant execute on function private.admin_set_sponsorship(uuid, date, date, text) to authenticated;
grant execute on function public.admin_end_sponsorship(uuid) to authenticated;
grant execute on function private.admin_end_sponsorship(uuid) to authenticated;
grant execute on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.admin_review_bank(uuid, boolean, text) to authenticated;
grant execute on function private.admin_review_bank(uuid, boolean, text) to authenticated;
grant execute on function public.admin_set_school_deal(uuid, integer, date, integer, text) to authenticated;
grant execute on function private.admin_set_school_deal(uuid, integer, date, integer, text) to authenticated;
grant execute on function public.admin_mark_deal_notified(uuid) to authenticated;
grant execute on function public.record_acquisition(text, text, text, text, text, text, timestamptz) to authenticated;
grant execute on function private.record_acquisition(text, text, text, text, text, text, timestamptz) to authenticated;
grant execute on function public.admin_set_plan_price(text, integer) to authenticated;
grant execute on function private.admin_set_plan_price(text, integer) to authenticated;
grant execute on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to authenticated;
grant execute on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to authenticated;
grant execute on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to authenticated;
grant execute on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_stop_price_offer(uuid) to authenticated;
grant execute on function private.admin_stop_price_offer(uuid) to authenticated;
grant execute on function public.admin_grant_time(uuid, integer, integer, text) to authenticated;
grant execute on function private.admin_grant_time(uuid, integer, integer, text) to authenticated;
grant execute on function private.admin_mark_deal_notified(uuid) to authenticated;
grant execute on function public.admin_list_bank_requests() to authenticated;
grant execute on function private.admin_list_bank_requests() to authenticated;
grant execute on function public.admin_list_payments(text, text, integer, integer, uuid) to authenticated;
grant execute on function private.admin_list_payments(text, text, integer, integer, uuid) to authenticated;
grant execute on function public.admin_payment_totals() to authenticated;
grant execute on function private.admin_payment_totals() to authenticated;
grant execute on function public.grant_platform_role(uuid, public.app_role) to authenticated;
grant execute on function private.grant_platform_role(uuid, public.app_role) to authenticated;
grant execute on function public.revoke_platform_role(uuid, public.app_role) to authenticated;
grant execute on function private.revoke_platform_role(uuid, public.app_role) to authenticated;

-- ── 7. Supabase Auth ────────────────────────────────────────────────────
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;

-- ── The ledger ──────────────────────────────────────────────────────────
-- Its policy helper; the reports (security invoker: row level security
-- picks the book); DriveRush su's writes (each checks private.is_su).
grant execute on function private.owns_ledger_book(uuid) to authenticated;
grant execute on function public.ledger_trial_balance(uuid, date) to authenticated;
grant execute on function public.ledger_monthly(uuid, date, date) to authenticated;
grant execute on function public.admin_post_adjustment(uuid, date, text, jsonb) to authenticated;
grant execute on function private.admin_post_adjustment(uuid, date, text, jsonb) to authenticated;
grant execute on function public.admin_reverse_entry(uuid, text) to authenticated;
grant execute on function private.admin_reverse_entry(uuid, text) to authenticated;
grant execute on function public.admin_close_period(date, text) to authenticated;
grant execute on function private.admin_close_period(date, text) to authenticated;
grant execute on function public.admin_reopen_period(date, text) to authenticated;
grant execute on function private.admin_reopen_period(date, text) to authenticated;
grant execute on function public.admin_refund_reference(uuid) to authenticated;
grant execute on function private.admin_refund_reference(uuid) to authenticated;
grant execute on function public.admin_list_learners(text, uuid, text, text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_list_learners(text, uuid, text, text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_learner_detail(uuid) to authenticated;
grant execute on function private.admin_learner_detail(uuid) to authenticated;
grant execute on function public.admin_learning_metrics(integer) to authenticated;
grant execute on function private.admin_learning_metrics(integer) to authenticated;
grant execute on function public.admin_conversion(integer) to authenticated;
grant execute on function private.admin_conversion(integer) to authenticated;
grant execute on function public.admin_revenue_months(integer) to authenticated;
grant execute on function private.admin_revenue_months(integer) to authenticated;
grant execute on function public.admin_referral_stats(integer) to authenticated;
grant execute on function private.admin_referral_stats(integer) to authenticated;

-- ── supabase/schemas/_grants/table_privileges.sql
-- ===================================================
-- GRANTS: who may read and write our tables
-- ===================================================
-- The only place that grants table privileges to anon or authenticated.
-- Row level security then decides which rows; a privilege missing here means
-- the API refuses the statement before any policy runs. The declared intent
-- per table is tests.table_access in
-- supabase/tests/database/000_security_manifest.test.sql.
--
-- Listed last in supabase/config.toml schema_paths and copied verbatim into a
-- migration whenever it changes.

-- ── 1. Nothing is readable or writable by clients by default ────────────
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

-- ── 2. Start from nothing ───────────────────────────────────────────────
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ── 3. anon: the plans (pricing page) ───────────────────────────────────
grant select on public.plans to anon;

-- A school's public face: everyone reads an active school's profile and its
-- live livery (row level security picks the rows). Who edited or made them
-- (updated_by, created_by) is not granted.
grant select (school_id, tagline, about, phone, whatsapp, email, website_url, socials,
              brand_paint, brand_ink, logo, logo_mono, updated_at)
  on public.school_profiles to anon, authenticated;
grant select (id, school_id, status, label, base_color, rail, paint, top_board, banner,
              posters, marks, thumbs, created_at, published_at)
  on public.school_liveries to anon, authenticated;

-- DriveRush staff make and edit liveries (the policies check private.is_staff).
-- Status and published_at are not granted: going live or retiring is
-- admin_publish_livery / admin_retire_livery.
grant insert (school_id, label, base_color, rail, paint, top_board, banner, posters,
              marks, thumbs)
  on public.school_liveries to authenticated;
grant update (label, base_color, rail, paint, top_board, banner, posters, marks,
              thumbs)
  on public.school_liveries to authenticated;
grant delete on public.school_liveries to authenticated;

-- DriveRush staff run promotions (owner, 2026-12-03; the policies check
-- private.is_staff). Who made a row (created_by) and when a promotion was
-- first on (first_active_at, set by its trigger) are not granted; a
-- promotion keeps its kind and advertiser. The audit is read only.
grant select on public.advertisers to authenticated;
grant insert (name, kind, school_id, contact_name, contact_email, notes)
  on public.advertisers to authenticated;
grant update (name, contact_name, contact_email, notes, archived_at)
  on public.advertisers to authenticated;
grant select on public.promos to authenticated;
grant insert (advertiser_id, slug, title, kind, paint, ink, media, use_school_livery, active,
              starts_at, ends_at, weight, paid_until, amount_kes)
  on public.promos to authenticated;
grant update (slug, title, paint, ink, media, use_school_livery, active, starts_at, ends_at,
              weight, paid_until, amount_kes, archived_at)
  on public.promos to authenticated;
grant delete on public.promos to authenticated;
-- An upsert's DO UPDATE sets every column it sends (promo_id and slot too).
grant select, insert (promo_id, slot, active), update (promo_id, slot, active), delete
  on public.promo_placements to authenticated;
grant select on public.promo_audit_events to authenticated;

-- ── 4. authenticated: reads (row level security picks the rows) ─────────
grant select on public.learner_progress to authenticated;
grant select on public.learner_subscriptions to authenticated;
grant select on public.learner_tracks to authenticated;
grant select on public.catalog_courses, public.catalog_units, public.catalog_challenges,
  public.catalog_levels, public.catalog_level_aliases, public.catalog_signs,
  public.catalog_blocks, public.catalog_skills, public.catalog_meta to authenticated;
grant select on public.learner_events, public.learner_level_progress, public.learner_task_progress,
  public.learner_rule_faults, public.learner_sign_progress, public.learner_mock_results,
  public.learner_daily_activity, public.learner_track_summary, public.learner_block_progress,
  public.learner_skill_progress, public.learner_lesson_progress, public.learner_chapter_progress,
  public.learner_course_progress, public.learner_lesson_attempts to authenticated;
grant select on public.platform_daily_stats to authenticated;
-- Payments: every column but the raw Paystack bodies, the checkout page and
-- the payer's account id (an owner reads the school's payments; the payer's
-- email comes from school_earnings): the pen test, 2026-11-28.
grant select (id, school_id, branch_id, plan_id, amount_kes, driverush_share_kes,
              school_share_kes, fee_kes, self_enrol_fee_kes, self_enrol_cover_kes, deal_percent,
              period, list_price_kes, price_offer_id, provider, provider_ref, status, created_at, settled_at)
  on public.payments to authenticated;
grant select on public.plans to authenticated;
grant select on public.profiles to authenticated;
-- Learner invites: the inviter's own rewards, staff all (no client writes).
grant select on public.referral_rewards to authenticated;
grant select on public.school_branches to authenticated;
grant select on public.school_member_branches to authenticated;
grant select on public.school_member_invites to authenticated;
grant select on public.school_members to authenticated;
grant select on public.school_payment_settings to authenticated;
grant select on public.school_deals to authenticated;
grant select on public.school_sponsorships to authenticated;
grant select on public.school_student_links to authenticated;
grant select on public.school_audit_events to authenticated;
grant select on public.platform_audit_events to authenticated;
grant select on public.price_offers to authenticated;
grant select on public.learner_acquisition to authenticated;
grant select on public.notification_kinds to authenticated;
grant select on public.notifications to authenticated;
grant select on public.notification_preferences to authenticated;
grant select on public.notification_scopes to authenticated;
grant select on public.school_invite_declines to authenticated;
grant select on public.school_subscriptions to authenticated;
grant select on public.schools to authenticated;
grant select on public.user_roles to authenticated;
-- The ledger: row level security picks the book (staff all, an owner theirs).
grant select on public.ledger_books to authenticated;
grant select on public.ledger_accounts to authenticated;
grant select on public.journal_entries to authenticated;
grant select on public.journal_lines to authenticated;
grant select on public.ledger_periods to authenticated;
grant select on public.revenue_schedules to authenticated;
grant select on public.paystack_settlements to authenticated;

-- ── 5. authenticated: the only direct writes ────────────────────────────
-- (A learner's profile is written only through complete_onboarding and
-- update_my_profile, owner 2026-12-04.)
-- A learner's own saved progress (the app upserts one row per store). An
-- upsert's DO UPDATE sets every column it sends, user_id and store included;
-- the policies keep user_id the caller's own.
grant insert (user_id, track_id, store, data, version) on public.learner_progress to authenticated;
grant update (user_id, track_id, store, data, version) on public.learner_progress to authenticated;
grant delete on public.learner_progress to authenticated;

-- ── supabase/schemas/storage/school_media_bucket.sql
-- ===================================================
-- STORAGE: the school-media bucket
-- ===================================================
-- School logos and liveries. Public: phones load them by plain URL from
-- Supabase's CDN, cached for a year (every path is named by its content, so
-- a file never changes). Raster images only: SVG can carry script.
--
-- Reading: a public bucket serves its files by URL with no policy, so there
-- is no SELECT policy for anyone else: a public one would let anyone list
-- the bucket (Supabase lint 0025).
--
-- Writing: DriveRush staff only (password or Google session, private.is_staff), as
-- for school_liveries: they may list, upload, replace and delete. Everyone
-- else is refused. `npm run livery:publish` signs in as staff and goes
-- through these policies; only the server's logo upload (after its owner
-- check) uses the service role.
--
-- `supabase db diff` does not read the storage schema, so this row is an
-- idempotent insert here (it lands in the baseline) and config.toml declares
-- the same bucket for local stacks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-media', 'school-media', true, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ===================================================
-- ACCESS: storage.objects in school-media
-- ===================================================
-- Reads:  anyone, by public URL (no policy needed); listing: staff only.
-- Writes: DriveRush staff, livery files only, in a school's own folder
--         (<school_id>/livery/<sha256, 16 hex>.<webp|png|jpg>). Logos, the
--         owner's and staff's alike, go through the server (service role).
drop policy if exists "school-media: staff list" on storage.objects;
create policy "school-media: staff list"
  on storage.objects for select to authenticated
  using (bucket_id = 'school-media' and (select private.is_staff()));

drop policy if exists "school-media: staff upload" on storage.objects;
create policy "school-media: staff upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'school-media' and (select private.is_staff()) and private.is_livery_path(name));

drop policy if exists "school-media: staff replace" on storage.objects;
create policy "school-media: staff replace"
  on storage.objects for update to authenticated
  using (bucket_id = 'school-media' and (select private.is_staff()) and private.is_livery_path(name))
  with check (bucket_id = 'school-media' and (select private.is_staff()) and private.is_livery_path(name));

drop policy if exists "school-media: staff delete" on storage.objects;
create policy "school-media: staff delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'school-media' and (select private.is_staff()) and private.is_livery_path(name));

-- ── supabase/schemas/storage/promo_media_bucket.sql
-- ===================================================
-- STORAGE: the promo-media bucket
-- ===================================================
-- Promotions' pictures (exclusive liveries' wraps and roof boards, ads'
-- billboards, shop boards, banners and logos). Public like school-media:
-- phones load them by plain URL, cached for a year, because every path is
-- named by its content (<promo_id>/<kind>/<sha256, 16 hex>.<ext>). Raster
-- images only (SVG can carry script), at most 5 MB.
--
-- Reading: by public URL; no SELECT policy for anyone but staff (a public
-- one would let anyone list the bucket, Supabase lint 0025).
--
-- Writing: DriveRush staff only (password or Google session,
-- private.is_staff), inside a promotion's folder (private.is_promo_path):
-- the console's upload (the server resizes, then writes with the staff
-- member's session) and `npm run promo:publish`.
--
-- `supabase db diff` does not read the storage schema, so this row is an
-- idempotent insert here (it lands in the baseline) and config.toml declares
-- the same bucket for local stacks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('promo-media', 'promo-media', true, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ===================================================
-- ACCESS: storage.objects in promo-media
-- ===================================================
-- Reads:  anyone, by public URL (no policy needed); listing: staff only.
-- Writes: DriveRush staff, inside a promotion's folder.
drop policy if exists "promo-media: staff list" on storage.objects;
create policy "promo-media: staff list"
  on storage.objects for select to authenticated
  using (bucket_id = 'promo-media' and (select private.is_staff()));

drop policy if exists "promo-media: staff upload" on storage.objects;
create policy "promo-media: staff upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'promo-media' and (select private.is_staff()) and private.is_promo_path(name));

drop policy if exists "promo-media: staff replace" on storage.objects;
create policy "promo-media: staff replace"
  on storage.objects for update to authenticated
  using (bucket_id = 'promo-media' and (select private.is_staff()) and private.is_promo_path(name))
  with check (bucket_id = 'promo-media' and (select private.is_staff()) and private.is_promo_path(name));

drop policy if exists "promo-media: staff delete" on storage.objects;
create policy "promo-media: staff delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'promo-media' and (select private.is_staff()) and private.is_promo_path(name));
