# Operations and troubleshooting

**Audience: developers and whoever is on call.** Running the schools platform
locally, testing it, taking it live once, watching it, and fixing it. For
what each page does, read [console.md](console.md); for the money and the
pictures, [payments.md](payments.md) and [media.md](media.md).

## 1. Local development

### 1.1 Ports

DriveRush keeps to its own block of ports, so it can run beside other
projects' stacks.

| Port                  | What                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------- |
| 5730                  | the dev server (`npm run dev`; pinned with `strictPort` in `vite.config.ts`)           |
| 5731, 5732            | second dev servers (`dev-alt`, `dev-cars`, and `dev-passes` on 5731)                   |
| 5738, 5739            | the persona e2e run: the fake Paystack and its own app server, started by Playwright   |
| 5740 to 5742          | built previews (`built`, `built-alt`, `built-3`), serving `./build`                    |
| 54721                 | Supabase API (the `SUPABASE_URL` locally)                                              |
| 54722                 | Postgres                                                                               |
| 54723                 | Supabase Studio                                                                        |
| 54724                 | Mailpit, the local mail catcher (http://127.0.0.1:54724)                               |
| 54720, 54727 to 54729 | the shadow database, analytics, the edge inspector and the pooler (the last three off) |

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
   templates and the access token hook.

   ```bash
   npm run db:start
   ```

4. **Settings.** Copy `.env.example` to `.env`, then copy `API_URL`,
   `PUBLISHABLE_KEY` and `SERVICE_ROLE_KEY` from the stack into
   `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and
   their `VITE_` twins. Set `SESSION_SECRET` and `HONEYPOT_SECRET` to 32 or
   more random characters each: flash toasts and every server form need them.

   ```bash
   npx supabase status -o env
   ```

5. **Data.** Pick a tier (`seed/README.md` has the whole table):
   - `npm run db:reset` rebuilds the database from the migrations and runs
     `supabase/seeds/local_demo.sql`: the test personas (2 schools, 11
     people) and no liveries, so the board shows plain cars.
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

A build without the `VITE_SUPABASE_*` settings has accounts off: no sign-in,
no dashboards, plain cars.

### 1.3 Signing in as someone

Every seeded account's password is `driverush-local-1`, and every address
ends in `.test`. Open the sign-in sheet from the site's account button and
use email and password.

| To try             | Sign in as                                    | Then open                  |
| ------------------ | --------------------------------------------- | -------------------------- |
| the staff console  | `su@driverush.test` or `admin@driverush.test` | `/console`                 |
| a school owner     | `owner@heltz.test`                            | `/school`                  |
| a branch admin     | `cbd.admin@heltz.test`                        | `/school`                  |
| a big school       | `owner@kda.test` (full demo only)             | `/school`                  |
| a learner choosing | `chebet@learner.test`                         | `/account/schools`         |
| a learner who paid | `amina@learner.test`                          | `/model-town-board/levels` |

Your own su comes from `SEED_SU_EMAIL` (and optionally `SEED_SU_PASSWORD`)
in your gitignored .env.local file, read only by `npm run db:seed`. Staff
roles count on a password or Google session only: a session from an emailed
code (a password reset) gets "Sign in again" in the console
(`app/lib/console/gate.server.ts`).

**Google locally.** Put the dev OAuth client's
`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and
`SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in supabase/.env (gitignored, read by
`supabase/config.toml`), set `VITE_AUTH_GOOGLE=on` in `.env`, and restart the
stack. Without them the sheet offers email and password alone.

### 1.4 Emails locally

Two kinds of email land in Mailpit at http://127.0.0.1:54724:

- **Sign-in codes** (confirm an email, replace a password): Supabase Auth
  sends them, from `supabase/templates/`.
- **DriveRush's own emails** (invites, hand-overs, bank decisions, month
  reminders): `app/lib/email/send.server.ts` sends them to `MAILPIT_URL`
  while `RESEND_API_KEY` is empty. With neither set, nothing is sent and the
  server logs `[email] not sent (no RESEND_API_KEY)`.

While a school is in set-up, its admins are not emailed; they hear at
hand-over (`emailHeldInvites` in `app/lib/school/action.server.ts`).

### 1.5 Passes locally

Passes are off until `VITE_PASSES=on` (a build-time switch) and a
`PAYSTACK_SECRET_KEY` is set.

- **`dev-passes`** in `.claude/launch.json` runs the dev server on 5731 with
  passes on and a placeholder key: the pages and the paywall work, every
  Paystack call fails.
- **Real test mode.** Put your own `sk_test_` key in `.env` and run a tunnel
  to the dev server for the webhook. The rehearsal is in
  [payments.md](payments.md#setting-it-up-for-real).
- **The fake Paystack** (`e2e/support/fake-paystack.ts`) answers the few
  endpoints the app calls, with a checkout page that has Pay and Cancel, a
  signed webhook and payouts on demand. The app talks to it only through
  `PAYSTACK_API_BASE`, which `app/lib/payments/paystack.server.ts` honours
  for a loopback address alone. The persona e2e starts it on 5738; the
  `personas` launch configuration runs the matching app on 5739.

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
  project always starts its own server on 5739 with passes on, the fake
  Paystack on 5738 and a nightly job secret (`e2e/support/env.ts`), so two
  e2e runs at once collide.
- Every suite removes the schools and accounts it made at the end
  (`test/support/leftovers.ts`): schools whose short names start `route-`,
  `sec-`, `e2e-` and the like, and accounts on `@routes.test`, `@vitest.test`,
  `@security.test` and `@e2e.test`. It refuses anything but the local stack.

**CI** (`.github/workflows/ci.yml`) runs three jobs on every pull request and
push to main:

- **static:** typecheck, lint, format check, `docs:check`, unit tests.
- **database:** starts the stack, then pgTAP, an empty `db diff`, current
  types, the advisors, `db:lint`, the db and route suites, the pen test, the
  full demo seed (`db:sync`, `seed:typecheck`, `db:seed -- --yes`), and pgTAP
  with the db and route suites again on the seeded database.
- **e2e:** starts the stack, seeds the full demo, builds with
  `VITE_PASSES=on` and runs `npm run test:e2e` against the build. A failed
  run keeps the Playwright report for 7 days.

## 3. Going live (the hosted cutover)

This happens once. Until it does, production has accounts off and the board
shows plain cars. The parts for the pictures and the money have their own
lists: [media.md](media.md#the-hosted-cutover-one-time) and
[payments.md](payments.md#setting-it-up-for-real). This is the whole order.

### 3.1 The Supabase project

1. **Create the project** in the Supabase dashboard, in the region nearest
   Kenya.
2. **Push the schema.** `supabase/migrations/` holds two files: the baseline
   (every schema file, the `school-media` bucket included) and the reference
   plans. `supabase db push` runs no seeds; never pass `--include-seed`.

   ```bash
   npx supabase link --project-ref <project-ref>
   ```

   ```bash
   npx supabase db push
   ```

   From here on, every schema change is a new migration
   ([changing-things.md](changing-things.md#1-the-schema-change-loop)), and
   `npm run db:baseline` is never run again.

3. **Auth, URLs.** Site URL `https://driverush.ke`; redirect URLs
   `https://driverush.ke/**` (Google returns to `/auth/callback`).
4. **Auth, email.** Confirm email on, 6-digit codes, passwords of 8 or more
   with letters and digits, as in `supabase/config.toml`. Paste the three
   templates from `supabase/templates/` (`confirmation.html`, `recovery.html`,
   `magic_link.html`) with the subjects in `config.toml`. Set a custom SMTP
   sender (Resend offers one), because the built-in sender is only for
   trying a project out.
5. **Auth, the hook.** Turn on the custom access token hook and point it at
   `public.custom_access_token_hook`. Without it no session carries a
   `user_role`, and nobody reaches the console.
6. **Auth, Google.** Paste the prod OAuth client's keys into the Google
   provider, add `https://<project-ref>.supabase.co/auth/v1/callback` to that
   client in Google Cloud, and publish its consent screen (it needs the
   Branding page first).
7. **Auth, safety.** Turn on leaked password protection, and settle the MFA
   options, so the hosted advisors stay clean
   (`supabase/schemas/README.md`).
8. **Realtime.** Turn "Allow public access" off: only private channels.
9. **Storage.** The `school-media` bucket comes with the baseline
   (`supabase/schemas/storage/school_media_bucket.sql`). Leave image
   transformation off: it is billed per request.
10. **The API.** Expose the `public` schema only, as `config.toml` does.

### 3.2 Vercel

Set these in Production. `VITE_` settings are read at build time, so
changing one needs a redeploy.

| Setting                                                     | Value                                                                   |
| ----------------------------------------------------------- | ----------------------------------------------------------------------- |
| `SUPABASE_URL`, `VITE_SUPABASE_URL`                         | the project URL                                                         |
| `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PUBLISHABLE_KEY` | the publishable key                                                     |
| `SUPABASE_SERVICE_ROLE_KEY`                                 | the service role key (server only: logos, webhooks, the nightly job)    |
| `VITE_AUTH_GOOGLE`                                          | `on`                                                                    |
| `SESSION_SECRET`, `HONEYPOT_SECRET`                         | 32 or more random characters each                                       |
| `APP_ORIGIN`                                                | `https://driverush.ke` (every email link and Paystack's return address) |
| `CRON_SECRET`                                               | 16 or more characters, for `/api/cron/nightly`                          |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`            | live keys (test keys in Preview)                                        |
| `RESEND_API_KEY`, `EMAIL_FROM`, `STAFF_ALERT_EMAIL`         | the Resend key, a sender on the verified domain, where bank alerts go   |
| `VITE_PASSES`                                               | empty until launch day, then `on`                                       |

Never set `MAILPIT_URL` or `PAYSTACK_API_BASE` in Vercel.

**The nightly job.** `vercel.json` has Vercel Cron call `/api/cron/nightly`
at 03:00 UTC (06:00 in Nairobi) with `Authorization: Bearer <CRON_SECRET>`.
It sends the month-ending reminders, imports Paystack's payouts of the last
7 days and earns each running pass's revenue for the day
(`app/routes/api/cron.nightly.ts`). Every part can run twice safely. To run
it by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://driverush.ke/api/cron/nightly
```

### 3.3 Paystack and Resend

- **Paystack:** live keys, the webhook URL
  `https://driverush.ke/api/webhooks/paystack`, M-PESA and card, then a
  test-mode rehearsal ([payments.md](payments.md#setting-it-up-for-real)).
- **Resend:** verify the `driverush.ke` domain, then set the three settings
  above. A failed email never undoes a change.

### 3.4 Staff

1. Sign up on the live site with a password (or Google).
2. Make that account the first su in the SQL editor: a row in
   `public.user_roles` with role `driverush_su`. Then sign out and in again,
   so the new token carries the role.
3. Grant every other staff member from `/console/staff` (su only).

Nobody is seeded on a hosted project.

### 3.5 Schools

For each school, from the console ([console.md](console.md)):

1. **New school**, with no owner yet: it starts in set-up, hidden everywhere.
2. Profile and logo, branches and admins, from its Set-up list.
3. The livery: upload its folder on the Livery tab, or from a terminal, then
   **Publish** ([media.md](media.md#making-or-changing-a-schools-livery)).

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

### 3.6 Go-live checklist

- [ ] The board as a guest shows school cars, and the network panel shows
      school-media files answering `cache-control: max-age=31536000`.
- [ ] A new account confirms its email with a code from the live templates.
- [ ] Staff sign in with a password and with Google and reach `/console`.
- [ ] An owner's dashboard updates by itself when a student joins.
- [ ] The test-mode rehearsal settled one payment once and Paystack shows
      the split.
- [ ] The first nightly run answers `{ ok: true }` in the Vercel logs.
- [ ] The first live payout matches the bank statement (settlement units
      are read as subunits and are not yet confirmed).
- [ ] Set `VITE_PASSES=on` and redeploy, once the site's "free" copy is
      changed.

## 4. Watching it

- **The console overview** (`/console`) leads with what needs someone: banks
  waiting for a check, schools in set-up.
- **Payments** (`/console/payments`): every payment, the month totals, the
  banks to check. **Finance** (`/console/finance`): the journal, the trial
  balance, payouts checked against their sales, and the months. A su closes
  a month from Finance, Periods; nothing is dated in a closed month after
  that, and a late event posts in the open one.
- **Vercel function logs.** The lines worth a search:

| Line                                             | Means                                                                |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| `[email] not sent (no RESEND_API_KEY)`           | the server has no email settings                                     |
| `[email] failed:`                                | Resend or Mailpit refused one email; the change was still saved      |
| `paystack webhook: settle refused`               | Paystack says paid, our side refused (an amount mismatch, say)       |
| `paystack webhook: refund not found at Paystack` | a refund event Paystack's own list does not confirm; nothing changed |
| `[ledger] payouts:`                              | the nightly payout import found something it could not match         |
| `board_schools could not be read`                | the server's school list failed; pages show plain cars               |

- **Postgres logs.** `[school-broadcast]` warnings mean a realtime message
  failed; the write that caused it still went through.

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
4. Is the learner's tier right? A paid learner with no school sees sponsor
   schools take turns; a learner linked to a school sees only that school,
   and nothing of it while the school is not public.

**A school does not show on the site or the board.**
It is not ready. The owner's "Get your school ready" list and the console's
Set-up list say what is missing: a logo, a tagline or about text, an open
branch, or the hand-over itself. `private.is_active_school` decides;
`app/database/schools/readiness.ts` says the same to the pages.

**A learner was added but the school cannot see them.**
An add is an invite. A learner with an account says yes from
`/account/schools` or the account menu; only a new sign-up with exactly one
school waiting starts on its own. An invite lapses 30 days after it was last
sent; **Email again** renews it, up to 5 times and 10 minutes apart.

**Emails do not arrive.**

- **Sign-in codes:** Supabase Auth sends these, not DriveRush. Check the
  project's SMTP settings and templates, and Auth's own rate limits.
- **DriveRush's emails:** search the logs for `[email]`. No key means
  nothing is sent; a refusal usually means `EMAIL_FROM` is not on a domain
  verified in Resend.
- **Admins of a school in set-up** are emailed only at hand-over, on purpose.
- **Locally:** Mailpit at http://127.0.0.1:54724, and `MAILPIT_URL` in `.env`.

**Paystack's webhook answers 401 or 503.**
503: the server has no `PAYSTACK_SECRET_KEY`, so payments are off. 401: the
signature did not match. With `PAYSTACK_WEBHOOK_SECRET` set, the timestamped
`Paystack-Signature` header is checked against it and must be recent; without
it, `x-paystack-signature` is checked against the secret key. A test key on a
live webhook, or the reverse, fails every time
(`verifySignature` in `app/lib/payments/paystack.server.ts`). A missed
webhook is not lost: `/pass/done` asks Paystack too, and settling is
idempotent.

**A learner paid but the pass did not open.**
Look for `paystack webhook: settle refused` with the `dr_` reference. The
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
The server needs `SUPABASE_SERVICE_ROLE_KEY`. A file must be WebP, PNG or
JPEG and at most 5 MB; SVG is refused.

**The nightly job answers 401.**
`CRON_SECRET` is missing, shorter than 16 characters, or different from the
one Vercel Cron sends.

**`db:diff:check` reports changes, or `db:types:check` fails.**
The baseline or the types are behind the schema files: run the loop in
[changing-things.md](changing-things.md#1-the-schema-change-loop).

**The persona e2e fails to start.**
Something else holds 5738 or 5739 (another e2e run, or the `personas`
launch configuration). Stop it and run again.
