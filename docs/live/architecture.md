# Live classes: architecture

How live classes are put together: the parts, where each runs, what each owns,
and how they talk. The messages themselves are in
[realtime-protocol.md](realtime-protocol.md); camera and mic in
[media.md](media.md); the tables in [data-model.md](data-model.md).

## The parts

```
                    ┌──────────────────────────────── Cloudflare ────────────────────────────────┐
                    │                                                                            │
 Host's laptop      │   Worker (live.driverush.ke)                                               │
 ┌──────────────┐   │   ┌───────────────────────────┐        ┌──────────────────────────────┐   │
 │ live app     │──HTTPS─▶ static files (the app)   │        │ Durable Object "ClassRoom"   │   │
 │ (React, R3F) │   │   │ POST /api/join  ──────────┼──────▶ │ one per class                │   │
 │              │◀═WSS═══▶ /parties/class-room/:id ─┼──────▶ │  roster, roles, permissions  │   │
 │              │   │   │ /partytracks/* (SFU proxy)│        │  board state + op log        │   │
 │              │   │   └─────────────┬─────────────┘        │  control (who drives)        │   │
 │  camera, mic,│   │                 │ app token            │  chat, hands, polls          │   │
 │  pose data   │◀══WebRTC══▶ ┌───────▼───────────────┐      │  minutes counted             │   │
 └──────────────┘   │         │ Realtime SFU          │      └──────────────┬───────────────┘   │
                    │         │ (nearest data centre) │                     │                   │
 Learner's phone    │         └───────▲───────────────┘                     │                   │
 ┌──────────────┐   │                 │                                     │                   │
 │ live app     │◀══WebRTC════════════┘ host video/audio, poses             │                   │
 │              │◀═WSS══ class-room (board ops, chat, control)              │                   │
 └──────────────┘   └─────────────────────────────────────────────────────┼───────────────────┘
                                                                          │ HTTPS (secret key)
                                                       ┌──────────────────▼─────────────────┐
  driverush.ke (Netlify, unchanged)                    │ Supabase (eu-west-1, unchanged)    │
  school dashboard: schedule, attendance,  ──────────▶ │ live_classes, attendance, deals,   │
  hours, opt in                                        │ allowance, emails, audit, storage │
                                                       └────────────────────────────────────┘
```

| Part                       | Runs on                                      | Owns                                                                                                        |
| -------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| The live app               | The browser (host's laptop, learner's phone) | The screens, the 3D board, physics while driving, camera and mic, blur, recording the audio                 |
| The Worker                 | Cloudflare Workers, live.driverush.ke        | Serving the app's files, `/api/join` (tickets), routing WebSockets to the class, the SFU proxy              |
| The class's Durable Object | Cloudflare, one per class                    | Who is in, roles, permissions, the board's state and history, control, chat, polls, minutes, tracks to pull |
| Cloudflare Realtime SFU    | Cloudflare's network                         | Moving audio, video and data channels between browsers                                                      |
| Supabase                   | eu-west-1, the existing project              | Classes, invites, attendance, deals, the weekly allowance, scenes, recordings, emails, audit                |
| driverush.ke               | Netlify, the existing app                    | Scheduling, opting in, attendance reports, the hours left, staff's console                                  |

## Why Cloudflare

Decided by the owner on 2026-12-18 after weighing LiveKit Cloud and Supabase
Realtime.

- **Supabase Realtime cannot carry a class.** Its quotas are per project: 200
  connections at once and 100 messages a second on Free, 500 and 500 on Pro.
  One full class would take every connection on Free, and one car sent 20 times
  a second to 200 learners is 4,000 messages a second. Supabase also has no
  audio or video. It keeps the bookkeeping; it never sits in the class.
- **Cloudflare charges for data only**: $0.05 a GB after 1,000 GB free each
  month, with no charge per minute. That is about KES 1 per learner-hour with
  the instructor's video and about KES 0.13 without, against about KES 6 and
  KES 4 on LiveKit ([economics.md](economics.md#what-a-class-costs)).
- **Cloudflare has data centres in Nairobi and Mombasa.** Whether Kenyan
  networks actually reach them is the first thing the spike checks
  ([roadmap.md](roadmap.md#the-spike)): the deploying guide records that a
  proxy on Cloudflare's Free plan reached Kenya through Lisbon
  ([deploying.md](../deploying.md)).
- **A Durable Object is a natural home for a class**: one small server per
  class, one thread, its own storage, WebSockets that sleep when quiet. The
  board's state lives on a server, not on the host's laptop, so the board
  survives the host's Wi-Fi dropping.

What it costs us: Cloudflare's SFU is low level. Rooms, permissions,
reconnection, quality choice and recording are ours to build (LiveKit has them
ready). [packages.md](packages.md) lists what we use to keep that small, and
the spike decides it: if Cloudflare fails the spike, we fall back to LiveKit
before anything is built.

## The browser app

- **Rendered in the browser only** (owner 2026-12-18): React Router 8 in data
  mode (`createBrowserRouter`, `apps/live/app/router.tsx`) on Vite, each page a
  lazy route module with its own `loader` and `Component`. The app is static
  files; forms use the field kit's `client` side
  (`packages/ui/src/components/ui/forms/`). No server rendering: nothing in a
  class needs search engines, everyone is signed in, and the whole class runs
  in the browser anyway. Not React Router's framework SPA mode (`ssr: false`):
  Cloudflare's Vite plugin does not support it (found 2026-12-18, building the
  hello world), and the plugin is what runs the Worker and its Durable Objects
  beside the app in one dev server.
- **Three pages only**, so the app stays small:

| Address              | Page                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------- |
| `/`                  | My classes: today's and upcoming classes for this person (learner or staff), past recordings |
| `/c/:classId`        | The class: the green room, then the waiting room, then the class itself                      |
| `/c/:classId/replay` | The recording played back on the board                                                       |

- **Everything else stays on driverush.ke** (proposed,
  [open-questions.md](open-questions.md)): scheduling, the hours, attendance
  reports, opting in. Those pages need server forms, the deals and the audit
  trail, which the main app already has (`app/lib/school/action.server.ts`).
- **The board comes from packages/board**, the same code as the board course
  ([monorepo.md](monorepo.md)). The live app adds a "networked" layer on top:
  it applies board operations, draws other people's cars from received poses,
  and sends its own car's poses while it drives.
- **Heavy parts load only when needed**: MediaPipe (blur) and RNNoise only on a
  host's machine when switched on; the replay page's code only on the replay.

## The Worker

One Worker, `apps/live/worker/index.ts`, built and served with
`@cloudflare/vite-plugin`, so `vite dev` runs the app, the Worker and the
Durable Object together on one machine.

| Route                              | What it does                                                                                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static files                       | The built app, with `not_found_handling` set to the single-page app so `/c/:classId` loads the app                                                  |
| `POST /api/join`                   | Checks the Supabase sign-in (the `Authorization` header), asks Supabase whether this person may join this class and as what, and answers a ticket   |
| `GET /parties/class-room/:classId` | Upgrades to a WebSocket and hands it to that class's Durable Object (`partyserver`'s routing), after checking the ticket                            |
| `/partytracks/*`                   | The SFU proxy (`partytracks/server`): adds Cloudflare's app token, which never reaches a browser, and refuses what the class does not allow         |
| `POST /api/recording/*`            | Takes the host's audio chunks into an R2 multipart upload (the bucket `live-recordings`), and serves a recording only to people allowed to watch it |

### Joining: tickets, not tokens in the address

1. The app calls `POST /api/join` with the person's Supabase access token in
   the `Authorization` header and the class id in the body.
2. The Worker checks the token's signature against Supabase's public keys
   (`jose`), then calls the database function `live_join_check(class_id)` as
   that person (their token, so RLS and `auth.uid()` apply). It answers who
   they are in this class: host, co-host, learner or support, their display
   name, or why not (no pass, not invited, class ended, school out of hours).
3. The Worker answers a **ticket**: an HMAC-signed note of class id, user id,
   role and display name, good for 60 seconds and once.
4. The app opens the WebSocket with the ticket. The Durable Object checks the
   signature, the time and that the ticket was not used, then lets them in.

The access token never appears in an address (addresses end up in logs). The
ticket's secret is a Worker secret ([operations.md](operations.md#settings-and-secrets)).

## The class's Durable Object

`ClassRoom` in apps/live/worker/class-room.ts, a `partyserver` server, one
instance per class id. It is the authority for everything in the class except
the media itself:

- **Roster**: who is connected, as what, since when, on what device; one
  connection per person (a second tab replaces the first).
- **Permissions**: who may speak, draw, place pieces, drive; mute and remove.
- **Board state**: the current board and a numbered log of every change. It
  checks every change (zod, the board's bounds from `packages/board-core/src/full-board.ts`,
  the piece limits) before applying and sending it on.
- **Control**: who drives, each handover numbered (the **epoch**), time limits,
  taking it back when the driver goes quiet.
- **Tracks**: which SFU session and track names belong to the class, so the
  proxy can refuse anyone pulling another class's media.
- **Minutes**: every learner's connected seconds while the class is live,
  written to Supabase as attendance.
- **Storage**: its SQLite storage keeps the board, the op log and the roster,
  so a restart of the object loses nothing. At the end, the op log is uploaded
  as the recording's events file.

Durable Objects run in one data centre each (likely Europe for us). That adds
a fraction of a second to board changes, which is fine. The car's motion does
not go through it: it travels over the SFU's data channels from the nearest
data centre ([realtime-protocol.md](realtime-protocol.md#channels)).

## Cloudflare Realtime SFU

- **Sessions and tracks.** Each browser opens one SFU session. A host pushes
  their camera and mic tracks; everyone pulls the tracks the Durable Object tells
  them to. `partytracks` handles pushing, pulling, renegotiation and recovery.
- **Simulcast.** The host's camera is sent in three layers; each viewer gets
  the one that fits their screen and network ([media.md](media.md#simulcast)).
- **Data channels.** The driver publishes a data channel of poses; every
  learner subscribes. There is no limit to subscribers per publisher. They are
  one-way, which suits poses: answers from learners go to the Durable Object.
- **TURN** is included (the same free 1,000 GB), for networks that block
  direct WebRTC.

## Supabase

Unchanged in place and plan. Live classes add tables and functions
([data-model.md](data-model.md)) and follow every house rule: schema first,
RLS, grants in `supabase/schemas/_grants/`, a row in the security manifest
for each new function and table, `private.audit` for every change in a school,
emails queued with `private.queue_email`.

Who calls it:

- **The main app** (server, as the signed-in person): scheduling, opting in,
  reports, the hours left.
- **The Worker** (as the person): `live_join_check` while joining.
- **The Durable Object** (with the secret key, server to server): opening and
  closing attendance, starting and ending the class, saving the recording's
  paths. These functions are granted to `service_role` only.

## Signing in once for both sites

Both sites read the same Supabase session. Today the main app's cookies are set
for `driverush.ke`; they will be set for `.driverush.ke` so live.driverush.ke
reads them too (the main app's `@supabase/ssr` and the live app's
`createBrowserClient` with the same cookie options). The main app moves each
person's cookie to the new domain the next time they visit, so nobody is
signed out; it ships with the monorepo move
([operations.md](operations.md#the-cookie-change)).

A visitor who is not signed in is sent to `https://driverush.ke/sign-in?next=`
with the class's full address, and comes back after signing in. Onboarding
(`/welcome`) applies as on the main site.

## Where each kind of data lives

| Data                         | Lives in                                                                           | For how long                                                |
| ---------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Schedule, invites, roles     | Supabase                                                                           | Always                                                      |
| Who is in the class now      | The Durable Object (memory and storage)                                            | The class                                                   |
| The board and its op log     | The Durable Object's storage                                                       | The class, then the recording                               |
| Car poses                    | Nowhere: sent and drawn (each phone keeps the last two minutes for instant replay) | Seconds                                                     |
| Chat                         | The Durable Object; saved with the recording                                       | As the recording                                            |
| Attendance                   | Supabase                                                                           | Always                                                      |
| Recording (audio and events) | Cloudflare R2, private bucket                                                      | The retention days ([open-questions.md](open-questions.md)) |
| Saved scenes                 | Supabase                                                                           | Until deleted                                               |
| Audio and video              | Never stored by the SFU                                                            | Not kept                                                    |

## Failure, in one line each

| What fails                  | What the class sees                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| A learner's network         | They rejoin by themselves and get the board as it is now                                     |
| The host's network          | "Instructor reconnecting"; the board stays; a co-host can take over                          |
| The SFU                     | No audio or video; the board keeps working through the Durable Object, poses at a lower rate |
| The Durable Object restarts | Everyone reconnects within seconds; the board comes back from its storage                    |
| Supabase                    | Nobody new can join; the class carries on; attendance is written when Supabase is back       |

The full list is in [operations.md](operations.md#when-a-part-fails).
