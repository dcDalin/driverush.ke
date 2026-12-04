-- ===================================================
-- FUNCTIONS: a learner's progress tracks (owner, 2026-11-30)
-- ===================================================
-- One own track per learner, one per school they paid for. A track's pass is
-- worked out from its passes (learner_subscriptions.track_id), never stored
-- on the track. The latest chosen_at is the track the app loads.

-- The stores kept per track: the board course (its levels and mock tests).
-- Every other store lives on the own track only.
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: private.can_write_progress, private.copy_track_progress, school_student_progress
create or replace function private.track_stores()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['board', 'board-lessons']::text[];
$$;

-- The learner's own track, made if it is missing (every account gets one at
-- sign-up; this keeps the payment flow safe for accounts made before).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.handle_new_user, private.settle_payment, private.my_entitlement
create or replace function private.ensure_own_track(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.learner_tracks
   where user_id = p_user_id and school_id is null;
  if v_id is null then
    insert into public.learner_tracks (user_id, chosen_at)
    values (p_user_id, now() - interval '1 second')
    on conflict (user_id) where school_id is null do nothing
    returning id into v_id;
    if v_id is null then
      select id into v_id from public.learner_tracks
       where user_id = p_user_id and school_id is null;
    end if;
  end if;
  return v_id;
end;
$$;

-- The track the learner chose last (their own track if they never chose).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.my_entitlement, private.my_tracks, private.settle_payment
create or replace function private.chosen_track_id(p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id from public.learner_tracks as t
   where t.user_id = p_user_id
   order by t.chosen_at desc, t.created_at desc
   limit 1;
$$;

-- Whether a pass on this track is running now.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.can_write_progress, private.my_tracks, private.my_entitlement, school_student_progress
create or replace function private.track_running(p_track_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.learner_subscriptions as s
     where s.track_id = p_track_id and s.status = 'active'
       and s.starts_at <= now() and s.ends_at > now()
  );
$$;

-- Whether a pass on this track was running at that moment: progress made
-- offline on a school's pass counts if the pass ran when it was made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.ingest_learner_events
create or replace function private.track_running_at(p_track_id uuid, p_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.learner_subscriptions as s
     where s.track_id = p_track_id and s.status = 'active'
       and s.starts_at <= p_at and s.ends_at > p_at
  );
$$;

-- When the track's passes run out (the last end, in the past once they have),
-- or null if it never had a pass.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.my_tracks, private.my_entitlement, private.settle_payment, school_student_progress
create or replace function private.track_pass_ends_at(p_track_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(s.ends_at) from public.learner_subscriptions as s
   where s.track_id = p_track_id and s.status = 'active';
$$;

-- Whether the caller may save this store on this track: any store on their
-- own track; on a school track only the board course, and only while a pass
-- on it runs (an ended pass's progress is read-only).
--
-- Access:  authenticated (evaluated as the caller inside policies)
-- Guard:   self (answers for auth.uid()'s own tracks only)
-- Callers: RLS policies (learner_progress)
create or replace function private.can_write_progress(p_track_id uuid, p_store text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.learner_tracks as t
     where t.id = p_track_id and t.user_id = auth.uid()
       and (t.school_id is null
            or (p_store = any (private.track_stores()) and private.track_running(t.id)))
  );
$$;

-- Copies the board course of one track onto a new one (a new school track
-- starts from where the learner was). Rows already there are kept.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.settle_payment
create or replace function private.copy_track_progress(p_from uuid, p_to uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.learner_progress (user_id, track_id, store, data, version)
  select lp.user_id, p_to, lp.store, lp.data, lp.version
    from public.learner_progress as lp
   where lp.track_id = p_from and lp.store = any (private.track_stores())
  on conflict (track_id, store) do nothing;
$$;

-- The caller's tracks, for the pass switcher and "you already have a pass":
-- each with its school, its pass and whether it is the chosen one. The own
-- track first, then schools by name.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid() only)
-- Callers: web (learner session): the account menu, /pass
create or replace function private.my_tracks()
returns table (
  track_id uuid,
  school_id uuid,
  school_name text,
  school_slug text,
  branch_name text,
  pass_ends_at timestamptz,
  running boolean,
  writable boolean,
  chosen boolean,
  enrolled boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_chosen uuid;
begin
  if v_uid is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_chosen := private.chosen_track_id(v_uid);
  return query
    select t.id, s.id, s.name, s.slug, b.name,
           private.track_pass_ends_at(t.id),
           private.track_running(t.id),
           t.school_id is null or private.track_running(t.id),
           t.id = v_chosen,
           l.id is not null
      from public.learner_tracks as t
      left join public.schools as s on s.id = t.school_id
      left join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = v_uid and l.status = 'active'
      left join public.school_branches as b on b.id = l.branch_id
     where t.user_id = v_uid
     order by t.school_id is not null, s.name;
end;
$$;

-- The learner chooses which of their tracks the app loads (an ended one
-- opens read-only).
--
-- Access:  authenticated (the learner)
-- Guard:   self (the track's user_id is auth.uid())
-- Callers: /api/me/tracks (learner session)
create or replace function private.choose_track(p_track_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.learner_tracks
     set chosen_at = clock_timestamp()
   where id = p_track_id and user_id = auth.uid();
  if auth.uid() is null or not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid() only)
-- Callers: web (learner session)
create or replace function public.my_tracks()
returns table (
  track_id uuid,
  school_id uuid,
  school_name text,
  school_slug text,
  branch_name text,
  pass_ends_at timestamptz,
  running boolean,
  writable boolean,
  chosen boolean,
  enrolled boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_tracks();
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body checks the track is the caller's)
-- Callers: /api/me/tracks (learner session)
create or replace function public.choose_track(p_track_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.choose_track(p_track_id);
$$;

revoke all on function private.track_stores() from public;
revoke all on function private.ensure_own_track(uuid) from public;
revoke all on function private.chosen_track_id(uuid) from public;
revoke all on function private.track_running(uuid) from public;
revoke all on function private.track_pass_ends_at(uuid) from public;
revoke all on function private.track_running_at(uuid, timestamptz) from public;
revoke all on function private.can_write_progress(uuid, text) from public;
revoke all on function private.copy_track_progress(uuid, uuid) from public;
revoke all on function private.my_tracks() from public;
revoke all on function private.choose_track(uuid) from public;
revoke all on function public.my_tracks() from public;
revoke all on function public.choose_track(uuid) from public;
grant execute on function private.track_stores() to service_role;
grant execute on function private.ensure_own_track(uuid) to service_role;
grant execute on function private.chosen_track_id(uuid) to service_role;
grant execute on function private.track_running(uuid) to service_role;
grant execute on function private.track_pass_ends_at(uuid) to service_role;
grant execute on function private.track_running_at(uuid, timestamptz) to service_role;
grant execute on function private.can_write_progress(uuid, text) to service_role;
grant execute on function private.copy_track_progress(uuid, uuid) to service_role;
grant execute on function private.my_tracks() to service_role;
grant execute on function private.choose_track(uuid) to service_role;
grant execute on function public.my_tracks() to service_role;
grant execute on function public.choose_track(uuid) to service_role;

comment on function private.track_stores() is
  'The progress stores kept per track (the board course: its levels and its lessons); the rest live on the own track.';
comment on function private.ensure_own_track(uuid) is
  'The learner''s own track, made if missing.';
comment on function private.chosen_track_id(uuid) is
  'The track the learner chose last (latest chosen_at).';
comment on function private.track_running(uuid) is
  'Whether a pass on this track is running now.';
comment on function private.track_running_at(uuid, timestamptz) is
  'Whether a pass on this track was running at that moment.';
comment on function private.track_pass_ends_at(uuid) is
  'When the track''s passes run out (past once ended), or null if it never had one.';
comment on function private.can_write_progress(uuid, text) is
  'Whether the caller may save this store on this track (own track always; a school track''s board while its pass runs).';
comment on function private.copy_track_progress(uuid, uuid) is
  'Copies the board course from one track to another (a new school track starts from where the learner was).';
comment on function private.my_tracks() is
  'Learner: their tracks with school, pass end, running, writable, chosen and enrolled.';
comment on function public.my_tracks() is
  'Learner: their tracks with school, pass end, running, writable, chosen and enrolled.';
comment on function private.choose_track(uuid) is
  'Learner: chooses which of their tracks the app loads.';
comment on function public.choose_track(uuid) is
  'Learner: chooses which of their tracks the app loads.';
