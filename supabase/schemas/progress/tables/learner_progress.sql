-- ===================================================
-- TABLE: public.learner_progress
-- ===================================================
-- A signed-in learner's saved progress: one row per app store and track,
-- holding what that store keeps in localStorage (data) and the store's
-- persist version. The board course is kept per track (owner, 2026-11-30:
-- one progress per pass, private.track_stores()); every other store lives on
-- the learner's own track only. The learner reads and writes their own rows
-- (a track whose pass has ended is read-only, private.can_write_progress);
-- a school reads its own track of its students through
-- school_student_progress.
create table public.learner_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  track_id uuid not null,
  store text not null check (store in (
    'board', 'pelican', 'signs3d', 'streak', 'daily-drive', 'test', 'proud', 'theory',
    'board-lessons', 'theory-drill'
  )),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 262144),
  version integer not null default 1 check (version >= 0),
  updated_at timestamptz not null default now(),
  primary key (track_id, store),
  foreign key (track_id, user_id)
    references public.learner_tracks (id, user_id) on delete cascade
);

create index learner_progress_user_idx on public.learner_progress (user_id);
create index learner_progress_track_user_idx on public.learner_progress (track_id, user_id);

comment on table public.learner_progress is
  'A learner''s saved progress, one row per app store and track (the board per track, the rest on the own track).';
