# Live classes: where we are

What exists today, what is deployed, what was tested and what it found, and
what to build and test next. The other pages in this folder are the plan;
this one is the state of play. Update it whenever a step lands, is deployed
or is tested, with the date.

Last updated 2026-12-18.

## In one line

The monorepo is on `main` and deployed. live.driverush.ke is a hello world
on a Cloudflare Worker that deploys itself from git on a push to `main`, and
it passed its first test with a handful of small fixes to make. No classroom
code exists yet; the next big piece is the spike ([roadmap.md](roadmap.md#the-spike)).

## Done

| What                       | Where                                                                                                                                                                                                                          | Since      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| The monorepo               | npm workspaces and Turborepo: `apps/web`, `apps/live`, `packages/ui`, `packages/eslint-config`, `packages/typescript-config` ([monorepo.md](monorepo.md))                                                                      | 2026-12-18 |
| driverush.ke from the move | Netlify builds `apps/web` (base directory the root, package directory `apps/web`, `apps/web/netlify.toml`); its ignore rule (`apps/web/scripts/netlify-ignore.ts`) skips a push that only changes `apps/live/`                 | 2026-12-18 |
| The nine broken journeys   | Brought up to the app as it is, before the move; `npm run e2e:all` passed after it (117 passed; the two that failed at the stand-in Paystack's checkout passed when run again)                                                 | 2026-12-18 |
| The live app, hello world  | React Router in data mode on Vite (`apps/live/app/router.tsx`), one page (`apps/live/app/routes/home.tsx`) in the house look from `@workspace/ui`, that asks the Worker's health check (`apps/live/app/lib/health.ts`)         | 2026-12-18 |
| The live Worker            | `apps/live/worker/index.ts`: `/api/health` (JSON, never cached), a JSON 404 for any other `/api/...`, every other address to the app's files with `index.html` as the fallback. Configured in `apps/live/cloudflare.config.ts` | 2026-12-18 |
| Deploys from git           | Cloudflare Workers Builds on the Worker `driverush-live`: every push to `main` that touches the build watch paths builds and deploys ([operations.md](operations.md#deploying) has every setting)                              | 2026-12-18 |
| The custom domain          | live.driverush.ke, made by the deploy from `domains` in `apps/live/cloudflare.config.ts` (DNS record and certificate); no `workers.dev` or preview addresses                                                                   | 2026-12-18 |

## Deployed

| Part              | Where it runs                                                 | How it deploys                                                   | Last deploy                                                                 |
| ----------------- | ------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| driverush.ke      | Netlify, site `driverush-ke`                                  | Netlify's Git deploy of `main` ([deploying.md](../deploying.md)) | `1adfd744`, 2026-12-18 (one server function, 1,209 files)                   |
| Supabase          | The one project                                               | Its GitHub integration on a push to `main`                       | Nothing new to apply from the move (no change under `supabase/` but a test) |
| live.driverush.ke | Cloudflare Worker `driverush-live`, account "Default account" | Workers Builds on a push to `main`                               | Build `ca509f9c`, 2026-12-18, version `6b46bbb6` (about a minute)           |

The first Workers Build: the clone failed once and Cloudflare's own retry
took it; Node 24 from `.nvmrc`; `npm clean-install` of the whole workspace;
`npm run deploy:live` built and uploaded 18 files and a 0.69 KiB Worker with
two bindings (`ASSETS`, `APP_ENV` = `production`) and made the custom domain.
The API token Cloudflare made for the build ("driverush-live build token")
was enough for the deploy and the domain; nothing else needed setting.

## Tested

### Automatically, before every push

`npm run check` runs the live app's typecheck (`cf workers types`, then
`tsc`), lint and unit tests through Turborepo, so the pre-push hook runs them
too:

- `apps/live/worker/index.test.ts`: the health check (status, `no-store`,
  its body), an unknown API address is 404, any other address gets the app.
- `apps/live/app/lib/health.test.ts`: the page reads the health check, and
  shows the Worker as down when it does not answer or answers an error.

There is no live end-to-end journey yet, and none in `e2e:smoke`.

### By hand, on live.driverush.ke, 2026-12-18

In Chrome, and with direct requests:

| Check                                 | Result                                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The page                              | Pass: "Hello from DriveRush Live", the green "Worker up" badge, "production, JNB"               |
| Console                               | Pass: no errors from the page                                                                   |
| Requests                              | Pass: all 9 answered 200 (page, script, stylesheet, the lazy route, two fonts, favicon, health) |
| House look                            | Pass: Inter and Inter Tight load, the house colours                                             |
| A deep link (`/classes/abc-123`)      | Pass: the app answers and shows its own 404 (it has one page)                                   |
| `/api/health`                         | Pass: JSON, `no-store`, `env` production                                                        |
| An unknown `/api/...`                 | Pass: JSON 404                                                                                  |
| Certificate                           | Pass: Google Trust Services, valid to 16 Feb 2027                                               |
| `workers.dev` address                 | Pass: 404 (turned off)                                                                          |
| Plain `http://`                       | **Fail**: served as it is with a 200, not sent to `https://` (driverush.ke is)                  |
| A missing file (`/assets/missing.js`) | **Fail**: answered with the app's page and a 200 instead of a 404                               |
| `/robots.txt`                         | **Fail**: no file, so the app's page with a 200                                                 |
| `/api` (no slash)                     | **Fail**: goes to the app's files, not the Worker                                               |
| Caching of the app's files            | Weak: `max-age=0, must-revalidate` on files whose names change with every build                 |
| Security headers                      | Missing: none of the ones in [operations.md](operations.md#security-headers)                    |
| `POST /api/health`                    | Weak: answered like a GET                                                                       |
| Cloudflare's visitor beacon           | Note: `/cdn-cgi/rum` runs on the page, from the zone's Web Analytics setting, not our code      |

Which data centre answered: **JNB** (Johannesburg) from the owner's Mac,
not Nairobi. This is the spike's question S3 ([roadmap.md](roadmap.md#the-spike))
and the hello world already answers it: open live.driverush.ke on each
network and read the badge.

Not tested yet: a phone, iPhone Safari, a slow network, a second deploy (the
watch paths skipping or building as they should).

## Next

In order. Each item says how we know it is done.

### 1. Harden the hello world (small, one push)

- [ ] **Always Use HTTPS** on the driverush.ke zone (Cloudflare, SSL/TLS,
      Edge Certificates). Only proxied names are affected; the apex and
      `www` point straight at Netlify. Done when `http://live.driverush.ke/`
      answers 301 to `https://`.
- [ ] **A missing file is a 404.** `/assets/...` and any address with a file
      extension never falls back to `index.html`. Done when
      `/assets/missing.js` is a 404, with a test in
      `apps/live/worker/index.test.ts`.
- [ ] **`robots.txt`** that keeps search engines out until classes launch.
- [ ] **`/api` itself** goes to the Worker (Cloudflare's "run the Worker
      first" list), and the health check answers only GET and HEAD.
- [ ] **Cache the built files for a year** (`immutable`); `index.html` stays
      revalidated.
- [ ] **Security headers** from [operations.md](operations.md#security-headers)
      on every answer, the files' too.
- [ ] Decide whether Cloudflare's visitor beacon stays (it is the zone's
      setting; driverush.ke's own pages ask before any tracking).
- [ ] The push is also the **second deploy's test**: it builds (it touches
      `apps/live/`), and a later push that touches only `apps/web/` does not.

### 2. The spike (two to three days)

[roadmap.md](roadmap.md#the-spike): S1 to S8, a report in `spike.md` in this
folder, the decision Cloudflare or LiveKit, and c measured. Before it:

- [ ] A **development Realtime app** on Cloudflare and its token, in the live
      app's local settings ([operations.md](operations.md#settings-and-secrets)).
- [ ] Check the account's **Workers plan**: Durable Objects and the SFU's
      volume need Workers Paid before a real class.
- [ ] S3 can start now: the colo from Safaricom 4G and 3G, Airtel, Safaricom
      Home fibre and Zuku, read off the hello world's badge.

### 3. Phase 2, alongside: the live deal and the hours

The database and the main app's side ([roadmap.md](roadmap.md#phase-2-the-live-deal-and-the-hours),
[data-model.md](data-model.md)). Needs no Cloudflare work.

### 4. The rest of the monorepo, as the classroom needs it

From [monorepo.md](monorepo.md#the-steps): packages/database, packages/schemas
and packages/env (step 4), packages/board (step 5), the shared session cookie
on `.driverush.ke` (step 6). Then the live app signs in and shows "My
classes".

### 5. Tests to add as the app grows

- [ ] A live `@smoke` journey (the page loads, the health check is green) in
      the pre-push hook ([testing.md](testing.md#journeys-playwright)).
- [ ] The Worker tests on `@cloudflare/vitest-pool-workers` once there is a
      Durable Object (today's plain Vitest is enough for one route).
- [ ] The real-phone checklist ([testing.md](testing.md#real-phones)) on the
      hello world: it costs nothing and catches iPhone and network surprises
      early.
