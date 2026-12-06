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
