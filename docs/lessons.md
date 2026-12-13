# Theory lessons

The driving theory course is a set of short lessons played one block at a
time, the way Brilliant and Duolingo teach (and Gonasi before them): a bar of
segments on top, one thing to do per block, feedback on every answer, Continue
to the next block. DriveRush writes every lesson; schools never edit them.

The course is part of every build (owner, 2026-12-05: no switch).

## Where things are

| Thing                                    | File                                                                               |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| The course: chapters, lesson titles, ids | `app/content/theory/course.ts`                                                     |
| A lesson's blocks                        | `app/content/theory/<chapter>/<lesson>.mdx`                                        |
| Every block lessons may use              | `app/lib/lesson/block-types.ts`                                                    |
| What each tag renders as                 | `app/components/lesson/lesson-components.tsx`                                      |
| The templated blocks (the kit)           | `app/components/lesson/kit/`                                                       |
| Custom blocks                            | `app/components/lesson/custom/`                                                    |
| The player                               | `app/components/lesson/lesson-player.tsx`                                          |
| A block's buttons and feedback           | `app/components/lesson/block-actions.tsx`                                          |
| The pictures a `<Hotspot>` can ask about | `app/lib/lesson/hotspot-scenes.ts`, `app/components/lesson/world3d/hotspot-3d.tsx` |
| How MDX becomes blocks                   | `app/lib/lesson/lesson-blocks.ts`, `app/lib/lesson/remark-lesson-blocks.ts`        |
| The rules a lesson is checked against    | `app/lib/lesson/lessons-check.ts`                                                  |
| Progress on the phone                    | `app/lib/lesson/theory-store.ts`                                                   |
| Scores and stars                         | `app/lib/lesson/score.ts`                                                          |

The design behind it (the lesson's shape, feedback, review) is in the owner's
reports (Learning and game design, Theory coursework draft), kept outside
git.

## How a lesson plays

One step on screen at a time, in Brilliant's manner and DriveRush's
colours (owner, 2026-12-02; it replaced Gonasi's growing page):

- **One step per screen.** The step sits centred in the room between the
  top bar and the bar at the foot, and scrolls only when it is taller.
  Steps already reached stay mounted but hidden (`LessonBlock`), so a pick
  not yet checked is still there on the way back. A new step slides in
  from the right, a step back from the left (`PlayerFrame`).
- **Back to any finished step.** The round Back in the bar (or Alt+Left)
  shows the step before, as it was answered; Next (or Enter) goes on
  towards the live step (`step` in `useBlockRunner`).
- **The bar at the foot** (`step-bar.tsx`, `BlockActions` with `bar`): the
  live step's main button as a full pill (Check, Lock it in, Try again,
  Continue), Show me beside it; a verdict turns the bar green or red with
  its title, message and "Why?" (`dr-rise`, `dr-shake`).
- **The bar on top** is split into sections, one per step, as wide as the
  step's weight: a done section fills (green right first time, amber after
  a miss, grey for a guess or an answer shown), the current one breathes;
  a flame and the count show once three are right first time in a row.
- **The authoring preview** (`?preview=1`) keeps every block stacked, with
  each block's buttons under it, so a whole lesson can be read at once.

- **Guided retry in every block.** What was tried and found wrong is
  ruled out on the next try: a wrong answer, word or place is crossed out; a
  wrong bin is crossed out for that item (`<Sort>`); a step tried in a place
  cannot be tried there again (`<Order>`, which also keeps the right start).
- **The verdict is instant and felt.** In the frame Check is pressed the
  picked answer reacts (a spring and a drawn tick, or a shake), the band
  lands, a sound plays and the phone buzzes (`feel.ts`). Right is the
  bigger of the two (sparks for a first-time right, "3 in a row" from the
  third); wrong is short and goes straight to the reason and a way on.
  While a verdict plays out, the block's picture stays pinned in sight.
- **"Why?" is something to do.** The sheet (`why.tsx`) gives the words and
  their handbook page, then lets the learner tap every answer for its
  reason, play a scene's other endings ("What if?"), or drag through a
  timed task's seconds to see when it was safe.

Kept from our own design, where Gonasi differs: answers are saved on the
phone, so nothing waits on the network between blocks; a wrong answer says
why in words; Enter presses the main button; the buttons keep the house
shape. Gonasi's "+N pts" chip is left out: the course has no points.

The motion is in `app/components/lesson/lesson-play.css`, transform and
opacity only.

### Small screens, type and guidance (owner, 2026-12-03)

- **One type system** (`app/components/lesson/lesson-type.css`): lesson and
  card titles in Instrument Serif, reading in Inter, labels and buttons in
  Inter Tight, as classes (`lt-title`, `lt-heading`, `lt-body`,
  `lt-prompt`, `lt-tile`, `lt-small`, `lt-eyebrow`). Sizes are fluid
  (`clamp`) and tighten on short screens (`max-height: 740px`) and passport
  or very narrow ones (`max-height: 620px`, `max-width: 330px`): a shorter
  scene frame (`lt-scene`: 16:10, then 2:1), shorter answer tiles, a
  slimmer bar at the foot. Use the classes, not fixed pixel sizes, in any
  block. A lab keeps its scene and its own controls on one screen (a
  320 x 568 phone included): its column takes `lt-gap`, and a stimulus
  sign in a step with a scene gives way on a short screen
  (`.sign-stimulus` in `lesson-play.css`). `<HazardTap>`'s Start brings
  its scene into view whole (`glideTo`), as the scene is what is tapped.
  `.lesson-prose` sets Markdown as a page (lists, strong, em, links); a
  `> quote` becomes a `<Rule>`. `<Rule source>`, `<Tip>` and `<Careful>`
  are callouts inside reading (`kit/callouts.tsx`).
- **The newest reveal in view.** Whatever a step reveals (a card turned,
  a worked step, a "why", a light's meaning) glides into view above the bar
  (`useRevealRef` in `app/components/lesson/glide.ts`); a block that
  reveals something new gives it the ref.
- **Watch first, then answer** (`kit/answer-gate.tsx`). A scene question's
  answers are blurred and out of reach, with a plain reason, until the
  scene is on screen (`SceneShownContext`, set by `SceneStage`) and, for a
  prediction, until it has played to its freeze on its own clock
  (`useWatchGate`); the amber question waits for the car to arrive. Answers
  that open rise into view and the first nudges; the bar's main button
  pulses once it can be pressed (`data-nudge`).
- **A nudge while they wait** (owner, 2026-12-04;
  `app/components/lesson/idle-nudge.tsx`). After ten seconds with no tap,
  key or scroll, what to act on lifts a little and rings softly, and again
  every ten seconds until the learner acts: a scene's "your turn" pill;
  the button that moves things on once it can be pressed (a choice is
  made, so Check, Try again or Continue is next); else every choice still
  open together, in a quick wave, never one alone (it would read as the
  answer): idle answers and whatever a block marks `data-nudge-target`
  (bins, swipe sides, steps, spots, pairs, words). Only the active block,
  only what is on screen; the ring alone with reduced motion. Which
  elements: `app/components/lesson/nudge-targets.ts`.
- **The board game feels the same** (2026-12-05). The game at
  `/model-town-board/play` nudges with the same `IdleNudge`
  (`boardNudgeTargets`: the card's or sheet's button marked
  `data-primary data-nudge`, else every `data-nudge-target` choice: the
  line-up's cars, the pin letters), never while the car is driven or a
  route plays. Every control it draws answers a tap with the lesson's
  sounds and buzz (`app/lib/board/touch-feel.ts`, one click listener in
  `app/components/board/board-feel.ts`): a plain tap, or what its
  `data-feel` says (`next` clicks then whooshes the next thing in,
  `retry`, `show`, `done`, `none` for an answer that sounds its own
  verdict). Sound follows the board's switch; the buzz always plays.

### Type and emphasis

Owner, 2026-12-04: "highlight keywords … not only in questions but also
answers … MDX is also a moat". The lesson scale (`lesson-type.css`, the
`lt-*` sizes) reaches every paragraph: lesson Markdown has its own `p`,
lists and bold (`lesson-components.tsx`), never the blog's.

- **A question** sets its situation in reading type and its ask (the run of
  questions and "Tap…", "Pick…" at its end) in the question's type
  (`askLayout`, `app/components/lesson/kit/rich.tsx`).
- **Emphasis is set when a question, an answer or its feedback is drawn**
  (`app/lib/lesson/rich-text.ts`, tested), never written into the lessons
  (a block's revision is the hash of its source):

  | Words                  | Example                                     | Look                         |
  | ---------------------- | ------------------------------------------- | ---------------------------- |
  | What you must not do   | must not, may not, don't, never, not        | ink capitals over a red line |
  | Words that limit       | only, every, both, at least, "first?"       | ink capitals                 |
  | A number and its unit  | 30 km/h, 4 seconds, KES 1,200               | on a plate, never split      |
  | An author's `**bold**` | in any block, and in `because`/`why`/`hint` | a highlighter stroke         |

  At most three capitals in one piece of text; a name on a sign ("Do Not
  Enter", "No Entry") stays as written; quotes are curly. Capitals are the
  look only, so a screen reader and the tests read the words as written.

- **Tags for an author**: `<No>`, `<Stress>`, `<Num>`, `<Plain>` (leave as
  written), `<Btn>Overtake</Btn>` (a button named in the words).
- **`**bold**` is for a word or two**: never a whole answer, at most three
  in a question (`lessons:check`).
- **Answers** wear their letter (A, B, C…); on a computer 1 to 9 or A to Z
  picks one (`answer-keys.tsx`), Enter presses the main button. A `<Term>`
  inside an answer is marked, not tappable (no button in a button).

### Tap for more: `<Term>` and `<Peek>`

`<Term id="give-way">give way</Term>` (dotted underline) opens what a course
word means: a picture, the usual mistake, the rule it comes from. The words
are data: `app/content/theory/glossary.ts` (the core) and one file per part
of the course in `app/content/theory/glossary/` (the board course's in
`app/content/board/glossary.ts`). `<Peek sign|light|line|scene|board>`
shows what something looks like. A sheet on a phone, a card under a mouse,
fetched on the first tap (`kit/term.tsx`, `kit/term-panel.tsx`).
`lessons:check` holds every `Term` to the glossary, once per lesson; put it
on a word's first use.

### Revise and redo (owner, 2026-12-03)

A finished lesson opens on its cover (`LessonCover` in `lesson-player.tsx`):
the best stars and score, how often done, first go to best, and two ways
in. **Revise** steps through every block with its answer and why (scenes
still play and loop their lesson, words still tap, nothing is scored or
saved; `revise` in `useBlockRunner`). **Redo for a better score** starts a
fresh scored attempt; the best is never lowered, and the end card cheers a
new best or says the best stays. Each attempt has an id sent with its
events, so schools see attempts and averages (`docs/progress.md`).

### Sound and haptics

`app/components/lesson/feel.ts` is the one place a lesson makes a sound or
a buzz: `feel("tap" | "right" | "wrong" | "retry" | "show" | "next" |
"flip" | "done")`. The sounds are Gonasi's (`public/assets/sounds/`, mono,
about 115 KB for all ten); the player fetches and decodes them as a lesson
opens, so a verdict's sound lands with the verdict. Sound follows the
switch on the top bar; the buzz does not. Android buzzes through the
vibration API; an iPhone, which has none, ticks through a hidden switch
control (`buzz` in `app/lib/sounds.ts`).

Every sound plays through Howler.js (`app/lib/sounds.ts`, owner
2026-12-13: "use the npm package for optimized sounds"), on its one Web
Audio context, unlocked at the first tap and resumed on every tap. A
decoded clip is raw sound (about 190 KB a second; the drill alone decodes
to some 200 MB), so voice clips sit in a cache with a budget
(`VOICE_BUDGET_BYTES`, 24 MB): past it the clips used longest ago are
unloaded, never the one playing, and a trainer lets go of all of them on
exit (`releaseVoices`). A clip that fails to load is tried once more
before it is skipped. `app/lib/sounds.test.ts` holds these rules. A voice
file changed in place needs a new version (`--level` and `--bump` raise
them), or a phone keeps playing the copy it saved.

Every sign on our chart has its name spoken (`npm run signs:voices`,
`audioSrc` on the sign), in the theory drill's four Kenyan voices (owner,
2026-12-13). After a re-record, `npm run build:lab-signs` puts the new
versions on the labs' road signs. A `<SignArt>`, and a `<Peek sign>`'s picture,
says it at a tap through `playVoice` (one voice at a time; a sign rings
while it speaks, `useSpeaking` in `kit/sign-voice.ts`). It never speaks
inside an answer, nor in a scored question until it is answered
(`useMaySpeak`): the name would give the answer away. `<ListenPick>`,
`<NameIt>`, `<SignSprint>` and `<TurnSign>` are built on the same voices; the clips are
saved by the service worker as they play, not with the course.

Each of those blocks talks through its own `useBlockVoice`
(`kit/sign-voice.ts`), never `playVoice` directly: what it says later
(a name after a card turns, after a verdict) is a timer it owns and
cancels, so a quick tap never lets an old name play over the next sign;
leaving the block hushes the clip it started, and only that one. A
verdict silences the name before its own sound, and lesson sounds play
softer while a name is said (`playSfx` ducks under a voice). The tiles
of `<ListenPick>` and `<SignSprint>` sit in `.sign-fit`
(`kit/sign-sound.css`), sized to the screen's height so every sign shows
above the bar on a small phone: three in a row, four two by two, or four
in a row on a phone held sideways. The sprint is fair to the second: a
3, 2, 1 count while the chart's picture and the first name load, a clock
(`sprintClock` in `lib/lesson/sign-sprint.ts`) that stops while a wrong
answer is put right (the next name waits for the right one's to end),
while the block is not in play and while the page is hidden, and a beat
after each new round when a tap does nothing, so a double tap answers
once.

A lesson that teaches signs leads to the sign trainer: a lesson's
`drill` in its `chapter.ts` (and the chapter's own, for the road test)
is a card on its end card, a real sign beside a line, that drills the
lesson's own few signs (`codes`, as in "Stop or give way?" and the level
crossings) or starts a round of its class on `/road-signs/pelican`
(`category`), or opens the trainer's start card when it names neither
(`lib/lesson/theory-drills.ts`, `drill-card.tsx`). A lesson that shows a
sign or two in passing gets none: the card is there to practise what the
lesson was about.

### Celebrations

Three moments are Lottie animations, played once (`lottie-moment.tsx`),
written in code by `npm run build:celebrations` into
`app/components/lesson/lottie/` (0.4 to 2.8 KB each, compressed, 30 to 74
frames). They were made with Diffusion Studio's text-to-lottie skill
(github.com/diffusionstudio/lottie), and follow its design loop: one
focal subject, one support layer, one accent system.

- The stars a lesson earns: the stars are the subject, the three empty
  places the support (there from the first frame, so nothing jumps), and
  gold sparks the accent, thrown as a star lands. A full three uses the
  same pieces: the third star lands harder, the other two answer it, and
  each throws a fan of sparks upward.
- The medal of a road test passed: the tick is the subject. It draws as
  the medal reaches full size, pops once, and the same gold sparks leave
  the medal's edge on that beat.
- The confetti of a chapter finished, played once over the course page
  when a learner comes back from its last lesson: the one effect on its
  own. Two bursts from the bottom corners, a beat apart, over inside 45
  frames.

Its other rules, kept in the generator: 60 frames a second, state
feedback of 30 to 75 frames that settles on a pose that can stay, only
the focal piece gets the strong curve and an overshoot, support follows
a few frames behind from where the beat happened, no gloss or rings or
anything else that does no job, shapes only. Each colour has one job:
gold is earned, green is passed, grey is not yet.

Check a change in two players, because they are two renderers. The app's
is `/tools/celebrations`, which plays them and holds them at a frame
(`?frame=40`). The skill's own is Skia's Skottie: clone the skill's repo,
copy each file to `public/projects/<name>/scene-N/lottie.json`, run its
Vite server and open `/<name>/scene-N?frame=40`. Look at the first frame,
each beat, the middle and the last. A headless Chrome needs
`--use-angle=swiftshader --enable-unsafe-swiftshader` for that player and
sometimes still photographs an empty stage (try again), and it must be
given `--user-data-dir=<a folder you delete after>`: without one, every
run leaves a profile in `~/Library/Caches/Google/Chrome-headless`, which
filled the disk on 2026-12-01. The repo's own picture and PDF scripts
get theirs from `runChrome` in `scripts/lib/headless-chrome.mjs`; a new
script that starts Chrome should use it too.

One thing to know when writing easing: both handles of a curve (`o` and
`i`) go on the keyframe a move starts on. lottie-web and Skottie both
read them there; with `i` on the destination keyframe, as the skill's
spec map describes, both draw a straight line instead.

The player is lottie-web's light build (SVG, about 45 KB compressed).
Neither it nor a file is part of a lesson's download: both come as the
last block of a lesson is reached. Until they arrive the plain stars
stand in; with reduced motion a celebration shows the pose it ends on.

### What a lesson downloads

A lesson page fetches the player, the plain question blocks, and then only
the scenes, labs and pictures that lesson uses
(`app/components/lesson/lazy-blocks.tsx`): the build lists each lesson's
tags (`uses`), and the player fetches exactly those before it shows the
lesson, so nothing pops in while it is played. The "Why?" sheet and the end
card's confetti come when first needed. A new scene or lab is added to
`LOADERS` there, not imported into `lesson-components.tsx`.

## Writing a lesson

1. Add the lesson to its chapter in `app/content/theory/course.ts`: an `id`
   (what progress is saved under; never change it once shipped), a title,
   and its file.
2. Write the file. Start from one of the written lessons.
3. `npm run dev` (or the `dev-theory` launch config), open `/tools/lessons`
   and pick it: every block is open with the answer marked, and the preview
   follows each save.
4. `npm run lessons:check` lists anything the lesson gets wrong. The same
   check runs in `npm test`, so the pre-push hook holds every lesson to it.

### The file

Frontmatter says what the lesson is for and where its facts come from. Every
fact cites the NTSA Learner Driver Handbook (Light Motor Vehicle, 2016) by
unit and page, or a URL; anything the handbook does not settle goes under
`confirm` and is not taught as fact until checked.

```mdx
---
objective: Know that stopping distance is thinking plus braking distance.
idea: A car needs road to react and road to brake, and both grow with speed.
minutes: 5
sources:
  - handbook: 10
    pages: "43-45"
---

Plain Markdown is a reading block. Write it as you would anywhere.

<Choice id="worn-tyres" why="Worn tyres increase braking distance (p. 44).">
  Your tyres are worn. What happens to your stopping distance?
  <Option correct>It gets longer</Option>
  <Option because="Worn tyres grip less, so the brakes need more road.">
    It stays the same
  </Option>
</Choice>

<StoppingDistanceLab id="lab" mode="explore" hazardAt={30} />
```

The body is the lesson's blocks, top to bottom:

- **Markdown between blocks is a reading block.** A `---` line splits two.
- **Every other block is a tag with an `id`**, unique in the lesson. Progress
  is saved by id and by a hash of the block's own words: change a block's
  words and only that block is asked again.
- `idea` (frontmatter, lessons only) is the one idea the lesson teaches, as
  the learner should remember it; the end card says it back ("You learned").
- `why` is the explanation (cite the page): once the question is answered
  it shows under it as "Why", the citation as a small source line, and in
  the "Why?" sheet. Road tests hold it to the end. Every wrong answer has a
  `because`: the line shown when it is picked, aimed at that mistake.
- `hint` on a question: "Show a hint" under it until it is answered (not in
  road tests). The first scored question of a lesson has one.
- `predict` makes a question a guess before the teaching: any answer is
  fine, its `because` says what happens, and it is not scored.
- `weight={n}` (1 to 10) sizes the block's segment in the bar; each block
  type has a default.

### The blocks

| Tag                                               | The learner...                                                                                                                                                                                                                                                                                                                                                                                                               | Parts                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Markdown                                          | reads, then Continue                                                                                                                                                                                                                                                                                                                                                                                                         |                                       |
| `<Teach title>`                                   | reads the lesson's teaching: a picture first when the body opens with one, the idea and why it works (150 words at most), then the points to keep                                                                                                                                                                                                                                                                            | `<Key>`                               |
| `<WorkedExample title? scene? outcome?>`          | follows a good driver's thinking one step at a time (Next step); with `scene`, the street scene plays to each step's `at` second and holds                                                                                                                                                                                                                                                                                   | `<Step at?>`                          |
| `<Reveal>`                                        | turns over each card                                                                                                                                                                                                                                                                                                                                                                                                         | `<Card title art?>`                   |
| `<Choice>`                                        | picks one (or several, `multiple`; `columns` for two a row)                                                                                                                                                                                                                                                                                                                                                                  | `<Option correct? because?>`          |
| `<TrueFalse answer>`                              | taps True or False                                                                                                                                                                                                                                                                                                                                                                                                           | `because` on the block                |
| `<FillBlank>`                                     | fills the `<Blank />` with a chip                                                                                                                                                                                                                                                                                                                                                                                            | `<Chip correct? because?>`            |
| `<Sort bins>`                                     | puts each item in a bin, one at a time                                                                                                                                                                                                                                                                                                                                                                                       | `<Item bin because>`                  |
| `<Order>`                                         | taps the steps into order (written in the right order)                                                                                                                                                                                                                                                                                                                                                                       | `<Step because?>`                     |
| `<JunctionScene sign>`                            | decides at a junction and watches it play out (`mode="gap"`: presses Go in a safe gap)                                                                                                                                                                                                                                                                                                                                       | `<Option outcome correct? because?>`  |
| `<StoppingDistanceLab>`                           | drags the speed and brakes (`mode`: explore, conditions, driver, challenge; `driver` sets who drives); earlier runs stay as faint bars                                                                                                                                                                                                                                                                                       |                                       |
| `<SetLights answer>`                              | switches a signal head's lamps on to make a signal (`answer="red amber"`)                                                                                                                                                                                                                                                                                                                                                    |                                       |
| `<TrafficLights>`                                 | changes the light and watches a driver (`mode="watch"`), or decides at amber (`distance`: far, close)                                                                                                                                                                                                                                                                                                                        |                                       |
| `<FollowingGapLab>`                               | counts the gap behind a lorry in real time (`mode="explore"`), or picks a gap in rain (`challenge`)                                                                                                                                                                                                                                                                                                                          |                                       |
| `<Hotspot scene>`                                 | taps a place in a picture (or several, `multiple`); `drag`: where to put your car (a lane, where to wait or stop), dragged there in 3D too, judged where it is let go                                                                                                                                                                                                                                                        | `<Spot at correct? because?>`         |
| `<DeadLights>`                                    | decides at a junction whose lights are off (`quiet`), or presses Go when all have stopped (`mode="go"`)                                                                                                                                                                                                                                                                                                                      | `<Option outcome correct? because?>`  |
| `<OvertakeScene line>`                            | decides behind a slow lorry (`oncoming`), or presses Overtake when line and road allow (`mode="pass"`)                                                                                                                                                                                                                                                                                                                       | `<Option outcome correct? because?>`  |
| `<CrossingScene>`                                 | decides as someone steps up to a pedestrian crossing, and watches it play out                                                                                                                                                                                                                                                                                                                                                | `<Option outcome correct? because?>`  |
| `<PredictScene scene>`                            | watches a street scene to its freeze, predicts what happens next (or picks what to do, `<Option outcome>`), then watches it play on                                                                                                                                                                                                                                                                                          | `<Option outcome? correct? because?>` |
| `<HazardTap scene>`                               | presses Start, then taps when they would slow down; the first tap in the window scores (one early tap at the clue is forgiven), tapping to catch it scores nothing                                                                                                                                                                                                                                                           |                                       |
| `<LaneRoutes lanes lane>` (or `<BoardLanes>`)     | taps every legal way out of one lane of the board's roundabout (the board trainer's own table); each way picked draws itself on the board's own paint, a car driving it and its angle counting up round the island; checked, the pick draws first, then the right ones                                                                                                                                                       |                                       |
| `<Swipe left right>`                              | swipes each card in a stack left or right (or taps the side, or presses an arrow key); a wrong side shakes it back, says its `because` and is crossed out for that card; both piles shown at the end                                                                                                                                                                                                                         | `<Item side because>`                 |
| `<TypeIn answer also? unit?>`                     | types a short answer (12 characters at most) into letter boxes; a number brings up the number pad; wrong letters turn red, the right start stays for the next try; 25 off a miss                                                                                                                                                                                                                                             |                                       |
| `<Match>`                                         | drags a card onto its partner in the other column, or taps both (up to 6 pairs, mixed by the block's id; dnd-kit); a right pair locks in a colour of its own and an arrow in that colour links them, a wrong one flashes a red line, shakes and is ruled out                                                                                                                                                                 | `<Pair left or leftSign right>`       |
| `<Estimate min max step? unit? answer tolerance>` | guesses a number on a slider; the answer slides in on the same scale, the gap shaded; full marks within `tolerance`, none from three times it                                                                                                                                                                                                                                                                                |                                       |
| `<FocusQuiz image ratio?>`                        | names each place on a picture in their head, one at a time (the rest blurred), then shows it; not scored                                                                                                                                                                                                                                                                                                                     | `<Region x y w h label>`              |
| `<KeepLeft mode="watch">`                         | a 3D film of a two-way country road: your car waits behind a lorry, signals, overtakes on clear road and comes back to the left; a boda keeps to the edge; loops with no seam; not scored, done after one loop                                                                                                                                                                                                               |                                       |
| `<ExaminerAsks answer>`                           | answers out loud, shows the answer, says honestly whether they had it; self-rated: no stars, no road tests, a miss goes to review                                                                                                                                                                                                                                                                                            |                                       |
| `<TriangleLab>`                                   | sets how far behind and ahead of a broken-down car the two triangles go (sliders, or drag either triangle along the road in 3D, by its distance tag on a phone; Check judges both), then watches a car come round the bend (right: both at least 50 m, Traffic Act s. 53(3))                                                                                                                                                 |                                       |
| `<CprRhythm>`                                     | taps the chest 30 times; right is 100 to 120 a minute (`predict`: a guided try with the beat shown, not scored)                                                                                                                                                                                                                                                                                                              |                                       |
| `<MirrorView at>`                                 | lights each mirror's view, then says which shows the boda, or none (`at`: behind, right-behind, left-behind, right-blind, left-blind; `hazard="car"` for a car)                                                                                                                                                                                                                                                              |                                       |
| `<HeadlightReach>`                                | drags the speed against dipped and full beam (`mode="challenge"`: the fastest speed that stops inside dipped beam, scored)                                                                                                                                                                                                                                                                                                   |                                       |
| `<CabinTour parts ordered? signal? inFirst?>`     | taps each part of the car's cabin in 3D (chapter 5: the 2014 Corolla made right-hand drive, a manual car): the camera turns to it, it works (a pedal goes down, the handbrake lets off, the indicator ticks, a warning lamp lights) and its one job shows; `ordered` for a drill, one part at a time; `signal="left"` ticks the indicator left; `inFirst` leaves the gear lever in first; not scored, done when all are seen |                                       |
| `<CabinFind part among why>`                      | taps the part asked for among numbered pins in the cabin (all in one shot); a wrong pin says what that part does, the right one works                                                                                                                                                                                                                                                                                        |                                       |
| `<ListenPick sign from why>`                      | hears a sign's name (it plays as the block opens; the red disc plays it again) and taps its sign among the `from` signs (two or three, never one of the same name); a wrong tile says its own name aloud, the verdict plays the right one; with sound off it reads the name instead                                                                                                                                          |                                       |
| `<NameIt signs>`                                  | names each sign in their head (3 to 6) before the card turns on its own after 3 seconds, then hears the name and reads what it means; "Missed it" sends the card round once more; done with a tally, not scored                                                                                                                                                                                                              |                                       |
| `<SignSprint category? signs? seconds?>`          | a timed round (20 to 90 seconds, 45 by default) of hear a name, tap its sign among four of different names; three right in a row doubles the points, six trebles; a miss says the right name; the best score is kept; not scored                                                                                                                                                                                             |                                       |
| `<TurnSign slug>`                                 | turns the real sign in 3D (the 3D trainer's model) with a finger, hears its name as it appears and reads what it means; only a sign with a model; the 3D loads only while the block is in play, the flat picture before and after; not scored                                                                                                                                                                                |                                       |
| `<LightArt show />`                               | (inline, anywhere) a signal head with those lamps lit                                                                                                                                                                                                                                                                                                                                                                        |                                       |
| `<LineArt kind />`                                | (inline, anywhere) a stretch of road with one of the painted lines                                                                                                                                                                                                                                                                                                                                                           |                                       |
| `<SignArt slug />`                                | (inline, anywhere) a sign from our chart; a tap says its name (sound on), except inside an answer or in a question not yet answered                                                                                                                                                                                                                                                                                          |                                       |

### The rules (`npm run lessons:check`)

- A lesson is 4 to 6 minutes on one idea (`idea`), and teaches before it
  asks: a `<Teach>` before any scored block, a `<WorkedExample>`, at most 6
  scored questions, and a `hint` on at least one.
- Teaching comes in short cards: at least 2 `<Teach>` cards of at most 90
  words, never two in a row (a question on each card follows it), and no
  more than 3 scored questions in a row.
- At least 4 blocks ask for an action; no two reading blocks in a row; a
  reading block is at most 60 words, a `<Teach>` at most 90.
- Every wrong answer has a `because`; every scored block has a `why`.
- Every `<SignArt>` names a real sign, every `<LineArt>` a real line, every
  `<Hotspot>` a real picture and its places; no em dashes.
- A talking block's signs (`<ListenPick>`, `<NameIt>`, `<SignSprint>`)
  are real and have their voice; a `<SignSprint>` has a class or at least
  4 signs.

The shape (owner, 2026-12-02: "explain, then practise", in short cards): a
situation as an unscored guess (optional); then the idea in 2 or 3 short
`<Teach>` cards, each with its picture and each followed by a question on
it (the first with a `hint`); a `<WorkedExample>` where the steps come
together; two or three questions that apply the idea to new situations
(labs and scenes count); a short reading that names the idea and answers
the opening guess. A procedure
(skid recovery, the cockpit drill, DR ABC) is taught before any `<Order>`
asks it. Questions on earlier chapters belong in Review and road tests,
not in a lesson.

## Adding a block

1. Write the component. A templated block goes in
   `app/components/lesson/kit/` and uses `useQuestion` (Check, feedback, Try
   again, Show me, scoring); a custom block goes in
   `app/components/lesson/custom/` and does what it likes. Either way it joins
   the lesson through one hook, `useBlock()` in
   `app/components/lesson/lesson-runtime.tsx`: `complete(score)` once,
   `setFooter` for the buttons and feedback under it while it is active,
   `save(state)` so a reload or a scroll back shows it as it was.
2. List it in `BLOCK_TYPES` (`app/lib/lesson/block-types.ts`): kit or custom,
   scored or not, its default weight, its part tags, the attributes it needs.
3. Map its tag (and its parts) in `app/components/lesson/lesson-components.tsx`.
   A test fails if a known tag has no component. A scene, a lab or anything
   that brings data with it goes in `LOADERS` in
   `app/components/lesson/lazy-blocks.tsx` instead, so only the lessons
   that use it fetch it; a part it reads (`<Spot>`) stays in a file of its
   own.
4. A question block passes `explore` to `useQuestion` (`<WhyAnswers>`, or
   its own piece) so its "Why?" sheet has something to try, and reads
   `q.missed` to rule out what was tried.

All the blocks, each with sample content, play on the development page
`/tools/blocks` (`app/routes/tools/blocks.tsx`, not served in a build): the
place to look at a new block on a phone before a lesson uses it. Their
rules beyond `required` are in `checkNewBlock` (`app/lib/lesson/lessons-check.ts`);
the board's ways and lines are `app/lib/lesson/lane-routes.ts`, the typed
answer's rules `app/lib/lesson/type-in.ts`.

A custom block that a second lesson wants becomes a kit block.

A scene that plays an answer out uses `SceneChoice`
(`app/components/lesson/custom/scene-choice.tsx`: the options, the
question, what to play) and draws on `SceneStage`
(`app/components/lesson/world3d/scene-stage.tsx`). A timed task (press Go,
press Overtake, tap a hazard) is judged on the scene's own clock
(`onClock`, `world3d/use-scene-clock.ts`), with its rules in a tested
module (`app/lib/lesson/dead-lights.ts`, `app/lib/lesson/overtake.ts`).

### How scenes look: real 3D, Kenyan streets

Every scene is real 3D in React Three Fiber (`app/components/lesson/world3d/`,
since 2026-12-03). A block hands `SceneStage` plain data and it does the rest:

- **The stage** (`scene-stage.tsx`, `world-canvas.tsx`): one canvas, hidden
  behind the traffic-light loader until the scene is complete (models,
  textures, sky loaded, shaders compiled, a frame drawn), then faded in.
  Only then does the scene's clock run, so nothing plays behind the loader.
  If loading stalls for 20 s (not counting a hidden tab) it offers Try
  again; a phone that cannot draw 3D (no WebGL, data saver, `?scene=still`)
  gets the scene's still picture or film instead (below). Quality follows
  the board's tiers (`tierFor`, `?tier=low|high`): shadows and the real
  sky only on the high tier.
- **The ground** is data in the scene's own units (`flat-ground.tsx`,
  `GroundSpec`): tar, paving, red murram and dry grass as shapes with real
  textures (Poly Haven, CC0), raised pavements and islands, and paint
  (lines, zebras, stop lines) drawn once onto one layer. Street scenes
  build theirs from their `layout` (`street-ground.tsx`), with power poles,
  acacias, scrub and hedges along the verges (`roadside.tsx`, `models.tsx`).
- **The cast** (`cast.tsx`, `actors.tsx`): every actor is played from its
  track and the physics' pose at the clock's moment (`sample.ts`). Cars are
  the Model Town Board's own `<BoardCar>` (`board-car.tsx`): wheels turn as the
  physics turned them (locked in a skid), the front pair steers, the body
  rides on its springs, brake lamps light. A matatu wears the PSV's
  yellow band all round its body at the waist, just under the glass
  (owner, 2026-12-05; `CarBand` in `board-car.tsx`, painted in the car's
  own frame so it wraps any model). People are Microsoft Rocketbox's
  African avatars walking and standing; the boda is the Pulsar 135 with a
  rider seated on it (`rider-pose.ts`); cattle are the walking zebu.
- **Standing things** by name (`StandingThing`): dukas, two-storey blocks
  and houses with mabati roofs and painted name boards, the Kenyan
  streetlight and cones are built in the page (`dukas.tsx`); trees and
  shrubs come from one shared file (`catalog.ts`).
- **A Kenyan roadside, not a clean one** (owner, 2026-12-05: "better
  environment realism to mimic kenyan roads"):
  - no tar is fresh (`road-wear.ts`, drawn on the same canvas as the paint,
    so it costs no download): the paint chipped and faded, filled-pothole
    patches and cracks, an oil band down each lane's middle
    (`GroundSpec.lanes`, a street's own lanes), red murram dust soft along
    the tar's edge (only where tar meets verge, never across a junction's
    box), pale sun-greyed blotches. Every soft thing is a gradient, never
    the canvas's blur filter per shape (hundreds of blurs on a road-sized
    canvas took seconds and a scene missed its 20 s loading limit);
  - acacias are the real acacia model, every grove instanced
    (`roadside.tsx`, two draws however many trees);
  - the open ground beyond the verges is patched: bare murram, straw-dry
    grass, scrub and a worn footpath or two (`GroundPatches`);
  - life by name (`verge-life.tsx`, `StandingThing`): `goat`, `chicken`,
    `donkey` (Rocketbox's animals, standing), `water-tank` on its stand,
    `mabati` / `mabati-rust` fence. A street gets them from `vergeLife`
    (a tank behind a duka, hens in its forecourt, two goats on the near
    verge), a lab road from `kenyanRoadside`, the overtaking road from its
    strip, the junction, crossing and traffic-light scenes from their own
    lists. Never in a hazard scene (a goat would be a false thing to tap),
    never within 6 m of anyone's path off the road or a side road's mouth,
    and never on a short repeating strip (every 31 m would look staged).
- **Assets** are built by `npm run build:lesson-world`
  (`scripts/build-lesson-world.mjs`, sources outside git in
  `~/Downloads/lesson-assets/world/`), named by content, each under a size
  budget the build enforces (normal phones on mobile data);
  `/tools/world-assets` shows every model. Credits: `/credits` and
  `docs/asset-rights.md`.
- **Chart signs on a lab's road** (`world3d/chart-sign.tsx`): a lab road
  takes `signs` (`Roadside`'s `RoadSignSpot` list: the sign's slug, where
  along the road, which side), each the chart's own face on a post, or two
  under a wide board, tap to hear where a sign may speak (`useMaySpeak`).
  The faces are cut from the chart by `npm run build:lab-signs`
  (`scripts/build-lab-signs.mjs`, a few kB each, listed in
  `world3d/lab-signs.gen.ts`): add the slug to its `SIGNS` and run it. A
  sign stands only where the lesson's road would have it (a town's 50 as
  you come in, the bus stop where the matatu pulled in). Each one's
  `caption` (its name when left out, none with `false`) shows over it for
  a moment as the camera comes within 35 m with it in view, again once it
  has been out of sight a while, never where a sign may not name itself
  (`useMayName`: inside an answer or a question not yet answered). Leave it
  off where the sign is the point (the night lab's 50, which only full
  beam shows). The junction scene's STOP and GIVE WAY are chart signs too,
  without a caption, since the question is about them; the build gives
  STOP back the white rim the chart's paper took (`RIM`).
- `/tools/world?scene=<name>` plays any street scene alone (`&t=`, `&run=`,
  `&tier=`, `&shot=1`).

### The cabin: `<CabinTour>` and `<CabinFind>`

The cabin goes only where a lesson's point is finding or working the
car's controls: all of chapter 5, then where a later lesson brings in a
control or uses one in a new way (the mirror-signal-manoeuvre drill once,
the horn and the headlight switch, changing down for a bend, leaving the
car on a slope, the speedometer, coasting, failing brakes, dead lights).
Lessons about reading the road keep their street scenes: a cabin there
repeats the same taps and costs a cheap phone another 3D load. A road
test asks a cabin question only where finding the part is the skill.

These blocks put the learner in the driver's seat of the car
`/tools/cabin` shows (`app/components/lesson/cabin/`): `cabin-world.tsx` is the scene
(the car, the practice yard with its billboards and the school's livery or
a promotion, its own light: `ownLight` on `WorldCanvas`, so the shared
canvas adds none), `cabin-stage.tsx` the frame and the pins, which follow
the car each frame as the board's do. The parts and the camera's shots are
data in `app/lib/lesson/cabin/parts.ts`: a part's node in the model, where
its pin stands, what a tap on the car selects, its one job (from the
handbook) and the shots that show it. A new part is a row there, checked
by its test; `npm run lessons:check` refuses a part or a shot it does not
know, a `<CabinFind>` whose pins no one shot shows, and two parts whose
pins stand in one place or crowd each other on an iPhone SE (a part's
`crowds`: the horn and the wiper switch, the headlight switch and the
indicator). Pins are judged at the SE's own size, 375 x 667: every part's
pin inside each shot that claims it, none on top of another. Pins, lesson cards
and captions are the lesson kit's (`board-blocks.css`, `deck.css`), so the
cabin looks like every other lesson in either theme. A drag looks round
from the seat, within a head's turn, sideways only on a phone. Pedal
positions are not stated in words (5.1's `confirm`): the pedals show
themselves. A phone without 3D gets the parts as a list or as named
answers.

### Stills for phones without 3D

`npm run scenes:posters` (dev server running, `DEV_URL`) photographs every
street scene at its moments (start, freeze, end, each outcome's end) and
films the clip a learner taps on, into `public/assets/lesson/posters/`
(`app/lib/lesson/world/posters.gen.ts`). A stage that cannot draw shows
the still, or plays the film on the clock the taps are judged by. Other
blocks show their opening still, photographed from their lessons
(`app/lib/lesson/world/block-stills.gen.ts`); with no still at all, the
scene's words show and its clock still runs.

### How the traffic moves: physics

Cars, matatus, lorries and bodas are driven by physics, not drawn along
keyframes: Rapier 3D, live on the phone through `@react-three/rapier`
(owner, 2026-12-04; `docs/3d.md`, rule 7). Each vehicle is a
`<RigidBody>` with its real size and mass on four sprung ray-cast wheels
(Rapier's `DynamicRayCastVehicleController`); someone on foot is
kinematic; a crate is a loose box. Each step the brains
(`app/lib/lesson/sim/brains.ts`, pure functions) steer along a path with
pure pursuit (the wheelbase and steering lock give a real turning circle);
choose how hard to accelerate or brake with the Intelligent Driver Model,
keeping a safe gap to whatever their rays (`world.castRay`) find ahead;
stop at a line at a steady, comfortable rate; act on what they saw a
reaction time ago; and brake no harder than the tyres' grip. Collisions
are real rigid-body contacts (`onCollisionEnter`, each body tagged with a
typed `BodyTag`); a car that crashed slides to rest on locked wheels.

A scene plays its run as the learner watches it
(`app/components/lesson/world3d/sim-world.tsx`): the physics is stepped to
the scene's own clock (`<SteppedPhysics follow>`), so half speed, a held
opening, a jump to a moment and a hidden tab all come from one clock.
What happened is written step by step into a `LiveRun`
(`app/lib/lesson/sim/live-run.ts`): every actor's track and 3D pose (body
height, pitch and roll of the sprung body, wheel turn, steering, brake
lamps), 60 samples a second, and the results so far (crashes, the closest
two came, the hardest each braked). The picture is drawn from it at the
clock's moment, so a scene can stand at any moment it has played; Watch
again starts a fresh world. On one phone a run comes out the same every
time; across phones it may differ by a hair (the owner accepted that).

Realism is the moat (owner, 2026-12-05: "the physics is off, cars are
turning wrongly … the indicators are fake … front wheels should turn when
turning like the real thing"), and `app/lib/lesson/sim/realism.test.ts`
holds every run of every scene to it: a vehicle goes where its nose
points (its rear axle never slides sideways), its front wheels turn the
way it turns and no faster than a driver turns them (`STEER_RATE`, about
a turn and a half of the steering wheel a second), they stay steady on a
straight, and they roll the way it goes. Run it with `REALISM=1` to print
each vehicle's numbers.

- **Hand-made tracks** (a scene's loop traffic, the overtake's pass) are
  driven as a car drives (`world3d/sample.ts`, `drivenAt`): each stretch
  eased as its key says (`ease-in` pulls away, `ease-out` brakes to rest at
  a steady rate), the nose the way it goes (backing up, the tail), the
  front wheels turned by how fast it turns for its speed, and headings
  read the short way round (a run's samples flip from 179° to -179° going
  west). A track drawn relative to something moving (your car beside the
  lorry) says so with `carried`, so it turns as it truly goes. Write keys a
  car could drive: forward as it swings, never sideways.
- **Indicators** are the car's own (`world3d/indicators.tsx`): each model
  is felt once with rays for its front corners, its tail lamps' outer
  edges and a repeater on each wing; an amber lens on that bodywork glows
  and throws a flare seen only from the side it faces; 85 flashes a
  minute with a bulb's warm-up and fade, the first flash the moment it is
  switched on, still flashing while a scene is held; it cancels itself
  once the car has turned the way it signalled and straightened up. Hazard
  lights are both sides at once (the triangle lab's car). Never draw
  lamps of your own.
- **Billboards** (owner, 2026-12-05: "subtly push the brand", then
  "realistic billboard placement please, not just to push the liveries"
  and "don't overdo it, realism is of utmost importance";
  `world3d/brand-billboard.tsx`, the cabin's steel billboard model,
  `BILLBOARD_FILE`). Where one stands, as on Kenyan roads:
  - a street scene only on a main road through a trading centre (a duka or
    a block in it), and about half of those (`streetHasBillboard`, by the
    scene's own words: 23 of 56); never a street of houses;
  - one by each junction, crossing and traffic-light scene, the overtaking
    road one a strip and the keep-left film one a loop
    (`RoadsideBillboards`, the same spot each time, so the loop has no
    seam), the triangle lab past the trading centre ahead, the mirrors lab
    up the road on your verge;
  - a lab road at most one, 30 to 50 m before its first trading centre,
    when the open approach is long enough; at night lit by its own
    floodlights (`Roadside night`);
  - none in a hotspot picture: a board there is a false thing to tap.

  How it stands: in a town on a plot behind the shops, the panel over their
  roofs; on open road in the road reserve past the shoulder; never squared
  up to the camera, but faced to the traffic coming at it on its side and
  turned about 35° in toward the road (`FACES_TRAFFIC`); at least 10 m from
  a junction's mouth, a crossing or a stop line (`CLEAR_OF_JUNCTIONS`). A
  board carries a free learner's paid ad when the visit's ad touch is the
  billboard, else the visit's school (its banner, or its logo and name),
  else DriveRush. Stills are taken with `?promos=off`, so theirs carry
  DriveRush. Counted as `sponsorShown(…, "billboard")` or `promoShown`.

- **Close shots** bring the camera's near plane in with them
  (`director.tsx`, `fitNear`): a wide framing's near plane, metres out,
  cut the car's body and the road away when the opening came down to it.

A scene's run comes from a plan, a pure, tested module beside its rules
(the junction's is `app/lib/lesson/junction-physics.ts`): who drives how,
and a judge that reads the run as it plays (`app/lib/lesson/sim/judge.ts`).
"Crash" is a contact, said the moment it happens; "Near miss" is someone
coming within a metre of you or having to brake harder than 4.5 m/s²
because of you, said once it is over. A verdict under a scene waits for
the run to show its moment (`SceneMomentContext`), never the other way
round. What a task is judged on stays in the task's own numbers: the
physics decides how it looks when it happens.

The tests play the same plans on a headless Rapier world
(`app/lib/lesson/sim/headless.ts`, `test/support/run-plan.ts`) and check
outcomes with tolerances: crash or none, gaps, stopping distances
(`drive.test.ts`, `street.test.ts`, the judges' tests,
`world/collisions.test.ts`). `sim-world.r3f.test.tsx` plays a junction
inside `<SteppedPhysics>` frame by frame.

**Nothing drawn through anything** (owner, 2026-12-04). The physics keeps
its own vehicles apart, but a scene also draws things the physics never
saw: a looped strip of traffic, your move on its own clock, poles, signs,
trees and buildings. In development every scene checks itself each frame
(`app/components/lesson/world3d/overlap-watch.ts`): a vehicle drawn into
another or into something fixed (marked with `markStill` or `<Still>`), or one that jumps in sight, is written to the console and to
`window.__sceneFaults`. Two sweeps read it, with the dev server running:
`npm run scenes:collide` plays every street scene and every run of it on
`/tools/world`; `npm run scenes:collide:lessons` opens every other scene
block in its lesson's preview. Both must end with no faults. A lesson has
one canvas, which the preview's last scene keeps, so the lesson sweep and
the stills bring each scene up as the player does, by hiding its step a
moment and showing it again (`scripts/lib/scene-up.ts`). Lessons are
behind the sign-in wall, so the lesson sweep and `npm run scenes:stills`
sign in first, as the local demo account Dan (`scripts/lib/signed-in.ts`;
another with `SCENES_AS=<email>`): the local demo must be seeded. Traffic that
loops must still give way: the junction's strip drives as people do once
Go is pressed (`convoyStepper` in `app/lib/lesson/junction-gap.ts`,
following and easing off for your car as its live track is written),
tested in `junction-gap.test.ts`.
Props the physics does not know (a building) stand clear of where a crash
can push a car.

**Smooth loops** (owner, 2026-12-04: "seamless and infinite"). A scene
that is a flow of traffic repeats exactly and loops straight on with no
seam (`seamless`): every trip in it is shorter than the cycle and starts
and ends out of sight, and the roadside repeats in whole strips of the
cycle's travel (the keep-left film, `app/lib/lesson/keep-left-film.ts`,
tested in `keep-left-film.test.ts`; the overtaking road, before and after
a pass). A scene that tells a story (a near miss, a stop) replays it once
the learner is done: with your car in it, its last frame holds for the
livery beat (about four and a half seconds: the camera goes in to your car
in the school's paint and starts round it, `liveryBeat`), then it cuts to
your car, as a film does (`director.tsx`); with none, it dips to the sky and back
(`SceneClock.seam`, `SeamDip`). A block that becomes done keeps its
picture going; only a new run starts it again. A loop off screen waits.

**The camera** (owner, 2026-12-04: "be creative with the camera … the way
game cut scenes operate";
`app/components/lesson/world3d/director.tsx`). On top of whatever frames
a scene, it plays the opening above, cuts a replay to your car and glides
out keeping it in the picture; around a crash, a near miss or a teaching moment it pushes in on
who is involved while the clock slows, holds, and eases back, and a crash
shakes it. Never while the learner decides (it would tell them), with
reduced motion, or for the stills. A camera that rides along sets its
whole pose each frame (`FollowCamera`, `RideAlong`), so nothing of a move
stays behind.

**A different car scene to scene** (owner, 2026-12-04: "mix up the cars
… such that we don't always have the same one";
`app/lib/lesson/car-mix.ts`). Your car and the traffic's cars are any of
the board's cars (saloon, hatchback, wagon, crossover, SUV), picked by the
scene's page and block and each car's id: the same scene is the same every
time (its still too), the next one likely another. The school's livery is
fitted to the model it is, as on the board. Matatus, lorries and pickups
stay what they are; a low-tier phone keeps the usual models (light
assets).

**Every scene opens on the school's car** (owner, 2026-12-04: "locking
into the car before showing it all … it is paramount that we sell the
driving schools"; `app/components/lesson/world3d/livery-intro.tsx`, the
path in `openingShot`, `director-shots.ts`). Each scene, once, as it first
comes into view, still scenes too: with your car, the camera locks onto it
in the visit's livery, drifts round it and pulls out to the whole scene
(about four seconds) under a small pill naming the school ("Your car
today"); with none, it cranes down into the shot. The scene's clock and its
own labels wait; a tap anywhere skips it. Counted as seen once a lesson.
Never with reduced motion or for the stills.

**No scene ends on a still picture** (owner, 2026-12-05: "we just don't
want it to end abruptly … a loop when it ends but also keep subtly
promoting the liveries"; `showroomShot` in `director-shots.ts`, played by
`director.tsx`, switched on by `SceneStage`). Once the block is done
(answered, finished, or a preview) and its clock has stopped (a lab's last
run, `finished`, a still scene), the camera goes round the end loop for as
long as the scene is on screen: in to your car, a slow drift round it, back
out to the scene's framing, a small sway over the whole scene, and again
(about 16 seconds a round). With no car of yours it only sways. No words:
the paint sells it. Never while a question is open, with reduced motion or
for the stills. A touch or a key anywhere in the block (the picture, its
sliders and buttons) sends the camera back to the framing, and the loop
comes back after 8 seconds left alone. A block whose picture must stay put
once done passes `outro={false}`. The frame says what it is doing in
`data-outro` (`on`, `held`).

### Street scenes: `<PredictScene>` and `<HazardTap>`

A street scene is data, not a component: one file per chapter in
`app/lib/lesson/street/scenes/`, listed in `street/scenes.ts`, written with
the helpers in `street/helpers.ts` (`you`, `parked`, `walk`,
`PAST_PARKED`). The street is always the same (`street.ts`, `STREET`): 400
by 170 units, about 40 m of two-way road, your lane y 62 heading right,
the oncoming lane y 108 heading left, raised pavements, and a `layout`
that adds a centre line, a zebra, a side road or a matatu stage. Its
actors are the physics' own (`Actor`) plus a `look` (a board car, the
matatu, the lorry, a boda, a walking person, a ball, a cow); `mark` puts
the marker over the one to watch once answered.

- `freeze` (seconds) is where a `<PredictScene>` holds for the question.
- `outcomes` are what the learner may do: each changes actors only from
  the freeze on (a `brakeAt`, a `then`, a stop with `after`), so every run
  is the story up to the freeze and the play goes on without a jump.
  `street.test.ts` holds every scene to that.
- `hazard` (`actor`, `from`, `to`) is a `<HazardTap>` window: from the
  first sign it could become a hazard to the last moment slowing helps.
  The first tap inside the window scores, in five bands (100 down to 20).
  One tap before it is forgiven (the learner saw the clue early); two or
  more before it are too early, none in it too late; three taps inside two
  seconds score nothing (`tapScore`). Show me shows the block's `why`.
- The clip a learner taps on is not the story itself (`tapRun`): a calm
  lead-in is added so the window opens no sooner than 3 s in
  (`withLeadIn`), and your car does not brake or ease off in it (its
  braking would give the answer away). The clip ends a second after the
  window, or just before anything is hit; the story, braking and all,
  plays after the verdict as what happened.
- `hidden` lists actors the driver cannot see yet (the child behind the
  matatu): each is drawn only once a straight line from your car reaches
  it past every vehicle (`sightViews`, worked out as the run plays). The
  answer's replay shows everyone.
- `light: "dusk"` dims the picture, for a scene whose words say dusk.
- The story itself (no outcome) must not crash, led in or not.
  "Near miss" is anyone moving coming within a metre of you.

Tune a new scene with `npm run scenes:explain <name>`: which lessons play
it, and where everyone is and how fast each second, for the story and
every outcome. Then look at it with `/tools/world?scene=<name>`, and on a
phone that cannot draw 3D with `?scene=still`. Its models and stills are
saved for offline with the rest of the course (`lessonPictures()` in
`vite.config.ts`); the physics is code, saved with the 3D.

### How a scene teaches

A scene is the lesson, so it is played like one (`world3d/teach.tsx`,
`world3d/scene-cue.tsx`):

- **Your turn.** While a scene waits for the learner, an amber pill over
  it says what to do ("Tap Watch, then decide what happens", "Tap the
  moment you would slow down", "Set your gap below, then tap Go") and the
  frame glows. A question under a scene says it through
  `SceneAskContext`; a block with its own buttons passes `cue`.
- **Where to look.** A prediction shows the scene's `teach.watch` line
  above the pill before it plays ("Watch the gaps between the parked
  cars"). A tap test never does: finding the hazard is the test.
- **The moments.** Once answered (never before: they would tell), the
  replay eases to a crawl at each of `teach.moments`, rings the actor on
  the road and floats a few words over them ("A ball: the clue"). One
  caption shows at a time. A prediction's answer plays on from the freeze;
  Watch again and the loop replay the whole story, clue and all. A scene
  with no `teach` falls back to its run's own moments (the crash, the
  near miss, who was hidden until now).
- **Guides** (`teach.guides`) are drawn on the road while it teaches: a
  `gap` between two cars with its live seconds (red under 2 s, amber
  under 3, green above), a `spot` ringed with words, a `zone` shaded.
- **Again, slowly.** Watch again and half speed sit over every answered
  scene (`SceneControls`).
- **Done.** A scene that is answered and in play replays its lesson on a
  loop, pauses when it scrolls away, and nudges on ("Got it? Tap
  Continue"); a crash jolts the camera (none for reduced motion).

Every street scene carries its `teach`, written by a teacher (captions at
most 34 characters, the watch line at most 60, no em dashes, times inside
the run, a hazard scene's clue by the window's end): `teach.test.ts`.

### A new picture for `<Hotspot>`

1. Add the scene to `app/lib/lesson/hotspot-scenes.ts`: its size, what it
   shows in words, and each place that can be tapped, as a box in the
   scene's own units. Keep a box at least 40 units tall: it is a thumb's
   target on a phone.
2. Build its 3D street under the same name in
   `app/components/lesson/world3d/hotspot-3d.tsx`.
3. `npm run lessons:check` fails on a lesson naming a scene or a place that
   is not there.
4. For `<Hotspot drag>` (places to put your car), the scene's cast has your
   car (`id: "you"`), and a place may say which way the car faces in it
   (`facing`, degrees); the prompt says "drag" (`world3d/drag-car.tsx`).

## Playing with no connection

Lessons are code, and what a learner does is kept on the phone (the `theory`
store, the events' outbox) until the phone is back online. So a lesson needs
the network once, for its files. Guide to the worker: `public/sw.js`.

- **Saved once, when the course is first opened.** The build writes
  `sw-theory.json` (`vite.config.ts`): every built file the course needs, a
  lesson's own chunk included. `/theory` asks the service worker to save
  them (`app/lib/lesson/theory-offline.ts`), with the course's routes, and
  then says "Saved on this phone". Nothing is downloaded for a learner who
  never opens the course, or on a phone saving data.
- **No trip to the server on a move.** Every theory route has a
  `clientLoader` that works its data out from code (the outline, the
  lesson's chunk), the same function the server's `loader` runs for a first
  visit. So a lesson never opened still opens offline.
- **The next lesson is fetched ahead**, with the scenes it uses: the stop
  Continue opens when the page is idle, any other as a finger lands on it
  (`warmLessonWhole`). Not on data saver or 2G.
- **The sounds are saved with the course** (`THEORY_SOUNDS` in the worker).
- **A lesson that is not saved** (data saver, a first visit offline) says so
  (`lesson-not-saved.tsx`), in place of the app's "road closed".

Checked by hand on a production build: open `/theory`, stop the server,
reload, open a lesson never opened before.

## Progress, schools and the pass

Progress is the account's `theory` store and events (`block_answered` and
the lesson's level events), all on the learner's own track. Schools and
staff see each student's chapters, lesson scores and weakest skills. How it
is stored and counted: `docs/progress.md`, section 11.

- Scored blocks name the skills they test (`skills="stop-sign give-way-sign"`,
  ids from `app/content/theory/skills.ts`); `lessons:check` fails on a
  scored block naming none or an unknown one.
- Chapters 1 to 3 and the first lesson of every other chapter are free;
  the rest need a pass (`app/lib/lesson/theory-paywall.ts`), wherever
  accounts are on (owner, 2026-12-03: no launch switch). A locked lesson
  shows the gold Pass chip on the course and the course map (`/learn`).
- How far through each lesson, chapter and the course a learner is, is
  Gonasi's progress: block weight answered, of all
  (`docs/progress.md`, section 11). The course page shows it: a chapter's
  share in its header, a part-played lesson's ring on the path and bar on
  its card, and the course's share in the ring beside Continue. A signed-in
  learner's figures come from the phone and the database, the higher of
  the two.
- Every lesson is behind the sign-in wall (owner, 2026-12-04: accounts are
  required), so a learner's lessons, mistakes and streak are always kept on
  their account, on any phone ([accounts.md](accounts.md)). There is no
  guest mode and no guest banner.

## Review and Mistakes

Two sessions on the course page (`/theory/review`, `/theory/mistakes`),
played on the lesson player's engine (`app/components/lesson/block-runner.tsx`,
`session-player.tsx`). Which questions they ask is `app/lib/lesson/review.ts`:

- **Review**: up to 10 questions the learner has met, weakest skills first
  (a skill due again by its review box, then the lowest boxes), mixed across
  lessons (each lesson its share, 3 once many are done).
- **Mistakes**: every question not right first time (or shown), until it is
  right first time on two different days.

A session's answers move the skills' boxes and the mistakes list and send
`block_answered` events, but never touch a lesson's attempt in progress. The
questions a review may ask are listed from the catalog in
`app/lib/lesson/review-blocks.gen.ts` (`npm run catalog:build`), so picking
one never loads every lesson.

## Road tests

Each chapter ends in its road test (`/theory/:chapter/road-test`), its
checkpoint: 10 questions, 80% right first time to pass. They are the
chapter's own road-test questions, written apart from its lessons so the
test is not a replay of them: one file per chapter, named in `course.ts`
(`roadTestFile`, e.g.
`app/content/theory/01-reading-the-road/road-test.mdx`). A test takes them
one skill after another, in a new order each try. Only if a chapter has
too few does it fill up from the lessons' scored questions (every lesson in
turn; a question a lesson mixes in from another chapter is left out).

A road-test file is written like a lesson (frontmatter, the same blocks,
handbook pages in `why`), and `lessons:check` holds it to its own rules:
questions only (no reading blocks or reveals), no guesses, at least 12 so
a test changes from one try to the next. Its questions are blocks of the
road test's level in the catalog (`road-test-<chapter>`), so a miss goes to
Mistakes and a question met comes back in Review like any other; the
session player loads the file by that id (`questionFile` in `course.ts`).

Every scored question, a lesson's or a road test's, must read on its own
(no "the same lorry"), as road tests, Review and Mistakes ask it without
the blocks around it. A pass earns
the chapter's plate (`chapter-plate.tsx`) and is a level of kind
`road_test` in the catalog (`road-test-<chapter>`), sent as
`level_completed`; misses go to Mistakes, and it can be taken again any
time. Free with the chapter. The store keeps each chapter's best, tries and
first pass.

## The course on home

With theory on. The page itself, and why it is built the way it is, are
in `docs/home.md`; in short:

- **A first visit** is a landing page: a headline and one button, then
  the first question of lesson 1, playable where the visitor lands
  (`app/components/home/home-landing.tsx`). The answer is carried into the
  lesson (`app/lib/lesson/home-demo.ts`).
- **A learner who has begun** gets "What should we do today?": every
  course a card to swipe through, the one they are in first, with what is
  next and one pill button, then Review, Mistakes, Today's drive and Free
  drive as chips (`app/components/home/home-today.tsx`).
- **The course page** (`/theory`) is Gonasi's learner course page (owner,
  2026-12-02, after a drawn road with a school's car driving it, then the
  same road in 3D, were dropped as looking bad). Beside Continue and the
  progress ring (`app/components/lesson/progress-ring.tsx`: lessons done
  and plates earned) runs `app/components/lesson/course-tree/course-tree.tsx`:
  - every chapter open, under a header that sticks while its lessons
    scroll ("Chapter n · x of y done", its title); the chapter being
    played has a red band at its left and a pulsing Play;
  - two views, kept in the address (`?view=columns`): **Path**, the
    default, round nodes in a gentle zig-zag (`lesson-node.tsx`; a fixed
    wave, `pathOffset`, so the server and the browser agree), and
    **Columns**, a card per stop (`lesson-card.tsx`) with its status and
    kind as badges;
  - a done stop is green with a tick and its stars, the next one is red
    with a wobbling Play badge, a lesson that needs a pass shows a lock
    (and opens `LessonWall`), the road test is a node with its chapter's
    plate. On a pointer a hover card gives the stop's status; a tap opens
    it at once, as on Gonasi. The nodes are flat (a fill and a ring), not
    Gonasi's thick lower edge: the house buttons carry no stamp;
  - a finished lesson's "Back to the course" and a road test's close go
    to `/theory?chapter=<id>` (`chapterReturn`): the page scrolls to that
    chapter and nudges its title, and a chapter whose lessons are now all
    done throws its confetti once (kept on the phone,
    `driverush:theory-chapters-celebrated`). A learner who has begun
    otherwise lands on their next stop.
    Home shows only the chapter being played, as a path (`compact`). The
    outline, words and offsets are pure and tested
    (`app/lib/lesson/course-tree.ts`); where a learner is comes from
    `app/lib/lesson/course-progress.ts`. Motion is CSS
    (`course-tree.css`), off with reduced motion. No school branding on the
    course page for now (owner, 2026-12-02).
- **Progress** is lessons done and plates earned. No points, leagues or
  shop.
- **The tab bar** is Home, Board, Signs, Theory: the board first, theory
  third (owner, 2026-12-03). General reading pages light Theory, a board
  guide the Board, a sign class the Signs, and Guides stay in the footer
  (`siteTabs`, `activeTab` in `app/lib/nav.ts`).

## The board course's lessons (owner, 2026-12-04)

The Model Town Board is taught with the same player: lessons teach, drives
practise. A `lesson` level in `app/lib/board/curriculum.ts` plays at
`/model-town-board/learn/:lesson` (`app/routes/board-lesson.tsx`), its MDX in
`app/content/board/` (listed in `app/content/board/lessons.ts`, skills in
`app/content/board/skills.ts`). It takes the place of the decks, line-ups
and watch levels it names in `replaces`: finishing all of those before
counts it done, and an old link to one opens the lesson. In the catalog the
replaced levels are retired, kept with their progress.

- **One player, two courses.** The player takes a `LessonCourse`
  (`app/lib/lesson/lesson-course.ts`): theory's is
  `app/lib/lesson/theory-lessons.ts`, the board's
  `app/lib/board/board-lessons.ts`. The board's progress is the
  `board-lessons` store (`app/lib/board/board-lesson-store.ts`), kept per
  track like the rest of the board; finishing a lesson marks its level done
  in the board's store too, so the level list, Continue and schools count it.
- **The real 3D table, never a flat board.** Board blocks show the game's own
  table (`BoardViewer` in Learn mode), scripted through `app/lib/board/stage.ts`.
  A lesson has one table (`app/components/lesson/board/board-stage-host.tsx`):
  each board block has a slot, and the table's canvas moves into the slot of
  the step on screen, so it loads once per lesson.
- **The blocks** (`app/components/lesson/board/`):
  - `<BoardLook at="island">` in a teaching card: the camera flies to the
    features named and lights them.
  - `<BoardFind feature among>`: numbered pins stand on the table; tap the
    one asked for.
  - `<RouteWatch demo>`: the worked example. The playback car drives a route
    demo a step at a time, each step's words from the board trainer.
  - `<RoutePlan demo>`: plan a route move by move from the board's own moves
    (`app/lib/lesson/board-plan.ts`); the car drives each move. It is judged
    as a drive is: every correct way passes, a clearly longer one a star
    down, through the parking when another way is open is wrong.
  - `<LaneRoutes>` paints the ways out on the table in this course.
- **The camera sells the schools and hooks the learner** (owner, 2026-12-04).
  A lesson directs the table's camera through `app/lib/board/director.ts`:
  a block hands it a shot (`direct`), the table films it in its `useFrame`
  (R3F v9, `frameloop="demand"`, so it calls `invalidate` while a shot moves),
  blended over the seat's own view, and every change of shot glides. The
  rule: a question is answered from the learner's seat, so left and right
  never turn under them; the camera moves around the question.
  - The lesson's first look at the table: `establish`, a sweep through the
    classroom (its school banners) down onto the part being taught.
  - The first car of the lesson: `showcase`, once slowly round the school's
    car, its paint and roof board read from every side.
  - A route watched: each kind of step its own shot (`shotFor`): `chase` on
    the road, `roundabout` over it while the car goes round, `lead` on the
    way out, `beside` on a turn; `hero` when the car is home.
  - A route planned: a look from the start to the green box, the seat to
    pick, `chase` while a picked move drives, `hero` when right, `reveal`
    (the whole way from high) when not.
  - A find: the seat to answer, `pushIn` on the right thing once found. A
    lane question: `roundabout` over the ways once checked.

  Shots fit the slot's shape (`fitDistance`, from the scene's `aspect`), a
  follow shot trails the car (`lag`, `maath`'s `damp3`), and a low camera
  never stands beyond the table's rim (`onTable`). With less motion asked
  for, the director stands aside (`app/lib/board/director.test.ts`).

- **Board blocks play like theory's scenes** (owner, 2026-12-04: one app,
  the same guided discovery). `app/components/lesson/board/board-scene.tsx`
  puts theory's own pieces on the table:
  - the watch-first gate (`useBoardGate`, with `GatedAnswers`): the answers
    wait for the table ("Setting up the board") and for the look the learner
    is asked to watch, until the director says that shot is over
    (`onShotEnd`; with less motion, at once);
  - "your turn": the amber pill and glow (`SceneCue`, `.scene-frame`), which
    the idle nudge finds as it does a scene's;
  - Watch again and ½× (`BoardControls`), and one caption at a time over the
    table for the move the car is making (`BoardCaption`, `captionFor` in
    `app/lib/lesson/board-plan.ts`, 34 letters at most).

  In the blocks: a wrong move in `<RoutePlan>` says where it really leads
  (`whyOff`), Try again keeps the moves before it and crosses the wrong one
  out, Check drives the whole route before the verdict (`revealAfter`,
  `playSeconds`), Show me drives the answer, and "What if?" drives the
  board's other ways. `<BoardFind>` pins are answers (`data-answer`: keys 1
  to 9, the nudge, the spring and shake) and its "Why?" says what each pin
  was. `<LaneRoutes>` drives each way picked round the real roundabout
  (`routeFromPoints`), keeps the right ways on Try again and crosses out the
  wrong. `<RouteWatch>` holds Next while the car drives a step (never longer
  than the step takes; Watch again never holds it) and asks "Got it? Tap
  Continue" once home. A phone that cannot draw the board gets stills or the
  flat board instead.

  The gate reads the table before the question does: a block that gates
  Check opens its table and gate (`useBoardSlot`, `useBoardGate`) before
  `useQuestion`, as theory's scene questions do.

- **Board words.** `app/content/board/glossary.ts` adds the board's words to
  the glossary (minus 1 rule, Q-turn, green box...). A board word's picture,
  and `<Peek board="island">`, is a still of the real 3D table on that part:
  `npm run board:stills` (`scripts/build-board-stills.ts`, the dev server on
  `/tools/board-still`) writes them to `public/assets/lesson/board-stills/`
  and `app/lib/lesson/board-stills.gen.ts`. `lessons:check` refuses a part
  with no still, and holds board lessons to theory's quality rules.

- **Small phones.** Every question fits between the bars on an iPhone SE
  (375 x 667, and 375 x 548 with Safari's bars): `e2e/specs/board-lessons.spec.ts`,
  the `iphone-se` project. The table's height steps down in
  `app/components/lesson/board/board-blocks.css`; a board block's question is
  80 letters at most (`npm run lessons:check`).

## The theory drill

`/theory/drill` (owner, 2026-12-13, from learners who liked the sign chart)
drills theory the way the chart drills signs: a question is shown and read
aloud, a timer runs while the learner answers in their head (3, 5, 8 or
10 seconds, their choice; 5 by default, short on purpose), the answer is shown and read, and they mark Knew it
or Missed it. A miss comes back later in the round; each question keeps a
Leitner box (`app/lib/pelican-progress.ts`) and a round of ten picks the
due and the weakest first. Three free rounds a day, unlimited with a pass,
as the sign trainers (`app/lib/signs/limits.ts`).

- **The questions** are `app/data/theory-drill.ts`: 22 first taken from the
  NTSA and board banks, then 110 from research into what schools and
  examiners ask (`app/data/theory-drill-bank.ts`, 2026-12-13), in nine
  topics. Each has a lasting `id` (progress and the clips hang on it), its
  answer as one or more points, and the source the answer traces to (the
  Traffic Act and its Rules, the Highway Code, the handbook, NTSA's
  pages). Where the handbook and the law disagree, the
  answer is the law's and the handbook's wording a "Test tip".
- **Pictures and sounds**: `show` puts a sign from our chart, a traffic
  light, a painted line, an arm signal or a board still above the
  question, and `showAnswer` beside the answer
  (`app/components/theory-drill/drill-show.tsx`). A sign is a plain
  picture, never the lessons' tappable one, whose spoken name is the
  answer. A sound (siren, horn, train horn,
  `public/assets/theory-drill/sounds/fx-<clip>.mp3`) plays before the
  question is read, with Play again; with the voice off or the clip not
  there yet it is a caption. A still (`stills/<still>.webp`) not made yet
  holds its question back: add it to `DRILL_STILLS_READY` once the file is
  in.
- **The arm signals** are posed live in 3D (`arm-signal-stage.tsx`,
  loaded only when one shows): a Kenyan traffic officer, a crossing
  marshal or a driver, seen from where the driver who must read the
  signal sits. Every one moves on captured human motion
  (`arm-signal-poses.ts`, `arm-signal-motion.ts`, `npm run drill:motion`),
  on a rig whose springs smooth it (`arm-signal-rig.ts`). Where the people
  and the motion come from: `docs/asset-rights.md`.
- **The instructor** (owner, 2026-12-13: "it should feel like you are
  drilling with your instructor, not this machine tempo"): four Kenyan
  instructors, two men and two women, each drilling a few topics. They ask
  and answer in English in their own words
  (`app/data/theory-drill-instructor.ts`: `ask`, and `tell` with one
  sentence per answer point, which the data test checks so the marks keep
  step), and talk between questions (`BANTER`): a greeting, "Quickly!"
  near the end of the timer, "Time is up." before the answer, a word after
  a grade, a line at the end by the score. All English in their own
  accents: the Swahili was dropped, it came out sounding foreign. Each
  aside is recorded as the lead-in to the kind of line it sits next to
  (ElevenLabs' `previous_text`/`next_text`) and every clip is levelled the
  same way, so an aside and the answer after it sound like one person
  talking. Lines come now and then, never the same one twice running.
  With the voice on, they stand in for the whoosh, the reveal chime and
  the clock's ticks; the phone still ticks in the hand.
- **One thing at a time** (owner, 2026-12-13): after a grade the graded
  card steps back and its mark shows while the instructor has a word on it
  (after the grade's sound), then a pause, the mark goes (`markShown`),
  the next card comes in and only then is anything said (`BEAT` in the
  store). The mark is never over the
  next question; the grade buttons stay, disabled, so nothing moves.
- **The voices**: after adding a question or rewording its instructor's
  lines, run `npm run drill:voices`; `app/data/theory-drill.test.ts` fails
  until the clips say the words the instructor has now. The same run marks, from the
  pauses in each answer clip, the second each point starts (`marks` in
  `app/data/theory-drill-voices.json`; no ElevenLabs credit), and writes
  the slim `app/data/theory-drill-clips.gen.json` the page ships (which
  voice, which version, the marks). Every clip is brought to -17 LUFS the
  same way (a gentle compressor, one measured gain, a limiter);
  `npm run drill:voices -- --level` does it again for all of them, free. A
  line that comes back silent is asked again, the last time without its
  context. `--prune` deletes voice clips nothing says any more, never the
  sound effects (`fx-*.mp3`). The clips are mono at 64 kbps and kept a
  year by the browser (`netlify.toml`): every address carries its version
  (`?v=`; the effects' is `FX_VERSION`), checked by
  `scripts/production/project.test.ts`.
- **How it moves** (owner, 2026-12-13: "better animations, sounds,
  haptics"; `app/components/theory-drill/drill-motion.tsx`): bars move
  while the voice reads; the timer is a ring that drains green, amber for
  the last three seconds and red for the last, each of those seconds a
  buzz (`TICK_AT`; a tick too with the voice off), with "Name all 3" when the answer has
  points; the answer's points come one at a time as the voice reaches
  each (450 ms apart unread), the ones to come held as empty slots so the
  buttons never move, and a tap shows them all; a grade flashes a tick or
  "Back in 3 questions" with its sound and buzz, a streak shows from 3 in
  a row and is called at 3, 5, 10, 15 and 20; the result counts up, one
  dot a question. Phones that ask for less motion get it still.
- **The code**: the store `app/lib/theory-drill-store.ts` (steps, timer and
  voice, as `pelican-store.ts`), the player
  `app/components/theory-drill/drill-player.tsx`, the tile on `/theory` and
  `/learn` (`drill-link.tsx`). Progress is the `theory-drill` store, synced
  like the sign trainers'.

## What is not built yet

The Rive and Lottie block. The plan
is in the reports named above. For the board course: the rest of its
units' lessons, a line-up block for the lane levels, and the database's
block, skill and weighted progress for board lessons (they count as levels
done for now).
