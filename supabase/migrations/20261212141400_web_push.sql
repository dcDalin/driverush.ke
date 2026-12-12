-- Web push (owner, 2026-12-12): a phone that allowed DriveRush's
-- notifications gets a notification as a push instead of an email (the
-- nudges first), when the kind's push switch is on (on by default for the
-- learner's kinds). Phones in push_subscriptions; a notification's
-- push_state beside its email_state; the queue's claim says which channel
-- and hands over the phones; a phone its push service calls gone is
-- deleted, and with none left it falls back to email. Written by hand from
-- the schema files (the CLI's db diff ignores them: migrations-after-live).
-- ── supabase/schemas/notifications/tables/notifications.sql (push columns)
alter table public.notification_kinds
  add column default_push boolean not null default false;
alter table public.notifications
  add column push_state text not null default 'none'
    check (push_state in ('none', 'queued', 'sent', 'failed'));
alter table public.notifications
  add constraint notifications_check check (email_state <> 'queued' or push_state <> 'queued');
alter table public.notification_preferences
  add column push boolean;
comment on table public.notification_preferences is
  'A person''s in-app, email and push switches per kind, everywhere or for one school. Written by set_notification_preference and set_notification_push.';

-- ── supabase/schemas/notifications/tables/push_subscriptions.sql
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The push service's address for this phone (Google's, Apple's,
  -- Mozilla's): https only, and one row per address.
  endpoint text not null unique
    check (endpoint ~ '^https://[^/\s]+/' and length(endpoint) <= 1024),
  -- The phone's public key and secret (base64url), for the encryption.
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_=+/-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_=+/-]{16,32}$'),
  user_agent text check (length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  -- Saved again by the phone (each signed-in visit refreshes it).
  seen_at timestamptz not null default now(),
  -- The last push it took, and failures since (3 in a row: not used).
  last_ok_at timestamptz,
  failures smallint not null default 0 check (failures between 0 and 100)
);

-- A person's phones (the sender's read, the cap of 10).
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, seen_at desc);

comment on table public.push_subscriptions is
  'Phones that allowed notifications: push service endpoint and keys. Written by save/remove_push_subscription only.';

-- ── supabase/schemas/notifications/rls/notifications_rls.sql (push_subscriptions)
alter table public.push_subscriptions enable row level security;

create policy "push_subscriptions: clients no access"
  on public.push_subscriptions for all to anon, authenticated
  using (false) with check (false);

-- Return types change (a push column, a channel): dropped, then made again
-- below from the schema files with their grants.
drop function if exists public.my_notification_settings();
drop function if exists private.my_notification_settings();
drop function if exists private.notification_switches(uuid, text, uuid);
drop function if exists public.claim_notification_emails(integer);
drop function if exists private.claim_notification_emails(integer);

-- ── supabase/schemas/notifications/functions/push.sql
-- ===================================================
-- FUNCTIONS: web push (owner, 2026-12-12)
-- ===================================================
-- A phone that allowed notifications is saved here; a notification goes by
-- push instead of email when the person has one (private.push_ready) and
-- the kind's push switch is on (private.notification_switches). The Edge
-- Function notification-emails sends it and says how it went
-- (ack_notification_push): a phone its push service calls gone is deleted,
-- and with no phone left the notification falls back to email when its
-- email switch is on.

-- Whether a person has a phone that takes pushes: saved, and not failing
-- three times in a row.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; only other functions call it)
-- Callers: private.notify, private.notify_nudges
create or replace function private.push_ready(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.push_subscriptions as s
     where s.user_id = p_user and s.failures < 3
  );
$$;

-- Saves the caller's phone (Allow on the opt-in, and again on each signed-in
-- visit while it stays allowed). The address is the phone's: saved under a
-- new account, it moves to that account. A person keeps their 10 newest.
--
-- Access:  authenticated (anyone signed in; acts on the caller's own rows)
-- Guard:   self (the caller's phone)
-- Callers: app/database/notifications/push.ts (session), /api/me/push
create or replace function private.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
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
  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, seen_at = now(),
        -- New keys are a new subscription: its failures start again.
        failures = case when s.p256dh = excluded.p256dh and s.auth = excluded.auth
                             and s.user_id = excluded.user_id
                        then s.failures else 0 end;
  delete from public.push_subscriptions as s
   where s.user_id = auth.uid()
     and s.id not in (select k.id from public.push_subscriptions as k
                       where k.user_id = auth.uid()
                       order by k.seen_at desc limit 10);
end;
$$;

-- Forgets the caller's phone (notifications turned off there, or signing
-- out, so a shared phone stops hearing for the last account).
--
-- Access:  authenticated (anyone signed in; acts on the caller's own rows)
-- Guard:   self (only the caller's own phone)
-- Callers: app/database/notifications/push.ts (session), /api/me/push
create or replace function private.remove_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions as s
   where s.endpoint = p_endpoint and s.user_id = auth.uid();
end;
$$;

-- The Edge Function says how a push went. Its phones: those that took it
-- (p_ok), failed (p_failed, three in a row and they are not used) or are
-- gone (p_gone, deleted). Then the notification: sent (the message goes),
-- retry (it stays, to be tried again until claim gives up on it), or
-- no_push (no phone took it): push failed, and by email instead when its
-- email switch is on (the message comes straight back as an email).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.ack_notification_push(
  p_msg_id bigint,
  p_notification_id uuid,
  p_state text,
  p_ok uuid[] default '{}',
  p_failed uuid[] default '{}',
  p_gone uuid[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email boolean;
begin
  if p_state not in ('sent', 'retry', 'no_push') then
    raise exception 'bad_state' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_ok), 0) > 0 then
    update public.push_subscriptions
       set last_ok_at = now(), failures = 0
     where id = any (p_ok);
  end if;
  if coalesce(cardinality(p_failed), 0) > 0 then
    update public.push_subscriptions
       set failures = least(failures + 1, 100)
     where id = any (p_failed);
  end if;
  if coalesce(cardinality(p_gone), 0) > 0 then
    delete from public.push_subscriptions where id = any (p_gone);
  end if;

  if p_state = 'sent' then
    update public.notifications set push_state = 'sent' where id = p_notification_id;
    perform pgmq.delete('notification_emails', p_msg_id);
  elsif p_state = 'no_push' then
    select s.email into v_email
      from public.notifications as n
      cross join lateral private.notification_switches(n.recipient_id, n.kind, n.school_id) as s
     where n.id = p_notification_id;
    update public.notifications
       set push_state = 'failed',
           email_state = case when coalesce(v_email, false) then 'queued' else email_state end
     where id = p_notification_id and push_state = 'queued';
    if coalesce(v_email, false) then
      -- Back at once, to be claimed as an email.
      perform pgmq.set_vt('notification_emails', p_msg_id, 0);
    else
      perform pgmq.delete('notification_emails', p_msg_id);
    end if;
  end if;
end;
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own rows)
-- Guard:   self (the caller's phone)
-- Callers: app/database/notifications/push.ts (session)
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.save_push_subscription(p_endpoint, p_p256dh, p_auth, p_user_agent);
$$;

-- Access:  authenticated (anyone signed in; acts on the caller's own rows)
-- Guard:   self (only the caller's own phone)
-- Callers: app/database/notifications/push.ts (session)
create or replace function public.remove_push_subscription(p_endpoint text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.remove_push_subscription(p_endpoint);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.ack_notification_push(
  p_msg_id bigint,
  p_notification_id uuid,
  p_state text,
  p_ok uuid[] default '{}',
  p_failed uuid[] default '{}',
  p_gone uuid[] default '{}'
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.ack_notification_push(p_msg_id, p_notification_id, p_state, p_ok, p_failed, p_gone);
$$;

revoke all on function private.push_ready(uuid) from public;
revoke all on function private.save_push_subscription(text, text, text, text) from public;
revoke all on function private.remove_push_subscription(text) from public;
revoke all on function private.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) from public;
revoke all on function public.save_push_subscription(text, text, text, text) from public;
revoke all on function public.remove_push_subscription(text) from public;
revoke all on function public.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) from public;
grant execute on function private.push_ready(uuid) to service_role;
grant execute on function private.save_push_subscription(text, text, text, text) to service_role;
grant execute on function private.remove_push_subscription(text) to service_role;
grant execute on function private.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) to service_role;
grant execute on function public.save_push_subscription(text, text, text, text) to service_role;
grant execute on function public.remove_push_subscription(text) to service_role;
grant execute on function public.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) to service_role;

comment on function private.push_ready(uuid) is
  'Whether a person has a phone that takes pushes (saved, not failing three times running).';
comment on function private.save_push_subscription(text, text, text, text) is
  'Saves the caller''s phone for web push (moves to them if another account had it); keeps their 10 newest.';
comment on function private.remove_push_subscription(text) is
  'Forgets the caller''s phone for web push.';
comment on function private.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) is
  'How a push went: phones ok, failed or gone; sent, retry, or no phone took it (then email, if on).';
comment on function public.save_push_subscription(text, text, text, text) is
  'The app''s way in to save_push_subscription.';
comment on function public.remove_push_subscription(text) is
  'The app''s way in to remove_push_subscription.';
comment on function public.ack_notification_push(bigint, uuid, text, uuid[], uuid[], uuid[]) is
  'The Edge Function''s way in to ack_notification_push (service role only).';

-- ── supabase/schemas/notifications/functions/notify.sql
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
                               'percent', (new.detail ->> 'percent')::integer,
                               'starts', new.detail ->> 'starts_on', 'ends', new.detail ->> 'ends_on')),
                             v_base || '/agreement', v_dedupe, new.actor_id, new.id)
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

-- (the trigger school_audit_events_notify is unchanged: not made again)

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

-- ── supabase/schemas/notifications/functions/notification_jobs.sql
-- ===================================================
-- FUNCTIONS: notification emails and jobs (owner, 2026-11-30)
-- ===================================================
-- Emails go out through a queue (pgmq `notification_emails`), sent by the
-- Edge Function `notification-emails`, which pg_cron wakes every minute
-- only when the queue holds something (no call, no cost, when it is empty).
-- The function's address and its secret live in Vault, never in a job's
-- text. Daily, time brings its own notifications (a pass ending, a student
-- gone quiet or ready); nightly, old notifications are pruned in batches.
--
-- Queues, jobs and secrets are data, not schema: private.setup_jobs()
-- makes them (idempotent), run by the seeds and the deploy, so `db diff`
-- never sees them.

-- Sets a secret the jobs read (the Edge Functions' address, the email and
-- payments functions' bearer secrets). In Vault, encrypted; replaced if it exists.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: npm run setup:production (scripts/jobs-push.ts), the local seed (local_demo.sql)
create or replace function private.set_job_secret(p_name text, p_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_name not in ('functions_url', 'notification_emails_secret', 'payment_jobs_secret') then
    raise exception 'bad_secret' using errcode = '22023';
  end if;
  select id into v_id from vault.secrets where name = p_name;
  if v_id is null then
    perform vault.create_secret(p_value, p_name, 'DriveRush jobs');
  else
    perform vault.update_secret(v_id, p_value, p_name, 'DriveRush jobs');
  end if;
end;
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: npm run setup:production (scripts/jobs-push.ts)
create or replace function public.set_job_secret(p_name text, p_value text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.set_job_secret(p_name, p_value);
$$;

-- Makes the email queue and schedules the jobs, by name, so running it
-- again changes nothing (cron.schedule replaces a job of the same name).
-- Times are UTC (Nairobi is three hours ahead): the daily notices at six in
-- the morning; the learners' follow-ups at six in the evening, when they
-- are free to practise; the owners' weekly report at eight on Monday
-- (notification_follow_ups.sql, owner 2026-12-08). The payment and nightly
-- jobs (owner, 2026-12-09, billing/functions/payment_jobs.sql): a missed
-- payment checked within the quarter hour; before dawn in Nairobi, a few
-- minutes apart, Paystack's payouts, the day's revenue, the progress
-- numbers and the job log's prune. The migration that brought them runs
-- this too, so a push to main schedules them.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: the seeds, the deploy workflow
create or replace function private.setup_jobs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'notification_emails') then
    perform pgmq.create('notification_emails');
  end if;
  if not exists (select 1 from pgmq.list_queues() as q where q.queue_name = 'outbound_emails') then
    perform pgmq.create('outbound_emails');
  end if;
  perform cron.schedule('notification-emails', '* * * * *', 'select private.kick_notification_emails()');
  perform cron.schedule('notify-daily', '0 3 * * *', 'select private.notify_daily()');
  perform cron.schedule('notify-follow-ups', '0 15 * * *', 'select private.notify_follow_ups()');
  perform cron.schedule('notify-weekly', '0 5 * * 1', 'select private.notify_weekly()');
  perform cron.schedule('notify-nudges', '0 16 * * *', 'select private.notify_nudges()');
  perform cron.schedule('prune-notifications', '30 0 * * *', 'select private.prune_notifications()');
  perform cron.schedule('payment-reconcile', '*/15 * * * *', 'select private.kick_payment_jobs(''reconcile'')');
  perform cron.schedule('payment-daily', '40 2 * * *', 'select private.kick_payment_jobs(''daily'')');
  perform cron.schedule('ledger-recognise', '50 2 * * *', 'select private.ledger_recognise(private.nairobi_date(now()))');
  perform cron.schedule('progress-nightly', '10 3 * * *', 'select private.progress_nightly()');
  perform cron.schedule('prune-job-history', '20 3 * * *', 'select private.prune_job_history()');
end;
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: npm run setup:production (scripts/jobs-push.ts)
create or replace function public.setup_jobs()
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.setup_jobs();
$$;

-- Every minute (pg_cron): if emails wait (notifications, or DriveRush's own
-- emails left by the wake on commit, outbound_emails.sql), wakes the Edge
-- Function that sends them. Nothing waiting, nothing called. Not set up (no
-- secret, a stack without functions): nothing, quietly.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notification-emails), tests
create or replace function private.kick_notification_emails()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select sum(m.queue_length) from pgmq.metrics_all() as m
                where m.queue_name in ('notification_emails', 'outbound_emails')), 0) = 0 then
    return null;
  end if;
  return private.post_email_function();
end;
$$;

-- The Edge Function takes up to p_batch waiting emails (hidden from others
-- for two minutes while it sends): who to, what kind, the words' params.
-- A message read five times without being sent is given up (archived, the
-- notification marked failed), so one bad address never blocks the queue.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.claim_notification_emails(p_batch integer default 50)
returns table (
  msg_id bigint,
  notification_id uuid,
  recipient_id uuid,
  email text,
  name text,
  kind text,
  school_name text,
  params jsonb,
  path text,
  -- email or push (owner, 2026-12-12), and for a push the person's phones
  -- ([{id, endpoint, p256dh, auth}], read here, not one by one).
  channel text,
  subscriptions jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_msg record;
  v_id uuid;
begin
  for v_msg in
    select * from pgmq.read('notification_emails', 120, least(greatest(coalesce(p_batch, 50), 1), 100))
  loop
    v_id := (v_msg.message ->> 'notification_id')::uuid;
    if v_msg.read_ct > 5 then
      perform pgmq.archive('notification_emails', v_msg.msg_id);
      update public.notifications
         set email_state = case when email_state = 'queued' then 'failed' else email_state end,
             push_state = case when push_state = 'queued' then 'failed' else push_state end
       where id = v_id;
      continue;
    end if;
    return query
      select v_msg.msg_id, n.id, n.recipient_id, u.email::text,
             coalesce(nullif(btrim(p.full_name), ''), split_part(u.email::text, '@', 1)),
             n.kind, s.name, n.params, n.path,
             case when n.push_state = 'queued' then 'push' else 'email' end,
             case when n.push_state = 'queued' then
               coalesce((select jsonb_agg(jsonb_build_object('id', ps.id, 'endpoint', ps.endpoint,
                                                             'p256dh', ps.p256dh, 'auth', ps.auth))
                           from public.push_subscriptions as ps
                          where ps.user_id = n.recipient_id and ps.failures < 3), '[]'::jsonb)
             end
        from public.notifications as n
        join auth.users as u on u.id = n.recipient_id
        left join public.profiles as p on p.id = n.recipient_id
        left join public.schools as s on s.id = n.school_id
       where n.id = v_id and (n.email_state = 'queued' or n.push_state = 'queued');
    if not found then
      -- Gone (pruned, the account deleted) or sent already: nothing to send.
      perform pgmq.delete('notification_emails', v_msg.msg_id);
    end if;
  end loop;
end;
$$;

-- The Edge Function says how one went: sent (the message goes) or failed
-- (it stays, to be tried again until claim gives up on it).
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function private.ack_notification_email(p_msg_id bigint, p_notification_id uuid, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_state = 'sent' then
    update public.notifications set email_state = 'sent' where id = p_notification_id;
    perform pgmq.delete('notification_emails', p_msg_id);
  elsif p_state <> 'retry' then
    raise exception 'bad_state' using errcode = '22023';
  end if;
end;
$$;

-- "Stop these emails" from an email's link: the server checked the signed
-- token, so this turns that kind's email off for that person, everywhere.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/stop (server)
create or replace function private.stop_notification_email(p_user uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_in_app boolean;
begin
  if not exists (select 1 from public.notification_kinds where key = p_kind) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select s.in_app into v_in_app from private.notification_switches(p_user, p_kind, null) as s;
  insert into public.notification_preferences (user_id, kind, school_id, in_app, email, updated_at)
  values (p_user, p_kind, null, coalesce(v_in_app, true), false, now())
  on conflict (user_id, kind, coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set email = false, updated_at = now();
  -- A school's own switch would still send it: off there too.
  update public.notification_preferences
     set email = false, updated_at = now()
   where user_id = p_user and kind = p_kind and school_id is not null;
end;
$$;

-- What time brings, once a day (06:00 Nairobi): a pass ending in a week and
-- in a day (the learner; the school a week ahead), a school's deal ending
-- within 30 days (its owner and staff), a student with a running pass quiet
-- for a week, a student who became ready. Only rows in today's
-- window are read (indexed ranges, never the whole history), and the
-- dedupe key makes a second run a no-op. Returns how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notify-daily), tests
create or replace function private.notify_daily(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_row record;
  v_day text := private.nairobi_day(p_now)::text;
  v_inactive integer := (select inactive_days from private.progress_limits());
begin
  -- A pass ending in seven days, and in one.
  for v_row in
    select s.id, s.user_id, s.ends_at, t.school_id, sc.name as school_name,
           case when s.ends_at < p_now + interval '2 days' then 1 else 7 end as days_left
      from public.learner_subscriptions as s
      join public.learner_tracks as t on t.id = s.track_id
      left join public.schools as sc on sc.id = t.school_id
     where s.status = 'active'
       and ((s.ends_at >= p_now + interval '6 days' and s.ends_at < p_now + interval '7 days')
         or (s.ends_at >= p_now and s.ends_at < p_now + interval '1 day'))
       -- Not if another pass carries on after it.
       and not exists (select 1 from public.learner_subscriptions as later
                        where later.track_id = s.track_id and later.status = 'active'
                          and later.starts_at >= s.ends_at - interval '1 minute')
  loop
    if private.notify(v_row.user_id, 'pass_ending_soon', null,
                      jsonb_strip_nulls(jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_at)),
                      '/pass', 'pass-end:' || v_row.id::text || ':' || v_row.days_left) is not null then
      v_count := v_count + 1;
    end if;
    if v_row.school_id is not null and v_row.days_left = 7 then
      select count(*)::integer + v_count into v_count
        from (select private.notify(p.user_id, 'pass_ending_soon_school', v_row.school_id,
                       jsonb_strip_nulls(jsonb_build_object(
                         'school', v_row.school_name, 'ends', v_row.ends_at,
                         'student', private.person_name(v_row.user_id))),
                       '/school/' || v_row.school_id::text || '/students/' || l.id::text,
                       'pass-end:' || v_row.id::text || ':school', null, null, l.id) as made
                from public.school_student_links as l
                cross join lateral private.notify_school_people(l.school_id, l.branch_id, l.id,
                                     array['owner', 'admin']::public.school_role[]) as p
               where l.school_id = v_row.school_id and l.user_id = v_row.user_id and l.status = 'active') as x
       where x.made is not null;
    end if;
  end loop;

  -- A pass that ended in the last day (owner, 2026-12-06: one pass at a
  -- time, so the learner renews once it ends): told once, unless another
  -- pass carries on after it.
  for v_row in
    select s.id, s.user_id, s.ends_at, sc.name as school_name
      from public.learner_subscriptions as s
      join public.learner_tracks as t on t.id = s.track_id
      left join public.schools as sc on sc.id = t.school_id
     where s.status = 'active'
       and s.ends_at >= p_now - interval '1 day' and s.ends_at < p_now
       and not exists (select 1 from public.learner_subscriptions as later
                        where later.track_id = s.track_id and later.status = 'active'
                          and later.ends_at > s.ends_at)
  loop
    if private.notify(v_row.user_id, 'pass_ended', null,
                      jsonb_strip_nulls(jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_at)),
                      '/pass', 'pass-ended:' || v_row.id::text) is not null then
      v_count := v_count + 1;
    end if;
  end loop;

  -- A deal the owner has not accepted (owner, 2026-12-11): until they do,
  -- the school takes no new students. The school's newest deal only, once
  -- it is three days old and again at seven (when DriveRush staff hear of
  -- it too); counted from the notice (or from when it was set).
  for v_row in
    select d.id, d.school_id, d.driverush_percent, d.starts_on, sc.name as school_name,
           p_now - coalesce(d.notified_at, d.created_at) as age
      from public.school_deals as d
      join public.schools as sc on sc.id = d.school_id and sc.status = 'active'
     where d.acknowledged_at is null
       and coalesce(d.notified_at, d.created_at) <= p_now - interval '3 days'
       and not exists (select 1 from public.school_deals as later
                        where later.school_id = d.school_id
                          and later.created_at > d.created_at)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, null, null, array['owner']::public.school_role[]) as p
     where private.notify(p.user_id, 'deal_to_accept', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'percent', v_row.driverush_percent,
                                'starts', v_row.starts_on),
             '/school/' || v_row.school_id::text || '/agreement',
             'deal-accept:' || v_row.id::text || case when v_row.age >= interval '7 days' then ':7' else ':3' end) is not null;
    if v_row.age >= interval '7 days' then
      select count(*)::integer + v_count into v_count
        from private.staff_people() as st
       where private.notify(st.user_id, 'deal_not_accepted_staff', v_row.school_id,
               jsonb_build_object('school', v_row.school_name, 'percent', v_row.driverush_percent),
               '/console/schools/' || v_row.school_id::text || '/payments',
               'deal-accept:' || v_row.id::text) is not null;
    end if;
  end loop;

  -- A school's deal ending within 30 days (owner, 2026-12-03): its owner
  -- and DriveRush staff, once per deal, while it is the school's latest (a
  -- newer deal already set says nothing). Only deals ending in the window.
  for v_row in
    select d.id, d.school_id, d.ends_on, sc.name as school_name
      from public.school_deals as d
      join public.schools as sc on sc.id = d.school_id and sc.status <> 'archived'
     where d.ends_on > private.nairobi_day(p_now)
       and d.ends_on <= private.nairobi_day(p_now) + 30
       and not exists (select 1 from public.school_deals as later
                        where later.school_id = d.school_id
                          and later.created_at > d.created_at)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, null, null, array['owner']::public.school_role[]) as p
     where private.notify(p.user_id, 'deal_ending', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_on),
             '/school/' || v_row.school_id::text || '/agreement',
             'deal-ending:' || v_row.id::text) is not null;
    select count(*)::integer + v_count into v_count
      from private.staff_people() as st
     where private.notify(st.user_id, 'deal_ending_staff', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'ends', v_row.ends_on),
             '/console/schools/' || v_row.school_id::text || '/payments',
             'deal-ending:' || v_row.id::text) is not null;
  end loop;

  -- Quiet for a week, with a running pass: told once, on the day it crosses.
  for v_row in
    select l.id as link_id, l.school_id, l.branch_id, l.user_id, sc.name as school_name
      from public.learner_track_summary as ts
      join public.learner_tracks as t on t.id = ts.track_id
      join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = t.user_id and l.status = 'active'
      join public.schools as sc on sc.id = l.school_id
     where ts.school_id is not null
       and ts.last_active_at >= p_now - make_interval(days => v_inactive + 1)
       and ts.last_active_at < p_now - make_interval(days => v_inactive)
       and private.track_running(t.id)
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, v_row.branch_id, v_row.link_id,
                                        array['owner', 'admin']::public.school_role[]) as p
     where private.notify(p.user_id, 'student_inactive', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'student', private.person_name(v_row.user_id),
                                'days', v_inactive),
             '/school/' || v_row.school_id::text || '/students/' || v_row.link_id::text,
             'inactive:' || v_row.link_id::text || ':' || v_day, null, null, v_row.link_id) is not null;
  end loop;

  -- Ready for the test since yesterday.
  for v_row in
    select l.id as link_id, l.school_id, l.branch_id, l.user_id, sc.name as school_name
      from public.learner_track_summary as ts
      join public.learner_tracks as t on t.id = ts.track_id
      join public.school_student_links as l
        on l.school_id = t.school_id and l.user_id = t.user_id and l.status = 'active'
      join public.schools as sc on sc.id = l.school_id
     where ts.school_id is not null
       and ts.ready_at >= p_now - interval '1 day' and ts.ready_at < p_now
  loop
    select count(*)::integer + v_count into v_count
      from private.notify_school_people(v_row.school_id, v_row.branch_id, v_row.link_id,
                                        array['owner', 'admin']::public.school_role[]) as p
     where private.notify(p.user_id, 'student_ready', v_row.school_id,
             jsonb_build_object('school', v_row.school_name, 'student', private.person_name(v_row.user_id)),
             '/school/' || v_row.school_id::text || '/students/' || v_row.link_id::text,
             'ready:' || v_row.link_id::text) is not null;
  end loop;
  return v_count;
end;
$$;

-- Nightly: read notifications go after 90 days, unread after 180, in
-- batches (no long lock, no bloat), and phones not seen for 60 days.
-- Returns how many notifications went.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (prune-notifications), tests
create or replace function private.prune_notifications(p_now timestamptz default now(), p_batch integer default 5000)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer := 0;
  v_gone integer;
begin
  loop
    delete from public.notifications
     where id in (select n.id from public.notifications as n
                   where (n.read_at is not null and n.created_at < p_now - interval '90 days')
                      or n.created_at < p_now - interval '180 days'
                      -- Nudges after 60 days (the job looks back no further),
                      -- once sent: never on the bell, a row a learner a day.
                      or (n.kind = any (private.nudge_kinds()) and n.email_state <> 'queued'
                          and n.push_state <> 'queued'
                          and n.created_at < p_now - interval '60 days')
                   limit p_batch);
    get diagnostics v_gone = row_count;
    v_total := v_total + v_gone;
    exit when v_gone < p_batch;
  end loop;
  -- Phones not seen for 60 days (owner, 2026-12-12): the learner has moved
  -- on (or the browser forgot us without saying).
  delete from public.push_subscriptions as ps
   where greatest(ps.seen_at, coalesce(ps.last_ok_at, ps.seen_at)) < p_now - interval '60 days';
  return v_total;
end;
$$;

-- Public wrappers the Edge Function and the deploy call (service role).

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.claim_notification_emails(p_batch integer default 50)
returns table (
  msg_id bigint,
  notification_id uuid,
  recipient_id uuid,
  email text,
  name text,
  kind text,
  school_name text,
  params jsonb,
  path text,
  -- email or push (owner, 2026-12-12), and for a push the person's phones
  -- ([{id, endpoint, p256dh, auth}], read here, not one by one).
  channel text,
  subscriptions jsonb
)
language sql
security invoker
set search_path = ''
as $$
  select * from private.claim_notification_emails(p_batch);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: Edge Function notification-emails (secret key)
create or replace function public.ack_notification_email(p_msg_id bigint, p_notification_id uuid, p_state text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.ack_notification_email(p_msg_id, p_notification_id, p_state);
$$;

-- Access:  service_role
-- Guard:   none (the grant is the gate; the app checks the token first)
-- Callers: /account/notifications/stop (server, service role)
create or replace function public.stop_notification_email(p_user uuid, p_kind text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.stop_notification_email(p_user, p_kind);
$$;

revoke all on function private.set_job_secret(text, text) from public;
revoke all on function public.set_job_secret(text, text) from public;
revoke all on function private.setup_jobs() from public;
revoke all on function public.setup_jobs() from public;
revoke all on function private.kick_notification_emails() from public;
revoke all on function private.claim_notification_emails(integer) from public;
revoke all on function public.claim_notification_emails(integer) from public;
revoke all on function private.ack_notification_email(bigint, uuid, text) from public;
revoke all on function public.ack_notification_email(bigint, uuid, text) from public;
revoke all on function private.stop_notification_email(uuid, text) from public;
revoke all on function public.stop_notification_email(uuid, text) from public;
revoke all on function private.notify_daily(timestamptz) from public;
revoke all on function private.prune_notifications(timestamptz, integer) from public;
grant execute on function private.set_job_secret(text, text) to service_role;
grant execute on function public.set_job_secret(text, text) to service_role;
grant execute on function private.setup_jobs() to service_role;
grant execute on function public.setup_jobs() to service_role;
grant execute on function private.kick_notification_emails() to service_role;
grant execute on function private.claim_notification_emails(integer) to service_role;
grant execute on function public.claim_notification_emails(integer) to service_role;
grant execute on function private.ack_notification_email(bigint, uuid, text) to service_role;
grant execute on function public.ack_notification_email(bigint, uuid, text) to service_role;
grant execute on function private.stop_notification_email(uuid, text) to service_role;
grant execute on function public.stop_notification_email(uuid, text) to service_role;
grant execute on function private.notify_daily(timestamptz) to service_role;
grant execute on function private.prune_notifications(timestamptz, integer) to service_role;

comment on function private.set_job_secret(text, text) is 'Sets a jobs secret in Vault (functions_url, notification_emails_secret, payment_jobs_secret).';
comment on function public.set_job_secret(text, text) is 'The deploy''s way in to set_job_secret (service role only).';
comment on function private.setup_jobs() is 'Makes the email queue and schedules the jobs, idempotently.';
comment on function public.setup_jobs() is 'The deploy''s way in to setup_jobs (service role only).';
comment on function private.kick_notification_emails() is 'Wakes the email Edge Function when emails wait (pg_cron, every minute).';
comment on function private.claim_notification_emails(integer) is 'A batch of waiting emails for the Edge Function; gives up on one read five times.';
comment on function public.claim_notification_emails(integer) is 'The Edge Function''s way in to claim_notification_emails (service role only).';
comment on function private.ack_notification_email(bigint, uuid, text) is 'One email sent (gone from the queue) or to retry.';
comment on function public.ack_notification_email(bigint, uuid, text) is 'The Edge Function''s way in to ack_notification_email (service role only).';
comment on function private.stop_notification_email(uuid, text) is 'Turns one kind''s email off for a person (from a signed link).';
comment on function public.stop_notification_email(uuid, text) is 'The server''s way in to stop_notification_email (service role only).';
comment on function private.notify_daily(timestamptz) is 'Daily notifications: passes ending, students quiet for a week, students ready.';
comment on function private.prune_notifications(timestamptz, integer) is 'Nightly: read notifications after 90 days, unread after 180, in batches.';

-- ── supabase/schemas/notifications/functions/notification_nudges.sql
-- ===================================================
-- The nudges (owner, 2026-12-12)
-- ===================================================
-- One message a day at most, the most useful one, while a learner is in
-- their month before the NTSA test: the pace to the test date, a streak about
-- to die, someone who passed them on the week's board, the pass's last day.
-- Most learners need DriveRush for about a month, so the window closes when
-- they pass (one `graduated` email), a few days after their test date (one
-- `test_result_ask`), 45 days after joining with no pass or test ahead, or
-- 14 days after a pass ended. pg_cron `notify-nudges` runs at 19:00 Nairobi,
-- an hour after the follow-ups (notification_follow_ups.sql), so the evening
-- is left to save a streak; `week_recap` rides `notify-weekly` on Monday.
--
-- Cheap by design (owner, 2026-12-12): every part is set-based, one
-- statement over this month's learners read off their own indexes, never a
-- loop calling a function per learner; one insert and one pgmq.send_batch;
-- the Edge Function woken once. The standings are one row per learner,
-- overwritten (learner_board_standings), so a rank move is a join, never a
-- count per learner.
--
-- The kinds are notification kinds (email on, the bell off; `KINDS` in
-- supabase/functions/_shared/notification-kinds.ts; words in
-- `emails/nudge-words.ts`), so each has its switch and "Stop these emails".
-- The guide: docs/notifications.md, "Nudges".
-- ===================================================

-- The nudge kinds, for the one-a-day gate and the backoff.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_nudges, notify_week_recap, tests
create or replace function private.nudge_kinds()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['test_pace', 'ready_set_date', 'test_result_ask', 'graduated',
               'streak_at_risk', 'streak_saved', 'streak_lost', 'streak_milestone_next',
               'overtaken', 'overtaken_school', 'so_close', 'week_ending', 'week_recap',
               'pass_last_day', 'pass_idle', 'offer_ending'];
$$;

-- Where every learner on this week's boards stands now (Kenya, and their
-- school's), moving the last run's place into prev_rank when the day
-- changed. One rank() over the week's listed learners (the same rule as
-- private.leaderboard_scores), read off learner_points_week's week index.
-- A learner's school is the one their leaderboard shows
-- (private.leaderboard_school: the latest current enrolment). Returns how
-- many rows it holds.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_nudges, tests
create or replace function private.refresh_board_standings(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week date := private.points_week(p_now);
  v_today date := private.nairobi_day(p_now);
  v_nil constant uuid := '00000000-0000-0000-0000-000000000000'::uuid;
  v_count integer;
begin
  with week as (
    select w.user_id, w.total_gain as points
      from public.learner_points_week as w
     where w.week_start = v_week and w.total_gain > 0
       and exists (select 1 from public.profiles as pr
                    where pr.id = w.user_id and pr.onboarded_at is not null)
       and not exists (select 1 from public.user_roles as r
                        where r.user_id = w.user_id and r.role in ('driverush_su', 'driverush_admin'))
  ), schooled as (
    select distinct on (l.user_id) l.user_id, l.school_id
      from week as w
      join public.school_student_links as l on l.user_id = w.user_id and l.status = 'active'
      join public.schools as s on s.id = l.school_id and s.status = 'active'
     where private.link_is_current(l.status, l.expires_at, l.pass_ends_at, p_now)
     order by l.user_id, l.starts_at desc, s.id
  ), ranked as (
    select w.user_id, 'kenya'::text as scope, v_nil as school_key,
           (rank() over (order by w.points desc))::integer as rank, w.points
      from week as w
    union all
    select w.user_id, 'school', sc.school_id,
           (rank() over (partition by sc.school_id order by w.points desc))::integer, w.points
      from week as w
      join schooled as sc on sc.user_id = w.user_id
  )
  insert into public.learner_board_standings as t
    (user_id, scope, school_key, week_start, rank, points, prev_rank, prev_points, ranked_on)
  select r.user_id, r.scope, r.school_key, v_week, r.rank, r.points, null, null, v_today
    from ranked as r
  on conflict (user_id, scope) do update set
    -- Another day of the same week on the same board: today's place moves
    -- into prev. The same day again (a second run) keeps prev; a new week or
    -- a new school starts again.
    prev_rank = case when t.week_start <> excluded.week_start or t.school_key <> excluded.school_key then null
                     when t.ranked_on < excluded.ranked_on then t.rank
                     else t.prev_rank end,
    prev_points = case when t.week_start <> excluded.week_start or t.school_key <> excluded.school_key then null
                       when t.ranked_on < excluded.ranked_on then t.points
                       else t.prev_points end,
    school_key = excluded.school_key, week_start = excluded.week_start,
    rank = excluded.rank, points = excluded.points, ranked_on = excluded.ranked_on;

  -- Off the board now (last week's rows, a school left): gone.
  delete from public.learner_board_standings as t where t.ranked_on < v_today;
  select count(*)::integer into v_count from public.learner_board_standings;
  return v_count;
end;
$$;

-- Writes the day's nudges at once: rows of {user_id, kind, params, path,
-- in_app, email, push} (switches already applied by the caller; push only
-- with a phone that allowed it, and then never email too), one per learner
-- (the dedupe key is the day, so a second nudge the same day is nothing),
-- then one pgmq.send_batch for the emails and pushes and one wake of the Edge Function.
-- Never on the bell unless the learner turned the kind on there. Returns how
-- many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: notify_nudges, notify_week_recap
create or replace function private.send_nudges(p_today date, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_msgs jsonb[];
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    return 0;
  end if;
  with made as (
    insert into public.notifications
      (recipient_id, kind, school_id, params, path, dedupe_key, email_state, push_state, archived_at)
    select r.user_id, r.kind, null, coalesce(r.params, '{}'::jsonb), r.path,
           'nudge:' || r.user_id::text || ':' || p_today::text,
           case when r.email and not coalesce(r.push, false) then 'queued' else 'none' end,
           case when coalesce(r.push, false) then 'queued' else 'none' end,
           case when r.in_app then null else clock_timestamp() end
      from jsonb_to_recordset(p_rows) as r(user_id uuid, kind text, params jsonb, path text,
                                           in_app boolean, email boolean, push boolean)
     where r.in_app or r.email or coalesce(r.push, false)
    on conflict (recipient_id, dedupe_key) do nothing
    returning id, email_state, push_state
  )
  select count(*)::integer,
         array_agg(jsonb_build_object('notification_id', m.id))
           filter (where m.email_state = 'queued' or m.push_state = 'queued')
    into v_count, v_msgs
    from made as m;

  if coalesce(array_length(v_msgs, 1), 0) > 0 then
    -- A missing queue (not set up) never stops the job; the minute kick
    -- sends whatever is queued if the wake fails.
    begin
      perform pgmq.send_batch('notification_emails', v_msgs);
      perform private.post_email_function();
    exception when others then
      raise warning '[send_nudges] queue: % (sqlstate %)', sqlerrm, sqlstate;
    end;
  end if;
  return v_count;
end;
$$;

-- The nudges, once a day (pg_cron notify-nudges, 19:00 Nairobi). One
-- statement: this month's learners (each part off its own index), the gates
-- (nudged or told today, backoff, 4 in 7), every kind that applies as a row
-- with its priority, the switches, then the first row per learner. Returns
-- how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: pg_cron (notify-nudges), tests
create or replace function private.notify_nudges(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.nairobi_day(p_now);
  v_day_start timestamptz := (private.nairobi_day(p_now)::timestamp at time zone 'Africa/Nairobi');
  v_week date := private.points_week(p_now);
  v_sunday boolean := extract(isodow from private.nairobi_day(p_now)) = 7;
  v_nudges text[] := private.nudge_kinds();
  -- Anything that counts as "told today": the follow-ups, the nudges and
  -- the pass notices.
  v_gate text[] := private.nudge_kinds() || private.follow_up_kinds()
                   || array['pass_ending_soon', 'pass_ended'];
  v_price integer;
  v_list integer;
  v_offer_ends timestamptz;
  v_rows jsonb;
begin
  perform private.refresh_board_standings(p_now);

  select pp.price_kes, pp.list_price_kes, pp.offer_ends_at
    into v_price, v_list, v_offer_ends
    from private.pass_prices() as pp
   where pp.code = 'learner_pass';

  with cand as (
    -- Who might be in their month, each part off its own index.
    select ts.user_id from public.learner_track_summary as ts
     where ts.school_id is null and ts.last_active_at >= p_now - interval '45 days'
    union
    select ts.user_id from public.learner_track_summary as ts
     where ts.school_id is not null and ts.last_active_at >= p_now - interval '45 days'
    union
    select p.id from public.profiles as p
     where p.onboarded_at >= p_now - interval '45 days'
    union
    select s.user_id from public.learner_subscriptions as s
     where s.ends_at >= p_now - interval '14 days' and s.status = 'active'
    union
    select ts.user_id from public.learner_track_summary as ts
     where ts.test_date >= v_today - 10
  ), learner as (
    select c.user_id, p.onboarded_at,
           act.last_active,
           best.levels_done, best.levels_total, best.readiness,
           own.test_date, own.test_result, own.test_result_day,
           st.days as streak, st.last_day as streak_last, st.freezes,
           (v_today - st.last_day - 1) as missed,
           exists (select 1 from public.learner_subscriptions as s
                    where s.user_id = c.user_id and s.status = 'active'
                      and s.starts_at <= p_now and s.ends_at > p_now) as running,
           exists (select 1 from public.learner_subscriptions as s
                    where s.user_id = c.user_id and s.status = 'active'
                      and s.ends_at <= p_now and s.ends_at > p_now - interval '14 days') as ended_lately
      from cand as c
      join public.profiles as p on p.id = c.user_id and p.onboarded_at is not null
      left join public.learner_track_summary as own on own.user_id = c.user_id and own.school_id is null
      cross join lateral (
        select max(t.last_active_at) as last_active
          from public.learner_track_summary as t where t.user_id = c.user_id
      ) as act
      left join lateral (
        select t.levels_done, t.levels_total, t.readiness
          from public.learner_track_summary as t where t.user_id = c.user_id
         order by t.readiness desc, t.levels_done desc limit 1
      ) as best on true
      left join lateral (
        -- The streak: the phone's when it is as new (it knows the freezes),
        -- else the server's; the track that practised last.
        select case when t.blob_streak_last_day >= coalesce(t.streak_last_day, t.blob_streak_last_day)
                    then t.blob_streak_days else t.streak_days end as days,
               greatest(t.streak_last_day, t.blob_streak_last_day) as last_day,
               case when t.blob_streak_last_day >= coalesce(t.streak_last_day, t.blob_streak_last_day)
                    then coalesce(t.blob_streak_freezes, 0) else 0 end as freezes
          from public.learner_track_summary as t
         where t.user_id = c.user_id
           and greatest(t.streak_last_day, t.blob_streak_last_day) is not null
         order by greatest(t.streak_last_day, t.blob_streak_last_day) desc,
                  greatest(t.streak_days, coalesce(t.blob_streak_days, 0)) desc
         limit 1
      ) as st on true
     where not exists (select 1 from public.user_roles as r
                        where r.user_id = c.user_id and r.role in ('driverush_su', 'driverush_admin'))
       and not exists (select 1 from public.school_members as m where m.user_id = c.user_id)
  ), l as (
    select x.*,
           coalesce(x.last_active >= v_day_start, false) as today,
           coalesce(x.last_active >= p_now - interval '7 days', false) as warm,
           -- The month (owner, 2026-12-12): not passed, and joined lately,
           -- or a pass running or just ended, or a test ahead; a test date
           -- more than three days gone with no result closes it.
           (x.test_result is distinct from 'passed'
            and not (x.test_date is not null and x.test_date < v_today - 3 and x.test_result is null)
            and (x.onboarded_at >= p_now - interval '45 days' or x.running or x.ended_lately
                 or x.test_date >= v_today)) as in_window
      from learner as x
  ), sent as (
    -- What each of them was sent lately, by kind: the gates and the
    -- once-only rules read this, never the table again per row.
    select n.recipient_id as user_id, n.kind, max(n.created_at) as last_at, count(*)::integer as n
      from l
      join public.notifications as n
        on n.recipient_id = l.user_id and n.created_at >= p_now - interval '60 days'
     where n.kind = any (v_gate) or n.kind = 'free_road_done'
     group by n.recipient_id, n.kind
  ), gate as (
    select l.user_id,
           bool_or(s.kind = any (v_gate) and s.last_at >= v_day_start) as told_today,
           coalesce(sum(s.n) filter (where s.kind = any (v_nudges) and s.last_at >= p_now - interval '7 days'), 0) as week_n,
           array_agg(s.kind) filter (where s.kind = any (v_nudges) and s.last_at >= v_day_start - interval '2 days') as lately
      from l
      left join sent as s on s.user_id = l.user_id
     group by l.user_id
  ), ignored as (
    -- Nudges since they last practised: three in a row unanswered and we
    -- stop until they practise (counted exactly, off the recipient index).
    select l.user_id, count(*)::integer as n
      from l
      join public.notifications as n
        on n.recipient_id = l.user_id
       and n.created_at > coalesce(l.last_active, l.onboarded_at)
       and n.created_at >= p_now - interval '45 days'
     where n.kind = any (v_nudges) and n.kind not in ('graduated', 'test_result_ask')
     group by l.user_id
  ), me as (
    select b.* from public.learner_board_standings as b
     where b.week_start = v_week and b.ranked_on = v_today
  ), cands as (
    -- Every kind that applies, as (user, kind, priority, params, path).

    -- They passed: thanks, and their link for a friend still learning. Once.
    select l.user_id, 'graduated'::text as kind, 0 as prio, '{}'::jsonb as params,
           '/account/invites?nudge=graduated'::text as path
      from l
     where l.test_result = 'passed' and l.test_result_day >= v_today - 7
       and not exists (select 1 from public.notifications as n
                        where n.recipient_id = l.user_id and n.kind = 'graduated')

    -- Three to ten days after the test date with no result: how did it go?
    union all
    select l.user_id, 'test_result_ask', 0, jsonb_build_object('starts', l.test_date),
           '/home?nudge=test_result_ask'
      from l
     where l.test_date between v_today - 10 and v_today - 3
       and (l.test_result is null or l.test_result_day < l.test_date)
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'test_result_ask'
                          and s.last_at >= (l.test_date::timestamp at time zone 'Africa/Nairobi'))

    -- Behind the pace to be ready by the test date (levels to 80% over the
    -- days left), or quiet two days with a test ahead.
    union all
    select l.user_id, 'test_pace', 1,
           jsonb_build_object('days', l.test_date - v_today, 'readiness', l.readiness,
                              'perDay', ceil((ceil(l.levels_total * 0.8) - l.levels_done)::numeric
                                             / (l.test_date - v_today))::integer),
           '/go/drive?nudge=test_pace'
      from l
     where l.in_window and not l.today
       and l.test_date between v_today + 2 and v_today + 60
       and l.readiness < 80 and l.levels_total > 0
       and ceil(l.levels_total * 0.8) - l.levels_done > 0
       and (ceil((ceil(l.levels_total * 0.8) - l.levels_done)::numeric / (l.test_date - v_today)) >= 2
            or l.last_active is null or l.last_active < p_now - interval '2 days')

    -- The pass ends tomorrow and levels are left on its track.
    union all
    select s.user_id, 'pass_last_day', 2,
           jsonb_build_object('left', ts.levels_total - ts.levels_done, 'ends', s.ends_at),
           '/go/drive?nudge=pass_last_day'
      from public.learner_subscriptions as s
      join l on l.user_id = s.user_id
      join public.learner_track_summary as ts on ts.track_id = s.track_id
     where s.status = 'active' and s.starts_at <= p_now
       and s.ends_at >= v_day_start + interval '1 day' and s.ends_at < v_day_start + interval '2 days'
       and l.in_window and not l.today
       and ts.levels_total > ts.levels_done
       and not exists (select 1 from public.learner_subscriptions as q
                        where q.track_id = s.track_id and q.status = 'active' and q.starts_at >= s.ends_at)

    -- The streak dies at midnight: practised yesterday, nothing today, no
    -- freeze left to cover it. Seven days or more outranks a rival.
    union all
    select l.user_id, 'streak_at_risk', case when l.streak >= 7 then 3 else 8 end,
           jsonb_build_object('days', l.streak), '/go/drive?nudge=streak_at_risk'
      from l
     where l.in_window and not l.today and l.streak >= 2 and l.missed = 0 and l.freezes = 0
       and not (l.streak + 1 in (7, 14, 30))

    -- A freeze covered a missed day; say how many are left.
    union all
    select l.user_id, 'streak_saved', case when l.streak >= 7 then 3 else 8 end,
           jsonb_build_object('days', l.streak, 'freezes', l.freezes - l.missed),
           '/go/drive?nudge=streak_saved'
      from l
     where l.in_window and not l.today and l.streak >= 2 and l.missed >= 1 and l.missed <= l.freezes

    -- One drive today makes 7, 14 or 30 days in a row.
    union all
    select l.user_id, 'streak_milestone_next', 7,
           jsonb_build_object('days', l.streak, 'target', l.streak + 1),
           '/go/drive?nudge=streak_milestone_next'
      from l
     where l.in_window and not l.today and l.missed = 0 and l.streak + 1 in (7, 14, 30)

    -- The streak (five days or more) died last night. Once a streak.
    union all
    select l.user_id, 'streak_lost', 10, jsonb_build_object('days', l.streak),
           '/go/drive?nudge=streak_lost'
      from l
     where l.in_window and not l.today and l.streak >= 5 and l.missed = l.freezes + 1
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'streak_lost'
                          and s.last_at >= (l.streak_last::timestamp at time zone 'Africa/Nairobi'))

    -- A classmate passed them on their school's week board.
    union all
    select l.user_id, 'overtaken_school', 4,
           jsonb_build_object('rival', '@' || private.shown_username(rp.username::text, rp.is_private),
                              'rank', b.rank, 'was', b.prev_rank, 'points', b.points, 'school', sc.name),
           '/go/drive?nudge=overtaken_school'
      from l
      join me as b on b.user_id = l.user_id and b.scope = 'school'
      join public.schools as sc on sc.id = b.school_key
      cross join lateral (
        select r.user_id from public.learner_board_standings as r
         where r.scope = 'school' and r.school_key = b.school_key and r.rank < b.rank
           and (r.prev_rank is null or r.prev_rank > b.prev_rank)
         order by r.rank desc limit 1
      ) as rv
      join public.profiles as rp on rp.id = rv.user_id
     where l.in_window and not l.today and b.prev_rank is not null and b.rank > b.prev_rank
       and rp.username is not null

    -- Someone passed them on Kenya's week board: the top hundred, or a fall
    -- of three places or more.
    union all
    select l.user_id, 'overtaken', 5,
           jsonb_build_object('rival', '@' || private.shown_username(rp.username::text, rp.is_private),
                              'rank', b.rank, 'was', b.prev_rank, 'points', b.points),
           '/go/drive?nudge=overtaken'
      from l
      join me as b on b.user_id = l.user_id and b.scope = 'kenya'
      cross join lateral (
        select r.user_id from public.learner_board_standings as r
         where r.scope = 'kenya' and r.school_key = b.school_key and r.rank < b.rank
           and (r.prev_rank is null or r.prev_rank > b.prev_rank)
         order by r.rank desc limit 1
      ) as rv
      join public.profiles as rp on rp.id = rv.user_id
     where l.in_window and not l.today and b.prev_rank is not null and b.rank > b.prev_rank
       and (b.prev_rank <= 100 or b.rank - b.prev_rank >= 3)
       and rp.username is not null

    -- Sunday: the board resets at midnight and two drives (2,000 points)
    -- reach the top 3, 10 or 50.
    union all
    select l.user_id, 'week_ending', 6,
           jsonb_build_object('rank', b.rank, 'target', band.b, 'gap', band.gap),
           '/go/drive?nudge=week_ending'
      from l
      join me as b on b.user_id = l.user_id and b.scope = 'kenya'
      cross join lateral (
        select t.b, (t.pts - b.points + 1) as gap
          from (select x.b,
                       (select r.points from public.learner_board_standings as r
                         where r.scope = 'kenya' and r.school_key = b.school_key and r.rank <= x.b
                         order by r.rank desc limit 1) as pts
                  from unnest(array[3, 10, 50]) as x(b)
                 where b.rank > x.b) as t
         where t.pts is not null and t.pts - b.points + 1 <= 2000
         order by t.b limit 1
      ) as band
     where v_sunday and l.in_window and not l.today

    -- One clean drive (1,000 points) from the next place up, and practised
    -- lately: redo a level for the difference.
    union all
    select l.user_id, 'so_close', 11,
           jsonb_build_object('rank', b.rank, 'target', up.rank, 'gap', up.points - b.points),
           '/go/redo?nudge=so_close'
      from l
      join me as b on b.user_id = l.user_id and b.scope = 'kenya'
      cross join lateral (
        select r.rank, r.points from public.learner_board_standings as r
         where r.scope = 'kenya' and r.school_key = b.school_key and r.rank < b.rank
         order by r.rank desc limit 1
      ) as up
     where l.in_window and not l.today and l.last_active >= p_now - interval '3 days'
       and up.points - b.points between 1 and 1000

    -- The su's offer ends within two days: to those the app would offer it
    -- (the free road done, or a pass that ended), never with a pass running.
    union all
    select l.user_id, 'offer_ending', 9,
           jsonb_build_object('price', v_price, 'list', v_list, 'ends', v_offer_ends),
           '/pass?nudge=offer_ending'
      from l
     where v_price < v_list and v_offer_ends > p_now and v_offer_ends <= p_now + interval '2 days'
       and l.in_window and not l.today and not l.running
       and (l.ended_lately
            or exists (select 1 from public.notifications as n
                        where n.recipient_id = l.user_id and n.kind = 'free_road_done'))
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'offer_ending'
                          and s.last_at >= p_now - interval '5 days')

    -- No test date yet: ask for one (twice at most, ten days apart).
    union all
    select l.user_id, 'ready_set_date', 12, jsonb_build_object('readiness', l.readiness),
           '/home?nudge=ready_set_date'
      from l
     where l.in_window and not l.today and l.warm and l.test_date is null
       and l.onboarded_at <= p_now - interval '3 days'
       and coalesce((select s.n from sent as s where s.user_id = l.user_id and s.kind = 'ready_set_date'), 0) < 2
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'ready_set_date'
                          and s.last_at >= p_now - interval '10 days')

    -- A pass running and four quiet days: they paid for these. Weekly.
    union all
    select l.user_id, 'pass_idle', 13,
           jsonb_build_object('ends', (select max(s.ends_at) from public.learner_subscriptions as s
                                        where s.user_id = l.user_id and s.status = 'active'
                                          and s.starts_at <= p_now and s.ends_at > p_now)),
           '/go/drive?nudge=pass_idle'
      from l
     where l.in_window and l.running and l.last_active < p_now - interval '4 days'
       and not exists (select 1 from sent as s where s.user_id = l.user_id and s.kind = 'pass_idle'
                          and s.last_at >= p_now - interval '7 days')
  ), phones as (
    -- The learners with a phone that takes pushes (push_subscriptions).
    select distinct ps.user_id
      from public.push_subscriptions as ps
     where ps.failures < 3 and ps.user_id in (select c.user_id from cands as c)
  ), switched as (
    -- Each kind's switch for them (everywhere, else the kind's default).
    -- Push (owner, 2026-12-12): only to a phone that allowed it, read once
    -- per learner (phones), and then instead of the email.
    select c.*, coalesce(pg.in_app, k.default_in_app) as in_app,
           coalesce(pg.email, k.default_email) as email,
           coalesce(pg.push, k.default_push) and ph.user_id is not null as push
      from cands as c
      join public.notification_kinds as k on k.key = c.kind and k.retired_at is null
      left join public.notification_preferences as pg
        on pg.user_id = c.user_id and pg.kind = c.kind and pg.school_id is null
      left join phones as ph on ph.user_id = c.user_id
  ), pick as (
    select distinct on (c.user_id) c.user_id, c.kind, c.params, c.path, c.in_app, c.email, c.push
      from switched as c
      join gate as g on g.user_id = c.user_id
      left join ignored as i on i.user_id = c.user_id
     where (c.in_app or c.email or c.push)
       and not coalesce(g.told_today, false)
       -- Backoff: the window's closing words always go; the rest stop after
       -- three unanswered in a row, and at four in seven days.
       and (c.kind in ('graduated', 'test_result_ask')
            or (coalesce(i.n, 0) < 3 and g.week_n < 4))
     -- Variety: a kind sent in the last three days goes behind every other.
     order by c.user_id,
              c.prio + case when c.kind = any (coalesce(g.lately, '{}')) then 100 else 0 end,
              c.kind
  )
  select jsonb_agg(jsonb_build_object(
           'user_id', p.user_id, 'kind', p.kind,
           -- v: which wording, from the learner and the day.
           'params', jsonb_strip_nulls(p.params)
                     || jsonb_build_object('v', abs(hashtext(p.user_id::text || v_today::text)) % 4),
           'path', p.path, 'in_app', p.in_app, 'email', p.email, 'push', p.push))
    into v_rows
    from pick as p;

  return private.send_nudges(v_today, v_rows);
end;
$$;

-- Monday morning (rides pg_cron notify-weekly, 08:00 Nairobi): where each
-- learner finished last week, and a fresh, empty board. For learners in
-- their month who practised in the last three weeks; one rank() over last
-- week's points. Counts as the day's nudge. Returns how many were made.
--
-- Access:  service_role
-- Guard:   none (the grant is the gate)
-- Callers: private.notify_weekly, tests
create or replace function private.notify_week_recap(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.nairobi_day(p_now);
  v_day_start timestamptz := (private.nairobi_day(p_now)::timestamp at time zone 'Africa/Nairobi');
  v_last_week date := private.points_week(p_now) - 7;
  v_gate text[] := private.nudge_kinds() || private.follow_up_kinds()
                   || array['pass_ending_soon', 'pass_ended'];
  v_rows jsonb;
begin
  with last_week as (
    select w.user_id, w.total_gain as points,
           (rank() over (order by w.total_gain desc))::integer as rank
      from public.learner_points_week as w
     where w.week_start = v_last_week and w.total_gain > 0
       and exists (select 1 from public.profiles as pr
                    where pr.id = w.user_id and pr.onboarded_at is not null)
       and not exists (select 1 from public.user_roles as r
                        where r.user_id = w.user_id and r.role in ('driverush_su', 'driverush_admin'))
  ), who as (
    select ts.user_id
      from public.learner_track_summary as ts
     where ts.school_id is null and ts.last_active_at >= p_now - interval '21 days'
    union
    select ts.user_id
      from public.learner_track_summary as ts
     where ts.school_id is not null and ts.last_active_at >= p_now - interval '21 days'
  ), picked as (
    select w.user_id, lw.rank, lw.points,
           coalesce(pg.in_app, k.default_in_app) as in_app,
           coalesce(pg.email, k.default_email) as email
      from who as w
      join public.profiles as p on p.id = w.user_id and p.onboarded_at is not null
      join public.notification_kinds as k on k.key = 'week_recap' and k.retired_at is null
      left join public.notification_preferences as pg
        on pg.user_id = w.user_id and pg.kind = 'week_recap' and pg.school_id is null
      left join last_week as lw on lw.user_id = w.user_id
      left join public.learner_track_summary as own on own.user_id = w.user_id and own.school_id is null
     where own.test_result is distinct from 'passed'
       and not exists (select 1 from public.user_roles as r
                        where r.user_id = w.user_id and r.role in ('driverush_su', 'driverush_admin'))
       and not exists (select 1 from public.school_members as m where m.user_id = w.user_id)
       and not exists (select 1 from public.notifications as n
                        where n.recipient_id = w.user_id and n.created_at >= v_day_start
                          and n.kind = any (v_gate))
  )
  select jsonb_agg(jsonb_build_object(
           'user_id', r.user_id, 'kind', 'week_recap',
           'params', jsonb_strip_nulls(jsonb_build_object(
             'rank', r.rank, 'points', r.points,
             'v', abs(hashtext(r.user_id::text || v_today::text)) % 4)),
           'path', '/go/drive?nudge=week_recap', 'in_app', r.in_app, 'email', r.email))
    into v_rows
    from picked as r;

  return private.send_nudges(v_today, v_rows);
end;
$$;

revoke all on function private.nudge_kinds() from public;
revoke all on function private.refresh_board_standings(timestamptz) from public;
revoke all on function private.send_nudges(date, jsonb) from public;
revoke all on function private.notify_nudges(timestamptz) from public;
revoke all on function private.notify_week_recap(timestamptz) from public;
grant execute on function private.nudge_kinds() to service_role;
grant execute on function private.refresh_board_standings(timestamptz) to service_role;
grant execute on function private.send_nudges(date, jsonb) to service_role;
grant execute on function private.notify_nudges(timestamptz) to service_role;
grant execute on function private.notify_week_recap(timestamptz) to service_role;

comment on function private.nudge_kinds() is 'The nudge kinds, for the one-a-day gate and the backoff.';
comment on function private.refresh_board_standings(timestamptz) is
  'Where every learner on this week''s boards stands now and at the last run (Kenya, their school).';
comment on function private.send_nudges(date, jsonb) is
  'Writes the day''s nudges at once, one per learner, and queues their emails in one batch.';
comment on function private.notify_nudges(timestamptz) is
  'The nudges, once a day: the most useful one per learner in their month before the test.';
comment on function private.notify_week_recap(timestamptz) is
  'Monday: where each learner finished last week, and a fresh board.';

-- ── supabase/schemas/_grants/function_privileges.sql
-- ===================================================
-- GRANTS: who may execute our functions
-- ===================================================
-- The only place that grants EXECUTE to anon or authenticated. Every other
-- /schemas file grants to service_role at most. The declared intent, with a
-- guard and callers per function, is tests.function_access in
-- supabase/tests/database/000_security_manifest.test.sql; the security_*
-- pgTAP files fail when this file and the manifest disagree.
--
-- An owner-rights (SECURITY DEFINER) function a client can reach lives in
-- schema private, which the Data API does not expose; its Data API name is a
-- SECURITY INVOKER wrapper of the same name in public. The wrapper runs with
-- the caller's rights, so a caller needs EXECUTE on both.
--
-- Listed last in supabase/config.toml schema_paths (with table_privileges.sql)
-- and copied verbatim into a migration whenever it changes.

-- ── 1. Nothing is executable by clients by default ──────────────────────
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema private
  grant execute on functions to service_role;

-- ── 2. Start from nothing ───────────────────────────────────────────────
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema private to service_role;

-- A signed-in client resolves a private function only through a public
-- wrapper or a policy; USAGE lets those calls reach the schema. The Data API
-- does not expose private, so USAGE alone reaches nothing.
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- ── 3. Row level security helpers (policies run as the caller) ──────────
grant execute on function private.is_staff() to authenticated;
grant execute on function private.is_su() to authenticated;
grant execute on function private.is_school_owner(uuid) to authenticated;
grant execute on function private.is_school_member(uuid) to authenticated;
grant execute on function private.my_school_ids() to authenticated;
grant execute on function private.my_owned_school_ids() to authenticated;
grant execute on function private.can_see_branch(uuid) to service_role;
grant execute on function private.has_school_link(uuid) to authenticated;
grant execute on function private.can_write_progress(uuid, text) to authenticated;

-- ── 3b. Anyone, guests included (public data only) ──────────────────────
grant execute on function public.board_schools() to anon, authenticated;
grant execute on function private.board_schools() to anon, authenticated;
-- Today's prices of DriveRush's own passes (owner, 2026-12-06): /pass, the
-- offer banner and the ad landing page, for guests too.
grant execute on function public.pass_prices() to anon, authenticated;
grant execute on function private.pass_prices() to anon, authenticated;
-- Row level security helper for the public profile and livery policies.
grant execute on function private.is_active_school(uuid) to anon, authenticated;
-- The promotions shown now (exclusive liveries and ads; never the deal).
grant execute on function public.active_promos() to anon, authenticated;
grant execute on function private.active_promos() to anon, authenticated;

-- ── 3c. CHECKs on tables staff write directly (school_liveries) ─────────
-- A CHECK runs its function as the writer. These only test their own
-- arguments (a colour, a media path in the school's folder) and read no
-- table, so any signed-in caller may run them.
grant execute on function private.valid_hex_colour(text) to authenticated;
grant execute on function private.valid_media_path(text, uuid) to authenticated;
grant execute on function private.is_livery_path(text) to authenticated;
grant execute on function private.valid_media_paths(jsonb, uuid) to authenticated;
grant execute on function private.valid_media_ref(jsonb, uuid) to authenticated;
grant execute on function private.valid_paint(jsonb, uuid) to authenticated;
-- The same for promos (staff write them directly) and the promo-media policies.
grant execute on function private.valid_promo_path(text, uuid, text) to authenticated;
grant execute on function private.valid_promo_ref(jsonb, uuid, text) to authenticated;
grant execute on function private.valid_promo_media(jsonb, uuid) to authenticated;
grant execute on function private.is_promo_path(text) to authenticated;

-- ── 4. Learners, with their own session ─────────────────────────────────
grant execute on function public.my_entitlement() to authenticated;
grant execute on function private.my_entitlement() to authenticated;
grant execute on function public.learner_accept_school_link(uuid) to authenticated;
grant execute on function private.learner_accept_school_link(uuid) to authenticated;
grant execute on function public.learner_decline_school_link(uuid) to authenticated;
grant execute on function private.learner_decline_school_link(uuid) to authenticated;
grant execute on function public.my_school_invites() to authenticated;
grant execute on function private.my_school_invites() to authenticated;
grant execute on function public.learner_leave_school(uuid) to authenticated;
grant execute on function private.learner_leave_school(uuid) to authenticated;
grant execute on function public.pass_school_by_code(text) to authenticated;
grant execute on function private.pass_school_by_code(text) to authenticated;
-- The school search on /pass (owner, 2026-12-05): paying schools' names,
-- codes, towns and logos, signed in only.
grant execute on function public.pass_school_search(text) to authenticated;
grant execute on function private.pass_school_search(text) to authenticated;
grant execute on function public.start_pass_checkout(text, text, uuid, uuid) to authenticated;
grant execute on function public.my_pass_offers() to authenticated;
grant execute on function public.my_tracks() to authenticated;
grant execute on function public.record_learner_events(timestamptz, jsonb) to authenticated;
grant execute on function private.record_learner_events(timestamptz, jsonb) to authenticated;
grant execute on function private.my_tracks() to authenticated;
grant execute on function public.my_theory_progress() to authenticated;
grant execute on function private.my_theory_progress() to authenticated;
grant execute on function public.choose_track(uuid) to authenticated;
grant execute on function private.choose_track(uuid) to authenticated;
grant execute on function private.my_pass_offers() to authenticated;
grant execute on function private.start_pass_checkout(text, text, uuid, uuid) to authenticated;
-- Points and leaderboards (owner, 2026-12-03): signed in only since
-- accounts are required (owner, 2026-12-04); no ids, a private learner
-- masked, a school's board only its people (the private bodies check).
grant execute on function public.leaderboard(text, text, uuid, integer) to authenticated;
grant execute on function private.leaderboard(text, text, uuid, integer) to authenticated;
grant execute on function public.my_leaderboard_rank(text, text, uuid) to authenticated;
grant execute on function private.my_leaderboard_rank(text, text, uuid) to authenticated;
grant execute on function public.my_leaderboard_school() to authenticated;
grant execute on function private.my_leaderboard_school() to authenticated;
-- The learner's profile (owner, 2026-12-04): their own, onboarding and
-- settings, whether a username is free, and another learner's card.
grant execute on function public.my_profile() to authenticated;
grant execute on function private.my_profile() to authenticated;
grant execute on function public.username_available(text) to authenticated;
grant execute on function private.username_available(text) to authenticated;
grant execute on function public.complete_onboarding(text, text, boolean) to authenticated;
grant execute on function private.complete_onboarding(text, text, boolean) to authenticated;
grant execute on function public.update_my_profile(text, text, boolean) to authenticated;
grant execute on function private.update_my_profile(text, text, boolean) to authenticated;
grant execute on function public.profile_by_username(text) to authenticated;
grant execute on function private.profile_by_username(text) to authenticated;
-- Learner invites (owner, 2026-12-03): recording who invited them, once,
-- and their own link, friends and days.
grant execute on function public.claim_referral(text) to authenticated;
grant execute on function private.claim_referral(text) to authenticated;
grant execute on function public.my_referrals() to authenticated;
grant execute on function private.my_referrals() to authenticated;

-- ── 5. School owners and admins (each checks the caller's school role) ──
grant execute on function public.school_create_branch(uuid, text, text) to authenticated;
grant execute on function private.school_create_branch(uuid, text, text) to authenticated;
grant execute on function public.school_update_branch(uuid, text, text, boolean) to authenticated;
grant execute on function private.school_update_branch(uuid, text, text, boolean) to authenticated;
grant execute on function public.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) to authenticated;
grant execute on function private.school_update_branch_details(uuid, text, double precision, double precision, text, jsonb) to authenticated;
grant execute on function public.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) to authenticated;
grant execute on function private.school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text) to authenticated;
grant execute on function public.school_add_admin(uuid, text, uuid[]) to authenticated;
grant execute on function private.school_add_admin(uuid, text, uuid[]) to authenticated;
grant execute on function public.school_set_admin_branches(uuid, uuid[]) to authenticated;
grant execute on function private.school_set_admin_branches(uuid, uuid[]) to authenticated;
grant execute on function public.school_remove_admin(uuid) to authenticated;
grant execute on function private.school_remove_admin(uuid) to authenticated;
grant execute on function public.school_cancel_member_invite(uuid) to authenticated;
grant execute on function private.school_cancel_member_invite(uuid) to authenticated;
grant execute on function public.school_add_student(uuid, text) to authenticated;
grant execute on function private.school_add_student(uuid, text) to authenticated;
grant execute on function public.school_add_students(uuid, text[]) to authenticated;
grant execute on function private.school_add_students(uuid, text[]) to authenticated;
grant execute on function public.school_leave_as_admin(uuid) to authenticated;
grant execute on function private.school_leave_as_admin(uuid) to authenticated;
grant execute on function public.school_release_student(uuid) to authenticated;
grant execute on function private.school_release_student(uuid) to authenticated;
grant execute on function public.school_enrol_self_joined(uuid) to authenticated;
grant execute on function private.school_enrol_self_joined(uuid) to authenticated;
grant execute on function public.school_cancel_student_invite(uuid) to authenticated;
grant execute on function private.school_cancel_student_invite(uuid) to authenticated;
grant execute on function public.school_move_student_branch(uuid, uuid) to authenticated;
grant execute on function private.school_move_student_branch(uuid, uuid) to authenticated;
grant execute on function public.school_members_list(uuid) to authenticated;
grant execute on function private.school_members_list(uuid) to authenticated;
grant execute on function public.school_student_progress(uuid, uuid, text) to authenticated;
grant execute on function private.school_student_progress(uuid, uuid, text) to authenticated;
grant execute on function public.school_roster(uuid, uuid, text, text, text, integer, integer, text) to authenticated;
grant execute on function private.school_roster(uuid, uuid, text, text, text, integer, integer, text) to authenticated;
grant execute on function public.school_invites(uuid, text, text, text, integer, integer) to authenticated;
grant execute on function private.school_invites(uuid, text, text, text, integer, integer) to authenticated;
grant execute on function public.school_invite_counts(uuid) to authenticated;
grant execute on function private.school_invite_counts(uuid) to authenticated;
grant execute on function public.school_student_detail(uuid, uuid) to authenticated;
grant execute on function private.school_student_detail(uuid, uuid) to authenticated;
grant execute on function public.school_class_overview(uuid, uuid) to authenticated;
grant execute on function private.school_class_overview(uuid, uuid) to authenticated;
grant execute on function public.school_theory_overview(uuid, uuid) to authenticated;
grant execute on function private.school_theory_overview(uuid, uuid) to authenticated;
grant execute on function public.school_theory_lesson(uuid, text, uuid) to authenticated;
grant execute on function private.school_theory_lesson(uuid, text, uuid) to authenticated;
grant execute on function public.school_enrolment_weeks(uuid, uuid, integer) to authenticated;
grant execute on function private.school_enrolment_weeks(uuid, uuid, integer) to authenticated;
grant execute on function public.school_revenue_months(uuid, integer) to authenticated;
grant execute on function private.school_revenue_months(uuid, integer) to authenticated;
grant execute on function public.school_branch_compare(uuid, text) to authenticated;
grant execute on function private.school_branch_compare(uuid, text) to authenticated;
grant execute on function public.school_report(uuid, date) to authenticated;
grant execute on function private.school_report(uuid, date) to authenticated;
grant execute on function public.school_pass_info(uuid) to authenticated;
grant execute on function private.school_pass_info(uuid) to authenticated;
grant execute on function public.school_set_pass_price(uuid, integer) to authenticated;
grant execute on function private.school_set_pass_price(uuid, integer) to authenticated;
grant execute on function public.school_withdraw_bank(uuid) to authenticated;
grant execute on function private.school_withdraw_bank(uuid) to authenticated;
grant execute on function public.school_acknowledge_deal(uuid) to authenticated;
grant execute on function private.school_acknowledge_deal(uuid) to authenticated;
grant execute on function public.school_earnings(uuid, uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.school_resend_student_invite(uuid) to authenticated;
grant execute on function private.school_resend_student_invite(uuid) to authenticated;
grant execute on function public.school_resend_member_invite(uuid) to authenticated;
grant execute on function private.school_resend_member_invite(uuid) to authenticated;
grant execute on function private.school_earnings(uuid, uuid, timestamptz, timestamptz) to authenticated;
-- A person's schools and the invites they accept (owner, 2026-11-30).
grant execute on function public.my_schools() to authenticated;
grant execute on function private.my_schools() to authenticated;
grant execute on function public.my_member_invites() to authenticated;
grant execute on function private.my_member_invites() to authenticated;
grant execute on function public.school_accept_member_invite(uuid) to authenticated;
grant execute on function private.school_accept_member_invite(uuid) to authenticated;
grant execute on function public.school_decline_member_invite(uuid) to authenticated;
grant execute on function private.school_decline_member_invite(uuid) to authenticated;
-- Notifications (owner, 2026-11-30): the caller's own, and their switches.
grant execute on function public.my_notifications(uuid, boolean, timestamptz, integer, uuid) to authenticated;
grant execute on function private.my_notifications(uuid, boolean, timestamptz, integer, uuid) to authenticated;
grant execute on function public.my_unread_counts() to authenticated;
grant execute on function private.my_unread_counts() to authenticated;
grant execute on function public.mark_notifications_read(uuid[], uuid) to authenticated;
grant execute on function private.mark_notifications_read(uuid[], uuid) to authenticated;
grant execute on function public.my_notification_settings() to authenticated;
grant execute on function private.my_notification_settings() to authenticated;
grant execute on function public.set_notification_preference(text, uuid, boolean, boolean) to authenticated;
grant execute on function private.set_notification_preference(text, uuid, boolean, boolean) to authenticated;
grant execute on function public.set_notification_scope(uuid, text) to authenticated;
grant execute on function private.set_notification_scope(uuid, text) to authenticated;
-- Web push (owner, 2026-12-12): the caller's own phone and push switches.
grant execute on function public.set_notification_push(text, uuid, boolean) to authenticated;
grant execute on function private.set_notification_push(text, uuid, boolean) to authenticated;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function private.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;
grant execute on function private.remove_push_subscription(text) to authenticated;
-- The audit trail (owner, 2026-11-30): a student's history, the activity.
grant execute on function public.school_student_history(uuid, uuid) to authenticated;
grant execute on function private.school_student_history(uuid, uuid) to authenticated;
grant execute on function public.school_activity(uuid, uuid, text, uuid, integer, integer) to authenticated;
grant execute on function private.school_activity(uuid, uuid, text, uuid, integer, integer) to authenticated;

-- ── 6. DriveRush console (each checks is_staff or is_su) ────────────────
grant execute on function public.admin_create_school(text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_create_school(text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_set_school_status(uuid, public.school_status) to authenticated;
grant execute on function private.admin_set_school_status(uuid, public.school_status) to authenticated;
grant execute on function public.admin_hand_over_school(uuid, text, boolean) to authenticated;
grant execute on function private.admin_hand_over_school(uuid, text, boolean) to authenticated;
grant execute on function public.admin_list_schools(text, text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_list_schools(text, text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_school_counts() to authenticated;
grant execute on function private.admin_school_counts() to authenticated;
grant execute on function public.admin_livery_draft_get(uuid) to authenticated;
grant execute on function private.admin_livery_draft_get(uuid) to authenticated;
grant execute on function public.admin_publish_livery(uuid) to authenticated;
grant execute on function private.admin_publish_livery(uuid) to authenticated;
grant execute on function public.admin_retire_livery(uuid) to authenticated;
grant execute on function private.admin_retire_livery(uuid) to authenticated;
grant execute on function public.admin_set_sponsorship(uuid, date, date, text) to authenticated;
grant execute on function private.admin_set_sponsorship(uuid, date, date, text) to authenticated;
grant execute on function public.admin_end_sponsorship(uuid) to authenticated;
grant execute on function private.admin_end_sponsorship(uuid) to authenticated;
grant execute on function public.admin_set_school_payments(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function private.admin_set_school_payments(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.admin_school_subaccounts(uuid) to authenticated;
grant execute on function private.admin_school_subaccounts(uuid) to authenticated;
grant execute on function public.admin_review_bank(uuid, boolean, text) to authenticated;
grant execute on function private.admin_review_bank(uuid, boolean, text) to authenticated;
grant execute on function public.admin_set_school_deal(uuid, integer, date, integer, text) to authenticated;
grant execute on function private.admin_set_school_deal(uuid, integer, date, integer, text) to authenticated;
grant execute on function public.admin_mark_deal_notified(uuid) to authenticated;
grant execute on function public.record_acquisition(text, text, text, text, text, text, timestamptz) to authenticated;
grant execute on function private.record_acquisition(text, text, text, text, text, text, timestamptz) to authenticated;
grant execute on function public.admin_set_plan_price(text, integer) to authenticated;
grant execute on function private.admin_set_plan_price(text, integer) to authenticated;
grant execute on function public.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to authenticated;
grant execute on function private.admin_set_school_pass_terms(integer, integer, integer, integer, integer) to authenticated;
grant execute on function public.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to authenticated;
grant execute on function private.admin_create_price_offer(text, integer, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_stop_price_offer(uuid) to authenticated;
grant execute on function private.admin_stop_price_offer(uuid) to authenticated;
grant execute on function public.admin_grant_time(uuid, integer, integer, text) to authenticated;
grant execute on function private.admin_grant_time(uuid, integer, integer, text) to authenticated;
grant execute on function private.admin_mark_deal_notified(uuid) to authenticated;
grant execute on function public.admin_list_bank_requests() to authenticated;
grant execute on function private.admin_list_bank_requests() to authenticated;
grant execute on function public.admin_list_payments(text, text, integer, integer, uuid) to authenticated;
grant execute on function private.admin_list_payments(text, text, integer, integer, uuid) to authenticated;
grant execute on function public.admin_payment_totals() to authenticated;
grant execute on function private.admin_payment_totals() to authenticated;
grant execute on function public.grant_platform_role(uuid, public.app_role) to authenticated;
grant execute on function private.grant_platform_role(uuid, public.app_role) to authenticated;
grant execute on function public.revoke_platform_role(uuid, public.app_role) to authenticated;
grant execute on function private.revoke_platform_role(uuid, public.app_role) to authenticated;

-- ── 7. Supabase Auth ────────────────────────────────────────────────────
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;

-- ── The ledger ──────────────────────────────────────────────────────────
-- Its policy helper; the reports (security invoker: row level security
-- picks the book); DriveRush su's writes (each checks private.is_su).
grant execute on function private.owns_ledger_book(uuid) to authenticated;
grant execute on function public.ledger_trial_balance(uuid, date) to authenticated;
grant execute on function public.ledger_monthly(uuid, date, date) to authenticated;
-- The money pages' reads (owner, 2026-12-09: worked out in Postgres), each
-- security invoker over the reports above and school_earnings.
grant execute on function public.school_statement(uuid, text) to authenticated;
grant execute on function public.finance_overview(text) to authenticated;
grant execute on function public.school_earnings_totals(uuid) to authenticated;
grant execute on function public.admin_post_adjustment(uuid, date, text, jsonb) to authenticated;
grant execute on function private.admin_post_adjustment(uuid, date, text, jsonb) to authenticated;
grant execute on function public.admin_reverse_entry(uuid, text) to authenticated;
grant execute on function private.admin_reverse_entry(uuid, text) to authenticated;
grant execute on function public.admin_close_period(date, text) to authenticated;
grant execute on function private.admin_close_period(date, text) to authenticated;
grant execute on function public.admin_reopen_period(date, text) to authenticated;
grant execute on function private.admin_reopen_period(date, text) to authenticated;
grant execute on function public.admin_refund_reference(uuid) to authenticated;
grant execute on function private.admin_refund_reference(uuid) to authenticated;
grant execute on function public.admin_list_learners(text, uuid, text, text, text, text, integer, integer) to authenticated;
grant execute on function private.admin_list_learners(text, uuid, text, text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_learner_detail(uuid) to authenticated;
grant execute on function private.admin_learner_detail(uuid) to authenticated;
grant execute on function public.admin_learning_metrics(integer) to authenticated;
grant execute on function private.admin_learning_metrics(integer) to authenticated;
grant execute on function public.admin_conversion(integer) to authenticated;
grant execute on function private.admin_conversion(integer) to authenticated;
grant execute on function public.admin_revenue_months(integer) to authenticated;
grant execute on function private.admin_revenue_months(integer) to authenticated;
grant execute on function public.admin_referral_stats(integer) to authenticated;
grant execute on function private.admin_referral_stats(integer) to authenticated;

-- ── Unit economics (su only; owner, 2026-12-10) ─────────────────────────
grant execute on function public.su_unit_economics(date, date, text, uuid, text, integer, text) to authenticated;
grant execute on function private.su_unit_economics(date, date, text, uuid, text, integer, text) to authenticated;
grant execute on function public.su_unit_economics_breakdown(date, date, uuid, text, integer) to authenticated;
grant execute on function private.su_unit_economics_breakdown(date, date, uuid, text, integer) to authenticated;
grant execute on function public.su_customer_personas(date, date, text, text) to authenticated;
grant execute on function private.su_customer_personas(date, date, text, text) to authenticated;
grant execute on function public.su_cost_categories() to authenticated;
grant execute on function private.su_cost_categories() to authenticated;
grant execute on function public.su_cost_entries(date, date) to authenticated;
grant execute on function private.su_cost_entries(date, date) to authenticated;
grant execute on function public.su_economics_targets() to authenticated;
grant execute on function private.su_economics_targets() to authenticated;
grant execute on function public.su_save_cost_category(uuid, text, text, text, text) to authenticated;
grant execute on function private.su_save_cost_category(uuid, text, text, text, text) to authenticated;
grant execute on function public.su_archive_cost_category(uuid, boolean) to authenticated;
grant execute on function private.su_archive_cost_category(uuid, boolean) to authenticated;
grant execute on function public.su_save_cost_entry(uuid, uuid, date, date, integer, text, text) to authenticated;
grant execute on function private.su_save_cost_entry(uuid, uuid, date, date, integer, text, text) to authenticated;
grant execute on function public.su_delete_cost_entry(uuid) to authenticated;
grant execute on function private.su_delete_cost_entry(uuid) to authenticated;
grant execute on function public.su_save_economics_target(text, text, numeric, numeric, numeric) to authenticated;
grant execute on function private.su_save_economics_target(text, text, numeric, numeric, numeric) to authenticated;
