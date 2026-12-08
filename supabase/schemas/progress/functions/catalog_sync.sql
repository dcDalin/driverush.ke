-- ===================================================
-- FUNCTIONS: loading the course catalog (owner, 2026-11-30)
-- ===================================================

-- Loads a catalog (supabase/catalog/catalog.json): upserts every course,
-- unit, task, level, sign, theory block and skill, sets or clears retired_at from the file, and
-- replaces the aliases. Nothing is ever deleted: a level that left the course
-- arrives marked retired. Returns what changed:
--   {"levels": n, "changed_levels": [ids new or with a new revision or
--    retirement], "course_set_changed": bool}
-- Loading the same file twice changes nothing.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: supabase/seeds/catalog.sql (db:reset), the demo and staging seeds, scripts/catalog-push.ts (deploy), tests
create or replace function private.catalog_sync(p_catalog jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_counted_before text[];
  v_counted_after text[];
  v_changed text[];
begin
  if jsonb_typeof(p_catalog) is distinct from 'object'
     or jsonb_typeof(p_catalog -> 'levels') is distinct from 'array' then
    raise exception 'bad_catalog' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(id order by id), '{}') into v_counted_before
    from public.catalog_levels where retired_at is null and kind <> 'mock';
  -- (Theory lessons count too: a lesson added changes theory_total.)

  insert into public.catalog_courses (id, title, position, retired_at)
  select c ->> 'id', c ->> 'title', (c ->> 'position')::smallint, (c ->> 'retired')::timestamptz
    from jsonb_array_elements(p_catalog -> 'courses') as c
  on conflict (id) do update
    set title = excluded.title, position = excluded.position, retired_at = excluded.retired_at,
        updated_at = now()
  where (catalog_courses.title, catalog_courses.position, catalog_courses.retired_at)
        is distinct from (excluded.title, excluded.position, excluded.retired_at);

  insert into public.catalog_units (id, course_id, title, position, retired_at)
  select u ->> 'id', u ->> 'course', u ->> 'title', (u ->> 'position')::smallint, (u ->> 'retired')::timestamptz
    from jsonb_array_elements(p_catalog -> 'units') as u
  on conflict (id) do update
    set course_id = excluded.course_id, title = excluded.title, position = excluded.position,
        retired_at = excluded.retired_at, updated_at = now()
  where (catalog_units.course_id, catalog_units.title, catalog_units.position, catalog_units.retired_at)
        is distinct from (excluded.course_id, excluded.title, excluded.position, excluded.retired_at);

  insert into public.catalog_challenges (id, title, kind, content_hash, retired_at)
  select t ->> 'id', t ->> 'title', t ->> 'kind', t ->> 'hash', (t ->> 'retired')::timestamptz
    from jsonb_array_elements(p_catalog -> 'challenges') as t
  on conflict (id) do update
    set title = excluded.title, kind = excluded.kind, content_hash = excluded.content_hash,
        retired_at = excluded.retired_at, updated_at = now()
  where (catalog_challenges.title, catalog_challenges.kind, catalog_challenges.content_hash, catalog_challenges.retired_at)
        is distinct from (excluded.title, excluded.kind, excluded.content_hash, excluded.retired_at);

  with incoming as (
    select l ->> 'id' as id, l ->> 'course' as course_id, l ->> 'unit' as unit_id,
           (l ->> 'n')::smallint as n, (l ->> 'position')::smallint as position,
           (l ->> 'kind')::public.level_kind as kind, l ->> 'title' as title,
           l ->> 'difficulty' as difficulty, l ->> 'challenge' as challenge_id,
           l ->> 'lesson' as lesson_id, (l ->> 'revision')::smallint as revision,
           l ->> 'hash' as content_hash, (l ->> 'retired')::timestamptz as retired_at
      from jsonb_array_elements(p_catalog -> 'levels') as l
  ),
  changed as (
    select i.id from incoming as i
      left join public.catalog_levels as c on c.id = i.id
     where c.id is null
        or c.revision is distinct from i.revision
        or c.retired_at is distinct from i.retired_at
  ),
  upserted as (
    insert into public.catalog_levels (id, course_id, unit_id, n, position, kind, title, difficulty,
                                       challenge_id, lesson_id, revision, content_hash, retired_at)
    select id, course_id, unit_id, n, position, kind, title, difficulty,
           challenge_id, lesson_id, revision, content_hash, retired_at
      from incoming
    on conflict (id) do update
      set course_id = excluded.course_id, unit_id = excluded.unit_id, n = excluded.n,
          position = excluded.position, kind = excluded.kind, title = excluded.title,
          difficulty = excluded.difficulty, challenge_id = excluded.challenge_id,
          lesson_id = excluded.lesson_id,
          -- A revision never goes back, whatever a file says.
          revision = greatest(catalog_levels.revision, excluded.revision),
          content_hash = excluded.content_hash, retired_at = excluded.retired_at,
          updated_at = now()
    where (catalog_levels.unit_id, catalog_levels.n, catalog_levels.position, catalog_levels.kind,
           catalog_levels.title, catalog_levels.difficulty, catalog_levels.challenge_id,
           catalog_levels.lesson_id, catalog_levels.revision, catalog_levels.content_hash,
           catalog_levels.retired_at)
          is distinct from (excluded.unit_id, excluded.n, excluded.position, excluded.kind,
           excluded.title, excluded.difficulty, excluded.challenge_id, excluded.lesson_id,
           excluded.revision, excluded.content_hash, excluded.retired_at)
    returning id
  )
  select coalesce(array_agg(id order by id), '{}') into v_changed from changed;

  delete from public.catalog_level_aliases as a
   where not exists (
     select 1 from jsonb_array_elements(p_catalog -> 'aliases') as x
      where x ->> 'alias' = a.alias and x ->> 'level' = a.level_id
   );
  insert into public.catalog_level_aliases (alias, level_id)
  select x ->> 'alias', x ->> 'level' from jsonb_array_elements(p_catalog -> 'aliases') as x
  on conflict do nothing;

  insert into public.catalog_signs (code, name, category, pelican_id, signs3d_id, retired_at)
  select s ->> 'code', s ->> 'name', s ->> 'category', s ->> 'pelican', s ->> 'signs3d',
         (s ->> 'retired')::timestamptz
    from jsonb_array_elements(p_catalog -> 'signs') as s
  on conflict (code) do update
    set name = excluded.name, category = excluded.category, pelican_id = excluded.pelican_id,
        signs3d_id = excluded.signs3d_id, retired_at = excluded.retired_at, updated_at = now()
  where (catalog_signs.name, catalog_signs.category, catalog_signs.pelican_id,
         catalog_signs.signs3d_id, catalog_signs.retired_at)
        is distinct from (excluded.name, excluded.category, excluded.pelican_id,
         excluded.signs3d_id, excluded.retired_at);

  -- Theory: each lesson's blocks, and the skills they test. A block's
  -- revision never goes back.
  insert into public.catalog_blocks (level_id, id, position, type, scored, weight, skills,
                                     revision, content_hash, retired_at)
  select b ->> 'level', b ->> 'id', (b ->> 'position')::smallint, b ->> 'type',
         (b ->> 'scored')::boolean, (b ->> 'weight')::smallint,
         coalesce(array(select jsonb_array_elements_text(b -> 'skills')), '{}'),
         (b ->> 'revision')::smallint, b ->> 'hash', (b ->> 'retired')::timestamptz
    from jsonb_array_elements(coalesce(p_catalog -> 'blocks', '[]')) as b
  on conflict (level_id, id) do update
    set position = excluded.position, type = excluded.type, scored = excluded.scored,
        weight = excluded.weight, skills = excluded.skills,
        revision = greatest(catalog_blocks.revision, excluded.revision),
        content_hash = excluded.content_hash, retired_at = excluded.retired_at, updated_at = now()
  where (catalog_blocks.position, catalog_blocks.type, catalog_blocks.scored, catalog_blocks.weight,
         catalog_blocks.skills, catalog_blocks.revision, catalog_blocks.content_hash,
         catalog_blocks.retired_at)
        is distinct from (excluded.position, excluded.type, excluded.scored, excluded.weight,
         excluded.skills, excluded.revision, excluded.content_hash, excluded.retired_at);

  insert into public.catalog_skills (id, title, unit_id, retired_at)
  select k ->> 'id', k ->> 'title', k ->> 'unit', (k ->> 'retired')::timestamptz
    from jsonb_array_elements(coalesce(p_catalog -> 'skills', '[]')) as k
  on conflict (id) do update
    set title = excluded.title, unit_id = excluded.unit_id, retired_at = excluded.retired_at,
        updated_at = now()
  where (catalog_skills.title, catalog_skills.unit_id, catalog_skills.retired_at)
        is distinct from (excluded.title, excluded.unit_id, excluded.retired_at);

  insert into public.catalog_meta (id, hash, synced_at) values (true, p_catalog ->> 'hash', now())
  on conflict (id) do update set hash = excluded.hash, synced_at = excluded.synced_at;

  select coalesce(array_agg(id order by id), '{}') into v_counted_after
    from public.catalog_levels where retired_at is null and kind <> 'mock';

  -- Levels counted changed: every summary's readiness is out of date
  -- (refreshed by the nightly job, a few thousand at a time). Every UPDATE
  -- and DELETE names a WHERE: the hosted API loads pg_safeupdate, which
  -- refuses one without (the local stack does not; scripts/schema-safeupdate.test.ts).
  if v_counted_before is distinct from v_counted_after then
    update public.learner_track_summary set refreshed_at = null
     where refreshed_at is not null;
  end if;

  -- Events that named a level, task or sign the catalog did not know yet.
  perform private.apply_learner_event(e)
     from public.learner_events as e
    where not e.derived
      and ((e.kind in ('level_started', 'level_completed') and cardinality(private.resolve_levels(e.level_id)) > 0)
           or (e.kind = 'task_attempt' and exists (select 1 from public.catalog_challenges where id = e.challenge_id))
           or (e.kind = 'sign_graded' and exists (select 1 from public.catalog_signs where code = e.sign_code))
           or (e.kind = 'block_answered' and exists (select 1 from public.catalog_blocks as b
                                                     where b.level_id = e.level_id and b.id = e.payload ->> 'block')));
  update public.learner_events as e set derived = true
   where not e.derived
     and ((e.kind in ('level_started', 'level_completed') and cardinality(private.resolve_levels(e.level_id)) > 0)
          or (e.kind = 'task_attempt' and exists (select 1 from public.catalog_challenges where id = e.challenge_id))
          or (e.kind = 'sign_graded' and exists (select 1 from public.catalog_signs where code = e.sign_code))
          or (e.kind = 'block_answered' and exists (select 1 from public.catalog_blocks as b
                                                    where b.level_id = e.level_id and b.id = e.payload ->> 'block')));

  return jsonb_build_object(
    'levels', jsonb_array_length(p_catalog -> 'levels'),
    'changed_levels', to_jsonb(v_changed),
    'course_set_changed', v_counted_before is distinct from v_counted_after
  );
end;
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: scripts/catalog-push.ts (deploy)
create or replace function public.sync_course_catalog(p_catalog jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.catalog_sync(p_catalog);
$$;

revoke all on function private.catalog_sync(jsonb) from public;
revoke all on function public.sync_course_catalog(jsonb) from public;
grant execute on function private.catalog_sync(jsonb) to service_role;
grant execute on function public.sync_course_catalog(jsonb) to service_role;

comment on function private.catalog_sync(jsonb) is
  'Loads the course catalog: upserts courses, units, tasks, levels, aliases, signs, theory blocks and skills; never deletes. Idempotent.';
comment on function public.sync_course_catalog(jsonb) is
  'Deploy: loads the course catalog (service role only).';
