-- Hosting is Netlify (owner, 2026-12-13): the unit economics' running cost
-- category for it, and Vercel's retired. Idempotent, like every
-- *_reference_*.sql the demo seed's reset runs again after the first.

insert into public.cost_categories (name, kind, segment, channel) values
  ('Hosting (Netlify)', 'running', 'shared', null)
on conflict do nothing;

-- Vercel's category: gone where nothing was ever entered under it, else
-- archived so the spend it holds still counts in its months.
delete from public.cost_categories as c
 where lower(btrim(c.name)) = 'hosting (vercel)'
   and not exists (select 1 from public.cost_entries as e where e.category_id = c.id);

update public.cost_categories
   set archived_at = now(), updated_at = now()
 where lower(btrim(name)) = 'hosting (vercel)'
   and archived_at is null;
