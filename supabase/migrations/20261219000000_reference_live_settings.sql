-- The su's live class settings (owner, 2026-12-18; live/tables/live_settings.sql):
-- one row, made with the column defaults (10 points to start). Its first
-- insert is in 20261218211830_live_deal_2.sql; this is the reference copy
-- the demo seed's reset runs again after emptying the tables. Idempotent,
-- like every *_reference_*.sql.

insert into public.live_settings (id) values (true)
on conflict (id) do nothing;
