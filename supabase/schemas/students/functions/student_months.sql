-- ===================================================
-- FUNCTIONS: a school month from start to end (owner, 2026-11-28)
-- ===================================================
-- The schools waiting for a learner, a learner leaving their school, a
-- school adding many students at once, renewing a month that is ending, and
-- the nightly reminder a few days before a month ends.

-- The schools waiting for the caller to say yes: found by their confirmed
-- email (an invite carries no account until they join), still open, from
-- an active school.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for the caller's own email only)
-- Callers: /api/me/school-invites (learner session), the account schools page
create or replace function private.my_school_invites()
returns table (link_id uuid, school_name text, branch_name text, added_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := private.my_confirmed_email();
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select l.id, s.name, b.name, l.added_at
      from public.school_student_links as l
      join public.schools as s on s.id = l.school_id and s.status = 'active'
      join public.school_branches as b on b.id = l.branch_id
     where l.status = 'pending' and l.expires_at > now()
       and (l.user_id = auth.uid() or (l.user_id is null and l.email = v_email))
     order by l.added_at;
end;
$$;

-- The learner leaves their current school now (reason left). Their own
-- paid time goes on as it was; the school sees the month as ended.
--
-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the link's user_id is auth.uid())
-- Callers: account menu, the account schools page (learner session)
create or replace function private.learner_leave_school(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.school_student_links
     where id = p_link_id and user_id = auth.uid() and status = 'active'
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.end_link(p_link_id, 'left');
end;
$$;

-- Adds many students to one branch at once: each email as
-- school_add_student would, one answer per email (invited, or why not).
-- At most 200 a time; repeated emails count once; answers in the order given.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   school (private.can_manage_branch, as school_add_student)
-- Callers: school dashboard (session)
create or replace function private.school_add_students(p_branch_id uuid, p_emails text[])
returns table (email text, link_id uuid, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_link uuid;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(array_length(p_emails, 1), 0) = 0 then
    raise exception 'no_emails' using errcode = 'P0001';
  end if;
  if array_length(p_emails, 1) > 200 then
    raise exception 'too_many_emails' using errcode = 'P0001';
  end if;
  -- In the order they were given, each email once.
  for v_email in
    select x.e
      from (select lower(btrim(u.e)) as e, min(u.n) as first
              from unnest(p_emails) with ordinality as u(e, n)
             where btrim(u.e) <> ''
             group by lower(btrim(u.e))) as x
     order by x.first
  loop
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      email := v_email; link_id := null; outcome := 'bad_email';
      return next;
      continue;
    end if;
    begin
      v_link := private.school_add_student(p_branch_id, v_email);
      email := v_email; link_id := v_link; outcome := 'invited';
    exception when sqlstate 'P0001' then
      email := v_email; link_id := null; outcome := sqlerrm;
    end;
    return next;
  end loop;
end;
$$;

-- The school gives a learner another month, from the end of this one,
-- once it is ending (the last 7 days). The reminder goes again next time.
--
-- Access:  authenticated (school owner or admin of the link's branch, never staff)
-- Guard:   school (private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function private.school_renew_student_link(p_link_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
  v_end timestamptz;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'active' or v_link.ends_at <= now() then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
  if v_link.ends_at > now() + interval '7 days' then
    raise exception 'renew_too_early' using errcode = 'P0001';
  end if;
  update public.school_student_links
     set ends_at = ends_at + interval '1 month', reminded_at = null
   where id = p_link_id
  returning ends_at into v_end;
  return v_end;
end;
$$;

-- School months ending within p_within, not yet reminded: for the nightly
-- job, with who to tell (the learner, the owner and the branch's admins).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /api/cron/nightly (server, service role)
create or replace function private.links_ending_soon(p_within interval)
returns table (
  link_id uuid,
  learner_email text,
  school_id uuid,
  school_name text,
  branch_name text,
  ends_at timestamptz,
  staff_emails text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.email::text, s.id, s.name, b.name, l.ends_at,
         coalesce((
           select array_agg(distinct u.email::text)
             from public.school_members as m
             join auth.users as u on u.id = m.user_id
            where m.school_id = s.id
              and (m.role = 'owner' or exists (
                    select 1 from public.school_member_branches as mb
                     where mb.member_id = m.id and mb.branch_id = l.branch_id))
         ), '{}')
    from public.school_student_links as l
    join public.schools as s on s.id = l.school_id and s.status = 'active'
    join public.school_branches as b on b.id = l.branch_id
   where l.status = 'active'
     and l.ends_at > now() and l.ends_at <= now() + p_within
     and l.reminded_at is null
     -- A month a pass keeps open ends with the pass, not here.
     and not exists (
       select 1 from public.learner_subscriptions as ls
         join public.payments as p on p.id = ls.payment_id
        where ls.user_id = l.user_id and ls.status = 'active'
          and ls.ends_at >= l.ends_at and p.school_id = l.school_id
     )
   order by l.ends_at;
$$;

-- Marks the links the nightly job told.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /api/cron/nightly (server, service role)
create or replace function private.mark_links_reminded(p_link_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.school_student_links
     set reminded_at = now()
   where id = any (p_link_ids) and status = 'active';
$$;

-- Public wrappers: what clients and the server call through the Data API.

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for the caller's own email)
-- Callers: /api/me/school-invites (learner session)
create or replace function public.my_school_invites()
returns table (link_id uuid, school_name text, branch_name text, added_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_school_invites();
$$;

-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the private body checks the link is the caller's)
-- Callers: account menu (learner session)
create or replace function public.learner_leave_school(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.learner_leave_school(p_link_id);
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   school (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_add_students(p_branch_id uuid, p_emails text[])
returns table (email text, link_id uuid, outcome text)
language sql
security invoker
set search_path = ''
as $$
  select * from private.school_add_students(p_branch_id, p_emails);
$$;

-- Access:  authenticated (school owner or admin of the link's branch, never staff)
-- Guard:   school (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_renew_student_link(p_link_id uuid)
returns timestamptz
language sql
security invoker
set search_path = ''
as $$
  select private.school_renew_student_link(p_link_id);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /api/cron/nightly (server, service role)
create or replace function public.links_ending_soon(p_within interval)
returns table (
  link_id uuid,
  learner_email text,
  school_id uuid,
  school_name text,
  branch_name text,
  ends_at timestamptz,
  staff_emails text[]
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.links_ending_soon(p_within);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: /api/cron/nightly (server, service role)
create or replace function public.mark_links_reminded(p_link_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.mark_links_reminded(p_link_ids);
$$;

revoke all on function private.my_school_invites() from public;
revoke all on function private.learner_leave_school(uuid) from public;
revoke all on function private.school_add_students(uuid, text[]) from public;
revoke all on function private.school_renew_student_link(uuid) from public;
revoke all on function private.links_ending_soon(interval) from public;
revoke all on function private.mark_links_reminded(uuid[]) from public;
revoke all on function public.my_school_invites() from public;
revoke all on function public.learner_leave_school(uuid) from public;
revoke all on function public.school_add_students(uuid, text[]) from public;
revoke all on function public.school_renew_student_link(uuid) from public;
revoke all on function public.links_ending_soon(interval) from public;
revoke all on function public.mark_links_reminded(uuid[]) from public;
grant execute on function private.my_school_invites() to service_role;
grant execute on function private.learner_leave_school(uuid) to service_role;
grant execute on function private.school_add_students(uuid, text[]) to service_role;
grant execute on function private.school_renew_student_link(uuid) to service_role;
grant execute on function private.links_ending_soon(interval) to service_role;
grant execute on function private.mark_links_reminded(uuid[]) to service_role;
grant execute on function public.my_school_invites() to service_role;
grant execute on function public.learner_leave_school(uuid) to service_role;
grant execute on function public.school_add_students(uuid, text[]) to service_role;
grant execute on function public.school_renew_student_link(uuid) to service_role;
grant execute on function public.links_ending_soon(interval) to service_role;
grant execute on function public.mark_links_reminded(uuid[]) to service_role;

comment on function private.my_school_invites() is
  'The learner: the schools waiting for their confirmed email to say yes.';
comment on function public.my_school_invites() is
  'The learner: the schools waiting for their confirmed email to say yes.';
comment on function private.learner_leave_school(uuid) is
  'The learner: leaves their current school now (ended, reason left).';
comment on function public.learner_leave_school(uuid) is
  'The learner: leaves their current school now (ended, reason left).';
comment on function private.school_add_students(uuid, text[]) is
  'School owner or branch admin: invites up to 200 emails to a branch, one answer each.';
comment on function public.school_add_students(uuid, text[]) is
  'School owner or branch admin: invites up to 200 emails to a branch, one answer each.';
comment on function private.school_renew_student_link(uuid) is
  'School owner or branch admin: another month for a learner whose month ends within 7 days.';
comment on function public.school_renew_student_link(uuid) is
  'School owner or branch admin: another month for a learner whose month ends within 7 days.';
comment on function private.links_ending_soon(interval) is
  'Nightly job: active school months ending soon, not yet reminded, with who to tell.';
comment on function public.links_ending_soon(interval) is
  'Nightly job: active school months ending soon, not yet reminded, with who to tell.';
comment on function private.mark_links_reminded(uuid[]) is
  'Nightly job: marks the links whose learner and school were told.';
comment on function public.mark_links_reminded(uuid[]) is
  'Nightly job: marks the links whose learner and school were told.';
