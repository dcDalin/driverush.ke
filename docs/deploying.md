# Deploying: staging and production

**Audience: the owner, setting DriveRush up once, and whoever adds a setting
later.** GitHub is the source of truth (owner, 2026-11-30): a push to
`staging` that passes CI deploys staging, and a push to `main` deploys
production. Nothing is deployed by hand from a laptop. This page lists every
account, key and setting each environment needs, and where each one goes.

| Branch    | Supabase project  | Site                         | Paystack mode |
| --------- | ----------------- | ---------------------------- | ------------- |
| `staging` | DriveRush staging | https://staging.driverush.ke | test          |
| `main`    | DriveRush prod    | https://driverush.ke         | live          |

## How a deploy runs

`.github/workflows/deploy.yml` starts when CI passes on a push to `staging` or
`main` (or by hand: Actions, Deploy, Run workflow). In order:

1. `supabase db push`: the migrations the project has not run. Never seeds.
2. `supabase config push`: Auth, the API and storage from
   `supabase/config.toml`, with the hosted overrides in
   `supabase/remotes.toml` (site URL, redirect URLs, Resend as the email
   sender, Google). The three email templates, the 6-digit codes, password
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
seed"), or take out what the seed made ("remove"). It refuses anything but
the staging project.

**Migrations.** The schema is in one baseline migration until the first push
to a hosted project. From then on every schema change is a new migration
(`npm run db:diff <name>`), never `npm run db:baseline`
([schools/changing-things.md](schools/changing-things.md)).

## What to set up

Make these accounts and keys, then put each value where the last column
says. "Both" means one value per environment unless the row says it is
shared.

### 1. Supabase (both projects exist)

| What                  | Staging                 | Production             | Where it goes                                                                                                               |
| --------------------- | ----------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Project ref           | from the project's URL  | from the project's URL | GitHub variables `STAGING_PROJECT_REF`, `PRODUCTION_PROJECT_REF` (repository) and `SUPABASE_PROJECT_REF` (each environment) |
| Database password     | Settings, Database      | Settings, Database     | GitHub secret `SUPABASE_DB_PASSWORD` (each environment)                                                                     |
| Personal access token | one for both            | (shared)               | GitHub secret `SUPABASE_ACCESS_TOKEN` (repository); Account, Access Tokens                                                  |
| Project URL           | Settings, API           | Settings, API          | Vercel `SUPABASE_URL`; staging also GitHub variable `STAGING_SUPABASE_URL`                                                  |
| Publishable key       | Settings, API Keys      | Settings, API Keys     | Vercel `SUPABASE_PUBLISHABLE_KEY`; staging also GitHub variable `STAGING_PUBLISHABLE_KEY`                                   |
| Secret (service) key  | Settings, API Keys      | Settings, API Keys     | Vercel `SUPABASE_SERVICE_ROLE_KEY`; staging also GitHub secret `STAGING_SERVICE_ROLE_KEY`                                   |
| Connection string     | Connect, Session pooler | not needed             | staging GitHub secret `STAGING_DB_URL` (port 5432, the session pooler: the direct host is IPv6 only)                        |

Once per project, in the dashboard (`config push` does not reach these):

- Realtime, Settings: turn "Allow public access" off (only private channels).
- Authentication, Attack Protection: turn leaked password protection on.
- Use the region nearest Kenya you picked for both, and set Vercel's function
  region next to it (below).

After the first deploy, make yourself su: sign up on the site (Google or a
password), then in the SQL editor:

```sql
insert into public.user_roles (user_id, role)
select id, 'driverush_su' from auth.users where email = 'you@example.com';
```

Sign out and in again: the site asks you to set up two-step sign-in (an
authenticator app on your phone: scan the QR code, type its code), then the
console opens. Grant other staff from `/console/staff`; each sets up their
own authenticator at their next sign-in. A lost phone: remove the person's
MFA factor in the dashboard (Authentication, the user) and they set a new
one up ([accounts.md](accounts.md)).

### 2. Google sign-in

In the Google Cloud project `driverush`, the "DriveRush (prod)" OAuth client
serves both environments:

- Authorized JavaScript origins: `https://driverush.ke` and
  `https://staging.driverush.ke`.
- Authorized redirect URIs: `https://<staging-ref>.supabase.co/auth/v1/callback`
  and `https://<production-ref>.supabase.co/auth/v1/callback`.
- Its client ID goes in the GitHub variable `GOOGLE_OAUTH_CLIENT_ID` and its
  secret in the GitHub secret `GOOGLE_OAUTH_SECRET` (each environment, the
  same values).
- Before launch: Audience, Publish app. Google asks for the Branding page
  first: home page `https://driverush.ke`, privacy policy
  `https://driverush.ke/privacy`, authorised domain `driverush.ke`. Until it is
  published, only the test users listed there can sign in with Google.

### 3. Paystack (Kenya)

The DriveRush business (not Gonasi's, which shares the login). Test mode
serves staging, live mode serves production. Paystack
signs webhooks with the secret key itself (`x-paystack-signature`): there is
no separate webhook secret to set.

Payments are tested on staging (owner, 2026-12-05): its test-mode webhook
URL is `https://staging.driverush.ke/api/webhooks/paystack`. Paystack accepts
it only once `staging.driverush.ke` resolves, so set it after the first
staging deploy (until then it points at the retired `dev.driverush.ke`). Local
development never calls Paystack: `npm run dev` pays on the stand-in
(`e2e/support/fake-paystack.ts`), as the end-to-end tests do.

| What        | Staging (test mode)                                  | Production (live mode)                       | Where it goes                           |
| ----------- | ---------------------------------------------------- | -------------------------------------------- | --------------------------------------- |
| Secret key  | `sk_test_…`                                          | `sk_live_…`                                  | Vercel `PAYSTACK_SECRET_KEY`            |
| Webhook URL | `https://staging.driverush.ke/api/webhooks/paystack` | `https://driverush.ke/api/webhooks/paystack` | Paystack, Settings, API Keys & Webhooks |

- Channels: M-PESA and card.
- Split payments with subaccounts must be on for the account (each school's
  bank is a subaccount; DriveRush keeps the school's deal, 25% of each
  pass unless agreed otherwise, sent as a flat `transaction_charge` worked
  out at checkout, and the school's share pays Paystack's fee; the
  subaccount's `percentage_charge` stays 0).
- Live mode needs the business verified (KYC) before it takes money.
- For the staging rehearsal: a Paystack test bank account for the owner to
  send, and Paystack's test cards and test M-PESA number for the learner.

### 4. Resend (driverush.ke is verified)

| What                | Staging                          | Production          | Where it goes                                                                                      |
| ------------------- | -------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------- |
| API key             | a sending key for driverush.ke   | another sending key | Vercel `RESEND_API_KEY`; the same key is the SMTP password, GitHub secret `RESEND_SMTP_PASSWORD`   |
| Sender              | `DriveRush <hello@driverush.ke>` | the same            | Vercel `EMAIL_FROM`                                                                                |
| Auth sender         | `hello@driverush.ke`             | the same            | GitHub variable `AUTH_EMAIL_FROM` (sign-up and password codes)                                     |
| Notification emails | the same key and sender          | the same            | GitHub secret `RESEND_API_KEY` and variable `EMAIL_FROM` (each environment), for the Edge Function |

Supabase sends its sign-up and password codes through Resend's SMTP
(`smtp.resend.com`, port 465, user `resend`): `supabase/remotes.toml` sets it.

Staff hear about banks to check through the `bank_to_check` notification
(the bell and email), so there is no staff alert address to set.

### 4b. Notification secrets (one pair per environment)

| What                         | Value                 | Where it goes                                                                                                   |
| ---------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------- |
| `NOTIFICATION_EMAILS_SECRET` | 16+ random characters | GitHub secret (each environment). The deploy gives it to the Edge Function and to Vault, where pg_cron reads it |
| `EMAIL_TOKEN_SECRET`         | 32+ random characters | GitHub secret (each environment) and Vercel (the same value): it signs and checks "Stop these emails" links     |

Change `EMAIL_TOKEN_SECRET` and every stop link already sent stops working,
so set it once.

### 5. Vercel (project `driverush-ke`)

Environment variables. "Preview" means the Preview scope limited to the
branch `staging`, so nothing else reaches the staging database. Every one is
required (`app/lib/env/schema.ts`, described in `.env.example`): the build
and the server refuse to run without a complete, well-formed set, and say
which are missing. Check a set before deploying with
`npm run env:check -- --mode production` against a pulled `.env.production`.
Nothing is a `VITE_` variable: the browser is handed its public values by
the server, so a change needs a redeploy only to restart the functions.

| Name                                    | Staging (Preview, branch `staging`)                        | Production                        |
| --------------------------------------- | ---------------------------------------------------------- | --------------------------------- |
| `APP_ENV`                               | `staging`                                                  | `production`                      |
| `APP_ORIGIN`                            | `https://staging.driverush.ke`                             | `https://driverush.ke`            |
| `SUPABASE_URL`                          | staging project URL                                        | production project URL            |
| `SUPABASE_PUBLISHABLE_KEY`              | staging publishable key                                    | production publishable key        |
| `SUPABASE_SERVICE_ROLE_KEY`             | staging secret key                                         | production secret key             |
| `SESSION_SECRET`, `HONEYPOT_SECRET`     | 32+ random characters each                                 | different 32+ random characters   |
| `PAYSTACK_SECRET_KEY`                   | `sk_test_…` (refused: `sk_live_`)                          | `sk_live_…` (refused: `sk_test_`) |
| `EMAIL_FROM`, `RESEND_API_KEY`          | as above (`re_…`, required)                                | as above (`re_…`, required)       |
| `EMAIL_TOKEN_SECRET`                    | the staging GitHub secret's value                          | the production one's value        |
| `CRON_SECRET`                           | 16+ random characters                                      | 16+ random characters             |
| `POSTHOG_PROJECT_TOKEN`, `POSTHOG_HOST` | the DriveRush project's                                    | the DriveRush project's           |
| `GA_MEASUREMENT_ID`                     | the DriveRush (dev) property                               | the DriveRush property            |
| `META_PIXEL_ID`                         | the Meta pixel's number (check it in Meta's test events)   | the Meta pixel's number           |
| `TIKTOK_PIXEL_ID`                       | the TikTok pixel's code (check it in TikTok's test events) | the TikTok pixel's code           |

The two pixels (owner, 2026-12-06) load only after a visitor taps Allow
on the consent bar, never from `test` and never on `/tools`, `/school` or
`/console` (`app/lib/ad-pixels.ts`); see [analytics.md](analytics.md).

Never set `MAILPIT_URL` or `PAYSTACK_API_BASE` on Vercel: staging and
production send email through Resend only, and `PAYSTACK_API_BASE` is for
the end-to-end stand-in.

The authoring tools (`/tools/*`, owner 2026-12-06) follow `APP_ENV` too:
open in development, test and on staging (staging.driverush.ke/tools), a
404 in production. One gate layout around every tool route asks it
(`app/routes/layouts/tools-gate.tsx`, `app/lib/tools-gate.server.ts`).

A learner joins a school by paying it (owner, 2026-11-30). Nothing has a
switch (owner, 2026-12-03 for the paywall, 2026-12-05 for the rest): passes,
theory and Google sign-in are always on.

Project settings:

- Domains: add `staging.driverush.ke` (the deploy job points it at each new
  staging deploy).
- Deployment Protection: turn Vercel Authentication off for previews, so
  Paystack's webhook and testers on phones reach staging. Staging tells
  search engines to stay away (`X-Robots-Tag: noindex`, its own robots.txt).
- Functions: the region next to the Supabase projects' region (Frankfurt,
  `fra1`, for `eu-central-1`). Every page reads the database, so this
  matters more than any other speed setting.
- Node.js follows `package.json` (`engines`: 24, as CI).
- An access token (Account Settings, Tokens) for the deploy job: GitHub
  secret `VERCEL_TOKEN` (repository). The team and project ids from
  `.vercel/project.json` after `vercel link`: GitHub variables
  `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (repository).
- The nightly job (`vercel.json`) runs on production only; on staging, call
  it by hand:

  ```bash
  curl -H "Authorization: Bearer $CRON_SECRET" https://staging.driverush.ke/api/cron/nightly
  ```

The team is on Vercel's Hobby plan, which is for non-commercial use. The
owner chose to stay on it (2026-11-30); Pro is the change if Vercel asks.

### 6. Cloudflare DNS

`staging` CNAME `cname.vercel-dns.com`, DNS only (grey cloud).

### 7. GitHub

Settings, Environments: make `staging` and `production`. Give `production`
a required reviewer. Leave both environments' deployment branches at "No
restriction": a deploy starts from CI finishing (`workflow_run`), and GitHub
runs that on the default branch (`staging`), so a rule limiting
`production` to `main` would refuse every production deploy. The job picks
the environment from the branch CI ran on, and the reviewer is the guard.

| Name                                                                  | Kind     | Level       | Used by                                     |
| --------------------------------------------------------------------- | -------- | ----------- | ------------------------------------------- |
| `SUPABASE_ACCESS_TOKEN`                                               | secret   | repository  | deploy, staging seed                        |
| `VERCEL_TOKEN`                                                        | secret   | repository  | deploy                                      |
| `STAGING_PROJECT_REF`                                                 | variable | repository  | deploy (`remotes.toml`), staging seed       |
| `PRODUCTION_PROJECT_REF`                                              | variable | repository  | deploy (`remotes.toml`), staging seed guard |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`                                  | variable | repository  | deploy                                      |
| `SUPABASE_PROJECT_REF`                                                | variable | environment | deploy, staging seed                        |
| `SUPABASE_DB_PASSWORD`                                                | secret   | environment | deploy, staging seed                        |
| `SUPABASE_URL`                                                        | variable | environment | deploy (the catalog, kinds and jobs)        |
| `SUPABASE_SERVICE_ROLE_KEY`                                           | secret   | environment | deploy (the catalog, kinds and jobs)        |
| `NOTIFICATION_EMAILS_SECRET`, `EMAIL_TOKEN_SECRET`, `RESEND_API_KEY`  | secret   | environment | deploy (the Edge Function, Vault)           |
| `EMAIL_FROM`                                                          | variable | environment | deploy (the Edge Function's sender)         |
| `RESEND_SMTP_PASSWORD`                                                | secret   | environment | deploy (Auth emails)                        |
| `AUTH_EMAIL_FROM`                                                     | variable | environment | deploy (Auth emails)                        |
| `GOOGLE_OAUTH_CLIENT_ID`                                              | variable | environment | deploy (Google sign-in)                     |
| `GOOGLE_OAUTH_SECRET`                                                 | secret   | environment | deploy (Google sign-in)                     |
| `STAGING_SUPABASE_URL`, `STAGING_PUBLISHABLE_KEY`, `STAGING_EMAIL`    | variable | staging     | staging seed                                |
| `STAGING_SERVICE_ROLE_KEY`, `STAGING_DB_URL`, `STAGING_SEED_PASSWORD` | secret   | staging     | staging seed                                |

The deploy's first step ("Settings are all here") stops the run when any
secret or variable it needs is empty, the three notification secrets
included.

`STAGING_SEED_PASSWORD` is every staging persona's password (12+
characters, not the local demo one). `STAGING_EMAIL` (optional) is your
address: personas become `you+staging-owner@…`, so their emails reach you.

## The first run

1. GitHub environments, variables and secrets (section 7). The deploy's
   first step names any that are empty.
2. Vercel variables, the staging domain, protection off, the region
   (section 5); Cloudflare's CNAME (section 6). Check
   `dig +short staging.driverush.ke` answers before step 3's webhook.
3. Google origins and redirect URIs (section 2), Paystack webhooks and keys
   (section 3), Resend keys (section 4), the notification secrets
   (section 4b).
4. Merge to `staging`: CI, then Deploy. Check each part of the run: the
   database, Auth, the Edge Function, the data and jobs, the site.
5. The Supabase dashboard switches (section 1).
6. Actions, Staging seed, "seed".
7. Make yourself su on staging, then open `/console/pricing` and add the
   launch offer (`learner_pass`, KES 10, last day 31 December): nothing
   else creates it, and without it `/pass` charges KES 1,200. Then rehearse
   end to end: staff set up and
   hand over a school, the owner sends a Paystack test bank, staff approve
   it, a learner pays through the school with a test card and with test
   M-PESA, and Paystack's dashboard shows the split
   ([schools/payments.md](schools/payments.md)).
8. The same for production on `main`, with live keys; then the go-live
   checklist in
   [schools/operations.md](schools/operations.md).
