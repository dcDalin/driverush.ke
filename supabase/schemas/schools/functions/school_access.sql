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
