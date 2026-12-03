# Points and leaderboards

Owner, 2026-12-03: leaderboards for everyone, for each driving school's
class, and for theory; names shown as a first name and the surname's
initial with the learner's school ("Mark K. · AA"), on by default with a
switch to hide; guests never listed; competitive and communal, and private.
Schools are never ranked against each other.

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

| Who                                          | Listed                          |
| -------------------------------------------- | ------------------------------- |
| A learner with an account and points         | Yes, unless they hid themselves |
| A learner with no points (this week or ever) | No                              |
| A learner who turned the switch off          | No; they keep their points      |
| DriveRush staff (su, admin)                  | Never                           |
| A guest                                      | Never (no account)              |

A school's board lists only its current students: an active link that is
current (`private.link_is_current`: the pass running, or ended less than 30
days ago). Not a pending invite, not a past student. Its owner and admins,
its current students and DriveRush staff may look at it
(`private.can_read_school_board`); anyone else is refused (`42501`).

The school shown on a row is the learner's latest current enrolment, or "No
school".

## Names

`profiles.display_name` is the name the learner wrote, null for the default:
the first word of their name and the last word's initial ("Mark Kamau" is
"Mark K."), else "Learner". The rule for a written name (2 to 40 characters,
trimmed with single spaces, a letter, no email, link or phone number of 7
digits or more) is `private.valid_display_name`, the CHECK on the column,
and `displayNameProblem` in `app/lib/leaderboard/display-name.ts`; the two
are tested on the same examples. A learner changes the name and the switch
only through `set_my_leaderboard_settings` (an empty name goes back to the
default); no client writes either column.

## Functions

| Function                                     | Who         | What                                                                                     |
| -------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------- |
| `leaderboard(board, period, school, limit)`  | anyone      | Rank, name, school, points, `is_me`; at most 100 rows. Never an id or email              |
| `my_leaderboard_rank(board, period, school)` | the learner | Rank (null when not listed), points, points to the next rank, that rank, how many listed |
| `my_leaderboard_school()`                    | the learner | The school whose board they are on ("My school")                                         |
| `my_leaderboard_settings()`                  | the learner | The name written, the default, the name shown, the switch                                |
| `set_my_leaderboard_settings(name, visible)` | the learner | Changes either; `invalid_display_name` when the name breaks the rule                     |

`board` is `board`, `theory` or `all`; `period` is `week` or `all`. Ties
share a rank (1, 2, 2, 4); who got there first is shown first.

Every board is ranked when it is read: fine for tens of thousands of
learners. Past that, keep the ranks in a table the nightly job and the
refresh update.

## In the app

- `/leaderboard` (`app/routes/leaderboard.tsx`): tabs Everyone (board and
  theory points), My school (when the learner has one) and Theory; This week
  or All time. Both are in the address (`?tab=`, `?period=`). The top 50, a
  medal for the first three, the learner's place pinned above the tab bar
  ("You're #128 this week, 340 points behind #127"). Private (`privatePage`;
  the service worker and robots.txt leave it alone).
- `/account/settings` (`app/routes/account-settings.tsx`): the name (a form,
  `LeaderboardNameSchema`) and "Show me on leaderboards" (one tap).
- The end card of a drive or lesson (`RankMoveLine`): for a signed-in
  learner, after the attempt is sent, "You moved up to #12 this week" when
  their place on the everyone board this week is better than the one this
  phone last saw.
- The school overview's "Top of the class this week" (`TopOfClass`): its
  first five, through `/api/leaderboard`.
- Links: the account menu (Leaderboards, Your settings) and the home page.

## Tests

- pgTAP `supabase/tests/database/leaderboards.test.sql`: points from drives
  and lessons, rounding, `best_ms`, resets, the week (the difference, late
  syncs, order, the next week), who is listed, ranks and ties, hiding,
  names, a school's board and who may read it, the tables closed to clients.
  The guards and the manifest cover the functions.
- Unit: `app/lib/leaderboard/*.test.ts`, `app/schemas/leaderboard.test.ts`.
- Database: `test/db/leaderboards.test.ts` (real accounts through the API).
- Routes: `test/routes/leaderboard.test.ts` (the loaders and the settings
  action).

## Seeds

`npm run db:seed` builds points from the demo practice through the derive.
`seed/src/steps/leaderboards.ts` hides two learners and writes two names.
