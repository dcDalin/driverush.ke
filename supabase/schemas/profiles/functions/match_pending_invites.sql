-- ===================================================
-- FUNCTION: private.accept_member_invites
-- ===================================================
-- Takes up the waiting owner and admin invites for an account's confirmed
-- email (or just p_only): each becomes a membership with its branches; an
-- owner invite replaces the school's current owner. Returns how many. Used
-- at sign-up (match_pending_invites) and when an invite is sent again to
-- someone who has signed up since (school_resend_member_invite).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.match_pending_invites, private.school_resend_member_invite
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

    if v_invite.role = 'admin' then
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

-- ===================================================
-- FUNCTION: private.match_pending_invites
-- ===================================================
-- Runs when an account's email is confirmed (sign-up, or an email change).
--
-- School member invites for that email become memberships, with their
-- branches. An owner invite replaces the school's current owner.
--
-- Student invites are left alone (owner, 2026-11-30): a learner joins a
-- school only by saying yes and paying its pass, new sign-ups included. They
-- find the invite on their account by their confirmed email.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.handle_new_user, private.handle_auth_user_updated
create or replace function private.match_pending_invites(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from auth.users as u
                  where u.id = p_user_id and u.email_confirmed_at is not null) then
    return;
  end if;
  perform private.accept_member_invites(p_user_id);
end;
$$;

revoke all on function private.match_pending_invites(uuid) from public;
grant execute on function private.match_pending_invites(uuid) to service_role;

comment on function private.match_pending_invites(uuid) is
  'On email confirmation: takes up school owner and admin invites for that email.';
