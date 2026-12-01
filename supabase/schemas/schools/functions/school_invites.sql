-- ===================================================
-- FUNCTIONS: every invite a school sent, and where it stands (owner, 2026-12-01)
-- ===================================================
-- One list for the Invites page: the school's invites to students
-- (school_student_links, not those who joined on their own with the code)
-- and, for the owner and staff, its invites onto the team
-- (school_member_invites). Each has one status:
--   waiting    sent, not answered, still open (expires_at in the future)
--   expired    not answered in time (private.invite_lifetime after it was
--              last sent); sending it again opens it again
--   accepted   a student paid and joined, or a person joined the team
--   declined   a person said no to a team invite (a student's "No thanks"
--              stays private: to the school it is waiting, then expired)
--   withdrawn  the school took it back
-- Newest sent first, a page at a time, with the total that matched.

-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (private.is_school_member or is_staff; team invites only for
--          the owner and staff)
-- Callers: the school's Invites page, the console's school Invites tab (session)
create or replace function private.school_invites(
  p_school_id uuid,
  p_status text default 'all',
  p_kind text default 'all',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  kind text,
  id uuid,
  email extensions.citext,
  branch_ids uuid[],
  invited_by_name text,
  first_sent_at timestamptz,
  last_sent_at timestamptz,
  sent_count integer,
  expires_at timestamptz,
  status text,
  answered_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_team boolean;
  v_now timestamptz := now();
  v_pattern text;
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_status, 'all') not in ('all', 'waiting', 'expired', 'accepted', 'declined', 'withdrawn')
     or coalesce(p_kind, 'all') not in ('all', 'student', 'team') then
    raise exception 'bad_filter' using errcode = '22023';
  end if;
  v_team := v_staff or private.is_school_owner(p_school_id);
  v_pattern := case when nullif(btrim(p_search), '') is null then null
                    else '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;

  return query
  with invites as (
    select 'student'::text as kind, l.id, l.email, array[l.branch_id] as branch_ids, l.added_by as by,
           l.added_at as first_sent_at, l.last_sent_at, l.sent_count::integer as sent_count, l.expires_at,
           case l.status
             when 'pending' then case when l.expires_at > v_now then 'waiting' else 'expired' end
             when 'cancelled' then 'withdrawn'
             else 'accepted'
           end as status,
           case l.status when 'pending' then null::timestamptz
                         when 'cancelled' then l.ended_at
                         else l.starts_at end as answered_at
      from public.school_student_links as l
     where l.school_id = p_school_id
       and l.source <> 'school_code'
       and coalesce(p_kind, 'all') in ('all', 'student')
    union all
    select i.role::text, i.id, i.email, i.branch_ids, i.invited_by,
           i.created_at, i.last_sent_at, i.sent_count::integer, i.expires_at,
           case i.status
             when 'pending' then case when i.expires_at > v_now then 'waiting' else 'expired' end
             when 'cancelled' then 'withdrawn'
             else i.status::text
           end,
           i.closed_at
      from public.school_member_invites as i
     where i.school_id = p_school_id
       and v_team
       and coalesce(p_kind, 'all') in ('all', 'team')
  )
  select i.kind, i.id, i.email, i.branch_ids,
         case when i.by is not null then private.person_name(i.by) end,
         i.first_sent_at, i.last_sent_at, i.sent_count, i.expires_at, i.status, i.answered_at,
         count(*) over ()
    from invites as i
   where (coalesce(p_status, 'all') = 'all' or i.status = p_status)
     and (v_pattern is null or i.email::text ilike v_pattern)
   order by i.last_sent_at desc, i.id
   limit least(greatest(coalesce(p_limit, 25), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- How many of the school's invites are in each status (the page's counts).
--
-- Access:  authenticated (school owner, school admin or DriveRush staff)
-- Guard:   admin (as private.school_invites)
-- Callers: the school's Invites page, the console's school Invites tab (session)
create or replace function private.school_invite_counts(p_school_id uuid)
returns table (status text, invites integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_staff boolean := private.is_staff();
  v_team boolean;
  v_now timestamptz := now();
begin
  if not v_staff and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_team := v_staff or private.is_school_owner(p_school_id);
  return query
  select s.status, count(*)::integer
    from (
      select case l.status
               when 'pending' then case when l.expires_at > v_now then 'waiting' else 'expired' end
               when 'cancelled' then 'withdrawn'
               else 'accepted'
             end as status
        from public.school_student_links as l
       where l.school_id = p_school_id and l.source <> 'school_code'
      union all
      select case i.status
               when 'pending' then case when i.expires_at > v_now then 'waiting' else 'expired' end
               when 'cancelled' then 'withdrawn'
               else i.status::text
             end
        from public.school_member_invites as i
       where i.school_id = p_school_id and v_team
    ) as s
   group by s.status;
end;
$$;

create or replace function public.school_invites(
  p_school_id uuid,
  p_status text default 'all',
  p_kind text default 'all',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  kind text,
  id uuid,
  email extensions.citext,
  branch_ids uuid[],
  invited_by_name text,
  first_sent_at timestamptz,
  last_sent_at timestamptz,
  sent_count integer,
  expires_at timestamptz,
  status text,
  answered_at timestamptz,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_invites(p_school_id, p_status, p_kind, p_search, p_limit, p_offset);
$$;

create or replace function public.school_invite_counts(p_school_id uuid)
returns table (status text, invites integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.school_invite_counts(p_school_id);
$$;

revoke all on function private.school_invites(uuid, text, text, text, integer, integer) from public;
revoke all on function public.school_invites(uuid, text, text, text, integer, integer) from public;
revoke all on function private.school_invite_counts(uuid) from public;
revoke all on function public.school_invite_counts(uuid) from public;

comment on function private.school_invites(uuid, text, text, text, integer, integer) is
  'A page of a school''s invites (students; the team for the owner and staff), each waiting, expired, accepted, declined or withdrawn.';
comment on function public.school_invites(uuid, text, text, text, integer, integer) is
  'A page of a school''s invites (students; the team for the owner and staff), each waiting, expired, accepted, declined or withdrawn.';
comment on function private.school_invite_counts(uuid) is
  'How many of a school''s invites are in each status.';
comment on function public.school_invite_counts(uuid) is
  'How many of a school''s invites are in each status.';
