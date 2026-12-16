-- ===================================================
-- pgTAP: a school's own public page (owner, 2026-12-16)
-- ===================================================
-- A school has its page under /driving-schools-kenya only once it is fully
-- set up: public (private.is_active_school), taking payments, its deal
-- accepted, and a livery live. board_schools() says so with `page`.
--
-- Runs on the local demo's Heltz (public, taking payments, its deal
-- accepted), in one rolled-back transaction.
-- ===================================================
begin;

select plan(6);

create temp table h as select id from public.schools where slug = 'heltz';
create function pg_temp.heltz() returns uuid language sql as $$ select id from h $$;
create function pg_temp.page() returns text language sql as $$
  select e ->> 'page' from jsonb_array_elements(public.board_schools()) as e
   where e ->> 'slug' = 'heltz'
$$;
create function pg_temp.path(n int) returns text language sql as $$
  select pg_temp.heltz() || '/livery/' || lpad(to_hex(n), 16, '0') || '.webp'
$$;

-- No livery on the board: not yet.
update public.school_liveries set status = 'retired'
 where school_id = pg_temp.heltz() and status = 'live';
select is(pg_temp.page(), 'false',
  'a public school taking payments, its deal accepted, but no livery live: no page');

insert into public.school_liveries
  (school_id, status, label, base_color, rail, paint, top_board, banner, posters, marks, published_at)
values (
  pg_temp.heltz(), 'live', 'Public page test', '#f7f7f4',
  '{"gold": "#f8c400", "red": "#1550e0"}',
  jsonb_build_object('saloon', jsonb_build_object('hi', pg_temp.path(1), 'lo', pg_temp.path(2))),
  jsonb_build_object('path', pg_temp.path(3), 'width', 1200, 'height', 400,
    'metres', '{"width": 1.35, "height": 0.45}'::jsonb, 'cut', 0.05, 'edge', '#5eb2ec'),
  jsonb_build_object('hi', pg_temp.path(4), 'lo', pg_temp.path(5)),
  jsonb_build_object('logo', pg_temp.path(6), 'lessons', pg_temp.path(7)),
  jsonb_build_object('full', pg_temp.path(8), 'mono', pg_temp.path(9)),
  now()
);
select is(pg_temp.page(), 'true',
  'with a livery live it is fully set up: board_schools() gives it a page');
select ok(private.school_has_public_page(pg_temp.heltz()),
  'school_has_public_page agrees');

update public.school_payment_settings set is_active = false
 where school_id = pg_temp.heltz();
select is(pg_temp.page(), 'false',
  'a school that stops taking payments loses its page');
update public.school_payment_settings set is_active = true
 where school_id = pg_temp.heltz();

update public.schools set status = 'suspended' where id = pg_temp.heltz();
select is(pg_temp.page(), null,
  'a school that is no longer active is not in board_schools() at all');
update public.schools set status = 'active' where id = pg_temp.heltz();

select is(
  tests.sqlstate_as('anon', format(
    'select private.school_has_public_page(%L::uuid)', pg_temp.heltz())),
  '42501',
  'a guest cannot ask the private check directly'
);

select * from finish();
rollback;
