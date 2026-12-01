-- ===================================================
-- FUNCTIONS: limits against spam and cost (the pen test, 2026-11-28)
-- ===================================================
-- Each new student invite is an email to any address and each checkout a
-- Paystack call, so they are capped per day or per hour. The days are
-- Nairobi's.

-- The start of the Nairobi day a moment falls in.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_add_student, private.start_pass_checkout
create or replace function private.nairobi_day_start(p_at timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select date_trunc('day', p_at at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi';
$$;

-- How long an invite stays open after it was last sent (owner, 2026-12-01:
-- "a few days"): a student's invite to join a school and an owner's or
-- admin's invite onto its team alike. Sending again renews it. Mirrored by
-- INVITE_DAYS in app/lib/school/invites.ts (parity test).
--
-- Access:  service_role
-- Guard:   none (a constant)
-- Callers: the invite tables' defaults, school_add_student,
--          school_add_admin, the resends, the hand-over
create or replace function private.invite_lifetime()
returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '7 days';
$$;

-- How many new students one school may invite in a Nairobi day.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.school_add_student, public.student_invite_daily_cap
create or replace function private.student_invite_daily_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 500;
$$;

-- How many checkouts one learner may start in an hour.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.start_pass_checkout
create or replace function private.checkout_hourly_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 10;
$$;

-- The numbers progress tracking runs on (owner, 2026-11-30), in one place;
-- `app/lib/progress/limits.ts` says the same to the app (a test keeps them
-- equal):
--   event_batch        events one call may send
--   event_batch_bytes  the largest batch, in bytes
--   event_hourly       events one learner may send in an hour
--   event_max_age      how old an event may be when it arrives (a pass's 60 days)
--   event_keep         how long raw events are kept (totals are kept for good)
--   day_seconds        the most practice counted in one day (8 hours)
--   ready_readiness    board readiness that counts as ready for the test
--   mock_pass_clean    tasks driven clean, of 5, that pass a mock test
--   inactive_days      days without practice before a learner is inactive
--   stuck_attempts     failed tries at the next driving task that mean stuck
--   stuck_days         active days on the same next level that mean stuck
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: progress functions (ingest, derive, reads)
create or replace function private.progress_limits()
returns table (
  event_batch integer,
  event_batch_bytes integer,
  event_hourly integer,
  event_max_age interval,
  event_keep interval,
  day_seconds integer,
  ready_readiness integer,
  mock_pass_clean integer,
  inactive_days integer,
  stuck_attempts integer,
  stuck_days integer
)
language sql
immutable
set search_path = ''
as $$
  select 200, 262144, 3000, interval '60 days', interval '180 days', 28800, 80, 4, 7, 3, 7;
$$;

revoke all on function private.nairobi_day_start(timestamptz) from public;
revoke all on function private.student_invite_daily_cap() from public;
revoke all on function private.checkout_hourly_cap() from public;
grant execute on function private.nairobi_day_start(timestamptz) to service_role;
grant execute on function private.student_invite_daily_cap() to service_role;
grant execute on function private.checkout_hourly_cap() to service_role;
revoke all on function private.progress_limits() from public;
grant execute on function private.progress_limits() to service_role;

comment on function private.nairobi_day_start(timestamptz) is
  'The start of the Africa/Nairobi day the moment falls in.';
comment on function private.student_invite_daily_cap() is
  'How many new students one school may invite in a Nairobi day (500).';
comment on function private.checkout_hourly_cap() is
  'How many pass checkouts one learner may start in an hour (10).';
comment on function private.progress_limits() is
  'The numbers progress tracking runs on: event caps, retention, the day cap, ready, mock pass, inactive and stuck.';

revoke all on function private.invite_lifetime() from public;
grant execute on function private.invite_lifetime() to service_role;
comment on function private.invite_lifetime() is
  'How long an invite (a student''s or a team member''s) stays open after it was last sent: 7 days.';
