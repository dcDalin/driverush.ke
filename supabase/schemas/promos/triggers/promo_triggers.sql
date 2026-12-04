-- ===================================================
-- TRIGGERS: promotions
-- ===================================================
create or replace trigger advertisers_set_updated_at
  before update on public.advertisers
  for each row execute function private.set_updated_at();

create or replace trigger advertisers_audit
  after insert or update on public.advertisers
  for each row execute function private.audit_advertiser_change();

create or replace trigger promos_set_updated_at
  before update on public.promos
  for each row execute function private.set_updated_at();

-- Archiving switches off; switching on needs pictures; at most 5 exclusive
-- liveries live at once.
create or replace trigger promos_before_write
  before insert or update on public.promos
  for each row execute function private.promos_before_write();

-- A promotion that has been on is archived, never deleted.
create or replace trigger promos_before_delete
  before delete on public.promos
  for each row execute function private.promos_before_delete();

create or replace trigger promos_audit
  after insert or update or delete on public.promos
  for each row execute function private.audit_promo_change();

create or replace trigger promo_placements_audit
  after insert or update or delete on public.promo_placements
  for each row execute function private.audit_promo_placement();
