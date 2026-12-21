# Testing: who is covered, and how to watch

DriveRush is tested at four levels: unit tests (`npm run check`), the
database (`npm run test:db`: pgTAP, data layer, routes), the pen test
(`npm run test:security`), and end to end in a real browser with Playwright
(`npm run test:e2e`). This page is about the last: every kind of person who
uses DriveRush, the journeys they take, and which spec walks each one.

The end-to-end specs are written to teach. Each one is a person's journey,
narrated step by step (`say(page, "Owner", "Adds a student by email")`), so
watching one explains who does what in DriveRush and why.

## Watching a test

The simplest way, from a fresh database to every journey:

```bash
npm run e2e:tour
```

checks nothing else is using the test ports, reseeds the database with the
full demo, then walks every desktop journey at human speed in a real browser,
each step captioned (`scripts/e2e.ts`). One journey only:
`npm run e2e:tour -- e2e/specs/personas/owner-gets-ready.spec.ts`. The same
from start to end at full speed, desktop and phone: `npm run e2e:all`.

Without reseeding, one spec:

```bash
npm run e2e:teach -- e2e/specs/personas/owner-gets-ready.spec.ts
```

opens a real browser, slows every action down, and shows a caption at the
bottom of the page for each step: who is acting (a coloured label: Learner,
Owner, Branch admin, DriveRush staff, su, Time) and what they are doing, with
a pause to read it. The mouse is shown as a screen recording would: before
each click, tick, choice or typed field the pointer glides to it, and a red
ring marks the click. When a journey has several people (an owner and a
learner, staff and an owner), each has their own browser window.

The tour is meant to replace recorded walkthroughs: anyone on the product team
can watch how each person uses DriveRush today, on the current code. Specs
take `test` and `expect` from `e2e/support/teach.ts` (or `personas.ts`, built
on it), which dresses every browser a run opens; a spec that imports them
from `@playwright/test` runs, but without the pointer.

```bash
npm run e2e:ui
```

opens Playwright's own window: pick any test, run it, and step back and
forth through every screen it passed through, with the narrated steps listed
on the left. The best way to study one journey closely.

Settings for `e2e:teach` (as environment variables before the command):

| Setting           | Default | What it does                                           |
| ----------------- | ------- | ------------------------------------------------------ |
| `E2E_SLOWMO`      | `350`   | Milliseconds between actions                           |
| `E2E_TEACH_PAUSE` | `1600`  | Milliseconds each caption stays before the next action |
| `E2E_HEADLESS`    | off     | Captions without a window (for screenshots)            |

The specs run against the full demo: start the local stack
(`npm run db:start`), then `npm run db:seed -- --yes` (it resets the database,
adds the test personas and the demo schools). The specs start their own app
servers, so nothing else may use ports 5730 and 5739 (the stand-in
Paystack on 5751 is shared with `npm run dev`). Run the seed
again before a full run: journeys leave things behind (an approved bank, a
released student) that the next run would trip on.

There is no CI (owner, 2026-12-08): the tests run on this computer before a
push. The pre-push hook (`.husky/pre-push`, `npm run prepush`,
`scripts/prepush.ts`) runs the security suite (`npm run test:security`)
and `npm run e2e:smoke`, the journeys tagged
`@smoke` (signing in, the landing page, a learner's basics and progress,
buying a pass, notifications), on the local stack as it is. Every journey
is `npm run e2e:all`, by hand, before a big change: it reseeds first. How a
push goes live: [deploying.md](deploying.md).

The board lessons on a small phone (`--project iphone-se`) are the slowest
part: they play every lesson on the 3D table. Run them when something they
cover changed (the lessons, the lesson player, the 3D table, board logic,
styles, dependencies or the spec):
`npx playwright test --project iphone-se`. They check the smaller screen
only (375 x 548, Safari with its bars showing): a question that fits there
fits the bare 375 x 667, which the roundabout journey walks. Half the rest:
`npx playwright test --project app --project personas --project phone --project phone-personas --shard=1/2`.

## How the specs run

Five Playwright projects (`playwright.config.ts`):

| Project          | What                                                                                         | Server                                              |
| ---------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `app`            | The core flows                                                                               | 5730: the dev server, or the build with `CI=1`      |
| `personas`       | Each person's journey, start to finish, with passes on and Paystack answered by a local fake | 5739, its own server; the stand-in Paystack on 5751 |
| `phone`          | Key `app` journeys again on a phone (Pixel 7: touch, narrow screen, mobile browser)          | 5730                                                |
| `phone-personas` | Key persona journeys again on a phone                                                        | 5739                                                |
| `iphone-se`      | The board course's lessons on an iPhone SE (375 x 548 with Safari's bars; the journey 667)   | 5730                                                |

Emails are read from the local Mailpit; nothing a test needs is done in the
database except moving time (a pass that ran out, ten minutes passing) and
looking at what a step did. Everything a run makes (accounts `@e2e.test`,
schools `e2e-…`, promotions `e2e-…` and advertisers "E2E …") is removed
after it (`e2e/support/global-teardown.ts`).

The offline board specs need the service worker, which only runs in a
build: run `npm run build`, then
`CI=1 npx playwright test e2e/specs/offline.spec.ts --project app` (the
same for `offline-3d.spec.ts`, the board's table and a lesson's 3D scene).

## The matrix

Who, what they do, and the spec that walks it. "Phone" means the journey also
runs on a phone's screen.

### Visitor (not signed in) and a new account

Owner, 2026-12-04: accounts are required. A visitor reads the public pages
and is sent to sign in from every product page; a new account answers
/welcome first ([accounts.md](accounts.md)).

| Journey                                                                                                                       | Spec                                                  | Phone |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----- |
| Signs up from a product page (code, /welcome) and lands back on it; signs out, in, resets a password                          | `e2e/specs/sign-in.spec.ts`                           | yes   |
| A taken email and a mistyped one are told so; Google's button goes to Google with our callback                                | `e2e/specs/sign-in.spec.ts`                           | yes   |
| Every product page sends a visitor to sign in and back after; the public pages open signed out                                | `e2e/specs/personas/guest-and-gates.spec.ts`          |       |
| The landing page leads with the board; its button makes the account first; theory is shown, not played                        | `e2e/specs/landing.spec.ts`                           | yes   |
| A signed-in learner on `/` gets their own home, the board's Continue first                                                    | `e2e/specs/landing.spec.ts`                           | yes   |
| The board's and the signs' pages each open on one picture and one Start button                                                | `e2e/specs/course-pages.spec.ts`                      | yes   |
| The theory page opens on one Start button beside its lessons                                                                  | `e2e/specs/course-pages.spec.ts`                      | yes   |
| A free learner's level 15 needs a pass                                                                                        | `e2e/specs/personas/guest-and-gates.spec.ts`          |       |
| A school not ready (no profile, or being set up) is not public                                                                | `e2e/specs/personas/guest-and-gates.spec.ts`          |       |
| A free learner sees every lock: the gold Pass chip on the course map and the levels list                                      | `e2e/specs/personas/paywall.spec.ts`                  | yes   |
| A free learner plays the Pelican chart three times; the fourth round is tomorrow's (the limit card)                           | `e2e/specs/personas/paywall.spec.ts`                  | yes   |
| A learner finds themselves by @username, goes private (a lock to others, not to their school)                                 | `e2e/specs/personas/leaderboards.spec.ts`             | yes   |
| A prediction's answers wait, blurred, until its scene has played to its freeze                                                | `e2e/specs/personas/watch-first.spec.ts`              | yes   |
| Plays every board lesson on an iPhone SE: each question fits between the bars, every answer a thumb's target                  | `e2e/specs/board-lessons.spec.ts` (`iphone-se`)       | yes   |
| Plans a route wrong: the car drives it, the reason says where it leads, Try again crosses it out; then right, on to the drive | `e2e/specs/board-lessons.spec.ts` (`iphone-se`)       | yes   |
| Opens a friend's invite link and is welcomed                                                                                  | `e2e/specs/personas/learner-invites-a-friend.spec.ts` | yes   |

### Learner

| Journey                                                                                                                                                                            | Spec                                                  | Phone |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----- |
| Makes an account, confirms the email with a code, signs out; a wrong email is explained                                                                                            | `e2e/specs/sign-in.spec.ts`                           | yes   |
| Forgot the password: a code by email, a new password                                                                                                                               | `e2e/specs/learner-basics.spec.ts`                    | yes   |
| Reads a level card by card, answers on the board; it counts in their progress                                                                                                      | `e2e/specs/learner-basics.spec.ts`                    | yes   |
| Progress saved to the account and back after signing out                                                                                                                           | `e2e/specs/progress.spec.ts`                          | yes   |
| Two phones, one offline: every practice arrives once, both phones get it all                                                                                                       | `e2e/specs/two-devices.spec.ts`                       |       |
| Offline: the board and a level open; a running pass is not locked out                                                                                                              | `e2e/specs/offline.spec.ts`                           |       |
| Offline: the board's 3D table and a lesson's 3D scene (with Rapier) draw, no request fails                                                                                         | `e2e/specs/offline-3d.spec.ts`                        |       |
| Meets the paywall, buys DriveRush's own pass, back to the level                                                                                                                    | `e2e/specs/personas/learner-buys-a-pass.spec.ts`      | yes   |
| With a pass running, cannot buy another on that track: /pass says when they can renew (one pass at a time)                                                                         | `e2e/specs/personas/learner-buys-a-pass.spec.ts`      | yes   |
| Invited by a school, joins by paying its price; the board wears its cars and the top bar its logo (DriveRush's before)                                                             | `e2e/specs/personas/learner-joins-and-pays.spec.ts`   |       |
| Invited by two schools: says no to one (never told), joins the other, leaves it                                                                                                    | `e2e/specs/personas/learner-joins-and-pays.spec.ts`   |       |
| Has their own pass (DriveRush's logo in the top bar), pays a school too, switches between the two, also from the top bar's pass switcher                                           | `e2e/specs/personas/learner-joins-and-pays.spec.ts`   |       |
| A school pass ends: view only, renew or go back to their own progress                                                                                                              | `e2e/specs/personas/pass-ends.spec.ts`                |       |
| Renews an ended school pass and plays on with the same progress                                                                                                                    | `e2e/specs/personas/learner-buys-a-pass.spec.ts`      | yes   |
| Practises signs; their school sees it                                                                                                                                              | `e2e/specs/personas/school-follows-practice.spec.ts`  | yes   |
| Hears on the bell that a school invites them                                                                                                                                       | `e2e/specs/personas/notifications.spec.ts`            |       |
| Meets the wall on a walled level and on a walled task's link (with what a pass opens); level 16 is free                                                                            | `e2e/specs/personas/paywall.spec.ts`                  | yes   |
| Sees at most one offer card a session                                                                                                                                              | `e2e/specs/personas/paywall.spec.ts`                  | yes   |
| With a pass: no lock and no chip anywhere, level 17 open                                                                                                                           | `e2e/specs/personas/paywall.spec.ts`                  | yes   |
| A passed drive: its stars and best on the levels list, the level's cover (best, times done), Redo for a better score                                                               | `e2e/specs/personas/board-scoring.spec.ts`            |       |
| Finds themselves on the leaderboards (Everyone, My school, Theory; this week, all time) and their place; hides, then shows again                                                   | `e2e/specs/personas/leaderboards.spec.ts`             | yes   |
| Invites a friend: the friend signs up from the link and buys a pass; 1 joined, 1 paid, 7 days earned, the full course open                                                         | `e2e/specs/personas/learner-invites-a-friend.spec.ts` | yes   |
| Finishes a lesson, opens its cover, revises it (nothing scored), redoes it: "New best" or "Your best stays"                                                                        | `e2e/specs/personas/theory-revise-redo.spec.ts`       |       |
| Free: an ad in a lesson's street (hoarding or duka) and on the board (roof boards or banner); with a pass, none                                                                    | `e2e/specs/personas/ads.spec.ts`                      |       |
| Pays Top Gear's KES 600; DriveRush keeps the school's deal (20%): the statement shows KES 120 + Paystack's KES 9 fee and KES 471 for the school; DriveRush's own pass is KES 1,200 | `e2e/specs/personas/school-deal.spec.ts`              |       |
| Types their school's code on /pass (a wrong one first), pays its price; the school sees "Joined by themselves"                                                                     | `e2e/specs/personas/learner-subscribes.spec.ts`       | yes   |
| Cancels on Paystack's page: nothing taken, no pass; Try again pays                                                                                                                 | `e2e/specs/personas/learner-subscribes.spec.ts`       | yes   |
| Released while their school pass runs, invited back: rejoins free, no second payment                                                                                               | `e2e/specs/personas/learner-subscribes.spec.ts`       | yes   |
| Changes name and username (a taken one and one kept for DriveRush are refused); others see the new name on the profile                                                             | `e2e/specs/personas/learner-account.spec.ts`          | yes   |
| Changes the password (the wrong current one refused), signs out from settings and back in with it                                                                                  | `e2e/specs/personas/learner-account.spec.ts`          | yes   |
| Theory: chapter 4's first lesson is free, its second and its road test show the wall; a pass opens them                                                                            | `e2e/specs/personas/learner-studies-theory.spec.ts`   |       |
| Theory: takes chapter 1's road test; the misses wait in Mistakes, and a Mistakes session puts them right                                                                           | `e2e/specs/personas/learner-studies-theory.spec.ts`   |       |

### School owner

| Journey                                                                                                                                      | Spec                                                 | Phone |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----- |
| From the hand-over email to taking payments: profile, logo, branches, an admin, the bank, the price                                          | `e2e/specs/personas/owner-gets-ready.spec.ts`        |       |
| Adds a student; the invite shows                                                                                                             | `e2e/specs/school.spec.ts`                           |       |
| Finds a student, sees who paid; Passes and earnings                                                                                          | `e2e/specs/school.spec.ts`                           |       |
| Changes open as modals over their list and close back                                                                                        | `e2e/specs/school.spec.ts`                           |       |
| Follows practice live; a student's page; the class as a CSV; Your class this week                                                            | `e2e/specs/personas/school-follows-practice.spec.ts` | yes   |
| Reads the statement: what learners paid, DriveRush's 25% (KES 175 of KES 700), Paystack's fee                                                | `e2e/specs/personas/learner-joins-and-pays.spec.ts`  |       |
| Offline: the dashboard keeps its screen and refuses a change                                                                                 | `e2e/specs/offline.spec.ts`                          |       |
| Meets only their own school                                                                                                                  | `e2e/specs/personas/attacks-in-the-browser.spec.ts`  |       |
| Hears live on the bell when an admin adds a student, with no reload                                                                          | `e2e/specs/personas/notifications.spec.ts`           |       |
| Turns "Students added" off in the app; the next one tells them nothing                                                                       | `e2e/specs/personas/notifications.spec.ts`           |       |
| A learner pays and joins: the owner and the admin who added them hear; the owner gets the email                                              | `e2e/specs/personas/notifications.spec.ts`           |       |
| "Stop only these" in the email turns that kind's email off                                                                                   | `e2e/specs/personas/notifications.spec.ts`           |       |
| Invites an admin who says no: the Team page says "Declined", and nobody joined                                                               | `e2e/specs/personas/admin-of-two-schools.spec.ts`    |       |
| Gets the deal by email (the agreement PDF attached), reads it on Agreement, "I accept"; a new deal is emailed and both are listed            | `e2e/specs/personas/school-deal.spec.ts`             |       |
| New students and Passes sold on the overview; Branches side by side, sorted by a tap; the month's Report printed and as a CSV with the money | `e2e/specs/personas/school-dashboards.spec.ts`       |       |
| Top of the class this week on the overview                                                                                                   | `e2e/specs/personas/leaderboards.spec.ts`            |       |
| Theory: a student's lesson finished, the best and the goes it took                                                                           | `e2e/specs/personas/theory-revise-redo.spec.ts`      |       |
| A bank turned down by staff: reads why on Passes and by email, sends another, approved                                                       | `e2e/specs/personas/owner-runs-the-school.spec.ts`   |       |
| A price below the KES 100 floor refused, then one set; a branch renamed                                                                      | `e2e/specs/personas/owner-runs-the-school.spec.ts`   |       |
| Invites an admin, then withdraws it: "Withdrawn" on Invites                                                                                  | `e2e/specs/personas/owner-runs-the-school.spec.ts`   |       |
| A student's invite lapses (a week passes): "Expired", Send again, open 7 more days                                                           | `e2e/specs/personas/owner-runs-the-school.spec.ts`   |       |
| Reads all of it on Activity, in the school's own words                                                                                       | `e2e/specs/personas/owner-runs-the-school.spec.ts`   |       |

### Branch admin

| Journey                                                                                            | Spec                                                    | Phone |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----- |
| Accepts the invite; works in every branch, their own branch the default                            | `e2e/specs/personas/branch-admin-runs-students.spec.ts` | yes   |
| Adds a student to their branch and one to another, then a class; emails again, withdraws, releases | `e2e/specs/personas/branch-admin-runs-students.spec.ts` | yes   |
| Reads the team but changes nothing; cannot reach the bank or another school; leaves                | `e2e/specs/personas/branch-admin-runs-students.spec.ts` | yes   |
| Invited by two schools: accepts both on `/school`, the bell tells of the second                    | `e2e/specs/personas/admin-of-two-schools.spec.ts`       |       |
| Moves between the two with the school switcher; each school's students stay its own                | `e2e/specs/personas/admin-of-two-schools.spec.ts`       |       |
| The overview, Branches side by side and the Report (and its CSV) without any money                 | `e2e/specs/personas/school-dashboards.spec.ts`          |       |

### DriveRush staff (admin)

| Journey                                                                                                                                                                               | Spec                                                 | Phone |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----- |
| Creates a school for an owner with no account; sets one up first, then hands it over                                                                                                  | `e2e/specs/console.spec.ts`                          |       |
| Helps a school from the console, never from its dashboard                                                                                                                             | `e2e/specs/console.spec.ts`                          |       |
| Sets a school up: branches by size, team, profile                                                                                                                                     | `e2e/specs/console.spec.ts`                          |       |
| Approves an owner's bank                                                                                                                                                              | `e2e/specs/personas/owner-gets-ready.spec.ts`        |       |
| Finds any learner, with each of their passes; reads Insights                                                                                                                          | `e2e/specs/personas/school-follows-practice.spec.ts` | yes   |
| Resets a password with an emailed code: signed in with the password itself, so the console opens (an emailed-code session carries no staff role: `security_permission_gaps.test.sql`) | `e2e/specs/console.spec.ts`                          |       |
| Growth: the funnel, where offers work, how buyers came, the money by month, the schools ranked                                                                                        | `e2e/specs/personas/school-dashboards.spec.ts`       |       |
| Turns down an owner's bank, saying why                                                                                                                                                | `e2e/specs/personas/owner-runs-the-school.spec.ts`   |       |
| Sells an ad: an advertiser, a billboard ad refused until its picture is up, on (learners' apps get it), off, archived (never deleted); the advertiser archived                        | `e2e/specs/personas/staff-runs-promotions.spec.ts`   |       |

### DriveRush su

| Journey                                                                                                             | Spec                                                | Phone |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----- |
| Makes a new staff member, who sets a school up and hands it over                                                    | `e2e/specs/personas/staff-sets-up-a-school.spec.ts` |       |
| Refunds DriveRush's own pass; a school pass has none                                                                | `e2e/specs/personas/learner-joins-and-pays.spec.ts` |       |
| Closes a month; the books hold                                                                                      | `e2e/specs/personas/books-close-a-month.spec.ts`    |       |
| Creates a school with a deal (20% for 6 months), hands it over, then changes the deal to 15%                        | `e2e/specs/personas/school-deal.spec.ts`            |       |
| Schedules a price offer on the month pass on Pricing, then stops it; an admin who is not the su has no Pricing page | `e2e/specs/personas/su-runs-prices.spec.ts`         |       |

### Someone trying to break in

| Journey                                                                                                                                                                                                                                            | Spec                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| A sign-in return to another site; framing; posts from another site                                                                                                                                                                                 | `e2e/specs/personas/attacks-in-the-browser.spec.ts`         |
| A person's page kept by a shared cache                                                                                                                                                                                                             | `e2e/specs/personas/attacks-in-the-browser.spec.ts`         |
| Everything the browser cannot reach (the API, the database)                                                                                                                                                                                        | `npm run test:security` (`test/security/`)                  |
| The refusals one step below the allowed person: refunds (su only, read live; never a school's pass), the books, a school's bank (its owner only, in the app and the database), every school action outside staff's list, the owner-only Money page | `test/security/permission-gaps.test.ts`                     |
| Who reads money and books (payments, subscriptions, a school's book, DriveRush's periods), who writes promotions, who handles a student's invite, staff roles on a code session                                                                    | `supabase/tests/database/security_permission_gaps.test.sql` |

### Not walked end to end, and where it is tested instead

| What                                                                                                      | Why not in a browser                                 | Where                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Driving the 3D board (tasks, mistakes, stars, mock tests)                                                 | Steering a 3D car through clicks is slow and fragile | Unit tests on the board, its referee and its score (`app/lib/board-store*.test.ts`, `app/lib/board/*.test.ts`, `app/lib/board/score.test.ts`); practice events in `supabase/tests/database/progress_*.test.sql`. A drive's end card shares "New best" and "Your best stays" with the lesson's, walked in `theory-revise-redo.spec.ts`; the cover of a passed drive in `board-scoring.spec.ts` |
| Sign in with Google                                                                                       | Google's own page cannot be automated                | By hand before a release (`docs/deploying.md`)                                                                                                                                                                                                                                                                                                                                                |
| Paystack's real checkout                                                                                  | A test never pays real money                         | The fake in `e2e/support/fake-paystack.ts`, signed like Paystack's webhooks                                                                                                                                                                                                                                                                                                                   |
| Emails' look                                                                                              | Content is checked, not pixels                       | `npm run emails:preview`, and `app/lib/email/messages.test.ts`                                                                                                                                                                                                                                                                                                                                |
| Daily notifications (a pass ending or ended, quiet, ready)                                                | They wait on the calendar                            | `supabase/tests/database/notification_jobs.test.sql`, `supabase/tests/database/lifecycle.test.sql`                                                                                                                                                                                                                                                                                            |
| Who hears what, for every kind and scope                                                                  | Too many people to walk one by one                   | `supabase/tests/database/notifications.test.sql`, `supabase/tests/database/audit.test.sql`                                                                                                                                                                                                                                                                                                    |
| Every branch, every role, every student action                                                            | A table of cases, not a journey                      | `supabase/tests/database/school_scope.test.sql`                                                                                                                                                                                                                                                                                                                                               |
| Free passes by email: only that email starts one, as free time; resend, withdraw, the tester tag          | Rules, not a journey                                 | `supabase/tests/database/free_passes.test.sql`                                                                                                                                                                                                                                                                                                                                                |
| The su's prices, offers, terms and free time; one pass at a time; a second payment settled while one runs | Rules and races, not a journey                       | `supabase/tests/database/pricing.test.sql`, `supabase/tests/database/passes.test.sql`                                                                                                                                                                                                                                                                                                         |
| A livery folder with or without a roof board                                                              | Files, not a journey                                 | `app/lib/board/livery-files.test.ts` (every fixture whole; a folder with no `topboard.webp` makes a row with no roof board)                                                                                                                                                                                                                                                                   |
| The email sender on its own                                                                               | It runs in Deno, not the browser                     | `supabase/functions/notification-emails/handler.test.ts` (`npm run fn:test`)                                                                                                                                                                                                                                                                                                                  |

## Adding a journey

1. Write it as one person's day, in `e2e/specs/personas/` when it needs
   passes or payments, else `e2e/specs/`.
2. Open each moment with `say(page, who, what)`: a short sentence a new
   colleague would understand.
3. Do every step through the screen, as the person would; use `db` only to
   look or to move time.
4. Add it to the matrix above, and to a phone project if people do it on a
   phone.
5. Reuse the shared steps: `e2e/support/flows.ts` (sign up and in with
   Mailpit's codes, sign out, `open`, which goes to a page past the app's
   own reloads), `e2e/support/school-flows.ts` (the console's and the
   dashboard's modals, paying on the stand-in Paystack) and
   `e2e/support/lesson-flows.ts` (`playLesson`: a theory lesson played
   step by step through its own buttons).

## Lighthouse

`npm run lighthouse` (`scripts/lighthouse.ts`) runs Lighthouse as a phone
on the home page, `/model-town-board`, `/road-signs`, `/help` and
`/sign-in`, against a built server (`npm run build`, then `npm start` or
the `built` launch config on 5740; `BASE_URL` for another), and fails below
the targets (owner, 2026-12-10): performance 90, the home page 80 (it draws
a live 3D scene), accessibility, best practices and SEO 100 (`/sign-in` has
no SEO score: it is kept out of search). `npm run lighthouse -- /help` runs
one page. A busy computer scores lower; the live site is the judge
(`BASE_URL=https://driverush.ke`). Not in the pre-push run: a page takes
about half a minute.

What keeps the scores (`docs/deploying.md`, Netlify usage, for the money side):

- One stylesheet holds up the first paint: the fonts are the site's own
  (`packages/ui/src/styles/fonts.css`), and component CSS every page draws is imported by
  `app/app.css`.
- Nothing is added to the page once it wakes above the content: the offer
  banner and the ad consent bar are in the first HTML, hidden before the
  first paint by a head script when they have nothing to say (`root.tsx`).
- The 3D waits: the home page shows its scene's still until the page is
  idle (`components/home/home-junction.tsx`), the Board page warms the
  board only once the visitor taps or scrolls (`whenEngaged`,
  `lib/three/warm.ts`).
- A page's first picture is fetched first (`CourseCover`'s `priority`).
