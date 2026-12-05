# The home page

What a visitor meets at `/`, what a signed-in learner meets at `/home`, why
they are built the way they are, and what to keep when changing them.

**Owner, 2026-12-04: accounts are required** ([accounts.md](accounts.md)).
`/` is the public landing page and every "Start" makes the account first
(`/sign-up?next=<where they were going>`); nothing is playable signed out. A
signed-in visitor is sent from `/` to `/home` ("What should we do today?")
before it paints. The sections below keep their order and their words; only
where the buttons lead changed. One page for every build, with theory's
section and tile and what is free and what the pass opens (nothing has a
switch, owner 2026-12-03 and 2026-12-05).

## The order: board, signs, theory

The owner, 2026-12-03: the Model Town Board is what most learners and
driving schools pay for and care about, then the road signs (3D and the
chart), then theory. Every way into the product follows that order: the
landing page, a returning learner's page, the tab bar (Home, Board, Signs,
Theory), the top bar's button, the footer's Train column.

## The journey

**A first visit** lands on the board (`home-landing.tsx`).

1. A centred serif headline ("Pass the Model Town Board. _Drive it
   yourself._"), one line, then the board's card: its picture (the
   roundabout, the car in the day's school paint, "Car by" under it) and
   one button, "Start free": the account first, then level 1. A quiet "I
   already have an account" under it.
2. How the board works, in three cards: drive the task, hear the rule you
   broke, sit the mock test.
3. The road signs: both trainers as rows, each one tap from a first sign.
4. With theory on: theory's first question, shown (the road and its
   answers), not played. Its button is a quiet one ("Answer it in lesson
   1": the account, then the lesson): the board keeps the page's one rush
   button.
5. With accounts on: what is free and what the pass opens, side by side
   (`PassCompare`, `app/components/pass/compare.tsx`), and "See what a pass
   costs" (the account, then `/pass`).
6. The button again, then the driving schools on the board.

On a phone the button comes back above the tab bar once the hero's has
scrolled away (`StickyStart`).

**A signed-in learner** gets "What should we do today?" at `/home`
(`app-home.tsx`, `home-today.tsx`):

1. The board's own card in full (`CourseCard full`): Continue, how far, the
   learner's numbers, the test date card. Only a learner who has begun
   theory and not the board gets theory's card here instead.
2. Quick things as chips: Today's drive, Free drive, then Review and Fix my
   mistakes once theory is begun.
3. "Your other courses" as tiles with progress, in the same order.
4. How today is going in theory (`TheoryToday`, once begun), the session's
   one offer card if a moment has come (`OfferCard`), and their pass or the
   way to one (`HomeAccount`).

`/` is built ahead of time and is the same file for everyone; `/home` is
behind the wall and rendered for the learner.

## The way to a pass

Paying is made as short as it can be, and offered when it means most
(owner, 2026-12-03: show what is free and what is locked, never hide the
locked part, nudge gently with value).

What is free: units 1 and 2 of the board, the first level of every other
unit and one mock test (`levelFree`, `app/lib/board/paywall.ts`); theory
chapters 1 to 3 and the first lesson of every chapter; 3 rounds a day in
each sign trainer (`app/lib/signs/limits.ts`). Every locked thing is shown
with the same gold Pass chip (`app/components/pass/pass-badge.tsx`).

- **The end of a free level whose Next is locked** (the free first level of
  the roundabout, routes or parking) and of the free mock test: its card
  offers the pass in place of that Next (`free-done-offer.tsx`, in
  `board-player.tsx` and `board-level.tsx`).
- **A locked level or lesson** (`pass-wall.tsx`, `lesson-wall.tsx`) and
  **the signs' daily limit** (`signs-limit-card.tsx`): what the learner
  did, the compare card and one button to `/pass`. A
  learner a school has invited sees that school's pass first.
- **An offer card after value** (`app/components/pass/offer-card.tsx`,
  rules in `app/lib/pass/offer.ts`): the board's free road done, the free
  theory chapters done, or a third day in a row. At most one a session,
  always dismissible, on home and the course map only, never over a task.
- **The course map** (`/learn`): opens with the learner's pass at a
  glance (`app/components/learn/pass-status-card.tsx`: days left, amber
  from 14 days, red from 7 and once ended, with Renew; rules in
  `app/lib/pass/pass-status.ts`) and how ready they are for the NTSA test
  (`app/components/learn/readiness-overview.tsx`: one number with the
  board counting double, the board, signs and theory each ready at 80%,
  the mock test, the test day and one button to the weakest part; sums in
  `app/lib/learn/readiness.ts`). Then everything, free and locked, with
  the totals under the overview ("You've done 14 · 52 more with a pass").
- **`/pass`** is behind the wall: everyone there is signed in, and the
  button pays. The landing page shows what a pass opens (`PassCompare`).
  Sign-in brings the learner back to the same address, query and all
  (`next`), so `?invite=` and `?level=` survive.
- **Home** names what is free and what the pass opens, and a signed-in
  learner without a pass sees "Get the full course" under their card
  (`HomeAccount`).

Each way in fires `pass_offer_clicked` with its `surface`, and the walls
and offer cards `offer_shown` and `offer_clicked` (`docs/analytics.md`).

## Where it is

| What                                      | Where                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------- |
| The route, and which page a learner gets  | `app/routes/home.tsx` (`HomePage`)                                                    |
| The landing page                          | `app/components/home/home-landing.tsx`                                                |
| A returning learner's page                | `app/components/home/home-today.tsx`                                                  |
| The board's card                          | `app/components/board/board-levels.tsx` (`CourseCard`)                                |
| A course's opening card and its tile      | `app/components/course/course-start.tsx`, `app/components/home/course-tile.tsx`       |
| The theory question's words and hand-over | `app/lib/lesson/home-demo.ts`                                                         |
| The pass offer after the last free level  | `app/components/board/free-done-offer.tsx`                                            |
| The tabs and the top bar's button         | `app/lib/nav.ts`, `app/components/brand/site-nav.tsx`                                 |
| Its events                                | `home_cta_clicked`, `home_demo_answered`, `home_course_clicked`, `pass_offer_clicked` |
| Its tests                                 | `e2e/specs/landing.spec.ts`, `e2e/specs/course-pages.spec.ts`, `app/lib/nav.test.ts`  |

## The courses' own pages

`/theory`, `/model-town-board` and `/road-signs` open the same way: what
the course is (a small line over it, the name with one phrase in red, one
or two sentences), then one card with the course's picture, the one main
button and how far the learner is (`app/components/course/course-start.tsx`).
Everything else on the page sits under that card.

- **The board**: the roundabout, "Start level 1" or "Continue: level N",
  levels done; a learner's numbers and the test date sit in the same card
  on their home. The car coming up to the roundabout wears the paint of
  the school on the board today, and the school is named under the button
  (`sponsor_shown`, place `course`). Then the units.
- **The signs**: the signs, "Start 10 signs" into the chart, signs known.
  The two trainers are rows under it ("Two ways to practise"), not two
  more buttons.
- **Theory**: no picture in the card, because the chapters beside it are
  the picture. The button, the ring of lessons and plates, then every
  chapter and its lessons (Gonasi's course page, `docs/lessons.md`).

The board guides' "Practise it on the board" card carries the same picture.

## Rules to keep

1. **The board leads.** On the landing page, a returning learner's page,
   the tabs and the top bar's button, the board comes first, then the
   signs, then theory. Theory leads only for a learner in theory and not
   the board, so nobody is pulled away from what they are doing.
2. **One rush button on the first screen.** It says "Start level 1" and
   opens the game. The only other choice up there is a quiet "I already
   have an account". Further down, the courses' own ways in are rows,
   tiles or quiet buttons: never a second rush pill.
3. **Nothing between the button and the board.** No account, no email, no
   typed field, no questions about goals.
4. **What is on the page is the product's.** The board's picture is the
   board's own paint and cars; the theory question's words are copied from
   the lesson's file, and `home-demo.test.ts` fails if they drift.
5. **The button fits the first screen** on a 390 by 844 phone above the tab
   bar, and at 1280 by 800. On a phone it comes back above the tab bar once
   the hero scrolls away.
6. **A returning learner has one highlighted next step.** Everything else
   on their page is quieter than Continue.
7. **The pictures show the product, with no words laid over them**
   (`course-cover.tsx`). The board is the real 3D table (owner, 2026-12-04:
   the drawing "doesn't make users want to play"): low beside today's
   sponsoring school's car on the roundabout, the island and the school's
   banner behind, the still its livery's board pictures
   ([schools/media.md](schools/media.md#board-pictures-from-the-console-owner-2026-12-04)).
   With no school's still, the drawing. Theory and the signs stay drawings:
   the board's paint seen from above, and signs facing you.
8. **Numbers on the page are ours and true.** Counts come from the code
   (`SIGN_COUNT`, `COURSE_LEVELS`, `levelFree`, `FREE_CHAPTERS`). No
   learner counts or ratings until there are real ones to quote. The price
   itself is said on `/pass`, read from the plans, never typed on a
   prerendered page.
9. **Price words come from one place.** "Free" in a build without
   accounts, "First 2 units free" otherwise (`freeLabel()`); the compare
   card's rows come from the real counts (`app/lib/pass/compare-rows.ts`).
10. **The pass is offered, never pushed.** It is asked for where a lock
    would otherwise be met, named once on home, and offered after value at
    most once a session; no pop-ups, no timers.

## What it was modelled on

The owner asked (2026-12-01) for the page to follow how Duolingo and
Brilliant build theirs. Both sites were read on that day, on a desktop and
on a phone, and Duolingo's whole first visit was walked as a guest.

What they do, and what was taken:

- **One action above the fold.** Duolingo's first screen is a headline, a
  filled "GET STARTED" and an outlined "I ALREADY HAVE AN ACCOUNT": no
  sub-line, no menu. Brilliant's earlier page (December 2024) was a giant
  "Learn by doing", one benefit line and one "Get started". Ours is the
  same shape.
- **The product before the account.** Duolingo's button leads through a few
  one-tap questions straight into a lesson, with no account; the profile
  prompt comes only after the first lesson is done, worded as saving
  progress, with a quiet "LATER" that lands on a working home. Gina
  Gotthilf, who ran growth there, credits moving sign-up later with about
  20% more daily learners, and later tuning of skippable prompts with a
  further 8.2% (First Round Review). The owner chose otherwise on
  2026-12-04: the account comes first, for a simpler product that is
  easier to upsell, knowing it costs some first visits.
- **Show the product in the hero.** Brilliant's hero is a fan of real
  lesson cards; its 2024 hero wove product widgets through the headline.
  Neither is playable. Ours is the board itself, one tap away, and with
  theory on the first theory question can be answered on the page.
- **The landing page leaves things out.** Neither has pricing, a feature
  grid, a carousel or a testimonial wall above the product. Each section is
  one picture, one short heading and two or three lines. Ours has a few
  short sections under the board and stops; the price section comes after
  every course, never above the product.
- **A returning learner sees one next step.** Duolingo's home is a path
  with exactly one lit node and a "START" bubble; its own blog says the path
  exists because learners were unsure they were using the app the right
  way. The board's Continue, first on a returning learner's page, is the
  same idea.
- **Covers as one family.** Brilliant's course tiles are each one object, in
  one view, a few flat tones, no text. Ours follow the same rule with our
  own material: the board's ground and cars.
- **A start button that follows a phone.** Duolingo shows a sticky "GET
  STARTED" once the hero scrolls away. Ours appears above the tab bar.

What was not taken, on purpose:

- **Questions before the first lesson** (why are you learning, daily goal,
  level). Duolingo asks about sixteen taps' worth. A learner here has one
  goal, the NTSA test, and the test date is asked later, on the board.
- **Screens stacked after a lesson.** Duolingo puts five between "Lesson
  complete" and home; the teardowns criticise it.
- **Hearts, points, leagues, a shop.** Not part of this course.
- **Two buttons for two audiences** in the hero, as Brilliant has now
  ("I'm a learner", "I'm a parent or teacher"). One audience, one button.

Sources read: duolingo.com and brilliant.org (live, and brilliant.org as
archived in December 2024); review.firstround.com on Duolingo's A/B tests;
lennysnewsletter.com on how Duolingo reignited growth; blog.duolingo.com on
its home screen redesign, its streak and its art style; growth.design's
Duolingo case study.

## Not done yet

- The social cards (`/og/*.png`, `npm run build:og`) still say "Model Town
  Board. Drive it.", which now fits the page again. A school's board share
  card is now made with its board pictures in the console: the still across
  the card, the words over a dark fade.
- `/theory` is still kept out of search (`noindex`).
