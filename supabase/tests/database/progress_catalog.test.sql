-- ===================================================
-- pgTAP: loading the course catalog (owner, 2026-11-30)
-- ===================================================
-- The catalog loads the same way twice with nothing changed; a level that
-- left the course is retired, never deleted, and comes back to life; a
-- revision never goes back; aliases follow the file; a change to the set of
-- counted levels is reported; staff read it, learners and schools do not.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(14);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

-- The catalog as loaded by db:reset (supabase/seeds/catalog.sql).
create temp table cat as
  select jsonb_build_object(
    'hash', (select hash from public.catalog_meta),
    'courses', (select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'position', position)) from public.catalog_courses),
    'units', (select jsonb_agg(jsonb_build_object('id', id, 'course', course_id, 'title', title, 'position', position)) from public.catalog_units),
    'challenges', (select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'kind', kind, 'hash', content_hash)) from public.catalog_challenges),
    'levels', (select jsonb_agg(jsonb_build_object(
                 'id', id, 'course', course_id, 'unit', unit_id, 'n', n, 'position', position, 'kind', kind,
                 'title', title, 'difficulty', difficulty, 'challenge', challenge_id, 'lesson', lesson_id,
                 'revision', revision, 'hash', content_hash, 'retired', retired_at)) from public.catalog_levels),
    'aliases', (select jsonb_agg(jsonb_build_object('alias', alias, 'level', level_id)) from public.catalog_level_aliases),
    'signs', (select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'category', category,
                 'pelican', pelican_id, 'signs3d', signs3d_id)) from public.catalog_signs)
  ) as j;

select is((select count(*)::int from public.catalog_levels where course_id = 'board' and retired_at is null), 57,
  'db:reset loads the 57 levels of the board course (56 and the mock test; the levels lessons took the place of stay, retired)');
select is((select count(*)::int from public.catalog_signs), 145, 'and the 145 road signs by code');
select is((select count(*)::int from public.catalog_level_aliases where alias = 'four-lane'), 2,
  'an old level split in two is an alias of both');

select is((private.catalog_sync((select j from cat)) ->> 'changed_levels'), '[]',
  'loading the same catalog again changes nothing');

-- A level leaves the course.
select is(private.catalog_sync(jsonb_set((select j from cat), '{levels}',
  (select jsonb_agg(case when l ->> 'id' = 'kerbs' then l || '{"retired": "2026-12-01"}' else l end)
     from jsonb_array_elements((select j from cat) -> 'levels') as l))) ->> 'course_set_changed', 'true',
  'retiring a level says the counted course changed');
select is((select retired_at::date::text from public.catalog_levels where id = 'kerbs'), '2026-12-01',
  'the level is kept, marked retired');
select is((select count(*)::int from public.catalog_levels where course_id = 'board' and retired_at is null and kind <> 'mock'), 55,
  'and no longer counted');

-- It comes back.
select private.catalog_sync((select j from cat));
select is((select retired_at from public.catalog_levels where id = 'kerbs'), null,
  'a level back in the code is counted again');

-- A material change: a new revision. A file with an older revision never takes it back.
select private.catalog_sync(jsonb_set((select j from cat), '{levels}',
  (select jsonb_agg(case when l ->> 'id' = 'kerbs' then l || '{"revision": 3, "hash": "changed"}' else l end)
     from jsonb_array_elements((select j from cat) -> 'levels') as l)));
select is((select revision::int from public.catalog_levels where id = 'kerbs'), 3, 'a new revision is taken');
select private.catalog_sync((select j from cat));
select is((select revision::int from public.catalog_levels where id = 'kerbs'), 3, 'and never goes back');

-- Aliases follow the file.
select private.catalog_sync(jsonb_set((select j from cat), '{aliases}',
  ((select j from cat) -> 'aliases') || '[{"alias": "old-roads", "level": "kerbs"}]'));
select is((select count(*)::int from public.catalog_level_aliases where alias = 'old-roads'), 1, 'a new alias is added');
select private.catalog_sync((select j from cat));
select is((select count(*)::int from public.catalog_level_aliases where alias = 'old-roads'), 0, 'and dropped when the file drops it');

-- Who reads it.
-- Every board row, as the database holds it: the count moves with the
-- content (board lessons, 2026-12-04), so it is read, not written here.
select is(tests.value_as(pg_temp.w('staff'), 'select count(*)::text from public.catalog_levels where course_id = ''board'''),
  (select count(*)::text from public.catalog_levels where course_id = 'board'),
  'DriveRush staff read the catalog');
select is(tests.value_as(pg_temp.w('learner_a1'), 'select count(*)::text from public.catalog_levels'), '0',
  'a learner reads nothing of it directly (the app ships its own copy)');

select * from finish();
rollback;
