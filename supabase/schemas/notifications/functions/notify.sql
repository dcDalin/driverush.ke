-- ===================================================
-- FUNCTIONS: notifications (owner, 2026-11-30)
-- ===================================================
-- Made in the database, never by a client: an audit event routes itself to
-- the people it concerns (private.route_audit_event), daily jobs add what
-- time brings (private.notify_daily). private.notify applies the person's
-- preferences, writes one row, and tells their phone at once over their own
-- private realtime topic (user:<id>), which no client can send to.

-- Keeps the kinds in step with the code (supabase/catalog/notification-
-- kinds.json): adds and updates them, retires those taken out (never
-- deleted: notifications and preferences point at them). Safe to run twice.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the *_notification_kinds.sql migrations (npm run notifications:build), the full seed's reset
create or replace function private.notification_kinds_sync(p_kinds jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_upserted integer;
  v_retired integer;
begin
  if jsonb_typeof(p_kinds) <> 'array' then
    raise exception 'bad_kinds' using errcode = '22023';
  end if;
  insert into public.notification_kinds
    (key, audience, category, default_in_app, default_email, default_push, roles, label, description,
     retired_at, updated_at)
  select k ->> 'key', k ->> 'audience', k ->> 'category',
         (k ->> 'default_in_app')::boolean, (k ->> 'default_email')::boolean,
         coalesce((k ->> 'default_push')::boolean, false),
         coalesce(array(select jsonb_array_elements_text(k -> 'roles'))::public.school_role[], '{}'),
         k ->> 'label', k ->> 'description', null, now()
    from jsonb_array_elements(p_kinds) as k
  on conflict (key) do update
    set audience = excluded.audience, category = excluded.category,
        default_in_app = excluded.default_in_app, default_email = excluded.default_email,
        default_push = excluded.default_push, roles = excluded.roles, label = excluded.label, description = excluded.description,
        retired_at = null, updated_at = now();
  get diagnostics v_upserted = row_count;
  update public.notification_kinds
     set retired_at = now(), updated_at = now()
   where retired_at is null
     and key not in (select k ->> 'key' from jsonb_array_elements(p_kinds) as k);
  get diagnostics v_retired = row_count;
  return jsonb_build_object('kinds', v_upserted, 'retired', v_retired);
end;
$$;

-- Whether a kind is on for a person in the app and by email: their switch
-- for this school, else their switch everywhere, else the kind's default.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.notify
create or replace function private.notification_switches(p_user uuid, p_kind text, p_school_id uuid)
returns table (in_app boolean, email boolean, push boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(ps.in_app, pg.in_app, k.default_in_app),
         coalesce(ps.email, pg.email, k.default_email),
         coalesce(ps.push, pg.push, k.default_push)
    from public.notification_kinds as k
    left join public.notification_preferences as ps
      on ps.user_id = p_user and ps.kind = k.key and p_school_id is not null and ps.school_id = p_school_id
    left join public.notification_preferences as pg
      on pg.user_id = p_user and pg.kind = k.key and pg.school_id is null
   where k.key = p_kind and k.retired_at is null;
$$;

-- The people of a school a school kind is for, by role and by how much of
-- the school each hears (notification_scopes): all, mine (their branches
-- and the students they added: the admin who enrolled a student always
-- hears about them unless they chose none), or none. Owners default to
-- all, admins to mine (owner, 2026-11-30: not 50 admins told everything).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.route_audit_event, private.notify_daily
create or replace function private.notify_school_people(
  p_school_id uuid,
  p_branch_id uuid,
  p_link_id uuid,
  p_roles public.school_role[]
)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id
    from public.school_members as m
    left join public.notification_scopes as sc
      on sc.user_id = m.user_id and sc.school_id = p_school_id
   where m.school_id = p_school_id
     and m.role = any (p_roles)
     and case coalesce(sc.scope, case when m.role = 'owner' then 'all' else 'mine' end)
           when 'none' then false
           when 'all' then true
           else m.role = 'owner'
                or p_branch_id is null
                or exists (select 1 from public.school_member_branches as mb
                            where mb.member_id = m.id and mb.branch_id = p_branch_id)
                or (p_link_id is not null and exists (
                      select 1 from public.school_student_links as l
                       where l.id = p_link_id and l.added_by = m.user_id))
         end;
$$;

-- Tells one person one thing, if their preferences want it: a row (hidden
-- from the bell when only its email is on), and a live message on their own
-- topic. Never the person who did it. The same dedupe key twice is one
-- notification (a job run twice); a class added at once is one, counted.
-- Returns the notification, or null when nothing was made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; only other functions call it)
-- Callers: private.route_audit_event, private.notify_daily
create or replace function private.notify(
  p_recipient uuid,
  p_kind text,
  p_school_id uuid,
  p_params jsonb,
  p_path text,
  p_dedupe text,
  p_actor uuid default null,
  p_event uuid default null,
  p_link uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_in_app boolean;
  v_email boolean;
  v_push boolean;
  v_id uuid;
  v_new boolean := true;
begin
  if p_recipient is null or p_recipient is not distinct from p_actor then
    return null;
  end if;
  select s.in_app, s.email, s.push into v_in_app, v_email, v_push
    from private.notification_switches(p_recipient, p_kind, p_school_id) as s;
  -- Unsubscribed from all emails (owner, 2026-12-21): no email, whatever
  -- the kind's switch says.
  if coalesce(v_email, false) and private.emails_off_for(p_recipient) then
    v_email := false;
  end if;
  -- One channel out (owner, 2026-12-12): push to a phone that allowed it,
  -- else email.
  v_push := coalesce(v_push, false) and private.push_ready(p_recipient);
  if v_push then
    v_email := false;
  end if;
  if not coalesce(v_in_app, false) and not coalesce(v_email, false) and not v_push then
    return null;
  end if;

  if p_dedupe like 'bulk:%' then
    -- A class added at once: one notification, its count going up.
    insert into public.notifications as n
      (recipient_id, kind, school_id, actor_id, audit_event_id, student_link_id,
       params, path, dedupe_key, email_state, push_state, archived_at)
    values (p_recipient, p_kind, p_school_id, p_actor, p_event, p_link,
            coalesce(p_params, '{}'::jsonb) || jsonb_build_object('count', 1), p_path, p_dedupe,
            case when v_email then 'queued' else 'none' end,
            case when v_push then 'queued' else 'none' end,
            case when v_in_app then null else clock_timestamp() end)
    on conflict (recipient_id, dedupe_key) do update
      set params = n.params || jsonb_build_object('count', coalesce((n.params ->> 'count')::integer, 1) + 1)
    -- xmax 0: a new row (the first of the class), not the count going up.
    returning n.id, (n.xmax = 0) into v_id, v_new;
  else
    insert into public.notifications
      (recipient_id, kind, school_id, actor_id, audit_event_id, student_link_id,
       params, path, dedupe_key, email_state, push_state, archived_at)
    values (p_recipient, p_kind, p_school_id, p_actor, p_event, p_link,
            coalesce(p_params, '{}'::jsonb), p_path, p_dedupe,
            case when v_email then 'queued' else 'none' end,
            case when v_push then 'queued' else 'none' end,
            case when v_in_app then null else clock_timestamp() end)
    on conflict (recipient_id, dedupe_key) do nothing
    returning id into v_id;
  end if;

  -- By email or push: into the queue the Edge Function sends from. A
  -- missing queue (not set up yet) never stops the change that caused it.
  if v_id is not null and (v_email or v_push) and v_new then
    begin
      perform pgmq.send('notification_emails', jsonb_build_object('notification_id', v_id));
    exception when others then
      raise warning '[notify] email queue: % (sqlstate %)', sqlerrm, sqlstate;
    end;
  end if;

  if v_id is not null and v_in_app then
    -- Live, to their own private topic: just enough for the bell to read
    -- again. A broken realtime never stops the change that caused it.
    begin
      execute 'select realtime.send($1, $2, $3, $4)'
        using jsonb_build_object('id', v_id, 'kind', p_kind, 'school_id', p_school_id),
              'notification', 'user:' || p_recipient::text, true;
    exception when others then
      raise warning '[notify] realtime: % (sqlstate %)', sqlerrm, sqlstate;
    end;
  end if;
  return v_id;
end;
$$;

-- DriveRush staff (su and admins), for staff kinds.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.route_audit_event
create or replace function private.staff_people()
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct r.user_id from public.user_roles as r
   where r.role in ('driverush_su', 'driverush_admin');
$$;

-- A person's name for the words: their name, else their email.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.route_audit_event, private.notify_daily
create or replace function private.person_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p.full_name), ''), u.email::text)
    from auth.users as u
    left join public.profiles as p on p.id = u.id
   where u.id = p_user;
$$;

-- Routes one audit event to the people it concerns (an AFTER INSERT
-- trigger on school_audit_events, in the same transaction as the change).
-- Who hears what is in docs/notifications.md; the actor is never told of
-- their own doing.
--
-- Access:  trigger
-- Guard:   none (the grant is the gate)
-- Callers: trigger on school_audit_events
create or replace function private.route_audit_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school text;
  v_link public.school_student_links;
  v_student text;
  v_branch text;
  v_actor text;
  v_subject text;
  v_params jsonb;
  -- What a learner (or someone invited onto a team) is told: never who in
  -- the school did it, whose name may be their email (owner, 2026-12-01).
  v_learner_params jsonb;
  v_base text := '/school/' || new.school_id::text;
  v_dedupe text := 'ev:' || new.id::text;
  v_kind text;
  v_learner uuid;
  v_school_people public.school_role[] := array['owner', 'admin']::public.school_role[];
begin
  select s.name into v_school from public.schools as s where s.id = new.school_id;
  if new.student_link_id is not null then
    select * into v_link from public.school_student_links where id = new.student_link_id;
    v_student := coalesce(private.person_name(v_link.user_id), v_link.email::text);
  end if;
  select b.name into v_branch from public.school_branches as b where b.id = new.branch_id;
  v_actor := case when new.actor_role = 'staff' then 'DriveRush'
                  else private.person_name(new.actor_id) end;
  v_subject := coalesce(private.person_name(new.subject_user_id), new.detail ->> 'email');
  v_params := jsonb_strip_nulls(jsonb_build_object(
    'school', v_school, 'student', v_student, 'branch', v_branch, 'actor', v_actor,
    'admin', v_subject, 'ends', new.detail ->> 'ends_at',
    'price', (new.detail ->> 'price_kes')::integer, 'role', new.detail ->> 'role',
    'fee', nullif((new.detail ->> 'self_enrol_fee_kes')::integer, 0),
    -- A self-joined learner who left the branch: given the school's first.
    'assigned', nullif(new.detail ->> 'branch_choice' = 'assigned', false)));
  v_learner_params := v_params - 'actor';

  case new.action
    when 'student_invited' then
      perform private.notify(p.user_id, 'student_invited', new.school_id, v_params,
                             v_base || '/students?tab=manage',
                             coalesce('bulk:' || (new.detail ->> 'bulk'), v_dedupe),
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      -- A learner who already has an account with that email hears in the
      -- app too (they get the invite email in any case). Like the email, it
      -- opens the school's pay page (owner, 2026-12-11).
      select u.id into v_learner from auth.users as u
       where u.email::extensions.citext = v_link.email and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'school_invited_you', null, v_learner_params,
                             '/pass?invite=' || new.student_link_id::text,
                             'invite:' || new.student_link_id::text,
                             null, new.id, new.student_link_id);
    when 'learner_joined', 'pass_renewed' then
      v_kind := case when new.action = 'pass_renewed' then 'pass_renewed'
                     when new.detail ->> 'source' = 'school_code' then 'learner_self_joined'
                     else 'learner_joined' end;
      perform private.notify(p.user_id, v_kind, new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'pass_started', null, v_learner_params,
                             '/model-town-board/levels', v_dedupe, null, new.id, new.student_link_id);
    when 'student_enrolled' then
      -- A learner who joined by themselves, taken on as the school's own
      -- (owner, 2026-12-05): their next pass has no self-enrolment fee.
      perform private.notify(new.subject_user_id, 'enrolled_by_school', null, v_learner_params,
                             '/pass', v_dedupe, null, new.id, new.student_link_id);
    when 'student_moved' then
      perform private.notify(p.user_id, 'student_moved', new.school_id, v_params,
                             v_base || '/students/' || new.student_link_id::text, v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'moved_branch', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'student_released' then
      perform private.notify(p.user_id, 'student_released', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
      perform private.notify(new.subject_user_id, 'released_by_school', null, v_learner_params,
                             '/account/schools', v_dedupe, null, new.id, new.student_link_id);
    when 'learner_left' then
      perform private.notify(p.user_id, 'learner_left', new.school_id, v_params,
                             v_base || '/students?tab=manage', v_dedupe,
                             new.actor_id, new.id, new.student_link_id)
         from private.notify_school_people(new.school_id, new.branch_id, new.student_link_id, v_school_people) as p;
    when 'admin_invited' then
      -- Someone with an account sees the invite on the bell too.
      select u.id into v_learner from auth.users as u
       where u.email::text = new.detail ->> 'email' and u.email_confirmed_at is not null;
      perform private.notify(v_learner, 'team_invite', null,
                             v_learner_params || jsonb_build_object('role', 'admin'),
                             '/school?all', v_dedupe, null, new.id);
    when 'admin_joined', 'admin_declined', 'admin_left' then
      perform private.notify(p.user_id, new.action::text, new.school_id, v_params,
                             v_base || '/team', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'owner_changed' then
      perform private.notify(s.user_id, 'school_handed_over', new.school_id, v_params,
                             '/console/schools/' || new.school_id::text, v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_sent' then
      perform private.notify(s.user_id, 'bank_to_check', new.school_id, v_params,
                             '/console/payments', v_dedupe, new.actor_id, new.id)
         from private.staff_people() as s;
    when 'bank_reviewed' then
      perform private.notify(p.user_id,
                             case when (new.detail ->> 'approved')::boolean then 'bank_approved' else 'bank_refused' end,
                             new.school_id, v_params, v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'deal_set' then
      -- DriveRush set what it keeps of each pass (owner, 2026-12-03; a
      -- percentage since 2026-12-06): the owner hears, and reads it on the
      -- Agreement page.
      perform private.notify(p.user_id, 'deal_changed', new.school_id,
                             jsonb_strip_nulls(jsonb_build_object(
                               'school', v_school, 'actor', v_actor,
                               -- What DriveRush keeps in all: the deal and any live classes.
                               'percent', (new.detail ->> 'percent')::integer
                                          + coalesce((new.detail ->> 'live_percent')::integer, 0),
                               'starts', new.detail ->> 'starts_on', 'ends', new.detail ->> 'ends_on')),
                             v_base || '/agreement', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'live_set' then
      -- Live classes switched on or off (owner, 2026-12-18): staff's change
      -- goes to the owner, who accepts it on the Agreement page; the
      -- owner's own goes to DriveRush staff.
      if coalesce((new.detail ->> 'by_owner')::boolean, false) then
        perform private.notify(s.user_id, 'live_school_changed', new.school_id,
                               jsonb_strip_nulls(jsonb_build_object(
                                 'school', v_school, 'actor', v_actor,
                                 'on', (new.detail ->> 'on')::boolean,
                                 'live', (new.detail ->> 'live_percent')::integer)),
                               '/console/schools/' || new.school_id::text || '/payments',
                               v_dedupe, new.actor_id, new.id)
           from private.staff_people() as s;
      else
        perform private.notify(p.user_id, 'live_changed', new.school_id,
                               jsonb_strip_nulls(jsonb_build_object(
                                 'school', v_school, 'actor', v_actor,
                                 'on', (new.detail ->> 'on')::boolean,
                                 'live', (new.detail ->> 'live_percent')::integer,
                                 'percent', (new.detail ->> 'percent')::integer
                                            + coalesce((new.detail ->> 'live_percent')::integer, 0))),
                               v_base || '/live', v_dedupe, new.actor_id, new.id)
           from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
      end if;
    when 'bank_change_allowed' then
      -- DriveRush staff allowed an early bank change (owner, 2026-12-19):
      -- the owner hears, with the reason, and sends it from Passes.
      perform private.notify(p.user_id, 'bank_change_allowed', new.school_id,
                             jsonb_strip_nulls(jsonb_build_object(
                               'school', v_school, 'actor', v_actor,
                               'note', new.detail ->> 'note')),
                             v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['owner']::public.school_role[]) as p;
    when 'price_changed' then
      perform private.notify(p.user_id, 'price_changed', new.school_id, v_params,
                             v_base || '/passes', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    when 'branch_created', 'branch_updated' then
      perform private.notify(p.user_id, 'branch_changed', new.school_id, v_params,
                             v_base || '/branches', v_dedupe, new.actor_id, new.id)
         from private.notify_school_people(new.school_id, null, null, array['admin']::public.school_role[]) as p;
    else
      null;
  end case;
  return null;
end;
$$;

create trigger school_audit_events_notify
  after insert on public.school_audit_events
  for each row execute function private.route_audit_event();

-- ── Reads and settings for the signed-in person ─────────────────────────

-- The caller's notifications for the bell and the centre, newest first:
-- one school's, or all (p_school_id null), unread only if asked, a page
-- before a time (p_before) at most 50.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own rows)
-- Callers: the bell, /account/notifications (session)
create or replace function private.my_notifications(
  p_school_id uuid default null,
  p_unread_only boolean default false,
  p_before timestamptz default null,
  p_limit integer default 20,
  -- The last row's id with its time: rows made in one transaction share a
  -- time, so a page cut inside them goes on from this one, none skipped.
  p_before_id uuid default null
)
returns table (
  id uuid,
  kind text,
  school_id uuid,
  school_name text,
  params jsonb,
  path text,
  created_at timestamptz,
  read_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.school_id, s.name, n.params, n.path, n.created_at, n.read_at
    from public.notifications as n
    left join public.schools as s on s.id = n.school_id
   where n.recipient_id = auth.uid()
     and n.archived_at is null
     and (p_school_id is null or n.school_id = p_school_id)
     and (not coalesce(p_unread_only, false) or n.read_at is null)
     and (p_before is null
          or (n.created_at, n.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid)))
   order by n.created_at desc, n.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- How many unread the caller has, per school (null: their own, not a
-- school's), for the bells and the switcher.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own rows)
-- Callers: the bells, the school switcher (session)
create or replace function private.my_unread_counts()
returns table (school_id uuid, unread integer)
language sql
stable
security definer
set search_path = ''
as $$
  select n.school_id, count(*)::integer
    from public.notifications as n
   where n.recipient_id = auth.uid() and n.read_at is null and n.archived_at is null
   group by n.school_id;
$$;

-- Marks the caller's notifications read: these ids, or all (in one school,
-- or everywhere). Only ever the caller's own. Returns how many.
--
-- Access:  authenticated (anyone signed in; acts on the caller's rows)
-- Guard:   self (recipient_id = auth.uid())
-- Callers: the bell, /account/notifications (session)
create or replace function private.mark_notifications_read(
  p_ids uuid[] default null,
  p_school_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.notifications as n
     set read_at = clock_timestamp()
   where n.recipient_id = auth.uid()
     and n.read_at is null
     and (p_ids is null or n.id = any (p_ids))
     and (p_school_id is null or n.school_id = p_school_id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- What the caller may switch, with each switch as it is now: every kind
-- for them (school kinds only if they run a school, staff kinds only for
-- staff), everywhere and for each school they run.
--
-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own preferences)
-- Callers: /account/notifications/settings (session)
create or replace function private.my_notification_settings()
returns table (
  kind text,
  audience text,
  category text,
  label text,
  description text,
  school_id uuid,
  in_app boolean,
  email boolean,
  push boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with places as (
    -- Everywhere, and each school they run (for school kinds).
    select null::uuid as school_id
    union all
    select m.school_id from public.school_members as m where m.user_id = auth.uid()
  )
  select k.key, k.audience, k.category, k.label, k.description, pl.school_id, s.in_app, s.email, s.push
    from public.notification_kinds as k
    cross join places as pl
    cross join lateral private.notification_switches(auth.uid(), k.key, pl.school_id) as s
   where k.retired_at is null
     and auth.uid() is not null
     and case k.audience
           when 'school' then pl.school_id is not null
             and exists (select 1 from public.school_members as m
                          where m.user_id = auth.uid() and m.school_id = pl.school_id
                            and m.role = any (k.roles))
           when 'staff' then pl.school_id is null and private.is_staff()
           else pl.school_id is null
         end
   order by k.audience, k.category, k.key, pl.school_id nulls first;
$$;

-- Sets the caller's switches for a kind, everywhere (p_school_id null) or
-- for one school they run.
--
-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (their own preference; a school's only if they run it)
-- Callers: /account/notifications/settings (session)
create or replace function private.set_notification_preference(
  p_kind text,
  p_school_id uuid,
  p_in_app boolean,
  p_email boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.notification_kinds where key = p_kind and retired_at is null) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_school_id is not null and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.notification_preferences (user_id, kind, school_id, in_app, email, updated_at)
  values (auth.uid(), p_kind, p_school_id, coalesce(p_in_app, false), coalesce(p_email, false), now())
  on conflict (user_id, kind, coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set in_app = excluded.in_app, email = excluded.email, updated_at = now();
end;
$$;

-- Turns push on or off for a kind, everywhere (p_school_id null) or for one
-- school they run; the in-app and email switches stay as they are.
--
-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (their own preference; a school's only if they run it)
-- Callers: /account/notifications/settings (session)
create or replace function private.set_notification_push(p_kind text, p_school_id uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_in_app boolean;
  v_email boolean;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.notification_kinds where key = p_kind and retired_at is null) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_school_id is not null and not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select s.in_app, s.email into v_in_app, v_email
    from private.notification_switches(auth.uid(), p_kind, p_school_id) as s;
  insert into public.notification_preferences (user_id, kind, school_id, in_app, email, push, updated_at)
  values (auth.uid(), p_kind, p_school_id, coalesce(v_in_app, false), coalesce(v_email, false),
          coalesce(p_on, false), now())
  on conflict (user_id, kind, coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set push = excluded.push, updated_at = now();
end;
$$;

-- Sets how much of a school the caller hears: all, mine, or none.
--
-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (a school they run)
-- Callers: /account/notifications/settings (session)
create or replace function private.set_notification_scope(p_school_id uuid, p_scope text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_school_member(p_school_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_scope not in ('all', 'mine', 'none') then
    raise exception 'bad_scope' using errcode = '22023';
  end if;
  insert into public.notification_scopes (user_id, school_id, scope, updated_at)
  values (auth.uid(), p_school_id, p_scope, now())
  on conflict (user_id, school_id) do update set scope = excluded.scope, updated_at = now();
end;
$$;

-- Public wrappers (security invoker; the private bodies read the caller).

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own rows)
-- Callers: the bell, /account/notifications (session)
create or replace function public.my_notifications(
  p_school_id uuid default null,
  p_unread_only boolean default false,
  p_before timestamptz default null,
  p_limit integer default 20,
  p_before_id uuid default null
)
returns table (
  id uuid,
  kind text,
  school_id uuid,
  school_name text,
  params jsonb,
  path text,
  created_at timestamptz,
  read_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_notifications(p_school_id, p_unread_only, p_before, p_limit, p_before_id);
$$;

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own rows)
-- Callers: the bells, the school switcher (session)
create or replace function public.my_unread_counts()
returns table (school_id uuid, unread integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_unread_counts();
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's rows)
-- Guard:   self (recipient_id = auth.uid())
-- Callers: the bell, /account/notifications (session)
create or replace function public.mark_notifications_read(
  p_ids uuid[] default null,
  p_school_id uuid default null
)
returns integer
language sql
security invoker
set search_path = ''
as $$
  select private.mark_notifications_read(p_ids, p_school_id);
$$;

-- Access:  authenticated (anyone signed in; answers for the caller)
-- Guard:   self (the caller's own preferences)
-- Callers: /account/notifications/settings (session)
create or replace function public.my_notification_settings()
returns table (
  kind text,
  audience text,
  category text,
  label text,
  description text,
  school_id uuid,
  in_app boolean,
  email boolean,
  push boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.my_notification_settings();
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (their own preference; a school's only if they run it)
-- Callers: /account/notifications/settings (session)
create or replace function public.set_notification_preference(
  p_kind text,
  p_school_id uuid,
  p_in_app boolean,
  p_email boolean
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_notification_preference(p_kind, p_school_id, p_in_app, p_email);
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (their own preference; a school's only if they run it)
-- Callers: /account/notifications/settings (session)
create or replace function public.set_notification_push(p_kind text, p_school_id uuid, p_on boolean)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_notification_push(p_kind, p_school_id, p_on);
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own row)
-- Guard:   self (a school they run)
-- Callers: /account/notifications/settings (session)
create or replace function public.set_notification_scope(p_school_id uuid, p_scope text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_notification_scope(p_school_id, p_scope);
$$;

revoke all on function private.notification_kinds_sync(jsonb) from public;
revoke all on function private.notification_switches(uuid, text, uuid) from public;
revoke all on function private.notify_school_people(uuid, uuid, uuid, public.school_role[]) from public;
revoke all on function private.notify(uuid, text, uuid, jsonb, text, text, uuid, uuid, uuid) from public;
revoke all on function private.staff_people() from public;
revoke all on function private.person_name(uuid) from public;
revoke all on function private.route_audit_event() from public;
revoke all on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) from public;
revoke all on function private.my_unread_counts() from public;
revoke all on function private.mark_notifications_read(uuid[], uuid) from public;
revoke all on function private.my_notification_settings() from public;
revoke all on function private.set_notification_preference(text, uuid, boolean, boolean) from public;
revoke all on function private.set_notification_scope(uuid, text) from public;
revoke all on function private.set_notification_push(text, uuid, boolean) from public;
revoke all on function public.set_notification_push(text, uuid, boolean) from public;
revoke all on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) from public;
revoke all on function public.my_unread_counts() from public;
revoke all on function public.mark_notifications_read(uuid[], uuid) from public;
revoke all on function public.my_notification_settings() from public;
revoke all on function public.set_notification_preference(text, uuid, boolean, boolean) from public;
revoke all on function public.set_notification_scope(uuid, text) from public;
grant execute on function private.notification_kinds_sync(jsonb) to service_role;
grant execute on function private.notification_switches(uuid, text, uuid) to service_role;
grant execute on function private.notify_school_people(uuid, uuid, uuid, public.school_role[]) to service_role;
grant execute on function private.notify(uuid, text, uuid, jsonb, text, text, uuid, uuid, uuid) to service_role;
grant execute on function private.staff_people() to service_role;
grant execute on function private.person_name(uuid) to service_role;
grant execute on function private.route_audit_event() to service_role;
grant execute on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) to service_role;
grant execute on function private.my_unread_counts() to service_role;
grant execute on function private.mark_notifications_read(uuid[], uuid) to service_role;
grant execute on function private.my_notification_settings() to service_role;
grant execute on function private.set_notification_preference(text, uuid, boolean, boolean) to service_role;
grant execute on function private.set_notification_scope(uuid, text) to service_role;
grant execute on function private.set_notification_push(text, uuid, boolean) to service_role;
grant execute on function public.set_notification_push(text, uuid, boolean) to service_role;
grant execute on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) to service_role;
grant execute on function public.my_unread_counts() to service_role;
grant execute on function public.mark_notifications_read(uuid[], uuid) to service_role;
grant execute on function public.my_notification_settings() to service_role;
grant execute on function public.set_notification_preference(text, uuid, boolean, boolean) to service_role;
grant execute on function public.set_notification_scope(uuid, text) to service_role;

comment on function private.notification_kinds_sync(jsonb) is
  'Keeps notification_kinds in step with the code: upserts, retires those taken out (never deletes).';
comment on function private.notification_switches(uuid, text, uuid) is
  'In-app, email and push for a person and kind: their school switch, else everywhere, else the default.';
comment on function private.set_notification_push(text, uuid, boolean) is
  'Turns push on or off for the caller and a kind, everywhere or for one school they run.';
comment on function public.set_notification_push(text, uuid, boolean) is
  'The app''s way in to set_notification_push.';
comment on function private.notify_school_people(uuid, uuid, uuid, public.school_role[]) is
  'The people of a school a school kind reaches, by role and scope (all, mine, none).';
comment on function private.notify(uuid, text, uuid, jsonb, text, text, uuid, uuid, uuid) is
  'Tells one person one thing if their preferences want it: a row, and a live message on user:<id>.';
comment on function private.staff_people() is 'DriveRush su and admins.';
comment on function private.person_name(uuid) is 'A person''s name, else their email.';
comment on function private.route_audit_event() is
  'Routes an audit event to the people it concerns (trigger on school_audit_events).';
comment on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) is
  'The caller''s notifications, newest first.';
comment on function private.my_unread_counts() is 'The caller''s unread, per school.';
comment on function private.mark_notifications_read(uuid[], uuid) is
  'Marks the caller''s own notifications read.';
comment on function private.my_notification_settings() is
  'Every kind the caller may switch, with its switches now, everywhere and per school.';
comment on function private.set_notification_preference(text, uuid, boolean, boolean) is
  'Sets the caller''s in-app and email switches for a kind.';
comment on function private.set_notification_scope(uuid, text) is
  'Sets how much of a school the caller hears.';
comment on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) is 'The caller''s notifications.';
comment on function public.my_unread_counts() is 'The caller''s unread, per school.';
comment on function public.mark_notifications_read(uuid[], uuid) is 'Mark the caller''s notifications read.';
comment on function public.my_notification_settings() is 'The caller''s notification switches.';
comment on function public.set_notification_preference(text, uuid, boolean, boolean) is 'Set a notification switch.';
comment on function public.set_notification_scope(uuid, text) is 'Set how much of a school the caller hears.';
