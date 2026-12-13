# Learner progress

How a learner's practice gets from their phone into the database, and what
schools and DriveRush staff read from it (owner, 2026-11-30). Offline first,
with no sync engine: the phone works without a connection and its practice
reaches the server exactly once, whenever a connection appears.

## 1. The picture

```
phone                                         database
-----                                         --------
stores (localStorage)  -- saved whole -->     learner_progress  (the device copy)
   |                                               | trigger: raise the tables, never lower
   | emit                                          v
   v                                          learner_events --> progress tables
outbox (IndexedDB) -- record_learner_events -->     (levels, tasks, mistakes, signs,
                                                     mocks, days, one summary a track)
                                                          |
                              school reads <--------------+--------------> staff reads
```

- **The stores stay the working copy.** The board, both sign trainers, the
  theory drill (`theory-drill`, saved whole only: it sends no events yet), the
  streak, the test card: all read and write localStorage, as before. Each is
  still saved whole to `learner_progress` (the copy a new phone starts from).
- **Every moment of practice is also an event** with its own id: a level
  opened or finished, an attempt at a driving task (with its mistakes), a mock
  test, a sign graded, time practised, a reset, a locked level met. The
  database builds real tables from them.
- **The saved stores are a floor.** A trigger folds what a saved store shows
  (levels done, best stars, mock best, sign boxes, streak, test date) into the
  tables, raising and never lowering. That covers progress from before events,
  old app builds, and the board copied to a school's track when a learner pays
  ("done before joining").

## 2. The course catalog

The tables count against a catalog of the course kept in the database
(`supabase/schemas/progress/tables/catalog.sql`): courses, units, levels,
driving tasks and signs. It is built from the code, never typed by hand:

```bash
npm run catalog:build
```

writes `supabase/catalog/catalog.json` (committed),
`app/lib/progress/catalog-revisions.gen.ts` and, when the catalog changed, a
migration `supabase/migrations/<version>_catalog.sql` (owner, 2026-12-09:
no build writes to the database). The migration carries the small lists
whole and only the rows that are new or changed
(`scripts/lib/data-migrations.ts`, `catalogChange`): `private.catalog_sync`
upserts and never deletes, so the database ends up with the whole catalog.
Supabase's GitHub integration applies it on the push to `main`, in order
with the schema it needs; `db:reset` and the full seed run it too. A unit
test fails when the code and the file differ, and
`scripts/lib/data-migrations.test.ts` when the file is ahead of its newest
migration.

- A level's **revision** goes up only when what it teaches changes (a hash of
  its material fields). Old completions stay; the student page says "updated
  since".
- A level that leaves the course is **retired**, never deleted: it drops out of
  readiness and the funnel, and stays in a learner's history.
- A renamed or split level keeps its old id as an **alias** (`formerly` in
  `app/lib/board/curriculum.ts`), so events and saved stores with the old id
  still count.

How to change a level: `docs/schools/changing-things.md`, section 7b.

## 3. Events

Kinds: `level_started`, `level_completed`, `task_attempt`, `mock_finished`,
`sign_graded`, `block_answered`, `practice_time`, `paywall_seen`,
`offer_shown`, `progress_reset`, `drill_graded`.

`drill_graded` (owner, 2026-12-13) is a theory drill question graded:
`{question, result, box}` (`app/lib/theory-drill-store.ts`), on the own
track. It counts the day's `drill_answered`; the run's time is
`practice_time` on the surface `drill` (`drill_seconds`). With the sign
trainers' `sign_graded` and `sign_seconds` they are the learner's practice:
in the summary (`signs_graded`, `drill_answered`, `drill_seconds`, own track
only, as signs), on a school's student page and the console's learner page
(the Sign practice and Theory drill tiles), on the profile and on the
practice leaderboard ([leaderboards.md](leaderboards.md#practice)).

`offer_shown` (owner, 2026-12-03) is a pass offer shown:
`{surface, school?}`, the surface one of `board_wall`, `lesson_wall`,
`signs_limit`, `level_done`, `chapter_done`, `streak`, `invite`
(`app/lib/pass/offer-shown.ts`). Like `paywall_seen` it goes on the own
track, is kept raw (nothing is derived from it) and is first to go when the
outbox is full; the console's Growth page reads it (`admin_conversion`,
[analytics.md](analytics.md)).

A theory lesson (section 11) sends `level_started` and `level_completed` with
the lesson's id and `payload.kind: "lesson"`, one `block_answered` per block
(`{block, hash, score, tries, revealed, seconds, skills: [{id, box}]}`) and
practice time on `theory`.

- Made by `emitEvent` (`app/lib/progress/events/emit.ts`), the only part the
  stores import. It stamps an id, the time, the account and the track. Board
  events (time on the board included) go on the board's track; everything
  else (signs, theory) on the learner's own track. The server puts theory on
  the own track whatever the phone says.
- Sent by `record_learner_events(sent_at, events)`
  (`supabase/schemas/progress/functions/record_learner_events.sql`). Each
  event is accepted or refused with a reason (`bad_event`, `wrong_user`,
  `too_old`, `bad_track`, `track_ended`, `no_account`). An id already stored
  is accepted again and changes nothing, so a resend is always safe.
- The server corrects the phone's clock from `sent_at`, refuses events older
  than 60 days (how long a phone may stay offline, owner 2026-12-06; it has
  nothing to do with a pass's length), clamps future times, and accepts a
  school track only if its pass ran when the event happened.
- Caps: 200 events and 256 KB a batch, 3,000 events an hour a learner. Over
  the hourly cap, events are left out of both lists and `retry_after_s` says
  when to try again.
- Raw events are kept 180 days; their totals are kept for good.

### The outbox (`app/lib/progress/events/outbox.ts`)

| Case                                 | What happens                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Offline for days                     | Kept in IndexedDB, up to 5,000 events and 60 days offline (the server's limit, not a pass's)          |
| Storage full                         | Practice time and level opens go first; attempts and completions stay                                 |
| No IndexedDB (private mode)          | A queue of 300 in localStorage                                                                        |
| Page closed before saving            | What is in memory spills to localStorage on `pagehide`, and moves in next time                        |
| Two tabs                             | One sends at a time (a Web Lock); the ids make a double send harmless                                 |
| Answer lost                          | The same ids go again; the server accepts them and changes nothing                                    |
| Server down or slow                  | Back off from 30 seconds to 15 minutes; a too-large batch is halved                                   |
| A bad event                          | Refused for good and dropped; it never blocks the queue                                               |
| Shared phone                         | Only the signed-in learner's events are sent; the rest wait for their owner                           |
| Practice before the session is read  | Kept as this visit's, then claimed for the account once it is known                                   |
| Sign-out                             | A last send (3 seconds at most), then a new device id; the phone's stores and saved pages are cleared |
| Pass ended or switched while offline | Events keep the track they were made on; the server takes them if the pass ran then                   |

Sent at start, 30 seconds after practice, when the page is hidden and when the
connection comes back (`flush-triggers.ts`). Time practised is the gaps between
taps, each up to 60 seconds (3 minutes on a watched level), with no timers
(`active-time.ts`).

## 4. Several phones

Two phones never wipe each other. When saved stores differ, they are merged
(`app/lib/progress/merge.ts`): levels read are a union, best stars, scores and
mock tests take the best, each review box the latest, the streak the latest
day. A reset is a floor in time: what it cleared is not brought back from the
other phone. Every rule gives the same answer in any order and when repeated
(`merge.test.ts` checks it on generated cases).

A phone pulls and merges when another one saves (a data-free message on the
learner's private `user:<id>` realtime topic), when the tab comes back after a
minute, and when the connection returns. The board refreshes only between
drives, never mid-drive.

## 5. Offline, screen by screen

| Surface                               | Offline                                                                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Board, levels, signs trainers         | Work fully; practice queues up                                                                                                                   |
| A paid pass                           | Kept on the phone per learner, so a running pass is never locked out; it lapses on the phone once it ends                                        |
| `/pass`, joining a school, signing in | Need a connection                                                                                                                                |
| School dashboard and console          | The last screen stays, with a banner; changes are refused, not queued; no live re-reads until back; a page never opened shows the offline screen |

In the browser: `e2e/specs/two-devices.spec.ts` (two phones, one offline:
every graded sign arrives once, both phones end with both phones' signs) and
`e2e/specs/offline.spec.ts` (the board and a level open offline, a running
pass is not locked out, a dashboard keeps its screen and refuses a change).
The service worker runs only in a build, so the board ones run with `CI=1`
after `npm run build`.

## 6. The tables and the summary

`learner_level_progress`, `learner_task_progress`, `learner_rule_faults`,
`learner_sign_progress`, `learner_block_progress`, `learner_skill_progress`,
`learner_mock_results`, `learner_daily_activity` and `learner_track_summary`
(`supabase/schemas/progress/tables/learner_derived.sql`). Counts add up, bests
take the best, firsts keep the first, so events may arrive in any order.

Definitions, kept in `private.progress_limits()` and mirrored in
`app/lib/progress/limits.ts` (a test keeps them equal):

| Term               | Meaning                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Readiness          | Board levels done out of the course, a driving level counting its best stars out of 3; the same as the app's count (`test/db/progress-parity.test.ts`) |
| Ready for the test | Readiness 80% or more                                                                                                                                  |
| Stuck              | 3 failed tries at the next driving task since its last pass, or the same next level over 7 active days                                                 |
| Not practising     | No practice for 7 days                                                                                                                                 |
| Practice day       | A Nairobi calendar day with any practice; at most 8 hours count a day                                                                                  |
| Streak             | Practice days in a row, checked when read (yesterday still counts today)                                                                               |
| Mock pass          | 4 of 5 tasks driven clean                                                                                                                              |

## 7. Who reads what

Schools (`supabase/schemas/progress/functions/school_progress_reads.sql`):
the roster, one student, the class overview. Board figures from the school's
own track; signs, time and the test from the learner's own. Never another
school's track or which pass the learner uses. The owner and every admin
see every branch (owner, 2026-11-30); a student of another school is not
found. The lists read current students only (`private.link_is_current`:
until 30 days after a pass ended or an invite lapsed); the roster's
`when=past` reads the rest. Practice tells the school's
dashboard live (a data-free `progress` message on `school:<id>`, re-read at
most every 30 seconds).

Staff (`supabase/schemas/progress/functions/admin_progress.sql`): every
learner, one learner in full, and the learning numbers. Staff only, on a
password or Google session.

### The numbers on Insights

| Number              | Definition                                                                         |
| ------------------- | ---------------------------------------------------------------------------------- |
| Active              | Learners with a practice day in the window                                         |
| Sign-ups            | Accounts made in the period (with a learner track)                                 |
| Activated           | Of sign-ups at least a week old, those who finished 5 levels in their first week   |
| Paid within 30 days | Of the period's sign-ups, those whose first settled payment came within 30 days    |
| Paywall to pass     | Of learners who met a locked level in the period, those who paid within 7 days     |
| Funnel              | Learners who finished each level, in course order                                  |
| Retention           | Of each sign-up week, the share with a practice day in each of the next four weeks |
| NTSA pass rate      | From the test card learners fill in (self-reported, with the number of results)    |
| Days to ready       | Median days from first practice to 80% readiness                                   |

PostHog keeps product analytics (screens, funnels of the app itself); these
numbers are about learning and stay in our database.

### The numbers on Growth and a school's reports

The console's Growth page (`admin_conversion`, `admin_revenue_months`) and
a school's overview trends, Branches comparison and Reports
(`school_enrolment_weeks`, `school_revenue_months`, `school_branch_compare`,
`school_report`) are in `supabase/schemas/progress/functions/value_reports.sql`;
what each figure means is on the page beside it and in
[schools/console.md](schools/console.md).

## 8. Nightly

pg_cron's `progress-nightly` (03:10 UTC, `private.setup_jobs`) runs
`private.progress_nightly()`: refreshes summaries a course change left
stale, prunes raw events past 180 days (in batches), and writes yesterday's
numbers to `platform_daily_stats`. Safe to run twice. Plain SQL: no Edge
Function is called ([deploying](deploying.md), The scheduled jobs).

## 9. Seeds

`npm run db:seed` sends practice through the same insert the phone uses, for
five kinds of learner (`seed/src/data/events.ts`): steady, not practising,
stuck, ready, new. A school's pass is moved back two weeks so the school sees
practice on its track.

## 10. Privacy wording

Shown today on `/pass`, before a learner pays a school: "{School} sees your
board progress on this pass, your practice time, your road signs and your NTSA
test date."

Published on `/privacy` (2026-12-04, `app/guides/privacy.mdx`) in these words, with the leaderboards:

> **What a driving school sees.** When you get your pass through a driving
> school, that school sees your progress on that pass: the board levels you
> finish, your driving attempts and mistakes, your mock tests, the time you
> practise, the road signs you know and your NTSA test date if you add it. It
> never sees your payments, another school's pass, or your progress before
> you joined it beyond what you had done by then. When your pass ends, the
> school can still see that pass's progress, but nothing new.
>
> **What DriveRush keeps.** Your practice is kept on your account so you can
> carry on from any phone. The detailed record of each attempt is deleted
> after 180 days; the totals stay while you have an account. Deleting your
> account deletes all of it.

## 11. Theory lessons

The theory course (`docs/lessons.md`) is a second course in the same
catalog and the same tables (owner, 2026-12-01).

- **Catalog.** Chapters are units of the course `theory`, lessons are levels
  of kind `lesson`, and each lesson's blocks are `catalog_blocks` (with a
  revision and a content hash each) and the skills they test
  `catalog_skills` (`app/content/theory/skills.ts`). Each chapter's road
  test is a level of kind `road_test` (`road-test-<chapter>`), after its
  lessons. `npm run catalog:build`
  reads the lesson files. Editing one block bumps its revision and its
  lesson's, and no other.
- **The store.** `theory` (`app/lib/lesson/theory-store.ts`), on the own
  track: each lesson's record (each block's best for the words it had, first
  and last finish, best stars), the attempt in progress, and each skill's
  review box (the sign trainers' rule), and the mistakes still to put right
  (for the Mistakes session; on the phone only, not in the tables). Merged
  across phones: records only get better, the attempt started last wins
  unless the lesson has finished since, boxes the latest, each mistake as
  last changed. Folded into the tables as a floor.
- **The tables.** `learner_block_progress` keeps a block's best for its words
  as they are now: a best scored on older words stops counting, whatever
  order answers arrive in. `learner_skill_progress` keeps the latest box.
  Theory seconds share the daily cap.
- **Lesson, chapter and course progress, Gonasi's way** (owner, 2026-12-02).
  `learner_lesson_progress`, `learner_chapter_progress` and
  `learner_course_progress` (`supabase/schemas/progress/tables/learner_theory_progress.sql`)
  roll the blocks up as Gonasi's block, lesson, chapter and course progress
  do: a lesson's share is the weight of its blocks answered on their words as
  they are now, of its whole weight (the catalog's `weight`), and only a
  finished lesson is 100; a chapter's and the course's are their lessons'
  weight; the course row says where to carry on (`continue_level_id`, the
  first lesson or road test not done). `private.refresh_theory_progress`
  recomputes a track's rows from scratch inside every summary refresh, so
  they are as commutative as the block rows. The learner reads their own
  lessons with `my_theory_progress()` (`/api/me/theory-progress`); staff
  read the tables. The phone counts the same way offline
  (`lessonWeight`, `weightPercent` in `app/lib/lesson/course-progress.ts`,
  from `app/lib/lesson/lesson-blocks.gen.ts`), and the course page and
  theory home take the higher of the two for each lesson.
- **Attempts** (owner, 2026-12-03). A learner may redo a finished lesson
  for a better score, so every go is kept: each attempt has an id
  (`SavedLesson.id`) sent with its `level_started`, `block_answered` and
  `level_completed` (with the attempt's `score` and `stars`), all optional
  for older phones. `learner_lesson_attempts` holds one row per attempt
  (started, finished, score, stars, blocks, reveals, time), built in any
  order. `learner_lesson_progress` adds `attempts`, `finished_attempts`
  and the first, last, best and average scores; `learner_block_progress`
  keeps `score_sum` for a block's average. Schools read the class through
  `school_theory_overview` (per lesson: begun, finished, mean best, mean
  goes, mean first go, the three hardest blocks) and `school_theory_lesson`
  (per block), on their Theory page (`docs/schools/console.md`).
- **The summary** (own track, as signs): `theory_done` of `theory_total`
  lessons, `theory_score` (the weighted mean of the best block scores in
  finished lessons; a block answered on older words counts 0), `skills_strong`
  of `skills_total` (box 2 or more), `road_tests_passed` of
  `road_tests_total`. Readiness is still the board's alone.
- **Who reads it.** A school's student page and the console's learner page
  (`private.theory_detail`: each chapter's lessons, the weakest skills);
  Insights' `theory_funnel` and `theory_hardest` (the blocks most missed
  first time, at least 5 answers).

## 12. Points

Every best a learner sets also raises their points (owner, 2026-12-03; the
guide is [leaderboards.md](leaderboards.md)): a driving task's best score to
the percent times 10, a lesson's best go times 10, per learner (the best on
any track), never taken back by a reset. `private.apply_learner_event` raises
a task's or lesson's best from each passed drive or finished lesson, by when
it happened, so this week's points are the same whatever order phones send
in; `private.refresh_track_summary` ends with `private.refresh_learner_points`,
which takes the progress tables' bests as floors and sums the totals into
`learner_points` and `learner_points_week`.

A task's `best_ms` is the time of its best-scoring drive (the quicker on a
tie), as the phone's `beats` keeps it, in the derive and in the saved-store
merge alike.
