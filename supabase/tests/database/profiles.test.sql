-- ===================================================
-- pgTAP: profiles, usernames and private accounts (owner, 2026-12-04)
-- ===================================================
-- Accounts are required. Right after sign-up a person picks a name, a
-- username and public or private (complete_onboarding, once); settings
-- change them (update_my_profile). A username is 3 to 20 of a-z, 0-9 and _
-- with a letter, not reserved, and one per person whatever its case. A
-- profile page (profile_by_username) is in full when public; when private
-- it is a lock and a masked username, except to the person, DriveRush
-- staff and the owner and admins of a school they are a current student of.
-- No client writes a profile directly.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(49);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

-- Two new accounts, before onboarding.
create temp table p (k text primary key, id uuid);
insert into p values
  ('new', tests.make_persona('new', null, true, 'new@profiles.test', false)),
  ('other', tests.make_persona('other', null, true, 'other@profiles.test', false));
create function pg_temp.p(k text) returns uuid language sql as $$ select id from p where p.k = $1 $$;
-- The message a statement raises as that caller (rolled back), or 'ok'.
create function pg_temp.error_as(p_who text, p_sql text) returns text language plpgsql as $$
begin
  begin
    perform tests.become(p_who);
    execute p_sql;
    raise exception using errcode = 'P9999';
  exception when others then
    if sqlstate = 'P9999' then return 'ok'; end if;
    return sqlerrm;
  end;
end;
$$;
create function pg_temp.prof(k text) returns public.profiles language sql as $$
  select * from public.profiles where id = pg_temp.p(k)
$$;

-- ── The username rule (the app's examples, app/lib/profile/username.test.ts) ──
select is(
  (select string_agg(coalesce(private.username_problem(x), 'ok'), ',' order by n)
     from unnest(array['mark_k', 'wanjiku2', 'abc', 'a_b', repeat('a', 20),
                       'ab', repeat('a', 21), 'Mark', 'mark-k', 'mark k', '1234', '___', 'm@rk', '',
                       'theory', 'admin', 'driverush', 'leaderboard']) with ordinality as t(x, n)),
  'ok,ok,ok,ok,ok,invalid,invalid,invalid,invalid,invalid,invalid,invalid,invalid,invalid,reserved,reserved,reserved,reserved',
  'a username is 3 to 20 of a-z, 0-9 and _ with a letter, and not reserved');
select is(private.username_problem(null), 'invalid', 'no username is invalid');
select ok((select bool_and(private.username_problem(x) = 'reserved')
             from unnest(array['about', 'account', 'api', 'auth', 'blogs', 'console', 'credits', 'guides',
                               'home', 'learn', 'pass', 'privacy', 'school', 'theory', 'tools', 'welcome']) as x),
  'every first part of a DriveRush address is reserved');
select is(
  (select string_agg(coalesce(private.mask_username(x), '<null>'), ',' order by n)
     from unnest(array['wanjiku', 'abc', 'mark_kamau_the_great', '', null]) with ordinality as t(x, n)),
  'w****,a****,m****,<null>,<null>', 'a masked username is its first letter and four asterisks, whatever its length');
select is(
  (select string_agg(coalesce(private.mask_name(x), '<null>'), ',' order by n)
     from unnest(array['Mark Kamau', 'wanjiru', 'Achieng Atieno Otieno', '', null]) with ordinality as t(x, n)),
  'M*** K***,W***,A*** O***,<null>,<null>', 'a masked name is each initial and three asterisks');
select ok((select bool_and(private.valid_full_name(x))
             from unnest(array['Mark Kamau', 'Jo', 'Achieng Atieno Otieno', 'Mary-Anne O''Brien']) as x),
  'the names the app allows are allowed');
select ok(not (select bool_or(private.valid_full_name(x))
                 from unnest(array['A', 'ann@mail.com', 'visit www.example', 'Ann driverush.ke', 'Call 0712 345 678',
                                   '12', '  Mark', 'Mark  Kamau', repeat('a', 81)]) as x),
  'the names the app refuses are refused');

-- ── A new account ──────────────────────────────────────────────────────
select is((pg_temp.prof('new')).username, null, 'a new account has no username');
select is((pg_temp.prof('new')).onboarded_at, null, 'and is not onboarded');
select is((pg_temp.prof('new')).full_name, 'New', 'its name comes from sign-up (Google''s, or none)');
select is(tests.value_as(pg_temp.p('new')::text, 'select coalesce(username, ''-'') || '','' || (onboarded_at is null) from public.my_profile()'),
  '-,true', 'my_profile says so');

-- ── Is it free? ────────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.p('new')::text, $$select public.username_available('wanjiku')$$), 'ok', 'a free name is ok');
select is(tests.value_as(pg_temp.p('new')::text, $$select public.username_available('  Wanjiku ')$$), 'ok',
  'written in any case and with spaces around it');
select is(tests.value_as(pg_temp.p('new')::text, format('select public.username_available(%L)',
  (select username from public.profiles where id = pg_temp.w('learner_a1')::uuid))), 'taken', 'someone''s name is taken');
select is(tests.value_as(pg_temp.p('new')::text, $$select public.username_available('theory')$$), 'reserved', 'a reserved name');
select is(tests.value_as(pg_temp.p('new')::text, $$select public.username_available('no way')$$), 'invalid', 'a name against the rule');

-- ── Onboarding ─────────────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.p('new')::text, $$select public.complete_onboarding('Wanjiku Kamau', null, false)$$), 'P0001',
  'onboarding needs all three');
select is(tests.sqlstate_as(pg_temp.p('new')::text, $$select public.complete_onboarding('ann@mail.com', 'wanjiku', false)$$), 'P0001',
  'an email is not a name');
select is(tests.sqlstate_as(pg_temp.p('new')::text, $$select public.complete_onboarding('Wanjiku Kamau', 'theory', false)$$), 'P0001',
  'a reserved username is refused');
select is(pg_temp.error_as(pg_temp.p('new')::text, format($$select public.complete_onboarding('Wanjiku Kamau', %L, false)$$,
  (select username from public.profiles where id = pg_temp.w('learner_a1')::uuid))),
  'username_taken', 'a taken username says so');
select is(pg_temp.error_as(pg_temp.p('new')::text, $$select public.complete_onboarding('Wanjiku Kamau', 'theory', false)$$),
  'reserved_username', 'and a reserved one says that');
select tests.run_as(pg_temp.p('new')::text, $$select public.complete_onboarding('  Wanjiku   Kamau ', 'Wanjiku_K', false)$$);
select is((pg_temp.prof('new')).username::text, 'wanjiku_k', 'the username is kept in lower case');
select is((pg_temp.prof('new')).full_name, 'Wanjiku Kamau', 'the name trimmed, its spaces single');
select ok((pg_temp.prof('new')).onboarded_at is not null, 'and the account is onboarded');
select is(tests.sqlstate_as(pg_temp.p('new')::text, $$select public.complete_onboarding('Wanjiku Kamau', 'wanjiku2', false)$$), 'P0001',
  'onboarding is once');
select is(tests.sqlstate_as(pg_temp.p('other')::text, $$select public.complete_onboarding('Other One', 'WANJIKU_K', true)$$), 'P0001',
  'a username in another case is the same name');
select is(tests.sqlstate_as(pg_temp.p('other')::text, $$select public.update_my_profile('Other One')$$), 'P0001',
  'settings wait for onboarding');
select tests.run_as(pg_temp.p('other')::text, $$select public.complete_onboarding('Other One', 'other_one', true)$$);
select is((pg_temp.prof('other')).is_private, true, 'a private account');

-- ── Settings ───────────────────────────────────────────────────────────
select tests.run_as(pg_temp.p('new')::text, $$select public.update_my_profile(null, 'wanjiku_fast', null)$$);
select is((pg_temp.prof('new')).username::text || ',' || (pg_temp.prof('new')).full_name, 'wanjiku_fast,Wanjiku Kamau',
  'a null leaves a field as it is');
select is(tests.value_as(pg_temp.p('other')::text, $$select public.username_available('wanjiku_k')$$), 'ok',
  'an old username is free at once');
select is(tests.value_as(pg_temp.p('new')::text, $$select public.username_available('wanjiku_fast')$$), 'ok',
  'your own username is yours to keep');
select is(tests.sqlstate_as(pg_temp.p('new')::text, $$select public.update_my_profile(null, 'other_one')$$), 'P0001',
  'another''s username is refused in settings too');
select is(tests.sqlstate_as(pg_temp.p('new')::text,
  format($$update public.profiles set username = 'hacker' where id = %L$$, pg_temp.p('new'))), '42501',
  'no client writes a profile directly');

-- ── Profile pages ──────────────────────────────────────────────────────
select is(tests.value_as(pg_temp.p('other')::text,
  $$select username || ',' || visible || ',' || full_name || ',' || is_me from public.profile_by_username('Wanjiku_Fast')$$),
  'wanjiku_fast,true,Wanjiku Kamau,false', 'a public profile is seen in full, the address in any case');
select is(tests.value_as(pg_temp.p('new')::text,
  $$select username || ',' || visible || ',' || is_private || ',' || coalesce(full_name, '-') || ',' || coalesce(points::text, '-')
      from public.profile_by_username('other_one')$$),
  'o****,false,true,-,-', 'a private profile is a lock and a masked username, nothing else');
select is(tests.value_as(pg_temp.p('other')::text,
  $$select username || ',' || visible || ',' || is_me from public.profile_by_username('other_one')$$),
  'other_one,true,true', 'its owner sees it in full');
select is(tests.value_as(pg_temp.w('staff'),
  $$select username || ',' || visible || ',' || full_name from public.profile_by_username('other_one')$$),
  'other_one,true,Other One', 'and DriveRush staff');
select is(tests.value_as(pg_temp.p('new')::text, $$select count(*) from public.profile_by_username('nobody_here')$$), '0',
  'nobody by that name: no row');
select is(tests.value_as(pg_temp.p('new')::text, format('select count(*) from public.profile_by_username(%L)',
  'new_' || (select max(username::text) from public.profiles where username is null))), '0',
  'an account not onboarded has no page');

-- A private student: their school sees who they are; other schools do not.
update public.profiles set is_private = true where id = pg_temp.w('learner_a1')::uuid;
create function pg_temp.a1() returns text language sql as $$
  select username::text from public.profiles where id = pg_temp.w('learner_a1')::uuid
$$;
select is(tests.value_as(pg_temp.w('owner_a'), format('select visible::text from public.profile_by_username(%L)', pg_temp.a1())),
  'true', 'their school''s owner sees a private student in full');
select is(tests.value_as(pg_temp.w('admin_a2'), format('select visible::text from public.profile_by_username(%L)', pg_temp.a1())),
  'true', 'so does any admin of the school');
select is(tests.value_as(pg_temp.w('owner_b'), format('select visible::text from public.profile_by_username(%L)', pg_temp.a1())),
  'false', 'another school does not');
select is(tests.value_as(pg_temp.w('learner_a2'), format('select visible::text from public.profile_by_username(%L)', pg_temp.a1())),
  'false', 'nor does a classmate');
update public.school_student_links set pass_ends_at = now() - interval '31 days' where id = pg_temp.w('link_a1')::uuid;
select is(tests.value_as(pg_temp.w('owner_a'), format('select visible::text from public.profile_by_username(%L)', pg_temp.a1())),
  'false', 'nor a school they left (a past student)');

-- ── Referrals show a friend by username, masked when private ───────────
select is(private.shown_username('wanjiku', false), 'wanjiku', 'a public username as it is');
select is(private.shown_username('wanjiku', true), 'w****', 'a private one masked');
select is(private.shown_username(null, false), null, 'none before onboarding');

-- ── Clients ────────────────────────────────────────────────────────────
select is(tests.sqlstate_as(pg_temp.p('new')::text, format('select count(*) from public.profiles where id = %L', pg_temp.p('other'))), 'ok',
  'reading the table is allowed');
select is(tests.value_as(pg_temp.p('new')::text, format('select count(*) from public.profiles where id = %L', pg_temp.p('other'))), '0',
  'but shows only your own row');

select * from finish();
rollback;
