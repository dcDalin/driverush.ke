-- ===================================================
-- ACCESS: public.cost_categories, public.cost_entries, public.economics_targets
-- ===================================================
-- Reads:  No client: the su reads them through su_cost_categories,
--         su_cost_entries, su_economics_targets and the unit economics
--         reports (economics/functions/).
-- Writes: No client: su_save_cost_category, su_archive_cost_category,
--         su_save_cost_entry, su_delete_cost_entry, su_save_economics_target
--         (su only, audited); the targets' rows are a migration.
-- Grants: anon: none; authenticated: none
alter table public.cost_categories enable row level security;
alter table public.cost_entries enable row level security;
alter table public.economics_targets enable row level security;

create policy "cost_categories: clients no access"
  on public.cost_categories for all to anon, authenticated
  using (false) with check (false);

create policy "cost_entries: clients no access"
  on public.cost_entries for all to anon, authenticated
  using (false) with check (false);

create policy "economics_targets: clients no access"
  on public.economics_targets for all to anon, authenticated
  using (false) with check (false);
