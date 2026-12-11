-- ===================================================
-- FUNCTIONS: a school adds and releases students
-- ===================================================
-- The owner (any branch) or an admin of the branch; never DriveRush staff.

-- Invites a learner's email to a branch and returns the link id. The link is
-- always pending: the learner joins by paying the school's pass on DriveRush
-- (owner, 2026-11-30; private.settle_payment enrols them). Adding an email
-- already enrolled with this school is refused (already_linked); one still
-- waiting is sent again (private.invite_resend limits) and renewed for 30
-- days. A school
-- invites at most private.student_invite_daily_cap() new students in a
-- Nairobi day (invite_limit). A school adds no one until it takes payments
-- (payments_not_ready: an approved bank, private.school_takes_payments).
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch: owner or admin of the branch, school active)
-- Callers: school dashboard (session)
create or replace function private.school_add_student(p_branch_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email extensions.citext := lower(btrim(p_email))::extensions.citext;
  v_branch public.school_branches;
  v_link_id uuid;
  v_open public.school_student_links;
begin
  if not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_branch from public.school_branches where id = p_branch_id;
  if v_branch.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not v_branch.is_active then
    raise exception 'branch_inactive' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools where id = v_branch.school_id and status = 'active') then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;
  -- No students before the school takes payments (owner, 2026-12-11): a
  -- bank DriveRush approved, with the deal's split on Paystack.
  if not private.school_takes_payments(v_branch.school_id) then
    raise exception 'payments_not_ready' using errcode = 'P0001';
  end if;

  -- Already open with this school: an enrolment is refused (nothing to
  -- send); a waiting invite is sent again, within the limits, and renewed.
  select * into v_open from public.school_student_links
   where school_id = v_branch.school_id and email = v_email and status in ('pending', 'active')
   for update;
  if v_open.status = 'active' then
    raise exception 'already_linked' using errcode = 'P0001';
  end if;
  if v_open.id is not null then
    perform private.invite_resend(v_open.last_sent_at, v_open.sent_count);
    update public.school_student_links
       set expires_at = now() + private.invite_lifetime(),
           sent_count = sent_count + 1,
           last_sent_at = now()
     where id = v_open.id;
    perform private.audit(v_branch.school_id, 'invite_resent', v_open.branch_id, v_open.id);
    perform private.email_student_invite(v_open.id);
    return v_open.id;
  end if;

  -- A school invites at most so many new students a day (each one is an
  -- email to any address): the pen test, 2026-11-28.
  if (select count(*) from public.school_student_links as l
       where l.school_id = v_branch.school_id
         and l.added_at >= private.nairobi_day_start(now()))
     >= private.student_invite_daily_cap() then
    raise exception 'invite_limit' using errcode = 'P0001';
  end if;

  -- Always an invite, never an enrolment that starts by itself (owner,
  -- 2026-11-28/30): the learner says yes by paying before the school sees
  -- their progress, and the school is never told whether an email has an
  -- account (no user_id until the learner pays).
  -- Added in a class at once (school_add_students sets the batch) or alone.
  insert into public.school_student_links (school_id, branch_id, email, added_by, source)
  values (v_branch.school_id, p_branch_id, v_email, auth.uid(),
          case when coalesce(current_setting('driverush.audit_bulk', true), '') <> ''
               then 'bulk'::public.enrolment_source else 'invite' end)
  returning id into v_link_id;
  perform private.audit(v_branch.school_id, 'student_invited', p_branch_id, v_link_id);
  perform private.email_student_invite(v_link_id);

  return v_link_id;
end;
$$;

-- Ends a learner's enrolment with this school now. They keep their pass
-- and its track; the school stops seeing them.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on the link's branch)
-- Callers: school dashboard (session)
create or replace function private.school_release_student(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.end_link(p_link_id, 'released');
  perform private.audit(v_link.school_id, 'student_released', v_link.branch_id, p_link_id,
                        p_subject_user_id => v_link.user_id);
  perform private.queue_email('student_released', v_link.email::text,
    jsonb_build_object('school', (select s.name from public.schools as s where s.id = v_link.school_id)),
    v_link.school_id);
end;
$$;

-- Withdraws a link that has not started.
--
-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on the link's branch)
-- Callers: school dashboard (session)
create or replace function private.school_cancel_student_invite(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id;
  if v_link.id is null or not private.can_manage_branch(v_link.branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.school_student_links
     set status = 'cancelled', ended_at = now()
   where id = p_link_id and status = 'pending';
  if not found then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  perform private.audit(v_link.school_id, 'invite_withdrawn', v_link.branch_id, p_link_id);
  perform private.queue_email('invite_withdrawn', v_link.email::text,
    jsonb_build_object('school', (select s.name from public.schools as s where s.id = v_link.school_id)),
    v_link.school_id);
end;
$$;

-- Moves an open link to another branch of the same school. The caller must
-- work in both branches.
--
-- Access:  authenticated (school owner or admin of both branches, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch on both branches)
-- Callers: school dashboard (session)
create or replace function private.school_move_student_branch(p_link_id uuid, p_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.school_student_links;
begin
  select * into v_link from public.school_student_links where id = p_link_id;
  if v_link.id is null
     or not private.can_manage_branch(v_link.branch_id)
     or not private.can_manage_branch(p_branch_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.school_branches
                  where id = p_branch_id and school_id = v_link.school_id and is_active) then
    raise exception 'invalid_branches' using errcode = 'P0001';
  end if;
  -- The school chose the branch now: a self-joined learner's pick (or the
  -- branch they were assigned) is no longer what the school sees.
  update public.school_student_links
     set branch_id = p_branch_id, branch_choice = null
   where id = p_link_id and status in ('pending', 'active');
  if not found then
    raise exception 'not_open' using errcode = 'P0001';
  end if;
  perform private.audit(v_link.school_id, 'student_moved', p_branch_id, p_link_id,
                        p_subject_user_id => v_link.user_id,
                        p_detail => jsonb_build_object('from_branch_id', v_link.branch_id, 'to_branch_id', p_branch_id));
end;
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_add_student(p_branch_id uuid, p_email text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.school_add_student(p_branch_id, p_email);
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_release_student(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_release_student(p_link_id);
$$;

-- Access:  authenticated (school owner or branch admin, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch)
-- Callers: school dashboard (session)
create or replace function public.school_cancel_student_invite(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_cancel_student_invite(p_link_id);
$$;

-- Access:  authenticated (school owner or admin of both branches, never DriveRush staff)
-- Guard:   admin (the private body checks private.can_manage_branch on both)
-- Callers: school dashboard (session)
create or replace function public.school_move_student_branch(p_link_id uuid, p_branch_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.school_move_student_branch(p_link_id, p_branch_id);
$$;

revoke all on function private.school_add_student(uuid, text) from public;
revoke all on function private.school_release_student(uuid) from public;
revoke all on function private.school_cancel_student_invite(uuid) from public;
revoke all on function private.school_move_student_branch(uuid, uuid) from public;
revoke all on function public.school_add_student(uuid, text) from public;
revoke all on function public.school_release_student(uuid) from public;
revoke all on function public.school_cancel_student_invite(uuid) from public;
revoke all on function public.school_move_student_branch(uuid, uuid) from public;
grant execute on function private.school_add_student(uuid, text) to service_role;
grant execute on function private.school_release_student(uuid) to service_role;
grant execute on function private.school_cancel_student_invite(uuid) to service_role;
grant execute on function private.school_move_student_branch(uuid, uuid) to service_role;
grant execute on function public.school_add_student(uuid, text) to service_role;
grant execute on function public.school_release_student(uuid) to service_role;
grant execute on function public.school_cancel_student_invite(uuid) to service_role;
grant execute on function public.school_move_student_branch(uuid, uuid) to service_role;

comment on function private.school_add_student(uuid, text) is
  'School owner or branch admin (never staff): invites a learner email to a branch (the learner says yes).';
comment on function private.school_release_student(uuid) is
  'School owner or branch admin (never staff): ends a learner''s enrolment now (they keep their pass).';
comment on function private.school_cancel_student_invite(uuid) is
  'School owner or branch admin (never staff): withdraws a link that has not started.';
comment on function private.school_move_student_branch(uuid, uuid) is
  'School owner or admin of both branches (never staff): moves an open link to another branch.';
comment on function public.school_add_student(uuid, text) is
  'School owner or branch admin (never staff): invites a learner email to a branch (the learner says yes).';
comment on function public.school_release_student(uuid) is
  'School owner or branch admin (never staff): ends a learner''s enrolment now (they keep their pass).';
comment on function public.school_cancel_student_invite(uuid) is
  'School owner or branch admin (never staff): withdraws a link that has not started.';
comment on function public.school_move_student_branch(uuid, uuid) is
  'School owner or admin of both branches (never staff): moves an open link to another branch.';
