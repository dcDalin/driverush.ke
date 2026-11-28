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

revoke all on function private.nairobi_day_start(timestamptz) from public;
revoke all on function private.student_invite_daily_cap() from public;
revoke all on function private.checkout_hourly_cap() from public;
grant execute on function private.nairobi_day_start(timestamptz) to service_role;
grant execute on function private.student_invite_daily_cap() to service_role;
grant execute on function private.checkout_hourly_cap() to service_role;

comment on function private.nairobi_day_start(timestamptz) is
  'The start of the Africa/Nairobi day the moment falls in.';
comment on function private.student_invite_daily_cap() is
  'How many new students one school may invite in a Nairobi day (500).';
comment on function private.checkout_hourly_cap() is
  'How many pass checkouts one learner may start in an hour (10).';
