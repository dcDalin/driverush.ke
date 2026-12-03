-- ===================================================
-- ACCESS: public.advertisers
-- ===================================================
-- Reads:  DriveRush staff only (the console's Promotions pages).
-- Writes: DriveRush staff insert and update (archive, never delete);
--         every change lands in promo_audit_events (trigger).
-- Grants: anon: none; authenticated: SELECT, INSERT and UPDATE of the
--         content columns (not created_by)
alter table public.advertisers enable row level security;

create policy "advertisers: staff read"
  on public.advertisers for select to authenticated
  using ((select private.is_staff()));

create policy "advertisers: staff insert"
  on public.advertisers for insert to authenticated
  with check ((select private.is_staff()));

create policy "advertisers: staff update"
  on public.advertisers for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

-- ===================================================
-- ACCESS: public.promos
-- ===================================================
-- Reads:  DriveRush staff only. Learners and guests read the promotions
--         shown now through active_promos(), without the deal.
-- Writes: DriveRush staff insert, edit, switch on and off, archive, and
--         delete one that was never on (promos_before_delete). The 5-livery
--         cap and the pictures needed to switch on are triggers
--         (private.promos_before_write); every change is audited.
--         first_active_at and created_by are not granted.
-- Grants: anon: none; authenticated: SELECT, INSERT and UPDATE of the
--         content columns, DELETE
alter table public.promos enable row level security;

create policy "promos: staff read"
  on public.promos for select to authenticated
  using ((select private.is_staff()));

create policy "promos: staff insert"
  on public.promos for insert to authenticated
  with check ((select private.is_staff()));

create policy "promos: staff update"
  on public.promos for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "promos: staff delete"
  on public.promos for delete to authenticated
  using ((select private.is_staff()));

-- ===================================================
-- ACCESS: public.promo_placements
-- ===================================================
-- Reads:  DriveRush staff only (active_promos() lists a promotion's places).
-- Writes: DriveRush staff switch places on and off; audited.
-- Grants: anon: none; authenticated: SELECT, INSERT, UPDATE (an upsert), DELETE
alter table public.promo_placements enable row level security;

create policy "promo_placements: staff read"
  on public.promo_placements for select to authenticated
  using ((select private.is_staff()));

create policy "promo_placements: staff insert"
  on public.promo_placements for insert to authenticated
  with check ((select private.is_staff()));

create policy "promo_placements: staff update"
  on public.promo_placements for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "promo_placements: staff delete"
  on public.promo_placements for delete to authenticated
  using ((select private.is_staff()));

-- ===================================================
-- ACCESS: public.promo_audit_events
-- ===================================================
-- Reads:  DriveRush staff.
-- Writes: No client, ever: the triggers on advertisers, promos and
--         promo_placements. No update or delete for anyone (append-only).
-- Grants: anon: none; authenticated: SELECT
alter table public.promo_audit_events enable row level security;

create policy "promo_audit_events: staff read"
  on public.promo_audit_events for select to authenticated
  using ((select private.is_staff()));
