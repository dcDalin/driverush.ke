# Points and leaderboards

Owner, 2026-12-03: leaderboards for everyone, for each driving school's
class, and for theory; competitive and communal. Owner, 2026-12-04: accounts
are required, and learners show by their **@username**, linked to their
profile; a private profile shows as a lock and a masked username ("m****").
The 2026-12-03 written leaderboard name and the "hide me" switch are gone.
Schools are never ranked against each other. Who sees a name:
[accounts.md](accounts.md#who-sees-a-name).

## Points

| Rule             | What it means                                                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A driving task   | Its best score (0 to 1,000, shown as a percentage) to the whole percent, times 10: 905 is 91%, 910 points. The best on any of the learner's tracks counts                                          |
| A theory lesson  | Its best go's score (0 to 100) times 10. A lesson finished on a phone that sends no goes counts its score once finished                                                                            |
| All time         | The sum over the tasks and lessons in the course now (retired ones drop out)                                                                                                                       |
| This week        | What the bests rose by since Monday 00:00 in Nairobi: a new best adds only the difference. A drive is counted in the week it was driven, so a drive from Sunday synced on Monday counts for Sunday |
| Never taken back | A reset, an ended pass or a worse drive leaves the points as they are; driving the same best again after a reset earns nothing new                                                                 |

The copy on the page is `POINTS_RULE` (`app/lib/leaderboard/points.ts`):
"Every 1% you score on a level or lesson is 10 points; a new best adds the
difference."

Points are a learner's, not a track's: several passes (one track each) do
not multiply them.

## Practice

Owner, 2026-12-13: time on the sign trainers and the theory drill counts,
on a board of its own. Practice is whole minutes, not points: the
`sign_seconds` and `drill_seconds` of the learner's days on the own track
(`learner_daily_activity`), all time and since Monday. The time is already
capped: a gap between taps counts at most 60 seconds, an event 30 minutes
and a day 8 hours (`active-time.ts`, `private.add_activity`). Practice is
never in the points total, so the Everyone board stays points only.
`private.refresh_learner_points` keeps it in `learner_points.practice_points`
and `learner_points_week.practice_gain`. The page's line is `PRACTICE_RULE`:
"Practice counts the minutes you spend naming signs and answering the
theory drill."

## Where they are kept

`supabase/schemas/leaderboards/`:

- `learner_point_items`: one task or lesson for one learner, its `best` in
  points ever, and `week_base`, the best before the week in `week_start`
  began. The week's gain is `best - week_base` while `week_start` is this
  week; an item untouched this week gained nothing, so there is no nightly
  rollover.
- `learner_points`: all-time board, theory and total points per learner.
- `learner_points_week`: one row per learner and week they raised a best
  (board, theory, total gain), kept as history.

Written in two places, so the same events in any order give the same bests
and the same week:

1. `private.apply_learner_event` calls `private.raise_points` for a passed
   drive and a finished lesson, with when it happened. Points earned before
   the current week raise the week's base too.
2. `private.refresh_track_summary` (after every ingest, saved-store merge,
   and the nightly refresh) calls `private.refresh_learner_points`: it raises
   the bests from `learner_task_progress` and `learner_lesson_progress` (the
   saved stores' floors, older phones' lessons; counted as learned now) and
   sums the totals.

No client reads these tables (`"clients no access"` policies, no grants).

A driving task's `best_ms` is the time of its best-scoring drive, the
quicker on a tie (as `beats` in `app/lib/board/score.ts`), never a quicker
drive with a worse score.

## Who is listed

| Who                                          | Listed                                 |
| -------------------------------------------- | -------------------------------------- |
| An onboarded learner with points             | Yes, by username                       |
| A learner whose profile is private           | Yes, masked ("m****", a lock), no link |
| A learner with no points (this week or ever) | No                                     |
| DriveRush staff (su, admin)                  | Never                                  |

Only signed-in people may look (accounts are required). A school's board
lists only its current students: an active link that is current
(`private.link_is_current`: the pass running, or ended less than 30 days
ago). Not a pending invite, not a past student. Its owner and admins, its
current students and DriveRush staff may look at it
(`private.can_read_school_board`); anyone else is refused (`42501`).

The school shown on a row is the learner's latest current enrolment, or "No
school".

## Names

A row is the learner's username (`profiles.username`), or its mask when
their profile is private and the caller is someone else
(`private.mask_username`, applied in `private.leaderboard`, so a private
username never leaves the database). DriveRush staff, and a school's owner
and admins on its own board, see through the mask and also get each
`full_name`; everyone else gets null. The rules for usernames and names:
[accounts.md](accounts.md).

## Functions

| Function                                     | Who         | What                                                                                                                                                                          |
| -------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `leaderboard(board, period, school, limit)`  | signed in   | Rank, username (or its mask, `masked`), `is_private`, `full_name` (staff and a school's people on its board), school, points, `is_me`; at most 100 rows. Never an id or email |
| `my_leaderboard_rank(board, period, school)` | the learner | Rank (null when not listed), points, points to the next rank, that rank, how many listed                                                                                      |
| `my_leaderboard_school()`                    | the learner | The school whose board they are on ("My school")                                                                                                                              |

`board` is `board`, `theory` or `all`; `period` is `week` or `all`. Ties
share a rank (1, 2, 2, 4); who got there first is shown first.

Every board is ranked when it is read: fine for tens of thousands of
learners. Past that, keep the ranks in a table the nightly job and the
refresh update.

## In the app

- `/leaderboard` (`app/routes/leaderboard.tsx`): tabs Everyone (board and
  theory points), My school (when the learner has one), Theory and Practice
  (minutes, shown "42 min"; its own empty card leads to the drill); This
  week or All time. Both are in the address (`?tab=`, `?period=`). The top 50, a
  medal for the first three, the learner's place pinned above the tab bar
  ("You're #128 this week, 340 points behind #127"). Behind the wall (the
  service worker and robots.txt leave it alone). A row links to
  `/<username>` (`app/routes/profile.tsx`); a private one is a lock. A
  profile shows points and places, then practice: minutes, signs named and
  drill answers.
- `/account/settings` (`app/routes/account-settings.tsx`): the name, the
  username and public or private ([accounts.md](accounts.md)).
- The end card of a drive or lesson (`RankMoveLine`): for a signed-in
  learner, after the attempt is sent, "You moved up to #12 this week" when
  their place on the everyone board this week is better than the one this
  phone last saw.
- The school overview's "Top of the class this week" (`TopOfClass`): its
  first five, through `/api/leaderboard`.
- Links: the account menu (Leaderboards, Your settings) and the home page.

## Standings for the nudges

`public.learner_board_standings` (owner, 2026-12-12) keeps one row per
learner and board (Kenya, and their school's: the school their leaderboard
shows) for this week: their place and points now, and at the last run
(`prev_rank`, `prev_points`). `private.refresh_board_standings`, at the
start of the nudge job, ranks the week's listed learners once (the same
rule as `private.leaderboard_scores`) and moves today's place into `prev`
when the day changed; a new week or a new school starts again, and rows not
ranked today are deleted. So "someone passed you" is a join on this table,
never a count per learner, and it never grows past this week's learners.
No client reads it. The nudges: [notifications.md](notifications.md#nudges).

## Tests

- pgTAP `supabase/tests/database/leaderboards.test.sql`: points from drives
  and lessons, rounding, `best_ms`, resets, the week (the difference, late
  syncs, order, the next week), who is listed, ranks and ties, private
  learners masked (and who sees through it), a school's board and who may
  read it, the tables closed to clients.
  The guards and the manifest cover the functions.
- Unit: `app/lib/leaderboard/*.test.ts`.
- Database: `test/db/leaderboards.test.ts` (real accounts through the API).
- Routes: `test/routes/leaderboard.test.ts` (the wall, the loaders and the
  settings action).

## Seeds

`npm run db:seed` builds points from the demo practice through the derive.
`seed/src/steps/profiles.ts` gives every account a username and makes about
one learner in seven private.
