-- ===================================================
-- pgTAP: promotions (exclusive liveries, ads) and the promo-media bucket
-- ===================================================
-- Owner, 2026-12-03: staff run at most 5 exclusive liveries at once, and ads
-- in slots. Only staff read or write the tables; anyone reads what is shown
-- now through active_promos(), never the deal or contacts. Dates, archiving
-- and the advertiser's archive all take a promotion off.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(56);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

-- Whatever promotions the database had (the full demo seeds three) step aside.
update public.promos set archived_at = now() where archived_at is null;

create function pg_temp.hex(n int) returns text language sql as $$ select lpad(to_hex(n), 16, '0') $$;
create function pg_temp.path(p uuid, kind text, n int) returns text language sql as $$
  select p::text || '/' || kind || '/' || pg_temp.hex(n) || '.webp'
$$;

-- A company that pays (made by the test runner: the trigger audits it with no actor).
insert into public.advertisers (name, kind) values ('Savanna Test Tyres', 'company');
create function pg_temp.company() returns uuid language sql as $$
  select id from public.advertisers where name = 'Savanna Test Tyres'
$$;

-- An exclusive livery with its wrap, switched on (or not) for these dates.
create function pg_temp.livery(
  p_slug text,
  p_active boolean default true,
  p_starts timestamptz default now() - interval '1 day',
  p_ends timestamptz default null
) returns uuid language plpgsql as $$
declare
  v uuid := gen_random_uuid();
begin
  insert into public.promos (id, advertiser_id, slug, title, kind, media, active, starts_at, ends_at)
  values (v, pg_temp.company(), p_slug, 'Livery ' || p_slug, 'livery',
          jsonb_build_object('wrap', jsonb_build_object(
            'hi', pg_temp.path(v, 'wrap', 1), 'lo', pg_temp.path(v, 'wrap', 2))),
          p_active, p_starts, p_ends);
  return v;
end;
$$;

create function pg_temp.shown(p_slug text) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(public.active_promos()) as e where e ->> 'slug' = p_slug)
$$;

-- ── The bucket ─────────────────────────────────────────────────────────
select results_eq(
  $$ select id, public, file_size_limit::text, allowed_mime_types::text
       from storage.buckets where id = 'promo-media' $$,
  $$ values ('promo-media', true, '5242880', '{image/webp,image/png,image/jpeg}') $$,
  'promo-media is public, 5 MiB, raster images only (no SVG)'
);
select is(
  (select string_agg(format('%s %s %s', p.policyname, p.cmd, array_to_string(p.roles, ',')), '; ' order by p.policyname::text)
     from pg_policies as p
    where p.schemaname = 'storage' and p.tablename = 'objects'
      and (coalesce(p.qual, '') || coalesce(p.with_check, '')) like '%promo-media%'),
  'promo-media: staff delete DELETE authenticated; promo-media: staff list SELECT authenticated; '
    || 'promo-media: staff replace UPDATE authenticated; promo-media: staff upload INSERT authenticated',
  'promo-media: only staff policies (list, upload, replace, delete); files are read by public URL'
);
select is(
  tests.sqlstate_as(pg_temp.w('owner_a'), format(
    $$insert into storage.objects (bucket_id, name) values ('promo-media', %L)$$,
    pg_temp.path(gen_random_uuid(), 'billboard', 1))),
  '42501',
  'a school owner cannot write into promo-media'
);
select is(
  tests.sqlstate_as('anon', format(
    $$insert into storage.objects (bucket_id, name) values ('promo-media', %L)$$,
    pg_temp.path(gen_random_uuid(), 'billboard', 1))),
  '42501',
  'nor can a guest'
);
select is(
  tests.sqlstate_as(pg_temp.w('staff'), $$insert into storage.objects (bucket_id, name) values ('promo-media', 'elsewhere/x.webp')$$),
  '42501',
  'staff write only inside a promotion''s folder'
);
select is(
  tests.sqlstate_as(pg_temp.w('staff'), format(
    $$insert into storage.objects (bucket_id, name) values ('promo-media', %L)$$,
    pg_temp.path(gen_random_uuid(), 'billboard', 1))),
  'ok',
  'staff on a password session upload'
);
select is(
  tests.sqlstate_as('otp:' || pg_temp.w('staff'), format(
    $$insert into storage.objects (bucket_id, name) values ('promo-media', %L)$$,
    pg_temp.path(gen_random_uuid(), 'billboard', 1))),
  '42501',
  'but not on an emailed-code session'
);

-- ── Who reads and writes the tables ────────────────────────────────────
select is(tests.value_as('anon', 'select count(*) from public.promos'), 'ERROR 42501',
  'a guest cannot read promos');
select is(tests.value_as('anon', 'select count(*) from public.advertisers'), 'ERROR 42501',
  'nor advertisers');
select is(tests.value_as(pg_temp.w('learner_free'), 'select count(*) from public.advertisers'), '0',
  'a learner reads no advertiser');
select is(tests.value_as(pg_temp.w('learner_free'), 'select count(*) from public.promo_audit_events'), '0',
  'nor the promotions audit');
select is(tests.value_as(pg_temp.w('owner_a'), 'select count(*) from public.promo_placements'), '0',
  'a school owner reads no placement');
select is(
  tests.sqlstate_as(pg_temp.w('owner_a'), $$insert into public.advertisers (name, kind) values ('Sneaky', 'company')$$),
  '42501',
  'a school owner cannot add an advertiser'
);
select is(
  tests.sqlstate_as(pg_temp.w('learner_free'), format(
    $$insert into public.promos (advertiser_id, slug, title, kind) values (%L, 'sneaky', 'Sneaky', 'ad')$$, pg_temp.company())),
  '42501',
  'a learner cannot add a promotion'
);
select is(
  tests.sqlstate_as(pg_temp.w('staff'), 'insert into public.promo_audit_events (action) values (''promo_edited'')'),
  '42501',
  'nobody writes the audit, staff included'
);
select is(
  tests.run_as(pg_temp.w('staff'), format(
    $$insert into public.promos (advertiser_id, slug, title, kind) values (%L, 'staff-made', 'Staff made', 'ad') returning (created_by)::text$$,
    pg_temp.company())),
  pg_temp.w('staff'),
  'staff add a promotion, and it says who'
);
select is(tests.value_as(pg_temp.w('staff'), 'select count(*) from public.promos where slug = ''staff-made'''), '1',
  'staff read promotions');
select is(
  (select actor_id::text from public.promo_audit_events
    where action = 'promo_created' and to_values ->> 'slug' = 'staff-made'),
  pg_temp.w('staff'),
  'the audit names who made it'
);

-- ── Media stays in its own folder ──────────────────────────────────────
select throws_ok(
  format($$update public.promos set media = %L where slug = 'staff-made'$$,
    jsonb_build_object('billboard', jsonb_build_object('path', pg_temp.path(gen_random_uuid(), 'billboard', 1), 'width', 1536, 'height', 512))),
  '23514', null,
  'a promotion cannot point at another promotion''s files'
);
select throws_ok(
  $$update public.promos set media = '{"poster": "x"}' where slug = 'staff-made'$$,
  '23514', null,
  'nor name a slot that does not exist'
);
select throws_ok(
  $$update public.promos set kind = 'livery' where slug = 'staff-made'$$,
  'P0001', 'promo_fixed',
  'a promotion keeps its kind'
);

-- ── A wrap per vehicle (owner, 2026-12-04: Faras) ──────────────────────
insert into public.promos (id, advertiser_id, slug, title, kind, media)
select v, pg_temp.company(), 'suv-only', 'SUV only', 'livery',
       jsonb_build_object('wrap_suv', jsonb_build_object(
         'hi', pg_temp.path(v, 'wrap_suv', 1), 'lo', pg_temp.path(v, 'wrap_suv', 2)))
  from (select gen_random_uuid() as v) as x;
select is(
  (select media #>> '{wrap_suv,hi}' from public.promos where slug = 'suv-only'),
  pg_temp.path((select id from public.promos where slug = 'suv-only'), 'wrap_suv', 1),
  'a livery keeps another vehicle''s wrap in its own wrap_<car> folder'
);
select throws_ok(
  $$update public.promos set active = true where slug = 'suv-only'$$,
  'P0001', 'promo_incomplete',
  'a livery with no saloon wrap cannot go live, whatever else it wraps'
);
select throws_ok(
  $$update public.promos
       set media = jsonb_build_object('wrap_suv', jsonb_build_object(
             'hi', pg_temp.path(id, 'wrap', 1), 'lo', pg_temp.path(id, 'wrap', 2)))
     where slug = 'suv-only'$$,
  '23514', null,
  'a vehicle''s wrap lives in its own folder, not the saloon''s'
);
select throws_ok(
  $$update public.promos
       set media = jsonb_build_object('wrap_suv', jsonb_build_object(
             'hi', pg_temp.path(gen_random_uuid(), 'wrap_suv', 1), 'lo', pg_temp.path(id, 'wrap_suv', 2)))
     where slug = 'suv-only'$$,
  '23514', null,
  'nor in another promotion''s'
);
select throws_ok(
  $$update public.promos
       set media = jsonb_build_object('wrap_bus', jsonb_build_object(
             'hi', pg_temp.path(id, 'wrap_bus', 1), 'lo', pg_temp.path(id, 'wrap_bus', 2)))
     where slug = 'suv-only'$$,
  '23514', null,
  'and only the board''s vehicles have wraps'
);
select ok(
  private.is_promo_path(pg_temp.path(gen_random_uuid(), 'wrap_pickup', 1))
    and not private.is_promo_path(pg_temp.path(gen_random_uuid(), 'wrap_bus', 1)),
  'staff may upload into a vehicle''s wrap folder, and no made-up one'
);
update public.promos set archived_at = now() where slug = 'suv-only';

-- ── At most 5 exclusive liveries live ──────────────────────────────────
select is(private.promo_livery_cap(), 5, 'the cap is 5 (LIVERY_CAP in app/lib/promos/types.ts)');
select lives_ok(
  $$select pg_temp.livery('l1'), pg_temp.livery('l2'), pg_temp.livery('l3'), pg_temp.livery('l4'),
           pg_temp.livery('l5', true, now() - interval '1 day', now() + interval '10 days')$$,
  'five exclusive liveries go live'
);
select throws_ok(
  $$select pg_temp.livery('l6')$$,
  'P0001', 'livery_cap',
  'a sixth live livery is refused'
);
select lives_ok($$select pg_temp.livery('l6', false)$$, 'a sixth may wait, switched off');
select is(
  tests.sqlstate_as(pg_temp.w('staff'), $$update public.promos set active = true where slug = 'l6'$$),
  'P0001',
  'staff cannot switch it on while five are live'
);
select lives_ok(
  $$select pg_temp.livery('l-over', true, now() - interval '10 days', now() - interval '1 day')$$,
  'a livery whose dates are over does not count'
);
select lives_ok(
  $$select pg_temp.livery('l-later', true, now() + interval '20 days')$$,
  'nor does one starting after a live one has ended (four are live then)'
);
select throws_ok(
  $$select pg_temp.livery('l-soon', true, now() + interval '5 days')$$,
  'P0001', 'livery_cap',
  'one starting while five are still live is refused'
);
select lives_ok(
  $$update public.promos set active = false where slug = 'l-later'$$,
  'the later one is switched off again'
);
update public.promos set active = false where slug = 'l1';
select lives_ok(
  $$update public.promos set active = true where slug = 'l6'$$,
  'switching one off frees a place'
);
update public.promos set archived_at = now() where slug = 'l2';
select lives_ok(
  $$update public.promos set active = true where slug = 'l1'$$,
  'archiving one frees a place too'
);
select is((select active from public.promos where slug = 'l2'), false, 'an archived promotion is switched off');

-- ── What anyone sees ───────────────────────────────────────────────────
select is(
  tests.value_as('anon', $$select string_agg(e ->> 'slug', ',' order by e ->> 'slug') from jsonb_array_elements(public.active_promos()) as e$$),
  'l1,l3,l4,l5,l6',
  'a guest sees the liveries live now: not archived, switched off, over or later'
);
select is(
  tests.value_as('anon', $$select string_agg(k, ',' order by k) from (select distinct jsonb_object_keys(e) as k from jsonb_array_elements(public.active_promos()) as e) as x$$),
  'colours,id,kind,media,placements,school,slug,title,weight',
  'active_promos gives public fields only: no deal, contacts or notes'
);
select is(
  (select e #>> '{media,wrap,hi}' from jsonb_array_elements(public.active_promos()) as e where e ->> 'slug' = 'l1'),
  'promo-media/' || pg_temp.path((select id from public.promos where slug = 'l1'), 'wrap', 1),
  'media paths come with their bucket'
);

update public.promos
   set media = media || jsonb_build_object('wrap_hatchback', jsonb_build_object(
         'hi', pg_temp.path(id, 'wrap_hatchback', 5), 'lo', pg_temp.path(id, 'wrap_hatchback', 6)))
 where slug = 'l1';
select is(
  tests.value_as('anon', $$select e #>> '{media,wrap_hatchback,lo}' from jsonb_array_elements(public.active_promos()) as e where e ->> 'slug' = 'l1'$$),
  'promo-media/' || pg_temp.path((select id from public.promos where slug = 'l1'), 'wrap_hatchback', 6),
  'another vehicle''s wrap comes out with its bucket too'
);

-- ── Ads and their places ───────────────────────────────────────────────
update public.promos
   set media = jsonb_build_object('billboard', jsonb_build_object(
         'path', pg_temp.path(id, 'billboard', 3), 'width', 1536, 'height', 512))
 where slug = 'staff-made';
select throws_ok(
  $$update public.promos set active = true where slug = 'staff-made'$$,
  'P0001', 'promo_incomplete',
  'an ad with no place switched on cannot go live'
);
insert into public.promo_placements (promo_id, slot)
select id, s::public.promo_slot from public.promos, unnest(array['billboard', 'shop_board']) as s
 where slug = 'staff-made';
select lives_ok($$update public.promos set active = true where slug = 'staff-made'$$,
  'with a billboard place and its picture, it goes live');
select is(
  (select e -> 'placements' from jsonb_array_elements(public.active_promos()) as e where e ->> 'slug' = 'staff-made'),
  '["billboard"]'::jsonb,
  'a place shows only with its picture (no shop board picture yet)'
);
select is(
  (select count(*)::int from public.promo_audit_events
    where promo_id = (select id from public.promos where slug = 'staff-made') and action = 'placement_on'),
  2,
  'each place switched on is audited'
);

-- ── A school's own livery promotion ────────────────────────────────────
insert into public.advertisers (name, kind, school_id) values ('Test School A', 'school', pg_temp.w('school_a')::uuid);
select throws_ok(
  format($$insert into public.promos (advertiser_id, slug, title, kind, use_school_livery) values (%L, 'borrow', 'Borrow', 'livery', true)$$,
    pg_temp.company()),
  'P0001', 'not_school_advertiser',
  'a company cannot borrow a school''s livery'
);
insert into public.school_liveries (school_id, label, base_color, rail, paint, marks, status, published_at)
values (pg_temp.w('school_a')::uuid, 'live', '#ffffff', '{"gold": "#f4a20c", "red": "#e3271b"}',
        jsonb_build_object('saloon', jsonb_build_object(
          'hi', pg_temp.w('school_a') || '/livery/' || pg_temp.hex(11) || '.webp',
          'lo', pg_temp.w('school_a') || '/livery/' || pg_temp.hex(12) || '.webp')),
        jsonb_build_object('full', pg_temp.w('school_a') || '/livery/' || pg_temp.hex(13) || '.webp',
                           'mono', pg_temp.w('school_a') || '/livery/' || pg_temp.hex(14) || '.webp'),
        'live', now());
update public.promos set active = false where slug = 'l3';
insert into public.promos (advertiser_id, slug, title, kind, use_school_livery, active)
select id, 'school-a-own', 'School A', 'livery', true, true from public.advertisers where school_id = pg_temp.w('school_a')::uuid;
select is(
  (select row(e #>> '{media,wrap,lo}', e #>> '{school,name}')::text
     from jsonb_array_elements(public.active_promos()) as e where e ->> 'slug' = 'school-a-own'),
  row('school-media/' || pg_temp.w('school_a') || '/livery/' || pg_temp.hex(12) || '.webp', 'Test School A')::text,
  'a school''s promotion wears its live livery and names the school'
);

-- ── Archived advertisers, delete ───────────────────────────────────────
select lives_ok(
  format($$select tests.run_as(%L, 'update public.advertisers set archived_at = now() where name = ''Savanna Test Tyres'' returning name')$$, pg_temp.w('staff')),
  'staff archive an advertiser'
);
select is(
  (select count(*)::int from public.promos where advertiser_id = pg_temp.company() and active),
  0,
  'its promotions are switched off'
);
select ok(not pg_temp.shown('staff-made') and not pg_temp.shown('l1'), 'and no longer shown');
select ok(pg_temp.shown('school-a-own'), 'other advertisers'' promotions still are');
select is(
  tests.sqlstate_as(pg_temp.w('staff'), $$delete from public.promos where slug = 'l1'$$),
  'P0001',
  'a promotion that has been on is never deleted (archive it)'
);
select tests.run_as(pg_temp.w('staff'), format(
  $$insert into public.promos (advertiser_id, slug, title, kind) select id, 'draft-only', 'Draft', 'ad' from public.advertisers where school_id = %L returning slug$$,
  pg_temp.w('school_a')));
select lives_ok(
  format($$select tests.run_as(%L, 'delete from public.promos where slug = ''draft-only'' returning slug')$$, pg_temp.w('staff')),
  'one never switched on can be deleted'
);
select is(
  (select count(*)::int from public.promo_audit_events where action = 'promo_deleted' and from_values ->> 'slug' = 'draft-only'),
  1,
  'and its deletion stays in the audit'
);

select * from finish();
rollback;
