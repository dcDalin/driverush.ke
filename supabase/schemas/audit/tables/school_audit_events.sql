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
