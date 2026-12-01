-- ===================================================
-- FUNCTIONS: current and past students (owner, 2026-11-30)
-- ===================================================
-- Most learners finish within a pass or two and rarely come back, while new
-- ones join every month. So what a school uses every day (the roster, the
-- overview, the class at a glance, the daily notifications) reads only its
-- current students, and the rest are "Past students", read a page at a time
-- when asked for. A link is current while it is
--   pending, until 30 days after its invite lapsed, or
--   active, until 30 days after its pass with the school ended
--     (school_student_links.pass_ends_at, kept by the triggers below; with
--     every pass refunded, the day they joined).
-- Both are plain ranges on the partial indexes, so the lists never read a
-- school's whole history.
-- The rule is mirrored in app/lib/school/student-filters.ts (`linkIsCurrent`),
-- with a parity test.

-- How long after the end a student still counts as current.
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: private.link_is_current, private.school_progress_rows
create or replace function private.past_after()
returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '30 days';
$$;

-- Whether a link is current at p_now (the rule above).
--
-- Access:  service_role
-- Guard:   none (pure)
-- Callers: the dashboard reads, private.notify_daily, the lifecycle tests
create or replace function private.link_is_current(
  p_status public.student_link_status,
  p_expires_at timestamptz,
  p_pass_ends_at timestamptz,
  p_now timestamptz
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_status
           when 'pending' then p_expires_at > p_now - private.past_after()
           when 'active' then coalesce(p_pass_ends_at > p_now - private.past_after(), false)
           else false
         end;
$$;

-- Brings a learner's enrolment with a school up to date with their passes
-- on its track: the latest end of a pass that was not cancelled, or the day
-- they joined when every pass was refunded.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the triggers below
create or replace function private.refresh_link_pass_end(p_school_id uuid, p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.school_student_links as l
     set pass_ends_at = coalesce(e.ends_at, l.starts_at)
    from (select private.track_pass_ends_at(t.id) as ends_at
            from public.learner_tracks as t
           where t.user_id = p_user_id and t.school_id = p_school_id) as e
   where l.school_id = p_school_id
     and l.user_id = p_user_id
     and l.status = 'active'
     and l.pass_ends_at is distinct from coalesce(e.ends_at, l.starts_at);
$$;

-- After a pass is added, renewed, refunded or changed: its school's link.
--
-- Access:  trigger
-- Guard:   none (fires on learner_subscriptions)
-- Callers: trigger learner_subscriptions_link_pass_end
create or replace function private.on_subscription_link_pass_end()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  select t.school_id into v_school from public.learner_tracks as t where t.id = new.track_id;
  if v_school is not null then
    perform private.refresh_link_pass_end(v_school, new.user_id);
  end if;
  return null;
end;
$$;

-- When a link becomes active (the first payment enrols them after the pass
-- was made), it takes the pass's end at once.
--
-- Access:  trigger
-- Guard:   none (fires on school_student_links)
-- Callers: trigger school_student_links_pass_end
create or replace function private.on_link_active_pass_end()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    select private.track_pass_ends_at(t.id) into new.pass_ends_at
      from public.learner_tracks as t
     where t.user_id = new.user_id and t.school_id = new.school_id;
    new.pass_ends_at := coalesce(new.pass_ends_at, new.starts_at);
  end if;
  return new;
end;
$$;

revoke all on function private.past_after() from public;
revoke all on function private.link_is_current(public.student_link_status, timestamptz, timestamptz, timestamptz) from public;
revoke all on function private.refresh_link_pass_end(uuid, uuid) from public;
revoke all on function private.on_subscription_link_pass_end() from public;
revoke all on function private.on_link_active_pass_end() from public;
grant execute on function private.past_after() to service_role;
grant execute on function private.link_is_current(public.student_link_status, timestamptz, timestamptz, timestamptz) to service_role;
grant execute on function private.refresh_link_pass_end(uuid, uuid) to service_role;

comment on function private.link_is_current(public.student_link_status, timestamptz, timestamptz, timestamptz) is
  'Whether a school''s link is current: pending until 30 days after it lapsed, active until 30 days after its pass ended.';
comment on function private.refresh_link_pass_end(uuid, uuid) is
  'Sets a learner''s active link with a school to the latest end of their passes on its track.';
comment on function private.past_after() is
  'How long after its end a link still counts as current (30 days).';
comment on function private.on_subscription_link_pass_end() is
  'Trigger: a pass added or changed brings its school link''s pass_ends_at up to date.';
comment on function private.on_link_active_pass_end() is
  'Trigger: a link that becomes active takes its pass''s end.';
