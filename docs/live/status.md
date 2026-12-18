# Live classes: where we are

What exists today, what is deployed, what was tested and what it found, and
what to build and test next. The other pages in this folder are the plan;
this one is the state of play. Update it whenever a step lands, is deployed
or is tested, with the date.

Last updated 2026-12-19 (the 7-day lock).

## In one line

The monorepo is on `main` and deployed. live.driverush.ke deploys itself
from git on a push to `main`. One sign-in now serves both sites, the live
app has every screen of a class on sample data (no video yet), and the live
deal is built: schools switch live classes on or off, DriveRush keeps the
live percentage more of each pass, and both dashboards show the weekly
hours. Not pushed yet (see [Deployed](#deployed)). The next big piece is the
spike ([roadmap.md](roadmap.md#the-spike)).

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

## The live deal, as built

Built 2026-12-19 from [economics.md](economics.md) and
[data-model.md](data-model.md), with the owner's request: toggles that add
the live percentage, emails and Paystack's subaccounts kept in step, live
only for schools whose bank is approved, every edge case, and tests.

- **The database** (`supabase/schemas/live/`): `live_settings` (the su's one
  row), `school_deals.live_percent`, `payments.live_percent` and
  `live_share_kes`, and `live/functions/live_deal.sql`: the switches
  (`school_set_live` for the owner, `admin_set_school_live` for staff), the
  status both dashboards read (`school_live_status`), the weekly hours
  (`private.live_allowance`, `private.live_hours`), the su's settings
  (`live_settings_read`, `admin_set_live_settings`) and staff's list
  (`admin_live_schools`).
- **Once on, 7 days** (owner, 2026-12-19): the owner cannot switch live
  classes off for 7 days after they start (their switch-on, or their yes
  to staff's); `private.live_locked_until`, `live_locked`, said on the page,
  in the switch-on modal and the agreement. Declining a staff switch-on
  still waiting is allowed; staff are never held back.
- **Switching is a new deal.** It keeps the deal's percentage and end, adds
  or drops the live percentage, and also changes any deal that starts later
  (so a future deal never switches it back). "Change deal" carries the live
  percentage on. The owner's own switch is accepted as made; staff switching
  it on needs the owner's "I accept"; switching off keeps the acceptance.
- **Who may, and when.** Live classes switch on only for an active school
  whose bank DriveRush approved (`private.school_takes_payments`), whose
  owner accepted the deal in force, within the su's range and ceiling
  (`live_blocked`: `school_in_setup`, `school_inactive`,
  `payments_not_ready`, `deal_not_accepted`, `live_over_ceiling`). They run
  only while all of that holds; a bank going away or a new deal waiting for
  acceptance pauses them (`paused` in the status).
- **Money.** The checkout fixes the live part in shillings beside the deal's
  cut (`private.live_cut_kes`, rounded down on its own), inside
  `driverush_share_kes`, and Paystack's `transaction_charge` carries it. The
  subaccount's `percentage_charge` is the deal plus live
  (`private.paystack_school_details`); a new deal marks the school for a
  Paystack sync, as before.
- **Emails and notices.** Every switch emails the owner the DealNotice with
  the agreement PDF, both with a live classes paragraph and the total
  percentage; the owner hears of staff's switch (`live_changed`), staff of
  the owner's (`live_school_changed`); each is a `live_set` row in the
  school's activity.
- **The hours.** The week is Monday in Nairobi. The first month counts every
  running pass at the live percentage (DriveRush pays); refunds leave; free
  time is a seat that adds no money. The app's mirror is
  `apps/web/app/lib/live/allowance.ts`.
- **Screens.** The console: a "Live classes" card on a school's Payments tab
  (switch on at a percentage, change, switch off) and `/console/live` (every
  live school, the month's live money, the su's settings and a table of
  hours by price). The school dashboard: a "Live classes" page (on or off,
  why it is paused, this week's and next week's hours, the owner's switch).
  The agreement, its PDF and the deal history show the live percentage.
  A help guide for schools says no percentage.

Tests: `supabase/tests/database/live_deal.test.sql` (69: the formula's
worked examples, the settings, who may switch, every refusal, the checkout's
split, Paystack's percentage, the emails and notices, the first month,
pausing, a future deal, the ceiling), the guard probes in
`security_function_guards.test.sql`, the parity test
`apps/web/test/db/live-allowance.test.ts`, and unit tests for the words
(`apps/web/app/lib/live/`, `lib/payments/deal.test.ts`,
`lib/payments/agreement.test.ts`, `lib/school/activity.test.ts`).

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

### 3. Phase 2: the live deal and the hours (built 2026-12-19, not pushed)

What is left of it:

- [ ] The ledger's own revenue account for the live part. Today it sits
      inside the platform fee (4020), as the cut does; the live revenue line
      is read from `payments.live_share_kes` (`admin_live_schools`,
      "Live money this month"). Splitting the account touches recognition,
      refunds and the monthly reports on books holding real money, so it is
      its own change.
- [ ] Hours used: `used_learner_hours` is 0 until `live_classes` and
      `live_attendance` exist (phase 3).
- [ ] Cancelling scheduled classes when a school switches off (there are no
      classes yet).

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
