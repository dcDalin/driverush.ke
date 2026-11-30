-- ===================================================
-- TABLE: public.learner_events
-- ===================================================
-- What learners did, one row per thing, as each phone recorded it (owner,
-- 2026-11-30: progress in the database, offline first). The phone makes the
-- id, queues events while offline and sends them in batches
-- (`public.record_learner_events`); an id seen before is accepted and changes
-- nothing, so a resend is always safe. Every derived table (levels, tasks,
-- signs, days, summaries) is built from these in the same transaction.
--
-- occurred_at is the phone's time corrected for its clock (sent_at against
-- the server's now) and clamped; client_occurred_at keeps what it sent. Raw
-- events are kept for private.progress_limits().event_keep (180 days); the
-- derived tables are kept for good. No client reads or writes them.
create table public.learner_events (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  track_id uuid not null,
  kind public.learner_event_kind not null,
  level_id text check (level_id is null or char_length(level_id) between 1 and 80),
  challenge_id text check (challenge_id is null or char_length(challenge_id) between 1 and 80),
  sign_code text check (sign_code is null or char_length(sign_code) between 1 and 20),
  level_revision smallint check (level_revision is null or level_revision between 1 and 1000),
  payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 2048),
  occurred_at timestamptz not null,
  client_occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  app_version text check (app_version is null or char_length(app_version) <= 40),
  device_id uuid,
  session_id uuid,
  from_guest boolean not null default false,
  -- False while its level, task or sign is not in the catalog yet.
  derived boolean not null default true,
  foreign key (track_id, user_id)
    references public.learner_tracks (id, user_id) on delete cascade
);

create index learner_events_user_received_idx on public.learner_events (user_id, received_at);
create index learner_events_track_occurred_idx on public.learner_events (track_id, user_id, occurred_at);
create index learner_events_received_idx on public.learner_events (received_at);
create index learner_events_kind_occurred_idx on public.learner_events (kind, occurred_at);
create index learner_events_underived_idx on public.learner_events (received_at) where not derived;

comment on table public.learner_events is
  'What learners did (attempts, levels, signs, practice time), as each phone recorded it. Kept 180 days; the derived tables keep the totals.';
