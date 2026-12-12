-- ===================================================
-- TABLES: notifications (owner, 2026-11-30)
-- ===================================================
-- In the app (live) and by email, chosen per kind in preferences, for the
-- people who run a school, learners and DriveRush staff.
--
--   notification_kinds        the catalogue, kept in step with the code
--                             (supabase/functions/_shared/notification-kinds.ts) by
--                             private.notification_kinds_sync
--   notifications             one row per person told, by private.notify
--   notification_preferences  a person's in-app, email and push switches per
--                             kind, everywhere or for one school
--   notification_scopes       per school: everything, my branches and my
--                             students, or nothing

create table public.notification_kinds (
  key text primary key check (key ~ '^[a-z_]{3,48}$'),
  audience text not null check (audience in ('school', 'learner', 'staff', 'account')),
  category text not null,
  default_in_app boolean not null,
  default_email boolean not null,
  -- Web push (owner, 2026-12-12): on by default for the learner's kinds,
  -- sent only to a phone that allowed it (push_subscriptions).
  default_push boolean not null default false,
  -- Who in a school may get a school kind.
  roles public.school_role[] not null default '{}',
  label text not null,
  description text not null,
  -- Taken out of the code: kept (old notifications point at it), never sent.
  retired_at timestamptz,
  updated_at timestamptz not null default now()
);

comment on table public.notification_kinds is
  'Every kind of notification: audience, defaults, words for preferences. Data from the code (notification_kinds_sync); never deleted, retired.';

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  kind text not null references public.notification_kinds (key),
  school_id uuid references public.schools (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  audit_event_id uuid references public.school_audit_events (id) on delete set null,
  student_link_id uuid references public.school_student_links (id) on delete set null,
  -- Names and numbers for the words (rendered in the app as plain text).
  params jsonb not null default '{}'::jsonb
    check (jsonb_typeof(params) = 'object' and octet_length(params::text) <= 2048),
  -- Where it opens: a path on the site, never another site.
  path text check (path is null or path ~ '^/[^/\\]'),
  -- One notification per thing per person (a job run twice, a class).
  dedupe_key text not null,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  archived_at timestamptz,
  email_state text not null default 'none'
    check (email_state in ('none', 'queued', 'sent', 'failed')),
  -- By push instead of email (owner, 2026-12-12): one channel each, push
  -- when the person has a phone that allowed it and the switch is on.
  push_state text not null default 'none'
    check (push_state in ('none', 'queued', 'sent', 'failed')),
  check (email_state <> 'queued' or push_state <> 'queued'),
  unique (recipient_id, dedupe_key)
);

-- The bell (newest first), the unread count per school, the prune by age.
create index notifications_recipient_idx
  on public.notifications (recipient_id, created_at desc, id desc);
create index notifications_unread_idx
  on public.notifications (recipient_id, school_id)
  where read_at is null and archived_at is null;
create index notifications_time_brin on public.notifications using brin (created_at);
create index notifications_kind_idx on public.notifications (kind);
create index notifications_school_idx on public.notifications (school_id) where school_id is not null;
create index notifications_actor_idx on public.notifications (actor_id) where actor_id is not null;
create index notifications_event_idx on public.notifications (audit_event_id) where audit_event_id is not null;
create index notifications_link_idx on public.notifications (student_link_id) where student_link_id is not null;

comment on table public.notifications is
  'One notification for one person: read on the bell, and by email when its switch is on. Written by private.notify only.';

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null references public.notification_kinds (key),
  -- Null: everywhere; a school: only there (wins over everywhere).
  school_id uuid references public.schools (id) on delete cascade,
  in_app boolean not null,
  email boolean not null,
  -- Null: the kind's default (most people never touch push).
  push boolean,
  updated_at timestamptz not null default now()
);

-- One switch set per (person, kind, school or everywhere).
create unique index notification_preferences_one_idx
  on public.notification_preferences (user_id, kind, coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index notification_preferences_kind_idx on public.notification_preferences (kind);
create index notification_preferences_school_idx
  on public.notification_preferences (school_id) where school_id is not null;

comment on table public.notification_preferences is
  'A person''s in-app, email and push switches per kind, everywhere or for one school. Written by set_notification_preference and set_notification_push.';

create table public.notification_scopes (
  user_id uuid not null references auth.users (id) on delete cascade,
  school_id uuid not null references public.schools (id) on delete cascade,
  -- all: everything in the school; mine: my branches and the students I
  -- added; none: nothing from this school.
  scope text not null check (scope in ('all', 'mine', 'none')),
  updated_at timestamptz not null default now(),
  primary key (user_id, school_id)
);

create index notification_scopes_school_idx on public.notification_scopes (school_id);

comment on table public.notification_scopes is
  'How much of a school a person hears: all, mine (my branches and students I added) or none. Owners default to all, admins to mine.';
