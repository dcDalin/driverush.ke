-- ===================================================
-- FUNCTION: school_student_progress
-- ===================================================
-- The learners enrolled with a school (they paid it), with their progress on
-- the school's own track (owner, 2026-11-30): the board course from their
-- track for this school, the shared stores (signs, streak, test date) from
-- their own track. A school never sees another school's track or pass, or
-- which track the learner is using. The pass is this school's; once it ends
-- the progress stays visible, read-only. The owner sees every branch, an
-- admin only their branches, DriveRush staff everything.
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; rows filtered by private.can_see_branch)
-- Callers: school dashboard (session)
create or replace function private.school_student_progress(p_school_id uuid, p_branch_id uuid default null)
returns table (
  link_id uuid,
  branch_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  starts_at timestamptz,
  track_id uuid,
  progress jsonb,
  progress_updated_at timestamptz,
  pass_ends_at timestamptz,
  pass_running boolean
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
  select l.id, l.branch_id, l.user_id, l.email, p.full_name, l.starts_at, t.id,
         coalesce((select jsonb_object_agg(lp.store, lp.data)
                     from public.learner_progress as lp
                    where (lp.track_id = t.id and lp.store = any (private.track_stores()))
                       or (lp.track_id = own.id and lp.store <> all (private.track_stores()))), '{}'::jsonb),
         (select max(lp.updated_at) from public.learner_progress as lp where lp.track_id = t.id),
         private.track_pass_ends_at(t.id),
         coalesce(private.track_running(t.id), false)
    from public.school_student_links as l
    left join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
    left join public.learner_tracks as own on own.user_id = l.user_id and own.school_id is null
    left join public.profiles as p on p.id = l.user_id
   where l.school_id = p_school_id
     and l.status = 'active'
     and (p_branch_id is null or l.branch_id = p_branch_id)
     and (v_staff or private.can_see_branch(l.branch_id))
   order by l.starts_at desc;
end;
$$;

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (the private body checks membership and filters by branch)
-- Callers: school dashboard (session)
create or replace function public.school_student_progress(p_school_id uuid, p_branch_id uuid default null)
returns table (
  link_id uuid,
  branch_id uuid,
  user_id uuid,
  email extensions.citext,
  full_name text,
  starts_at timestamptz,
  track_id uuid,
  progress jsonb,
  progress_updated_at timestamptz,
  pass_ends_at timestamptz,
  pass_running boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_student_progress(p_school_id, p_branch_id);
$$;

revoke all on function private.school_student_progress(uuid, uuid) from public;
revoke all on function public.school_student_progress(uuid, uuid) from public;
grant execute on function private.school_student_progress(uuid, uuid) to service_role;
grant execute on function public.school_student_progress(uuid, uuid) to service_role;

comment on function private.school_student_progress(uuid, uuid) is
  'School owner, admin (own branches) or staff: enrolled learners with their progress on this school''s track and its pass.';
comment on function public.school_student_progress(uuid, uuid) is
  'School owner, admin (own branches) or staff: enrolled learners with their progress on this school''s track and its pass.';
