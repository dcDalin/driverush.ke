-- ===================================================
-- FUNCTIONS: the leaderboards (owner, 2026-12-03)
-- ===================================================
-- Boards of points: the board course, theory and both; and practice
-- (owner, 2026-12-13): minutes on the sign trainers and the theory drill,
-- its own scale. Each for everyone or one driving school's current
-- students, this week (from Monday, Nairobi) or all time. A row is a
-- rank, the learner's username (owner, 2026-12-04; masked "m****" when
-- their profile is private), their school and their points: never an id
-- or an email. Listed: every onboarded learner with points above zero.
-- Never DriveRush staff. Signed-in people only (accounts are required);
-- a school's board is for its owner and admins, its current students and
-- DriveRush staff, and its owner, admins and staff see every name in full.
-- Schools are never ranked against each other.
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

-- Everyone listed on every board, one branch per board and period: points
-- above zero, onboarded, never DriveRush staff. Callers filter by board and
-- period (and the week), so the planner keeps one branch and reads it off
-- its points index (learner_points_*_idx, learner_points_week_*_idx) in
-- points order: the top is a limit, a rank a count above a score, and
-- nobody is ever ranked against everyone (owner, 2026-12-06: the boards must
-- not grow with the number of learners). A school's board adds its own
-- filter (its current students).
--
-- Access:  service_role (read inside the owner-rights functions below)
-- Callers: private.leaderboard, private.leaderboard_standing
create or replace view private.leaderboard_scores as
  select s.board, s.period, s.week_start, s.user_id, s.points, s.changed_at
    from (
      select 'board'::text as board, 'all'::text as period, null::date as week_start,
             p.user_id, p.board_points as points, p.changed_at
        from public.learner_points as p where p.board_points > 0
      union all
      select 'theory', 'all', null, p.user_id, p.theory_points, p.changed_at
        from public.learner_points as p where p.theory_points > 0
      union all
      select 'all', 'all', null, p.user_id, p.total_points, p.changed_at
        from public.learner_points as p where p.total_points > 0
      union all
      select 'practice', 'all', null, p.user_id, p.practice_points, p.changed_at
        from public.learner_points as p where p.practice_points > 0
      union all
      select 'board', 'week', w.week_start, w.user_id, w.board_gain, w.changed_at
        from public.learner_points_week as w where w.board_gain > 0
      union all
      select 'theory', 'week', w.week_start, w.user_id, w.theory_gain, w.changed_at
        from public.learner_points_week as w where w.theory_gain > 0
      union all
      select 'all', 'week', w.week_start, w.user_id, w.total_gain, w.changed_at
        from public.learner_points_week as w where w.total_gain > 0
      union all
      select 'practice', 'week', w.week_start, w.user_id, w.practice_gain, w.changed_at
        from public.learner_points_week as w where w.practice_gain > 0
    ) as s
   where exists (select 1 from public.profiles as pr
                  where pr.id = s.user_id and pr.onboarded_at is not null)
     and not exists (select 1 from public.user_roles as r
                      where r.user_id = s.user_id
                        and r.role in ('driverush_su', 'driverush_admin'));

revoke all on private.leaderboard_scores from public, anon, authenticated;
grant select on private.leaderboard_scores to service_role;

comment on view private.leaderboard_scores is
  'Everyone listed on every leaderboard (board, theory, both, practice minutes; all time or a week), read off the points indexes.';

-- Whether a learner is on a school's board: one of its current students
-- (an active link, its pass running or ended less than 30 days ago).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.leaderboard, private.leaderboard_standing
create or replace function private.on_school_board(p_user uuid, p_school_id uuid, p_now timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.school_student_links as l
                  where l.user_id = p_user and l.school_id = p_school_id and l.status = 'active'
                    and private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now));
$$;

-- Where one learner stands on one board: whether they are listed, their
-- points, how many listed learners have more (their rank is one more), the
-- next score up and its rank, and how many are listed. Counts read the
-- points index from the top; nothing is sorted.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; answers for any learner, no ids out)
-- Callers: private.my_leaderboard_rank, private.profile_by_username
create or replace function private.leaderboard_standing(
  p_user uuid, p_board text, p_period text, p_school_id uuid default null, p_now timestamptz default now()
)
returns table (listed boolean, points integer, rank integer, next_points integer, next_rank integer,
               entrants integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_week date := private.points_week(p_now);
  v_points integer;
  v_above integer;
  v_next integer;
  v_next_above integer;
  v_entrants integer;
begin
  if p_board is null or p_board not in ('board', 'theory', 'all', 'practice')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  select s.points into v_points
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and s.user_id = p_user
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  select count(*)::integer into v_entrants
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  if v_points is null then
    return query select false, null::integer, null::integer, null::integer, null::integer, v_entrants;
    return;
  end if;
  select count(*)::integer, min(s.points) into v_above, v_next
    from private.leaderboard_scores as s
   where s.board = p_board and s.period = p_period
     and (p_period = 'all' or s.week_start = v_week)
     and s.points > v_points
     and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  if v_next is not null then
    select count(*)::integer into v_next_above
      from private.leaderboard_scores as s
     where s.board = p_board and s.period = p_period
       and (p_period = 'all' or s.week_start = v_week)
       and s.points > v_next
       and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, p_now));
  end if;
  return query select true, v_points, v_above + 1, v_next, v_next_above + 1, v_entrants;
end;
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

-- One board's top: rank, username, school, points, and whether the row is
-- the caller's. A private learner's username is masked ("m****",
-- `masked`) unless the row is the caller's own or the caller may see
-- everyone on it: DriveRush staff, or the school's owner and admins on its
-- own board (they also get each full name; everyone else gets null).
--
-- Access:  authenticated (a school's board only its people)
-- Guard:   signed in (no ids; a school's board private.can_read_school_board)
-- Callers: /leaderboard, the school overview's top of the class, /api/leaderboard
create or replace function private.leaderboard(
  p_board text, p_period text, p_school_id uuid default null, p_limit integer default 50
)
returns table (rank integer, username text, masked boolean, is_private boolean, full_name text,
               school_name text, points integer, is_me boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sees_all boolean;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_board is null or p_board not in ('board', 'theory', 'all', 'practice')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  if p_school_id is not null and not private.can_read_school_board(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_sees_all := private.is_staff()
    or (p_school_id is not null and private.is_school_member(p_school_id));
  -- The top in points order straight off the index; ranked among
  -- themselves, which is their rank on the whole board, since everyone with
  -- more points comes before them (ties share a rank: 1, 2, 2, 4).
  return query
    with top as (
      select s.user_id, s.points, s.changed_at
        from private.leaderboard_scores as s
       where s.board = p_board and s.period = p_period
         and (p_period = 'all' or s.week_start = private.points_week(now()))
         and (p_school_id is null or private.on_school_board(s.user_id, p_school_id, now()))
       order by s.points desc, s.changed_at, s.user_id
       limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ),
    ranked as (
      select t.user_id, t.points, t.changed_at,
             (rank() over (order by t.points desc))::integer as rank,
             pr.username::text as username, pr.is_private, pr.full_name,
             (pr.is_private and t.user_id <> auth.uid() and not v_sees_all) as masked
        from top as t
        join public.profiles as pr on pr.id = t.user_id
    )
    select r.rank,
           case when r.masked then private.mask_username(r.username) else r.username end,
           r.masked, r.is_private,
           case when v_sees_all then r.full_name end,
           (select x.school_name from private.leaderboard_school(r.user_id, p_school_id) as x),
           r.points, r.user_id = auth.uid()
      from ranked as r
     order by r.rank, r.changed_at, r.user_id;
end;
$$;

-- Access:  authenticated (a school's board only its people)
-- Guard:   signed in (the private body checks, and masks private learners)
-- Callers: /leaderboard, the school overview, /api/leaderboard
create or replace function public.leaderboard(
  p_board text, p_period text, p_school_id uuid default null, p_limit integer default 50
)
returns table (rank integer, username text, masked boolean, is_private boolean, full_name text,
               school_name text, points integer, is_me boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.leaderboard(p_board, p_period, p_school_id, p_limit);
$$;

-- Where the signed-in learner stands on one board: their rank (null when
-- not listed: no points yet, or staff), their points, how many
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
  if p_board is null or p_board not in ('board', 'theory', 'all', 'practice')
     or p_period is null or p_period not in ('week', 'all') then
    raise exception 'bad_board' using errcode = 'P0001';
  end if;
  if p_school_id is not null and not private.can_read_school_board(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select st.rank, st.points, st.next_points, st.next_rank, st.entrants
    into v_rank, v_points, v_next_points, v_next_rank, v_entrants
    from private.leaderboard_standing(v_user, p_board, p_period, p_school_id) as st;

  if v_rank is null then
    -- Not listed: their own points all the same.
    if p_period = 'all' then
      select case p_board when 'board' then p.board_points when 'theory' then p.theory_points
                          when 'practice' then p.practice_points else p.total_points end
        into v_points from public.learner_points as p where p.user_id = v_user;
    else
      select case p_board when 'board' then w.board_gain when 'theory' then w.theory_gain
                          when 'practice' then w.practice_gain else w.total_gain end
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

revoke all on function private.can_read_school_board(uuid, timestamptz) from public;
revoke all on function private.on_school_board(uuid, uuid, timestamptz) from public;
revoke all on function private.leaderboard_standing(uuid, text, text, uuid, timestamptz) from public;
revoke all on function private.leaderboard_school(uuid, uuid, timestamptz) from public;
revoke all on function private.leaderboard(text, text, uuid, integer) from public;
revoke all on function public.leaderboard(text, text, uuid, integer) from public;
revoke all on function private.my_leaderboard_rank(text, text, uuid) from public;
revoke all on function public.my_leaderboard_rank(text, text, uuid) from public;
revoke all on function private.my_leaderboard_school() from public;
revoke all on function public.my_leaderboard_school() from public;
grant execute on function private.can_read_school_board(uuid, timestamptz) to service_role;
grant execute on function private.on_school_board(uuid, uuid, timestamptz) to service_role;
grant execute on function private.leaderboard_standing(uuid, text, text, uuid, timestamptz) to service_role;
grant execute on function private.leaderboard_school(uuid, uuid, timestamptz) to service_role;
grant execute on function private.leaderboard(text, text, uuid, integer) to service_role;
grant execute on function public.leaderboard(text, text, uuid, integer) to service_role;
grant execute on function private.my_leaderboard_rank(text, text, uuid) to service_role;
grant execute on function public.my_leaderboard_rank(text, text, uuid) to service_role;
grant execute on function private.my_leaderboard_school() to service_role;
grant execute on function public.my_leaderboard_school() to service_role;

comment on function private.can_read_school_board(uuid, timestamptz) is
  'Whether the caller may look at a school''s leaderboard: staff, its owner or admins, its current students.';
comment on function private.on_school_board(uuid, uuid, timestamptz) is
  'Whether a learner is on a school''s leaderboard: one of its current students.';
comment on function private.leaderboard_standing(uuid, text, text, uuid, timestamptz) is
  'Where one learner stands on one leaderboard: listed, points, rank, the next score up, how many listed.';
comment on function private.leaderboard_school(uuid, uuid, timestamptz) is
  'A learner''s school as the leaderboards show it: their latest current enrolment.';
comment on function private.leaderboard(text, text, uuid, integer) is
  'One leaderboard''s top: rank, username (masked when private), school, points, whether it is the caller (no ids).';
comment on function public.leaderboard(text, text, uuid, integer) is
  'One leaderboard''s top: rank, username (masked when private), school, points, whether it is the caller (no ids).';
comment on function private.my_leaderboard_rank(text, text, uuid) is
  'Where the signed-in learner stands on one leaderboard: rank, points, points behind the next rank.';
comment on function public.my_leaderboard_rank(text, text, uuid) is
  'Where the signed-in learner stands on one leaderboard: rank, points, points behind the next rank.';
comment on function private.my_leaderboard_school() is
  'The school whose leaderboard the signed-in learner is on: their latest current enrolment.';
comment on function public.my_leaderboard_school() is
  'The school whose leaderboard the signed-in learner is on: their latest current enrolment.';
