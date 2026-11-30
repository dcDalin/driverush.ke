-- ===================================================
-- TABLE: learner_tracks
-- ===================================================
-- A learner's progress tracks (owner, 2026-11-30). Every learner has one own
-- track (school_id null), made with their account; each school they pay for
-- adds one track for that school, started as a copy of the progress they were
-- on. Passes belong to a track and run in parallel across tracks. The learner
-- chooses which track the app loads (the latest chosen_at): its board
-- progress, its livery, its pass. Only the board course is kept per track
-- (private.track_stores()); every other store stays on the own track.
create table public.learner_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  school_id uuid references public.schools (id) on delete cascade,
  copied_from uuid references public.learner_tracks (id) on delete set null,
  chosen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index learner_tracks_own_idx
  on public.learner_tracks (user_id) where school_id is null;
create unique index learner_tracks_school_idx
  on public.learner_tracks (user_id, school_id) where school_id is not null;
create index learner_tracks_school_id_idx on public.learner_tracks (school_id);
create index learner_tracks_copied_from_idx on public.learner_tracks (copied_from);
create index learner_tracks_chosen_idx
  on public.learner_tracks (user_id, chosen_at desc);

comment on table public.learner_tracks is
  'A learner''s progress tracks: one own track, one per school paid for. The latest chosen_at is the one in use.';
