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
