-- ===================================================
-- FUNCTIONS: the school's audit trail
-- ===================================================
-- private.audit writes one row, inside the function that made the change.
-- school_student_history and school_activity read it back, by role.

-- Who the actor is in this school, as they are now: its owner or an admin,
-- DriveRush staff, a learner (anyone else signed in), or the system.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.audit
create or replace function private.audit_role(p_school_id uuid, p_actor uuid)
returns public.audit_actor_role
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_actor is null then 'system'::public.audit_actor_role
    when exists (select 1 from public.school_members as m
                  where m.school_id = p_school_id and m.user_id = p_actor and m.role = 'owner')
      then 'owner'
    when exists (select 1 from public.school_members as m
                  where m.school_id = p_school_id and m.user_id = p_actor and m.role = 'admin')
      then 'admin'
    when exists (select 1 from public.user_roles as r
                  where r.user_id = p_actor and r.role in ('driverush_su', 'driverush_admin'))
      then 'staff'
    else 'learner'
  end;
$$;

-- Records one thing done in a school. Called by the function that did it,
-- in the same transaction (a change that rolls back leaves no trace). The
-- actor is the caller unless given (a payment settled by the webhook names
-- the learner who paid). The role is the actor's as it is now: an owner who
-- steps down is recorded as the owner for what they did as one.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; only other functions call it)
-- Callers: every function that changes a school (students, team, branches, profile, price, bank, payments)
create or replace function private.audit(
  p_school_id uuid,
  p_action public.school_audit_action,
  p_branch_id uuid default null,
  p_link_id uuid default null,
  p_member_id uuid default null,
  p_subject_user_id uuid default null,
  p_detail jsonb default '{}'::jsonb,
  p_actor uuid default null,
  p_actor_role public.audit_actor_role default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := coalesce(p_actor, auth.uid());
  v_id uuid;
  v_detail jsonb := coalesce(p_detail, '{}'::jsonb);
  v_bulk text := current_setting('driverush.audit_bulk', true);
begin
  -- Students added in one go carry the batch, so one notification can
  -- stand for the whole class.
  if v_bulk is not null and v_bulk <> '' and p_action = 'student_invited' then
    v_detail := v_detail || jsonb_build_object('bulk', v_bulk);
  end if;
  insert into public.school_audit_events
    (school_id, branch_id, actor_id, actor_role, action, student_link_id, member_id, subject_user_id, detail)
  values
    (p_school_id, p_branch_id, v_actor,
     coalesce(p_actor_role, private.audit_role(p_school_id, v_actor)),
     p_action, p_link_id, p_member_id, p_subject_user_id, v_detail)
  returning id into v_id;
  return v_id;
end;
$$;

-- A student's history on their page: everything done about them, newest
-- first (the latest 200), with who did it. Any of the school's people (an admin reads every
-- student's history, not only their own actions) and staff.
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (is_school_member or is_staff; the link must be the school's)
-- Callers: school dashboard (student page), console
create or replace function private.school_student_history(p_school_id uuid, p_link_id uuid)
returns table (
  event_id uuid,
  action public.school_audit_action,
  actor_role public.audit_actor_role,
  actor_name text,
  branch_name text,
  detail jsonb,
  occurred_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.is_school_member(p_school_id) or private.is_staff()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.school_student_links
                  where id = p_link_id and school_id = p_school_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
    select e.id, e.action, e.actor_role,
           -- Learners and the system are not named to the school by email.
           case when e.actor_role in ('owner', 'admin', 'staff')
                then coalesce(nullif(btrim(p.full_name), ''), u.email::text)
           end,
           b.name, e.detail, e.occurred_at
      from public.school_audit_events as e
      left join auth.users as u on u.id = e.actor_id
      left join public.profiles as p on p.id = e.actor_id
      left join public.school_branches as b on b.id = e.branch_id
     where e.school_id = p_school_id and e.student_link_id = p_link_id
     order by e.occurred_at desc, e.id desc
     limit 200;
end;
$$;

-- The school's activity, newest first, filtered and paged (the dashboard's
-- Activity page and the console's). The owner and staff read all of it; an
-- admin reads what they did themselves (owner, 2026-11-30).
--
-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (owner or staff: every row; admin: their own rows only)
-- Callers: school dashboard (Activity), console (school's Activity tab)
create or replace function private.school_activity(
  p_school_id uuid,
  p_actor_id uuid default null,
  p_action text default null,
  p_branch_id uuid default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  event_id uuid,
  action public.school_audit_action,
  actor_id uuid,
  actor_role public.audit_actor_role,
  actor_name text,
  branch_name text,
  student_link_id uuid,
  student_email text,
  member_name text,
  detail jsonb,
  occurred_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_all boolean := private.is_school_owner(p_school_id) or private.is_staff();
  v_self uuid := auth.uid();
begin
  if not (v_all or private.is_school_member(p_school_id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_action is not null
     and not p_action = any (enum_range(null::public.school_audit_action)::text[]) then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  -- The page picked from the events alone (school_audit_events_school_idx,
  -- newest first), then the names joined for its rows only. The count stops
  -- at 10,000 (`total_count` 10001 means more): the trail only grows.
  return query
  with matched as (
    select e.id, e.occurred_at
      from public.school_audit_events as e
     where e.school_id = p_school_id
       and (v_all or e.actor_id = v_self)
       and (p_actor_id is null or e.actor_id = p_actor_id)
       and (p_action is null or e.action::text = p_action)
       and (p_branch_id is null or e.branch_id = p_branch_id)
  ), counted as (
    select count(*) as n from (select 1 from matched limit 10001) as c
  ), page as (
    select m.id, m.occurred_at from matched as m
     order by m.occurred_at desc, m.id desc
     limit least(greatest(coalesce(p_limit, 25), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select r.id, r.action, r.actor_id, r.actor_role,
         case when r.actor_role in ('owner', 'admin', 'staff')
              then coalesce(nullif(btrim(p.full_name), ''), u.email::text)
         end,
         b.name, r.student_link_id, l.email::text,
         -- The admin an event is about: through their membership, or (once
         -- they have left) the person themselves.
         case when r.action::text like 'admin\_%' or r.action = 'owner_changed'
              then coalesce(nullif(btrim(mp.full_name), ''), mu.email::text,
                            nullif(btrim(sp.full_name), ''), su.email::text,
                            r.detail ->> 'email')
         end,
         r.detail, r.occurred_at,
         (select c.n from counted as c)
    from page as g
    join public.school_audit_events as r on r.id = g.id
    left join auth.users as u on u.id = r.actor_id
    left join public.profiles as p on p.id = r.actor_id
    left join public.school_branches as b on b.id = r.branch_id
    left join public.school_student_links as l on l.id = r.student_link_id
    left join public.school_members as m on m.id = r.member_id
    left join auth.users as mu on mu.id = m.user_id
    left join public.profiles as mp on mp.id = m.user_id
    left join auth.users as su on su.id = r.subject_user_id
    left join public.profiles as sp on sp.id = r.subject_user_id
   order by g.occurred_at desc, g.id desc;
end;
$$;

-- Public wrappers (security invoker; the private bodies check the caller).

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body checks membership and the link)
-- Callers: school dashboard (student page), console
create or replace function public.school_student_history(p_school_id uuid, p_link_id uuid)
returns table (
  event_id uuid,
  action public.school_audit_action,
  actor_role public.audit_actor_role,
  actor_name text,
  branch_name text,
  detail jsonb,
  occurred_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_student_history(p_school_id, p_link_id);
$$;

-- Access:  authenticated (school owner, branch admin or DriveRush staff)
-- Guard:   school (the private body: owner or staff every row, an admin their own)
-- Callers: school dashboard (Activity), console
create or replace function public.school_activity(
  p_school_id uuid,
  p_actor_id uuid default null,
  p_action text default null,
  p_branch_id uuid default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  event_id uuid,
  action public.school_audit_action,
  actor_id uuid,
  actor_role public.audit_actor_role,
  actor_name text,
  branch_name text,
  student_link_id uuid,
  student_email text,
  member_name text,
  detail jsonb,
  occurred_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_activity(p_school_id, p_actor_id, p_action, p_branch_id, p_limit, p_offset);
$$;

revoke all on function private.audit_role(uuid, uuid) from public;
revoke all on function private.audit(uuid, public.school_audit_action, uuid, uuid, uuid, uuid, jsonb, uuid, public.audit_actor_role) from public;
revoke all on function private.school_student_history(uuid, uuid) from public;
revoke all on function private.school_activity(uuid, uuid, text, uuid, integer, integer) from public;
revoke all on function public.school_student_history(uuid, uuid) from public;
revoke all on function public.school_activity(uuid, uuid, text, uuid, integer, integer) from public;
grant execute on function private.audit_role(uuid, uuid) to service_role;
grant execute on function private.audit(uuid, public.school_audit_action, uuid, uuid, uuid, uuid, jsonb, uuid, public.audit_actor_role) to service_role;
grant execute on function private.school_student_history(uuid, uuid) to service_role;
grant execute on function private.school_activity(uuid, uuid, text, uuid, integer, integer) to service_role;
grant execute on function public.school_student_history(uuid, uuid) to service_role;
grant execute on function public.school_activity(uuid, uuid, text, uuid, integer, integer) to service_role;

comment on function private.audit_role(uuid, uuid) is
  'The actor''s role in this school as it is now: owner, admin, staff, learner or system.';
comment on function private.audit(uuid, public.school_audit_action, uuid, uuid, uuid, uuid, jsonb, uuid, public.audit_actor_role) is
  'Records one thing done in a school, in the transaction that did it (the audit trail).';
comment on function private.school_student_history(uuid, uuid) is
  'A student''s history for the school''s people and staff: everything done about them, oldest first.';
comment on function private.school_activity(uuid, uuid, text, uuid, integer, integer) is
  'The school''s activity, newest first: every row for the owner and staff, an admin''s own rows for an admin.';
comment on function public.school_student_history(uuid, uuid) is
  'A student''s history on their page (school owner, branch admin or staff).';
comment on function public.school_activity(uuid, uuid, text, uuid, integer, integer) is
  'The school''s activity, filtered and paged (owner and staff: all; an admin: their own).';
