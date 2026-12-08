# Launch checklist: the one live DriveRush

**Audience: the owner, putting driverush.ke live.** One environment: git
`main`, one Supabase project (`uknkeasnhufgbpmxpcss`, Free), Vercel's
Production (owner, 2026-12-08). Tick a box by editing this file on GitHub
(the pencil) and changing `[ ]` to `[x]`. How a change goes live day to day:
[deploying.md](deploying.md).

## 1. Connect the integrations (once)

- [ ] **Supabase, the project, Settings, Integrations, GitHub**: repository
      `dcDalin/driverush.ke`, working directory `.`, "Deploy to production"
      on, production branch `main`. Leave automatic branching off (Pro).
- [ ] **Supabase, the organisation, Integrations, Vercel**: connect the
      project to Vercel's `driverush-ke`, Production only, no public prefix.
      Vercel then holds `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and
      `SUPABASE_SECRET_KEY`.
- [ ] **Vercel, the project, Settings, Git**: connected to
      `dcDalin/driverush.ke`, production branch `main` (`vercel.json`
      deploys `main` only).

## 2. The settings

- [ ] `npm run setup:production` in the Terminal panel. It asks for a
      Supabase access token (supabase.com, Account, Access Tokens) and a
      Vercel token (Account Settings, Tokens), then once each for:
  - Paystack's secret key (test mode, `sk_test_…`, until the live account
    is approved)
  - a Resend sending key for `driverush.ke` (`re_…`)
  - Google's "DriveRush (prod)" client id and secret
  - PostHog's project token (`phc_…`)
  - GA's "DriveRush" property (`G-…`)
  - the Meta pixel's number and the TikTok pixel's code

  The first run, before any push, fills Vercel and says the database has
  no schema yet.

## 3. Go live

- [ ] Push `main`. Supabase's log shows the migrations and the Edge
      Function deployed; Vercel's Production deployment is Ready.
- [ ] `npm run setup:production` again: Auth, Realtime, the Edge
      Function's secrets, the catalog and the database jobs.
- [ ] https://driverush.ke opens the new site.
- [ ] Sign up with your own email, finish `/welcome`.
- [ ] `npm run make-su -- <your email>`; sign out and in again and set up
      the authenticator app. The console opens.
- [ ] `/console/pricing`: the launch offer (`learner_pass`, KES 10, last
      day 31 December). Nothing else creates it.
- [ ] **Paystack**, test mode, Settings, API Keys and Webhooks: webhook
      `https://driverush.ke/api/webhooks/paystack`. Pay once with a test
      card: the pass starts once.

## 4. Outside the repo

- [ ] **Google Cloud**, the "DriveRush (prod)" client: origin
      `https://driverush.ke`, redirect URI
      `https://uknkeasnhufgbpmxpcss.supabase.co/auth/v1/callback`. Then
      Audience, Publish app.
- [ ] **Resend**: `driverush.ke` Verified.
- [ ] **Paystack live**, once the business is approved: delete
      `PAYSTACK_SECRET_KEY` in Vercel, run setup with the `sk_live_` key,
      set the live webhook.

## If something goes wrong

- **The Vercel build fails on the catalog push**: Supabase has not finished
  this push's migrations yet. Redeploy once its log is green.
- **Supabase's log fails on a migration**: fix it in a new migration and
  push; never edit one that ran.
- **"cannot be read back (a sensitive value)"**: a setting was made by hand
  as Sensitive in Vercel. Delete it there and run setup again.
- **Supabase answers 401 or 404**: the access token is from another
  account. Make it again, signed in to the account that owns the project.
- **A lost authenticator phone**: Supabase, the project, Authentication,
  the user, remove their MFA factor; they set a new one up at next sign-in.
