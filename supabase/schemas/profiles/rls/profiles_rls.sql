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
