# Live classes (live.driverush.ke)

**Status: the monorepo and a hello world are built and deployed; no classroom
yet.** What exists, what was tested and what comes next:
[status.md](status.md). The other pages are the guide we build from. As each part is built, its page is rewritten in the present tense as the
guide to what exists, the way every other doc in `docs/` reads (see the house
rules in [the docs index](../README.md#house-rules)). Until then they say
"will", and every decision carries who made it and when.

Driving schools teach the Model Town Board on a physical table. Live classes
put that lesson online: an instructor runs a video call with up to 200
learners, and the real 3D table from the board course is shared live. The
instructor places cars (a flipped car to block a lane, a broken-down car, a
queue at the roundabout), sets a start and an end, draws on the board, drives,
and hands the wheel to a learner who drives while the class watches. Every
part of it is real time.

## Reading order

| You are...                               | Read, in order                                                                                                                                                                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deciding whether and how to build it     | [overview.md](overview.md), [economics.md](economics.md), [open-questions.md](open-questions.md)                                                                                                                                   |
| Building the classroom                   | [architecture.md](architecture.md), [realtime-protocol.md](realtime-protocol.md), [classroom.md](classroom.md), [game-ui.md](game-ui.md), [live-together.md](live-together.md), [exercises.md](exercises.md), [media.md](media.md) |
| Building the database side               | [data-model.md](data-model.md), [economics.md](economics.md)                                                                                                                                                                       |
| Setting up the repo                      | [monorepo.md](monorepo.md), [packages.md](packages.md)                                                                                                                                                                             |
| Checking where we are                    | [status.md](status.md)                                                                                                                                                                                                             |
| Planning the work, or checking a phase   | [roadmap.md](roadmap.md), [testing.md](testing.md)                                                                                                                                                                                 |
| Deploying, or something broke in a class | [operations.md](operations.md)                                                                                                                                                                                                     |

## The pages

| Page                                         | What it covers                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [status.md](status.md)                       | What is built, deployed and tested today, what the tests found, and what to build and test next          |
| [overview.md](overview.md)                   | What live classes are, who uses them, the journeys, what is in and out of scope, the words we use        |
| [architecture.md](architecture.md)           | The parts (browser app, Worker, one Durable Object per class, Cloudflare's SFU, Supabase), how they talk |
| [realtime-protocol.md](realtime-protocol.md) | Every message: the board's state, the car's motion, short-lived marks, sequencing, joining late, control |
| [classroom.md](classroom.md)                 | Roles and permissions, every tool the instructor has, what learners do, and every edge case              |
| [game-ui.md](game-ui.md)                     | The class screens' blueprint: what we studied in strategy and builder games, the frame and its rules     |
| [live-together.md](live-together.md)         | Being in the room together: cursors, pings, following, Present, the lesson's step, catch-up and notes    |
| [exercises.md](exercises.md)                 | An exercise: what a drive is for, its start and finish, saved exercises, every turn from the start       |
| [media.md](media.md)                         | Camera, mic, simulcast, weak networks, background blur, noise cancellation, devices, recording           |
| [economics.md](economics.md)                 | What a class costs, the opt-in live deal, the weekly hours formula, worked examples, guardrails          |
| [data-model.md](data-model.md)               | New tables, functions, policies, audit actions, notifications and emails in Supabase                     |
| [packages.md](packages.md)                   | Every package the live app uses, why, and what we chose not to use                                       |
| [monorepo.md](monorepo.md)                   | The workspace layout and the steps to move today's app into it                                           |
| [roadmap.md](roadmap.md)                     | The spike and its pass marks, then each phase and when it is done                                        |
| [testing.md](testing.md)                     | How each layer is tested, the 200-learner load test, the real-phone checklist                            |
| [operations.md](operations.md)               | Hosting, settings and secrets, deploys, watching costs, and what to do when a part fails                 |
| [open-questions.md](open-questions.md)       | Decisions still to make, each with the default we build on until the owner says otherwise                |

## Decisions so far

Every decision below is the owner's, made on 2026-12-18 unless it says
otherwise. A proposal that is not yet decided lives in
[open-questions.md](open-questions.md), never here.

| Decision                                                                                                                                                             | Where it is worked out                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Build live classes: an instructor teaches the Model Town Board over video to a class, with the 3D board shared live                                                  | [overview.md](overview.md)                            |
| At most 200 learners in one class                                                                                                                                    | [classroom.md](classroom.md#capacity)                 |
| It lives at live.driverush.ke, as its own app                                                                                                                        | [architecture.md](architecture.md)                    |
| The repository becomes a monorepo                                                                                                                                    | [monorepo.md](monorepo.md)                            |
| Video, audio and the board's fast data run on **Cloudflare Realtime SFU** (not LiveKit, not Supabase Realtime)                                                       | [architecture.md](architecture.md#why-cloudflare)     |
| The live app is fully client-side rendered: React Router in data mode on Vite (Cloudflare does not support its framework SPA mode)                                   | [architecture.md](architecture.md#the-browser-app)    |
| The main app (driverush.ke) stays on Netlify for now; only the live app runs on Cloudflare                                                                           | [operations.md](operations.md#hosting)                |
| No SaaS plan for schools. Live classes are opt-in, and a school that opts in gives DriveRush a higher cut (about 10 more percentage points; the number is not final) | [economics.md](economics.md#the-live-deal)            |
| DriveRush pays the video bill out of that extra cut ("we absorb it")                                                                                                 | [economics.md](economics.md#the-live-deal)            |
| Each school gets a weekly allowance of hours, worked out from its active students and DriveRush's cut                                                                | [economics.md](economics.md#the-weekly-hours-formula) |
| We want good profits: the allowance never spends more than a set share of what live classes earn                                                                     | [economics.md](economics.md#the-weekly-hours-formula) |

## How these pages refer to files

`npm run docs:check` fails on a backticked path under `app/`, `apps/`,
`packages/`, `supabase/`, `docs/`, `scripts/`, `seed/`, `e2e/`, `test/` or
`public/` that does not exist (a path is looked for in the repository, then
in the web app, `apps/web/`). So in these pages:

- A file that **exists today** is written as its path, such as
  `app/lib/board/replay.ts` or `apps/live/worker/index.ts`, and the check
  keeps it honest.
- A file that is **planned** is written as a plain path without backticks
  (apps/live/worker/class-room.ts, packages/live-protocol/src/pose.ts), or
  with a placeholder the check skips (`supabase/schemas/live/<area>/`). It
  gains its backticks when it is made
  ([monorepo.md](monorepo.md#how-it-fits-together)).
