-- ===================================================
-- pgTAP: the everyday reads stay fast as old learners fade away
-- ===================================================
-- (owner, 2026-11-30) A school that has run for years: 5,000 students, most
-- of them past (passes ended long ago, invites lapsed), thousands of
-- notifications and audit events. Each query the app runs every day must
-- reach its rows through an index, never by reading every row: the
-- dashboard's current students, the daily notifications' ranges, the bell,
-- the activity page and a student's history, and the prunes.
-- Plans are read with EXPLAIN (no ANALYZE), after ANALYZE of the tables.
--
-- Everything runs in one rolled-back transaction.
-- ===================================================
begin;

select plan(14);

create temp table w as select tests.make_world() as j;
create function pg_temp.w(k text) returns text language sql as $$ select j ->> k from w $$;

-- The plan of a query, as text.
create function pg_temp.plan(p_query text) returns text language plpgsql as $$
declare
  v_line text;
  v_plan text := '';
begin
  for v_line in execute 'explain (costs off) ' || p_query loop
    v_plan := v_plan || v_line || E'\n';
  end loop;
  return v_plan;
end;
$$;
-- Whether it reads through the index, and never scans the whole table.
create function pg_temp.indexed(p_query text, p_index text, p_table text) returns boolean language sql as $$
  select pg_temp.plan(p_query) ~ p_index and pg_temp.plan(p_query) !~ ('Seq Scan on ' || p_table)
$$;

-- ── A school with years behind it ──────────────────────────────────────
-- 1,200 learners who paid (a pass each, mostly ended long ago; 100 running).
create temp table perf as
  select n, gen_random_uuid() as id from generate_series(1, 1200) as n;
insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at)
select id, format('perf-%s@performance.test', n), 'authenticated', 'authenticated',
       jsonb_build_object('full_name', 'Perf ' || n), now()
  from perf;
insert into public.learner_tracks (user_id, school_id)
select id, pg_temp.w('school_a')::uuid from perf;
insert into public.learner_subscriptions (user_id, track_id, plan_id, starts_at, ends_at, source)
select p.id, t.id, (select id from public.plans where code = 'school_pass'),
       case when p.n <= 100 then now() - interval '10 days'
            else now() - make_interval(days => 120 + p.n % 900) end,
       case when p.n <= 100 then now() + interval '50 days'
            else now() - make_interval(days => 60 + p.n % 900) end,
       'grant'
  from perf as p
  join public.learner_tracks as t on t.user_id = p.id and t.school_id = pg_temp.w('school_a')::uuid;
insert into public.school_student_links (school_id, branch_id, email, user_id, status, starts_at, added_by, added_at)
select pg_temp.w('school_a')::uuid, pg_temp.w('a1')::uuid, format('perf-%s@performance.test', n), id,
       'active', now() - make_interval(days => 120 + n % 900), pg_temp.w('owner_a')::uuid,
       now() - make_interval(days => 121 + n % 900)
  from perf;
-- 3,800 invites, nearly all lapsed long ago.
insert into public.school_student_links (school_id, branch_id, email, status, added_by, added_at, expires_at, last_sent_at)
select pg_temp.w('school_a')::uuid, pg_temp.w('a1')::uuid, format('invite-%s@performance.test', n), 'pending',
       pg_temp.w('owner_a')::uuid, now() - make_interval(days => 40 + n % 700),
       now() - make_interval(days => 10 + n % 700), now() - make_interval(days => 40 + n % 700)
  from generate_series(1, 3800) as n;
-- Their summaries: quiet and ready on days spread over years.
insert into public.learner_track_summary (track_id, user_id, school_id, last_active_at, ready_at)
select t.id, t.user_id, t.school_id, now() - make_interval(days => p.n % 900), now() - make_interval(days => 5 + p.n % 900)
  from perf as p join public.learner_tracks as t on t.user_id = p.id and t.school_id is not null
on conflict (track_id) do update set last_active_at = excluded.last_active_at, ready_at = excluded.ready_at;
-- 6,000 notifications and 5,000 audit events.
insert into public.notifications (recipient_id, kind, school_id, params, path, dedupe_key, created_at, read_at)
select p.id, 'learner_joined', pg_temp.w('school_a')::uuid, '{}', '/school', 'perf-' || g || '-' || p.n,
       now() - make_interval(days => (p.n + g) % 400),
       case when (p.n + g) % 3 = 0 then null else now() - make_interval(days => (p.n + g) % 400) end
  from perf as p cross join generate_series(1, 5) as g;
insert into public.school_audit_events (school_id, branch_id, actor_id, actor_role, action, student_link_id, occurred_at)
select l.school_id, l.branch_id, pg_temp.w('owner_a')::uuid, 'owner', 'student_invited', l.id, l.added_at
  from public.school_student_links as l where l.school_id = pg_temp.w('school_a')::uuid;

analyze public.school_student_links, public.learner_subscriptions, public.learner_track_summary,
        public.notifications, public.school_audit_events, public.learner_tracks;

select ok((select pass_ends_at from public.school_student_links
            where email = 'perf-1@performance.test') = now() + interval '50 days',
  'each enrolment carries its pass''s end (the trigger at scale)');

-- ── The dashboard: current students only ───────────────────────────────
select ok(pg_temp.indexed(format($$
  select id from public.school_student_links
   where school_id = %L
     and ((status = 'pending' and expires_at > now() - interval '30 days')
       or (status = 'active' and pass_ends_at > now() - interval '30 days'))
$$, pg_temp.w('school_a')), 'school_student_links_current_(active|pending)_idx', 'school_student_links'),
  'the dashboard''s current students: two index ranges, not 5,000 rows');
select ok(pg_temp.indexed(format($$
  select l.id from public.school_student_links as l
   where l.school_id = %L and l.status = 'active'
     and l.pass_ends_at > now() - private.past_after()
$$, pg_temp.w('school_a')), 'school_student_links_current_active_idx', 'school_student_links'),
  'the progress lists'' current enrolments (school_progress_rows'' filter)');
select is(tests.value_as(pg_temp.w('owner_a'), format(
  $$select count(*) from public.school_roster(%L, p_limit => 1000) where email like 'perf-%%'$$,
  pg_temp.w('school_a'))), '100',
  'and the roster lists the 100 running, not the 1,100 past');

-- ── The daily notifications: today's ranges ────────────────────────────
select ok(pg_temp.indexed($$
  select id from public.learner_subscriptions
   where status = 'active'
     and ((ends_at >= now() + interval '6 days' and ends_at < now() + interval '7 days')
       or (ends_at >= now() and ends_at < now() + interval '1 day'))
$$, 'learner_subscriptions_ending_idx', 'learner_subscriptions'),
  'passes ending in a week or a day: a range on the end');
select ok(pg_temp.indexed($$
  select track_id from public.learner_track_summary
   where school_id is not null
     and last_active_at >= now() - interval '8 days' and last_active_at < now() - interval '7 days'
$$, 'learner_track_summary_school_quiet_idx', 'learner_track_summary'),
  'students who went quiet yesterday: a range on the day');
select ok(pg_temp.indexed($$
  select track_id from public.learner_track_summary
   where school_id is not null and ready_at >= now() - interval '1 day' and ready_at < now()
$$, 'learner_track_summary_school_ready_idx', 'learner_track_summary'),
  'students who became ready yesterday: a range on the day');
select ok(private.notify_daily() >= 0, 'the daily job runs over all of it');

-- ── The bell ───────────────────────────────────────────────────────────
select ok(pg_temp.indexed(format($$
  select n.school_id, count(*) from public.notifications as n
   where n.recipient_id = %L and n.read_at is null and n.archived_at is null
   group by n.school_id
$$, (select id from perf where n = 7)), 'notifications_unread_idx', 'notifications'),
  'the unread count reads only the person''s unread');
select ok(pg_temp.indexed(format($$
  select id from public.notifications where recipient_id = %L order by created_at desc limit 20
$$, (select id from perf where n = 7)), 'notifications_recipient_idx', 'notifications'),
  'a page of the person''s notifications, newest first');

-- ── The activity page and a student's history ──────────────────────────
select ok(pg_temp.indexed(format($$
  select id from public.school_audit_events where school_id = %L order by occurred_at desc limit 25
$$, pg_temp.w('school_a')), 'school_audit_events_school_idx', 'school_audit_events'),
  'a page of the school''s activity, newest first');
select ok(pg_temp.indexed(format($$
  select id from public.school_audit_events where student_link_id = %L order by occurred_at
$$, (select id from public.school_student_links where email = 'perf-7@performance.test')),
  'school_audit_events_link_idx', 'school_audit_events'),
  'one student''s history');

-- ── The prunes ─────────────────────────────────────────────────────────
select ok(pg_temp.plan($$
  select id from public.notifications
   where created_at < now() - interval '90 days' and read_at is not null
   limit 5000
$$) !~ 'Sort', 'the notifications prune takes a batch without sorting the table');
select ok(private.prune_notifications(now(), 500) > 0, 'and it deletes in batches');

select * from finish();
rollback;
