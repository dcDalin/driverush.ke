-- ===================================================
-- FUNCTIONS: invites and enrolments around the learner (owner, 2026-11-28/30)
-- ===================================================
-- The schools waiting for a learner, a learner leaving a school, and a school
-- adding many students at once.

-- The schools waiting for the caller to say yes: found by their confirmed
-- email (an invite carries no account until they join), still open, not
-- declined, from an active school.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for the caller's own email only)
-- Callers: /api/me/school-invites (learner session), the account schools page
create or replace function private.my_school_invites()
returns table (link_id uuid, school_name text, branch_name text, added_at timestamptz, expires_at timestamptz)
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
    select l.id, s.name, b.name, l.added_at, l.expires_at
      from public.school_student_links as l
      join public.schools as s on s.id = l.school_id and s.status = 'active'
      join public.school_branches as b on b.id = l.branch_id
     where l.status = 'pending' and l.expires_at > now()
       and (l.user_id = auth.uid() or (l.user_id is null and l.email = v_email))
       and not exists (select 1 from public.school_invite_declines as d where d.link_id = l.id)
     order by l.added_at;
end;
$$;

-- The learner leaves a school now (reason left). The school stops seeing
-- them; their pass and its track go on as they were.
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
  perform private.audit(l.school_id, 'learner_left', l.branch_id, l.id,
                        p_subject_user_id => l.user_id, p_actor_role => 'learner')
     from public.school_student_links as l where l.id = p_link_id;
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
  -- Said once for the whole list, not once an email (owner, 2026-12-11).
  if not private.school_takes_payments(
    (select b.school_id from public.school_branches as b where b.id = p_branch_id)) then
    raise exception 'payments_not_ready' using errcode = 'P0001';
  end if;
  -- One batch (owner, 2026-11-30): each link's source is 'bulk', and each
  -- student's audit row carries the batch, so a notification can stand for
  -- the whole class. Local to this transaction.
  perform set_config('driverush.audit_bulk', gen_random_uuid()::text, true);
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
  perform set_config('driverush.audit_bulk', '', true);
end;
$$;

-- Public wrappers: what clients and the server call through the Data API.

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for the caller's own email)
-- Callers: /api/me/school-invites (learner session)
create or replace function public.my_school_invites()
returns table (link_id uuid, school_name text, branch_name text, added_at timestamptz, expires_at timestamptz)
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

revoke all on function private.my_school_invites() from public;
revoke all on function private.learner_leave_school(uuid) from public;
revoke all on function private.school_add_students(uuid, text[]) from public;
revoke all on function public.my_school_invites() from public;
revoke all on function public.learner_leave_school(uuid) from public;
revoke all on function public.school_add_students(uuid, text[]) from public;
grant execute on function private.my_school_invites() to service_role;
grant execute on function private.learner_leave_school(uuid) to service_role;
grant execute on function private.school_add_students(uuid, text[]) to service_role;
grant execute on function public.my_school_invites() to service_role;
grant execute on function public.learner_leave_school(uuid) to service_role;
grant execute on function public.school_add_students(uuid, text[]) to service_role;

comment on function private.my_school_invites() is
  'The learner: the schools waiting for their confirmed email to say yes.';
comment on function public.my_school_invites() is
  'The learner: the schools waiting for their confirmed email to say yes.';
comment on function private.learner_leave_school(uuid) is
  'The learner: leaves a school now (ended, reason left); their pass goes on.';
comment on function public.learner_leave_school(uuid) is
  'The learner: leaves a school now (ended, reason left); their pass goes on.';
comment on function private.school_add_students(uuid, text[]) is
  'School owner or branch admin: invites up to 200 emails to a branch, one answer each.';
comment on function public.school_add_students(uuid, text[]) is
  'School owner or branch admin: invites up to 200 emails to a branch, one answer each.';
