-- ===================================================
-- FUNCTIONS: DriveRush staff create and run schools
-- ===================================================

-- The school's owner, other than p_new_owner, steps down: kept as an admin of
-- every open branch when p_keep is true (and the school has one), otherwise
-- removed.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.accept_member_invites (an owner invite accepted)
create or replace function private.step_down_owner(p_school_id uuid, p_new_owner uuid, p_keep boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_member_id uuid;
begin
  select m.id into v_member_id from public.school_members as m
   where m.school_id = p_school_id and m.role = 'owner' and m.user_id <> p_new_owner;
  if v_member_id is null then
    return;
  end if;
  if p_keep and exists (select 1 from public.school_branches as b
                         where b.school_id = p_school_id and b.is_active) then
    update public.school_members set role = 'admin' where id = v_member_id;
    insert into public.school_member_branches (member_id, branch_id, school_id)
    select v_member_id, b.id, b.school_id
      from public.school_branches as b
     where b.school_id = p_school_id and b.is_active
    on conflict do nothing;
  else
    delete from public.school_members where id = v_member_id;
  end if;
end;
$$;

-- Invites this email to own the school (owner, 2026-11-30): an owner
-- invite the person accepts (school_accept_member_invite), whether or not
-- the email has an account, so no one is made an owner without their yes
-- and staff are never told whether an account exists. On acceptance they
-- replace the current owner, who stays on as an admin if p_keep_previous.
-- Returns 'invited', or 'unchanged' when they already own it.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: admin_create_school, admin_hand_over_school
create or replace function private.set_school_owner(
  p_school_id uuid,
  p_email extensions.citext,
  p_actor uuid,
  p_keep_previous boolean default false
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_user_id uuid := private.confirmed_user_id(p_email);
begin
  if v_user_id is not null and exists (
    select 1 from public.school_members
     where school_id = p_school_id and user_id = v_user_id and role = 'owner'
  ) then
    return 'unchanged';
  end if;
  -- One waiting owner invite at a time; an earlier admin invite for the same
  -- email gives way to the owner one.
  update public.school_member_invites
     set status = 'cancelled', closed_at = now()
   where school_id = p_school_id and status = 'pending'
     and (role = 'owner' or email = p_email);
  insert into public.school_member_invites (school_id, email, role, invited_by, keep_previous_owner)
  values (p_school_id, p_email, 'owner', p_actor, coalesce(p_keep_previous, false));
  return 'invited';
end;
$$;

-- With an owner's email the school is active at once (the owner is invited
-- and joins when they accept). Without one it is created in `setup`:
-- hidden from learners, the board and the site while staff prepare its
-- profile, branches and livery, until admin_hand_over_school.
--
-- Its first deal is made with it (owner, 2026-12-03; a percentage since
-- 2026-12-06): the percentage of each pass DriveRush keeps (p_percent, 10
-- to 50; the plan's default_percent when null) for p_months months (the
-- plan's deal_months when null), from today.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_create_school(
  p_name text,
  p_slug text,
  p_owner_email text,
  p_percent integer default null,
  p_months integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.schools (name, slug, created_by, status)
  values (
    btrim(p_name),
    lower(btrim(p_slug)),
    auth.uid(),
    case when nullif(btrim(coalesce(p_owner_email, '')), '') is null
         then 'setup'::public.school_status else 'active'::public.school_status end
  )
  returning id into v_school_id;

  perform private.set_school_deal(
    v_school_id,
    coalesce(p_percent, (select (p.limits ->> 'default_percent')::integer
                           from public.plans as p where p.code = 'school_pass'), 25),
    null, p_months, null);

  if nullif(btrim(coalesce(p_owner_email, '')), '') is not null then
    perform private.set_school_owner(v_school_id, lower(btrim(p_owner_email))::extensions.citext, auth.uid());
    -- The owner's invite, then their deal with the agreement attached.
    perform private.email_member_invite(i.id)
       from public.school_member_invites as i
      where i.school_id = v_school_id and i.status = 'pending' and i.role = 'owner';
    perform private.email_deal_notice(d.id, p_owner_email, true)
       from public.school_deals as d where d.school_id = v_school_id
      order by d.created_at desc limit 1;
  end if;
  return v_school_id;
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_set_school_status(p_school_id uuid, p_status public.school_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- `setup` is only where a school starts; a live school never goes back.
  if p_status = 'setup' then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  -- A school leaves set-up only by being handed over: that gives it an
  -- owner and sends the admins' held invites.
  if exists (select 1 from public.schools where id = p_school_id and status = 'setup') then
    raise exception 'hand_over_first' using errcode = 'P0001';
  end if;
  update public.schools set status = p_status where id = p_school_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.audit(p_school_id, 'school_status_changed',
                        p_detail => jsonb_build_object('status', p_status));
end;
$$;

-- Staff hand a school they have set up to its owner: the email becomes the
-- owner (invited: they join when they accept) and a `setup` school goes
-- live. Returns 'invited' (or 'unchanged'). For an active school it is a plain
-- change of owner.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_hand_over_school(
  p_school_id uuid,
  p_owner_email text,
  p_keep_previous_owner boolean default false
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.school_status;
  v_result text;
  v_setup jsonb;
  v_admins integer := 0;
  v_email extensions.citext := lower(btrim(p_owner_email))::extensions.citext;
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select status into v_status from public.schools where id = p_school_id for update;
  if v_status is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status = 'archived' then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  v_result := private.set_school_owner(p_school_id, v_email, auth.uid(), p_keep_previous_owner);
  if v_status = 'setup' then
    update public.schools set status = 'active' where id = p_school_id;
    -- The admins staff added during set-up are emailed now: their invites
    -- run 7 days from today, however long set-up took (a lapsed one would
    -- be emailed but could not be taken up).
    update public.school_member_invites
       set expires_at = now() + private.invite_lifetime(), last_sent_at = now()
     where school_id = p_school_id and status = 'pending' and role = 'admin';
    with held as (
      select private.email_member_invite(i.id) as id
        from public.school_member_invites as i
       where i.school_id = p_school_id and i.status = 'pending' and i.role = 'admin'
      union all
      select private.queue_email('admin_invite', u.email::text,
               jsonb_build_object('school', s.name, 'branches', coalesce((
                 select jsonb_agg(b.name order by b.name)
                   from public.school_member_branches as mb
                   join public.school_branches as b on b.id = mb.branch_id
                  where mb.member_id = m.id), '[]'::jsonb)),
               p_school_id)
        from public.school_members as m
        join auth.users as u on u.id = m.user_id
        join public.schools as s on s.id = m.school_id
       where m.school_id = p_school_id and m.role = 'admin'
    )
    select count(*) filter (where id is not null) into v_admins from held;
    -- The owner hears what DriveRush set up and what is left for them.
    v_setup := jsonb_build_object(
      'logo', exists (select 1 from public.school_profiles as p
                       where p.school_id = p_school_id and p.logo is not null),
      'profile', exists (select 1 from public.school_profiles as p
                          where p.school_id = p_school_id and (p.tagline is not null or p.about is not null)),
      'branches', (select count(*) from public.school_branches as b
                    where b.school_id = p_school_id and b.is_active),
      'admins', v_admins,
      'livery', case
        when exists (select 1 from public.school_liveries as l where l.school_id = p_school_id and l.status = 'live') then 'live'
        when exists (select 1 from public.school_liveries as l where l.school_id = p_school_id and l.status = 'draft') then 'draft'
        else 'none' end);
  end if;
  -- The owner's invite, then the school's deal with DriveRush (as agreed
  -- when it was set up, or changed since) with the agreement attached.
  perform private.email_member_invite(i.id, v_setup)
     from public.school_member_invites as i
    where i.school_id = p_school_id and i.status = 'pending' and i.role = 'owner' and i.email = v_email;
  perform private.email_deal_notice(d.id, v_email::text, true)
     from public.school_deals as d where d.school_id = p_school_id
    order by d.created_at desc limit 1;
  return v_result;
end;
$$;

-- One page of schools for the console: search by name, slug or owner email,
-- filter by status, livery and sponsorship, newest first. `total` is the
-- count of every match, on every row, for the pager.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_list_schools(
  p_search text,
  p_status text,
  p_livery text,
  p_sponsoring text,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  name text,
  slug text,
  status public.school_status,
  created_at timestamptz,
  owner_email text,
  invited_owner_email text,
  admins integer,
  branches integer,
  students integer,
  livery text,
  drafts integer,
  sponsoring boolean,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  with base as (
    select
      s.id, s.name, s.slug, s.status, s.created_at,
      (select u.email::text from public.school_members as m
         join auth.users as u on u.id = m.user_id
        where m.school_id = s.id and m.role = 'owner' limit 1) as owner_email,
      (select i.email::text from public.school_member_invites as i
        where i.school_id = s.id and i.role = 'owner' and i.status = 'pending'
          and i.expires_at > now()
        order by i.created_at desc limit 1) as invited_owner_email,
      (select count(*)::integer from public.school_members as m
        where m.school_id = s.id and m.role = 'admin') as admins,
      (select count(*)::integer from public.school_branches as b
        where b.school_id = s.id) as branches,
      (select count(*)::integer from public.school_student_links as l
          join public.learner_tracks as t on t.user_id = l.user_id and t.school_id = l.school_id
        where l.school_id = s.id and l.status = 'active' and private.track_running(t.id)) as students,
      case
        when exists (select 1 from public.school_liveries as v where v.school_id = s.id and v.status = 'live') then 'live'
        when exists (select 1 from public.school_liveries as v where v.school_id = s.id and v.status = 'draft') then 'draft'
        else 'none'
      end as livery,
      (select count(*)::integer from public.school_liveries as v
        where v.school_id = s.id and v.status = 'draft') as drafts,
      exists (
        select 1 from public.school_sponsorships as sp
         where sp.school_id = s.id
           and sp.starts_on <= private.kenya_today()
           and (sp.ends_on is null or sp.ends_on >= private.kenya_today())
      ) as sponsoring
    from public.schools as s
  ),
  matched as (
    select * from base as b
     where (v_search is null
            or b.name ilike '%' || v_search || '%'
            or b.slug ilike '%' || v_search || '%'
            or coalesce(b.owner_email, '') ilike '%' || v_search || '%'
            or coalesce(b.invited_owner_email, '') ilike '%' || v_search || '%')
       and (coalesce(p_status, 'any') = 'any' or b.status::text = p_status)
       and (coalesce(p_livery, 'any') = 'any' or b.livery = p_livery)
       and (coalesce(p_sponsoring, 'any') = 'any'
            or (p_sponsoring = 'yes' and b.sponsoring)
            or (p_sponsoring = 'no' and not b.sponsoring))
  )
  select m.id, m.name, m.slug, m.status, m.created_at, m.owner_email, m.invited_owner_email,
         m.admins, m.branches, m.students, m.livery, m.drafts, m.sponsoring,
         count(*) over () as total
    from matched as m
   order by m.created_at desc, m.name
   limit greatest(1, least(coalesce(p_limit, 20), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

-- The console overview's counts in one read: every school, those still in
-- set-up, those live, and those sponsoring today. `sponsoring` matches
-- admin_list_schools' filter of the same name.
--
-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (private.is_staff)
-- Callers: DriveRush console (session)
create or replace function private.admin_school_counts()
returns table (
  total integer,
  setup integer,
  active integer,
  sponsoring integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select
    count(*)::integer,
    (count(*) filter (where s.status = 'setup'))::integer,
    (count(*) filter (where s.status = 'active'))::integer,
    (count(*) filter (where exists (
      select 1 from public.school_sponsorships as sp
       where sp.school_id = s.id
         and sp.starts_on <= private.kenya_today()
         and (sp.ends_on is null or sp.ends_on >= private.kenya_today())
    )))::integer
  from public.schools as s;
end;
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_create_school(
  p_name text,
  p_slug text,
  p_owner_email text,
  p_percent integer default null,
  p_months integer default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.admin_create_school(p_name, p_slug, p_owner_email, p_percent, p_months);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_set_school_status(p_school_id uuid, p_status public.school_status)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.admin_set_school_status(p_school_id, p_status);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_hand_over_school(
  p_school_id uuid,
  p_owner_email text,
  p_keep_previous_owner boolean default false
)
returns text
language sql
security invoker
set search_path = ''
as $$
  select private.admin_hand_over_school(p_school_id, p_owner_email, p_keep_previous_owner);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_list_schools(
  p_search text,
  p_status text,
  p_livery text,
  p_sponsoring text,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  name text,
  slug text,
  status public.school_status,
  created_at timestamptz,
  owner_email text,
  invited_owner_email text,
  admins integer,
  branches integer,
  students integer,
  livery text,
  drafts integer,
  sponsoring boolean,
  total bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_list_schools(p_search, p_status, p_livery, p_sponsoring, p_limit, p_offset);
$$;

-- Access:  authenticated (DriveRush su or admin)
-- Guard:   admin (the private body checks private.is_staff)
-- Callers: DriveRush console (session)
create or replace function public.admin_school_counts()
returns table (
  total integer,
  setup integer,
  active integer,
  sponsoring integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.admin_school_counts();
$$;

revoke all on function private.admin_school_counts() from public;
revoke all on function public.admin_school_counts() from public;
grant execute on function private.admin_school_counts() to service_role;
grant execute on function public.admin_school_counts() to service_role;
comment on function private.admin_school_counts() is
  'DriveRush staff: how many schools there are, in set-up, live and sponsoring today, for the console overview.';
comment on function public.admin_school_counts() is
  'DriveRush staff: how many schools there are, in set-up, live and sponsoring today, for the console overview.';

revoke all on function private.admin_hand_over_school(uuid, text, boolean) from public;
revoke all on function private.admin_list_schools(text, text, text, text, integer, integer) from public;
revoke all on function public.admin_hand_over_school(uuid, text, boolean) from public;
revoke all on function public.admin_list_schools(text, text, text, text, integer, integer) from public;
grant execute on function private.admin_hand_over_school(uuid, text, boolean) to service_role;
grant execute on function private.admin_list_schools(text, text, text, text, integer, integer) to service_role;
grant execute on function public.admin_hand_over_school(uuid, text, boolean) to service_role;
grant execute on function public.admin_list_schools(text, text, text, text, integer, integer) to service_role;
comment on function private.admin_hand_over_school(uuid, text, boolean) is
  'DriveRush staff: makes an email the school owner (added or invited), keeping the old owner as an admin if asked, and puts a setup school live.';
comment on function public.admin_hand_over_school(uuid, text, boolean) is
  'DriveRush staff: makes an email the school owner (added or invited), keeping the old owner as an admin if asked, and puts a setup school live.';
comment on function private.admin_list_schools(text, text, text, text, integer, integer) is
  'DriveRush staff: one page of schools (search, status, livery and sponsorship filters) with the total count.';
comment on function public.admin_list_schools(text, text, text, text, integer, integer) is
  'DriveRush staff: one page of schools (search, status, livery and sponsorship filters) with the total count.';

revoke all on function private.step_down_owner(uuid, uuid, boolean) from public;
revoke all on function private.set_school_owner(uuid, extensions.citext, uuid, boolean) from public;
revoke all on function private.admin_create_school(text, text, text, integer, integer) from public;
revoke all on function private.admin_set_school_status(uuid, public.school_status) from public;
revoke all on function public.admin_create_school(text, text, text, integer, integer) from public;
revoke all on function public.admin_set_school_status(uuid, public.school_status) from public;
grant execute on function private.step_down_owner(uuid, uuid, boolean) to service_role;
grant execute on function private.set_school_owner(uuid, extensions.citext, uuid, boolean) to service_role;
grant execute on function private.admin_create_school(text, text, text, integer, integer) to service_role;
grant execute on function private.admin_set_school_status(uuid, public.school_status) to service_role;
grant execute on function public.admin_create_school(text, text, text, integer, integer) to service_role;
grant execute on function public.admin_set_school_status(uuid, public.school_status) to service_role;

comment on function private.step_down_owner(uuid, uuid, boolean) is
  'The school''s old owner steps down: kept as an admin of every open branch, or removed.';
comment on function private.set_school_owner(uuid, extensions.citext, uuid, boolean) is
  'Makes an email the school owner now (confirmed account) or by invite; replaces the current owner.';
comment on function private.admin_create_school(text, text, text, integer, integer) is
  'DriveRush staff: creates a school with its first deal, and sets its owner by email.';
comment on function private.admin_set_school_status(uuid, public.school_status) is
  'DriveRush staff: sets a school active, suspended or archived.';
comment on function public.admin_create_school(text, text, text, integer, integer) is
  'DriveRush staff: creates a school with its first deal, and sets its owner by email.';
comment on function public.admin_set_school_status(uuid, public.school_status) is
  'DriveRush staff: sets a school active, suspended or archived.';
