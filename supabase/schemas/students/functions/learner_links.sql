-- ===================================================
-- FUNCTIONS: a learner answers a school's invite
-- ===================================================
-- A learner joins a school by paying its pass (owner, 2026-11-30): the
-- invite's yes is the school's checkout (/pass?invite=), and settle_payment
-- enrols them. Accepting here is only for a learner who already has a pass
-- running with that school (the school released them, or they left, and it
-- invited them again): they rejoin without paying twice.

-- Rejoins a school whose pass is still running on the learner's track for
-- it; otherwise payment_required (the learner pays at /pass).
--
-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the link is for the caller: their account or confirmed email)
-- Callers: web (learner session)
create or replace function private.learner_accept_school_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_link public.school_student_links;
  v_track uuid;
begin
  select * into v_link from public.school_student_links where id = p_link_id for update;
  -- The invite is for the caller's confirmed email (it has no account on
  -- it until they join).
  if v_uid is null or v_link.id is null
     or not (v_link.user_id = v_uid
             or (v_link.user_id is null and v_link.email = private.my_confirmed_email())) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_link.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001';
  end if;
  if v_link.expires_at <= now() then
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.schools where id = v_link.school_id and status = 'active') then
    raise exception 'school_inactive' using errcode = 'P0001';
  end if;

  select t.id into v_track from public.learner_tracks as t
   where t.user_id = v_uid and t.school_id = v_link.school_id;
  if v_track is null or not private.track_running(v_track) then
    raise exception 'payment_required' using errcode = 'P0001';
  end if;

  delete from public.school_invite_declines where link_id = p_link_id;
  perform private.activate_link(p_link_id, v_uid);
  perform private.audit(v_link.school_id, 'learner_rejoined', v_link.branch_id, p_link_id,
                        p_subject_user_id => v_uid, p_actor_role => 'learner');
end;
$$;

-- Says no to an invite. The decline is the learner's own
-- (school_invite_declines): to the school the invite stays pending until it
-- lapses, so it never learns the email has an account.
--
-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the link is for the caller: their account or confirmed email)
-- Callers: web (learner session)
create or replace function private.learner_decline_school_link(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (
    select 1 from public.school_student_links
     where id = p_link_id and status = 'pending'
       and (user_id = v_uid or (user_id is null and email = private.my_confirmed_email()))
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.school_invite_declines (link_id, user_id)
  values (p_link_id, v_uid)
  on conflict (link_id) do nothing;
end;
$$;

-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the private body checks the link is the caller's)
-- Callers: web (learner session)
create or replace function public.learner_accept_school_link(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.learner_accept_school_link(p_link_id);
$$;

-- Access:  authenticated (the learner the link is for)
-- Guard:   self (the private body checks the link is the caller's)
-- Callers: web (learner session)
create or replace function public.learner_decline_school_link(p_link_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.learner_decline_school_link(p_link_id);
$$;

revoke all on function private.learner_accept_school_link(uuid) from public;
revoke all on function private.learner_decline_school_link(uuid) from public;
revoke all on function public.learner_accept_school_link(uuid) from public;
revoke all on function public.learner_decline_school_link(uuid) from public;
grant execute on function private.learner_accept_school_link(uuid) to service_role;
grant execute on function private.learner_decline_school_link(uuid) to service_role;
grant execute on function public.learner_accept_school_link(uuid) to service_role;
grant execute on function public.learner_decline_school_link(uuid) to service_role;

comment on function private.learner_accept_school_link(uuid) is
  'Learner: rejoins a school whose pass still runs on their track for it; else payment_required.';
comment on function private.learner_decline_school_link(uuid) is
  'Learner: declines a school invite, privately (the school sees it as unanswered).';
comment on function public.learner_accept_school_link(uuid) is
  'Learner: rejoins a school whose pass still runs on their track for it; else payment_required.';
comment on function public.learner_decline_school_link(uuid) is
  'Learner: declines a school invite, privately (the school sees it as unanswered).';
