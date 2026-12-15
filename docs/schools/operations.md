# Operations and troubleshooting

**Audience: developers and whoever is on call.** Running the schools platform
locally, testing it, taking it live once, watching it, and fixing it. For
what each page does, read [console.md](console.md); for the money and the
pictures, [payments.md](payments.md) and [media.md](media.md).

## 1. Local development

### 1.1 Ports

DriveRush keeps to its own block of ports, so it can run beside other
projects' stacks.

| Port                  | What                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------- |
| 5730                  | the dev server (`npm run dev`; pinned with `strictPort` in `vite.config.ts`)             |
| 5731, 5732            | second dev servers (`dev-alt`, `dev-cars`)                                               |
| 5739                  | the persona e2e run's own app server, started by Playwright                              |
| 5751                  | the one local stand-in Paystack (`npm run dev`'s, or the e2e run's when dev is off)      |
| 5740 to 5742          | built previews (`built`, `built-alt`, `built-3`), serving `./build`                      |
| 54721                 | Supabase API (the `SUPABASE_URL` locally)                                                |
| 54722                 | Postgres                                                                                 |
| 54723                 | Supabase Studio                                                                          |
| 54724                 | Mailpit, the local mail catcher (http://127.0.0.1:54724)                                 |
| 54720, 54727 to 54729 | the shadow database, analytics (off), the Edge Functions' inspector and the pooler (off) |

The launch configurations are in `.claude/launch.json`. A `npm run build`
empties `./build`, so a built preview on 5740 to 5742 serves 404s until it is
restarted. Check that none is running before you build.

### 1.2 First run

1. **Docker.** The Supabase CLI runs the stack in containers, so Docker
   Desktop or OrbStack must be running.
2. **Packages.** Node is pinned in `.nvmrc`.

   ```bash
   npm ci
   ```

3. **The stack.** It reads `supabase/config.toml`: the schema files in
   `schema_paths`, the `school-media` bucket, Mailpit, Realtime, the email
   templates, the access token hook, and the Edge Functions
   (`[edge_runtime]`, with local values in `supabase/functions/.env`): it
   serves `supabase/functions/` on the API port.

   ```bash
   npm run db:start
   ```

4. **Settings.** Copy `.env.example` to `.env`, then copy `API_URL`,
   `PUBLISHABLE_KEY` and `SERVICE_ROLE_KEY` from the stack into
   `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`
   (there are no `VITE_` settings: the browser is handed its public values
   by the server). Set `SESSION_SECRET` and `HONEYPOT_SECRET` to 32 or
   more random characters each: flash toasts and every server form need them.

   ```bash
   npx supabase status -o env
   ```

5. **Data.** Pick a tier (`seed/README.md` has the whole table):
   - `npm run db:reset` rebuilds the database from the migrations and runs
     the seeds: the course catalog, the notification kinds, and
     `supabase/seeds/local_demo.sql` (the test personas, 2 schools and 12
     people, with the email queue and the database jobs set up) and no
     liveries, so the board shows plain cars.
   - `npm run db:refresh` (`db:sync` then `db:seed`) adds the full demo: 6
     sponsor schools with profiles, real branches, liveries in Storage and
     sponsorships, the big schools, learners in every link state, progress
     and the books.

   ```bash
   npm run db:refresh
   ```

6. **The app.**

   ```bash
   npm run dev
   ```

Every setting is required (`.env.example`, `npm run env:check`): the app
does not start without Supabase's.

### 1.3 Signing in as someone

Every seeded account's password is `driverush-local-1`, and every address
ends in `.test`. Open the sign-in sheet from the site's account button and
use email and password.

| To try             | Sign in as                                       | Then open                  |
| ------------------ | ------------------------------------------------ | -------------------------- |
| the staff console  | `su@driverush.test` or `admin@driverush.test`    | `/console`                 |
| a school owner     | `owner@heltz.test`                               | `/school`                  |
| a branch admin     | `cbd.admin@heltz.test` (Top Gear's invite waits) | `/school`                  |
| a big school       | `owner@kda.test` (full demo only)                | `/school`                  |
| a learner choosing | `chebet@learner.test`                            | `/account/schools`         |
| a learner who paid | `amina@learner.test`                             | `/model-town-board/levels` |

Your own su comes from `SEED_SU_EMAIL` (and optionally `SEED_SU_PASSWORD`)
in your gitignored .env.local file, read only by `npm run db:seed`. Staff
roles count on a password or Google session only: a session from an emailed
code (a password reset) gets "Sign in again" in the console
(`app/lib/console/gate.server.ts`).

**Google locally.** Put the "DriveRush" OAuth client's (the one client,
the same as production's, in the Google Cloud project `driverush`)
`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and
`SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in supabase/.env (gitignored, read by
`supabase/config.toml`) and restart the stack. The sign-in pages always offer
Google; without these keys its button fails locally.

### 1.4 Emails locally

Two kinds of email land in Mailpit at http://127.0.0.1:54724:

- **Sign-in codes** (confirm an email, replace a password): Supabase Auth
  sends them, from `supabase/templates/`.
- **DriveRush's own emails** (invites, hand-overs, deals, bank decisions,
  welcomes): the database queues them with the change and wakes the local
  Edge Function `notification-emails`, which sends them to Mailpit within
  seconds (`MAILPIT_URL` in `supabase/functions/.env`). What was queued:
  `select kind, to_email, state from outbound_emails order by created_at desc;`

- **Notification emails** (a student joined, a bank to check, a pass
  ending): the database queues them, the minute job wakes the local Edge
  Function `notification-emails`, and it sends them to Mailpit. Wait up to a
  minute, or call `select private.kick_notification_emails();` in Studio's
  SQL editor. See [notifications](../notifications.md).

While a school is in set-up, its admins are not emailed; they hear at
hand-over (`admin_hand_over_school` queues their invites).

### 1.5 Passes locally

Payments are mocked locally (owner, 2026-12-05). `npm run dev` starts the stand-in Paystack beside the app
(`scripts/dev.ts`), on `http://127.0.0.1:5751`, so passes are bought on
its plain "Fake Paystack" page and its signed webhooks land at once. The seeds' made-up subaccount codes
(`ACCT_demo_…`) work with it. Real test cards, test M-PESA and real
subaccounts are for Paystack's own test mode; driverush.ke takes real
money on the live key of DriveRush's Paystack business 2142058 (owner,
2026-12-15; [payments.md](payments.md#moving-paystack-business)).

- **The fake Paystack** (`e2e/support/fake-paystack.ts`) answers the few
  endpoints the `payments` function calls, with a checkout page that has
  Pay and Cancel, a signed webhook and payouts on demand. The site never
  calls it (nor Paystack): the local stack's `payments` function does, at
  `PAYSTACK_API_BASE` in `supabase/functions/.env`, honoured for a
  loopback address alone (`paystackBase`). There is one, on 5751, with one
  key (`sk_test_local_dev`), and its webhooks go to that function, as
  Paystack's go to the hosted one. The persona e2e uses `npm run dev`'s
  when it runs, else starts it; the `personas` launch configuration runs
  the matching app on 5739.

The full demo gives every demo school a made-up live bank (`ACCT_demo_…`),
and Petanns a second bank waiting for a check.

### 1.6 Things to know

- **The board reads schools once per 5 minutes.** The server keeps
  `board_schools()` in memory for `CATALOG_TTL_MS`
  (`app/lib/board/school-catalog.server.ts`). After a reseed, a published
  livery or a profile edit, restart the dev server or wait 5 minutes. A
  reseed gives every school a new id and removes the last run's folders from
  the bucket, so a stale list points at files that are gone: plain cars until
  it refreshes.
- **`db:reset` against `db:seed`.** A reset re-runs every migration (30
  seconds or more) and leaves only the test personas. `db:seed` empties the
  tables through Snaplet's `$resetDatabase` in about 6 seconds and builds
  the full demo. The console e2e needs the full demo (Kenya Driving
  Academy), so run `npm run db:seed -- --yes` after a reset.
- **The seed is local only.** `seed/src/guard.ts` refuses any address but
  loopback and any database where `private.is_local_stack()` is false.
- **A shared checkout.** Other sessions may use the same stack. A reset or a
  reseed changes every id under them.

## 2. Tests

| Command                  | What it runs                                                                                                | Needs             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- | ----------------- |
| `npm run check`          | typecheck, lint, format check, `docs:check`, unit tests                                                     | nothing           |
| `npm run test:pgtap`     | every file in `supabase/tests/database/`: the security manifest, guards, row level security, behaviour      | the stack         |
| `npm run test:db`        | pgTAP, then the Vitest `db` (`test/db/`) and `routes` (`test/routes/`) projects                             | the stack         |
| `npm run test:security`  | the pen test (`test/security/`): attacks on the routes, the API and the database                            | the stack         |
| `npm run test:e2e`       | Playwright in Chromium: the `app` project (`e2e/specs/`) and the `personas` project (`e2e/specs/personas/`) | the stack, seeded |
| `npm run db:advisors`    | Supabase's Security and Performance advisors; fails on any warning                                          | the stack         |
| `npm run db:lint`        | type-checks every function body in `public` and `private`                                                   | the stack         |
| `npm run db:diff:check`  | fails unless `supabase db diff` reports no changes                                                          | the stack         |
| `npm run db:types:check` | regenerates `app/database/types/database.ts` and fails if git sees a change                                 | the stack         |

- The `app` e2e project reuses a dev server already on 5730. The `personas`
  project always starts its own server on 5739 with passes on, and the
  stand-in Paystack on 5751 unless `npm run dev`'s runs
  (`e2e/support/env.ts`); the local stack's `payments` function asks the
  same one (`supabase/functions/.env`). Two e2e runs at once collide.
- Every suite removes the schools and accounts it made at the end
  (`test/support/leftovers.ts`): schools whose short names start `route-`,
  `sec-`, `e2e-` and the like, and accounts on `@routes.test`, `@vitest.test`,
  `@security.test` and `@e2e.test`. It refuses anything but the local stack.

**There is no CI** (owner, 2026-12-08). The pre-push hook (`.husky/pre-push`,
`scripts/prepush.ts`) runs `npm run check`, `db:diff:check`, `test:db` and
the smoke journeys (`e2e:smoke`) on this computer before a push
([deploying.md](../deploying.md#before-a-push-the-pre-push-hook)). The rest
of the table (the pen test, the advisors, `db:lint`, `db:types:check`,
every journey with `npm run e2e:all`) is run by hand before a big change.

## 3. Going live

One live DriveRush (owner, 2026-12-08): git `main` is https://driverush.ke,
one Supabase project and one Netlify site. A push to `main` goes live
through the native integrations: Supabase's GitHub integration applies the
new migrations (the course catalog and the notification kinds among
them) and deploys the Edge Functions; Netlify's Git deploy builds the site
and writes nothing to the database. `npm run setup:production`
fills in what they do not set. How it runs: [deploying.md](../deploying.md);
the first time, step by step: [launch-checklist.md](../launch-checklist.md).
The parts for the pictures and the money have their own lists:
[media.md](media.md#sending-the-liveries-to-the-live-project-one-time)
and [payments.md](payments.md#setting-it-up-for-real).

### 3.1 The Supabase project

Supabase's GitHub integration runs no seeds: nobody is seeded on the live
project. The baseline migration is live, so every schema change is a new
migration ([changing-things.md](changing-things.md#1-the-schema-change-loop))
and `npm run db:baseline` refuses. Auth's live settings (site URL, Resend
SMTP, Google), Realtime private channels only, the Edge Function's
secrets, the Vault secrets and the database jobs are set by
`npm run setup:production`
([deploying.md](../deploying.md#the-settings-npm-run-setupproduction)).

### 3.2 Netlify and the scheduled jobs

The settings are Netlify's environment variables, filled by
`npm run setup:production`.
Nothing is read at build time, so a changed setting needs only a redeploy
to restart the functions.

**The scheduled jobs** run in Supabase (pg_cron), not Netlify (owner,
2026-12-09; the table is in [deploying](../deploying.md), The scheduled
jobs). A payment still pending is asked about again by the Edge Function
`payments` half an hour after its checkout, two hours later, then daily
for a week (`payment-reconcile`, every quarter hour, calling only when one
is due); at ten past every hour the check against Paystack starts
(`payment-checks`): DriveRush's payouts, every school with money in
flight and Paystack's payments, as queued jobs the function works through
within minutes (`payment-queue`; [payments](payments.md#the-check-against-paystack-owner-2026-12-15));
Paystack's bank list is refreshed at 02:40 UTC (`payment-daily`); each
running pass's revenue for the day is earned at 02:50 (`ledger-recognise`,
plain SQL). Every part can run twice safely. To run a payment job by hand,
in the SQL editor:

```sql
select private.kick_payment_jobs('reconcile');  -- or 'daily', 'paystack'
select private.start_paystack_run('manual');     -- a check against Paystack now
```

### 3.3 Paystack and Resend

- **Paystack:** the live key of business 2142058 (Gonasi Systems trading
  as DriveRush, since 2026-12-15; before, "Gonasi" 1556840: see
  [payments.md](payments.md#moving-paystack-business)), its live webhook at
  the Edge Function `payments` (`/functions/v1/payments/webhook`) and
  callback URL `https://driverush.ke/pass/done`. A test key in production
  logs a warning at start. M-PESA and card
  ([payments.md](payments.md#setting-it-up-for-real)).
- **Resend:** the `driverush.ke` domain is verified; production has its
  key. Supabase's sign-up and password codes go through Resend's SMTP too. A
  failed email never undoes a change.

### 3.4 Staff

1. Sign up on the live site with a password (or Google).
2. Make that account the first su: `npm run make-su -- <email>`
   (`scripts/production/make-su.ts`). Then sign out and in again, so the
   new token carries the role, and set up the authenticator app.
3. Grant every other staff member from `/console/staff` (su only).

Nobody is seeded on the live project.

### 3.5 Schools

For each school, from the console ([console.md](console.md)):

1. **New school**, with no owner yet: it starts in set-up, hidden everywhere.
2. Profile and logo, branches and admins, from its Set-up list.
3. The livery: upload its folder on the Livery tab, or from a terminal, then
   **Publish** ([livery-generation.md](livery-generation.md)).

   ```bash
   npm run livery:publish <slug> -- --hosted
   ```

4. Its sponsorship period, if it sponsors.
5. **Hand over and go live** with the owner's email. The owner is emailed
   what is done and what is left.
6. The owner sends the bank and staff approve it
   ([payments.md](payments.md#a-schools-bank)).

A school is public only when it is active with a logo, a tagline or about
text, and an open branch (`private.is_active_school`).

### 3.6 After going live

The launch itself (integrations, settings, the su, the launch offer, the
webhook, Google and Resend) is [launch-checklist.md](../launch-checklist.md).
Then check:

- [ ] The board as a guest shows school cars, and the network panel shows
      school-media files answering `cache-control: max-age=31536000`.
- [ ] A new account confirms its email with a code from the live templates.
- [ ] Staff sign in with a password and with Google and reach `/console`.
- [ ] An owner's dashboard updates by itself when a student pays to join.
- [ ] One test-mode school pass settled once, the learner wore the
      school's cars, and Paystack shows the split.
- [ ] The first hourly check finishes (the latest row of
      `paystack_runs` has `finished_at`), and Finance's "In step with
      Paystack" says OK (or lists what to fix).
- [ ] Staff hear of a bank sent for review on the bell and by email, and
      the email's "Stop these emails" link opens the stop page.
- [ ] `select jobname, schedule from cron.job;` lists `notification-emails`,
      `notify-daily` and `prune-notifications`.
- [ ] The first live payout matches the bank statement (settlement units
      are read as subunits and are not yet confirmed).
- [ ] `/pass` shows KES 10 with KES 1,200 struck out (the launch offer
      in `/console/pricing`). Without it a learner pays the list price.
- [ ] Once the live key is in: one real own pass paid with M-PESA at the
      offer price (Paystack's smallest KES charge is checked here, not in
      code); business verified (KYC), split payments on, the live webhook
      URL set.
- [ ] Supabase: Realtime "Allow public access" off.
- [ ] Netlify holds the real Meta and TikTok pixel ids.
- [ ] The course catalog loaded: `select count(*) from public.catalog_levels;`
      matches `supabase/catalog/catalog.json`.

## 4. Watching it

- **The console overview** (`/console`) leads with what needs someone: banks
  waiting for a check, schools in set-up.
- **Payments** (`/console/payments`): every payment, the month totals, the
  banks to check. **Finance** (`/console/finance`): the journal, the trial
  balance, payouts checked against their sales, the nightly check against
  Paystack ("In step with Paystack", with Check now), and the months. A su closes
  a month from Finance, Periods; nothing is dated in a closed month after
  that, and a late event posts in the open one.
- **Netlify function logs** (the project's Logs, Functions). The lines worth a search:

| Line                                                         | Means                                                                |
| ------------------------------------------------------------ | -------------------------------------------------------------------- |
| `[email] failed:` (the `notification-emails` function)       | Resend or Mailpit refused one email; it is tried again               |
| `[emails] <kind> <id>:` (the `notification-emails` function) | one of DriveRush's own emails was not sent; tried again, five times  |
| `[webhook] settle refused` (the `payments` function)         | Paystack says paid, our side refused (an amount mismatch, say)       |
| `[webhook] refund not found at Paystack`                     | a refund event Paystack's own list does not confirm; nothing changed |
| `[payouts] …`, `[reconcile] …` (the `payments` function)     | the payment jobs met something they could not record or settle       |
| `[check] …` (the `payments` function)                        | the check could not read Paystack or record itself                   |
| `board_schools could not be read`                            | the server's school list failed; pages show plain cars               |

- **Postgres logs.** `[school-broadcast]` warnings mean a realtime message
  failed; the write that caused it still went through. `[notify] email
queue:` and `[notify] realtime:` mean a notification's email or live
  message failed; the notification and the change were still saved.
- **Edge Function logs** (Supabase dashboard, Edge Functions,
  `notification-emails`). `[notification-emails] settings missing or wrong:`
  names the secrets to set; `ack:` lines are a send it could not record.
- **The email queue.** `select * from pgmq.metrics('notification_emails');`
  shows how many wait. `select * from cron.job_run_details order by
start_time desc limit 20;` shows each job's last runs.

## 5. Troubleshooting

**The board shows plain cars.**
The board found no live livery it may show. In order:

1. Is there one? Production before the cutover, or a local stack after
   `npm run db:reset` alone, has none. Locally, run `npm run db:seed` or
   `npm run livery:publish <slug> -- --live`.
2. Is the school public? A school in set-up, suspended, or without a logo,
   profile text and an open branch is left out of `board_schools()`.
3. Is the list stale? The server keeps it 5 minutes and the CDN keeps
   `/api/board-schools` as long; an installed app refreshes after 10. Wait,
   or restart the dev server.
4. Is the learner's tier right? It follows the pass they chose to play
   (`my_entitlement()`). On their own pass, or with none, sponsor schools
   take turns; on a school's pass with it running they see only that
   school, and nothing of it while the school is not public. An invite or
   an ended school pass shows no school cars.

**The site's picture of the board is old.**
The course card, the home picture and the social cards are fixed files in
`public/og/`, with plain cars, the same for every school and on every
environment (owner, 2026-12-05). Redraw them with `npm run build:og` (dev
server running) and bump their `?v=` (`app/lib/og-cards.ts`,
`app/lib/board/poster.ts`). No school's livery is ever in them.

**A school does not show on the site or the board.**
It is not ready. The owner's "Get your school ready" list and the console's
Set-up list say what is missing: a logo, a tagline or about text, an open
branch, or the hand-over itself. `private.is_active_school` decides;
`app/database/schools/readiness.ts` says the same to the pages.

**A learner was added but the school cannot see them.**
An add is an invite, and a learner joins only by paying the school's pass
(owner, 2026-11-30): from the email's button, the bell's "(school)
invites you", or Join in the account menu or on `/account/schools`, all of
which open `/pass?invite=`. Signing up
joins nothing by itself. Until they pay the school sees "Waiting for them".
A learner who said no thanks also shows as waiting: that answer is theirs
alone (`school_invite_declines`). An invite lapses 7 days after it was last
sent; **Email again** renews it, up to 5 times and 10 minutes apart. If Join
says the school is not taking payments, the school is not public yet or has
no live bank.

**A learner's progress looks gone, or every level is locked.**
Each pass keeps its own board progress, and the app loads the one the
learner chose (`MyPasses` in the account menu, "Playing on" above the
levels). Progress made on one school's pass is not on their own, and the
reverse. A pass that ended opens view only: every level is walled, with
"Renew it" and "Use my own progress". Signs, the streak and the test date
are shared by every pass.

**Someone was added to a team but is not on it.**
Every owner and admin invite waits for the person's yes (owner,
2026-11-30), account or not, and signing up joins nothing. They accept on
`/school` or from the school switcher. A "Declined" on the Team page is
their answer.

**Emails do not arrive.**

- **Sign-in codes:** Supabase Auth sends these, not DriveRush. Check the
  project's SMTP settings and templates, and Auth's own rate limits.
- **DriveRush's emails:** `select kind, state, created_at, sent_at from
outbound_emails where to_email = '<address>'` (the SQL editor). `queued`
  means the function has not sent it yet: its logs (`[emails]`, `[email]`)
  and `pgmq.metrics('outbound_emails')`; a refusal usually means
  `EMAIL_FROM` is not on a domain verified in Resend. `failed` was tried
  five times.
- **Notification emails:** is the person's email switch on for that kind
  (`/account/notifications/settings`; several kinds are in the app only by
  default)? Then the queue: `pgmq.metrics('notification_emails')`. A queue
  that grows means the minute job cannot reach the function: check the Vault
  secrets `functions_url` and `notification_emails_secret`
  (`private.set_job_secret`, set by `npm run setup:production`) and the function's logs. A
  notification whose `email_state` is `failed` was tried five times.
- **Admins of a school in set-up** are emailed only at hand-over, on purpose.
- **Locally:** Mailpit at http://127.0.0.1:54724, and `MAILPIT_URL` in
  `supabase/functions/.env`.

**Paystack's webhook answers 401 or 503.**
401: the signature did not match. `x-paystack-signature` is checked against
the secret key (Paystack has no separate webhook secret). A test key on a
live webhook, or the reverse, or one business's key on the other's
webhook, fails every time (`verifySignature` in
`supabase/functions/_shared/paystack/client.ts`, run by the `payments`
function with its own `PAYSTACK_SECRET_KEY`). A missed webhook is not
lost: `/pass/done` asks too, the reconcile job within the quarter hour,
and settling is
idempotent.

**A learner paid but the pass did not open.**
Look for `[webhook] settle refused` with the `dr_` reference in the
`payments` function's logs. The
amounts are fixed when the checkout starts, so a mismatch means the
payment's amount at Paystack differs from ours. The payment shows on the
console's Payments page.

**A bank is waiting.**
The console overview counts banks to check. Call the school and compare the
account with their bank letter, then approve or turn it down on the school's
Payments tab. The live bank keeps being paid while a change waits; a school
with no live bank takes no payments.

**A dashboard does not update by itself.**
The school dashboard and the console listen on private topics
(`school:<id>`, `console`) through `app/lib/realtime/use-live-revalidate.ts`,
and fall back to a poll every 60 seconds while realtime is down. If changes
show only after a minute, realtime is not connecting: check that "Allow
public access" is off and the policy on `realtime.messages`
(`supabase/schemas/realtime/school_broadcasts.sql`) is in place. Only tables
with a trigger in that file broadcast at all.

**"The local Supabase stack is not running".**
Docker or OrbStack is not running, or the stack is stopped. Start Docker,
then the stack. "Address already in use" on a stack port means another
container holds it.

```bash
npm run db:start
```

**Snaplet says the client is out of date, or a column is unknown.**
The schema changed since the last sync.

```bash
npm run db:refresh
```

**Signed in, but pages act as if the account is new.**
A reset or a reseed removed the account the browser's session belongs to,
and made a new one with a new id. Sign out (or clear the site's data for
localhost:5730) and sign in again.

**The console says "Sign in again".**
The session came from an emailed code (a password reset), which never
counts for staff. Sign in with a password or Google.

**A logo upload fails.**
The server needs `SUPABASE_SECRET_KEY`. A file must be WebP, PNG or
JPEG and at most 5 MB; SVG is refused.

**A payment job answers 401 or 500** (`net._http_response`, or the
`payments` function's logs). 401: the Vault's `payment_jobs_secret` and
the function's `PAYMENT_JOBS_SECRET` differ; run `npm run setup:production`,
which sets both. 500 with `settings`: a project secret is missing
(`PAYSTACK_SECRET_KEY`, `PAYMENT_JOBS_SECRET`, `SITE_URL`); the log names
it.

**A checkout, bank or refund says "Something went wrong" or "Paystack did
not answer".** The site asks the `payments` function (`/checkout`,
`/bank-request`, `/bank-set`, `/bank-review`, `/bank-status`, `/refund`)
with the person's session; its logs say what Paystack answered. A bank
picker that finds nothing, or "Pick your bank from the list":
`public.paystack_banks` is empty until the daily job has run once
(`select private.kick_payment_jobs('daily')` fills it).

**A school's first payout never arrives.** Paystack holds a new
subaccount's first payout until someone presses Verify on its dashboard
(Subaccounts). The console's Payments tab shows "not verified at Paystack
yet" with the link.

**`db:diff:check` reports changes, or `db:types:check` fails.**
A migration or the types are behind the schema files: run the loop in
[changing-things.md](changing-things.md#1-the-schema-change-loop).

**The persona e2e fails to start.**
Something else holds 5739 (another e2e run, or the `personas` launch
configuration), or 5751 is held by something that is not the stand-in
Paystack. Stop it and run again.
