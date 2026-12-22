# Live classes: operations

Hosting, settings and secrets, deploys, watching usage and costs, and what to
do when a part fails. The main app's equivalent is
[deploying.md](../deploying.md); this page covers only what live classes add.

## Hosting

| Part                        | Where                                                                | Plan                                 |
| --------------------------- | -------------------------------------------------------------------- | ------------------------------------ |
| driverush.ke                | Netlify, unchanged (owner, 2026-12-18: "Keep Netlify for now")       | Personal                             |
| live.driverush.ke           | A Cloudflare Worker with static assets, on a custom domain           | Workers Paid ($5 a month)            |
| The class rooms             | Durable Objects of that Worker (SQLite storage)                      | Included in Workers Paid             |
| Audio, video, data channels | Cloudflare Realtime SFU: one app for production, one for development | Pay as you go, 1,000 GB free a month |
| Recordings                  | Cloudflare R2: `live-recordings` (production), `live-recordings-dev` | 10 GB free                           |
| Database                    | Supabase, the existing project (eu-west-1)                           | Free, unchanged                      |

The domain's DNS is already on Cloudflare. live.driverush.ke is the Worker's
custom domain since 2026-12-18, made by the deploy from
`apps/live/cloudflare.config.ts` (the DNS record and a Google Trust Services
certificate). Until "Always Use HTTPS" is on for the zone, plain `http://`
is not redirected ([status.md](status.md#next)). The apex and `www`
records for Netlify do not change and stay unproxied, as
[deploying.md](../deploying.md) explains.

Moving driverush.ke itself to Cloudflare was weighed on 2026-12-18 (it would
run the server beside the database in Ireland instead of Ohio) and put off by
the owner.

## Deploying

- **Push is deploy**, as for the rest of DriveRush: Cloudflare's Workers Builds
  is connected to the repository, builds `apps/live` on every push to `main`
  that touches `apps/live/` or `packages/` (its build watch paths), and deploys.
  No branch deploys (the live keys must never build from a branch).
- **What the Worker `driverush-live` is set to** in Cloudflare's dashboard
  (Workers & Pages, the Worker, Settings, Build). Set once, by the owner,
  since connecting GitHub is a sign-in of theirs:

  | Setting                    | Value                                                            |
  | -------------------------- | ---------------------------------------------------------------- |
  | Git repository             | `dcDalin/driverush.ke`                                           |
  | Branch control             | Production branch `main`; Preview Builds off                     |
  | Root directory             | `/` (the repository root, where the one lockfile is)             |
  | Build command              | empty (the deploy builds)                                        |
  | Deploy command             | `npm run deploy:live` (`cf deploy --mode production`)            |
  | Build watch paths, include | `apps/live/*`, `packages/*`, `package.json`, `package-lock.json` |
  | Build watch paths, exclude | none                                                             |

  The install is the whole workspace's, from the root, as Netlify's is; Node
  comes from `.nvmrc`. Everything else is in `apps/live/cloudflare.config.ts`,
  so it changes with a push: the name, the custom domain
  (`domains: ["live.driverush.ke"]`, which makes the DNS record and the
  certificate; no `workers.dev` or preview addresses), the bindings.
  Netlify skips a push that only touches `apps/live/`
  (`apps/web/scripts/netlify-ignore.ts`).

- **Set up on 2026-12-18** from the dashboard's "Connect to Git" flow: the
  owner signed in and installed Cloudflare's GitHub app on the repository;
  Cloudflare made the build's API token itself ("driverush-live build token",
  Workers Scripts and Workers Routes among its rights), which is enough for
  `cf deploy` and the custom domain. The first build (`ca509f9c`) took about
  a minute. A failed clone is retried by Cloudflare up to three times; a
  build that fails is shown on the Worker's Deployments tab, and the version
  before it keeps serving.

- The pre-push hook (`scripts/prepush.ts`) runs the live app's typecheck,
  lint and unit tests today (through `npm run check`); the live `@smoke`
  journeys join it when there are some.
- **A deploy restarts every running class's Durable Object.** Everyone
  reconnects within seconds and the board comes back from storage, so a class
  survives it, but a learner sees "Reconnecting". The console's live page shows
  classes running now; avoid pushing live changes in the evening teaching hours
  when it can wait.
- **Durable Objects** are declared in `apps/live/cloudflare.config.ts`
  (`exports.durableObject({ storage: "sqlite" })` for `ClassRoom`), with their
  renames and deletions recorded there. A class is never
  renamed or deleted without its migration. The object's own storage carries a
  version and upgrades itself.
- **Rolling back**: Workers keeps earlier versions; roll back from Cloudflare's
  dashboard or with Cloudflare's CLI. A rollback across a storage change is
  refused by the object's version check rather than corrupting a class.

## Settings and secrets

One checked set, like the main app's (`app/lib/env/schema.ts`): every value
required in every environment, described in the live app's `.env.example`,
the app and Worker refuse to start without them. What differs follows
`APP_ENV`.

| Setting                         | Kind     | What it is                                                                     |
| ------------------------------- | -------- | ------------------------------------------------------------------------------ |
| `APP_ENV`                       | Variable | `development`, `test` or `production`                                          |
| `MAIN_ORIGIN`                   | Variable | `https://driverush.ke` (sign-in, renew links); `http://localhost:5730` locally |
| `SUPABASE_URL`                  | Variable | The project's address                                                          |
| `SUPABASE_PUBLISHABLE_KEY`      | Variable | For the browser and for `live_join_check` as the person                        |
| `SUPABASE_SECRET_KEY`           | Secret   | For the Durable Object's service-role functions only                           |
| `REALTIME_APP_ID`               | Variable | The Cloudflare Realtime app (production or development)                        |
| `REALTIME_APP_TOKEN`            | Secret   | Its token; only the Worker's proxy uses it                                     |
| `TURN_KEY_ID`, `TURN_KEY_TOKEN` | Secret   | Cloudflare TURN, for networks that block WebRTC                                |
| `TICKET_SECRET`                 | Secret   | Signs join tickets; random, made once                                          |
| `POSTHOG_KEY`                   | Variable | Analytics, none from `test`                                                    |
| `R2` binding                    | Binding  | The recordings bucket for the environment                                      |
| `CLASS_ROOM` binding            | Binding  | The Durable Object namespace                                                   |

- **The browser's settings** come from the Worker: it serves the app's
  `index.html` through `HTMLRewriter` and adds `window.ENV` (the variables the
  browser may see), so the live app keeps the house rule that the browser reads
  `clientEnv()`, never `import.meta.env`, and there are no `VITE_` settings.
- **Production's values** are set by `npm run setup:production`
  (`scripts/production/`), which gains a live part: it asks for the Realtime
  app's id and token once, makes `TICKET_SECRET`, and writes them with
  Cloudflare's CLI (`bindings.secret()` in `apps/live/cloudflare.config.ts`
  names each one). Nothing secret is ever in that file.
- **Locally**, a git-ignored secrets file beside `cloudflare.config.ts` (with
  a checked-in example) points at the development Realtime app and the local
  Supabase stack.

### Security headers

Set by the Worker on every answer:

- `Permissions-Policy`: `camera=(self), microphone=(self), display-capture=(self), screen-wake-lock=(self)`,
  everything else off.
- `Content-Security-Policy` (`contentSecurityPolicy` in
  `apps/live/worker/index.ts`): `connect-src` self and the Supabase project;
  `script-src` self, the answer's nonce and `'wasm-unsafe-eval'` (the board's
  cars are decoded by WebAssembly and its physics is WebAssembly: without it
  every car falls back to the plain saloon built in code); `worker-src` self
  and `blob:`; `media-src` self and `blob:`; `frame-ancestors 'none'`. PostHog,
  Cloudflare's TURN, MediaPipe and RNNoise join it when they come.
- The same `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and
  `Strict-Transport-Security` as driverush.ke.

## The cookie change

For one sign-in across both sites, the Supabase session cookie moves from
`driverush.ke` to `.driverush.ke` (the main app's `@supabase/ssr` cookie
options). To sign nobody out, the main app's server does a one-time move: when
a request carries the old cookie, it writes the same session again for
`.driverush.ke` and deletes the old one. The move ships in phase 1 and stays in
the code for 60 days. The main app's other cookies (`dr_me`, `dr_school`,
`dr_src`) stay its own.

## Watching

| What                           | Where                                                                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Errors and logs                | Workers Logs (the Worker and the Durable Objects), and the browser's errors in PostHog as on the main app                                                                                                    |
| Data sent and its cost         | Cloudflare Realtime's analytics (GB a day); `/console/live` shows the month so far against the free 1,000 GB                                                                                                 |
| Classes now                    | `/console/live`: every class live now, its school, learners, health                                                                                                                                          |
| Usage per school               | `/console/live`: each school's hours used against its allowance, the overruns                                                                                                                                |
| The real cost per learner-hour | `/console/live`: GB × price ÷ learner-hours, against c ([economics.md](economics.md#measuring-c))                                                                                                            |
| Product numbers                | PostHog events: `live_class_joined`, `live_join_refused` (reason), `live_control_given`, `live_brake`, `live_quality_step`, `live_data_saver`, `live_blur_on`, `live_class_ended` (minutes, learners, turns) |

**Alerts** (emailed to staff through the existing notifications, kind
`live_cost_watch`):

- The month's GB passes 800 (the free 1,000 is near).
- The measured cost per learner-hour passes c.
- A Durable Object's errors pass 10 in an hour.

Cloudflare's own billing notification is also set at $25 a month as a backstop.

## Backups

The live tables are in the database, so `npm run db:backup` covers them.
Recordings in R2 are not backed up: they expire after `recording_days`, and a
lost recording loses a replay, not a class.

## When a part fails

| What fails                          | What people see                                                                                       | What to do                                                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| A learner's network                 | They reconnect by themselves                                                                          | Nothing                                                                                                             |
| The host's network                  | "Instructor reconnecting"; a co-host may take over; after 15 minutes the class ends                   | Nothing; the school may reschedule                                                                                  |
| Cloudflare Realtime SFU             | No audio or video for anyone; the board carries on (poses over the WebSocket at 10 a second)          | Check Cloudflare's status page; tell schools on the dashboard's banner; nothing to fix our side                     |
| Data channels on one network        | That learner's poses come over the WebSocket (the fallback relay)                                     | Nothing; watch `live_quality_step` for a pattern by network                                                         |
| The Worker deploy is broken         | Joining fails                                                                                         | Roll back (above)                                                                                                   |
| A Durable Object throws             | That class reconnects; the board comes back from storage                                              | Read Workers Logs for that class id; fix; the class carries on meanwhile                                            |
| Supabase is down                    | Nobody new can join (no tickets); classes running carry on; the dashboard is down as for the main app | The Durable Object keeps attendance in its storage and writes it with `live_attendance_batch` when Supabase is back |
| Netlify is down                     | driverush.ke is down; classes running carry on; links from emails to live.driverush.ke still work     | As in [deploying.md](../deploying.md)                                                                               |
| Costs jump                          | Nothing visible                                                                                       | `/console/live` shows which school; lower the default video layer or raise c; the allowance still caps spend        |
| R2 upload fails                     | "Recording paused" for the host; chunks wait on the laptop and retry                                  | Nothing unless it lasts; the class is unaffected                                                                    |
| A school says a learner abused chat | The school has removed or banned them in the class                                                    | The audit trail has the removal; chat is in the recording's events                                                  |
