-- ===================================================
-- FUNCTION: my_entitlement
-- ===================================================
-- What the signed-in learner gets right now, from the track they chose
-- (owner, 2026-11-30: several passes at once, one progress track each, the
-- learner picks which one the app loads):
--   tier    school  the chosen track is a school's, its pass is running and
--                   the school is active: that school's car (school_slug,
--                   looked up in board_schools())
--           paid    the chosen track is their own and its pass is running:
--                   sponsor schools take turns
--           free    the chosen track's pass is not running
--   school_*        the chosen track's school (also once its pass has ended,
--                   so the app can say whose pass ended)
--   full_access     the chosen track's pass is running: the course past the
--                   free levels opens
--   ends_at, pass_ends_at  when the chosen track's passes run out (in the
--                   past once ended)
--   writable        progress on the chosen track may be saved (the own track
--                   always; a school track while its pass runs)
--   other_running   another track has a pass running (to offer a switch)
--   pass_starts_at  when the pass running now on the chosen track started
--                   (null when none runs), so the app shows how much of it
--                   is left (a month or three, owner 2026-12-06)
-- pending_invites counts schools waiting for the learner (not declined).
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid() only)
-- Callers: web (learner session)
create or replace function private.my_entitlement()
returns table (
  tier text,
  school_id uuid,
  school_name text,
  school_slug text,
  branch_id uuid,
  ends_at timestamptz,
  pending_invites integer,
  full_access boolean,
  pass_ends_at timestamptz,
  chosen_track_id uuid,
  own_track_id uuid,
  writable boolean,
  other_running boolean,
  pass_starts_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_own uuid;
  v_track public.learner_tracks;
  v_school public.schools;
  v_branch uuid;
  v_running boolean;
  v_ends timestamptz;
  v_other boolean;
  v_pending integer;
  v_started timestamptz;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*)::integer into v_pending
    from public.school_student_links as l
    join public.schools as s on s.id = l.school_id and s.status = 'active'
   where (l.user_id = v_uid or (l.user_id is null and l.email = private.my_confirmed_email()))
     and l.status = 'pending' and l.expires_at > now()
     and not exists (select 1 from public.school_invite_declines as d where d.link_id = l.id);

  select t.id into v_own from public.learner_tracks as t
   where t.user_id = v_uid and t.school_id is null;
  select * into v_track from public.learner_tracks as t
   where t.id = private.chosen_track_id(v_uid);

  v_running := v_track.id is not null and private.track_running(v_track.id);
  v_ends := case when v_track.id is not null then private.track_pass_ends_at(v_track.id) end;
  if v_running then
    select min(s.starts_at) into v_started from public.learner_subscriptions as s
     where s.track_id = v_track.id and s.status = 'active'
       and s.starts_at <= now() and s.ends_at > now();
  end if;
  select exists (
    select 1 from public.learner_tracks as t
     where t.user_id = v_uid and t.id is distinct from v_track.id and private.track_running(t.id)
  ) into v_other;

  if v_track.school_id is not null then
    select * into v_school from public.schools as s where s.id = v_track.school_id;
    select l.branch_id into v_branch from public.school_student_links as l
     where l.school_id = v_track.school_id and l.user_id = v_uid and l.status = 'active'
     limit 1;
  end if;

  return query select
    case when v_running and v_school.status = 'active' then 'school'
         when v_running and v_track.school_id is null then 'paid'
         else 'free' end,
    v_school.id, v_school.name, v_school.slug, v_branch,
    v_ends, v_pending, v_running, v_ends,
    v_track.id, v_own,
    v_track.id is null or v_track.school_id is null or v_running,
    v_other, v_started;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: web (learner session)
create or replace function public.my_entitlement()
returns table (
  tier text,
  school_id uuid,
  school_name text,
  school_slug text,
  branch_id uuid,
  ends_at timestamptz,
  pending_invites integer,
  full_access boolean,
  pass_ends_at timestamptz,
  chosen_track_id uuid,
  own_track_id uuid,
  writable boolean,
  other_running boolean,
  pass_starts_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_entitlement();
$$;

revoke all on function private.my_entitlement() from public;
revoke all on function public.my_entitlement() from public;
grant execute on function private.my_entitlement() to service_role;
grant execute on function public.my_entitlement() to service_role;

comment on function private.my_entitlement() is
  'The signed-in learner''s chosen track now: tier (school, paid or free), its pass, whether it may be saved, and pending invites.';
comment on function public.my_entitlement() is
  'The signed-in learner''s chosen track now: tier (school, paid or free), its pass, whether it may be saved, and pending invites.';
