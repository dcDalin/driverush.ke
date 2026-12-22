# Live classes: the classroom

What everyone can do in a class, what they see, and what happens in every odd
case we could think of. The messages behind each action are in
[realtime-protocol.md](realtime-protocol.md); camera and mic in
[media.md](media.md).

The screens are built (2026-12-19) on a mock class in the page:
`apps/live/app/components/class/` (the instructor's screen in `host/`, the
learner's in `learner/`, the board in `board/`), their state in
`apps/live/app/lib/class/`. Open a sample class as its host
(`/c/sample-junctions`) or as a learner (`/c/sample-roundabouts`): made-up
learners fill the room, raise hands, chat, ask to drive and answer polls;
a made-up instructor sets the board up, points, asks a poll and hands the
wheel to whoever asked. Phones keep the board whole with the room in a
sheet; tablets and computers put the room beside it.

## Roles and permissions

A person's role in a class comes from `live_join_check`
([data-model.md](data-model.md#functions)) when they join. Permissions are
switches the Durable Object holds per person; the host changes them live.

| Can...                                     | Host | Co-host | Learner                            | Support (DriveRush staff) |
| ------------------------------------------ | ---- | ------- | ---------------------------------- | ------------------------- |
| Camera                                     | yes  | yes     | no ([proposed](open-questions.md)) | no                        |
| Mic                                        | yes  | yes     | when given **speak**               | yes, starts muted         |
| Share their screen                         | yes  | yes     | no                                 | no                        |
| Place, move and remove pieces              | yes  | yes     | when given **board**               | no                        |
| Draw ink and labels                        | yes  | yes     | when given **draw**                | no                        |
| Load a scene, reset the board              | yes  | yes     | no                                 | no                        |
| Drive                                      | yes  | yes     | when given control                 | no                        |
| Give and take control                      | yes  | yes     | no                                 | no                        |
| Pause the world, slow it, referee on/off   | yes  | yes     | no                                 | no                        |
| "Look here", "Follow me", Present          | yes  | yes     | no                                 | no                        |
| Point, ping, say a line at the cursor      | yes  | yes     | when given **draw**                | no                        |
| Set the lesson's step                      | yes  | yes     | no                                 | no                        |
| Run polls, instant replay                  | yes  | yes     | no                                 | no                        |
| Mute, remove, ban                          | yes  | yes     | no                                 | no                        |
| Turn chat off, slow mode, delete a message | yes  | yes     | no                                 | no                        |
| Start the class                            | yes  | yes     | no                                 | no                        |
| End the class for everyone                 | yes  | no      | no                                 | no                        |
| Hand the host role to a co-host            | yes  | no      | no                                 | no                        |
| Chat, react, raise a hand                  | yes  | yes     | yes (if chat is on)                | yes                       |
| Ask to drive, answer polls                 | no   | no      | yes                                | no                        |
| See everyone's real names                  | yes  | yes     | no ([below](#names-and-privacy))   | yes                       |

Who can be host or co-host: the school's owner, its admins and (proposed) its
instructors. Who can be a learner: a student of the school with a running pass
on the school's track and invited to this class
([open-questions.md](open-questions.md) has the defaults).

## Capacity

- **At most 200 learners** in a class (owner, 2026-12-18). Hosts, co-hosts
  and support do not count. A school may set a lower cap per class.
- The 201st learner sees "This class is full" and a button to try again;
  someone leaving frees a seat.
- A school may run more than one class at once (two branches, two
  instructors). They share the school's weekly hours
  ([economics.md](economics.md)).
- At most 3 co-hosts and 2 support staff per class.
- At most 6 people may have their mic open at once (host and co-hosts
  included). The Durable Object refuses a 7th **speak** until one is muted.

## The host's screen

On a computer (860 px wide and 560 px high, or more, so a small laptop
window too: `apps/live/app/lib/class/game-frame.ts`; hosting needs a
keyboard and mouse,
[proposed](open-questions.md)) the instructor's screen is laid out as a
strategy game's (owner, 2026-12-19: "emulate the ui/ux of strategy games";
genre conventions only, never one game's look). It is drawn in the dark
theme on `bg-game`, so the board is the only bright thing on the screen
(`apps/live/app/components/class/hud/`):

The frame follows the blueprint in [game-ui.md](game-ui.md): what we
studied in strategy, builder and game-master screens, and the rules we
took from them.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ● Live 23:41 Title  👥 148 ✋ 4 │ 🚗 X is driving ▮▮▮ 1:12 │ keys · End │
├────────────────────────────────────────────────────┬─────────────────────┤
│ alerts, one line each                              │ ┌─map─┐ ┌─────────┐ │
│                                                    │ │ ▭   │ │ camera, │ │
│                 THE 3D BOARD                       │ └─────┘ │ stage   │ │
│                                                    │ + − ▦ ⛶ └─────────┘ │
│                                                    │ Build Room Chat Poll│
│ [Drag] move  [Right-drag] pan  [Wheel] zoom        │ Rules               │
├────────┬──────────────────────┬────────────────────┤ [vehicle tiles]     │
│portrait│ Name of what is      │ orders, a 5 by 3   │                     │
│        │ picked, what it does │ grid of squares    │                     │
└────────┴──────────────────────┴────────────────────┴─────────────────────┘
```

- The top bar (`top-bar.tsx`), one row 44 px high: at the left the
  class's state (Not started, Live with its clock, Ended), the title and
  counts of learners and hands up; in the middle the wheel, always in
  sight: who is driving, the turn's time left (amber in its last fifth),
  Brake while a learner drives, otherwise how many are asking (it opens
  the line) and Drive; at the right the class's own keys (mic, camera,
  pause, speed, look here, record) and Start class or End class. Under
  1280 px the keys show only their icons, each named in its tooltip.
- The map (`minimap.tsx`): the whole board small, every piece (teal when
  picked), the school car, the start's arrow, the finish and a frame where this screen is
  looking (`looking` in the store). A click or a drag moves the view.
- Under the map, its camera keys (`MapView`): closer, further, the whole
  board and the roundabout.
- The sidebar runs the full height and its tabs open on Build
  (`build-panel.tsx`), itself three tabs: Exercise first (what the drive
  is for, the start, the finish and saved exercises, [exercises.md](exercises.md)),
  then Vehicles and On the road. Each piece is a
  picture tile with its name on a band below; its real length is in its
  tooltip. A tile goes down by dragging it onto a road (owner,
  2026-12-19: "adding a car etc should be drag and drop"): over the board
  the piece shows where it would land on its footprint, green where it can
  go, red on the grass, a strip down the middle or something already there,
  with a chip beside it saying why ("Roads only", "Something's there",
  "Not a bay", "Cars only");
  letting go there puts nothing down. A click on a tile only says to drag
  it. The drag context wraps the whole screen (`board/board-drag.tsx`), so
  the sidebar and the board share it.
- Vehicles keep the car park's rules (owner, 2026-12-19: "lorries not
  allowed on the other parking, cars then get positioned inside the
  bay"; `parkingFault` in `packages/live-protocol/src/footprint.ts`, the
  bays from `parkingBays()` in `packages/board-core/src/full-board.ts`).
  A vehicle dropped in a painted bay parks squarely in it, nose in, or in
  the nearest free bay of its row when that one is taken. An angle bay
  takes cars only, never a van or a lorry (`isBig`): those park in the
  two flush boxes on the two-way road. On the bay rows a vehicle stands
  in a bay or not at all: never on the bare corners at the ends of a row
  or across the lines, and a car in the aisle stays in the aisle. Cones,
  triangles and people may go anywhere on the tarmac. The class refuses
  the same (`not_a_bay`, `too_big`), whoever sends it.
- The Room tab holds the people: three choices at its top (the wheel's
  line, hands, everyone), each with its count; the tab opens on the line
  when someone is asking, else on hands.
- Alerts (`board-toasts.tsx`, `lib/class/notify.ts`): while the frame is
  up, every toast of the class is one short line at the board's top-left
  with a coloured edge (teal news, green done, red refused), four at most,
  gone after five seconds.
- Key hints (`key-hints.tsx`) along the board's bottom-left say what the
  mouse and keys do now: driving, dragging, with something picked, with a
  tool in hand, or idle.
- The console under the board only (`command-console.tsx`): a portrait
  of what is picked (or of the tool in hand), its name and what it is
  doing, then its orders as keys from `lib/class/commands.ts` in a fixed
  5 by 3 grid with empty sockets, so a key never moves: turning and the
  tools top-left, Undo or Let go bottom-left, Take off or Clear
  bottom-right (`ORDER_SLOTS`). Each key has its key letter and one
  tooltip: name, key, what it does and, when greyed, why. The same list
  drives the keyboard (`use-board-keys.ts`), so a key on screen and on
  the keyboard never disagree.
- The board reads at a glance (owner, 2026-12-21: "the board is huge
  and the cars are small", "they should be hd"): it opens on the
  roundabout 72 m across (`ROUNDABOUT`), so a car is about 45 px long,
  with the map for the rest; every computer that gets the game frame
  draws the sharp picture (`lib/class/tier.ts`: shadows, the cars' full
  finish, at least 1.5 times the screen's pixels); and while a piece from
  Build is held over the board the camera leans in toward it, to 78% of
  what it showed and never nearer than 40 m across (`PLACE_ZOOM` in
  `class-board.tsx`), staying there after the drop.
- A piece under the mouse glows faintly on the road and shows its name
  above it; a picked one glows strongly, with its outline and corner
  brackets (`Glow`, `NameTag` in `board/table-3d.tsx`).
- Selecting as in a strategy game: a drag on empty board draws a box and
  picks every piece inside it; a right-click sends what is picked there
  (pieces keep their places round each other and face the lane; the
  school car parks; the finish moves), marked by teal rings. Picked pieces
  carry teal corner brackets. A piece put down lands with a small pop and
  every action has a quiet sound (`lib/class/sfx.ts`). Two fingers on a
  trackpad pan; a wheel or a pinch zooms.

On a tablet or a phone the host keeps the earlier layout: the tool dock,
the bar over a picked piece, and the room in a sheet.

Every control is a shadcn component in the house look (`docs/ui.md`), with
the house icons.

## The learner's screen

On a phone, portrait (the common case):

```
┌───────────────────────┐
│ LIVE · Mr Kamau  ⚙    │
│ ┌─────┐               │
│ │ cam │   THE BOARD   │
│ └─────┘  (follows the │
│           instructor) │
│                       │
│                       │
├───────────────────────┤
│ ✋  🚗 Ask to drive   │
│ 💬  😀  🔇 speaker on │
└───────────────────────┘
```

- The board fills the screen. The instructor's video is a small box that can be
  moved, made bigger (which pulls a better video layer) or hidden ("Data
  saver": no video at all).
- Camera modes: **Follow the instructor** (default), **Follow the car**
  (chase camera), **Free** (pinch, drag). "Look here" from the host moves
  everyone back to the host's view for a moment, whatever their mode.
- When driving: the drive stick (`app/components/board/table/drive-stick.tsx`)
  appears, the camera goes to the driver's seat view the board course uses, and
  the turn's time left shows at the top.
- Landscape gives the board the whole screen with the video in a corner.

On a computer (the same cut-off, `game-frame.ts`) the learner gets the
same game frame as the instructor (`hud/learner-hud.tsx`): a top bar with
the class's state, the wheel, their microphone once allowed, the sound,
saving data and Leave; the board with its alerts and key hints; the map
with its camera keys, the instructor's video and the chat in the
sidebar; the console under the board. Its portrait and words say
where the learner stands (waiting, watching, next or in line, driving)
and, with a piece picked, what it is and its real length. Its orders are
only the tools the instructor allows (none for a learner who may only
look; then a drag only looks round, never draws a box). Its keys
(`hud/learner-keys.tsx`), a 3 by 2 grid: hand, ask to drive (the place
in line, driving) and a signal; then the three views (the instructor's,
the car, their own).

## The instructor's tools

### As built (2026-12-19)

On the main site's 3D table (`apps/live/app/components/class/tool-dock.tsx`,
`board/class-board.tsx`, `board/table-3d.tsx`, drawn with
`@workspace/board-3d`'s `BoardStage`), checked by the class
(`packages/live-protocol/src/serve.ts`) and tested in its `serve.test.ts`:

| Tool               | What it does                                                                                                           | Key            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- | -------------- |
| Move               | Pan and zoom (drag, pinch, the wheel); drag a piece or a label; tap a piece to pick it                                 | V              |
| Pen, arrow, circle | Five colours, three sizes; a circle is dragged out from its middle                                                     | P, R, O        |
| Pointer            | Hold for a laser with a trail, tap to ping; staff, or a learner given draw ([live-together.md](live-together.md))      | L              |
| Label              | Short words (40 letters, no links) on the board, dragged to move                                                       | T              |
| Put down (drag)    | Car (five colours), upside-down car, broken-down car, warning triangle, cone, pedestrian; the start and finish (staff) |                |
| The picked piece   | Turn, turn a car upside down or back, break it down (hazards) or mend it, paint it, lock it (staff), take it off       | [ ] Delete Esc |
| Rubber             | Takes off what is under the finger that this person may take off                                                       | E              |
| Undo               | Takes back the last thing this person put down that is still there                                                     | Ctrl Z         |
| Clear              | Mine; everyone else's drawings; all drawings; all labels; all pieces, locked too (asks first); everything (asks first) |                |

The board is the same 3D table, room and cars as the main site. The class
car and every car in the school's colour wear the class's school livery
(its paint, roof board and the brass plate on the table), read from
`board_schools()` (`apps/live/app/lib/class/school.ts`); a sample class
wears the first school with one. The camera looks down at the table on a
tilt with north up; ink and labels lie on the board. Anything in the
put-down menu is dragged straight onto the table (`@dnd-kit/core`;
`board/piece-icon.tsx`): while it is over the board the piece itself
shows where it will land, facing the way of the lane, and the menu fades
out of the way. Dragging is the only way on (owner, 2026-12-19: "it MUST
be drag and drop"): there is no put-down tool, and a click or tap on a
tile only says to drag it (`lib/class/drag-hint.ts`). The start and the
finish are moved by dragging them too. A broken-down car flashes its
hazards.

The design pass (2026-12-19), after a review of every screen:

- The instructor sees the room: their own camera (or initials) and the
  learners who are driving, talking or have a hand up, the rest counted
  (`host/stage-strip.tsx`), beside the board on a computer and under it on
  a phone. A hand up, an ask to drive, or a chat message while the chat is
  not on screen comes as a toast with the one thing to do about it ("Let
  them speak", "Give the wheel", "Open chat"), with a soft chime for the
  first two (`lib/class/use-room-alerts.ts`, `lib/class/chime.ts`).
- One home per control: pausing and speed in the control bar (More on a
  phone), the start and finish (and taking the finish off) in the put-down
  menu, clearing in the tools' Clear. The room's last tab is Rules: the
  referee and the rules judged, nothing else. The tabs are one row, an icon
  over each word.
- "Start class" is a bar over the top of the board, so the board stays in
  reach while learners wait.
- Red is for Live and End class only; in-room actions are ink, chips are
  plain. The instructor and learners share one header (`class-header.tsx`),
  with Leave as a quiet button. The bar says actions (Mute, Unmute, Start
  video), not states.
- One look: three corner sizes (round for pills, `xl` for controls, `2xl`
  for surfaces), no type under 12px, every switch a `SettingRow`
  (`setting-row.tsx`) in sentence case.
- A phone held upright puts the instructor and the last chat message under
  the board (where its floor was) and fades the tool row at the side that
  scrolls.
- A class not open yet says what it covers and offers "Add to my
  calendar", an .ics with a reminder as the room opens (`lib/calendar.ts`).

Physics (2026-12-19): the driver's screen drives through the board's own
Rapier world, the main site's (`@workspace/board-3d/physics`,
`lib/class/class-physics.ts`): kerbs, the central reserve, the island and
the frame are solid, and so is every piece. A car, a broken-down car or a
cone the driven car hits is shoved as heavy as it is (a cone flies, a
lorry barely moves) and stays where it ended up on every screen; a person,
a car on its roof and a locked piece stand fast. The referee calls
"Hitting another car", "Hit a pedestrian" or "Hit an obstacle" where they
met (once a piece every 3 seconds, and only while "Other cars" is on in
the rules); kerb bumps are its small calls. The small calls (a stop on the
roundabout, at a crossing) show on the board too.

Vehicles: a car piece is one of the board's eight models (saloon,
hatchback, wagon, pickup, SUV, van, lorry, crossover), each its real size,
dragged on from Build or the put-down menu, or changed on a picked car ("Change the vehicle"). Nothing goes down on
anything else: a piece dropped or dragged where something stands slides to
the nearest room along its lane, outlined red where there is none. And
pieces go on the road only (owner, 2026-12-19): over the grass or a green
strip down the middle the piece, its corners and the ground it would take
show red, and letting go there says so and puts nothing down
(`realtime-protocol.md`, the road rule).

Picking (2026-12-19): what the move tool would take is outlined round its
own shape under the mouse, and picked, bolder, in the room's teal: the
whole car, never a ring on the road (`@workspace/board-3d/table/highlight`,
drei's `Outlines` on a car's big parts and the props). The school car is
always on the board: parked on the start while nobody drives, where the
instructor drags it to set the start, turns it (`[` `]`) or lines it up
with its lane from its bar. The finish is a chequered line two lanes long
with a flag, dragged the same way or taken off from its bar; a car that
crosses it tells every screen ("Amina made it to the finish").

The room, for the instructor: switches for what every learner may do at
once (unmute, draw, move things); "Mute everyone" (co-hosts talk on);
"Next" in the line passes the wheel straight on (the last driver's turn
and microphone end first); "One more minute" (never more than ten minutes
ahead). A learner whose connection drops hands the wheel back, lowers
their hand and leaves the line.

What a learner may do, even with the permission: take off or change only
unlocked pieces, rub out only their own ink, clear only their own drawings,
have at most 8 pieces, 5 labels and 60 strokes of their own on the board,
and change the board at most 12 times in 3 seconds. Losing a permission
puts their tool back to Move and says so.

### Pieces

A palette of pieces from the board's own models: cars from the fleet
(`app/lib/board/fleet.ts`, in the school's livery or plain), a **flipped car**
(on its roof, to block a lane), a **broken-down car** with hazards on and its
**warning triangle**, cones, and a pedestrian at a crossing. New models go
through [asset-rights.md](../asset-rights.md) first.

- Drag from the palette onto the board; it snaps to the nearest lane's centre
  and heading (`packages/board-core/src/lane-paths.ts`) unless Alt is held.
- Drag to move, two-finger or Q/E to turn, Delete to remove, L to lock.
- Vehicles keep the road's rules wherever they are put or moved (owner,
  2026-12-21): in the middle of the lane under them, facing the way that
  lane's traffic goes, so a car taken to the other side of the road turns
  round; a car slid sideways for room lands in the next lane, facing its
  traffic (`inLane` in `packages/live-protocol/src/footprint.ts`). A turn
  with [ or ] stays until the piece is moved again.
- An upside-down car blocks its lane: it stands fast when hit, and hitting
  it is a collision. Going round it (or a broken-down car, its triangle or
  cones) the driver may use the other side's lane and cross a continuous
  line, as the Highway Code allows for a stationary obstruction, from 25 m
  before it until 8 m past it (`passingObstruction`, the referee's
  `passing`); something in the lane coming the other way is not theirs to
  pass.
- A placed car can be "parked" (still) or "traffic" (drives its lane at the
  board's traffic speed, using the lesson scenes' brains in `app/lib/lesson/sim/`).
- A **queue builder**: click a lane, choose 1 to 6 cars, and they line up
  waiting at the give-way line.

### Start, end and the route

- **Start**: drag the start arrow onto a lane; the driven car is placed there
  for the next drive.
- **End**: drop the finish flag. A drive that reaches it ends with the
  referee's summary.
- **Show the route**: the lanes' route from start to end is drawn
  (`packages/board-core/src/ways.ts`); the host can drag it through a different exit.
- **Tasks from the course**: any level of the board course
  (`app/lib/board/curriculum.ts`) loads as a start, end and pieces, so a class
  can practise exactly what learners practise alone.

### Drawing

- **Ink**: pen in five colours and three widths, drawn on the table's surface
  (so it stays put when cameras move), smoothed with `perfect-freehand`. Undo,
  erase one stroke, clear mine, clear all.
- **Arrows**: a drawn line ending in an arrowhead, for "this car goes here".
- **Labels**: short text on the board ("Give way", "Lane 2").
- **Pointer**: the Pointer tool (L); held, a red laser with a short trail
  everyone sees; a quick tap drops a ping, a ring that pulses where
  everyone looks. Outside the tool the instructor's cursor is shared
  anyway, with their name and, after `/`, a short line beside it
  ([live-together.md](live-together.md)).

### Driving and the referee

- The host drives with the keyboard (`app/components/board/table/keys.tsx`)
  or the stick.
- **Referee on**: faults are called for the class ("Failed to give way") with
  the existing names (`packages/board-core/src/fault-names.ts`), and the drive ends with
  its score.
- **The rules switch** (owner, 2026-12-19; built): the host's Rules tab turns
  the board's rules on or off, all at once or a group at a time (lanes and
  lines, keep left, stop lines, kerbs, no standing, other cars;
  `packages/board-core/src/rules.ts`, the same groups the main site's free
  drive offers). Off, the driver can show a mistake without the drive
  ending; everyone's board says which rules are off. A task's own ending
  (the box, the route) is never switched off. With the class's Durable
  Object the switch is room state the host sends and every board follows.
- **Pause** freezes the world; **½×** and **¼×** slow it, so a tricky moment
  can be talked through.

### Instant replay

"Watch that again" replays the last 5 to 30 seconds on every phone with the
broadcast cameras, from each phone's own buffer
([realtime-protocol.md](realtime-protocol.md#instant-replay)). The host can
pause the replay and draw on it.

### Look here and follow

- **Look here**: click a spot or a piece; every camera flies there for a
  moment (`flyTo` in `app/lib/board/stage.ts`).
- **Follow me**: learners on "Follow the instructor" see what the host's
  camera sees, smoothed, inside a frame in the host's colour ("Following
  Mr Otieno"); a drag leaves it and `F` returns.
- **Present**: holds every learner on the presenter's view until they stop
  ([live-together.md](live-together.md)).
- **The class's view**: the angle (from above, angled, low), the board
  turned to any approach, riding behind the car, and named views to go
  back to; learners following see it at once
  ([live-together.md](live-together.md), The instructor's view).

### Polls

| Kind              | The question                               | Learners answer by                | The host sees                                 |
| ----------------- | ------------------------------------------ | --------------------------------- | --------------------------------------------- |
| **Tap a car**     | "Who goes first?"                          | Tapping a car on their board      | A count on each car, and who chose what       |
| **Tap a lane**    | "Which lane for the third exit?"           | Tapping a lane                    | A heat on the lanes                           |
| **Draw the path** | "Show me your path through the roundabout" | Drawing a line on their own board | Every path at once, faint, then the right one |
| **Choice**        | Any question with 2 to 4 answers           | A button                          | The bars                                      |
| **Yes or no**     | "Is this car allowed to park here?"        | A button                          | The bars                                      |

The host starts, closes and reveals. Learners see their own answer and, after
the reveal, how the class answered (never who). Answers are saved with the
attendance ([data-model.md](data-model.md)).

### Scenes

- **Save scene**: the board as it is, named ("Roundabout queue, wet day").
  Saved per school, usable by every host of the school.
- **Load scene** replaces the board (not the world settings).
- A scene can be loaded before learners are let in, so the class starts ready.
- DriveRush ships a starter set of scenes for the common lessons.

### Running the room

- **Mute** one person or everyone. Muting asks their app to stop the mic and
  stops pulling it at once, so it works even on a misbehaving phone.
- **Give speak**: a learner's mic opens for them to use ("Unmute" lights up on
  their screen; it never opens by itself).
- **Remove**: they leave; **ban**: they cannot rejoin this class.
- **Chat**: on, off, host-only, or slow mode (one message per 10 seconds per
  learner). Messages over 300 characters are refused; links show as text.
- **Hands**: raised hands list in order; lowering is the learner's or the
  host's.
- **Co-hosts**: add from the school's staff in the class; hand over the host
  role.
- **Recording**: on or off (the class's setting from scheduling; the host can
  stop it). Everyone sees a red "Recording" when it is on.

## The learner's tools

- **Raise hand**, **signal** (five teaching signals: Got it, Not sure,
  Slower, Again, Nice), **chat**.
- **Ask to drive**: joins the queue; the button shows the place in the queue.
- **Drive** when given control; **I'm done** to hand back.
- **Answer polls**.
- **Speaker**: phone speaker or earpiece, volume.
- **Save data**: no video; board and audio only. On by default on a phone
  (a touch screen under 768 wide), off on a computer.
- **Leave**, and come back with the same link while the class runs.

## Names and privacy

- Hosts, co-hosts and support see each learner's name as the school sees it
  (`private.can_see_learner`: the learner's current school always sees who
  they are).
- Learners see each other the way they see anyone on DriveRush
  ([accounts.md](../accounts.md)): `@username`, or a lock and a masked name for
  a private profile. Chat and the driver's name use the same rule.
- Learners do not see the list of everyone in the class, only a count, the
  hands raised and the driver.
- No learner camera (proposed), so no learner's face is ever sent.

## Starting and ending

- **Before the start time**, hosts may open the class to set up. Learners who
  arrive wait in the waiting room, watching the board as the host builds it,
  with "The class starts soon".
- **Start**: the host presses Start (not before 30 minutes ahead of the
  scheduled time). The class goes live; the minutes start counting.
- **Running over**: the class may run up to 30 minutes past its planned end;
  the host sees a countdown.
- **The school's hours running out**: the host sees a warning at 15 minutes
  left. A class is never cut off: it finishes, and any overrun comes off the
  next week ([economics.md](economics.md#rules-around-the-formula)).
- **End**: the host ends it for everyone. Learners see a summary and a link to
  the recording when it is ready.
- **Nobody ends it**: a class with no host or co-host connected for 15 minutes
  ends by itself; one that runs 30 minutes past its planned end ends by itself
  with a 5-minute warning.

## Edge cases

### Joining

| Case                                                                             | What happens                                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Not signed in                                                                    | Sent to driverush.ke's sign-in with `next` back to the class                                |
| Signed in, not onboarded                                                         | Sent to `/welcome` first, as on the main site                                               |
| A learner whose pass has ended                                                   | "Your pass with this school has ended" and the button to renew (driverush.ke's `/pass`)     |
| A learner of the school not invited to this class                                | "This class is for another group": the school's other classes they are invited to           |
| Not a student of the school at all                                               | "This class is for students of (school)": nothing about the class                           |
| A learner with a pass on the school's track who chose their own track in the app | Joining does not change their chosen track; the class does not touch their progress         |
| The class has not started                                                        | The waiting room                                                                            |
| The class ended                                                                  | "This class has ended" and the recording if there is one                                    |
| The class was cancelled                                                          | "This class was cancelled" and the school's next class                                      |
| The class is full                                                                | "This class is full", try again                                                             |
| Banned from this class                                                           | "You can't rejoin this class"                                                               |
| The same person in a second tab or phone                                         | The newer one wins; the older shows "You joined from another device"                        |
| A staff member who is also a learner elsewhere                                   | Their role comes from this class's school only                                              |
| A link shared to someone outside the school                                      | They are refused like anyone not a student; the link carries no secret                      |
| The school's live deal ended or was turned off                                   | No new classes can start; one already running finishes                                      |
| The school is out of hours this week                                             | Hosts cannot start a class; they see when the hours come back (Monday) and the overrun rule |
| An old app version                                                               | The class answers `update`; the app reloads                                                 |

### During the class

| Case                                             | What happens                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| A learner's phone drops off the network          | `partysocket` reconnects; on return they get the ops they missed, or a snapshot                         |
| A learner locks their phone or switches app      | iPhones pause the page; on return the app rejoins quietly and asks for a fresh snapshot                 |
| The host's laptop drops                          | "Instructor reconnecting" for everyone; the board stays; the world pauses; a co-host gets "Take over"   |
| The host does not come back                      | After 15 minutes with no host or co-host, the class ends by itself                                      |
| The driver drops or goes quiet for 2 s           | Control returns to the host; the car is held where it was                                               |
| The driver leaves during their turn              | The same                                                                                                |
| Two hosts drag the same piece                    | The later op wins; both see the same end                                                                |
| A piece is placed on the driven car              | Refused: pieces cannot be placed inside a moving car's footprint                                        |
| The host loads a scene while a learner drives    | Control returns to the host first, then the scene loads                                                 |
| The host ends the class during a learner's turn  | The turn ends, then the class                                                                           |
| A learner spams chat or reactions                | Slow mode and the per-second limit apply; past them the Durable Object drops the message and tells them |
| Someone sends a malformed or forbidden op        | Refused (`op.refused`); five refusals in a minute closes their socket                                   |
| A learner's data channel will not open           | The Durable Object relays poses to them over the WebSocket at 10 a second                               |
| A learner's network is too weak for video        | Video steps down, then off; audio and the board stay ([media.md](media.md#weak-networks))               |
| The learner's phone is too slow for the board    | The board's quality tier drops (`app/lib/board/quality.ts`); traffic cars draw simpler                  |
| Audio will not play (the phone blocked it)       | A "Tap to hear the class" bar until they tap                                                            |
| The host's camera or mic is taken by another app | The green room or the toolbar says which and offers the other devices                                   |
| The host unplugs a headset                       | The app switches to the default device and says so                                                      |
| A co-host's and the host's mics echo in one room | The app warns "Two mics in one room?" when both pick up the same sound (both are muted except one)      |
| Someone records the screen on their phone        | We cannot stop it; the class's rules say recordings are the school's (in the help guide)                |
| The recording upload fails mid-class             | Chunks retry; a chunk that cannot upload stays on the host's laptop and goes up when back online        |

### Money and hours

| Case                                     | What happens                                                                                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A learner's pass ends during a class     | They stay until the class ends; they cannot join the next                                                            |
| A school opts out with classes scheduled | Scheduled classes are cancelled with an email to the invited learners; hours already paid run until their passes end |
| The school's hours run out mid-class     | The class finishes; the overrun comes off next week                                                                  |
| A refund of a learner's pass             | Their part of the allowance goes; minutes already used stay used                                                     |
| Free passes (testers, free time)         | Those learners may join; they add no hours ([economics.md](economics.md))                                            |

### Scheduling

| Case                                          | What happens                                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| An instructor double-booked                   | The form refuses two classes overlapping for one host                                         |
| A class scheduled beyond this week's hours    | Allowed, with a warning; it cannot start unless the hours are there by then                   |
| A class moved to another time                 | Invited learners get an email with the new time                                               |
| A branch closes with classes scheduled for it | The classes stay; their audience becomes the school's other students only if the host chooses |
| Time zones                                    | Everything is Nairobi time (East Africa Time, no daylight saving), like the rest of DriveRush |
