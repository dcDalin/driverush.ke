-- ===================================================
-- TABLE: public.advertisers
-- ===================================================
-- Who pays DriveRush for a promotion (owner, 2026-12-03): a driving school
-- (school_id names it, and its livery promotion may lend the school's own
-- live livery art) or any other company. Staff only, from the console's
-- Promotions pages; never shown to learners except as a school's name.
-- Archived, never deleted: archiving one switches its promotions off.
create table public.advertisers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  kind public.advertiser_kind not null,
  school_id uuid references public.schools (id) on delete restrict,
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_email extensions.citext check (contact_email is null or contact_email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes text check (notes is null or char_length(notes) <= 2000),
  archived_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'school') = (school_id is not null))
);

-- One advertiser per school (a school pays as itself).
create unique index advertisers_school_idx on public.advertisers (school_id) where school_id is not null;
create index advertisers_name_idx on public.advertisers (lower(name));
create index advertisers_created_by_idx on public.advertisers (created_by);

comment on table public.advertisers is
  'Who pays for a promotion: a driving school or a company, with the deal''s contacts. Staff only.';
