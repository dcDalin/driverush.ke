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
