# Live classes: being in the room together

What makes a live class feel like one room and not a broadcast: seeing where
the instructor points, going where they go, and the instructor seeing who is
with them. Borrowed from the multiplayer design tools (cursors, following,
spotlight, cursor chat) and from strategy games (pings), and fitted to a
driving lesson for up to 200 learners on phones (owner, 2026-12-21).

## What a good teacher needs from it

A driving instructor at a model town board does three things over and over:

1. **Direct attention.** "Look at this car. Not that one, this one." In a
   room it is a finger on the board; online it has to be at least as fast.
2. **Check the class is with them.** In a room you see faces drift; online
   you need a number, and the names of who left.
3. **Hand the board to one learner.** "Show me where you would stop." The
   class watches one learner's finger, then the instructor's correction.

Each feature below serves one of those. Anything that does not (decoration,
party effects, 200 cursors at once) stays out.

## The rules we keep

- **Only the people teaching are seen pointing.** Staff cursors are always
  shared; a learner's only while the instructor lets them point (the
  `draw` permission, "Let them point and draw"). 200 cursors is noise.
- **One colour per person, everywhere.** Their cursor, their frame when
  you follow them, what they picked, their pings and their face in the top
  bar share it. The host is route cyan; co-hosts and a pointing learner get
  the next colours of one fixed palette.
- **Following is the default and is easy to leave and easy to return to.**
  A learner joins following the instructor. Moving the board by hand stops
  following; one tap (or `F`) follows again. Only "Present" holds a learner
  in place, and it says so.
- **Cheap on the wire.** Cursors go at most 15 times a second and only while
  they move, nothing while still. Screens draw them smoothed, so 5 a second
  still looks smooth on a slow phone.
- **Every signal has words.** A ping can carry a label; the cursor can carry
  a line ("Mirror, signal, then move"), for learners with the sound off on
  data saver and for noisy rooms.

## Wave 1: built now

| Feature                   | What it is                                                                                                                                                                                                              | Teacher's job           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| **Live cursors**          | The instructor's arrow and name follow their mouse over the board on every screen, smoothed; it fades after a few still seconds. Co-hosts too, each in their colour. A learner given "point" shows theirs to the class. | Direct attention        |
| **Laser and ping**        | With the Pointer tool held, the cursor becomes a red laser with a short fading trail. A quick tap with it drops a ping: a ring that pulses three times where everyone is looking.                                       | Direct attention        |
| **Say at the cursor**     | `/` opens a short line (60 letters) that rides beside the instructor's cursor for ten seconds. Enter sends, Escape drops it.                                                                                            | Direct attention        |
| **What they picked**      | The piece the instructor has picked glows in their colour on every screen, so "this car" is never ambiguous.                                                                                                            | Direct attention        |
| **Following, shown**      | While a learner follows someone their board wears a thin frame in that person's colour and a pill: "Following Mr Otieno". Moving by hand turns it into "Follow Mr Otieno" (or `F`).                                     | Direct attention        |
| **Present**               | The instructor's "Present" brings every learner to their view and keeps them there: a learner's pan or zoom is turned back with "Mr Otieno is presenting". Ends with Stop presenting, or when they leave.               | Direct attention        |
| **Who is here, watching** | Faces in the top bar (staff first, the presenter ringed). A learner whose class tab is hidden is "away"; the host's bar says "3 away" with the names in its tip, and the Room tab marks each one.                       | Check they are with you |

## Wave 1 for the learner: following the lesson

The features above let the instructor lead. These let the learner keep up,
and keep what they learned (owner, 2026-12-21: the learner's experience
first).

| Feature                 | What it is                                                                                                                                                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The lesson's step**   | A strip under the top bar: "Step 2 of 4", a mark per step and the step's title ("Who has priority"). The instructor writes it from the same strip ("Add a step", "Change", minus and plus) and it shows on every screen at once. |
| **Catch-up**            | A learner who was away four seconds or more comes back to "While you were away (40 seconds)": the last few notes, how many changes the board had, and "Back to Mr Otieno", which follows them again.                             |
| **Class notes**         | The Notes tab beside Chat writes the lesson down as it happens: each step, every line said at the cursor, every labelled ping and each poll's right answer, by step. The chat's back and forth stays out.                        |
| **Notes after class**   | When the class ends (or the learner leaves) the summary keeps "Your notes from this class", grouped by step, to read again before the next drive.                                                                                |
| **A held view says so** | While the instructor presents, a learner's drag or pinch is turned back with "Mr Otieno is presenting. Your view follows theirs."; when it ends, "You can move the board yourself again."                                        |

## The instructor's view: how the class sees the board

A model town board is taught from many sides: "you are coming from the
south", "now look at it as the blue car does". The instructor sets how the
board is seen, and every learner who follows them sees it the same way at
once (owner, 2026-12-21). A learner may change their own view, which stops
following, as a drag does; `F` or one tap follows again. While the
instructor presents, the learner's view is held on theirs.

| Control            | What it does                                                                                                                                                       | Keys          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| **Angle**          | From above (straight down, like the map: every lane and line), Angled (the usual: cars stand up) or Low (near the road, as a driver sees it coming).               | Page Up, Down |
| **Turn the board** | An eighth at a time, so a junction is seen from any approach. North up again in one tap.                                                                           | `,` `.` and N |
| **Behind the car** | The view rides behind the school car and turns with it, the road ahead up the screen: what the driver sees, parked at the start or driving.                        | C             |
| **Saved views**    | The instructor names a view ("North approach", "The car park") before or during class and brings everyone back to it in one tap. Up to nine, kept for the class.   | 1 to 9        |
| **The compass**    | On every board while it is turned: "Facing west", with a needle to north; a tap puts north back up. On the map the view's frame turns and points the way it faces. |               |

"Look here" carries the angle and the turn too, so a moment's look is seen
as the instructor sees it. The buttons sit under the map
([game-ui.md](game-ui.md), rule 13); only the compass is on the board.
Learners ride behind the car from the car's own moves, not the
instructor's camera, so it stays smooth on a slow phone.

## Wave 2: next

- **Pins: questions on the board.** A learner long-presses a place on the
  board to ask about it ("Who goes first here?"). The instructor sees pins
  where they were asked, answers aloud or in a line, resolves them. Figma's
  comments, for a driving lesson.
- **See as a learner.** The host picks a learner and sees their view (their
  camera box, sent once a second while they are not following). For "you're
  looking at the wrong junction".
- **Lost learners.** Learners who are not following and whose view has not
  held the instructor's cursor for ten seconds are counted for the host:
  "4 looking elsewhere".
- **Board history.** Undo and redo for the board's changes, per author, and
  "Back to the start of this scene".
- **Who is moving what.** A piece being dragged by a co-host shows their name
  and is not grabbed by another until dropped.
- **Lag shown honestly.** A cursor or car whose updates stop shows faded with
  "reconnecting", not frozen in place.

## Wave 3: later

- Cursors, pings and lines in the class recording and replay (phase 5).
- Where learners tapped in a tap-car poll, as dots on the board at the reveal.
- Live captions of the instructor's voice ([roadmap.md](roadmap.md), Later).

## On the wire

Wave 1 adds seven messages, and the camera gains an angle, a turn and
riding behind the car (`tilt`, `turn`, `chase`) (`@workspace/live-protocol`,
`room.ts` and `serve.ts`; [realtime-protocol.md](realtime-protocol.md)):

| Message                    | From                             | Contents                                                                | Kept in the class                             |
| -------------------------- | -------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------- |
| `cursor`                   | staff; a learner allowed to draw | where on the board (or gone), laser on or off, a line, the picked piece | `cursors`, by person; cleared when they leave |
| `ping`                     | staff; a learner allowed to draw | where on the board, an optional label                                   | the last eight `pings`                        |
| `present`                  | staff                            | on or off                                                               | `presenter`, cleared when they leave          |
| `topic`                    | staff                            | the step's title, its number and how many steps (or none)               | `topic`                                       |
| `view.save`, `view.remove` | staff                            | a named view (the camera with its angle and turn), or which to remove   | `views`, at most nine                         |
| `presence`                 | anyone                           | away or back                                                            | `Person.away`                                 |

`cursor` replaces the old host-only `pointer`. Cursors and pings are
short-lived data: on the real class they go on the lossy data channel, and
a newcomer is sent the current cursors with the rest of the state.
