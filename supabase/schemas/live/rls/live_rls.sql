-- ===================================================
-- ACCESS: live classes (docs/live/data-model.md, Policies)
-- ===================================================

-- ===================================================
-- ACCESS: public.live_settings
-- ===================================================
-- Read:   no client; staff through live_settings_read, the school's
--         dashboard through school_live_status.
-- Write:  admin_set_live_settings (the su).
alter table public.live_settings enable row level security;

create policy "live_settings: clients no access"
  on public.live_settings for all to anon, authenticated
  using (false) with check (false);
