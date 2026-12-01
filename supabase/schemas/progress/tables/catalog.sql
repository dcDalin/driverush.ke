-- ===================================================
-- TABLES: the course catalog (owner, 2026-11-30)
-- ===================================================
-- Every course, unit, level, driving task and road sign, kept in step with
-- the code that defines them (`supabase/catalog/catalog.json`, written by
-- `npm run catalog:build`, loaded by `private.catalog_sync` from the deploy
-- and the seeds). Progress is stored per level and per sign against these
-- ids, so the course can change without losing anyone's progress:
--   revision    goes up when what a level teaches or asks changes
--   retired_at  set when it left the course; its rows and progress stay
--   aliases     the ids a level had before, folded in when progress arrives
-- The catalog is data, not schema: a content change never needs a migration.

create table public.catalog_courses (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  title text not null check (char_length(title) between 1 and 120),
  position smallint not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.catalog_units (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  course_id text not null references public.catalog_courses (id),
  title text not null check (char_length(title) between 1 and 120),
  position smallint not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);
create index catalog_units_course_idx on public.catalog_units (course_id, position);

create table public.catalog_challenges (
  id text primary key check (char_length(id) between 1 and 80),
  title text not null check (char_length(title) between 1 and 160),
  kind text not null check (kind in ('turn', 'route')),
  content_hash text not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.catalog_levels (
  id text primary key check (char_length(id) between 1 and 80),
  course_id text not null references public.catalog_courses (id),
  unit_id text not null references public.catalog_units (id),
  n smallint not null,
  position smallint not null,
  kind public.level_kind not null,
  title text not null check (char_length(title) between 1 and 160),
  difficulty text not null,
  challenge_id text references public.catalog_challenges (id),
  lesson_id text,
  revision smallint not null default 1 check (revision >= 1),
  content_hash text not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((kind = 'drive') = (challenge_id is not null))
);
create index catalog_levels_course_idx on public.catalog_levels (course_id, position);
create index catalog_levels_unit_idx on public.catalog_levels (unit_id);
create index catalog_levels_challenge_idx on public.catalog_levels (challenge_id);

-- An id a level had before; one old id may have become several levels.
create table public.catalog_level_aliases (
  alias text not null check (char_length(alias) between 1 and 80),
  level_id text not null references public.catalog_levels (id) on delete cascade,
  primary key (alias, level_id)
);
create index catalog_level_aliases_level_idx on public.catalog_level_aliases (level_id);

-- A road sign, by its code (W.1), with its id in each trainer.
create table public.catalog_signs (
  code text primary key check (char_length(code) between 1 and 20),
  name text not null check (char_length(name) between 1 and 160),
  category text not null check (char_length(category) between 1 and 40),
  pelican_id text unique,
  signs3d_id text unique,
  retired_at timestamptz,
  updated_at timestamptz not null default now(),
  check (pelican_id is not null or signs3d_id is not null)
);

-- One block of a theory lesson (a level of kind 'lesson'), by its id in the
-- lesson (`app/content/theory/*.mdx`). Its revision goes up when its own
-- words change, so a learner's old answer to it stops counting and no other
-- block's does.
create table public.catalog_blocks (
  level_id text not null references public.catalog_levels (id),
  id text not null check (id ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  position smallint not null check (position >= 1),
  type text not null check (type ~ '^[A-Za-z]{1,40}$'),
  scored boolean not null,
  weight smallint not null check (weight between 1 and 10),
  skills text[] not null default '{}',
  revision smallint not null default 1 check (revision >= 1),
  content_hash text not null,
  retired_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (level_id, id)
);

-- A skill the theory course teaches (`app/content/theory/skills.ts`), and
-- the chapter (unit) that teaches it.
create table public.catalog_skills (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{1,59}$'),
  title text not null check (char_length(title) between 1 and 160),
  unit_id text not null references public.catalog_units (id),
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);
create index catalog_skills_unit_idx on public.catalog_skills (unit_id);

-- The catalog last loaded: its hash, to compare with the code's.
create table public.catalog_meta (
  id boolean primary key default true check (id),
  hash text not null,
  synced_at timestamptz not null default now()
);

comment on table public.catalog_courses is 'Course catalog: the courses (the Model Town Board, driving theory).';
comment on table public.catalog_units is 'Course catalog: units of a course, in order.';
comment on table public.catalog_challenges is 'Course catalog: the driving tasks, with a hash of what they ask.';
comment on table public.catalog_levels is 'Course catalog: every level ever in a course, its revision, and whether it is retired.';
comment on table public.catalog_level_aliases is 'Course catalog: ids levels had before (renamed or split), for folding old progress in.';
comment on table public.catalog_signs is 'Course catalog: road signs by code, with their ids in each trainer.';
comment on table public.catalog_blocks is 'Course catalog: the blocks of each theory lesson, with their revision and the skills they test.';
comment on table public.catalog_skills is 'Course catalog: the skills the theory course teaches, by chapter.';
comment on table public.catalog_meta is 'Course catalog: the hash of the catalog last loaded.';
