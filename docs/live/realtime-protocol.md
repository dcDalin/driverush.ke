# Live classes: the realtime protocol

Every message that moves in a class, how often, how big, in what order, and
what happens when one is lost. The parts it moves between are in
[architecture.md](architecture.md). The message types and the pose format live
in one package, packages/live-protocol, shared by the app and the Durable
Object, so both sides check the same zod schemas.

## As built

`packages/live-protocol/src` (2026-12-19), plain TypeScript and zod:

- `board.ts`: the board document (`BoardState`), its ops (`OpSchema`) and
  `applyOp`, the one place an op is checked and made (on the board, not
  locked, not too many, short words with no links).
- `room.ts`: the class (`ClassState`: people and what they may do, hands,
  the wheel, chat and its mode, the poll, faults, the rules, the board, the
  host's camera, everyone's cursor, pings, the presenter, the lesson's step,
  the driven car) and every message a screen
  sends (`ClientMessageSchema`).
- `serve.ts`: what the class does with one message, as one pure function:
  who may send it, what changes, and which events go to whom (everyone,
  staff, learners, one person). Learners see a poll's counts only once it
  is shown. The Durable Object will call it; the live app's mock class
  calls it today.
- `reduce.ts`: a screen's copy of the class, kept in step by the events.
  The tests run `serve` and `reduce` side by side and check every screen
  ends where the class is.

The board's ops: `piece.add`, `piece.move`, `piece.set` (a car turned
upside down, broken down, made another vehicle or painted), `piece.remove`, `piece.lock`,
`start.set`, `finish.set`, `ink.add`, `ink.remove`, `label.add`,
`label.move`, `label.remove`, `clear` (ink, labels or pieces: everyone's,
one person's, or `by: "others"`), `world.set`, `focus.set`, `board.reset`.
Beside them, `control.extend` (more time on the wheel), `permit` with
`userId: "all"` (what every learner may do), and `leave`, what the Durable
Object runs when a socket closes.

Two changes from the plan below: the host's camera is a box of board
(centre, width, height), which each screen fits whole to its own shape, so
a phone held upright sees everything the host framed; and a `fault`
carries `serious`. The live app's store (`apps/live/app/lib/class/store.ts`,
zustand) holds the `ClassState` beside the screen's own state, and each
part of a screen reads only its own slice.

## Three kinds of data, three ways to send them

| Kind            | Examples                                                          | Must arrive?                | How often         | Sent over                                                |
| --------------- | ----------------------------------------------------------------- | --------------------------- | ----------------- | -------------------------------------------------------- |
| **Board state** | A car placed, the start moved, ink drawn, a scene loaded          | Yes, every one, in order    | When it changes   | The class's WebSocket, through the Durable Object        |
| **Motion**      | Where the driven car and the traffic are                          | No: only the newest matters | 20 a second       | An SFU data channel from the driver, lossy and unordered |
| **Short-lived** | The pointer, a stroke being drawn, the host's camera for "Follow" | No                          | 10 to 30 a second | An SFU data channel from the host, lossy                 |

Everything else (chat, raised hands, polls, reactions, control requests,
permissions) is **class talk**: reliable, low rate, through the WebSocket.

Why split it: the Durable Object puts every board change in one order, which
is what makes 200 boards agree. Motion skips it, because a pose that is a
tenth of a second old is useless, and the SFU sends it from the data centre
nearest each phone.

## Channels

| Channel                  | Direction                                    | Transport                                               | Encoding                       |
| ------------------------ | -------------------------------------------- | ------------------------------------------------------- | ------------------------------ |
| `class` WebSocket        | Everyone to and from the Durable Object      | `partysocket` to `partyserver`, reliable                | JSON, zod-checked              |
| `pose` data channel      | The driver to everyone                       | SFU data channel, `ordered: false`, `maxRetransmits: 0` | Binary (below)                 |
| `host-live` data channel | The host to everyone                         | SFU data channel, lossy, unordered                      | Binary                         |
| Fallback `pose` relay    | The driver to the Durable Object to everyone | The `class` WebSocket, 10 a second                      | Binary frames in the WebSocket |

The fallback relay is for a phone whose data channel will not open (some
networks block it) and for when the SFU is down. The Durable Object turns it on
for one learner when their client reports "no poses for 3 seconds" while others
are receiving.

## The board state

### The document

The board state is one document, owned by the Durable Object. Its shape (zod,
packages/live-protocol/src/board.ts):

```ts
type BoardState = {
  v: 1; // schema version, for saved scenes
  pieces: Piece[]; // at most 60
  start: Pose2 | null; // where the drive starts, and facing
  finish: { x: number; z: number } | null;
  route: { x: number; z: number }[] | null; // the shown route, from the lanes
  ink: Stroke[]; // at most 300 strokes
  labels: Label[]; // short text on the board, at most 30
  world: {
    paused: boolean;
    timeScale: 1 | 0.5 | 0.25;
    referee: boolean; // call faults out loud for the class
    traffic: "off" | "light" | "normal"; // the board's own moving cars
  };
  focus: Focus | null; // "Look here": a spot or a piece everyone's camera goes to
  lesson: { scene: string | null; step: number | null };
};

type Pose2 = { x: number; z: number; heading: number }; // board metres, radians
type Piece = {
  id: string; // short id, made by the Durable Object
  kind:
    "car" | "flipped-car" | "broken-down" | "triangle" | "cone" | "pedestrian";
  model: string; // a fleet id from app/lib/board/fleet.ts, or the piece's model
  livery: "school" | "plain";
  pose: Pose2;
  locked: boolean; // learners' drives can hit it but nobody can drag it
  by: string; // who placed it
};
type Stroke = {
  id: string;
  by: string;
  colour: InkColour;
  width: 1 | 2 | 3;
  points: number[];
};
type Label = { id: string; x: number; z: number; text: string };
```

Positions are the board's own metres, the same as `packages/board-core/src/full-board.ts`
(`x` east, `z` south, the roundabout's centre at the origin), so every phone
places things identically whatever its screen. Ink points are pairs of board
coordinates rounded to 5 cm, so a stroke is small and lies on the table, not on
the screen: it stays put when a learner turns their camera.

### Operations

A change is an **op**. A client sends what it wants; the Durable Object checks
it, gives it the next sequence number, applies it, saves it and sends it to
everyone (the sender included).

| Op             | Fields                                     | Who may send                     | Checks                                                                                 |
| -------------- | ------------------------------------------ | -------------------------------- | -------------------------------------------------------------------------------------- |
| `piece.add`    | kind, model, livery, pose                  | Anyone with **board** permission | Inside the board (`BOUNDS`, `FRAME_ROOM`); under 60 pieces; room for it (`in_the_way`) |
| `piece.move`   | id, pose                                   | Board permission                 | Piece exists and is not locked; inside the board; room for it                          |
| `piece.remove` | id                                         | Board permission                 | Exists                                                                                 |
| `piece.lock`   | id, locked                                 | Host, co-host                    |                                                                                        |
| `start.set`    | pose or null                               | Board permission                 | Inside the board                                                                       |
| `finish.set`   | point or null                              | Board permission                 | Inside the board                                                                       |
| `route.set`    | points or null                             | Board permission                 | At most 400 points                                                                     |
| `ink.add`      | stroke                                     | **Draw** permission              | At most 2,000 points; under 300 strokes (the oldest is dropped)                        |
| `ink.remove`   | id                                         | Its author, host, co-host        |                                                                                        |
| `ink.clear`    | (none), or `by` to clear one person's      | Host, co-host                    |                                                                                        |
| `label.add`    | x, z, text                                 | Board permission                 | 1 to 40 characters, no links                                                           |
| `label.remove` | id                                         | Board permission                 |                                                                                        |
| `world.set`    | any of paused, timeScale, referee, traffic | Host, co-host                    |                                                                                        |
| `focus.set`    | focus or null                              | Host, co-host                    |                                                                                        |
| `scene.load`   | a whole `BoardState`                       | Host, co-host                    | Valid against the schema; replaces everything but `world`                              |
| `board.reset`  | (none)                                     | Host, co-host                    | Empties pieces, start, finish, route, ink, labels                                      |

The Durable Object answers a refused op with `op.refused` (the client's op id
and a reason) and changes nothing. The sender's screen puts the piece back.

### Ordering and conflicts

- Every accepted op gets `seq`, one more than the last. A client applies ops
  strictly in `seq` order; if it sees a gap, it asks for what it missed.
- Two people moving the same piece: the later `seq` wins. Both see the same
  end result.
- **Dragging feels instant without breaking the order.** While a host drags a
  piece, their own screen moves it at once and the `host-live` channel shows the
  drag to everyone as a ghost. On drop, the client sends `piece.move`; the
  piece settles where the confirmed op puts it.
- An op touching a piece the driven car is about to hit is fine: the next
  physics step on the driver's phone sees the new piece.

### Snapshots and joining late

- The Durable Object keeps the whole board in memory and in its storage, plus
  the last 500 ops.
- A client that connects (first time or again) says the last `seq` it has. If
  the gap is within the last 500 ops, it gets those ops; otherwise it gets the
  whole board as a snapshot with its `seq`.
- A snapshot is small: a full board of 60 pieces and 300 strokes is under
  100 KB of JSON, usually a few KB.

## Motion: the pose format

The driver's phone runs the physics (`packages/board-3d/src/physics.ts`,
Rapier; in a class `apps/live/app/lib/class/class-physics.ts`, a world of
its own) and sends where every moving thing is, 20 times a second.
Everyone else only draws it.

As built (2026-12-19), before the binary frame below: the `pose` message
is JSON, the car's x, z and heading, plus `pushed`, the pieces its car
shoved this tick (at most 12, id and pose). The class keeps each shoved
piece where it is now, unless it is locked, a person or a car on its roof
(those stand fast and are never moved by a drive), and every screen eases
it there.

Two things never stand in one place (`packages/live-protocol/src/footprint.ts`):
the class refuses a `piece.add`, `piece.move` or a bigger `piece.set` onto
another piece or the driven car (`in_the_way`, a gap of 0.3 m kept). A
screen asks `freeSpot` first, so a piece dropped on another lands in the
nearest room along its lane, and a vehicle takes its model's real size (a
lorry is 6 m).

Pieces go on the road only (owner, 2026-12-19): every corner of a piece's
footprint on tarmac and off the green strips down the middle (`onRoad`, a
wheel's width of kerb allowed); a pedestrian may also wait on the verge,
within 3 m of the road. The class refuses a piece, a move, a change into
something bigger, a start or a finish (`pointOnRoad`) off the road
(`off_road`), checked before `in_the_way`. `freeSpot` slides a piece only
along the road and never onto it: a drop on the grass is refused, not
moved.

The start is where the school car parks: a `start.set` while nobody but
the host has the wheel puts the class's car on it (`afterOp`, in `serve`
and `reduce` alike), and is refused `in_the_way` where a car would not
fit. The driver's phone sends `finish.reached` once its car crosses the
finish line (`atFinish`: the middle within the line's length and 1.5 m of
it); the class checks the last pose it has and tells everyone
(`finished`, with who). What the drive is for, and the exercises the
instructor saved with their start and finish, are in
[exercises.md](exercises.md); `control.give` begins every turn at the
start.

This is the frame `app/lib/board/replay.ts` already records, sent over the
network: five numbers for a car (x, z, heading, steer, speed), plus lights.

```
Pose frame (little-endian), packages/live-protocol/src/pose.ts

offset  size  field
0       1     version            (1)
1       1     kind               (1 = poses)
2       2     epoch              control's epoch; frames of an old epoch are dropped
4       4     frame              counts up from 0 for this epoch
8       4     time               ms since the epoch began (float32)
12      1     count              cars in this frame (at most 24)
13      ...   count × car:
              2   car id         (the piece's index, 0 = the driven car)
              4   x              float32, board metres
              4   z              float32
              4   heading        float32, radians
              4   steer          float32
              4   speed          float32, m/s
              1   flags          bit 0 left indicator, 1 right, 2 brake, 3 hazard,
                                 4 reverse, 5 horn, 6 crashed, 7 off the road
```

One car is 23 bytes, so a frame with the driven car and eight traffic cars is
220 bytes, about 4.4 KB a second, about 16 MB an hour at most. A frame with
just the driven car is 36 bytes, about 2.6 MB an hour.

**Drawing it smoothly.** Each viewer keeps the frames in a small buffer and
draws 100 ms behind the newest, interpolating between the two frames around
that moment, the way the replay already plays between recorded frames. If
frames stop, it carries the car on along its last speed and heading for up to
250 ms, then holds it still. After 2 seconds with no frames, the class shows
"waiting for the driver".

**The referee runs on the driver's phone** (`packages/board-core/src/referee.ts`). A
fault goes over the `class` WebSocket as `fault` (kind, time, where), so the
Durable Object can save it and everyone sees the same call.

**Who simulates when nobody drives.** The host's app runs the world (the
board's own traffic, when on) and sends its poses. If the host is not there,
the world pauses.

## Short-lived: `host-live`

Sent by the host (or a co-host who has the board) on a lossy channel:

| Message            | Rate                       | Contents                                                                                                                                                |
| ------------------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cursor             | 15 a second while it moves | x, z on the board, laser, a line, the picked piece (`cursor`; [live-together.md](live-together.md))                                                     |
| Stroke in progress | 30 a second while drawing  | the new points of the stroke; the finished stroke is an `ink.add` op                                                                                    |
| Drag ghost         | 20 a second while dragging | piece id, pose                                                                                                                                          |
| Host camera        | 5 a second                 | the box of board seen, its angle and turn, riding behind the car or not, for learners on "Follow the instructor" ([live-together.md](live-together.md)) |

## Class talk

All on the `class` WebSocket, JSON. From a client:

| Message                      | Fields                        | Who                                  | Notes                                                        |
| ---------------------------- | ----------------------------- | ------------------------------------ | ------------------------------------------------------------ |
| `hello`                      | ticket, lastSeq, device       | Everyone                             | First message; anything else first closes the socket         |
| `op`                         | clientOpId, op                | By permission                        | See [Operations](#operations)                                |
| `chat.send`                  | text                          | Everyone, if chat is on              | 1 to 300 characters; slow mode; links shown as text          |
| `chat.delete`                | id                            | Host, co-host                        |                                                              |
| `hand.raise` / `hand.lower`  | (none)                        | Learners                             |                                                              |
| `react`                      | emoji (one of a fixed set)    | Everyone                             | At most one a second per person; shown flying up             |
| `control.ask`                | (none)                        | Learners                             | Joins the queue                                              |
| `control.cancel`             | (none)                        | Learners                             | Leaves the queue                                             |
| `control.give`               | userId, minutes               | Host, co-host                        | See [Control](#control); the car starts on the start         |
| `control.take`               | (none)                        | Host, co-host                        | The brake                                                    |
| `control.release`            | (none)                        | The driver                           | "I'm done"                                                   |
| `permit`                     | userId, speak?, draw?, board? | Host, co-host                        | Turns a learner's permissions on or off                      |
| `mute`                       | userId or "all"               | Host, co-host                        | Asks their app to stop the mic and stops pulling it          |
| `remove`                     | userId, ban?                  | Host, co-host                        | Closes their socket; with ban, they cannot rejoin this class |
| `poll.start`                 | poll                          | Host, co-host                        | See [classroom.md](classroom.md#polls)                       |
| `poll.answer`                | pollId, answer                | Learners                             | One answer, may be changed until the poll closes             |
| `poll.close` / `poll.reveal` | pollId                        | Host, co-host                        |                                                              |
| `replay.play`                | seconds (5 to 30)             | Host, co-host                        | Everyone replays the last few seconds from their own buffer  |
| `fault`                      | kind, t, x, z                 | The driver                           | A referee call                                               |
| `class.start` / `class.end`  | (none)                        | Host (end), host and co-host (start) |                                                              |
| `tracks.published`           | sessionId, tracks             | Anyone who pushes                    | So the Durable Object can tell others what to pull           |
| `stats`                      | rtt, loss, layer, fps         | Everyone, every 10 s                 | For the class's health view and the cost check               |

From the Durable Object:

| Message                                    | When                                                                                                                                                           |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `welcome`                                  | After `hello`: you (id, role, permissions), the roster, the board (ops or snapshot), control, tracks to pull, chat so far, the class's status and minutes left |
| `ops`                                      | Accepted ops, with `seq`                                                                                                                                       |
| `op.refused`                               | One of yours was refused, and why                                                                                                                              |
| `roster`                                   | Someone joined, left, changed role or permissions, raised a hand                                                                                               |
| `control`                                  | The driver changed: holder, epoch, the pose to start from, time left                                                                                           |
| `tracks`                                   | Pull these (or stop): session id and track names                                                                                                               |
| `chat`, `react`, `poll`, `fault`, `replay` | As sent on by the Durable Object                                                                                                                               |
| `status`                                   | Waiting, live, ending in N minutes, ended                                                                                                                      |
| `allowance`                                | The school's hours left, sent to hosts when it changes and at 15 minutes left                                                                                  |
| `bye`                                      | Why your socket is closing: replaced by a newer tab, removed, class ended, class full                                                                          |

## Control

Who drives is a small state machine in the Durable Object. Every change gets a
new **epoch**; pose frames carry it, so frames from the old driver are dropped
the moment control moves.

```
                 control.give(learner)
  ┌───────────┐ ──────────────────────▶ ┌──────────────────┐
  │ HOST      │                          │ LEARNER DRIVES   │
  │ (or nobody)│ ◀────────────────────── │ epoch n          │
  └───────────┘  control.take (brake)    └──────────────────┘
       ▲         control.release              │
       │         time up                      │
       │         no poses for 2 s             │
       └─────────the learner leaves───────────┘
```

1. **Handing over.** The Durable Object sets the holder, bumps the epoch and
   sends `control` with the last pose it was told about. The new driver's app
   puts the car at that pose (speed zero, so a handover never starts with a
   jolt), starts physics and publishes a `pose` channel. The old driver's app
   stops its physics and its channel.
2. **The brake.** `control.take` is the same in reverse, immediately, from any
   state. Keyboard `B`, or the big button.
3. **Time limit.** Each turn has minutes (default 3, host's choice 1 to 10).
   The driver sees the time left; at zero, control goes back to the host.
4. **A quiet driver.** No pose frames for 2 seconds: control goes back to the
   host and the car is held where it last was.
5. **The queue.** `control.ask` puts a learner in a first-come queue the host
   sees. The host gives control to anyone, not only the first.
6. **Mic with the wheel.** Giving control also gives the **speak** permission
   for the turn (the host may turn this off in the class's settings), and takes
   it away when the turn ends unless the host gave it separately.

## Instant replay

Every phone keeps the last two minutes of poses it drew in the same ring
buffer the board course uses (`createReplay` in `app/lib/board/replay.ts`).
`replay.play` with a number of seconds makes every phone play those seconds
back from its own buffer with the director's broadcast cameras
(`app/lib/board/director.ts`), then return to live. Nothing extra is sent.

## Sizes and rates, all together

For a class of 200 learners with one driver and eight traffic cars:

| Stream                     | Each learner receives          | Per hour    |
| -------------------------- | ------------------------------ | ----------- |
| Poses                      | 20 × 220 bytes a second        | about 16 MB |
| Host-live (worst case)     | about 1 KB a second while used | about 2 MB  |
| Board ops and class talk   | under 1 KB a second            | about 1 MB  |
| Audio (host, Opus 32 kbps) | 4 KB a second                  | about 14 MB |
| Host video (180p layer)    | about 19 KB a second           | about 68 MB |

So a learner uses about 20 MB an hour without video, plus 70 to 180 MB with it
depending on the layer ([media.md](media.md#simulcast)). The Durable Object
receives a few messages a second and sends each op to up to 200 sockets.

## Versioning

- `hello` carries the app's protocol version. A Durable Object that does not
  speak it answers `bye` with `update`, and the app reloads itself.
- A deploy never changes a running class's object mid-class in a way that
  breaks old clients: new fields are optional for one release.
- Saved scenes carry `v`; loading an old scene upgrades it.
