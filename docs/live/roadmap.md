# Live classes: the roadmap

The order of work, from the spike to a finished classroom. Each phase says what
it delivers and how we know it is done. Nothing in a phase starts before the
one before it is done, except where it says it can run alongside. Where we
are and the next steps, checked off: [status.md](status.md).

| Phase | What                                                                   | Can run alongside       |
| ----- | ---------------------------------------------------------------------- | ----------------------- |
| 0     | [The spike](#the-spike)                                                |                         |
| 1     | [The monorepo move](#phase-1-the-monorepo-move)                        | Phase 2's database work |
| 2     | [The live deal and the hours](#phase-2-the-live-deal-and-the-hours)    | Phase 1                 |
| 3     | [The first classroom](#phase-3-the-first-classroom)                    |                         |
| 4     | [Teaching tools](#phase-4-teaching-tools)                              |                         |
| 5     | [Recording, replay and reports](#phase-5-recording-replay-and-reports) | Phase 4                 |
| 6     | [Polish and launch](#phase-6-polish-and-launch)                        |                         |

## The spike

**Two to three days. A throwaway: none of its code is kept.** It answers the
questions that would change the plan, on real Kenyan networks, before we build
anything. If it fails, we fall back to LiveKit Cloud (the plan's other parts do
not change) and redo the costs in [economics.md](economics.md).

What it builds: a Worker with one Durable Object, `partytracks` on a test
Cloudflare Realtime app, a page that is either "host" (camera, mic, a box it
moves around 20 times a second) or "viewer" (the host's video, audio, the box),
and the load tester ([testing.md](testing.md#the-load-test)).

| #   | Question                                               | How                                                                                                        | Pass mark                                                                   |
| --- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| S1  | Does a host reach 200 viewers?                         | One host, 200 simulated viewers pulling video (layer `q`), audio and the data channel, for 30 minutes      | 98% of viewers join within 10 s; none dropped for more than 10 s            |
| S2  | How fast do poses arrive?                              | The host stamps each frame; real phones report the delay                                                   | 95% of frames within 250 ms of being sent, from Kenya                       |
| S3  | Which Cloudflare data centre do Kenyan networks reach? | `/cdn-cgi/trace` on the Worker from Safaricom 4G, Safaricom 3G, Airtel, Safaricom Home fibre, Zuku         | Note `colo=` for each. NBO or MBA is ideal; anything else, measure S2 there |
| S4  | How much data does a learner use?                      | `getStats` bytes received per hour, on video and on data saver                                             | Measured; sets c ([economics.md](economics.md#measuring-c))                 |
| S5  | Does a cheap phone cope?                               | The real board at the low tier plus the host's video on the phones in [testing.md](testing.md#real-phones) | At least 24 frames a second, no overheating in 30 minutes                   |
| S6  | Does the Durable Object cope?                          | 200 WebSockets, an op every second fanned out to all                                                       | 95% of ops delivered to all within 150 ms of the object                     |
| S7  | Do iPhones work?                                       | Safari on an iPhone SE: join, hear, see, background and return                                             | Joins; audio after one tap; rejoins after coming back                       |
| S8  | Does blur work on a host's laptop?                     | MediaPipe blur on a mid-range Windows laptop and a MacBook (Safari and Chrome)                             | 30 frames a second at 640×360 with blur on                                  |

**Done when:** a short report in this folder (`spike.md`) with every number,
the decision Cloudflare or LiveKit, and c set from S4.

## Phase 1: the monorepo move

[monorepo.md](monorepo.md) has the steps. Changes nothing for users.

Started before the spike, on 2026-12-18: the workspace, `apps/web` on Netlify,
`packages/ui` and the live hello world are done and deployed; the other
packages, the board and the cookie wait until the classroom needs them
([status.md](status.md)).

**Done when:**

- driverush.ke is built from `apps/web` on Netlify and every page, header and
  redirect is as before (compared page by page against the old deploy).
- packages/board, `ui`, `database`, `schemas` and `env` are used by the web
  app; the board course, lessons and `/tools/shots` work.
- `npm run check`, `npm run prepush` and `npm run e2e:all` pass.
- The docs' paths are updated and `npm run docs:check` covers `apps/` and
  `packages/`.

## Phase 2: the live deal and the hours

The database and the main app's side, before any classroom.
[data-model.md](data-model.md) and [economics.md](economics.md).

- `live_settings`, the `school_deals` and `payments` columns, the ledger
  account, `private.live_cut_kes`, `private.live_allowance`, the checkout and
  `settle_payment` changes, `private.paystack_expected`.
- The console: "Live classes" on a school's Payments tab (set the live
  percentage when changing the deal), `/console/live` for the su (settings,
  usage, measured cost).
- The agreement and DealNotice's live section; the help guide (no percentages).
- The school dashboard: "Live classes" tab with the hours this week (empty of
  classes until phase 3).

**Done when:** a school can be opted in and out; a pass bought after opting in
carries the live part to Paystack (on the stand-in Paystack locally and its
tests); the dashboard shows the right hours for the demo schools; the parity
tests pass; the pen test covers the new functions.

## Phase 3: the first classroom

The smallest class worth teaching in.

- `apps/live`: sign-in through the shared cookie, "My classes", the green
  room, the waiting room, the class.
- The Worker: `/api/join` and tickets, the SFU proxy with its checks, the
  class's Durable Object with the roster, roles, permissions, the board state,
  ops, control and minutes.
- Scheduling on the school dashboard (single classes; series in phase 4),
  invites, reminders and their emails.
- Media: the host's camera with simulcast, mic, learners' mics on **speak**,
  the quality ladder, data saver.
- The board: pieces (car, flipped car, broken-down car with triangle, cone),
  start and finish, the host driving, the pointer.
- Control: ask, give, the brake, time limit, quiet driver, mic with the wheel.
- Running the room: mute, remove, hands, chat with slow mode.
- Attendance written; minutes off the weekly hours; "never cut off" and the
  overrun.

**Done when:** a host and five real phones on Safaricom run a 45-minute class
with three handovers; the load test passes S1 and S6 with the real app; the
end-to-end journeys in [testing.md](testing.md) pass; attendance and hours are
right on the dashboard.

## Phase 4: teaching tools

- Ink, arrows, labels; traffic cars; the queue builder; show the route;
  course tasks as starts.
- Instant replay; pause and slow motion; "Look here" and "Follow me"; camera
  modes for learners.
- Polls (all five kinds) and their answers saved.
- Scenes: save, load, the starter set.
- The referee calls for the class.
- Repeating classes (series); co-hosts named in advance and handing over the
  host role.
- Background blur and backgrounds; strong noise cancellation; screen sharing.

**Done when:** each tool has its journey in the end-to-end tests, and a school
we work with has taught a real lesson with them and told us what is missing.

## Phase 5: recording, replay and reports

- Audio recording on the host's laptop, chunks to R2, the co-host's takeover.
- The events file from the Durable Object; `/c/:classId/replay` with chapters
  and speed.
- The daily clean-up; retention.
- Attendance reports on the dashboard and as CSV; the learner's own attendance.

**Done when:** a recorded class replays in step (audio and board within 100 ms
over an hour); a deleted recording is gone from R2; reports match the
attendance rows.

## Phase 6: polish and launch

- Floating controls (Picture-in-Picture), signal bars, class health for the
  host, "Two mics in one room?", every message in [classroom.md](classroom.md)'s
  edge cases written and tested.
- Starter scenes for the common lessons; the help guides for schools.
- PostHog events ([operations.md](operations.md#watching)).
- A launch with two or three schools first, then everyone who opts in.

**Done when:** the first schools have run four weeks of classes, the measured c
is within the planning c, and nothing in the support inbox is a bug.

## Later

- Live captions (Cloudflare's WebSocket adapter and Workers AI).
- Recording on the server instead of the host's laptop.
- DriveRush's own national classes ([open-questions.md](open-questions.md)).
- Schools buying passes in bulk for their students.
- Breakout groups, if schools ask.
