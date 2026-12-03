-- ===================================================
-- FUNCTIONS: the leaderboards (owner, 2026-12-03)
-- ===================================================
-- Three boards: everyone, one driving school's current students, and
-- theory; each this week (from Monday, Nairobi) or all time. A row is a
-- rank, a name as the leaderboards show it ("Mark K."), the learner's
-- school and their points: never an id, an email or a full name.
-- Listed: learners with an account, points above zero, and their switch on
-- (profiles.leaderboard_visible). Never DriveRush staff, never a guest.
-- Anyone may look at the everyone and theory boards, guests included; a
-- school's board is for its owner and admins, its current students and
-- DriveRush staff. Schools are never ranked against each other.
-- The guide: docs/leaderboards.md.

-- Whether the caller may look at a school's board: DriveRush staff, the
-- school's owner or an admin, or one of its current students.
--
-- Access:  service_role
-- Guard:   none (answers for the caller; called by owner-rights functions)
-- Callers: private.leaderboard, private.my_leaderboard_rank
create or replace function private.can_read_school_board(p_school_id uuid, p_now timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and (
    private.is_staff()
    or private.is_school_member(p_school_id)
    or exists (select 1 from public.school_student_links as l
                where l.school_id = p_school_id and l.user_id = auth.uid() and l.status = 'active'
                  and private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now))
  );
$$;

-- Everyone on one board, ranked (ties share a rank, the next skips:
-- 1, 2, 2, 4). p_board is 'board', 'theory' or 'all' (both); p_period
-- 'week' (gained this week) or 'all'. With a school, only its current
-- students. The rule of who is listed is above. Ids stay inside the
-- owner-rights functions that call it.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; returns user ids)
-- Callers: private.leaderboard, private.my_leaderboard_rank, tests
create or replace function private.leaderboard_entries(
  p_board text, p_period text, p_school_id uuid default null, p_now timestamptz default now()
)
returns table (user_id uuid, rank integer, points integer, display_name text, changed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with scores as (
    select p.user_id,
           case p_board when 'board' then p.board_points when 'theory' then p.theory_points
                        else p.total_points end as points,
           p.changed_at
      from public.learner_points as p
     where p_period = 'all'
    union all
    select w.user_id,
           case p_board when 'board' then w.board_gain when 'theory' then w.theory_gain
                        else w.total_gain end,
           w.changed_at
      from public.learner_points_week as w
     where p_period = 'week' and w.week_start = private.points_week(p_now)
  ),
  listed as (
    select s.user_id, s.points, s.changed_at, pr.display_name, pr.full_name
      from scores as s
      join public.profiles as pr on pr.id = s.user_id and pr.leaderboard_visible
     where s.points > 0
       and not exists (select 1 from public.user_roles as r
                        where r.user_id = s.user_id
                          and r.role in ('driverush_su', 'driverush_admin'))
       and (p_school_id is null
            or exists (select 1 from public.school_student_links as l
                        where l.user_id = s.user_id and l.school_id = p_school_id and l.status = 'active'
                          and private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now)))
  )
  select l.user_id,
         (rank() over (order by l.points desc))::integer,
         l.points,
         coalesce(l.display_name, private.short_name(l.full_name), 'Learner'),
         l.changed_at
    from listed as l;
$$;

-- The learner's school as the leaderboards show it: the school of their
-- latest current enrolment (an active link, its pass running or ended less
-- than 30 days ago), or the one asked about. Null when none.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.leaderboard, private.my_leaderboard_schools
create or replace function private.leaderboard_school(
  p_user uuid, p_school_id uuid default null, p_now timestamptz default now()
)
returns table (school_id uuid, school_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name
    from public.school_student_links as l
    join public.schools as s on s.id = l.school_id and s.status = 'active'
   where l.user_id = p_user and l.status = 'active'
     and (p_school_id is null or l.school_id = p_school_id)
     and private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now)
   order by l.starts_at desc, s.id
   limit 1;
$$;

-- One board's top: rank, name, school, points, and whether the row is the
-- caller's. Guests may look at the everyone and theory boards.
--
-- Access:  anon (anyone; a school's board only its people)
-- Guard:   public (no ids; a school's board private.can_read_school_board)
-- Callers: /leaderboard, the school overview's top of the class, /api/leaderboard
create or replace function private.leaderboard(
  p_board text, p_period text, p_school_id uuid default null, p_limit integer default 50
)
returns table (rank integer, display_name text, school_name text, points integer, is_me boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_board is null or p_board not in ('board', 'theory', 'all')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  if p_school_id is not null and not private.can_read_school_board(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    with top as (
      select e.user_id, e.rank, e.display_name, e.points, e.changed_at
        from private.leaderboard_entries(p_board, p_period, p_school_id) as e
       order by e.rank, e.changed_at, e.display_name, e.user_id
       limit least(greatest(coalesce(p_limit, 50), 1), 100)
    )
    select t.rank, t.display_name,
           (select x.school_name from private.leaderboard_school(t.user_id, p_school_id) as x),
           t.points, coalesce(t.user_id = auth.uid(), false)
      from top as t
     order by t.rank, t.changed_at, t.display_name, t.user_id;
end;
$$;

-- Access:  anon (anyone; a school's board only its people)
-- Guard:   public (the private body checks a school's board)
-- Callers: /leaderboard, the school overview, /api/leaderboard
create or replace function public.leaderboard(
  p_board text, p_period text, p_school_id uuid default null, p_limit integer default 50
)
returns table (rank integer, display_name text, school_name text, points integer, is_me boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.leaderboard(p_board, p_period, p_school_id, p_limit);
$$;

-- Where the signed-in learner stands on one board: their rank (null when
-- not listed: hidden, no points yet, or staff), their points, how many
-- points behind the next rank up they are and that rank, and how many are
-- listed. Always one row.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid(); a school's board private.can_read_school_board)
-- Callers: /leaderboard, /api/me/leaderboard-rank (the end card)
create or replace function private.my_leaderboard_rank(
  p_board text, p_period text, p_school_id uuid default null
)
returns table (rank integer, points integer, points_to_next integer, next_rank integer,
               listed boolean, entrants integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_rank integer;
  v_points integer;
  v_next_points integer;
  v_next_rank integer;
  v_entrants integer;
begin
  if v_user is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_board is null or p_board not in ('board', 'theory', 'all')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  if p_school_id is not null and not private.can_read_school_board(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with e as materialized (
    select x.user_id, x.rank, x.points
      from private.leaderboard_entries(p_board, p_period, p_school_id) as x
  ),
  me as (select e.rank, e.points from e where e.user_id = v_user),
  nxt as (
    select min(e.points) as points from e where e.points > (select me.points from me)
  )
  select (select count(*)::integer from e), (select me.rank from me), (select me.points from me),
         (select nxt.points from nxt),
         (select min(e.rank) from e where e.points = (select nxt.points from nxt))
    into v_entrants, v_rank, v_points, v_next_points, v_next_rank;

  if v_rank is null then
    -- Not listed: their own points all the same.
    if p_period = 'all' then
      select case p_board when 'board' then p.board_points when 'theory' then p.theory_points
                          else p.total_points end
        into v_points from public.learner_points as p where p.user_id = v_user;
    else
      select case p_board when 'board' then w.board_gain when 'theory' then w.theory_gain
                          else w.total_gain end
        into v_points from public.learner_points_week as w
       where w.user_id = v_user and w.week_start = private.points_week(now());
    end if;
    return query select null::integer, coalesce(v_points, 0), null::integer, null::integer, false, v_entrants;
    return;
  end if;

  return query select v_rank, v_points, v_next_points - v_points, v_next_rank, true, v_entrants;
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid())
-- Callers: /leaderboard, /api/me/leaderboard-rank
create or replace function public.my_leaderboard_rank(
  p_board text, p_period text, p_school_id uuid default null
)
returns table (rank integer, points integer, points_to_next integer, next_rank integer,
               listed boolean, entrants integer)
language sql
security invoker
set search_path = ''
as $$
  select * from private.my_leaderboard_rank(p_board, p_period, p_school_id);
$$;

-- The school whose board the signed-in learner is on ("My school"): their
-- latest current enrolment. None when they have none.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid())
-- Callers: /leaderboard
create or replace function private.my_leaderboard_school()
returns table (school_id uuid, school_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select * from private.leaderboard_school(auth.uid());
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid())
-- Callers: /leaderboard
create or replace function public.my_leaderboard_school()
returns table (school_id uuid, school_name text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_leaderboard_school();
$$;

-- The signed-in learner's leaderboard settings: the name they wrote (null
-- when they use the default), the name shown, and their switch.
--
-- Access:  authenticated (the learner)
-- Guard:   self (answers for auth.uid())
-- Callers: /account/settings
create or replace function private.my_leaderboard_settings()
returns table (display_name text, default_name text, shown_name text, leaderboard_visible boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select p.display_name, private.short_name(p.full_name),
           coalesce(p.display_name, private.short_name(p.full_name), 'Learner'),
           p.leaderboard_visible
      from public.profiles as p
     where p.id = auth.uid();
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body answers for auth.uid())
-- Callers: /account/settings
create or replace function public.my_leaderboard_settings()
returns table (display_name text, default_name text, shown_name text, leaderboard_visible boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_leaderboard_settings();
$$;

-- Changes the signed-in learner's leaderboard name and switch. A null
-- argument leaves that one as it is; an empty name goes back to the
-- default ("Mark K."). A name is trimmed, its spaces made single, then
-- must pass private.valid_display_name (`invalid_display_name`).
--
-- Access:  authenticated (the learner)
-- Guard:   self (changes auth.uid()'s own profile only)
-- Callers: /account/settings
create or replace function private.set_my_leaderboard_settings(
  p_display_name text default null, p_visible boolean default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(p_display_name, '\s+', ' ', 'g'));
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_display_name is not null and v_name <> '' and not private.valid_display_name(v_name) then
    raise exception 'invalid_display_name' using errcode = 'P0001';
  end if;
  update public.profiles
     set display_name = case when p_display_name is null then display_name else nullif(v_name, '') end,
         leaderboard_visible = coalesce(p_visible, leaderboard_visible)
   where id = auth.uid();
end;
$$;

-- Access:  authenticated (the learner)
-- Guard:   self (the private body changes auth.uid()'s own profile only)
-- Callers: /account/settings
create or replace function public.set_my_leaderboard_settings(
  p_display_name text default null, p_visible boolean default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_my_leaderboard_settings(p_display_name, p_visible);
$$;

revoke all on function private.can_read_school_board(uuid, timestamptz) from public;
revoke all on function private.leaderboard_entries(text, text, uuid, timestamptz) from public;
revoke all on function private.leaderboard_school(uuid, uuid, timestamptz) from public;
revoke all on function private.leaderboard(text, text, uuid, integer) from public;
revoke all on function public.leaderboard(text, text, uuid, integer) from public;
revoke all on function private.my_leaderboard_rank(text, text, uuid) from public;
revoke all on function public.my_leaderboard_rank(text, text, uuid) from public;
revoke all on function private.my_leaderboard_school() from public;
revoke all on function public.my_leaderboard_school() from public;
revoke all on function private.my_leaderboard_settings() from public;
revoke all on function public.my_leaderboard_settings() from public;
revoke all on function private.set_my_leaderboard_settings(text, boolean) from public;
revoke all on function public.set_my_leaderboard_settings(text, boolean) from public;
grant execute on function private.can_read_school_board(uuid, timestamptz) to service_role;
grant execute on function private.leaderboard_entries(text, text, uuid, timestamptz) to service_role;
grant execute on function private.leaderboard_school(uuid, uuid, timestamptz) to service_role;
grant execute on function private.leaderboard(text, text, uuid, integer) to service_role;
grant execute on function public.leaderboard(text, text, uuid, integer) to service_role;
grant execute on function private.my_leaderboard_rank(text, text, uuid) to service_role;
grant execute on function public.my_leaderboard_rank(text, text, uuid) to service_role;
grant execute on function private.my_leaderboard_school() to service_role;
grant execute on function public.my_leaderboard_school() to service_role;
grant execute on function private.my_leaderboard_settings() to service_role;
grant execute on function public.my_leaderboard_settings() to service_role;
grant execute on function private.set_my_leaderboard_settings(text, boolean) to service_role;
grant execute on function public.set_my_leaderboard_settings(text, boolean) to service_role;

comment on function private.can_read_school_board(uuid, timestamptz) is
  'Whether the caller may look at a school''s leaderboard: staff, its owner or admins, its current students.';
comment on function private.leaderboard_entries(text, text, uuid, timestamptz) is
  'Everyone listed on one leaderboard, ranked (user ids: owner-rights callers only).';
comment on function private.leaderboard_school(uuid, uuid, timestamptz) is
  'A learner''s school as the leaderboards show it: their latest current enrolment.';
comment on function private.leaderboard(text, text, uuid, integer) is
  'One leaderboard''s top: rank, name, school, points, and whether it is the caller (no ids).';
comment on function public.leaderboard(text, text, uuid, integer) is
  'One leaderboard''s top: rank, name, school, points, and whether it is the caller (no ids).';
comment on function private.my_leaderboard_rank(text, text, uuid) is
  'Where the signed-in learner stands on one leaderboard: rank, points, points behind the next rank.';
comment on function public.my_leaderboard_rank(text, text, uuid) is
  'Where the signed-in learner stands on one leaderboard: rank, points, points behind the next rank.';
comment on function private.my_leaderboard_school() is
  'The school whose leaderboard the signed-in learner is on: their latest current enrolment.';
comment on function public.my_leaderboard_school() is
  'The school whose leaderboard the signed-in learner is on: their latest current enrolment.';
comment on function private.my_leaderboard_settings() is
  'The signed-in learner''s leaderboard name (written and shown) and switch.';
comment on function public.my_leaderboard_settings() is
  'The signed-in learner''s leaderboard name (written and shown) and switch.';
comment on function private.set_my_leaderboard_settings(text, boolean) is
  'Changes the signed-in learner''s leaderboard name and switch (an empty name goes back to the default).';
comment on function public.set_my_leaderboard_settings(text, boolean) is
  'Changes the signed-in learner''s leaderboard name and switch (an empty name goes back to the default).';
