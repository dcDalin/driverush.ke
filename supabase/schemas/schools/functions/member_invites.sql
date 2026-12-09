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
  -- The team's welcome, once (owner, 2026-12-08).
  perform private.queue_email(
    case when v_invite.role = 'owner' then 'welcome_owner' else 'welcome_admin' end,
    v_invite.email::text,
    jsonb_build_object(
      'inviteId', p_invite_id, 'schoolId', v_invite.school_id,
      'school', (select s.name from public.schools as s where s.id = v_invite.school_id),
      'fullName', (select nullif(btrim(p.full_name), '') from public.profiles as p where p.id = v_uid)),
    v_invite.school_id, 'welcome-team/' || p_invite_id);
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
