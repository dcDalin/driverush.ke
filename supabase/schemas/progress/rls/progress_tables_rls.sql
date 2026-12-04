-- ===================================================
-- ACCESS: learner events and the progress tables
-- ===================================================
-- Reads:  DriveRush staff. Learners keep their own progress on the phone
--         (and read their own lesson attempts);
--         schools read their own track of their students, and staff
--         everyone, through the progress read functions (owner-rights, with
--         their own guards), never these tables directly.
-- Writes: No client: private.ingest_learner_events (through
--         record_learner_events), private.merge_progress_blob (trigger), the
--         nightly job.
-- Grants: anon: none; authenticated: SELECT (staff only, by policy)
alter table public.learner_events enable row level security;
create policy "learner_events: staff read"
  on public.learner_events for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_level_progress enable row level security;
create policy "learner_level_progress: staff read"
  on public.learner_level_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_task_progress enable row level security;
create policy "learner_task_progress: staff read"
  on public.learner_task_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_rule_faults enable row level security;
create policy "learner_rule_faults: staff read"
  on public.learner_rule_faults for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_sign_progress enable row level security;
create policy "learner_sign_progress: staff read"
  on public.learner_sign_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_mock_results enable row level security;
create policy "learner_mock_results: staff read"
  on public.learner_mock_results for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_daily_activity enable row level security;
create policy "learner_daily_activity: staff read"
  on public.learner_daily_activity for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_track_summary enable row level security;
create policy "learner_track_summary: staff read"
  on public.learner_track_summary for select to authenticated
  using ((select private.is_staff()));

alter table public.platform_daily_stats enable row level security;
create policy "platform_daily_stats: staff read"
  on public.platform_daily_stats for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_block_progress enable row level security;
create policy "learner_block_progress: staff read"
  on public.learner_block_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_skill_progress enable row level security;
create policy "learner_skill_progress: staff read"
  on public.learner_skill_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_lesson_progress enable row level security;
create policy "learner_lesson_progress: staff read"
  on public.learner_lesson_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_chapter_progress enable row level security;
create policy "learner_chapter_progress: staff read"
  on public.learner_chapter_progress for select to authenticated
  using ((select private.is_staff()));

alter table public.learner_course_progress enable row level security;
create policy "learner_course_progress: staff read"
  on public.learner_course_progress for select to authenticated
  using ((select private.is_staff()));

-- A learner reads their own goes at lessons; schools only through
-- school_theory_overview and school_theory_lesson.
alter table public.learner_lesson_attempts enable row level security;
create policy "learner_lesson_attempts: own or staff read"
  on public.learner_lesson_attempts for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));
