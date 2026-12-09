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
    -- Emailed, unless the school is being set up: then at its hand-over.
    if (select s.status from public.schools as s where s.id = p_school_id) <> 'setup' then
      perform private.email_member_invite(v_invite.id);
    end if;
    return 'invited';
  end if;

  -- The 50-admin limit is checked by the invites' trigger.
  insert into public.school_member_invites (school_id, email, role, branch_ids, invited_by)
  values (p_school_id, v_email, 'admin', p_branch_ids, auth.uid())
  returning id into v_invite_id;
  perform private.audit(p_school_id, 'admin_invited', p_branch_ids[1],
                        p_detail => jsonb_build_object('invite_id', v_invite_id, 'email', v_email::text));
  -- Emailed, unless the school is being set up: then at its hand-over.
  if (select s.status from public.schools as s where s.id = p_school_id) <> 'setup' then
    perform private.email_member_invite(v_invite_id);
  end if;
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
  -- Told by email, unless the school is being set up (nobody is, then).
  if (select s.status from public.schools as s where s.id = v_member.school_id) <> 'setup' then
    perform private.queue_email('admin_removed',
      (select u.email::text from auth.users as u where u.id = v_member.user_id),
      jsonb_build_object('school', (select s.name from public.schools as s where s.id = v_member.school_id)),
      v_member.school_id);
  end if;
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
    -- Its person is told, unless it was never sent (held during set-up).
    if (select s.status from public.schools as s where s.id = v_invite.school_id) <> 'setup' then
      perform private.queue_email('invite_withdrawn', v_invite.email::text,
        jsonb_build_object('school', (select s.name from public.schools as s where s.id = v_invite.school_id)),
        v_invite.school_id);
    end if;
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
