# Live classes: testing

How each layer of live classes is tested, from a single function to 200
learners on real networks. The house's testing guide is
[testing.md](../testing.md); everything here follows it, and the pre-push hook
(`scripts/prepush.ts`) runs what is quick enough.

What is tested today, and what the first tests of live.driverush.ke found, is
in [status.md](status.md#tested). This page is the plan for the classroom.

## The layers

| Layer                     | Tool                                           | What is tested                                                                                                                                                                               |
| ------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The protocol              | Vitest (`unit` project)                        | Every zod schema accepts what it should and refuses the rest; the pose format encodes and decodes exactly; old scenes upgrade                                                                |
| The allowance mirror      | Vitest, and a parity test against the database | packages/live-protocol/src/allowance.ts gives the same answers as `private.live_allowance` for the same inputs                                                                               |
| The control state machine | Vitest                                         | Every transition, every timeout, epochs, the brake from every state                                                                                                                          |
| Interpolation and replay  | Vitest                                         | Drawing behind the newest frame; carrying on for 250 ms; holding still after; instant replay from the ring buffer                                                                            |
| The networked board       | Vitest (`three` project, test renderer)        | Ops applied to the real table put pieces where expected; ink lies on the table                                                                                                               |
| The Durable Object        | `@cloudflare/vitest-pool-workers`              | Tickets, `hello`, ops checked and ordered, refusals, snapshots and catching up, control, permissions, mute and remove, minutes, the fallback relay, restarts from storage                    |
| The Worker                | `@cloudflare/vitest-pool-workers`              | `/api/join` with good and bad tokens; the proxy refuses pushes from learners and pulls of another class's tracks                                                                             |
| The database              | pgTAP (`npm run test:db`)                      | Every function in [data-model.md](data-model.md): who may call it, what it refuses, its audit row and emails; the allowance's numbers on the worked examples in [economics.md](economics.md) |
| Security                  | `npm run test:security`                        | Learners calling service-role functions, reading another school's classes, joining without a pass or with a used ticket                                                                      |
| Journeys                  | Playwright (`e2e/`)                            | Below                                                                                                                                                                                        |
| Load                      | The load tester                                | Below                                                                                                                                                                                        |
| Real phones               | People, with a checklist                       | Below                                                                                                                                                                                        |

## Running a class locally

- `npm run dev` at the root starts both apps through Turborepo: the web app on
  5730 as today, the live app and its Worker and Durable Object on their own
  port (`@cloudflare/vite-plugin` runs them in Cloudflare's runtime).
- **The SFU has no local stand-in.** Cloudflare offers no emulator, so local
  development and the end-to-end tests use a separate **development** Realtime
  app on Cloudflare (its own app id and token, in the live app's local
  settings). Its data is inside the free 1,000 GB.
- The Supabase side is the local stack as always (`npm run db:start`), with
  live classes in the demo seed: two schools opted in, classes scheduled,
  attendance in past weeks.

## Journeys (Playwright)

Narrated per persona like the rest (`e2e/specs/`), with Chromium's fake
camera and mic (`--use-fake-device-for-media-stream`,
`--use-fake-ui-for-media-stream`), several browser contexts in one test for
host and learners. The specs live in `e2e/specs/live/<spec>.spec.ts`.

| Journey              | Who                                           | Steps                                                                                                 |
| -------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Opting in            | Staff, owner                                  | Staff set a live deal; the owner reads and accepts it; the Live tab shows hours                       |
| Scheduling           | Owner                                         | Schedule a class for a branch; the invited learner gets the email and the bell                        |
| A class              | Host, three learners                          | Green room, waiting room, start, place a flipped car, set start and end, drive, hand over, brake, end |
| Joining late         | Learner                                       | Joins mid-class; sees the board as it is                                                              |
| Refused              | Learners                                      | No pass, not invited, another school, class full, banned                                              |
| Running out of hours | Owner, host                                   | The warning at 15 minutes; the class finishes; next week shows the overrun                            |
| A dropped host       | Host, co-host, learner                        | The host's context goes offline; the co-host takes over; the host comes back                          |
| Polls                | Host, learners                                | Tap a car; reveal; answers on the attendance report                                                   |
| Recording            | Host, learner                                 | A recorded class; the replay plays in step                                                            |
| A phone              | Learner on the `iphone-se` and phone projects | Every screen fits; the drive stick works; data saver                                                  |

The ones tagged `@smoke` (a class, refused, opting in) run in the pre-push
hook.

## The load test

200 simulated learners, run from a machine in Kenya where possible (or a cloud
machine in Johannesburg) against the real Cloudflare development app.

- Each learner is a small Node client (`werift` for WebRTC, `partysocket` for
  the class): it joins with a ticket, pulls the host's video layer `q`, audio
  and the pose channel, keeps the WebSocket, answers polls, and records every
  delay and drop. Headless browsers are too heavy for 200 on one machine.
- The host is a real browser (a laptop), driving and placing pieces.
- Measured: join times, frame delays (poses stamped by the host), op delays,
  drops and rejoins, the Durable Object's CPU time, GB sent.
- Passes the spike's marks ([roadmap.md](roadmap.md#the-spike)) before phase 3
  is done, and again before launch.

## Real phones

Tested by hand before each phase is done, with a checklist (join, hear, see,
drive, hand back, background and return, 30 minutes running, data used,
battery and heat):

| Phone                                                             | Why                                            |
| ----------------------------------------------------------------- | ---------------------------------------------- |
| A Tecno or Infinix with 2 or 3 GB of RAM, Android 11 to 13        | The phones most learners have                  |
| A Samsung A-series, Android 13 or later                           | The common mid-range                           |
| An iPhone SE (2nd or 3rd generation), iOS 16 or later             | The smallest iPhone screen, and Safari's rules |
| A laptop on Windows (Chrome, Edge) and a MacBook (Safari, Chrome) | Hosts                                          |

On Safaricom 4G, Safaricom 3G (forced in the phone's settings), Airtel 4G and
home Wi-Fi.
