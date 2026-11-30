-- ===================================================
-- FUNCTIONS: starting and ending a school-learner link
-- ===================================================
-- Every status change of school_student_links goes through these. A learner
-- joins a school by paying its pass (owner, 2026-11-30): settle_payment
-- enrols them on the invite, and the enrolment is the school's view of the
-- learner's track for that school (it stays after the pass ends, read-only,
-- until the school releases them or they leave).

-- The confirmed account with this email, if any. Only a confirmed address
-- matches, so nobody claims a school link by typing someone else's email.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_add_admin, private.set_school_owner, school_resend_member_invite
create or replace function private.confirmed_user_id(p_email extensions.citext)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users as u
   where u.email::extensions.citext = p_email
     and u.email_confirmed_at is not null
   limit 1;
$$;

-- The caller's own email, if confirmed: how a learner finds the schools
-- waiting for them (an invite carries no account until they join).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; answers for the caller only)
-- Callers: learner_accept_school_link, learner_decline_school_link, my_school_invites, my_entitlement, my_pass_offers
create or replace function private.my_confirmed_email()
returns extensions.citext
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::extensions.citext from auth.users as u
   where u.id = auth.uid() and u.email_confirmed_at is not null;
$$;

-- Enrols the learner on a pending invite now (they paid its school).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.settle_payment, learner_accept_school_link
create or replace function private.activate_link(p_link_id uuid, p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.school_student_links
     set status = 'active', user_id = p_user_id, starts_at = now()
   where id = p_link_id and status = 'pending';

  if not found then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
end;
$$;

-- Ends an enrolment now (released or left). The learner keeps their pass and
-- its track; the school stops seeing them.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: school_release_student, learner_leave_school
create or replace function private.end_link(p_link_id uuid, p_reason public.link_end_reason)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.school_student_links
     set status = 'ended', end_reason = p_reason, ended_at = now()
   where id = p_link_id and status = 'active';

  if not found then
    raise exception 'not_active' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function private.confirmed_user_id(extensions.citext) from public;
revoke all on function private.my_confirmed_email() from public;
revoke all on function private.activate_link(uuid, uuid) from public;
revoke all on function private.end_link(uuid, public.link_end_reason) from public;
grant execute on function private.confirmed_user_id(extensions.citext) to service_role;
grant execute on function private.my_confirmed_email() to service_role;
grant execute on function private.activate_link(uuid, uuid) to service_role;
grant execute on function private.end_link(uuid, public.link_end_reason) to service_role;

comment on function private.confirmed_user_id(extensions.citext) is
  'The confirmed account with this email, or null. Unconfirmed addresses never match.';
comment on function private.my_confirmed_email() is
  'The caller''s email if confirmed, else null.';
comment on function private.activate_link(uuid, uuid) is
  'Enrols the learner on a pending invite now (they paid its school).';
comment on function private.end_link(uuid, public.link_end_reason) is
  'Ends an enrolment now (released or left).';
