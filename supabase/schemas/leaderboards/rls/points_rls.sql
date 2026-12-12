-- ===================================================
-- ACCESS: public.learner_point_items, public.learner_points, public.learner_points_week
-- ===================================================
-- Reads:  No client, the learner included: the leaderboards are read through
--         leaderboard, my_leaderboard_rank (names, schools and points only,
--         never an id), and staff through the same functions.
-- Writes: No client: private.raise_points, private.refresh_learner_points.
-- Grants: anon: none; authenticated: none
alter table public.learner_point_items enable row level security;
alter table public.learner_points enable row level security;
alter table public.learner_points_week enable row level security;

create policy "learner_point_items: clients no access"
  on public.learner_point_items for all to anon, authenticated
  using (false) with check (false);

create policy "learner_points: clients no access"
  on public.learner_points for all to anon, authenticated
  using (false) with check (false);

create policy "learner_points_week: clients no access"
  on public.learner_points_week for all to anon, authenticated
  using (false) with check (false);

-- ===================================================
-- ACCESS: public.learner_board_standings
-- ===================================================
-- Reads:  No client: private.notify_nudges reads it (names go out masked).
-- Writes: No client: private.refresh_board_standings.
-- Grants: anon: none; authenticated: none
alter table public.learner_board_standings enable row level security;

create policy "learner_board_standings: clients no access"
  on public.learner_board_standings for all to anon, authenticated
  using (false) with check (false);
