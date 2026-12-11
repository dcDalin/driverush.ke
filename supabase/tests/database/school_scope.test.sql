-- ===================================================
-- pgTAP: who may do what with a school's students (owner, 2026-11-30)
-- ===================================================
-- An admin is assigned to a branch, but runs every branch of their school:
-- they read every student and add, move, release, withdraw or email again
-- in any branch. Never in another school, even someone who works for both,
-- and never while the school is not active. DriveRush staff read, but never
-- change a school's students. Learners read none of it.
--
-- One table of cases: (who, what, expected sqlstate). Each change runs on a
-- student made for that case alone, so cases never lean on each other.
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
-- Both schools take payments, so they may add students (owner, 2026-12-11).
select tests.make_paying(pg_temp.w('school_a')::uuid);
select tests.make_paying(pg_temp.w('school_b')::uuid);

-- A waiting invite in this branch, sent an hour ago (so it may be sent again).
create function pg_temp.pending(p_branch text) returns uuid language plpgsql as $$
declare
  v uuid;
begin
  insert into public.school_student_links (school_id, branch_id, email, last_sent_at)
  select b.school_id, b.id, 'scope-' || gen_random_uuid() || '@x.test', now() - interval '1 hour'
    from public.school_branches as b where b.id = pg_temp.w(p_branch)::uuid
  returning id into v;
  return v;
end;
$$;

-- An enrolled student in this branch.
create function pg_temp.enrolled(p_branch text) returns uuid language plpgsql as $$
declare
  v_user uuid := tests.make_persona('scope-learner');
  v uuid;
begin
  insert into public.school_student_links (school_id, branch_id, email, user_id)
  select b.school_id, b.id, u.email, u.id
    from public.school_branches as b, auth.users as u
   where b.id = pg_temp.w(p_branch)::uuid and u.id = v_user
  returning id into v;
  perform private.activate_link(v, v_user);
  return v;
end;
$$;

-- The statement for one case, made fresh (a new student for every change).
create function pg_temp.sql_for(p_op text) returns text language plpgsql as $$
begin
  return case p_op
    when 'add to A1' then format('select public.school_add_student(%L, %L)', pg_temp.w('a1'), 'add-' || gen_random_uuid() || '@x.test')
    when 'add to A2' then format('select public.school_add_student(%L, %L)', pg_temp.w('a2'), 'add-' || gen_random_uuid() || '@x.test')
    when 'add many to A2' then format('select count(*) from public.school_add_students(%L, array[%L, %L])', pg_temp.w('a2'),
                                      'many-' || gen_random_uuid() || '@x.test', 'many-' || gen_random_uuid() || '@x.test')
    when 'email again in A2' then format('select * from public.school_resend_student_invite(%L)', pg_temp.pending('a2'))
    when 'withdraw in A2' then format('select public.school_cancel_student_invite(%L)', pg_temp.pending('a2'))
    when 'move A2 to A1' then format('select public.school_move_student_branch(%L, %L)', pg_temp.enrolled('a2'), pg_temp.w('a1'))
    when 'release in A2' then format('select public.school_release_student(%L)', pg_temp.enrolled('a2'))
    when 'read the roster' then format('select count(*) from public.school_roster(%L)', pg_temp.w('school_a'))
    when 'open an A2 student' then format('select public.school_student_detail(%L, %L)', pg_temp.w('school_a'), pg_temp.w('link_a2'))
    when 'read the class' then format('select public.school_class_overview(%L)', pg_temp.w('school_a'))
    when 'read the earnings' then format('select count(*) from public.school_earnings(%L)', pg_temp.w('school_a'))
    when 'read the progress list' then format('select count(*) from public.school_student_progress(%L)', pg_temp.w('school_a'))
    when 'read the team' then format('select count(*) from public.school_members_list(%L)', pg_temp.w('school_a'))
  end;
end;
$$;

create temp table cases (who text, op text, expected text, why text);
insert into cases values
  -- The owner: everything.
  ('owner_a', 'add to A2', 'ok', 'the owner adds to any branch'),
  ('owner_a', 'release in A2', 'ok', 'the owner releases in any branch'),
  -- An admin of A1: every branch of school A, theirs and others.
  ('admin_a1', 'add to A1', 'ok', 'an admin adds to their own branch'),
  ('admin_a1', 'add to A2', 'ok', 'an admin adds to another branch of their school'),
  ('admin_a1', 'add many to A2', 'ok', 'an admin adds a class to another branch'),
  ('admin_a1', 'email again in A2', 'ok', 'an admin emails again in another branch'),
  ('admin_a1', 'withdraw in A2', 'ok', 'an admin withdraws an invite in another branch'),
  ('admin_a1', 'move A2 to A1', 'ok', 'an admin moves a student between branches'),
  ('admin_a1', 'release in A2', 'ok', 'an admin releases a student of another branch'),
  ('admin_a1', 'read the roster', 'ok', 'an admin reads the roster'),
  ('admin_a1', 'open an A2 student', 'ok', 'an admin opens a student of another branch'),
  ('admin_a1', 'read the class', 'ok', 'an admin reads the class'),
  ('admin_a1', 'read the earnings', 'ok', 'an admin reads every branch''s earnings'),
  ('admin_a1', 'read the progress list', 'ok', 'an admin reads the progress list'),
  ('admin_a1', 'read the team', 'ok', 'an admin reads the team'),
  -- Someone who is an admin of A and of B: school A as itself.
  ('admin_ab', 'add to A2', 'ok', 'an admin of two schools adds in either'),
  ('admin_ab', 'release in A2', 'ok', 'an admin of two schools releases in either'),
  -- School B's people: nothing of school A.
  ('admin_b1', 'add to A1', '42501', 'another school''s admin cannot add'),
  ('admin_b1', 'add many to A2', '42501', 'another school''s admin cannot add a class'),
  ('admin_b1', 'email again in A2', '42501', 'another school''s admin cannot email again'),
  ('admin_b1', 'withdraw in A2', '42501', 'another school''s admin cannot withdraw'),
  ('admin_b1', 'move A2 to A1', '42501', 'another school''s admin cannot move'),
  ('admin_b1', 'release in A2', '42501', 'another school''s admin cannot release'),
  ('admin_b1', 'read the roster', '42501', 'another school''s admin cannot read the roster'),
  ('admin_b1', 'open an A2 student', '42501', 'another school''s admin cannot open a student'),
  ('admin_b1', 'read the class', '42501', 'another school''s admin cannot read the class'),
  ('admin_b1', 'read the earnings', '42501', 'another school''s admin cannot read the earnings'),
  ('admin_b1', 'read the progress list', '42501', 'another school''s admin cannot read the progress list'),
  ('admin_b1', 'read the team', '42501', 'another school''s admin cannot read the team'),
  ('owner_b', 'add to A1', '42501', 'another school''s owner cannot add'),
  ('owner_b', 'release in A2', '42501', 'another school''s owner cannot release'),
  -- DriveRush staff: read, never change a school's students.
  ('staff', 'add to A1', '42501', 'staff never add a school''s students'),
  ('staff', 'release in A2', '42501', 'staff never release a school''s students'),
  ('staff', 'move A2 to A1', '42501', 'staff never move a school''s students'),
  ('staff', 'read the roster', 'ok', 'staff read the roster'),
  ('staff', 'open an A2 student', 'ok', 'staff open a student'),
  -- A learner of the school: none of it.
  ('learner_a1', 'add to A1', '42501', 'a learner cannot add students'),
  ('learner_a1', 'release in A2', '42501', 'a learner cannot release students'),
  ('learner_a1', 'read the roster', '42501', 'a learner cannot read the roster'),
  ('learner_a1', 'open an A2 student', '42501', 'a learner cannot open another student'),
  ('learner_a1', 'read the earnings', '42501', 'a learner cannot read the earnings');

select plan((select count(*)::int from cases) + 6);

select is(tests.sqlstate_as(pg_temp.w(c.who), pg_temp.sql_for(c.op)), c.expected, c.why)
  from cases as c;

-- ── A school that is not active changes nothing (its people still read) ──
update public.schools set status = 'suspended' where id = pg_temp.w('school_a')::uuid;
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), pg_temp.sql_for('add to A2')), '42501',
  'a suspended school''s admin adds no one');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), pg_temp.sql_for('release in A2')), '42501',
  'a suspended school''s owner releases no one');
select is(tests.sqlstate_as(pg_temp.w('admin_a1'), pg_temp.sql_for('read the roster')), 'ok',
  'a suspended school''s admin still reads the roster');
update public.schools set status = 'active' where id = pg_temp.w('school_a')::uuid;

-- ── A two-school admin never mixes the schools ──────────────────────────
select is(tests.sqlstate_as(pg_temp.w('admin_ab'),
  format('select public.school_move_student_branch(%L, %L)', pg_temp.enrolled('a2'), pg_temp.w('b1'))), 'P0001',
  'an admin of two schools cannot move a student into their other school');
select is(tests.sqlstate_as(pg_temp.w('admin_ab'),
  format('select public.school_student_detail(%L, %L)', pg_temp.w('school_a'), pg_temp.w('link_b'))), 'P0002',
  'nor open school B''s student through school A');
select is(tests.value_as(pg_temp.w('admin_ab'),
  format('select count(*) from public.school_roster(%L) where link_id = %L', pg_temp.w('school_a'), pg_temp.w('link_b'))), '0',
  'school A''s roster never lists school B''s student');

select * from finish();
rollback;
