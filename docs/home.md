# The home page

What a visitor meets at `/`, why it is built the way it is, and what to keep
when changing it. This is the page with theory on (`VITE_THEORY=on`); with
it off the home page is the board's, as before (`home-hero.tsx`,
`home-signs.tsx`).

## The journey

**A first visit** lands on a headline, one button, and the first question
(owner, 2026-12-03: "Headline, then the question", clean like Brilliant).

1. A centred serif headline ("Pass your driving test. _Learn it by
   doing._"), one line under it, and one button: "Start lesson 1"
   (`PageHero`). A quiet "I already have an account" under it.
2. Just below, the first question of the first theory lesson, playable
   where the visitor lands: a STOP sign, a clear-looking road, "What do you
   do?". Picking an answer plays it out on the road, as every lesson does,
   and "Keep going" appears under it. No account is asked for.
3. "Keep going" hands the answer to the lesson, which opens at its second
   block: nothing is asked twice.
4. The lesson ends on its stars. The account comes after that, as a way to
   keep what was earned ("Keep your progress", the guest toast).

Under the question, as centred sections (`PageSection`) and nothing else:
the three courses as tiles, how a lesson works in three cards, what it is
built on (the NTSA handbook, the count of signs, the count of board
levels), the button again, and the driving schools on the board.

**A learner who has begun** gets "What should we do today?"
(`home-today.tsx`): every course as a card to swipe through, the one they
are in first (its picture, how far they are, what is next, one pill
button), then a few quick things as chips (Review, Mistakes, Today's drive,
Free drive), then how today is going (`TheoryToday`) and what an account
keeps (`HomeAccount`).

The server and the first paint always draw the first visit: `/` is built
ahead of time and is the same file for everyone. The page becomes the
learner's own once their saved progress is read on the phone.

## Where it is

| What                                                          | Where                                                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| The route, and which page a learner gets                      | `app/routes/home.tsx` (`HomeWithTheory`)                                                          |
| The landing page                                              | `app/components/home/home-landing.tsx`                                                            |
| The opening question's words, and the hand-over to the lesson | `app/lib/lesson/home-demo.ts`                                                                     |
| The road the question is asked on                             | `app/components/lesson/custom/junction-road.tsx`                                                  |
| The three courses' pictures                                   | `app/components/course/course-cover.tsx`                                                          |
| A course page's opening card                                  | `app/components/course/course-start.tsx`                                                          |
| A course's tile                                               | `app/components/home/course-tile.tsx`                                                             |
| A returning learner's page                                    | `app/components/home/home-today.tsx`                                                              |
| The top bar's button                                          | `app/components/brand/site-nav.tsx`, `app/components/lesson/use-theory-start.ts`                  |
| Its events                                                    | `home_demo_answered`, `home_cta_clicked`, `home_course_clicked` in `docs/analytics.md`            |
| Its tests                                                     | `app/lib/lesson/home-demo.test.ts`, `e2e/specs/landing.spec.ts`, `e2e/specs/course-pages.spec.ts` |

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

1. **One filled button on the first screen.** It says "Start lesson 1" and
   opens something playable. The only other choice up there is a quiet
   "I already have an account". The courses are tiles with their action in
   words: never three buttons side by side.
2. **The hero is the product.** The first thing a visitor can do is answer
   a real question from a real lesson. No illustration of the product, no
   video of it.
3. **Nothing between the button and the lesson.** No account, no email, no
   typed field, no questions about goals.
4. **What is on the page is the lesson's.** The opening question's words
   are copied from the lesson's file, and `home-demo.test.ts` fails if they
   drift. Change the lesson's first block and the page must change with it.
5. **The button fits the first screen** on a 390 by 844 phone above the tab
   bar, and at 1280 by 800. On a phone it comes back above the tab bar once
   the hero scrolls away.
6. **A returning learner has one highlighted next step.** Everything else
   on their page is quieter than Continue.
7. **The pictures are one family.** Every cover is the lesson scenes' ground
   (the board's paint), the board's own vehicles from above and signs
   facing you, at one scale, with no words laid over them. A new course gets
   a cover drawn the same way in `course-cover.tsx`.
8. **Numbers on the page are ours and true.** Counts come from the code
   (`SIGN_COUNT`, `COURSE_LEVELS`). No learner counts or ratings until
   there are real ones to quote.
9. **Price is said in one place.** "Free" while every lesson is, "Free to
   start" once passes are on sale (`passesOn()`).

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
  further 8.2% (First Round Review). We already asked for no account; the
  page now says so and gets out of the way.
- **Show the product in the hero.** Brilliant's hero is a fan of real
  lesson cards; its 2024 hero wove product widgets through the headline.
  Neither is playable. Ours goes one step past both: the question can be
  answered on the page.
- **The landing page leaves things out.** Neither has pricing, a feature
  grid, a carousel or a testimonial wall above the product. Each section is
  one picture, one short heading and two or three lines. Ours has three
  short sections under the courses and stops.
- **A returning learner sees one next step.** Duolingo's home is a path
  with exactly one lit node and a "START" bubble; its own blog says the path
  exists because learners were unsure they were using the app the right
  way. Our road and its Continue are the same idea, and the home page now
  leads with them.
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

- The social cards (`/og/*.png`, `npm run build:og`) and the default card's
  words still say "Model Town Board. Drive it.".
- With theory off, the home page's first visit still opens on the old
  still of the board (`board-thumb.tsx`); everything else has the covers.
- No ask to save progress on a lesson's end card: a guest gets the toast,
  and "Keep your progress" on home.
- `/theory` is still kept out of search (`noindex`), so the home page is
  the course's only public door.
