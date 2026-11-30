-- ===================================================
-- TRIGGERS: progress
-- ===================================================
create or replace trigger learner_progress_set_updated_at
  before update on public.learner_progress
  for each row execute function private.set_updated_at();

-- A saved store also raises the progress tables (its floor): see
-- private.merge_progress_blob.
create or replace trigger learner_progress_merge
  after insert or update of data on public.learner_progress
  for each row execute function private.merge_progress_blob();

-- The learner's other phones hear that a store was saved:
-- private.broadcast_progress_saved.
create or replace trigger learner_progress_broadcast
  after insert or update of data on public.learner_progress
  for each row execute function private.broadcast_progress_saved();
