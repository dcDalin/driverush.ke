-- ===================================================
-- pgTAP: what a school sees of its students' practice (owner, 2026-11-30)
-- ===================================================
-- The roster (branch scope, search, filters, sorts, pages), one student's
-- page (not found outside the caller's branches, "done before joining"),
-- the class overview and its alerts, and the dashboard's live message.
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(28);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;
create function pg_temp.ev(p_kind text, p_fields jsonb) returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'kind', p_kind,
                            'at', (extract(epoch from now()) * 1000)::bigint,
                            'track', pg_temp.w('track_a1')) || p_fields
$$;
create function pg_temp.as_(p_who text, p_sql text) returns text language sql as $$
  select tests.value_as(pg_temp.w(p_who), p_sql)
$$;

-- Both A students joined and paid yesterday (practice now counts on them).
update public.learner_subscriptions set starts_at = now() - interval '1 day'
 where track_id in (pg_temp.w('track_a1')::uuid, pg_temp.w('track_a2')::uuid);
update public.school_student_links set starts_at = now() - interval '1 day'
 where id in (pg_temp.w('link_a1')::uuid, pg_temp.w('link_a2')::uuid);

-- Learner A1 reads every level before the first driving task, then fails it
-- three times: stuck there. Learner A2 never practises.
create temp table first_drive as
  select id, challenge_id, position from public.catalog_levels
   where kind = 'drive' and retired_at is null order by position limit 1;
select private.ingest_learner_events(pg_temp.w('learner_a1')::uuid, now(),
  (select jsonb_agg(pg_temp.ev('level_completed', jsonb_build_object('level', l.id)))
     from public.catalog_levels as l
    where l.retired_at is null and l.kind not in ('mock', 'drive')
      and l.position < (select position from first_drive))
  || (select jsonb_agg(pg_temp.ev('task_attempt', jsonb_build_object(
        'challenge', (select challenge_id from first_drive),
        'payload', '{"context": "level", "outcome": "missed", "stars": 0, "score": 0, "ms": 30000,
                     "faults": [{"rule": "kerb", "sev": "serious"}]}'::jsonb)))
        from generate_series(1, 3))
  || jsonb_build_array(pg_temp.ev('practice_time', '{"payload": {"surface": "board", "seconds": 900}}')),
  now(), false);

-- A board lesson is board practice: on a school pass it counts on that
-- school's track, never the own track (only theory lessons go there).
select is((select lp.status::text from public.learner_level_progress as lp
            where lp.track_id = pg_temp.w('track_a1')::uuid
              and lp.level_id = (select l.id from public.catalog_levels as l
                                  where l.course_id = 'board' and l.kind = 'lesson' and l.retired_at is null
                                  order by l.position limit 1)),
  'completed', 'a board lesson finished on a school pass counts on the school''s track');

-- ── The roster ─────────────────────────────────────────────────────────
select is(pg_temp.as_('owner_a', format('select count(*) from public.school_roster(%L)', pg_temp.w('school_a'))), '2',
  'the owner sees every enrolled student');
select is(pg_temp.as_('admin_a1', format('select count(*) from public.school_roster(%L)', pg_temp.w('school_a'))), '2',
  'a branch admin sees every branch (an admin runs the whole school)');
select is(pg_temp.as_('admin_a1', format('select count(*) from public.school_roster(%L, %L)', pg_temp.w('school_a'), pg_temp.w('a2'))), '1',
  'asking for another branch filters to it');
select is(tests.sqlstate_as(pg_temp.w('admin_b1'), format('select count(*) from public.school_roster(%L)', pg_temp.w('school_a'))), '42501',
  'another school''s admin is refused');
select is(pg_temp.as_('admin_ab', format('select count(*) from public.school_roster(%L)', pg_temp.w('school_b'))), '1',
  'an admin of two schools sees each school''s own students');
select is(pg_temp.as_('owner_a', format('select string_agg(total_count::text, '','') from public.school_roster(%L, p_limit => 1)', pg_temp.w('school_a'))), '2',
  'a page of one still says how many matched in all');
select is(pg_temp.as_('owner_a', format('select count(*) from public.school_roster(%L, p_limit => 1, p_offset => 1)', pg_temp.w('school_a'))), '1',
  'and the next page has the other');
select is(pg_temp.as_('owner_a', format($$select count(*) from public.school_roster(%L, p_search => split_part(%L, '@', 1))$$,
  pg_temp.w('school_a'), (select email from auth.users where id = pg_temp.w('learner_a1')::uuid))), '1',
  'search finds a student by their email');
select is(pg_temp.as_('owner_a', format($$select count(*) from public.school_roster(%L, p_search => '%%')$$, pg_temp.w('school_a'))), '0',
  'a % in the search is a character, not a wildcard');
select is(pg_temp.as_('owner_a', format($$select string_agg(link_id::text, ',') from public.school_roster(%L, p_filter => 'stuck')$$, pg_temp.w('school_a'))),
  pg_temp.w('link_a1'), 'stuck: the student failing their next driving task');
select is(pg_temp.as_('owner_a', format($$select string_agg(link_id::text, ',') from public.school_roster(%L, p_filter => 'inactive')$$, pg_temp.w('school_a'))),
  pg_temp.w('link_a2'), 'inactive: the student who has not practised');
select is(pg_temp.as_('owner_a', format($$select count(*) from public.school_roster(%L, p_filter => 'ready')$$, pg_temp.w('school_a'))), '0',
  'ready: nobody yet');
select is(pg_temp.as_('owner_a', format($$select (array_agg(link_id))[1]::text from public.school_roster(%L, p_sort => 'readiness')$$, pg_temp.w('school_a'))),
  pg_temp.w('link_a1'), 'sorted by readiness, the furthest first');
select is(pg_temp.as_('owner_a', format($$select (readiness > 0 and total_seconds = 900 and stuck_level_title is not null)::text
                                          from public.school_roster(%L) where link_id = %L$$, pg_temp.w('school_a'), pg_temp.w('link_a1'))),
  'true', 'each row has readiness, time practised and where they are stuck');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format($$select count(*) from public.school_roster(%L, p_filter => 'everyone')$$, pg_temp.w('school_a'))),
  '22023', 'an unknown filter is refused');
select is(pg_temp.as_('staff', format('select count(*) from public.school_roster(%L)', pg_temp.w('school_a'))), '2',
  'DriveRush staff read every student (read-only, in the console)');

-- ── One student ────────────────────────────────────────────────────────
-- A level saved on the phone, with no date: done before joining.
insert into public.learner_progress (user_id, track_id, store, data)
values (pg_temp.w('learner_a1')::uuid, pg_temp.w('track_a1')::uuid, 'board',
        jsonb_build_object('json', jsonb_build_object('state', jsonb_build_object('learned',
          (select jsonb_agg('lv:' || id) from (select id from public.catalog_levels
             where kind = 'slides' and retired_at is null and position > (select position from first_drive)
             order by position limit 1) as x)))));
create temp table detail as
  select tests.value_as(pg_temp.w('admin_a1'), format('select public.school_student_detail(%L, %L)',
    pg_temp.w('school_a'), pg_temp.w('link_a1')))::jsonb as d;
select ok(jsonb_array_length((select d -> 'units' from detail)) > 0, 'a student''s page has the course unit by unit');
select is((select d #>> '{summary,stuck_level_title}' from detail), (select title from public.catalog_levels where id = (select id from first_drive)),
  'it says where they are stuck');
select is((select count(*)::int from detail, jsonb_array_elements(d -> 'units') as u, jsonb_array_elements(u -> 'levels') as l
            where (l ->> 'before_joining')::boolean), 1, 'a level brought from before joining says so');
select is((select d #>> '{faults,0,rule}' from detail), 'kerb', 'and their mistakes by road rule');
select ok(tests.value_as(pg_temp.w('admin_a1'), format('select public.school_student_detail(%L, %L)', pg_temp.w('school_a'), pg_temp.w('link_a2'))) is not null,
  'a branch admin opens a student of another branch');
select is(tests.sqlstate_as(pg_temp.w('admin_ab'), format('select public.school_student_detail(%L, %L)', pg_temp.w('school_a'), pg_temp.w('link_b'))),
  'P0002', 'an admin of two schools cannot open school B''s student through school A');
select is(tests.sqlstate_as(pg_temp.w('owner_a'), format('select public.school_student_detail(%L, %L)', pg_temp.w('school_a'), pg_temp.w('link_b'))),
  'P0002', 'another school''s student is not found');

-- ── The class ──────────────────────────────────────────────────────────
create temp table overview as
  select tests.value_as(pg_temp.w('owner_a'), format('select public.school_class_overview(%L)', pg_temp.w('school_a')))::jsonb as o;
select is((select format('%s/%s/%s/%s', o ->> 'enrolled', o ->> 'practised_week', o ->> 'stuck', o ->> 'inactive') from overview),
  '2/1/1/1', 'the class: two enrolled, one practised, one stuck, one not practising');
select is((select string_agg(a ->> 'kind', ',' order by ord) from overview, jsonb_array_elements(o -> 'alerts') with ordinality as x(a, ord)),
  'stuck,inactive', 'the alerts put stuck first');
select is((select o #>> '{mistakes,0,rule}' from overview), 'kerb', 'and the commonest mistake');

-- ── Live ───────────────────────────────────────────────────────────────
select ok((select broadcast_at is not null from public.learner_track_summary where track_id = pg_temp.w('track_a1')::uuid),
  'practice on a school''s track tells its dashboard');

select * from finish();
rollback;
