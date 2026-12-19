# Live classes: where we are

What exists today, what is deployed, what was tested and what it found, and
what to build and test next. The other pages in this folder are the plan;
this one is the state of play. Update it whenever a step lands, is deployed
or is tested, with the date.

Last updated 2026-12-19 (the teaching tools on the class board).

## In one line

The monorepo is on `main` and deployed. live.driverush.ke deploys itself
from git on a push to `main`. One sign-in now serves both sites, the live
app has every screen of a class on sample data (no video yet), and the live
deal is built: schools switch live classes on or off, DriveRush keeps the
live percentage more of each pass, and both dashboards show the weekly
hours (pushed and deployed, `316c08ca`). The class itself is built on a
mock class in the page: the instructor's and the learner's screens on
phone, tablet and computer, the shared board with its rules switch, and
the class's state in `packages/live-protocol`, ready for the Durable
Object. The next big piece is the spike
([roadmap.md](roadmap.md#the-spike)): video, and the class on the network.

## Done

| What                       | Where                                                                                                                                                                                                                                                                                                                              | Since      |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| The monorepo               | npm workspaces and Turborepo: `apps/web`, `apps/live`, `packages/ui`, `packages/eslint-config`, `packages/typescript-config` ([monorepo.md](monorepo.md))                                                                                                                                                                          | 2026-12-18 |
| driverush.ke from the move | Netlify builds `apps/web` (base directory the root, package directory `apps/web`, `apps/web/netlify.toml`); its ignore rule (`apps/web/scripts/netlify-ignore.ts`) skips a push that only changes `apps/live/`                                                                                                                     | 2026-12-18 |
| The nine broken journeys   | Brought up to the app as it is, before the move; `npm run e2e:all` passed after it (117 passed; the two that failed at the stand-in Paystack's checkout passed when run again)                                                                                                                                                     | 2026-12-18 |
| The live app, hello world  | React Router in data mode on Vite (`apps/live/app/router.tsx`), one page in the house look from `@workspace/ui` (since replaced by the screens below; My classes still shows the health check, `apps/live/app/lib/health.ts`)                                                                                                      | 2026-12-18 |
| The live Worker            | `apps/live/worker/index.ts`: `/api/health` (JSON, never cached), a JSON 404 for any other `/api/...`, every other address to the app's files with `index.html` as the fallback. Configured in `apps/live/cloudflare.config.ts`                                                                                                     | 2026-12-18 |
| Deploys from git           | Cloudflare Workers Builds on the Worker `driverush-live`: every push to `main` that touches the build watch paths builds and deploys ([operations.md](operations.md#deploying) has every setting)                                                                                                                                  | 2026-12-18 |
| The custom domain          | live.driverush.ke, made by the deploy from `domains` in `apps/live/cloudflare.config.ts` (DNS record and certificate); no `workers.dev` or preview addresses                                                                                                                                                                       | 2026-12-18 |
| One sign-in for both sites | `packages/session` (`@workspace/session`): the Supabase session cookies set for `.driverush.ke` in production (host only locally), old host-only cookies moved once (`dr_session_domain`); the live app sends anyone signed out to driverush.ke's `/auth/live?to=`, which signs them in and sends them back                        | 2026-12-19 |
| The live app's screens     | `apps/live/app/routes/`: My classes (`classes.tsx`), a class (`class.tsx`: the green room, the waiting room, the learner's and the host's room with chat, questions, polls and the wheel), the replay (`replay.tsx`) and a not found page, on the sample classes in `apps/live/app/lib/classes.ts`; no video or Durable Object yet | 2026-12-19 |
| The live deal              | Phase 2 as built: see [The live deal, as built](#the-live-deal-as-built) below                                                                                                                                                                                                                                                     | 2026-12-19 |
| The shared board           | `packages/board-core` (`@workspace/board-core`): the board's model and rules for both apps, the rules switch (`rules.ts`), and a car for the flat board (`drive.ts`)                                                                                                                                                               | 2026-12-19 |
| The class's state          | `packages/live-protocol`: the board document and its ops (`board.ts`), the class (`room.ts`), the server's one function (`serve.ts`: who may, what changes, who hears) and each screen's copy (`reduce.ts`); 13 tests ([realtime-protocol.md](realtime-protocol.md#as-built))                                                      | 2026-12-19 |
| The teaching tools         | Circles, pen sizes, labels that move, Undo, Clear by kind, cars painted, upside down or broken down, pieces the driven car stops at, room-wide permissions, passing the wheel on, more time, leaving mid-turn ([classroom.md](classroom.md#as-built-2026-12-19))                                                                   | 2026-12-19 |
| The 3D class board         | The main site's table, room and cars in a live class, in the class's school livery, from `packages/board-3d` (`@workspace/board-3d`, shared by both apps); pieces dragged from the menu onto the table ([classroom.md](classroom.md#as-built-2026-12-19))                                                                          | 2026-12-19 |
| The class screens          | `apps/live/app/components/class/`: the instructor's screen (board, tools, people, hands, the wheel, chat, polls, the board's rules) and the learner's (board, poll card, chat, hand, ask to drive, the stick), on a zustand store per class (`apps/live/app/lib/class/store.ts`) joined to a mock class (`mock-class.ts`)          | 2026-12-19 |
