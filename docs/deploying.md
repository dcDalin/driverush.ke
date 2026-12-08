# Deploying: how a change goes live

**Audience: whoever ships a change.** There is one live DriveRush and local
development, nothing between (owner, 2026-12-08). Git `main` is
https://driverush.ke: one Supabase project and Vercel's Production. The
native integrations do the deploys; there is no CI and no staging. The
first-time list is [launch-checklist.md](launch-checklist.md).

| What         | Where                                                              |
| ------------ | ------------------------------------------------------------------ |
| The site     | Vercel project `driverush-ke`, Production, built from `main`       |
| The database | Supabase project `PROD - driverush` (`uknkeasnhufgbpmxpcss`), Free |
| Local        | `npm run dev` on the local stack (`npm run db:start`)              |

## How a push to main goes live

Pushing `main` starts two things at once, in no set order:

1. **Supabase's GitHub integration** (project Settings, Integrations,
   GitHub; production branch `main`) applies every new file in
   `supabase/migrations`, deploys the Edge Function declared in
   `supabase/config.toml` (`notification-emails`) and the storage buckets.
   Its log: the project's Branches page, "View logs". It never reads
   `supabase/schemas/`: only committed migrations reach the live database.
2. **Vercel's Git deploy** (`vercel.json`: `main` only, no previews) runs
   `npm run vercel-build` (`scripts/vercel-build.ts`): the course catalog
   and notification kinds are pushed to the live database
   (`scripts/catalog-push.ts`), then the site is built. The Supabase keys
   are in Vercel through the Vercel and Supabase integration (Supabase,
   organisation Integrations, Vercel; Production only, no public prefix).

A change whose code needs a new column: push the migration first, then the
code, or Redeploy in Vercel once Supabase's log says the migration ran. A
build that fails on the catalog push for the same reason is fixed the same
way.

## Before a push: the pre-push hook

`npm install` sets up husky; `.husky/pre-push` runs `npm run prepush`
(`scripts/prepush.ts`), and the push stops on the first failure:

1. the migrations are append-only (one `origin/main` has is never edited:
   it ran on the live project, and Supabase never runs one twice);
2. `npm run check`;
3. on the local stack: `npm run db:diff:check` (the migrations build
   exactly `supabase/schemas`), `npm run test:db`, and `npm run e2e:smoke`
   (the journeys tagged `@smoke`).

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
the Terminal panel. It asks for a Supabase access token and a Vercel token
(typed hidden, never saved), then:

- **Vercel, Production**: makes `SESSION_SECRET`, `HONEYPOT_SECRET`,
  `EMAIL_TOKEN_SECRET`, `CRON_SECRET` and `NOTIFICATION_EMAILS_SECRET` the
  first time (never remade: a new `SESSION_SECRET` signs everyone out, a
  new `EMAIL_TOKEN_SECRET` breaks every "Stop these emails" link sent);
  asks once for what the owner gives (Paystack, Resend, Google's client,
  PostHog, GA, the two pixels: `GIVEN` in `scripts/production/project.ts`)
  and keeps it in Vercel; sets `APP_ENV=production` and `APP_ORIGIN`. The
  whole set passes `app/lib/env/schema.ts` before anything is written.
- **Supabase**, once the first push has run the migrations: Realtime
  private channels only, the project secrets (the Edge Function's, and the
  three Auth reads: `RESEND_SMTP_PASSWORD`, `GOOGLE_OAUTH_CLIENT_ID`,
  `GOOGLE_OAUTH_SECRET`), the catalog, the Vault secrets and the database
  jobs; last, `supabase config diff` of the live Auth settings against
  `supabase/config.toml` (nothing, or what the next push will change).

Run it again whenever a given value changes. A value
to replace: delete it in Vercel and run setup. A new setting the site reads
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
the project's secrets, which `npm run setup:production` sets from Vercel:
never a value in the file (the repo is public). A new secret there needs a
line in `authSecrets` (`scripts/production/project.ts`), and setup run
once before the push that reads it.

The functions' local values live in `supabase/functions/.env`, never in
`config.toml`'s `[edge_runtime.secrets]`: the integration would push them
live too.

**Payments.** Production takes real money (owner, 2026-12-08) on the live
key (`sk_live_`) of the owner's other Paystack business, "Gonasi"
(business 1556840), already approved and handed over to DriveRush. Its
live webhook is `https://driverush.ke/api/webhooks/paystack`, its live
callback URL `https://driverush.ke/pass/done`, its checkout logo the
DriveRush icon, and a trading-name change to "DriveRush" is in Paystack's
review. It is a Starter Business: it collects at most KES 600,000 without
registration documents. DriveRush's own business (2142058) still awaits
approval. Once approved: delete `PAYSTACK_SECRET_KEY` in Vercel, run
`npm run setup:production` with that business's `sk_live_` key, set its
webhook, and make every school's subaccount again there (a subaccount
belongs to one business). The app still takes a `sk_test_` key in
production (the server logs it at start: no real money moves) and refuses
`sk_live_` anywhere else. Paystack signs webhooks with the secret key
itself (`x-paystack-signature`). Local development never calls Paystack:
`npm run dev` pays on the stand-in (`e2e/support/fake-paystack.ts`).

**The first su**: sign up on driverush.ke, then `npm run make-su -- <email>`
(`scripts/production/make-su.ts`). The next sign-in asks for an
authenticator app, then the console opens.

**The nightly job** (`vercel.json` `crons`):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://driverush.ke/api/cron/nightly
```

**The authoring tools** (`/tools/*`) are a 404 in production and open
locally (`app/routes/layouts/tools-gate.tsx`, `app/lib/tools-gate.server.ts`).

**Plans.** Supabase is on Free: it pauses a project after a week with no
database activity (live traffic keeps it up), keeps no backups (take one
with `supabase db dump` now and then) and has no leaked-password check.
Vercel is on Hobby, which is for non-commercial use; the owner chose to
stay on it (2026-11-30), and Pro is the change if Vercel asks. The project
and the site's functions are both in eu-west-1 (`dub1`, `vercel.json`
`regions`): every page reads the database, so they stay in one region.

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

`npm run cold-start` measures it on a build (`scripts/cold-start.mjs`);
`npm run cold-start:budget` fails over 400 modules or 1.2 s of CPU. Run it
after a change to what the server loads. If it fails, something heavy is
loaded when the server starts: bundle it, or import it where it is used.

`npm run start` sets `NODE_ENV=production` itself: `react-router-serve`
loads React before it would set it, and React and react-dom must agree.
