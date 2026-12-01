-- ===================================================
-- ACCESS: the course catalog
-- ===================================================
-- Reads:  DriveRush staff. The app reads the catalog through owner-rights
--         functions (progress reads); the levels themselves ship in code.
-- Writes: No client: private.catalog_sync (service role: seeds, deploy).
-- Grants: anon: none; authenticated: SELECT (staff only, by policy)
alter table public.catalog_courses enable row level security;
create policy "catalog_courses: staff read"
  on public.catalog_courses for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_units enable row level security;
create policy "catalog_units: staff read"
  on public.catalog_units for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_challenges enable row level security;
create policy "catalog_challenges: staff read"
  on public.catalog_challenges for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_levels enable row level security;
create policy "catalog_levels: staff read"
  on public.catalog_levels for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_level_aliases enable row level security;
create policy "catalog_level_aliases: staff read"
  on public.catalog_level_aliases for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_signs enable row level security;
create policy "catalog_signs: staff read"
  on public.catalog_signs for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_blocks enable row level security;
create policy "catalog_blocks: staff read"
  on public.catalog_blocks for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_skills enable row level security;
create policy "catalog_skills: staff read"
  on public.catalog_skills for select to authenticated
  using ((select private.is_staff()));

alter table public.catalog_meta enable row level security;
create policy "catalog_meta: staff read"
  on public.catalog_meta for select to authenticated
  using ((select private.is_staff()));
