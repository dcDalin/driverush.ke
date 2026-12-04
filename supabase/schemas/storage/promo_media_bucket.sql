-- ===================================================
-- STORAGE: the promo-media bucket
-- ===================================================
-- Promotions' pictures (exclusive liveries' wraps and roof boards, ads'
-- billboards, shop boards, banners and logos). Public like school-media:
-- phones load them by plain URL, cached for a year, because every path is
-- named by its content (<promo_id>/<kind>/<sha256, 16 hex>.<ext>). Raster
-- images only (SVG can carry script), at most 5 MB.
--
-- Reading: by public URL; no SELECT policy for anyone but staff (a public
-- one would let anyone list the bucket, Supabase lint 0025).
--
-- Writing: DriveRush staff only (password or Google session,
-- private.is_staff), inside a promotion's folder (private.is_promo_path):
-- the console's upload (the server resizes, then writes with the staff
-- member's session) and `npm run promo:publish`.
--
-- `supabase db diff` does not read the storage schema, so this row is an
-- idempotent insert here (it lands in the baseline) and config.toml declares
-- the same bucket for local stacks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('promo-media', 'promo-media', true, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ===================================================
-- ACCESS: storage.objects in promo-media
-- ===================================================
-- Reads:  anyone, by public URL (no policy needed); listing: staff only.
-- Writes: DriveRush staff, inside a promotion's folder.
drop policy if exists "promo-media: staff list" on storage.objects;
create policy "promo-media: staff list"
  on storage.objects for select to authenticated
  using (bucket_id = 'promo-media' and (select private.is_staff()));

drop policy if exists "promo-media: staff upload" on storage.objects;
create policy "promo-media: staff upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'promo-media' and (select private.is_staff()) and private.is_promo_path(name));

drop policy if exists "promo-media: staff replace" on storage.objects;
create policy "promo-media: staff replace"
  on storage.objects for update to authenticated
  using (bucket_id = 'promo-media' and (select private.is_staff()) and private.is_promo_path(name))
  with check (bucket_id = 'promo-media' and (select private.is_staff()) and private.is_promo_path(name));

drop policy if exists "promo-media: staff delete" on storage.objects;
create policy "promo-media: staff delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'promo-media' and (select private.is_staff()) and private.is_promo_path(name));
