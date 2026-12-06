# Launch checklist: staging, then production

**Audience: the owner, getting every key in place before a deploy.** Work
down this page; tick a box by editing this file on GitHub (the pencil) and
changing `[ ]` to `[x]`. Staging first, then the rehearsal on staging, then
production only once staging is smooth.

How a deploy runs, step by step: [deploying.md](deploying.md).

## What is already done in the repo

Staging and production are set up by the same code, so neither needs
tweaking in a dashboard (owner, 2026-12-06). You give a handful of values
below; the deploy (`scripts/deploy/prepare.ts`) does the rest, on every run:

| Thing                                                                                                  | Where it comes from                                                                            |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Which Supabase project each branch deploys to                                                          | Fixed in `scripts/deploy/hosted.ts` and `supabase/remotes.toml` (a test keeps them the same)   |
| The Supabase URL, publishable key, secret key and database connection                                  | Read from Supabase with your access token                                                      |
| `SESSION_SECRET`, `HONEYPOT_SECRET`, `EMAIL_TOKEN_SECRET`, `CRON_SECRET`, `NOTIFICATION_EMAILS_SECRET` | Made at random on the first deploy, kept in Vercel, never remade                               |
| Every setting the site runs on, in Vercel                                                              | Written by the deploy for Preview (`staging` branch) or Production, after the site's own check |
| Auth: sign-up codes through Resend, Google sign-in, site URL, redirect URLs                            | `supabase/config.toml` and `supabase/remotes.toml` (`supabase config push`)                    |
| Realtime private channels only                                                                         | Switched on by the deploy                                                                      |
| Leaked password protection                                                                             | Switched on by the deploy where the plan allows it (Supabase Pro; a warning on Free)           |
| The site's region                                                                                      | `dub1` (Dublin) in `vercel.json`, next to both projects in eu-west-1                           |
| `staging.driverush.ke` on the Vercel project, and staging open without a Vercel login                  | Done by the staging deploy                                                                     |
| The database marked `staging` or `production` (`app.environment`)                                      | Done by the deploy; the staging seed refuses any other database                                |
| Making you su                                                                                          | Actions, "Make su" (no SQL editor)                                                             |

The two Supabase projects, in the **DriveRush** organisation on
mcdalinoluoch@gmail.com's account:

| Project               | Ref                    | Branch    | Site                         |
| --------------------- | ---------------------- | --------- | ---------------------------- |
| `STAGING - driverush` | `nozbnmicjigmjnxrtntb` | `staging` | https://staging.driverush.ke |
| `PROD - driverush`    | `uknkeasnhufgbpmxpcss` | `main`    | https://driverush.ke         |

## 1. Values to give (GitHub)

Repository, Settings, Secrets and variables, Actions. A value set on an
environment wins over the repository's, so a value that differs per
environment goes on the environment.

### Repository (shared by staging and production)

- [ ] **Secret `SUPABASE_ACCESS_TOKEN`**: supabase.com, signed in as
      mcdalinoluoch@gmail.com, Account, Access Tokens, "Generate new token"
      (name it `github-deploy`). It must be this account's: it reads both
      projects' keys.
- [ ] **Secret `VERCEL_TOKEN`**: vercel.com, Account Settings, Tokens, scope
      "Dalin Oluoch's projects".
- [ ] **Secret `RESEND_API_KEY`**: resend.com, API Keys, a sending key for
      `driverush.ke` (`re_…`). One for both, or set it on each environment
      instead to keep them apart. It is also the SMTP password for the
      sign-up codes.
- [ ] **Variable `GOOGLE_OAUTH_CLIENT_ID`** and **secret
      `GOOGLE_OAUTH_SECRET`**: Google Cloud project `driverush`, APIs and
      Services, Credentials, the "DriveRush (prod)" client.
- [ ] **Variable `POSTHOG_PROJECT_TOKEN`**: PostHog, the DriveRush project
      (755646), Settings, Project token (`phc_…`).
- [ ] **Variable `META_PIXEL_ID`**: Meta Events Manager, the pixel's number.
- [ ] **Variable `TIKTOK_PIXEL_ID`**: TikTok Events Manager, the pixel's code.

Optional variables, each with a default: `EMAIL_FROM`
(`DriveRush <hello@driverush.ke>`), `AUTH_EMAIL_FROM`
(`hello@driverush.ke`), `POSTHOG_HOST` (`https://us.i.posthog.com`).

### Environment `staging`

- [ ] **Secret `SUPABASE_DB_PASSWORD`**: the staging project's database
      password. Not saved anywhere? Project, Settings, Database, "Reset
      database password", and keep it in your password manager.
- [ ] **Secret `PAYSTACK_SECRET_KEY`**: Paystack (the DriveRush business),
      test mode, Settings, API Keys and Webhooks: `sk_test_…`. A live key
      is refused here.
- [ ] **Variable `GA_MEASUREMENT_ID`**: Google Analytics, the "DriveRush
      (dev)" property, Data streams (`G-…`).
- [ ] **Secret `STAGING_SEED_PASSWORD`**: any 12+ characters; every seeded
      staging person signs in with it.
- [ ] Optional **variable `STAGING_EMAIL`**: your address, so the seeded
      people are `you+staging-owner@…` and their emails reach you.

From a terminal, each of these asks for the value (nothing lands in your
shell history):

```bash
gh secret set SUPABASE_ACCESS_TOKEN
gh secret set VERCEL_TOKEN
gh secret set RESEND_API_KEY
gh secret set GOOGLE_OAUTH_SECRET
gh variable set GOOGLE_OAUTH_CLIENT_ID
gh variable set POSTHOG_PROJECT_TOKEN
gh variable set META_PIXEL_ID
gh variable set TIKTOK_PIXEL_ID
gh secret set SUPABASE_DB_PASSWORD --env staging
gh secret set PAYSTACK_SECRET_KEY --env staging
gh secret set STAGING_SEED_PASSWORD --env staging
gh variable set GA_MEASUREMENT_ID --env staging
```

The deploy's first step, "Everything given", names whatever is still empty.

## 2. Outside GitHub (once)

These live in other companies' dashboards; the deploy cannot reach them.

- [ ] **Cloudflare DNS** for `driverush.ke`: add `staging` as a CNAME to
      `cname.vercel-dns.com`, DNS only (grey cloud). Check:
      `dig +short staging.driverush.ke` answers.
- [ ] **Google Cloud**, the "DriveRush (prod)" client:
  - [ ] Authorised JavaScript origins: `https://staging.driverush.ke` and
        `https://driverush.ke`.
  - [ ] Authorised redirect URIs:
        `https://nozbnmicjigmjnxrtntb.supabase.co/auth/v1/callback` and
        `https://uknkeasnhufgbpmxpcss.supabase.co/auth/v1/callback`.
  - [ ] Until the app is published (production, below), add yourself and
        your testers as test users, or Google refuses them.
- [ ] **Resend**: `driverush.ke` shows Verified under Domains.
- [ ] **Paystack** (test mode): M-PESA and card on, and split payments with
      subaccounts on for the account (each school's bank is a subaccount;
      DriveRush keeps the school's deal percentage, and the school's part
      pays Paystack's fee).
- [ ] **Vercel**, Settings, Environment Variables: delete the old
      `VITE_PUBLIC_GA_MEASUREMENT_ID`, `VITE_PUBLIC_POSTHOG_HOST` and
      `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` (the site reads none of them now;
      copy the PostHog token and GA id from them first if you need them).
      Keep `POSTHOG_CLI_API_KEY` and `POSTHOG_CLI_PROJECT_ID` (production
      source maps).

## 3. Deploy staging

- [ ] Actions, Deploy, Run workflow, branch `staging` (or push to
      `staging`: CI runs, then Deploy). Every step green: Everything given,
      Supabase keys and database, the site's settings in Vercel, the
      migrations, Auth, Project switches, the Edge Function, the catalog
      and jobs, the site.
- [ ] https://staging.driverush.ke opens.
- [ ] **Paystack** test mode, Settings, API Keys and Webhooks: webhook URL
      `https://staging.driverush.ke/api/webhooks/paystack` (Paystack takes
      it only once the address answers).
- [ ] Actions, Staging seed, Run workflow, "seed".
- [ ] Sign up on staging with your own email (Google or a password) and
      finish `/welcome`.
- [ ] Actions, Make su, Run workflow: `staging`, your email.
- [ ] Sign out and in again: set up the authenticator app (scan the QR
      code, type its code). The console opens.
- [ ] `/console/pricing`: add the launch offer (`learner_pass`, KES 10,
      last day 31 December). Nothing else creates it; without it `/pass`
      charges KES 1,200.

## 4. Rehearse on staging

- [ ] Staff set up a school in the console and hand it over.
- [ ] The owner accepts, makes the school ready (logo, profile, a branch),
      sets a price and sends a Paystack test bank; staff approve it.
- [ ] A learner pays the school's pass with a Paystack test card, and
      another with Paystack's test M-PESA number.
- [ ] Each lands once: the learner wears the school's cars, the owner's
      dashboard shows them, and Paystack's dashboard shows the split.
- [ ] A learner buys an own pass at the KES 10 offer.
- [ ] Emails arrive: sign-up code, invites, the bank decision, a
      notification email whose "Stop these emails" link works.
- [ ] Staff sign in with a password and with Google, and both ask for the
      authenticator code.
- [ ] The nightly job answers `{ ok: true }`:
      `curl -H "Authorization: Bearer <CRON_SECRET>" https://staging.driverush.ke/api/cron/nightly`
      (the value is in Vercel, Environment Variables, Preview, `staging`).

## 5. Production (only after a smooth rehearsal)

- [ ] **Supabase Pro** for the DriveRush organisation: Free projects pause
      after a week without visits and have no daily backups, and leaked
      password protection needs Pro.
- [ ] Environment `production`, Settings, Environments: a **required
      reviewer** (you). Leave its deployment branches at "No restriction"
      (a deploy starts from CI on the default branch, `staging`).
- [ ] Environment `production`: **secret `SUPABASE_DB_PASSWORD`** (the
      PROD project's), **secret `PAYSTACK_SECRET_KEY`** (`sk_live_…`),
      **variable `GA_MEASUREMENT_ID`** (the "DriveRush" property).

      ```bash
      gh secret set SUPABASE_DB_PASSWORD --env production
      gh secret set PAYSTACK_SECRET_KEY --env production
      gh variable set GA_MEASUREMENT_ID --env production
      ```

- [ ] Paystack live: the business verified (KYC), split payments on, live
      webhook `https://driverush.ke/api/webhooks/paystack`.
- [ ] Google: Audience, Publish app (Branding first: home page
      `https://driverush.ke`, privacy `https://driverush.ke/privacy`,
      authorised domain `driverush.ke`).
- [ ] Merge `staging` into `main`; approve the Deploy run as its reviewer.
      Until then driverush.ke serves an older build.
- [ ] Sign up on driverush.ke, then Actions, Make su: `production`, your
      email; set up the authenticator.
- [ ] `/console/pricing` on production: the launch offer.
- [ ] The go-live checks in
      [schools/operations.md](schools/operations.md#36-go-live-checklist).

## If something goes wrong

- **"Still to give in GitHub"**: the first step lists the empty values by
  name; set them (section 1) and run the deploy again.
- **"…cannot be read back (a sensitive value)"**: someone made one of the
  random secrets by hand as Sensitive in Vercel. Delete it there; the next
  deploy makes a new one.
- **Supabase answers 401 or 404** for a project: the access token is from
  another Supabase account. Make it again signed in as
  mcdalinoluoch@gmail.com.
- **A lost authenticator phone**: Supabase, the project, Authentication,
  the user, remove their MFA factor; they set a new one up at next sign-in.
