# Deploying: how a change goes live

**Audience: whoever ships a change.** There is one live DriveRush and local
development, nothing between (owner, 2026-12-08). Git `main` is
https://driverush.ke: one Supabase project and one Netlify site (owner,
2026-12-13). The
native integrations do the deploys; there is no CI and no staging. The
first-time list is [launch-checklist.md](launch-checklist.md).

`main` is also the only branch kept (owner, 2026-12-09): work is committed
on `main` and pushed to `main`, small fixes straight there. There is no
`staging` branch. A bigger piece of work may branch off `main`; it merges
back into `main` and the branch is deleted, here and on GitHub.

| What         | Where                                                              |
| ------------ | ------------------------------------------------------------------ |
| The site     | Netlify project `driverush-ke` (team `dalin-s-team`), from `main`  |
| The database | Supabase project `PROD - driverush` (`uknkeasnhufgbpmxpcss`), Free |
| Local        | `npm run dev` on the local stack (`npm run db:start`)              |

## How a push to main goes live

Pushing `main` starts up to three things at once, in no set order:

1. **Supabase's GitHub integration** (project Settings, Integrations,
   GitHub; production branch `main`) applies every new file in
   `supabase/migrations`, deploys the Edge Function declared in
   `supabase/config.toml` (`notification-emails`) and the storage buckets.
   Its log: the project's Branches page, "View logs". It never reads
   `supabase/schemas/`: only committed migrations reach the live database.
2. **Netlify's Git deploy** (`apps/web/netlify.toml`: `main` only, no deploy
   previews or branch deploys) runs the web app's build (`npm run build
--workspace=@workspace/web`), which only builds the site. The repo is a
   workspace (`docs/live/monorepo.md`): Netlify's base directory is the root,
   where npm installs every workspace, and its package directory is `apps/web`
   (Project configuration, Build and deploy, Build settings); the paths in
   `netlify.toml` are from the root. The build writes nothing to the database
   (owner, 2026-12-09). The course catalog and the notification kinds are
   migrations (`supabase/migrations/*_catalog.sql`,
   `*_notification_kinds.sql`), applied by step 1.
   `@netlify/vite-plugin-react-router` (`vite.config.ts`) wraps the server in
   one Netlify Function; the prerendered pages and the browser's files in
   `apps/web/build/client` are served before it. The settings, the Supabase
   keys among them, are Netlify's environment variables
   (Project configuration, Environment variables), filled by
   `npm run setup:production`; `SUPABASE_SECRET_KEY` is a secret value.
3. **Cloudflare's Workers Builds** builds and deploys `apps/live` to
   live.driverush.ke when the push touches `apps/live/`, `packages/` or the
   root's `package.json` or lockfile (`npm run deploy:live`). Its settings
   and log: [live/operations.md](live/operations.md), Deploying.

A change whose code needs a new column: push the migration first, then the
code, or "Trigger deploy" in Netlify once Supabase's log says the migration
ran.

## Before a push: the pre-push hook

`npm install` sets up husky; `.husky/pre-push` runs `npm run prepush`
(`scripts/prepush.ts`), and the push stops on the first failure:

1. the migrations are append-only (one `origin/main` has is never edited:
   it ran on the live project, and Supabase never runs one twice);
2. `npm run check`;
3. on the local stack: `npm run db:diff:check` (the migrations build
   exactly `supabase/schemas`), `npm run test:db`, `npm run test:security`
   (who may read, write and pay what, through the app and the API), and
   `npm run e2e:smoke` (the journeys tagged `@smoke`).

A push of docs only (owner, 2026-12-18) skips all of that: when every file
it changes against `origin/main` is under `docs/` or is a `.md` (never an
`.mdx`: lessons and help guides are built), the hook runs `npm run docs:check`
and Prettier on those files and lets it through in seconds
(`scripts/push-scope.ts`). Anything else, or no `origin/main` to compare
with, runs every check. Nothing deploys from such a push either: Netlify's
ignore rule and the live app's build watch paths leave docs out.

The journeys start their own app in test mode. When port 5730 is taken
(`npm run dev` there runs in development, where the ad consent bar covers
the phone's buttons) they take the first free port from 5732 to 5738;
`E2E_PORT` picks one by hand. The checks take minutes while git holds its
connection to GitHub open, so `npm install` (`scripts/git-setup.mjs`) sets
this checkout's `core.sshCommand` to send SSH keepalives; without them
GitHub closes the connection and the push fails after every check passed.

The full set of journeys is `npm run e2e:all`, by hand, before a big
change. Who is covered: [testing.md](testing.md).

## A schema change

Edit `supabase/schemas/` (the source of truth), then
`npm run db:diff -- <name>` writes the migration from the difference. Read
it, `npm run db:reset`, `npm run db:gen-types`, `npm run db:sync`,
`npm run test:db`. Commit both. The baseline
(`supabase/migrations/20261124080000_baseline.sql`) is live and never
rebuilt: `npm run db:baseline` refuses. House rules:
`supabase/schemas/README.md`.

## The settings: `npm run setup:production`

What the integrations do not set, `scripts/production/setup.ts` does, from
the Terminal panel. It asks for a Supabase access token and a Netlify
personal access token (typed hidden, never saved), then:

- **Netlify**: the Supabase keys (read from Supabase), and makes `SESSION_SECRET`, `HONEYPOT_SECRET`,
  `EMAIL_TOKEN_SECRET`, `NOTIFICATION_EMAILS_SECRET` and the web push
  pair `VAPID_KEYS` (its public half is `VAPID_PUBLIC_KEY`) the
  first time (never remade: a new `SESSION_SECRET` signs everyone out, a
  new `EMAIL_TOKEN_SECRET` breaks every "Stop these emails" link sent, a
  new VAPID pair leaves every phone that allowed notifications deaf);
  asks once for what the owner gives (Paystack, Resend, Google's client,
  PostHog, GA, the two pixels: `GIVEN` in `scripts/production/project.ts`)
  and keeps it in Netlify; sets `APP_ENV=production` and `APP_ORIGIN`. The
  whole set passes `app/lib/env/schema.ts` before anything is written.
- **Supabase**, once the first push has run the migrations: Realtime
  private channels only, the project secrets (the Edge Function's, with
  `VAPID_KEYS` and `VAPID_SUBJECT`, and the
  three Auth reads: `RESEND_SMTP_PASSWORD`, `GOOGLE_OAUTH_CLIENT_ID`,
  `GOOGLE_OAUTH_SECRET`), the catalog, the Vault secrets and the database
  jobs; last, `supabase config diff` of the live Auth settings against
  `supabase/config.toml` (nothing, or what the next push will change).

Run it again whenever a given value changes. A value
to replace: delete it in Netlify and run setup. A new setting the site reads
goes in `app/lib/env/schema.ts`, `.env.example` and `siteSettings`
(`scripts/production/project.test.ts` fails until it is there).

## Auth settings come from git

Owner, 2026-12-08: git is the source of truth. Supabase's GitHub
integration applies `supabase/config.toml`'s `db`, `api`, `auth` and
`storage` sections to the live project on every push to `main`, because
the file's `[remotes.production]` block names the project
(`uknkeasnhufgbpmxpcss`). An email template, a subject, a redirect URL or
a rate limit goes live by pushing it; a setting changed in Supabase's
dashboard is put back by the next push.

Everything above the block is the local stack's. Every setting that must
differ live (the site URL and redirects, one code email a minute, Resend
SMTP, Google with its nonce checked) is overridden in the block, and
`scripts/production/config.test.ts` reads the file the way the
integration does and fails if a local value (a localhost URL, Mailpit,
the skipped nonce check) would go live. Its secrets are `env()`, read from
the project's secrets, which `npm run setup:production` sets from Netlify:
never a value in the file (the repo is public). A new secret there needs a
line in `authSecrets` (`scripts/production/project.ts`), and setup run
once before the push that reads it.

The functions' local values live in `supabase/functions/.env`, never in
`config.toml`'s `[edge_runtime.secrets]`: the integration would push them
live too.

**Payments.** Production takes real money on the live key (`sk_live_`) of
Paystack business 2142058, Gonasi Systems trading as DriveRush (owner,
2026-12-15; before, the Starter Business "Gonasi", 1556840: see
[payments](schools/payments.md#moving-paystack-business)). Its live webhook is `https://uknkeasnhufgbpmxpcss.supabase.co/functions/v1/payments/webhook` (the Edge Function `payments`, owner
2026-12-09: every Paystack call is Supabase's, and its key is a Supabase
project secret only, never in Netlify), its live
callback URL `https://driverush.ke/pass/done`, its checkout logo the
DriveRush icon. Moving to another business is `npm run setup:production`
with its `sk_live_` key (Enter keeps the one Supabase has), its webhook and
callback URL, a migration recording the switch in `paystack_businesses`,
and every school's bank set again there (a subaccount belongs to one
business). The app still takes a `sk_test_` key in
production (the server logs it at start: no real money moves) and refuses
`sk_live_` anywhere else. Paystack signs webhooks with the secret key
itself (`x-paystack-signature`). Local development never calls Paystack:
`npm run dev` pays on the stand-in (`e2e/support/fake-paystack.ts`).

**The first su**: sign up on driverush.ke, then `npm run make-su -- <email>`
(`scripts/production/make-su.ts`). The next sign-in asks for an
authenticator app, then the console opens.

**The scheduled jobs** are Supabase's, not the site's (owner, 2026-12-09:
Supabase does the work, the site presents). pg_cron runs them
(`private.setup_jobs`, which the migration that added them also runs);
their address and bearer secrets are in Vault, set by
`npm run setup:production`. Times are UTC:

| Job                   | When         | What                                                                                                                              |
| --------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `notification-emails` | every minute | wakes the `notification-emails` function, only when emails wait                                                                   |
| `payment-reconcile`   | every 15 min | wakes the `payments` function (`/jobs`, reconcile) only when a pending payment is due a check: 30 min, 2 h, then daily for a week |
| `payment-checks`      | :10 hourly   | SQL: starts the check against Paystack as queued jobs (`private.start_paystack_run`; the first after 05:00 Nairobi reads a week)  |
| `payment-queue`       | every minute | wakes the `payments` function (`/jobs`, queue) only while the check's jobs wait (pgmq `paystack_jobs`)                            |
| `payment-daily`       | 02:40        | the `payments` function refreshes Paystack's Kenyan banks for the bank forms                                                      |
| `ledger-recognise`    | 02:50        | SQL: the day's revenue (`private.ledger_recognise`)                                                                               |
| `notify-daily`        | 03:00        | SQL: passes ending, quiet and ready students                                                                                      |
| `progress-nightly`    | 03:10        | SQL: stale summaries, old events (in batches), yesterday's numbers                                                                |
| `prune-job-history`   | 03:20        | SQL: pg_cron's run log past a week                                                                                                |
| `notify-follow-ups`   | 15:00        | SQL: the learners' and owners' follow-ups                                                                                         |
| `notify-weekly`       | Monday 05:00 | SQL: the owners' weekly report                                                                                                    |
| `prune-notifications` | 00:30        | SQL: old notifications                                                                                                            |

Only the two kicks call an Edge Function, and only when there is work, so
the free plan's invocations go on real payments and emails. Each run is in
Integrations, Cron (or `cron.job_run_details`); each call's answer is in
`net._http_response` for six hours and in the function's logs. To run a
payment job by hand, in the SQL editor:

```sql
select private.kick_payment_jobs('daily');  -- or 'reconcile'
```

**The authoring tools** (`/tools/*`) are a 404 in production and open
locally (`app/routes/layouts/tools-gate.tsx`, `app/lib/tools-gate.server.ts`).

**Plans.** Supabase is on Free: it pauses a project after a week with no
database activity (live traffic keeps it up), keeps no backups (we take
our own: [Backups](#backups)) and has no leaked-password check.
Netlify is on the Personal plan (owner, 2026-12-13), paid in credits: it
allows no per-scope settings, so every setting reaches the build and the
function. The database is in eu-west-1 (Ireland); Netlify's functions run in
us-east-2 (Ohio), and only Pro lets the region be changed (Project
configuration, Build & deploy, Functions region). Every database read a
server render waits on is a round trip Ohio to Ireland, about 85 ms, so loaders read
in parallel and stream (`docs/forms-and-data.md`). Moving Supabase to
Ohio instead was weighed and turned down (2026-12-13): a region is fixed
for a project's life, so it means a new project and a migration of the
live data, auth, storage, secrets, the Paystack webhook and Google's
callback, and every call the phone makes to Supabase itself (progress,
realtime, payments) would cross from Kenya to Ohio instead of Ireland.

**Getting to Kenya.** Netlify's nearest edge to Nairobi is Frankfurt
(about 190 ms a round trip). Cloudflare (`driverush.ke`'s DNS) points the
apex at `driverush-ke.netlify.app` as a flattened CNAME, like `www`: an
`A` record to Netlify's load balancer (`75.2.60.5`) cost about half a
second more on every new visit. The records are DNS only, never proxied
(owner, 2026-12-13): Netlify advises against another CDN in front of it
and supports none below Enterprise, and behind Cloudflare its
certificate's renewal can fail and take the site down. The proxy was tried
for a day and saved only 0.1 to 0.2 s (Cloudflare's Free plan reached
Kenya through Lisbon). Making `www` the main address, Netlify's advice,
gains nothing here: Kenya still lands on Frankfurt. The real cost is the
server in Ohio, which only Netlify Pro moves (see Plans).

## Backups

Supabase's Free plan keeps no backups, and the live database holds every
account, payment and the books. Take one every week and before any risky
migration:

```bash
npm run db:backup
```

`scripts/production/backup.ts` asks for the database password (typed
hidden; Supabase, Project Settings, Database; "Reset database password" if
nobody has it, since nothing of the site uses it) and needs Docker running.
It saves Supabase's own recipe to `~/Backups/driverush/<UTC time>/`, a
folder only you can read:

- `roles.sql`: the database roles' settings;
- `schema.sql`: every table, function, policy and grant;
- `data.sql`: the rows of `public` (the app) and `auth` (the accounts,
  passwords and authenticators included);
- `backup.json`: when, and each file's size and checksum.

The files hold people's personal data: never put them in the repo (it is
public; the command refuses a folder inside it) or anywhere shared.

**Not in a backup**, and where each comes from instead:

| What                                      | Comes back from                                                                                          |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Storage's files (school logos, liveries)  | the owners upload logos again; liveries from `seed/fixtures/liveries/` (`npm run livery:publish <slug>`) |
| Auth settings, the Edge Function, buckets | git (`supabase/config.toml`), on the next push                                                           |
| Project secrets, Vault secrets            | `npm run setup:production`                                                                               |
| The queue and the scheduled jobs          | `private.setup_jobs()`, run by setup                                                                     |
| Which migrations have run                 | `supabase migration repair` (below)                                                                      |

`npm run db:backup -- --local` backs up the local stack instead, to try
the command or practise a restore (`-- --to <folder>` picks the folder).
A restore was tried on 2026-12-09: a backup of the local demo restored into
an empty Supabase stack with every table, count and policy the same, and a
restored account signed in with its old password.

### Restoring

Into a new, empty Supabase project (in eu-west-1, Postgres 17), when the
live one is lost or broken beyond a fix. From the backup's folder, with the
new project's database password in `PGPASSWORD` (`read -s PGPASSWORD`,
then `export PGPASSWORD`) and its pooler address from the project's
Connect button (session mode, port 5432):

```bash
docker run --rm -e PGPASSWORD -v "$PWD":/backup public.ecr.aws/supabase/postgres:17.12.0.002 psql "postgresql://postgres.<new-ref>@<pooler-host>:5432/postgres" --single-transaction --variable ON_ERROR_STOP=1 --file /backup/roles.sql --file /backup/schema.sql --command 'SET session_replication_role = replica' --file /backup/data.sql
```

It runs as one transaction: any error leaves the project empty again.
Then:

1. Tell Supabase the migrations have run, so the GitHub integration does
   not run them again, from the repo:

   ```bash
   npx supabase migration repair --status applied $(ls supabase/migrations | cut -c1-14) --remote="postgresql://postgres.<new-ref>@<pooler-host>:5432/postgres"
   ```

2. Point the repo at the new project: `supabaseRef` and `pooler` in
   `scripts/production/project.ts`, `project_id` in `supabase/config.toml`'s
   `[remotes.production]` block. Connect the new project's GitHub
   integration (as in [How a push to main goes live](#how-a-push-to-main-goes-live)).
3. `npm run setup:production`: project secrets, Realtime, the catalog, the
   Vault and the jobs.
4. Push `main`: Auth settings, the Edge Function and the buckets.
5. Google's client (Google Cloud `driverush`): nothing to change, its
   redirect URI is the site's own `https://driverush.ke/auth/callback`.
6. Upload the liveries again; ask school owners for their logos.

To get back a few rows instead (a mistaken delete), restore into a
throwaway local Supabase stack (its own `project_id` and ports, never the
shared one), find the rows, and put them back on the live project with a
small migration or the SQL editor.

## Netlify usage

The site is on Netlify's Personal plan (2026-12-13), paid in
credits (build minutes, function requests and compute, bandwidth); the
team's Usage & billing page shows what a month spends.

Staying inside it (2026-12-10):

- **The service worker** saves the board (about 240 files) only once
  someone is signed in ("save-private", `public/sw.js`); a visitor's phone
  keeps five small files. Signed-in phones fetch the board's new files after
  a deploy that changed them; files with no version are fetched again at
  most once a day.
- **Fewer, bigger scripts**: `vite.config.ts` groups the bundle
  (`CHUNK_GROUPS`): React, the libraries most pages share, and the app's
  own small modules that 60 or more pages share and that reach no 3D,
  motion, map or chart library (`markHeavyImporters`).
- **PostHog goes straight to PostHog**, never through the site
  (`docs/analytics.md`).
- **Crawlers**: `public/robots.txt` closes the sign-in pages and every page
  behind the wall (`app/lib/robots.test.ts`). Each one only showed a crawler
  a sign-in form, and each visit was a server render; one SEO crawler was
  most of the CPU.
- **Fewer deploys**: `netlify.toml`'s `build.ignore`
  (`scripts/netlify-ignore.ts`) skips a push that changes only docs, tests,
  database files or tooling the build never reads (lint and test configs,
  `scripts/` but `upload-sourcemaps.mjs`, `marketing/`). On the Personal
  plan a production deploy is 15 of the month's 1,000 credits (2026-12-15),
  and a site out of credits answers 402 until they renew, so batch small
  fixes into one push.
- **Repeats**: the school and promotion lists are fetched at most once per
  phone every ten minutes (`app/lib/fresh-list.ts`), `/build.txt` once per
  page every half hour, and icons, `/og/` pictures and the manifest are
  cached a day or a week (`netlify.toml` `headers`). Vite's hashed files
  (`/assets/:file`) and the lesson world's content-named models are kept a
  year (`immutable`; Netlify does not do this by itself), and
  nothing of `public/` may sit at the top of `/assets/`
  (`scripts/production/project.test.ts`). Public pages the server renders
  carry `s-maxage` (`app/lib/http-cache.ts`), and the root's middleware
  adds `Netlify-CDN-Cache-Control` with `durable`
  (`app/lib/server/private-answers.server.ts`), so one render serves every
  edge node from Netlify's shared cache instead of each node asking the
  function in Ohio.
- **Cold starts** stay small (below).

To look: the project's Logs (Functions) and Metrics pages, and the team's
Usage & billing.

## Cold starts

A function's CPU is billed. The pages built
at deploy time cost nothing; what costs is each new function instance
starting up. On 2026-12-08 that was most of the bill: the
server build left every dependency in `node_modules`, so a start loaded about
2,300 files (date-fns alone 826) and spent about 2.3 s of CPU, while a
request itself took 30 to 50 ms.

So `vite.config.ts` bundles every dependency into the server build
(`SERVER_BUNDLE`, set as `environments.ssr.resolve`). It must sit there and
not in the top-level `ssr`: React Router builds the server bundle from
`environments.ssr`, and until 2026-12-12 the
top-level setting reached only the local build, so production loaded
three.js, drei, Rapier, Radix and the rest from `node_modules` at every
start (2.2 s on a Mac). `scripts/vite-config.test.ts` keeps it there. Only
these stay outside: `sharp` (native code,
loaded when a picture is saved) and React with React Router, which the
server adapter loads from `node_modules` itself, so there is one copy of
each. A start is now about 230 modules and a quarter of a second.

`npm run cold-start` measures it on a build (`scripts/cold-start.mjs`;
Netlify's function imports the same `build/server/index.js`);
`npm run cold-start:budget` fails over 400 modules or 1.2 s of CPU. Run it
after a change to what the server loads. If it fails, something heavy is
loaded when the server starts: bundle it, or import it where it is used.

### Prerendering in the build

React Router builds the public pages by asking a preview server for each,
10 seconds a page and no retry (8.5 lets us set neither). The first page
also paid for loading the server and its first database reads: 6.7 to 8.6 s
on the host's builder, and a deploy failed at 10 (2026-12-12). So
`vite.config.ts`'s `prerenderWarmUp` loads the app and answers `/` once
before the preview server listens, when React Router's clock has not
started (it logs `Prerender warm-up: N ms`), and the root's database reads
give up after 3 s while the build prerenders (`app/lib/build-read.server.ts`).
A failed deploy with `Prerender: Request failed for ... timeout` is this:
read the warm-up line in the log, then redeploy.

`npm run start` sets `NODE_ENV=production` itself: `react-router-serve`
loads React before it would set it, and React and react-dom must agree.
