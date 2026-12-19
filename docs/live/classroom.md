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
| "Look here", "Follow me"                   | yes  | yes     | no                                 | no                        |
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

On a laptop (hosting needs a keyboard and mouse,
[proposed](open-questions.md)):

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Roundabouts and lane choice · LIVE 23:41 · 148 learners · 2.5 h left     │
├──────────────────────────────────────────────────────┬───────────────────┤
│                                                      │ People | Chat |   │
│                                                      │ Hands (4) | Queue │
│                 THE 3D BOARD                         │                   │
│                                                      │  ✋ Wanjiru K.     │
│   pieces palette ▸  car · flipped · broken-down ·    │  ✋ Otieno M.      │
│                     cone · pedestrian · triangle      │  🚗 Achieng (asks) │
│                                                      │  ...              │
│  ┌──────────┐                                        │                   │
│  │ your cam │                                        │                   │
│  └──────────┘                                        │                   │
├──────────────────────────────────────────────────────┴───────────────────┤
│ 🎤 📷 ✨blur  🖥 share │ ✏ draw 🔦 pointer 🏁 start/end │ ▶ drive  🛑 BRAKE │
│ ⏸ pause ½× │ 👁 look here │ 📊 poll ↺ replay │ ⏺ rec │ ⚙ │ End class     │
└──────────────────────────────────────────────────────────────────────────┘
```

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

## The instructor's tools

### Pieces

A palette of pieces from the board's own models: cars from the fleet
(`app/lib/board/fleet.ts`, in the school's livery or plain), a **flipped car**
(on its roof, to block a lane), a **broken-down car** with hazards on and its
**warning triangle**, cones, and a pedestrian at a crossing. New models go
through [asset-rights.md](../asset-rights.md) first.

- Drag from the palette onto the board; it snaps to the nearest lane's centre
  and heading (`packages/board-core/src/lane-paths.ts`) unless Alt is held.
- Drag to move, two-finger or Q/E to turn, Delete to remove, L to lock.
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
- **Pointer**: hold P or the pointer button; a red dot everyone sees, gone when
  let go.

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
  camera sees, smoothed.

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

- **Raise hand**, **react** (a fixed set of six), **chat**.
- **Ask to drive**: joins the queue; the button shows the place in the queue.
- **Drive** when given control; **I'm done** to hand back.
- **Answer polls**.
- **Speaker**: phone speaker or earpiece, volume.
- **Data saver**: no video; board and audio only.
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
