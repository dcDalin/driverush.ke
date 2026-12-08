# Deploying: staging and production

**Audience: whoever changes how DriveRush deploys, or adds a setting.**
GitHub is the source of truth (owner, 2026-11-30): a push to `staging` that
passes CI deploys staging, and a push to `main` deploys production. Nothing
is deployed by hand from a laptop. Setting up the keys the first time is a
checklist of its own: [launch-checklist.md](launch-checklist.md).

| Branch    | Supabase project       | Site                         | Paystack mode |
| --------- | ---------------------- | ---------------------------- | ------------- |
| `staging` | `nozbnmicjigmjnxrtntb` | https://staging.driverush.ke | test          |
| `main`    | `uknkeasnhufgbpmxpcss` | https://driverush.ke         | live          |

## How a deploy runs

`.github/workflows/deploy.yml` starts when CI passes on a push to `staging` or
`main` (or by hand: Actions, Deploy, Run workflow). In order:

0. The settings (`scripts/deploy/prepare.ts`, data in
   `scripts/deploy/hosted.ts`; owner, 2026-12-06: staging and production
   filled the same way, nothing copied between dashboards):
   - `check`: stops at once, naming every value the owner has not given;
   - `supabase`: reads the project's URL, keys and session pooler from the
     Management API with `SUPABASE_ACCESS_TOKEN`, and checks the database
     password by connecting;
   - `vercel`: makes the random secrets the first time (then reads them
     back from Vercel), checks the site's whole set with
     `app/lib/env/schema.ts`, and writes it to Vercel for Preview on
     `staging` or for Production; on staging it also adds
     `staging.driverush.ke` to the project and leaves previews open (no
     Vercel login, so Paystack's webhook and testers' phones get in);
   - after Auth's settings, `switches`: Realtime private channels only,
     and leaked password protection where the plan has it.
1. `supabase db push`: the migrations the project has not run. Never seeds.
2. `supabase config push`: Auth, the API and storage from
   `supabase/config.toml`, with the hosted overrides in
   `supabase/remotes.toml` (the two project refs, site URL, redirect URLs,
   Resend as the email sender, Google). The three email templates, the 6-digit codes, password
   rules and the access-token hook all come from `config.toml`.
3. The notification emails' Edge Function: `supabase secrets set` gives it
   `NOTIFICATION_EMAILS_SECRET`, `EMAIL_TOKEN_SECRET`, `RESEND_API_KEY`,
   `EMAIL_FROM` (a default sender if the variable is empty) and `SITE_URL`
   (the environment's site), then
   `supabase functions deploy notification-emails --use-api` deploys
   `supabase/functions/notification-emails/` ([notifications.md](notifications.md)).
4. Data (`scripts/catalog-push.ts`):
   - the course catalog: every level, driving task and sign from
     `supabase/catalog/catalog.json`. Content is data, so a changed level
     never needs a migration (`npm run catalog:build` writes the file;
     [schools/changing-things.md](schools/changing-things.md));
   - the notification kinds from `supabase/catalog/notification-kinds.json`
     (`npm run notifications:build` writes it): new and changed kinds are
     upserted, kinds taken out are retired, never deleted;
   - the database jobs: the Vault secrets `functions_url` (the project's
     `/functions/v1`) and `notification_emails_secret`, then
     `setup_jobs()` (the pgmq queue and the pg_cron jobs). Safe to run
     twice.
5. The site: `vercel pull`, `vercel build`, `vercel deploy --prebuilt`, with
   that environment's Vercel settings. Staging is aliased to
   staging.driverush.ke. Vercel's own Git deploys are off for `staging` and
   `main`, and for every other branch (`vercel.json`): the site never runs
   ahead of its database, and a build without every setting fails
   (`app/lib/env/schema.ts`), so there are no settings-less previews.

The production job waits for a reviewer you name in the `production`
environment.

`.github/workflows/staging-seed.yml` (by hand only) fills staging with its
people and schools (`seed/staging.ts`), can wipe staging first ("reset and
seed"), or take out what the seed made ("remove"). It reads the staging
project's keys the same way and refuses any other database.

`.github/workflows/make-su.yml` (by hand only) makes an account su on
staging or production (`scripts/deploy/make-su.ts`): the one role the site
cannot grant. The account signs up first; its next sign-in asks for an
authenticator app.

**Migrations.** The schema is in one baseline migration until the first push
to a hosted project. From then on every schema change is a new migration
(`npm run db:diff <name>`), never `npm run db:baseline`
([schools/changing-things.md](schools/changing-things.md)).

## Cold starts

Vercel (Hobby, Fluid compute) bills the CPU its functions spend, 4 hours a
month. The pages built at deploy time cost nothing; what costs is each new
function instance starting up. On 2026-12-08 that was most of the bill: the
server build left every dependency in `node_modules`, so a start loaded about
2,300 files (date-fns alone 826) and spent about 2.3 s of CPU, while a
request itself took 30 to 50 ms.

So `vite.config.ts` bundles every dependency into the server build
(`ssr.noExternal: true`). Only these stay outside: `sharp` (native code,
loaded when a picture is saved) and React with React Router, which the
server adapter loads from `node_modules` itself, so there is one copy of
each. A start is now about 230 modules and a quarter of a second.

`npm run cold-start` measures it on a build (`scripts/cold-start.mjs`), and
CI runs `npm run cold-start:budget` after the end-to-end build: over 400
modules or 1.2 s of CPU fails. If it fails, something heavy is loaded when
the server starts: bundle it, or import it where it is used.

`npm run start` sets `NODE_ENV=production` itself: `react-router-serve`
loads React before it would set it, and React and react-dom must agree.

## Settings

The site's settings are checked by `app/lib/env/schema.ts` and described in
`.env.example`. On staging and production every one is written to Vercel by
the deploy; never edit them in Vercel's dashboard, since the next deploy
writes them again. Where each comes from:

- **Given by the owner in GitHub**: the access tokens, the database
  password, Paystack, Resend, Google and the analytics ids (the list, with
  where to find each: [launch-checklist.md](launch-checklist.md#1-values-to-give-github)).
  The names are `GIVEN` in `scripts/deploy/hosted.ts`.
- **Read**: the Supabase URL and keys, from the project.
- **Made**: `SESSION_SECRET`, `HONEYPOT_SECRET`, `EMAIL_TOKEN_SECRET`,
  `CRON_SECRET` and `NOTIFICATION_EMAILS_SECRET`, at random on the first
  deploy, kept in Vercel and never remade (a new `SESSION_SECRET` signs
  everyone out; a new `EMAIL_TOKEN_SECRET` breaks every "Stop these emails"
  link sent). To replace one on purpose, delete it in Vercel and deploy.
- **Fixed**: `APP_ENV`, `APP_ORIGIN`, and the defaults for the senders and
  PostHog's host.

**A new setting.** Add it to `app/lib/env/schema.ts` and `.env.example`,
then to `appEnvFor` in `scripts/deploy/hosted.ts` (a value the owner gives
also goes in `GIVEN`, the deploy's `env:` block and the checklist). A test
(`scripts/deploy/hosted.test.ts`) fails until the deploy sends every
setting the site reads.

Never set `MAILPIT_URL` or `PAYSTACK_API_BASE` on a hosted environment:
staging and production send email through Resend only, and
`PAYSTACK_API_BASE` is for the end-to-end stand-in.

**Supabase.** Both projects are in the DriveRush organisation on
mcdalinoluoch@gmail.com's account, in eu-west-1; the site's functions run
next to them in `dub1` (`vercel.json` `regions`). Every page reads the
database, so the two must stay in one region.

**Paystack** signs webhooks with the secret key itself
(`x-paystack-signature`): there is no webhook secret. Local development
never calls Paystack: `npm run dev` pays on the stand-in
(`e2e/support/fake-paystack.ts`), as the end-to-end tests do.

**The nightly job** (`vercel.json`) runs on production only; on staging,
call it by hand with the `CRON_SECRET` from Vercel:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://staging.driverush.ke/api/cron/nightly
```

**The authoring tools** (`/tools/*`, owner 2026-12-06) follow `APP_ENV`:
open in development, test and on staging, a 404 in production
(`app/routes/layouts/tools-gate.tsx`, `app/lib/tools-gate.server.ts`).

**Vercel's plan.** The team is on Hobby, which is for non-commercial use.
The owner chose to stay on it (2026-11-30); Pro is the change if Vercel
asks.

**GitHub environments.** `production` has a required reviewer. Leave both
environments' deployment branches at "No restriction": a deploy starts from
CI finishing (`workflow_run`), and GitHub runs that on the default branch
(`staging`), so a rule limiting `production` to `main` would refuse every
production deploy. The job picks the environment from the branch CI ran
on, and the reviewer is the guard.
