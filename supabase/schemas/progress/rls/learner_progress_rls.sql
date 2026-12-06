-- ===================================================
-- ACCESS: public.learner_progress
-- ===================================================
-- Reads:  A learner reads their own rows, on every track. Their school
--         (owner, branch admin) reads its own track of them, and staff read
--         them, through school_student_progress.
-- Writes: A learner inserts and updates their own rows where
--         private.can_write_progress allows: any store on their own track;
--         on a school track only the board course, and only while a pass on
--         it runs (an ended pass's track is read-only). They may delete
--         their own rows where they may write them.
-- Grants: anon: none; authenticated: SELECT, INSERT(data, store, track_id, user_id, version),
--         UPDATE(data, store, track_id, user_id, version), DELETE
alter table public.learner_progress enable row level security;

create policy "learner_progress: read own"
  on public.learner_progress for select to authenticated
  using (user_id = (select auth.uid()));

create policy "learner_progress: insert own"
  on public.learner_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_write_progress(track_id, store));

create policy "learner_progress: update own"
  on public.learner_progress for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.can_write_progress(track_id, store));

create policy "learner_progress: delete own"
  on public.learner_progress for delete to authenticated
  using (user_id = (select auth.uid()) and private.can_write_progress(track_id, store));
